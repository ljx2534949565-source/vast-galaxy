/**
 * 壁纸图片压缩：把「一张手机照片」变成「一段能塞进本地存储配额的 dataURL」。
 *
 * 原来的 1600px / JPEG 0.82 一张要 300KB 上下，存十几张就把 WebView 给 App 的
 * localStorage 配额吃满了。这里改成 WebP 优先（体积大约只有同画质 JPEG 的六成），
 * 再按体积逐级降档，一张控制在 ~150K 字符以内；老 JPEG 壁纸也能用同一套逻辑重压。
 */
import type { ChatImageMimeType } from '@/utils/chatContracts';

/** 目标：单张 dataURL 的字符数。localStorage 是按字符串算配额的，不是按文件字节 */
export const MAX_WALLPAPER_CHARS = 150000;

export interface EncodeStep {
  edge: number;
  quality: number;
}

/** 从清晰到省地方，第一档达标就收手 */
export const ENCODE_STEPS: EncodeStep[] = [
  { edge: 1280, quality: 0.74 },
  { edge: 1280, quality: 0.64 },
  { edge: 1080, quality: 0.62 },
  { edge: 960, quality: 0.56 }
];

/** 浏览器给单个应用的本地存储配额，经验值约 5M 字符；不同 WebView 会略有出入 */
export const STORAGE_QUOTA_CHARS = 5 * 1024 * 1024;

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('这张图片读不出来，换一张试试'));
    image.src = src;
  });
}

/** 不支持 WebP 的 WebView 会悄悄返回 PNG（反而更大），所以要认一下前缀再退回 JPEG */
function toDataUrl(canvas: HTMLCanvasElement, quality: number): string {
  const webp = canvas.toDataURL('image/webp', quality);
  if (webp.startsWith('data:image/webp')) return webp;
  return canvas.toDataURL('image/jpeg', quality);
}

export function encodeImage(image: HTMLImageElement, step: EncodeStep): string {
  const longest = Math.max(image.width, image.height) || 1;
  const scale = Math.min(1, step.edge / longest);
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('这台设备的浏览器不支持图片处理');
  // JPEG/WebP 都没有透明通道，先铺白底，免得透明 PNG 变成黑块
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(image, 0, 0, width, height);
  return toDataUrl(canvas, step.quality);
}

/** 从任意图片地址（blob: 或 data:）压出一张达标壁纸 */
export async function encodeFromSource(src: string): Promise<string> {
  const image = await loadImage(src);
  let result = '';
  for (const step of ENCODE_STEPS) {
    result = encodeImage(image, step);
    if (result.length <= MAX_WALLPAPER_CHARS) break;
  }
  return result;
}

/** 用户刚从文件选择器里挑的图 */
export async function encodeFile(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    return await encodeFromSource(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** 把字符数说成人能看懂的「MB」；配额按字符算，1 字符按 1 字节估算 */
export function formatStorage(chars: number): string {
  return `${(chars / 1024 / 1024).toFixed(1)} MB`;
}

/* ── 多模态对话图片压缩、选图与粘贴提取 ── */

export const MAX_CHAT_IMAGE_EDGE = 1280;
export const CHAT_IMAGE_QUALITY = 0.82;
const DEFAULT_THUMB_EDGE = 320;
const DEFAULT_THUMB_QUALITY = 0.72;

export interface CompressedChatImage {
  dataUrl: string;
  thumbDataUrl: string;
  width: number;
  height: number;
  mimeType: ChatImageMimeType;
  sizeBytes: number;
}

function detectDataUrlMime(dataUrl: string): ChatImageMimeType {
  if (dataUrl.startsWith('data:image/webp')) return 'image/webp';
  if (dataUrl.startsWith('data:image/png')) return 'image/png';
  return 'image/jpeg';
}

function estimateBase64Bytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx < 0) return dataUrl.length;
  const b64 = dataUrl.slice(commaIdx + 1).trim();
  if (!b64) return 0;
  let pad = 0;
  if (b64.endsWith('==')) pad = 2;
  else if (b64.endsWith('=')) pad = 1;
  return Math.max(0, Math.floor((b64.length * 3) / 4) - pad);
}

function encodeChatCanvas(
  image: HTMLImageElement,
  maxEdge: number,
  quality: number
): { dataUrl: string; width: number; height: number; mimeType: ChatImageMimeType } {
  const naturalW = image.naturalWidth || image.width || 1;
  const naturalH = image.naturalHeight || image.height || 1;
  const longest = Math.max(naturalW, naturalH) || 1;
  const safeEdge = Math.max(64, Math.round(maxEdge));
  const scale = Math.min(1, safeEdge / longest);
  const width = Math.max(1, Math.round(naturalW * scale));
  const height = Math.max(1, Math.round(naturalH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('这台设备的浏览器不支持图片处理');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(image, 0, 0, width, height);

  const clampedQuality = Math.min(0.95, Math.max(0.4, quality));
  // 优先 JPEG 保证所有主流多模态视觉接口（OpenAI / Gemini / Claude / Qwen-VL / GLM-4V）100% 兼容
  let dataUrl = canvas.toDataURL('image/jpeg', clampedQuality);
  if (!dataUrl.startsWith('data:image/')) {
    dataUrl = toDataUrl(canvas, clampedQuality);
  }
  return {
    dataUrl,
    width,
    height,
    mimeType: detectDataUrlMime(dataUrl)
  };
}

/**
 * 将任意图片地址（blob: / data: / http:）压缩为适合多模态识图上传的 JPEG/WebP，
 * 同时生成轻量化缩略图（默认长边 320px）。
 */
export async function compressChatImageFromSource(
  src: string,
  options?: { maxEdge?: number; quality?: number; thumbEdge?: number }
): Promise<CompressedChatImage> {
  const image = await loadImage(src);
  const maxEdge = Number.isFinite(Number(options?.maxEdge)) && Number(options?.maxEdge) > 0
    ? Number(options?.maxEdge)
    : MAX_CHAT_IMAGE_EDGE;
  const quality = Number.isFinite(Number(options?.quality)) && Number(options?.quality) > 0
    ? Number(options?.quality)
    : CHAT_IMAGE_QUALITY;
  const thumbEdge = Number.isFinite(Number(options?.thumbEdge)) && Number(options?.thumbEdge) > 0
    ? Number(options?.thumbEdge)
    : DEFAULT_THUMB_EDGE;

  const main = encodeChatCanvas(image, maxEdge, quality);
  const thumb = encodeChatCanvas(image, Math.min(thumbEdge, maxEdge), Math.min(DEFAULT_THUMB_QUALITY, quality));
  return {
    dataUrl: main.dataUrl,
    thumbDataUrl: thumb.dataUrl,
    width: main.width,
    height: main.height,
    mimeType: main.mimeType,
    sizeBytes: estimateBase64Bytes(main.dataUrl)
  };
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('读取图片文件失败'));
    reader.readAsDataURL(file);
  });
}

/** 压缩从相册 / 相机 / 剪贴板拿到的图片 File */
export async function compressChatImageFile(
  file: File,
  options?: { maxEdge?: number; quality?: number; thumbEdge?: number }
): Promise<CompressedChatImage> {
  if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    const url = URL.createObjectURL(file);
    try {
      return await compressChatImageFromSource(url, options);
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  const dataUrl = await readFileAsDataUrl(file);
  return compressChatImageFromSource(dataUrl, options);
}

const IMAGE_EXT_RE = /\.(?:jpe?g|png|webp|gif|bmp|heic|heif)$/i;

function isLikelyImageFile(file: File | null | undefined): file is File {
  if (!file) return false;
  if (typeof file.type === 'string' && file.type.toLowerCase().startsWith('image/')) return true;
  if (!file.type && typeof file.name === 'string' && IMAGE_EXT_RE.test(file.name)) return true;
  return false;
}

/**
 * H5 / Android WebView 通用选图/拍照触发器：
 * 动态创建隐藏 input[type=file][accept="image/*"]，支持拍照 capture 与多选，
 * 同时兼容用户取消选择时的 focus / cancel 回收，避免 Promise 挂起或 DOM 泄漏。
 */
export function pickChatImageFiles(options?: {
  capture?: 'environment' | 'user';
  multiple?: boolean;
  maxCount?: number;
}): Promise<File[]> {
  if (typeof document === 'undefined' || !document.body) {
    return Promise.resolve([]);
  }
  const maxCount = Number.isFinite(Number(options?.maxCount)) && Number(options?.maxCount) > 0
    ? Math.max(1, Math.floor(Number(options?.maxCount)))
    : (options?.multiple ? 4 : 1);

  return new Promise<File[]>((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    if (options?.multiple && maxCount > 1) {
      input.multiple = true;
    }
    if (options?.capture) {
      input.setAttribute('capture', options.capture);
    }
    input.style.position = 'fixed';
    input.style.left = '-9999px';
    input.style.top = '0';
    input.style.width = '1px';
    input.style.height = '1px';
    input.style.opacity = '0';
    input.style.pointerEvents = 'none';

    let settled = false;
    let focusTimer: ReturnType<typeof setTimeout> | null = null;

    const cleanup = () => {
      if (focusTimer !== null) {
        clearTimeout(focusTimer);
        focusTimer = null;
      }
      input.removeEventListener('change', onChange);
      input.removeEventListener('cancel', onCancel);
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', onWindowFocus);
      }
      if (input.parentNode) {
        input.parentNode.removeChild(input);
      }
    };

    const finish = (files: File[]) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(files);
    };

    const onChange = () => {
      const list = input.files ? Array.from(input.files) : [];
      const filtered = list.filter((f) => !f.type || isLikelyImageFile(f));
      finish(filtered.slice(0, maxCount));
    };

    const onCancel = () => {
      finish([]);
    };

    const onWindowFocus = () => {
      // Android WebView / 旧浏览器取消选图时不一定派发 cancel 事件，focus 后短暂等待 change 再回收
      if (focusTimer !== null) clearTimeout(focusTimer);
      focusTimer = setTimeout(() => {
        const list = input.files ? Array.from(input.files) : [];
        if (list.length > 0) {
          const filtered = list.filter((f) => !f.type || isLikelyImageFile(f));
          finish(filtered.slice(0, maxCount));
        } else {
          finish([]);
        }
      }, 450);
    };

    input.addEventListener('change', onChange);
    input.addEventListener('cancel', onCancel);
    if (typeof window !== 'undefined') {
      window.addEventListener('focus', onWindowFocus);
    }

    document.body.appendChild(input);
    try {
      input.click();
    } catch {
      finish([]);
    }
  });
}

/** 从浏览器粘贴事件（ClipboardEvent）中提取图片文件列表 */
export function extractClipboardImageFiles(event: ClipboardEvent): File[] {
  const data = event?.clipboardData;
  if (!data) return [];
  const out: File[] = [];
  const seen = new Set<string>();

  const pushFile = (file: File | null | undefined) => {
    if (!isLikelyImageFile(file)) return;
    const sig = `${file.name}::${file.size}::${file.type}::${file.lastModified}`;
    if (seen.has(sig)) return;
    seen.add(sig);
    out.push(file);
  };

  if (data.items && data.items.length > 0) {
    for (let i = 0; i < data.items.length; i += 1) {
      const item = data.items[i];
      if (item && item.kind === 'file' && typeof item.type === 'string' && item.type.toLowerCase().startsWith('image/')) {
        pushFile(item.getAsFile());
      }
    }
  }

  if (out.length === 0 && data.files && data.files.length > 0) {
    for (let i = 0; i < data.files.length; i += 1) {
      pushFile(data.files[i]);
    }
  }

  return out;
}
