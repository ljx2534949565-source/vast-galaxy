import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { containsBase64Image, isValidChatImageRef } from '@/utils/chatContracts';
import {
  IMAGE_STORE_DB_NAME,
  IMAGE_STORE_NAME,
  clearAllImages,
  deleteImage,
  deleteImages,
  getImageDataUrl,
  getImageThumbUrl,
  listImageIds,
  pruneUnusedImages,
  saveImage
} from '@/utils/imageStore';

const SAMPLE_DATA_URL = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgc=';
const SAMPLE_THUMB_URL = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQ==';

/** 轻量级内存 IndexedDB mock，用于验证库名/仓库名与 IDB 读写路径 */
function createMockIndexedDB(options?: { failOpen?: boolean }) {
  const openedNames: string[] = [];
  const createdStores: string[] = [];
  const storeMap = new Map<string, unknown>();

  const makeReq = <T>(executor: (setResult: (v: T) => void, setError: (e: Error) => void) => void) => {
    const req: Record<string, unknown> = {
      result: undefined,
      error: null,
      onsuccess: null,
      onerror: null,
      onupgradeneeded: null,
      onblocked: null
    };
    queueMicrotask(() => {
      executor(
        (val: T) => {
          req.result = val;
          if (typeof req.onsuccess === 'function') (req.onsuccess as () => void)();
        },
        (err: Error) => {
          req.error = err;
          if (typeof req.onerror === 'function') (req.onerror as () => void)();
        }
      );
    });
    return req;
  };

  const objectStore = {
    put: (entry: { imageId: string }) =>
      makeReq<string>((resolve) => {
        storeMap.set(entry.imageId, structuredClone(entry));
        resolve(entry.imageId);
      }),
    get: (id: string) =>
      makeReq<unknown>((resolve) => {
        const hit = storeMap.get(id);
        resolve(hit ? structuredClone(hit) : undefined);
      }),
    delete: (id: string) =>
      makeReq<undefined>((resolve) => {
        storeMap.delete(id);
        resolve(undefined);
      }),
    getAllKeys: () =>
      makeReq<string[]>((resolve) => {
        resolve(Array.from(storeMap.keys()));
      }),
    clear: () =>
      makeReq<undefined>((resolve) => {
        storeMap.clear();
        resolve(undefined);
      })
  };

  const db = {
    objectStoreNames: {
      contains: (name: string) => createdStores.includes(name)
    },
    createObjectStore: (name: string) => {
      if (!createdStores.includes(name)) createdStores.push(name);
      return objectStore;
    },
    transaction: (storeName: string) => {
      if (storeName !== IMAGE_STORE_NAME) {
        throw new Error(`Unexpected store name: ${storeName}`);
      }
      return {
        objectStore: () => objectStore,
        onabort: null,
        onerror: null
      };
    },
    close: vi.fn(),
    onversionchange: null,
    onclose: null
  };

  const factory = {
    open: (name: string) => {
      openedNames.push(name);
      const req: Record<string, unknown> = {
        result: db,
        error: null,
        onsuccess: null,
        onerror: null,
        onupgradeneeded: null,
        onblocked: null
      };
      queueMicrotask(() => {
        if (options?.failOpen) {
          req.error = new Error('IDB blocked');
          if (typeof req.onerror === 'function') (req.onerror as () => void)();
          return;
        }
        if (typeof req.onupgradeneeded === 'function') (req.onupgradeneeded as () => void)();
        if (typeof req.onsuccess === 'function') (req.onsuccess as () => void)();
      });
      return req;
    }
  };

  return { factory, openedNames, createdStores, storeMap };
}

describe('imageStore 内存降级与垃圾回收（无 IndexedDB 环境）', () => {
  const storageSetSpy = vi.fn();
  const localStorageSetSpy = vi.fn();

  beforeEach(async () => {
    vi.stubGlobal('indexedDB', undefined);
    vi.stubGlobal('uni', {
      getStorageSync: vi.fn(() => ''),
      setStorageSync: storageSetSpy,
      removeStorageSync: vi.fn()
    });
    vi.stubGlobal('localStorage', {
      getItem: vi.fn(() => null),
      setItem: localStorageSetSpy,
      removeItem: vi.fn()
    });
    storageSetSpy.mockClear();
    localStorageSetSpy.mockClear();
    await clearAllImages();
  });

  afterEach(async () => {
    await clearAllImages();
    vi.unstubAllGlobals();
  });

  it('saveImage 返回严格零 Base64 的 ChatImageRef，且绝不写入 localStorage / uni.setStorageSync', async () => {
    const ref = await saveImage({
      dataUrl: SAMPLE_DATA_URL,
      thumbDataUrl: SAMPLE_THUMB_URL,
      width: 1280,
      height: 960,
      mimeType: 'image/jpeg',
      label: '阅读第一页'
    });

    expect(isValidChatImageRef(ref)).toBe(true);
    expect(containsBase64Image(ref)).toBe(false);
    expect('dataUrl' in ref).toBe(false);
    expect('thumbDataUrl' in ref).toBe(false);
    expect(ref.width).toBe(1280);
    expect(ref.height).toBe(960);
    expect(ref.mimeType).toBe('image/jpeg');
    expect(ref.sizeBytes).toBeGreaterThan(0);
    expect(ref.label).toBe('阅读第一页');

    expect(storageSetSpy).not.toHaveBeenCalled();
    expect(localStorageSetSpy).not.toHaveBeenCalled();

    expect(await getImageDataUrl(ref.imageId)).toBe(SAMPLE_DATA_URL);
    expect(await getImageThumbUrl(ref.imageId)).toBe(SAMPLE_THUMB_URL);
    expect(await listImageIds()).toEqual([ref.imageId]);
  });

  it('未提供 thumbDataUrl 时缩略图自动回退为原图 dataUrl，并支持指定/清洗 imageId 与 label', async () => {
    const ref = await saveImage({
      imageId: 'custom_img_01',
      dataUrl: SAMPLE_DATA_URL,
      width: 800,
      height: 600,
      mimeType: 'image/webp',
      sizeBytes: 2048
    });
    expect(ref.imageId).toBe('custom_img_01');
    expect(ref.sizeBytes).toBe(2048);
    expect(await getImageThumbUrl('custom_img_01')).toBe(SAMPLE_DATA_URL);

    // 恶意把 dataUrl 塞进 imageId 或 label 时自动清洗，绝不泄露 Base64
    const sanitized = await saveImage({
      imageId: SAMPLE_DATA_URL,
      label: SAMPLE_DATA_URL,
      dataUrl: SAMPLE_DATA_URL,
      width: 400,
      height: 300,
      mimeType: 'image/png'
    });
    expect(containsBase64Image(sanitized)).toBe(false);
    expect(sanitized.label).toBeUndefined();
    expect(sanitized.imageId).toMatch(/^img_/);
  });

  it('deleteImage / deleteImages / pruneUnusedImages / clearAllImages 精准回收孤儿图片', async () => {
    const a = await saveImage({ imageId: 'img_a', dataUrl: SAMPLE_DATA_URL, width: 100, height: 100, mimeType: 'image/jpeg' });
    const b = await saveImage({ imageId: 'img_b', dataUrl: SAMPLE_DATA_URL, width: 100, height: 100, mimeType: 'image/jpeg' });
    const c = await saveImage({ imageId: 'img_c', dataUrl: SAMPLE_DATA_URL, width: 100, height: 100, mimeType: 'image/jpeg' });
    const d = await saveImage({ imageId: 'img_d', dataUrl: SAMPLE_DATA_URL, width: 100, height: 100, mimeType: 'image/jpeg' });

    await deleteImage(a.imageId);
    expect(await getImageDataUrl(a.imageId)).toBeNull();
    expect((await listImageIds()).sort()).toEqual(['img_b', 'img_c', 'img_d']);

    // 仅保留 img_b，回收 img_c 和 img_d
    const pruned1 = await pruneUnusedImages(new Set([b.imageId]));
    expect(pruned1).toBe(2);
    expect(await listImageIds()).toEqual(['img_b']);
    expect(await getImageDataUrl(c.imageId)).toBeNull();
    expect(await getImageDataUrl(d.imageId)).toBeNull();

    // 再次清理返回 0
    expect(await pruneUnusedImages(['img_b'])).toBe(0);

    await saveImage({ imageId: 'img_e', dataUrl: SAMPLE_DATA_URL, width: 100, height: 100, mimeType: 'image/jpeg' });
    await deleteImages(['img_b', 'img_e', '']);
    expect(await listImageIds()).toEqual([]);

    await saveImage({ imageId: 'img_f', dataUrl: SAMPLE_DATA_URL, width: 100, height: 100, mimeType: 'image/jpeg' });
    await clearAllImages();
    expect(await listImageIds()).toEqual([]);
  });

  it('空 dataUrl 抛出错误', async () => {
    await expect(
      saveImage({ dataUrl: '   ', width: 100, height: 100, mimeType: 'image/jpeg' })
    ).rejects.toThrow('图片数据为空');
  });
});

describe('imageStore IndexedDB 持久化与异常降级', () => {
  afterEach(async () => {
    await clearAllImages();
    vi.unstubAllGlobals();
  });

  it('存在 indexedDB 时使用 kaoyan_image_store / images 持久化并支持 GC', async () => {
    const mock = createMockIndexedDB();
    vi.stubGlobal('indexedDB', mock.factory);

    const ref1 = await saveImage({
      imageId: 'idb_1',
      dataUrl: SAMPLE_DATA_URL,
      thumbDataUrl: SAMPLE_THUMB_URL,
      width: 1024,
      height: 768,
      mimeType: 'image/jpeg'
    });
    const ref2 = await saveImage({
      imageId: 'idb_2',
      dataUrl: SAMPLE_DATA_URL,
      width: 640,
      height: 480,
      mimeType: 'image/webp'
    });

    expect(mock.openedNames).toContain(IMAGE_STORE_DB_NAME);
    expect(mock.createdStores).toContain(IMAGE_STORE_NAME);
    expect(mock.storeMap.size).toBe(2);
    expect(await getImageDataUrl(ref1.imageId)).toBe(SAMPLE_DATA_URL);
    expect(await getImageThumbUrl(ref1.imageId)).toBe(SAMPLE_THUMB_URL);
    expect((await listImageIds()).sort()).toEqual(['idb_1', 'idb_2']);

    const pruned = await pruneUnusedImages([ref2.imageId]);
    expect(pruned).toBe(1);
    expect(await getImageDataUrl(ref1.imageId)).toBeNull();
    expect(await getImageDataUrl(ref2.imageId)).toBe(SAMPLE_DATA_URL);

    await clearAllImages();
    expect(mock.storeMap.size).toBe(0);
  });

  it('IndexedDB 打开失败时自动优雅降级为内存 Map 不崩溃', async () => {
    const mock = createMockIndexedDB({ failOpen: true });
    vi.stubGlobal('indexedDB', mock.factory);

    const ref = await saveImage({
      imageId: 'fallback_1',
      dataUrl: SAMPLE_DATA_URL,
      width: 500,
      height: 500,
      mimeType: 'image/jpeg'
    });
    expect(await getImageDataUrl(ref.imageId)).toBe(SAMPLE_DATA_URL);
    expect(await listImageIds()).toContain('fallback_1');
  });
});
