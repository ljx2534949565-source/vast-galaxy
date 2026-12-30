import type { AiToolId } from '@/utils/aiComplexity';
import type { ChatImageRef, ChatSessionMeta } from '@/utils/chatContracts';

export type AiOrbMode = 'chat' | 'story';
export type AiChatPhase = 'idle' | 'thinking' | 'tool' | 'streaming';

export interface AiChatReceiptItem {
  id: string;
  toolId: AiToolId;
  group: 'read' | 'write';
  ok: boolean;
  summary: string;
  blocked?: boolean;
  undoLabel?: string;
  undoPayload?: Record<string, unknown>;
  undone?: boolean;
  /** 可点击跳转定位的目标词条元信息（如 add_custom_word / favorite_word / lookup_word_location） */
  targetWord?: string;
  targetWordId?: number;
  targetTier?: 'extended' | 'beyond';
}

export interface AiRuntimeSource {
  title: string;
  url?: string;
  snippet?: string;
}

export interface AiRuntimeMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  at: number;
  pending?: boolean;
  failed?: boolean;
  truncated?: boolean;
  followUps?: string[];
  receipts?: AiChatReceiptItem[];
  sources?: AiRuntimeSource[];
  contextLabel?: string;
  model?: string;
  /** 仅存轻量 ChatImageRef，严禁含 Base64 / dataUrl */
  images?: ChatImageRef[];
}

export interface AiChatSession extends ChatSessionMeta {
  id: string;
  title: string;
  autoTitled?: boolean;
  pinned?: boolean;
  createdAt: number;
  updatedAt: number;
  unread: boolean;
  messages: AiRuntimeMessage[];
}

export interface SessionRunState {
  phase: AiChatPhase;
  sending: boolean;
  activeToolName: string;
  statusText: string;
  lastError: string;
  startedAt: number;
}

export interface SendMessageOptions {
  engine?: 'cloud' | 'local';
  source?: 'panel' | 'orb';
  /** 超时硬熔断（毫秒），省略时默认 JSON 45s / 流式 95s（带图默认 120s） */
  timeoutMs?: number;
  /** 若目标会话已有旧请求卡住/运行中，先中止旧请求再立刻发起新提问 */
  forceInterrupt?: boolean;
  /** 随本条用户消息发送的轻量图片引用（原图已存 IndexedDB） */
  images?: ChatImageRef[];
  /** 指定目标会话 ID，省略时默认当前激活会话 */
  sessionId?: string;
}

export interface ThrottledContentWriter {
  push: (text: string) => void;
  flush: () => void;
  dispose: () => void;
}

export const DEFAULT_SESSION_TITLE = '新话题';
export const MAX_SESSION_TITLE_LEN = 40;
export const AUTO_TITLE_MAX_LEN = 18;
export const MAX_SESSIONS_KEEP = 60;
export const CLOUD_JSON_TIMEOUT_MS = 45000;
export const CLOUD_FOLLOWUP_TIMEOUT_MS = 55000;
export const STALE_CHAT_LOCK_MS = 120000;
export const STREAM_RENDER_THROTTLE_MS = 40;
export const MAX_TOOLS_PER_ROUND = 12;
export const DATA_IMAGE_URI_GLOBAL_RE = /data:image\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/=]+/gi;
