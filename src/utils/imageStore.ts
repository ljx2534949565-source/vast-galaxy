/**
 * IndexedDB 独立图片存储层（v6.2）：
 * - 所有聊天附件图片（压缩后的 Data URL + 尺寸元信息）均存 IndexedDB，绝不写入 localStorage。
 * - 会话消息只保存轻量 ChatImageRef（id / width / height / mimeType / size / createdAt）。
 * - 提供内存级临时缓存与 IndexedDB 不可用时的安全降级（测试 / 隐私模式不崩）。
 */

export interface StoredChatImage {
  id: string;
  dataUrl: string;
  mimeType: string;
  width: number;
  height: number;
  bytes: number;
  createdAt: number;
}

export interface ChatImageRef {
  id: string;
  width: number;
  height: number;
  mimeType?: string;
  bytes?: number;
  createdAt?: number;
}

const DB_NAME = 'kaoyan_memory_images_v1';
const DB_VERSION = 1;
const STORE_NAME = 'images';
const MEM_CACHE_LIMIT = 40;

const memCache = new Map<string, StoredChatImage>();
let dbPromise: Promise<IDBDatabase | null> | null = null;

function putMem(record: StoredChatImage): void {
  if (memCache.has(record.id)) memCache.delete(record.id);
  memCache.set(record.id, record);
  if (memCache.size > MEM_CACHE_LIMIT) {
    const oldestKey = memCache.keys().next().value;
    if (oldestKey) memCache.delete(oldestKey);
  }
}

function makeImageId(): string {
  return `img_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined' && typeof indexedDB.open === 'function';
}

function openDb(): Promise<IDBDatabase | null> {
  if (!hasIndexedDb()) return Promise.resolve(null);
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

/** 仅用于单测切换环境时重置 DB 句柄与内存缓存 */
export function resetImageStoreForTest(): void {
  memCache.clear();
  dbPromise = null;
}

export async function saveImage(input: {
  id?: string;
  dataUrl: string;
  mimeType?: string;
  width?: number;
  height?: number;
  bytes?: number;
  createdAt?: number;
}): Promise<ChatImageRef> {
  const dataUrl = String(input.dataUrl ?? '');
  if (!dataUrl.startsWith('data:image/')) {
    throw new Error('无效的图片数据格式');
  }
  const mimeMatch = dataUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,/);
  const mimeType = input.mimeType || mimeMatch?.[1] || 'image/jpeg';
  const id = input.id?.trim() || makeImageId();
  const width = Math.max(0, Math.round(Number(input.width) || 0));
  const height = Math.max(0, Math.round(Number(input.height) || 0));
  const bytes = Math.max(0, Math.round(Number(input.bytes) || Math.floor(dataUrl.length * 0.75)));
  const createdAt = Number.isFinite(Number(input.createdAt)) ? Number(input.createdAt) : Date.now();

  const record: StoredChatImage = { id, dataUrl, mimeType, width, height, bytes, createdAt };
  putMem(record);

  const db = await openDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  return { id, width, height, mimeType, bytes, createdAt };
}

export async function getImageRecord(id: string): Promise<StoredChatImage | null> {
  const cleanId = String(id ?? '').trim();
  if (!cleanId) return null;
  const cached = memCache.get(cleanId);
  if (cached) return cached;

  const db = await openDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(cleanId);
      req.onsuccess = () => {
        const rec = req.result as StoredChatImage | undefined;
        if (rec && typeof rec.dataUrl === 'string' && rec.dataUrl.startsWith('data:image/')) {
          putMem(rec);
          resolve(rec);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function getImageDataUrl(id: string): Promise<string> {
  const rec = await getImageRecord(id);
  return rec?.dataUrl ?? '';
}

export async function deleteImage(id: string): Promise<void> {
  const cleanId = String(id ?? '').trim();
  if (!cleanId) return;
  memCache.delete(cleanId);

  const db = await openDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(cleanId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

/**
 * 清理不再被任何会话消息引用的孤儿图片，返回删除数量。
 */
export async function pruneUnusedImages(usedIds: Iterable<string>): Promise<number> {
  const keep = new Set<string>();
  for (const id of usedIds) {
    const s = String(id ?? '').trim();
    if (s) keep.add(s);
  }

  let removed = 0;
  for (const key of [...memCache.keys()]) {
    if (!keep.has(key)) {
      memCache.delete(key);
      removed += 1;
    }
  }

  const db = await openDb();
  if (!db) return removed;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const keysReq = store.getAllKeys();
      keysReq.onsuccess = () => {
        const allKeys = Array.isArray(keysReq.result) ? keysReq.result : [];
        let dbRemoved = 0;
        for (const rawKey of allKeys) {
          const key = String(rawKey);
          if (!keep.has(key)) {
            store.delete(rawKey);
            dbRemoved += 1;
          }
        }
        tx.oncomplete = () => resolve(Math.max(removed, dbRemoved));
      };
      keysReq.onerror = () => resolve(removed);
      tx.onerror = () => resolve(removed);
    } catch {
      resolve(removed);
    }
  });
}
