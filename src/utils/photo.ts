/**
 * 壁纸图片压缩：把「一张手机照片」变成「一段能塞进本地存储配额的 dataURL」。
 *
 * 原来的 1600px / JPEG 0.82 一张要 300KB 上下，存十几张就把 WebView 给 App 的
 * localStorage 配额吃满了。这里改成 WebP 优先（体积大约只有同画质 JPEG 的六成），
 * 再按体积逐级降档，一张控制在 ~150K 字符以内；老 JPEG 壁纸也能用同一套逻辑重压。
 */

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

/* ── 多模态对话图片采集与压缩（长边 ≤ 1280px，WebP/JPEG 质量 0.82） ── */

export const MAX_CHAT_IMAGE_EDGE = 1280;
export const CHAT_IMAGE_QUALITY = 0.82;
export const MAX_CHAT_IMAGES_PER_MESSAGE = 4;

export interface CompressedChatImage {
  dataUrl: string;
  mimeType: string;
  width: number;
  height: number;
  bytes: number;
}

export function estimateDataUrlBytes(dataUrl: string): number {
  const idx = dataUrl.indexOf(',');
  const base64 = idx >= 0 ? dataUrl.slice(idx + 1) : dataUrl;
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

/** 压缩单张图片（任意 blob:/data: 地址），长边 ≤ 1280px，质量 0.82 */
export async function compressChatImageSource(
  src: string,
  maxEdge = MAX_CHAT_IMAGE_EDGE,
  quality = CHAT_IMAGE_QUALITY
): Promise<CompressedChatImage> {
  const image = await loadImage(src);
  const longest = Math.max(image.width, image.height) || 1;
  const scale = Math.min(1, maxEdge / longest);
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('这台设备的浏览器不支持图片处理');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(image, 0, 0, width, height);

  // 为保证跨云端视觉接口兼容性（部分 OpenAI 兼容网关不认 webp），默认 JPEG 0.82；若明显偏大再退回 WebP
  let dataUrl = canvas.toDataURL('image/jpeg', quality);
  let mimeType = 'image/jpeg';
  if (!dataUrl.startsWith('data:image/jpeg')) {
    const webp = canvas.toDataURL('image/webp', quality);
    if (webp.startsWith('data:image/webp')) {
      dataUrl = webp;
      mimeType = 'image/webp';
    }
  }
  return {
    dataUrl,
    mimeType,
    width,
    height,
    bytes: estimateDataUrlBytes(dataUrl)
  };
}

/** 压缩从文件选择器 / 相机 / 剪贴板拿到的 File 或 Blob */
export async function compressChatImageFile(file: Blob): Promise<CompressedChatImage> {
  const url = URL.createObjectURL(file);
  try {
    return await compressChatImageSource(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** 通过 uni.chooseImage 兼容拍照与相册多选，并自动压缩 */
export function pickChatImages(options: {
  count?: number;
  sourceType?: Array<'album' | 'camera'>;
} = {}): Promise<CompressedChatImage[]> {
  const maxCount = Math.max(1, Math.min(MAX_CHAT_IMAGES_PER_MESSAGE, options.count ?? MAX_CHAT_IMAGES_PER_MESSAGE));
  const sourceType = options.sourceType && options.sourceType.length > 0
    ? options.sourceType
    : (['album', 'camera'] as Array<'album' | 'camera'>);

  return new Promise((resolve, reject) => {
    if (typeof uni === 'undefined' || typeof uni.chooseImage !== 'function') {
      reject(new Error('当前环境不支持选择图片'));
      return;
    }
    uni.chooseImage({
      count: maxCount,
      sizeType: ['compressed'],
      sourceType,
      success: async (res) => {
        const rawFiles = (res as unknown as { tempFiles?: Array<File | { path?: string }> }).tempFiles ?? [];
        const tempPaths = Array.isArray(res.tempFilePaths) ? res.tempFilePaths : [];
        const results: CompressedChatImage[] = [];
        const total = Math.min(maxCount, Math.max(tempPaths.length, rawFiles.length));
        try {
          for (let i = 0; i < total; i += 1) {
            const rf = rawFiles[i];
            if (typeof Blob !== 'undefined' && rf instanceof Blob) {
              results.push(await compressChatImageFile(rf));
            } else {
              const path = tempPaths[i] || (rf && typeof rf === 'object' && 'path' in rf ? String(rf.path || '') : '');
              if (path) {
                results.push(await compressChatImageSource(path));
              }
            }
          }
          resolve(results);
        } catch (err) {
          reject(err);
        }
      },
      fail: (err) => {
        const msg = String((err as { errMsg?: string })?.errMsg ?? '');
        if (/cancel/i.test(msg)) {
          resolve([]);
          return;
        }
        reject(new Error(msg || '未获取到图片'));
      }
    });
  });
}

/** 从浏览器 paste 事件里提取剪贴板中的图片文件 */
export function extractImagesFromClipboardEvent(event: ClipboardEvent, maxCount = MAX_CHAT_IMAGES_PER_MESSAGE): File[] {
  const items = event?.clipboardData?.items;
  if (!items) return [];
  const files: File[] = [];
  for (let i = 0; i < items.length && files.length < maxCount; i += 1) {
    const item = items[i];
    if (item.kind === 'file' && item.type.startsWith('image/')) {
      const f = item.getAsFile();
      if (f) files.push(f);
    }
  }
  return files;
}
