/**
 * 多模态图片本地持久化仓库：
 * - 优先使用 IndexedDB（库名 kaoyan_image_store，对象仓库名 images）存储压缩图 dataUrl、
 *   缩略图 thumbDataUrl 以及轻量元数据 ChatImageRef。
 * - 在无 IndexedDB 环境（如 Node/Vitest 或受限 WebView / 隐私模式）自动优雅降级为内存 Map，
 *   严禁将任何 Base64 / dataURL 写入 localStorage / uni.setStorageSync！
 */

import type { ChatImageMimeType, ChatImageRef } from '@/utils/chatContracts';

export const IMAGE_STORE_DB_NAME = 'kaoyan_image_store';
export const IMAGE_STORE_NAME = 'images';
const IMAGE_STORE_DB_VERSION = 1;

export interface SavedImageRecord {
  ref: ChatImageRef;
  dataUrl: string;
  thumbDataUrl: string;
}

interface StoredImageEntry extends SavedImageRecord {
  imageId: string;
}

const VALID_IMAGE_MIMES = new Set<ChatImageMimeType>(['image/jpeg', 'image/webp', 'image/png']);
const DATA_IMAGE_URI_RE = /data:image\/[a-zA-Z0-9.+-]+;base64,/i;

/** 无 IndexedDB 或打开失败时的内存降级仓库（绝不写 localStorage） */
const memoryStore = new Map<string, SavedImageRecord>();

let cachedIdbFactory: IDBFactory | null = null;
let cachedDbPromise: Promise<IDBDatabase | null> | null = null;
let idCounter = 0;

function getIdbFactory(): IDBFactory | null {
  try {
    const factory = typeof globalThis !== 'undefined'
      ? (globalThis as { indexedDB?: IDBFactory }).indexedDB
      : undefined;
    return factory && typeof factory.open === 'function' ? factory : null;
  } catch {
    return null;
  }
}

function resetDbCache(): void {
  cachedDbPromise = null;
  cachedIdbFactory = null;
}

async function openImageDb(): Promise<IDBDatabase | null> {
  const factory = getIdbFactory();
  if (!factory) {
    resetDbCache();
    return null;
  }
  if (cachedDbPromise && cachedIdbFactory === factory) {
    return cachedDbPromise;
  }
  cachedIdbFactory = factory;
  cachedDbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const request = factory.open(IMAGE_STORE_DB_NAME, IMAGE_STORE_DB_VERSION);
      request.onupgradeneeded = () => {
        try {
          const db = request.result;
          if (!db.objectStoreNames.contains(IMAGE_STORE_NAME)) {
            db.createObjectStore(IMAGE_STORE_NAME, { keyPath: 'imageId' });
          }
        } catch {
          // 建表失败时由 onerror/降级逻辑兜底
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          try { db.close(); } catch { /* ignore */ }
          if (cachedIdbFactory === factory) resetDbCache();
        };
        db.onclose = () => {
          if (cachedIdbFactory === factory) resetDbCache();
        };
        resolve(db);
      };
      request.onerror = () => {
        if (cachedIdbFactory === factory) resetDbCache();
        resolve(null);
      };
      request.onblocked = () => {
        if (cachedIdbFactory === factory) resetDbCache();
        resolve(null);
      };
    } catch {
      if (cachedIdbFactory === factory) resetDbCache();
      resolve(null);
    }
  });
  return cachedDbPromise;
}

function normalizeMimeType(value: unknown, dataUrl: string): ChatImageMimeType {
  if (typeof value === 'string' && VALID_IMAGE_MIMES.has(value as ChatImageMimeType)) {
    return value as ChatImageMimeType;
  }
  if (dataUrl.startsWith('data:image/webp')) return 'image/webp';
  if (dataUrl.startsWith('data:image/png')) return 'image/png';
  return 'image/jpeg';
}

function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx < 0) return dataUrl.length;
  const payload = dataUrl.slice(commaIdx + 1).trim();
  if (!payload) return 0;
  let padding = 0;
  if (payload.endsWith('==')) padding = 2;
  else if (payload.endsWith('=')) padding = 1;
  return Math.max(0, Math.floor((payload.length * 3) / 4) - padding);
}

function generateImageId(at: number): string {
  idCounter = (idCounter + 1) % 1_000_000;
  const rand = Math.random().toString(36).slice(2, 8);
  return `img_${at}_${idCounter}_${rand}`;
}

function normalizeImageId(raw: unknown, at: number): string {
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed && trimmed.length <= 120 && !DATA_IMAGE_URI_RE.test(trimmed)) {
      return trimmed;
    }
  }
  return generateImageId(at);
}

function normalizeLabel(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || DATA_IMAGE_URI_RE.test(trimmed)) return undefined;
  return trimmed.slice(0, 80);
}

function cloneRef(ref: ChatImageRef): ChatImageRef {
  return {
    imageId: ref.imageId,
    width: ref.width,
    height: ref.height,
    mimeType: ref.mimeType,
    sizeBytes: ref.sizeBytes,
    createdAt: ref.createdAt,
    ...(ref.label ? { label: ref.label } : {})
  };
}

function runIdbTransaction<T>(
  db: IDBDatabase,
  mode: IDBTransactionMode,
  exec: (store: IDBObjectStore, resolve: (val: T) => void, reject: (err: unknown) => void) => void
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const doneResolve = (val: T) => {
      if (settled) return;
      settled = true;
      resolve(val);
    };
    const doneReject = (err: unknown) => {
      if (settled) return;
      settled = true;
      reject(err);
    };
    try {
      const tx = db.transaction(IMAGE_STORE_NAME, mode);
      const store = tx.objectStore(IMAGE_STORE_NAME);
      tx.onabort = () => doneReject(tx.error ?? new Error('IndexedDB transaction aborted'));
      tx.onerror = () => doneReject(tx.error ?? new Error('IndexedDB transaction error'));
      exec(store, doneResolve, doneReject);
    } catch (err) {
      doneReject(err);
    }
  });
}

export async function saveImage(input: {
  dataUrl: string;
  thumbDataUrl?: string;
  width: number;
  height: number;
  mimeType: ChatImageMimeType;
  sizeBytes?: number;
  label?: string;
  imageId?: string;
}): Promise<ChatImageRef> {
  const dataUrl = typeof input?.dataUrl === 'string' ? input.dataUrl.trim() : '';
  if (!dataUrl) {
    throw new Error('图片数据为空，无法保存');
  }
  const now = Date.now();
  const imageId = normalizeImageId(input.imageId, now);
  const mimeType = normalizeMimeType(input.mimeType, dataUrl);
  const width = Number.isFinite(Number(input.width)) && Number(input.width) > 0
    ? Math.max(1, Math.round(Number(input.width)))
    : 1;
  const height = Number.isFinite(Number(input.height)) && Number(input.height) > 0
    ? Math.max(1, Math.round(Number(input.height)))
    : 1;
  const sizeBytes = Number.isFinite(Number(input.sizeBytes)) && Number(input.sizeBytes) >= 0
    ? Math.round(Number(input.sizeBytes))
    : estimateDataUrlBytes(dataUrl);
  const label = normalizeLabel(input.label);

  const ref: ChatImageRef = {
    imageId,
    width,
    height,
    mimeType,
    sizeBytes,
    createdAt: now,
    ...(label ? { label } : {})
  };
  const thumbDataUrl = typeof input.thumbDataUrl === 'string' && input.thumbDataUrl.trim()
    ? input.thumbDataUrl.trim()
    : dataUrl;

  const record: SavedImageRecord = {
    ref: cloneRef(ref),
    dataUrl,
    thumbDataUrl
  };

  const db = await openImageDb();
  if (db) {
    try {
      const entry: StoredImageEntry = { imageId, ...record };
      await runIdbTransaction<void>(db, 'readwrite', (store, resolve, reject) => {
        const req = store.put(entry);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });
      memoryStore.delete(imageId);
      return cloneRef(ref);
    } catch {
      // IndexedDB 写入失败（如配额/隐私限制）时平滑退回内存 Map，绝不写 localStorage
    }
  }

  memoryStore.set(imageId, record);
  return cloneRef(ref);
}

async function getRecord(imageId: string): Promise<SavedImageRecord | null> {
  const id = typeof imageId === 'string' ? imageId.trim() : '';
  if (!id) return null;

  const db = await openImageDb();
  if (db) {
    try {
      const entry = await runIdbTransaction<StoredImageEntry | undefined>(db, 'readonly', (store, resolve, reject) => {
        const req = store.get(id);
        req.onsuccess = () => resolve(req.result as StoredImageEntry | undefined);
        req.onerror = () => reject(req.error);
      });
      if (entry && typeof entry.dataUrl === 'string') {
        return {
          ref: entry.ref,
          dataUrl: entry.dataUrl,
          thumbDataUrl: typeof entry.thumbDataUrl === 'string' && entry.thumbDataUrl
            ? entry.thumbDataUrl
            : entry.dataUrl
        };
      }
    } catch {
      // 读 IDB 异常时回查内存降级表
    }
  }

  return memoryStore.get(id) ?? null;
}

export async function getImageDataUrl(imageId: string): Promise<string | null> {
  const record = await getRecord(imageId);
  return record?.dataUrl ?? null;
}

export async function getImageThumbUrl(imageId: string): Promise<string | null> {
  const record = await getRecord(imageId);
  if (!record) return null;
  return record.thumbDataUrl || record.dataUrl || null;
}

export async function deleteImage(imageId: string): Promise<void> {
  const id = typeof imageId === 'string' ? imageId.trim() : '';
  if (!id) return;
  memoryStore.delete(id);

  const db = await openImageDb();
  if (db) {
    try {
      await runIdbTransaction<void>(db, 'readwrite', (store, resolve, reject) => {
        const req = store.delete(id);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });
    } catch {
      // 忽略删除异常
    }
  }
}

export async function deleteImages(imageIds: string[]): Promise<void> {
  if (!Array.isArray(imageIds) || imageIds.length === 0) return;
  const uniqueIds = Array.from(
    new Set(imageIds.map((id) => (typeof id === 'string' ? id.trim() : '')).filter(Boolean))
  );
  if (uniqueIds.length === 0) return;

  for (const id of uniqueIds) {
    memoryStore.delete(id);
  }

  const db = await openImageDb();
  if (db) {
    try {
      await runIdbTransaction<void>(db, 'readwrite', (store, resolve, reject) => {
        let remaining = uniqueIds.length;
        for (const id of uniqueIds) {
          const req = store.delete(id);
          req.onsuccess = () => {
            remaining -= 1;
            if (remaining <= 0) resolve();
          };
          req.onerror = () => reject(req.error);
        }
      });
    } catch {
      // 忽略批量删除异常
    }
  }
}

export async function listImageIds(): Promise<string[]> {
  const ids = new Set<string>(memoryStore.keys());
  const db = await openImageDb();
  if (db) {
    try {
      const dbKeys = await runIdbTransaction<string[]>(db, 'readonly', (store, resolve, reject) => {
        if (typeof store.getAllKeys === 'function') {
          const req = store.getAllKeys();
          req.onsuccess = () => {
            const keys = Array.isArray(req.result)
              ? req.result.map((k) => String(k)).filter(Boolean)
              : [];
            resolve(keys);
          };
          req.onerror = () => reject(req.error);
          return;
        }
        // 极旧环境兜底：游标遍历
        const collected: string[] = [];
        const cursorReq = store.openCursor();
        cursorReq.onsuccess = () => {
          const cursor = cursorReq.result;
          if (cursor) {
            collected.push(String(cursor.key));
            cursor.continue();
          } else {
            resolve(collected);
          }
        };
        cursorReq.onerror = () => reject(cursorReq.error);
      });
      for (const k of dbKeys) ids.add(k);
    } catch {
      // 回落到内存键集合
    }
  }
  return Array.from(ids);
}

export async function pruneUnusedImages(referencedIds: ReadonlySet<string> | string[]): Promise<number> {
  const keep = new Set<string>();
  if (Array.isArray(referencedIds)) {
    for (const id of referencedIds) {
      if (typeof id === 'string' && id.trim()) keep.add(id.trim());
    }
  } else if (referencedIds && typeof referencedIds.forEach === 'function') {
    referencedIds.forEach((id) => {
      if (typeof id === 'string' && id.trim()) keep.add(id.trim());
    });
  }

  const allIds = await listImageIds();
  const unused = allIds.filter((id) => !keep.has(id));
  if (unused.length === 0) return 0;
  await deleteImages(unused);
  return unused.length;
}

export async function clearAllImages(): Promise<void> {
  memoryStore.clear();
  const db = await openImageDb();
  if (db) {
    try {
      await runIdbTransaction<void>(db, 'readwrite', (store, resolve, reject) => {
        const req = store.clear();
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });
    } catch {
      // 忽略清理异常
    }
  }
}
