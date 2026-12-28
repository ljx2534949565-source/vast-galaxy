/**
 * v6.2.0 跨模块共享契约：
 * - 多模态图片轻量引用（绝不含 Base64 / dataURL，仅存 IndexedDB 键与元信息）
 * - 多会话分槽持久化元数据与存储键
 * - 纸质文章拍照转录 -> 真题工坊一键导入桥接契约
 * - 防 Base64 落盘检测工具
 */

export type ChatImageMimeType = 'image/jpeg' | 'image/webp' | 'image/png';

/**
 * 存入 localStorage / 会话 JSON / 真题存档的图片引用。
 * 硬红线：禁止在此结构中添加 dataUrl / base64 字段，图像二进制仅存 IndexedDB（imageStore）。
 */
export interface ChatImageRef {
  imageId: string;
  width: number;
  height: number;
  mimeType: ChatImageMimeType;
  sizeBytes: number;
  createdAt: number;
  label?: string;
}

export const CHAT_SESSIONS_STORAGE_KEY = 'ky_v1_chat_sessions';
export const CHAT_ACTIVE_SESSION_KEY = 'ky_v1_chat_active_session';
export const PENDING_EXAM_IMPORT_KEY = 'ky_v1_pending_exam_import';
export const MAX_CHAT_ATTACHMENTS = 4;

export interface ChatSessionMeta {
  id: string;
  title: string;
  autoTitled?: boolean;
  pinned?: boolean;
  createdAt: number;
  updatedAt: number;
  unread?: boolean;
}

export interface PendingExamImportPayload {
  title?: string;
  paragraphs: string[];
  source: 'photo_transcribe' | 'ai_chat';
  createdAt: number;
}

export interface TranscribedReadingDraft {
  title: string;
  paragraphs: string[];
  wordCount: number;
}

const VALID_IMAGE_MIMES = new Set<ChatImageMimeType>(['image/jpeg', 'image/webp', 'image/png']);
const DATA_IMAGE_URI_RE = /data:image\/[a-zA-Z0-9.+-]+;base64,/i;

export function isValidChatImageRef(value: unknown): value is ChatImageRef {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const raw = value as Record<string, unknown>;
  const imageId = typeof raw.imageId === 'string' ? raw.imageId.trim() : '';
  if (!imageId || imageId.length > 120 || DATA_IMAGE_URI_RE.test(imageId)) return false;
  const width = Number(raw.width);
  const height = Number(raw.height);
  const sizeBytes = Number(raw.sizeBytes);
  const createdAt = Number(raw.createdAt);
  const mimeType = raw.mimeType as ChatImageMimeType;
  if (!VALID_IMAGE_MIMES.has(mimeType)) return false;
  if (!Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0) return false;
  if (!Number.isFinite(sizeBytes) || sizeBytes < 0) return false;
  if (!Number.isFinite(createdAt) || createdAt < 0) return false;
  return true;
}

/** 清洗图片引用列表：剔除任何非法项与潜在 Base64 字段，仅保留白名单元数据 */
export function sanitizeChatImageRefs(value: unknown, maxCount = MAX_CHAT_ATTACHMENTS): ChatImageRef[] {
  if (!Array.isArray(value)) return [];
  const out: ChatImageRef[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    if (!isValidChatImageRef(item)) continue;
    const id = item.imageId.trim();
    if (seen.has(id)) continue;
    seen.add(id);
    const label = typeof item.label === 'string' && !DATA_IMAGE_URI_RE.test(item.label)
      ? item.label.trim().slice(0, 80)
      : '';
    out.push({
      imageId: id,
      width: Math.max(1, Math.round(item.width)),
      height: Math.max(1, Math.round(item.height)),
      mimeType: item.mimeType,
      sizeBytes: Math.max(0, Math.round(item.sizeBytes)),
      createdAt: Math.max(0, Math.floor(item.createdAt)),
      ...(label ? { label } : {})
    });
    if (out.length >= maxCount) break;
  }
  return out;
}

/** 检测任意对象/字符串中是否误混入了图片 Base64（红线自检） */
export function containsBase64Image(value: unknown): boolean {
  if (typeof value === 'string') return DATA_IMAGE_URI_RE.test(value);
  if (!value || typeof value !== 'object') return false;
  if (Array.isArray(value)) return value.some((item) => containsBase64Image(item));
  for (const v of Object.values(value as Record<string, unknown>)) {
    if (containsBase64Image(v)) return true;
  }
  return false;
}

/** 写入待导入真题工坊的纸质文章转录稿（仅存纯文本段落，不含图片） */
export function savePendingExamImport(payload: PendingExamImportPayload): boolean {
  const paragraphs = Array.isArray(payload.paragraphs)
    ? payload.paragraphs.map((p) => String(p ?? '').replace(/\s+/g, ' ').trim()).filter(Boolean)
    : [];
  if (!paragraphs.length) return false;
  const clean: PendingExamImportPayload = {
    ...(payload.title?.trim() ? { title: payload.title.trim().slice(0, 160) } : {}),
    paragraphs: paragraphs.slice(0, 20),
    source: payload.source === 'photo_transcribe' ? 'photo_transcribe' : 'ai_chat',
    createdAt: Number.isFinite(payload.createdAt) ? Math.floor(payload.createdAt) : Date.now()
  };
  try {
    uni.setStorageSync(PENDING_EXAM_IMPORT_KEY, clean);
    return true;
  } catch {
    return false;
  }
}

export function peekPendingExamImport(): PendingExamImportPayload | null {
  try {
    const raw = uni.getStorageSync(PENDING_EXAM_IMPORT_KEY);
    if (!raw || typeof raw !== 'object') return null;
    const item = raw as Partial<PendingExamImportPayload>;
    const paragraphs = Array.isArray(item.paragraphs)
      ? item.paragraphs.map((p) => String(p ?? '').trim()).filter(Boolean)
      : [];
    if (!paragraphs.length) return null;
    return {
      ...(typeof item.title === 'string' && item.title.trim() ? { title: item.title.trim().slice(0, 160) } : {}),
      paragraphs,
      source: item.source === 'photo_transcribe' ? 'photo_transcribe' : 'ai_chat',
      createdAt: Number.isFinite(Number(item.createdAt)) ? Number(item.createdAt) : Date.now()
    };
  } catch {
    return null;
  }
}

/** 读取并立即消费待导入的转录稿（避免重复弹窗） */
export function consumePendingExamImport(): PendingExamImportPayload | null {
  const data = peekPendingExamImport();
  if (!data) return null;
  try {
    uni.removeStorageSync(PENDING_EXAM_IMPORT_KEY);
  } catch {
    // 忽略清理异常
  }
  return data;
}

/**
 * 从 AI 转录回复中提取规整英文阅读段落：
 * 1. 优先解析标准协议块 <<<EXAM_IMPORT>>> ... <<<END_EXAM_IMPORT>>>（支持 JSON 或 Title + 段落文本）。
 * 2. 兜底识别连续英文长段落（总词数 >= 45 词且英文占比 >= 70%）。
 */
export function extractTranscribedReading(rawText: string): TranscribedReadingDraft | null {
  const text = String(rawText ?? '').trim();
  if (!text) return null;

  const markerMatch = /<<<EXAM_IMPORT>>>([\s\S]*?)<<<END_EXAM_IMPORT>>>/i.exec(text);
  if (markerMatch) {
    const inner = markerMatch[1].trim();
    if (inner.startsWith('{')) {
      try {
        const parsed = JSON.parse(inner) as Record<string, unknown>;
        const paragraphs = Array.isArray(parsed.paragraphs)
          ? parsed.paragraphs.map((p) => String(p ?? '').replace(/\s+/g, ' ').trim()).filter(Boolean)
          : [];
        if (paragraphs.length > 0) {
          const title = typeof parsed.title === 'string' ? parsed.title.trim().slice(0, 160) : '';
          const wordCount = paragraphs.join(' ').split(/\s+/).filter(Boolean).length;
          return { title: title || '纸质转录阅读文章', paragraphs, wordCount };
        }
      } catch {
        // 降级按纯文本段解析
      }
    }
    const lines = inner
      .split(/\r?\n\s*\r?\n/)
      .map((block) => block.replace(/\s+/g, ' ').trim())
      .filter(Boolean);
    if (lines.length > 0) {
      let title = '纸质转录阅读文章';
      let paragraphs = lines;
      const firstTitleMatch = /^(?:title|标题)\s*[:：]\s*(.+)$/i.exec(lines[0]);
      if (firstTitleMatch) {
        title = firstTitleMatch[1].trim().slice(0, 160) || title;
        paragraphs = lines.slice(1);
      } else if (lines.length >= 2 && lines[0].length <= 100 && !/[.!?]$/.test(lines[0])) {
        title = lines[0];
        paragraphs = lines.slice(1);
      }
      if (paragraphs.length > 0) {
        const wordCount = paragraphs.join(' ').split(/\s+/).filter(Boolean).length;
        return { title, paragraphs, wordCount };
      }
    }
  }

  // 兜底：识别规整英文段落块（至少 45 词且不含明显代码围栏）
  const stripped = text.replace(/```[\s\S]*?```/g, '\n');
  const candidateParagraphs = stripped
    .split(/\r?\n\s*\r?\n/)
    .map((block) => block.replace(/\s+/g, ' ').trim())
    .filter((block) => {
      if (block.length < 40) return false;
      const latinChars = (block.match(/[A-Za-z]/g) || []).length;
      const cjkChars = (block.match(/[\u4e00-\u9fff]/g) || []).length;
      return latinChars >= 30 && latinChars > cjkChars * 3;
    });

  if (candidateParagraphs.length === 0) return null;
  const wordCount = candidateParagraphs.join(' ').split(/\s+/).filter(Boolean).length;
  if (wordCount < 45) return null;
  return {
    title: '纸质转录阅读文章',
    paragraphs: candidateParagraphs.slice(0, 16),
    wordCount
  };
}
