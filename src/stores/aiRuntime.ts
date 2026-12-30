import { defineStore } from 'pinia';
import { getRareMeaning } from '@/data/rareMeanings';
import {
  customWordTierLabel,
  findAnyWordByText,
  findCoreWordByText,
  findCustomWordByText,
  formatWordLocation,
  isCustomWord,
  wordById
} from '@/utils/wordLookup';
import { useAiContextStore } from '@/stores/aiContext';
import { useExamStore } from '@/stores/exam';
import { useLabStore } from '@/stores/lab';
import { useProgressStore } from '@/stores/progress';
import { useSettingsStore } from '@/stores/settings';
import {
  getVisionStatus,
  isUnsupportedReasoningParamError,
  isValidApiKey,
  stripReasoningEffortParams
} from '@/utils/ai';
import {
  buildAgentRequestBody,
  buildAgentSystemPrompt,
  executeAiToolCall,
  getActiveAiTools,
  parseToolCallsFromResponse,
  runToolFollowUp,
  sanitizeAssistantOutput,
  type AgentMessage,
  type AiToolRuntime
} from '@/utils/aiAgentTools';
import { canUseWebSearch, searchWebGeneral } from '@/utils/webSearch';
import type { AiToolId } from '@/utils/aiComplexity';
import {
  CHAT_CONTEXT,
  CHAT_KEEP,
  FOLLOWUP_PROMPT,
  buildContinuePrompt,
  describeHttpError,
  formatTurnContentForApi,
  parseFollowUps,
  readChat,
  readSystemPrompt,
  requestFollowUps,
  resolveEndpoint,
  saveChat,
  translateNetworkError,
  type ChatTurn
} from '@/utils/chat';
import {
  CHAT_ACTIVE_SESSION_KEY,
  CHAT_SESSIONS_STORAGE_KEY,
  MAX_CHAT_ATTACHMENTS,
  containsBase64Image,
  sanitizeChatImageRefs,
  type ChatImageRef,
  type ChatSessionMeta
} from '@/utils/chatContracts';
import {
  cancelCloudStream,
  streamAgentRequest,
  streamChat,
  type StreamAgentResult
} from '@/utils/cloudStream';
import { lookupCoreWord } from '@/utils/examPlugins/readingPartA';
import { localDateKey } from '@/utils/heatmap';
import { deleteImages, getImageDataUrl } from '@/utils/imageStore';
import {
  generate as localGenerate,
  generateStream as localGenerateStream,
  runLocalExclusive
} from '@/utils/localModel';
import type { CustomWordItem, WordItem } from '@/utils/quiz';
import { appendStoryRecord, deleteStoryRecord, getStoryHistory } from '@/utils/storage';
import {
  buildStoryPrompt,
  normalizeStoryStyle,
  pickStoryWords,
  type StoryRecord,
  type StoryStyle
} from '@/utils/storyTheater';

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

const DEFAULT_SESSION_TITLE = '新话题';
const MAX_SESSION_TITLE_LEN = 40;
const AUTO_TITLE_MAX_LEN = 18;
const MAX_SESSIONS_KEEP = 60;
const CLOUD_JSON_TIMEOUT_MS = 45000;
const CLOUD_VISION_JSON_TIMEOUT_MS = 90000;
const CLOUD_FOLLOWUP_TIMEOUT_MS = 55000;
const STALE_CHAT_LOCK_MS = 120000;
const STREAM_RENDER_THROTTLE_MS = 40;
const MAX_TOOLS_PER_ROUND = 12;
const DATA_IMAGE_URI_GLOBAL_RE = /data:image\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/=]+/gi;

interface ThrottledContentWriter {
  push: (text: string) => void;
  flush: () => void;
  dispose: () => void;
}

/** 32~50ms 批处理节流写回：首字零延迟落地，后续高频 token 按 40ms 合批，结束/出错时立即 flush */
function createThrottledContentWriter(
  apply: (text: string) => void,
  intervalMs = STREAM_RENDER_THROTTLE_MS
): ThrottledContentWriter {
  let latest: string | null = null;
  let lastAppliedAt = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let disposed = false;

  const flushNow = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    if (disposed || latest === null) return;
    const text = latest;
    latest = null;
    lastAppliedAt = Date.now();
    apply(text);
  };

  return {
    push(text: string) {
      if (disposed) return;
      latest = text;
      const elapsed = Date.now() - lastAppliedAt;
      if (lastAppliedAt === 0 || elapsed >= intervalMs) {
        flushNow();
        return;
      }
      if (timer === null) {
        timer = setTimeout(flushNow, Math.max(16, intervalMs - elapsed));
      }
    },
    flush() {
      flushNow();
    },
    dispose() {
      disposed = true;
      latest = null;
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
    }
  };
}

/** 按 sessionId 严格隔离的运行序列号、追问序列号与中止控制器（禁止全局单变量互相踩踏） */
const sessionRunSeqMap = new Map<string, number>();
const sessionFollowUpSeqMap = new Map<string, number>();
const sessionAbortMap = new Map<string, AbortController>();
const activeCloudStreamSessions = new Set<string>();
let storyRunSeq = 0;

function nextSessionRunSeq(sessionId: string): number {
  const next = (sessionRunSeqMap.get(sessionId) ?? 0) + 1;
  sessionRunSeqMap.set(sessionId, next);
  return next;
}

function getSessionRunSeq(sessionId: string): number {
  return sessionRunSeqMap.get(sessionId) ?? 0;
}

function nextSessionFollowUpSeq(sessionId: string): number {
  const next = (sessionFollowUpSeqMap.get(sessionId) ?? 0) + 1;
  sessionFollowUpSeqMap.set(sessionId, next);
  return next;
}

function getSessionFollowUpSeq(sessionId: string): number {
  return sessionFollowUpSeqMap.get(sessionId) ?? 0;
}

function abortSessionFetch(sessionId: string): void {
  const controller = sessionAbortMap.get(sessionId);
  if (controller) {
    sessionAbortMap.delete(sessionId);
    try {
      controller.abort();
    } catch {
      // 忽略已中止异常
    }
  }
}

function createEmptyRunState(): SessionRunState {
  return {
    phase: 'idle',
    sending: false,
    activeToolName: '',
    statusText: '',
    lastError: '',
    startedAt: 0
  };
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function stripBase64FromText(text: string): string {
  if (!text || !containsBase64Image(text)) return text;
  return text.replace(DATA_IMAGE_URI_GLOBAL_RE, '[图片]');
}

function deriveAutoTitle(prompt: string, images?: ChatImageRef[]): string {
  const cleaned = stripBase64FromText(String(prompt ?? ''))
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned) {
    return cleaned.slice(0, AUTO_TITLE_MAX_LEN);
  }
  const firstLabel = images?.[0]?.label?.trim();
  if (firstLabel) {
    return stripBase64FromText(firstLabel).slice(0, AUTO_TITLE_MAX_LEN) || '识图对话';
  }
  return '识图对话';
}

function createBlankSession(title?: string, now = Date.now()): AiChatSession {
  const trimmed = typeof title === 'string'
    ? stripBase64FromText(title).replace(/\s+/g, ' ').trim().slice(0, MAX_SESSION_TITLE_LEN)
    : '';
  return {
    id: makeId('sess'),
    title: trimmed || DEFAULT_SESSION_TITLE,
    autoTitled: !trimmed,
    pinned: false,
    createdAt: now,
    updatedAt: now,
    unread: false,
    messages: []
  };
}

function sanitizeRuntimeMessageForStorage(msg: AiRuntimeMessage): AiRuntimeMessage | null {
  if (!msg || (msg.role !== 'user' && msg.role !== 'assistant')) return null;
  if (msg.pending) return null;
  const content = stripBase64FromText(typeof msg.content === 'string' ? msg.content : '');
  const images = sanitizeChatImageRefs(msg.images, MAX_CHAT_ATTACHMENTS);
  if (!content.trim() && images.length === 0) return null;

  const followUps = Array.isArray(msg.followUps)
    ? msg.followUps
      .filter((q): q is string => typeof q === 'string' && q.trim().length > 0)
      .map((q) => stripBase64FromText(q.trim()))
      .slice(0, 2)
    : undefined;

  const receipts = Array.isArray(msg.receipts)
    ? msg.receipts
      .filter((r) => r && typeof r === 'object' && typeof r.summary === 'string')
      .map((r) => ({
        id: typeof r.id === 'string' && r.id ? r.id : makeId('rc'),
        toolId: r.toolId,
        group: r.group === 'write' ? 'write' as const : 'read' as const,
        ok: Boolean(r.ok),
        summary: stripBase64FromText(r.summary),
        ...(r.blocked ? { blocked: true } : {}),
        ...(r.undoLabel ? { undoLabel: stripBase64FromText(r.undoLabel) } : {}),
        ...(r.undoPayload && !containsBase64Image(r.undoPayload) ? { undoPayload: r.undoPayload } : {}),
        ...(r.undone ? { undone: true } : {}),
        ...(typeof r.targetWord === 'string' && r.targetWord.trim()
          ? { targetWord: stripBase64FromText(r.targetWord.trim()) }
          : {}),
        ...(Number.isFinite(Number(r.targetWordId)) && Number(r.targetWordId) > 0
          ? { targetWordId: Math.floor(Number(r.targetWordId)) }
          : {}),
        ...(r.targetTier === 'extended' || r.targetTier === 'beyond'
          ? { targetTier: r.targetTier }
          : {})
      }))
    : undefined;

  const sources = Array.isArray(msg.sources)
    ? msg.sources
      .filter((s) => s && typeof s === 'object' && (s.title || s.url))
      .map((s) => ({
        title: stripBase64FromText(String(s.title ?? '')),
        ...(typeof s.url === 'string' && s.url ? { url: stripBase64FromText(s.url) } : {}),
        ...(typeof s.snippet === 'string' && s.snippet ? { snippet: stripBase64FromText(s.snippet) } : {})
      }))
      .slice(0, 8)
    : undefined;

  return {
    id: typeof msg.id === 'string' && msg.id.trim() ? msg.id.trim() : makeId(msg.role === 'user' ? 'u' : 'a'),
    role: msg.role,
    content,
    at: Number.isFinite(Number(msg.at)) && Number(msg.at) >= 0 ? Math.floor(Number(msg.at)) : 0,
    ...(msg.failed ? { failed: true } : {}),
    ...(msg.truncated ? { truncated: true } : {}),
    ...(followUps && followUps.length ? { followUps } : {}),
    ...(receipts && receipts.length ? { receipts } : {}),
    ...(sources && sources.length ? { sources } : {}),
    ...(typeof msg.contextLabel === 'string' && msg.contextLabel.trim()
      ? { contextLabel: stripBase64FromText(msg.contextLabel.trim()) }
      : {}),
    ...(typeof msg.model === 'string' && msg.model.trim()
      ? { model: stripBase64FromText(msg.model.trim()) }
      : {}),
    ...(images.length > 0 ? { images } : {})
  };
}

function sanitizeStoredSessions(raw: unknown): AiChatSession[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: AiChatSession[] = [];
  const fallbackNow = Date.now();

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<AiChatSession>;
    const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim().slice(0, 80) : makeId('sess');
    if (seen.has(id)) continue;
    seen.add(id);

    const rawMsgs = Array.isArray(obj.messages) ? obj.messages : [];
    const cleanMsgs: AiRuntimeMessage[] = [];
    for (const m of rawMsgs) {
      const cleaned = sanitizeRuntimeMessageForStorage(m as AiRuntimeMessage);
      if (cleaned) cleanMsgs.push(cleaned);
    }
    const slicedMsgs = cleanMsgs.slice(-CHAT_KEEP);
    while (slicedMsgs.length && slicedMsgs[0].role !== 'user') slicedMsgs.shift();

    const createdAt = Number.isFinite(Number(obj.createdAt)) && Number(obj.createdAt) >= 0
      ? Math.floor(Number(obj.createdAt))
      : (slicedMsgs[0]?.at || fallbackNow);
    const updatedAt = Number.isFinite(Number(obj.updatedAt)) && Number(obj.updatedAt) >= 0
      ? Math.floor(Number(obj.updatedAt))
      : (slicedMsgs[slicedMsgs.length - 1]?.at || createdAt);

    const rawTitle = typeof obj.title === 'string'
      ? stripBase64FromText(obj.title).replace(/\s+/g, ' ').trim().slice(0, MAX_SESSION_TITLE_LEN)
      : '';

    out.push({
      id,
      title: rawTitle || DEFAULT_SESSION_TITLE,
      autoTitled: obj.autoTitled !== false,
      pinned: obj.pinned === true,
      createdAt,
      updatedAt,
      unread: obj.unread === true,
      messages: slicedMsgs
    });

    if (out.length >= MAX_SESSIONS_KEEP) break;
  }

  return out;
}

function turnsToRuntimeMessages(turns: ChatTurn[]): AiRuntimeMessage[] {
  const result: AiRuntimeMessage[] = [];
  for (let idx = 0; idx < turns.length; idx += 1) {
    const turn = turns[idx];
    if (turn.role !== 'user' && turn.role !== 'assistant') continue;
    const at = Number.isFinite(turn.at) && turn.at >= 0 ? Math.floor(turn.at) : 0;
    const images = sanitizeChatImageRefs(turn.images, MAX_CHAT_ATTACHMENTS);
    const content = stripBase64FromText(typeof turn.content === 'string' ? turn.content : '');
    if (!content.trim() && images.length === 0) continue;
    result.push({
      id: `lab_${at}_${idx}_${turn.role}`,
      role: turn.role,
      content,
      at,
      ...(turn.failed ? { failed: true } : {}),
      ...(turn.truncated ? { truncated: true } : {}),
      ...(turn.followUps?.length ? { followUps: [...turn.followUps] } : {}),
      ...(images.length > 0 ? { images } : {})
    });
  }
  return result;
}

function runtimeMessagesToTurns(messages: AiRuntimeMessage[]): ChatTurn[] {
  const turns: ChatTurn[] = [];
  for (const msg of messages) {
    if (msg.pending) continue;
    const content = stripBase64FromText(typeof msg.content === 'string' ? msg.content : '');
    const images = sanitizeChatImageRefs(msg.images, MAX_CHAT_ATTACHMENTS);
    if (!content.trim() && images.length === 0) continue;
    turns.push({
      role: msg.role,
      content,
      at: msg.at,
      ...(msg.failed ? { failed: true } : {}),
      ...(msg.truncated ? { truncated: true } : {}),
      ...(msg.followUps?.length ? { followUps: [...msg.followUps] } : {}),
      ...(images.length > 0 ? { images } : {})
    });
  }
  const sliced = turns.slice(-CHAT_KEEP);
  while (sliced.length && sliced[0].role !== 'user') sliced.shift();
  return sliced;
}

function collectSessionImageIds(messages: AiRuntimeMessage[]): string[] {
  const ids = new Set<string>();
  for (const msg of messages) {
    if (!Array.isArray(msg.images)) continue;
    for (const ref of msg.images) {
      if (ref?.imageId) ids.add(ref.imageId);
    }
  }
  return Array.from(ids);
}

function collectReferencedImageIds(sessions: AiChatSession[], excludeSessionId?: string): Set<string> {
  const kept = new Set<string>();
  for (const sess of sessions) {
    if (excludeSessionId && sess.id === excludeSessionId) continue;
    for (const msg of sess.messages) {
      if (!Array.isArray(msg.images)) continue;
      for (const ref of msg.images) {
        if (ref?.imageId) kept.add(ref.imageId);
      }
    }
  }
  return kept;
}

async function loadImageDataUrlsMap(turns: ChatTurn[]): Promise<Map<string, string>> {
  const needed = new Set<string>();
  for (const turn of turns) {
    if (!Array.isArray(turn.images)) continue;
    for (const ref of turn.images) {
      if (ref?.imageId) needed.add(ref.imageId);
    }
  }
  const map = new Map<string, string>();
  if (needed.size === 0) return map;
  const entries = await Promise.all(
    Array.from(needed).map(async (id) => {
      try {
        const url = await getImageDataUrl(id);
        return [id, url] as const;
      } catch {
        return [id, null] as const;
      }
    })
  );
  for (const [id, url] of entries) {
    if (typeof url === 'string' && url.trim()) {
      map.set(id, url.trim());
    }
  }
  return map;
}

function isFinishReasonLength(payload: unknown): boolean {
  if (!payload || typeof payload !== 'object') return false;
  const choices = (payload as Record<string, unknown>).choices;
  if (!Array.isArray(choices) || !choices.length) return false;
  const raw = (choices[0] as Record<string, unknown>)?.finish_reason;
  return typeof raw === 'string' && raw.trim().toLowerCase() === 'length';
}

interface NativeHttp {
  post: (options: Record<string, unknown>) => Promise<{ status?: number; data?: unknown }>;
}

function getNativeHttp(): NativeHttp | null {
  if (typeof window === 'undefined') return null;
  const cap = (window as unknown as {
    Capacitor?: { isNativePlatform?: () => boolean; Plugins?: { CapacitorHttp?: NativeHttp } };
  })?.Capacitor;
  if (!cap?.isNativePlatform?.()) return null;
  return cap.Plugins?.CapacitorHttp ?? null;
}

async function postCloudJson(
  sessionId: string,
  url: string,
  headers: Record<string, string>,
  body: Record<string, unknown>,
  timeoutMs = CLOUD_JSON_TIMEOUT_MS
): Promise<{ ok: boolean; status?: number; payload?: unknown; error?: string }> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  if (controller) {
    sessionAbortMap.set(sessionId, controller);
  }
  let timedOut = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  try {
    const native = getNativeHttp();
    let status = 0;
    let rawData: unknown = null;
    let rawText = '';

    if (native) {
      // Android CapacitorHttp 不支持 AbortController.signal，用 JS 层 Promise.race 实现硬超时与手动中止
      const guardPromise = new Promise<never>((_, reject) => {
        const makeAbortError = (msg: string) => {
          const e = new Error(msg);
          e.name = 'AbortError';
          return e;
        };
        timer = setTimeout(() => {
          timedOut = true;
          reject(makeAbortError('请求超时，已自动中断，请点击重试。'));
        }, timeoutMs);
        if (controller) {
          controller.signal.addEventListener(
            'abort',
            () => {
              reject(makeAbortError('已停止生成'));
            },
            { once: true }
          );
        }
      });

      const res = await Promise.race([
        native.post({
          url,
          headers,
          data: body,
          connectTimeout: 15000,
          readTimeout: timeoutMs
        }),
        guardPromise
      ]);
      status = Number(res?.status) || 0;
      rawData = res?.data;
      rawText = typeof rawData === 'string' ? rawData : JSON.stringify(rawData ?? '');
    } else {
      if (controller) {
        timer = setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, timeoutMs);
      }
      const res = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        signal: controller?.signal
      });
      status = res.status;
      rawText = await res.text();
    }

    if (status < 200 || status >= 300) {
      return { ok: false, status, error: describeHttpError(status, rawText) };
    }

    if (rawData && typeof rawData === 'object') {
      return { ok: true, status, payload: rawData };
    }
    try {
      return { ok: true, status, payload: JSON.parse(rawText) };
    } catch {
      return { ok: true, status, payload: rawText };
    }
  } catch (err) {
    const name = (err as Error)?.name;
    if (name === 'AbortError') {
      return {
        ok: false,
        error: timedOut ? '请求超时，已自动中断，请点击重试。' : '请求已停止，请按需重试。'
      };
    }
    return {
      ok: false,
      error: translateNetworkError((err as Error)?.message ?? String(err), url)
    };
  } finally {
    if (timer !== null) clearTimeout(timer);
    if (controller && sessionAbortMap.get(sessionId) === controller) {
      sessionAbortMap.delete(sessionId);
    }
  }
}

function buildToolRuntime(
  onSources?: (items: AiRuntimeSource[]) => void,
  options?: { hasImages?: boolean }
): AiToolRuntime {
  const progress = useProgressStore();
  const exam = useExamStore();
  const lab = useLabStore();
  const settings = useSettingsStore();
  const aiContext = useAiContextStore();

  return {
    getStudySummary: () => {
      if (!progress.loaded) progress.init();
      if (!exam.loaded) exam.init();
      const todayKey = localDateKey();
      const todayLog = progress.dailyLog[todayKey];
      const wanted = progress.wantedWords(8).map((w) => ({
        word: w.word,
        meaning: w.meaning,
        wrongCount: progress.wrongCountOf(w.id)
      }));
      return {
        totalWords: progress.total,
        mastered: progress.mastered,
        learning: progress.learning,
        dueCount: progress.dueCount,
        mistakeCount: progress.mistakes.length,
        customWordsCount: progress.customWordsCount,
        extendedWordsCount: progress.extendedWordsCount,
        beyondWordsCount: progress.beyondWordsCount,
        todayStudied: todayLog?.studied ?? 0,
        todayCorrect: todayLog?.correct ?? 0,
        topWeakWords: wanted,
        examArchiveCount: exam.archive.length,
        examWrongCount: exam.wrongQuestions.length
      };
    },
    getCurrentContext: () => {
      if (settings.aiFeatures.aiCurrentContext === false) {
        return { disabled: true, note: '用户已关闭当前上下文读取开关。' };
      }
      return {
        context: aiContext.current,
        summary: aiContext.formatContextSummary()
      };
    },
    lookupWordLocation: ({ word }) => {
      if (!progress.loaded) progress.init();
      const hit = findAnyWordByText(word) ?? lookupCoreWord(word);
      const rare = getRareMeaning(word);
      if (!hit) {
        return { found: false, word, message: '未在核心 2192 词库及扩展生词库中找到该词。', rare };
      }
      const custom = isCustomWord(hit);
      const location = formatWordLocation(hit);
      return {
        found: true,
        wordId: hit.id,
        word: hit.word,
        phonetic: hit.phonetic,
        pos: hit.pos,
        meaning: hit.meaning,
        unit: hit.unit,
        lesson: hit.lesson ?? null,
        isCustom: custom,
        ...(custom ? { tier: hit.tier ?? 'extended', tierLabel: customWordTierLabel(hit.tier) } : {}),
        location,
        wrongCount: progress.wrongCountOf(hit.id),
        favorite: progress.isWordFavorite(hit.id),
        note: progress.getWordNote(hit.id) || '',
        rare
      };
    },
    getExamMistakes: ({ limit = 5 }) => {
      if (!exam.loaded) exam.init();
      const cap = Math.max(1, Math.min(15, Math.floor(limit)));
      return exam.wrongQuestions.slice(0, cap);
    },
    webSearch: async ({ query }) => {
      const res = await searchWebGeneral(query, {
        networkEnabled: lab.ai.network === true,
        webSearchEnabled: settings.webSearchEnabled === true,
        provider: settings.webSearchProvider,
        apiKey: settings.webSearchKey,
        endpoint: settings.webSearchEndpoint
      });
      if (res.ok && res.snippets.length > 0 && onSources) {
        onSources(res.snippets.map((item) => ({
          title: item.title,
          ...(item.url ? { url: item.url } : {}),
          ...(item.snippet ? { snippet: item.snippet } : {})
        })));
      }
      return res;
    },
    favoriteWord: ({ word, note }) => {
      if (!progress.loaded) progress.init();
      const hit = findAnyWordByText(word) ?? lookupCoreWord(word);
      if (!hit) {
        throw new Error(`未在核心词库或扩展生词库中找到单词「${word}」`);
      }
      const prevFav = progress.isWordFavorite(hit.id);
      const prevNote = progress.getWordNote(hit.id) || '';
      progress.setWordFavorite(hit.id, true, note || prevNote || undefined);
      const custom = isCustomWord(hit);
      const kindLabel = custom ? customWordTierLabel(hit.tier) : '核心词';
      return {
        summary: `已收藏${kindLabel}「${hit.word}」${note ? `（笔记：${note}）` : ''}。`,
        data: {
          wordId: hit.id,
          word: hit.word,
          unit: hit.unit,
          lesson: hit.lesson,
          location: formatWordLocation(hit),
          isCustom: custom
        },
        undoLabel: `撤销收藏「${hit.word}」`,
        undoPayload: {
          action: 'unfavorite_word',
          wordId: hit.id,
          word: hit.word,
          prevFav,
          prevNote
        }
      };
    },
    addWordMistake: ({ word, reason }) => {
      if (!progress.loaded) progress.init();
      const hit = findAnyWordByText(word) ?? lookupCoreWord(word);
      if (!hit) {
        throw new Error(`未在核心词库或扩展生词库中找到单词「${word}」`);
      }
      const wasPresent = progress.mistakes.some((item) => item.wordId === hit.id);
      progress.recordMistake(hit.id, 'study');
      return {
        summary: `已将「${hit.word}」加入错题本${reason ? `（${reason}）` : ''}。`,
        data: {
          wordId: hit.id,
          word: hit.word,
          location: formatWordLocation(hit),
          isCustom: isCustomWord(hit)
        },
        undoLabel: `撤回错词「${hit.word}」`,
        undoPayload: {
          action: 'remove_word_mistake',
          wordId: hit.id,
          word: hit.word,
          wasPresent
        }
      };
    },
    addCustomWord: ({ word, meaning, tier, phonetic, pos, example, note, favorite, mistake }) => {
      if (!progress.loaded) progress.init();
      const existingCustom = findCustomWordByText(word);
      const prevFav = existingCustom ? progress.isWordFavorite(existingCustom.id) : false;
      const prevNote = existingCustom ? (progress.getWordNote(existingCustom.id) || '') : '';
      const prevMistakePresent = existingCustom
        ? progress.mistakes.some((item) => item.wordId === existingCustom.id)
        : false;

      const existingCore = findCoreWordByText(word);
      const prevCoreFav = existingCore ? progress.isWordFavorite(existingCore.id) : false;
      const prevCoreNote = existingCore ? (progress.getWordNote(existingCore.id) || '') : '';
      const prevCoreMistakePresent = existingCore
        ? progress.mistakes.some((item) => item.wordId === existingCore.id)
        : false;

      const wantFavorite = favorite === true;
      const wantMistake = mistake === true;
      const result = progress.addCustomWord({
        word,
        meaning,
        tier,
        phonetic,
        pos,
        example,
        note,
        source: options?.hasImages ? 'ai_scan' : 'ai_chat',
        favorite: wantFavorite,
        mistake: wantMistake
      });
      const w = result.word;
      const loc = formatWordLocation(w);

      if (result.status === 'core_hit') {
        const extras: string[] = [];
        if (wantFavorite) extras.push('已收藏');
        if (wantMistake) extras.push('已入错词本');
        return {
          summary: `「${w.word}」属于 2192 核心词库（${loc}）${extras.length ? `，${extras.join('、')}` : ''}。`,
          data: {
            status: result.status,
            wordId: w.id,
            word: w.word,
            unit: w.unit,
            lesson: w.lesson,
            location: loc,
            isCustom: false,
            addedFavorite: Boolean(result.addedFavorite),
            addedMistake: Boolean(result.addedMistake)
          },
          undoLabel: `撤销对核心词「${w.word}」的操作`,
          undoPayload: {
            action: 'unfavorite_word',
            wordId: w.id,
            word: w.word,
            prevFav: prevCoreFav,
            prevNote: prevCoreNote,
            addedMistake: Boolean(result.addedMistake),
            prevMistakePresent: prevCoreMistakePresent
          }
        };
      }

      const tierTag = customWordTierLabel(w.tier);
      if (result.status === 'updated' && result.prevSnapshot) {
        return {
          summary: `已更新${tierTag}「${w.word}」：${w.meaning}${wantFavorite ? '（已收藏）' : ''}${wantMistake ? '（已入错词本）' : ''}。`,
          data: {
            status: result.status,
            wordId: w.id,
            word: w.word,
            tier: w.tier,
            tierLabel: tierTag,
            location: loc,
            isCustom: true
          },
          undoLabel: `恢复${tierTag}「${w.word}」更新前内容`,
          undoPayload: {
            action: 'restore_custom_word',
            prevSnapshot: result.prevSnapshot,
            prevFav,
            prevNote,
            prevMistakePresent
          }
        };
      }

      return {
        summary: `已新增${tierTag}「${w.word}」：${w.meaning}${wantFavorite ? '（已收藏）' : ''}${wantMistake ? '（已入错词本）' : ''}。`,
        data: {
          status: result.status,
          wordId: w.id,
          word: w.word,
          tier: w.tier,
          tierLabel: tierTag,
          location: loc,
          isCustom: true
        },
        undoLabel: `撤回新增${tierTag}「${w.word}」`,
        undoPayload: {
          action: 'delete_custom_word',
          wordId: w.id,
          word: w.word,
          addedFavorite: Boolean(result.addedFavorite),
          addedMistake: Boolean(result.addedMistake)
        }
      };
    },
    favoriteQuestion: ({ passageId, questionId }) => {
      if (!exam.loaded) exam.init();
      const targetPassageId = passageId || aiContext.current?.passageId || exam.activePassage?.id || '';
      if (!targetPassageId) {
        throw new Error('缺少篇章 ID，请先打开一篇阅读真题。');
      }
      const record = exam.archive.find((p) => p.id === targetPassageId);
      const prevFav = Boolean(record?.favoriteQuestionIds?.includes(questionId));
      exam.setQuestionFavorite(targetPassageId, questionId, true);
      return {
        summary: '已收藏当前阅读题目（防存档淘汰）。',
        data: { passageId: targetPassageId, questionId },
        undoLabel: '撤销收藏题目',
        undoPayload: {
          action: 'unfavorite_question',
          passageId: targetPassageId,
          questionId,
          prevFav
        }
      };
    },
    favoritePassage: ({ passageId }) => {
      if (!exam.loaded) exam.init();
      const targetPassageId = passageId || aiContext.current?.passageId || exam.activePassage?.id || '';
      if (!targetPassageId) {
        throw new Error('缺少篇章 ID。');
      }
      const record = exam.archive.find((p) => p.id === targetPassageId);
      const prevFav = Boolean(record?.favorite);
      exam.setPassageFavorite(targetPassageId, true);
      return {
        summary: `已收藏阅读篇章「${record?.title || targetPassageId}」。`,
        data: { passageId: targetPassageId },
        undoLabel: '撤销收藏篇章',
        undoPayload: {
          action: 'unfavorite_passage',
          passageId: targetPassageId,
          prevFav
        }
      };
    }
  };
}

export const useAiRuntimeStore = defineStore('aiRuntime', {
  state: () => ({
    orbOpen: false,
    orbMode: 'chat' as AiOrbMode,
    /** 在 AI Tab 时置 true，AiAgentOrb 据此自动隐身避免套娃 */
    fullScreenAiActive: false,
    /** 仅当真正停留在 AI Tab 的 chat 对话视图时为 true，避免 models 模型选择页误吞未读 */
    fullScreenChatVisible: false,
    /** 供悬浮球「全屏展开」通知 index.vue 切到 AI Tab (1)，或全屏「最小化到悬浮球」切离 AI Tab */
    requestedTab: null as number | null,
    /** 供 AiPanel 感知「从悬浮球全屏展开」并自动进入 chat 视图 */
    pendingOpenChatView: false,
    /** 多会话分槽管理（全屏 AiPanel 与悬浮球 AiAgentOrb 严格同脑） */
    sessions: [] as AiChatSession[],
    activeSessionId: '' as string,
    /** 跨会话独立运行态（按 sessionId 隔离） */
    sessionRunStates: {} as Record<string, SessionRunState>,
    /** 兼容镜像字段：同步当前激活会话的运行态，允许旧测试/调用方读取或写入 */
    chatRunning: false,
    preferredEngine: 'cloud' as 'cloud' | 'local',
    storyOpen: false,
    storyGlobalOpen: false,
    storyMinimized: false,
    storyRunning: false,
    storyPreferredEngine: 'cloud' as 'cloud' | 'local',
    storyStreamText: '',
    storyError: '',
    storyStyle: 'catgirl' as StoryStyle,
    storyWordPool: [] as WordItem[],
    storyPreviousWordIds: [] as number[],
    storyCurrent: null as StoryRecord | null,
    storyHistory: [] as StoryRecord[],
    unreadChatCount: 0,
    unreadStoryCount: 0,
    pendingDraft: '',
    initialized: false
  }),
  getters: {
    /** 置顶优先，其次按 updatedAt 倒序 */
    sortedSessions: (state): AiChatSession[] => {
      return [...state.sessions].sort((a, b) => {
        const pinDiff = (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
        if (pinDiff !== 0) return pinDiff;
        if (b.updatedAt !== a.updatedAt) return b.updatedAt - a.updatedAt;
        return b.createdAt - a.createdAt;
      });
    },
    activeSession: (state): AiChatSession | null => {
      if (!state.sessions.length) return null;
      return state.sessions.find((s) => s.id === state.activeSessionId) ?? state.sessions[0] ?? null;
    },
    /** 兼容视图：始终映射到当前激活会话消息列表 */
    messages(): AiRuntimeMessage[] {
      return this.activeSession?.messages ?? [];
    },
    activeRunState(state): SessionRunState {
      const sid = this.activeSession?.id || state.activeSessionId;
      return (sid && state.sessionRunStates[sid]) ? state.sessionRunStates[sid] : createEmptyRunState();
    },
    /** 兼容视图：始终映射到当前激活会话运行态 */
    phase(): AiChatPhase {
      return this.activeRunState.phase;
    },
    sending(state): boolean {
      return this.activeRunState.sending || state.chatRunning;
    },
    activeToolName(): string {
      return this.activeRunState.activeToolName;
    },
    lastError(): string {
      return this.activeRunState.lastError;
    },
    chatPhase(): AiChatPhase {
      return this.phase;
    },
    chatStatusText(): string {
      return this.activeRunState.statusText;
    },
    /** 所有会话未读汇总（含后台完成的新回复与兼容 unreadChatCount，供悬浮球右上角绿点使用） */
    totalUnreadCount: (state): number => {
      let count = 0;
      for (const s of state.sessions) {
        if (s.unread) count += 1;
      }
      return Math.max(count, Math.max(0, Number(state.unreadChatCount) || 0));
    },
    /** 后台正在生成的会话总数 */
    runningSessionCount: (state): number => {
      let count = 0;
      for (const run of Object.values(state.sessionRunStates)) {
        if (run && run.sending) count += 1;
      }
      return count;
    },
    isSessionRunning: (state) => (sessionId: string): boolean => {
      return Boolean(sessionId && state.sessionRunStates[sessionId]?.sending);
    },
    hasBackgroundActivity(): boolean {
      return this.runningSessionCount > 0 || this.storyRunning;
    },
    hasUnread(): boolean {
      return this.totalUnreadCount > 0 || this.unreadStoryCount > 0;
    },
    unreadTotal(): number {
      return this.totalUnreadCount + this.unreadStoryCount;
    },
    orbVisibleToUser: (state): boolean => !state.fullScreenAiActive,
    hasCloud(): boolean {
      const lab = useLabStore();
      return lab.cloudReady && lab.ai.network === true;
    },
    hasLocal(): boolean {
      const lab = useLabStore();
      return lab.localLoaded;
    },
    hasAnyEngine(): boolean {
      return this.hasCloud || this.hasLocal;
    },
    activeChatEngine(state): 'cloud' | 'local' {
      const lab = useLabStore();
      const cloudOk = lab.cloudReady && lab.ai.network === true;
      const localOk = lab.localLoaded;
      if (cloudOk && localOk) return state.preferredEngine;
      if (cloudOk) return 'cloud';
      return 'local';
    },
    activeStoryEngine(state): 'cloud' | 'local' {
      const lab = useLabStore();
      const cloudOk = lab.cloudReady && lab.ai.network === true;
      const localOk = lab.localLoaded;
      if (cloudOk && localOk) return state.storyPreferredEngine;
      if (cloudOk) return 'cloud';
      return 'local';
    }
  },
  actions: {
    /** 确保指定 sessionId 拥有独立运行态槽位 */
    ensureRunState(sessionId: string): SessionRunState {
      if (!this.sessionRunStates[sessionId]) {
        this.sessionRunStates[sessionId] = createEmptyRunState();
      }
      return this.sessionRunStates[sessionId];
    },
    syncCompatRunState() {
      const sid = this.activeSession?.id || this.activeSessionId;
      this.chatRunning = Boolean(sid && this.sessionRunStates[sid]?.sending);
    },
    syncUnreadChatCount() {
      let count = 0;
      for (const s of this.sessions) {
        if (s.unread) count += 1;
      }
      this.unreadChatCount = count;
    },
    findSession(sessionId?: string): AiChatSession | null {
      const targetId = sessionId || this.activeSessionId;
      if (!targetId) return this.sessions[0] ?? null;
      return this.sessions.find((s) => s.id === targetId) ?? null;
    },
    /** 幂等初始化：优先读多会话槽，若不存在则无损迁移旧 ky_v1_chat；同步加载小剧场历史 */
    init() {
      if (this.initialized) return;
      const lab = useLabStore();
      lab.init();

      let loadedSessions: AiChatSession[] = [];
      let migratedFromLegacy = false;

      try {
        const rawSessions = uni.getStorageSync(CHAT_SESSIONS_STORAGE_KEY);
        loadedSessions = sanitizeStoredSessions(rawSessions);
      } catch {
        loadedSessions = [];
      }

      if (loadedSessions.length === 0) {
        const legacyTurns = readChat().length > 0 ? readChat() : (Array.isArray(lab.chat) ? lab.chat : []);
        const migratedMessages = turnsToRuntimeMessages(legacyTurns);
        if (migratedMessages.length > 0) {
          const firstUser = migratedMessages.find((m) => m.role === 'user');
          const firstAt = migratedMessages[0]?.at || Date.now();
          const lastAt = migratedMessages[migratedMessages.length - 1]?.at || firstAt;
          loadedSessions = [{
            id: makeId('sess'),
            title: firstUser ? deriveAutoTitle(firstUser.content, firstUser.images) : '历史对话',
            autoTitled: true,
            pinned: false,
            createdAt: firstAt,
            updatedAt: lastAt,
            unread: false,
            messages: migratedMessages
          }];
          migratedFromLegacy = true;
        }
      }

      if (loadedSessions.length === 0) {
        loadedSessions = [createBlankSession()];
      }

      this.sessions = loadedSessions;

      let savedActiveId = '';
      try {
        const rawActive = uni.getStorageSync(CHAT_ACTIVE_SESSION_KEY);
        if (typeof rawActive === 'string' && rawActive.trim()) {
          savedActiveId = rawActive.trim();
        }
      } catch {
        savedActiveId = '';
      }

      if (savedActiveId && this.sessions.some((s) => s.id === savedActiveId)) {
        this.activeSessionId = savedActiveId;
      } else {
        this.activeSessionId = this.sortedSessions[0]?.id ?? this.sessions[0].id;
      }

      this.storyHistory = getStoryHistory();
      if (!this.storyCurrent && this.storyHistory.length > 0) {
        this.storyCurrent = this.storyHistory[0];
      }
      this.preferredEngine = (lab.cloudReady && lab.ai.network === true) ? 'cloud' : 'local';
      this.storyPreferredEngine = this.preferredEngine;
      this.initialized = true;

      if (migratedFromLegacy || !savedActiveId) {
        this.persistSessions();
      } else {
        this.syncActiveSessionToLab();
      }
    },
    /** 兼容旧调用入口 */
    initFromLab() {
      this.init();
    },
    /** 将多会话安全落盘到 CHAT_SESSIONS_STORAGE_KEY（严禁任何 Base64 落盘），并回写激活会话兼容视图 */
    persistSessions() {
      const cleanSessions: AiChatSession[] = [];
      for (const sess of this.sessions.slice(0, MAX_SESSIONS_KEEP)) {
        const cleanMsgs: AiRuntimeMessage[] = [];
        for (const msg of sess.messages) {
          const cleaned = sanitizeRuntimeMessageForStorage(msg);
          if (cleaned) cleanMsgs.push(cleaned);
        }
        const slicedMsgs = cleanMsgs.slice(-CHAT_KEEP);
        while (slicedMsgs.length && slicedMsgs[0].role !== 'user') slicedMsgs.shift();
        cleanSessions.push({
          id: sess.id,
          title: stripBase64FromText(sess.title || DEFAULT_SESSION_TITLE).slice(0, MAX_SESSION_TITLE_LEN) || DEFAULT_SESSION_TITLE,
          autoTitled: sess.autoTitled !== false,
          pinned: sess.pinned === true,
          createdAt: Number.isFinite(sess.createdAt) ? Math.floor(sess.createdAt) : Date.now(),
          updatedAt: Number.isFinite(sess.updatedAt) ? Math.floor(sess.updatedAt) : Date.now(),
          unread: sess.unread === true,
          messages: slicedMsgs
        });
      }

      try {
        if (!containsBase64Image(cleanSessions)) {
          uni.setStorageSync(CHAT_SESSIONS_STORAGE_KEY, cleanSessions);
        }
        uni.setStorageSync(CHAT_ACTIVE_SESSION_KEY, this.activeSessionId);
      } catch {
        // 写不进去时仅保内存态，不中断主流程
      }

      this.syncActiveSessionToLab();
    },
    /** 将当前激活会话回写 lab.chat（兼容视图，零 Base64） */
    syncActiveSessionToLab() {
      const lab = useLabStore();
      lab.init();
      const active = this.activeSession;
      if (!active) {
        lab.resetChat();
        return;
      }
      const turns = runtimeMessagesToTurns(active.messages);
      if (!turns.length) {
        if (active.messages.length === 0) lab.resetChat();
        return;
      }
      lab.chat = turns;
      if (!containsBase64Image(turns)) {
        saveChat(turns);
      }
    },
    /** 兼容旧调用名称 */
    syncMessagesToLab() {
      this.persistSessions();
    },

    /* ── 会话 CRUD ── */
    createSession(title?: string): AiChatSession {
      this.init();
      const created = createBlankSession(title, Date.now());
      this.sessions.unshift(created);
      if (this.sessions.length > MAX_SESSIONS_KEEP) {
        // 优先保留置顶和运行中会话
        const dropIdx = [...this.sessions]
          .reverse()
          .findIndex((s) => s.id !== created.id && !s.pinned && !this.isSessionRunning(s.id));
        if (dropIdx >= 0) {
          const actualIdx = this.sessions.length - 1 - dropIdx;
          const [dropped] = this.sessions.splice(actualIdx, 1);
          if (dropped) {
            delete this.sessionRunStates[dropped.id];
            const droppedIds = collectSessionImageIds(dropped.messages);
            if (droppedIds.length > 0) {
              const stillUsed = collectReferencedImageIds(this.sessions);
              const orphans = droppedIds.filter((id) => !stillUsed.has(id));
              if (orphans.length > 0) void deleteImages(orphans);
            }
          }
        }
      }
      this.activeSessionId = created.id;
      this.syncCompatRunState();
      this.persistSessions();
      return this.findSession(created.id) ?? created;
    },
    switchSession(sessionId: string): void {
      this.init();
      const target = this.findSession(sessionId);
      if (!target) return;
      this.activeSessionId = target.id;
      if (target.unread) {
        target.unread = false;
      }
      this.syncUnreadChatCount();
      this.syncCompatRunState();
      this.persistSessions();
    },
    renameSession(sessionId: string, title: string): void {
      this.init();
      const target = this.findSession(sessionId);
      if (!target) return;
      const trimmed = stripBase64FromText(String(title ?? ''))
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, MAX_SESSION_TITLE_LEN);
      if (!trimmed) return;
      target.title = trimmed;
      target.autoTitled = false;
      target.updatedAt = Date.now();
      this.persistSessions();
    },
    togglePinSession(sessionId: string): void {
      this.init();
      const target = this.findSession(sessionId);
      if (!target) return;
      target.pinned = !target.pinned;
      this.persistSessions();
    },
    async deleteSession(sessionId: string): Promise<void> {
      this.init();
      const idx = this.sessions.findIndex((s) => s.id === sessionId);
      if (idx < 0) return;

      this.cancelActiveRequest(sessionId);
      const target = this.sessions[idx];
      const candidateImageIds = collectSessionImageIds(target.messages);

      this.sessions.splice(idx, 1);
      delete this.sessionRunStates[sessionId];
      sessionRunSeqMap.delete(sessionId);
      sessionFollowUpSeqMap.delete(sessionId);

      if (candidateImageIds.length > 0) {
        const stillReferenced = collectReferencedImageIds(this.sessions);
        const orphanIds = candidateImageIds.filter((id) => !stillReferenced.has(id));
        if (orphanIds.length > 0) {
          await deleteImages(orphanIds);
        }
      }

      if (this.sessions.length === 0) {
        const fresh = createBlankSession();
        this.sessions.push(fresh);
        this.activeSessionId = fresh.id;
      } else if (this.activeSessionId === sessionId) {
        const nextActive = this.sortedSessions[0] ?? this.sessions[0];
        this.activeSessionId = nextActive.id;
        nextActive.unread = false;
      }

      this.syncUnreadChatCount();
      this.syncCompatRunState();
      this.persistSessions();
    },
    async clearChat(sessionId?: string): Promise<void> {
      this.init();
      const sid = sessionId || this.activeSessionId;
      const target = this.findSession(sid);
      if (!target) return;

      this.cancelActiveRequest(target.id);
      nextSessionFollowUpSeq(target.id);

      const candidateImageIds = collectSessionImageIds(target.messages);
      target.messages = [];
      target.unread = false;
      target.updatedAt = Date.now();
      if (target.autoTitled !== false) {
        target.title = DEFAULT_SESSION_TITLE;
      }
      const runState = this.ensureRunState(target.id);
      runState.phase = 'idle';
      runState.sending = false;
      runState.activeToolName = '';
      runState.statusText = '';
      runState.lastError = '';
      runState.startedAt = 0;

      if (candidateImageIds.length > 0) {
        const stillReferenced = collectReferencedImageIds(this.sessions);
        const orphanIds = candidateImageIds.filter((id) => !stillReferenced.has(id));
        if (orphanIds.length > 0) {
          await deleteImages(orphanIds);
        }
      }

      this.persistSessions();
    },
    clearConversation(): Promise<void> {
      return this.clearChat(this.activeSessionId);
    },

    /* ── 引擎 / 悬浮球 / 未读控制 ── */
    setPreferredEngine(engine: 'cloud' | 'local') {
      this.preferredEngine = engine;
    },
    setStoryPreferredEngine(engine: 'cloud' | 'local') {
      this.storyPreferredEngine = engine;
    },
    clearActiveSessionUnread() {
      const active = this.activeSession;
      let changed = false;
      if (active && active.unread) {
        active.unread = false;
        changed = true;
      }
      this.syncUnreadChatCount();
      if (changed) {
        this.persistSessions();
      }
    },
    /** 打开悬浮球并立即按 mode 清除对应未读 */
    openOrb(mode?: AiOrbMode, prompt?: string) {
      this.init();
      if (mode === 'chat' || mode === 'story') {
        this.orbMode = mode;
      }
      if (typeof prompt === 'string') {
        this.pendingDraft = prompt;
      }
      this.orbOpen = true;
      if (this.orbMode === 'chat') {
        this.clearActiveSessionUnread();
      } else {
        this.unreadStoryCount = 0;
      }
    },
    /** 仅隐藏 UI，绝不中断任何后台任务 */
    closeOrb() {
      this.orbOpen = false;
    },
    setOrbMode(mode: AiOrbMode) {
      this.orbMode = mode;
      if (mode === 'chat') {
        this.clearActiveSessionUnread();
      } else if (mode === 'story') {
        this.unreadStoryCount = 0;
      }
    },
    /** 进入/离开 AI Tab；仅当 fullScreenChatVisible 为 true 时才清空当前会话未读 */
    setFullScreenAiActive(active: boolean, options?: { chatVisible?: boolean }) {
      this.fullScreenAiActive = active;
      if (!active) {
        this.fullScreenChatVisible = false;
        return;
      }
      this.orbOpen = false;
      this.fullScreenChatVisible = options?.chatVisible !== undefined ? Boolean(options.chatVisible) : true;
      if (this.fullScreenChatVisible) {
        this.clearActiveSessionUnread();
      }
    },
    /** 精确标记全屏聊天界面是否可见（仅 tab === 1 && AiPanel view === 'chat' 时为 true） */
    setFullScreenChatVisible(visible: boolean) {
      this.fullScreenChatVisible = Boolean(visible);
      if (this.fullScreenChatVisible) {
        this.orbOpen = false;
        this.clearActiveSessionUnread();
      }
    },
    markChatRead(sessionId?: string) {
      if (sessionId) {
        const target = this.findSession(sessionId);
        if (target && target.unread) {
          target.unread = false;
          this.syncUnreadChatCount();
          this.persistSessions();
        }
        return;
      }
      this.clearActiveSessionUnread();
    },
    markStoryRead() {
      this.unreadStoryCount = 0;
    },
    markAllRead() {
      let changed = false;
      for (const s of this.sessions) {
        if (s.unread) {
          s.unread = false;
          changed = true;
        }
      }
      this.unreadChatCount = 0;
      this.unreadStoryCount = 0;
      if (changed) this.persistSessions();
    },
    requestTabSwitch(tabIndex: number) {
      this.requestedTab = tabIndex;
    },
    consumeRequestedTab(): number | null {
      const tab = this.requestedTab;
      this.requestedTab = null;
      return tab;
    },
    consumePendingOpenChatView(): boolean {
      const pending = this.pendingOpenChatView;
      this.pendingOpenChatView = false;
      return pending;
    },
    consumePendingDraft(): string {
      const draft = this.pendingDraft;
      this.pendingDraft = '';
      return draft;
    },
    minimizeFullScreenAiToOrb() {
      this.fullScreenAiActive = false;
      this.requestTabSwitch(0);
      this.openOrb('chat');
    },
    expandOrbToFullScreenAi() {
      this.orbOpen = false;
      this.pendingOpenChatView = true;
      this.requestTabSwitch(1);
      try {
        if (typeof uni !== 'undefined' && typeof uni.setStorageSync === 'function') {
          uni.setStorageSync('ky_v1_tab', 1);
        }
        if (typeof getCurrentPages === 'function') {
          const pages = getCurrentPages();
          const top = pages[pages.length - 1] as { route?: string } | undefined;
          const route = String(top?.route || '');
          if (route && !route.includes('pages/index/index')) {
            const indexIdx = pages.findIndex((p) =>
              String((p as { route?: string })?.route || '').includes('pages/index/index')
            );
            if (indexIdx >= 0 && typeof uni.navigateBack === 'function') {
              uni.navigateBack({ delta: pages.length - 1 - indexIdx });
            } else if (typeof uni.reLaunch === 'function') {
              uni.reLaunch({ url: '/pages/index/index' });
            }
          }
        }
      } catch {
        // 单测或非 uni 环境中忽略页面跳转异常
      }
    },
    openStoryModal(words?: WordItem[]) {
      this.init();
      if (Array.isArray(words) && words.length > 0) {
        this.storyWordPool = [...words];
      } else if (this.storyWordPool.length === 0) {
        this.refreshStoryWords();
      }
      this.storyOpen = true;
      this.storyGlobalOpen = true;
      this.storyMinimized = false;
      this.unreadStoryCount = 0;
    },
    /** 最小化到悬浮球，不中止生成 */
    minimizeStoryToOrb() {
      this.storyOpen = false;
      this.storyGlobalOpen = false;
      this.storyMinimized = true;
      this.openOrb('story');
    },
    /** 隐藏弹窗，若仍在生成中自动转后台运行不中断 */
    closeStoryModal() {
      this.storyOpen = false;
      this.storyGlobalOpen = false;
      if (this.storyRunning) {
        this.storyMinimized = true;
      }
    },

    /** 仅中止指定/当前会话的运行中请求，绝不影响其他后台并发会话 */
    cancelActiveRequest(sessionId?: string) {
      const sid = sessionId || this.activeSessionId;
      if (!sid) return;
      const runState = this.sessionRunStates[sid];
      const wasRunning = Boolean(runState?.sending);
      nextSessionRunSeq(sid);
      nextSessionFollowUpSeq(sid);
      abortSessionFetch(sid);

      const hadNativeStream = activeCloudStreamSessions.has(sid);
      activeCloudStreamSessions.delete(sid);
      if (wasRunning && hadNativeStream) {
        void cancelCloudStream(sid);
      }

      if (runState) {
        runState.sending = false;
        runState.phase = 'idle';
        runState.activeToolName = '';
        runState.statusText = '';
        runState.startedAt = 0;
      }
      this.syncCompatRunState();

      const session = this.findSession(sid);
      if (session) {
        for (const msg of session.messages) {
          if (msg.pending) {
            msg.pending = false;
            if (!msg.content.trim()) {
              msg.content = '（已停止生成）';
            }
          }
        }
      }
      this.persistSessions();
    },
    /** 兼容旧方法名 */
    stopChat(sessionId?: string) {
      this.cancelActiveRequest(sessionId);
    },
    /** 判定某会话完成回复时是否应点亮未读 */
    recordSessionUnreadIfNotViewing(sessionId: string) {
      const session = this.findSession(sessionId);
      if (!session) return;
      const viewingThisSession = this.activeSessionId === sessionId
        && (this.fullScreenChatVisible || (this.orbOpen && this.orbMode === 'chat'));
      session.unread = !viewingThisSession;
      this.syncUnreadChatCount();
    },
    /** 兼容旧调用名称：后台完成对话时按当前是否正在查看聊天视图更新未读 */
    recordChatUnreadIfHidden(sessionId?: string) {
      this.init();
      this.recordSessionUnreadIfNotViewing(sessionId || this.activeSessionId);
      this.persistSessions();
    },
    /** 在完成一次后台小剧场任务时判断是否点亮未读绿点 */
    recordStoryUnreadIfHidden() {
      const viewingStory = this.storyOpen || (this.orbOpen && this.orbMode === 'story');
      if (viewingStory) {
        this.unreadStoryCount = 0;
      } else {
        this.unreadStoryCount += 1;
      }
    },
    async generateFollowUpsFor(sessionId: string, msgId: string, engine: 'cloud' | 'local') {
      const lab = useLabStore();
      if (!lab.followUpsEnabled) return;
      const session = this.findSession(sessionId);
      if (!session) return;
      const idx = session.messages.findIndex((m) => m.id === msgId);
      if (idx < 0 || idx !== session.messages.length - 1) return;
      const target = session.messages[idx];
      if (!target || target.role !== 'assistant' || target.failed || target.pending || !target.content.trim()) return;

      const seq = nextSessionFollowUpSeq(sessionId);
      const contextTurns: ChatTurn[] = session.messages
        .slice(0, idx + 1)
        .filter((m) => !m.pending && !m.failed && (m.content.trim() || (m.images && m.images.length > 0)))
        .map((m) => ({
          role: m.role,
          content: m.content.trim() ? m.content : `[附带 ${m.images?.length ?? 1} 张图片]`,
          at: m.at
        }));
      const exclude = contextTurns.map((t) => t.content);

      let list: string[] = [];
      try {
        if (engine === 'local') {
          if (!lab.localLoaded) return;
          const lines = [FOLLOWUP_PROMPT, '', '对话记录：'];
          for (const t of contextTurns.slice(-CHAT_CONTEXT)) {
            lines.push(`${t.role === 'user' ? '用户' : '助教'}：${t.role === 'assistant' ? t.content.slice(0, 400) : t.content}`);
          }
          lines.push('', '用户接下来可能追问的两个新问题（只输出两行问题）：');
          const res = await runLocalExclusive(() => localGenerate(lines.join('\n')));
          if (res.ok) list = parseFollowUps(res.text, exclude);
        } else if (lab.cloudReady && lab.ai.network === true) {
          list = await requestFollowUps(lab.ai, contextTurns);
        }
      } catch {
        return;
      }

      if (seq !== getSessionFollowUpSeq(sessionId) || !list.length) return;
      const latestSession = this.findSession(sessionId);
      if (!latestSession) return;
      const latestIdx = latestSession.messages.findIndex((m) => m.id === msgId);
      if (latestIdx < 0 || latestIdx !== latestSession.messages.length - 1) return;
      const latest = latestSession.messages[latestIdx];
      if (!latest || latest.role !== 'assistant' || latest.failed || latest.pending) return;
      latest.followUps = list;
      this.persistSessions();
    },

    async sendMessage(rawText: string, options?: SendMessageOptions): Promise<boolean> {
      this.init();
      const sid = options?.sessionId || this.activeSessionId;
      let session = this.findSession(sid);
      if (!session) {
        session = this.createSession();
      }
      const targetSessionId = session.id;
      const runState = this.ensureRunState(targetSessionId);

      const prompt = String(rawText ?? '').trim();
      const attachedImages = sanitizeChatImageRefs(options?.images, MAX_CHAT_ATTACHMENTS);
      if (!prompt && attachedImages.length === 0) return false;

      if (runState.sending) {
        const isStaleLock = runState.startedAt > 0 && Date.now() - runState.startedAt > STALE_CHAT_LOCK_MS;
        if (options?.forceInterrupt || isStaleLock) {
          this.cancelActiveRequest(targetSessionId);
        } else {
          return false;
        }
      }

      const lab = useLabStore();
      const settings = useSettingsStore();
      const progress = useProgressStore();
      const exam = useExamStore();
      const aiContext = useAiContextStore();
      lab.init();
      if (!progress.loaded) progress.init();
      if (!exam.loaded) exam.init();

      const hasUsableCloudCreds = lab.ai.network === true && isValidApiKey(lab.ai.apiKey).ok;
      const preferCloudForVision = options?.engine === 'cloud'
        || (attachedImages.length > 0 && hasUsableCloudCreds && lab.ai.provider === 'local');
      const cloudConfig = (preferCloudForVision && lab.ai.provider !== 'cloud' && hasUsableCloudCreds)
        ? { ...lab.ai, provider: 'cloud' as const }
        : lab.ai;
      const cloudOk = (lab.cloudReady && lab.ai.network === true) || (preferCloudForVision && hasUsableCloudCreds);
      const localOk = lab.localLoaded;
      const visionStatus = getVisionStatus(lab.ai, { preferCloud: preferCloudForVision });
      const contextEnabled = settings.aiFeatures.aiCurrentContext !== false;
      const contextBadge = contextEnabled ? aiContext.contextBadge : undefined;
      const contextText = contextEnabled ? aiContext.formatContextSummary() : '';

      const now = Date.now();
      const isFirstUserMessage = !session.messages.some((m) => m.role === 'user');
      if (isFirstUserMessage && (session.title === DEFAULT_SESSION_TITLE || session.autoTitled !== false)) {
        session.title = deriveAutoTitle(prompt, attachedImages);
        session.autoTitled = true;
      }

      const userMsg: AiRuntimeMessage = {
        id: makeId('u'),
        role: 'user',
        content: prompt,
        at: now,
        ...(contextBadge ? { contextLabel: contextBadge } : {}),
        ...(attachedImages.length > 0 ? { images: attachedImages } : {})
      };

      // 多模态识图前置门控：携带图片但当前模型/配置不支持识图时，绝不发送无效图片导致 400
      if (attachedImages.length > 0 && !visionStatus.supported) {
        const reason = visionStatus.reason || '当前模型不支持多模态识图，请切换支持识图的云端模型（如 Gemini / GPT-4o / Claude / Qwen-VL）或在配置中开启识图能力。';
        session.messages.push(userMsg, {
          id: makeId('a'),
          role: 'assistant',
          at: Date.now(),
          failed: true,
          content: reason
        });
        session.updatedAt = Date.now();
        runState.lastError = reason;
        this.persistSessions();
        return false;
      }

      if (!cloudOk && !localOk) {
        const errText = '当前尚未开启可用 AI 引擎。请前往「AI」页面开启联网总开关并配置云端 API，或加载离线 GGUF 模型后再提问。';
        session.messages.push(userMsg, {
          id: makeId('a'),
          role: 'assistant',
          at: Date.now(),
          failed: true,
          content: errText
        });
        session.updatedAt = Date.now();
        runState.lastError = errText;
        this.persistSessions();
        return false;
      }

      const engine: 'cloud' | 'local' = attachedImages.length > 0
        ? 'cloud'
        : options?.engine
          ? (options.engine === 'cloud' && cloudOk ? 'cloud' : options.engine === 'local' && localOk ? 'local' : (cloudOk ? 'cloud' : 'local'))
          : this.activeChatEngine;
      this.preferredEngine = engine;

      const currentRun = nextSessionRunSeq(targetSessionId);
      nextSessionFollowUpSeq(targetSessionId);

      // 历史对话（发给模型前先清洗助手气泡；保留图片引用用于多模态/降级组装）
      const historyTurns: ChatTurn[] = session.messages
        .filter((m) => !m.pending && !m.failed && (m.content.trim().length > 0 || (m.images && m.images.length > 0)))
        .slice(-CHAT_CONTEXT)
        .map((m) => ({
          role: m.role,
          content: m.role === 'assistant' ? sanitizeAssistantOutput(m.content) : m.content,
          at: m.at,
          ...(m.images && m.images.length > 0 ? { images: sanitizeChatImageRefs(m.images, MAX_CHAT_ATTACHMENTS) } : {})
        }))
        .filter((t) => t.content.trim().length > 0 || (t.images && t.images.length > 0));

      const currentTurn: ChatTurn = {
        role: 'user',
        content: prompt,
        at: now,
        ...(attachedImages.length > 0 ? { images: attachedImages } : {})
      };
      const allContextTurns: ChatTurn[] = [...historyTurns, currentTurn];

      session.messages.push(userMsg);
      const assistantMsg: AiRuntimeMessage = {
        id: makeId('a'),
        role: 'assistant',
        content: '',
        at: Date.now(),
        pending: true,
        receipts: [],
        sources: [],
        model: engine === 'cloud' ? cloudConfig.model : (lab.localModelName || 'local'),
        ...(contextBadge ? { contextLabel: contextBadge } : {})
      };
      session.messages.push(assistantMsg);
      session.updatedAt = Date.now();
      session.unread = false;

      // 通过数组末尾元素拿到响应式代理引用
      const targetMsg = session.messages[session.messages.length - 1];

      const mergeSources = (incoming: AiRuntimeSource[]) => {
        if (!incoming.length) return;
        const existing = Array.isArray(targetMsg.sources) ? [...targetMsg.sources] : [];
        const seen = new Set(existing.map((s) => (s.url || s.title).toLowerCase()));
        for (const item of incoming) {
          const key = (item.url || item.title).toLowerCase();
          if (!key || seen.has(key)) continue;
          seen.add(key);
          existing.push(item);
        }
        targetMsg.sources = existing.slice(0, 8);
      };

      runState.sending = true;
      runState.phase = 'thinking';
      runState.activeToolName = '';
      runState.statusText = attachedImages.length > 0 ? '正在识图分析…' : '思考中…';
      runState.lastError = '';
      runState.startedAt = Date.now();
      this.syncCompatRunState();

      const visionEnabled = engine === 'cloud' && visionStatus.supported;
      // 仅在内存加载图片 dataUrl（请求结束后随局部变量释放，绝不落盘）
      const imageDataUrls = visionEnabled
        ? await loadImageDataUrlsMap(allContextTurns)
        : new Map<string, string>();
      if (currentRun !== getSessionRunSeq(targetSessionId)) return false;

      const multimodalOpts = {
        visionEnabled,
        imageDataUrls
      };
      const apiMessages: AgentMessage[] = allContextTurns.map((turn) => ({
        role: turn.role,
        content: formatTurnContentForApi(turn, multimodalOpts)
      }));

      const basePrompt = lab.systemPrompt || readSystemPrompt();
      const webSearchReady = canUseWebSearch({
        networkEnabled: lab.ai.network === true,
        webSearchEnabled: settings.webSearchEnabled === true,
        provider: settings.webSearchProvider,
        apiKey: settings.webSearchKey,
        endpoint: settings.webSearchEndpoint
      });
      const activeTools = getActiveAiTools(settings.aiFeatures, { webSearchReady });
      const maxTokens = options?.source === 'orb'
        ? settings.resolvedCloudMaxTokens('orb')
        : settings.resolvedCloudMaxTokens('chat');
      const hasImagesInRequest = imageDataUrls.size > 0;
      const followUpTimeoutMs = options?.timeoutMs ?? CLOUD_FOLLOWUP_TIMEOUT_MS;
      const streamTimeoutMs = options?.timeoutMs;
      let succeeded = false;
      let shouldGenerateFollowUps = false;

      const sendJsonWithReasoningFallback = async (
        url: string,
        headers: Record<string, string>,
        body: Record<string, unknown>,
        timeoutMs: number
      ) => {
        const res = await postCloudJson(targetSessionId, url, headers, body, timeoutMs);
        if (
          !res.ok
          && ('reasoning_effort' in body || 'thinking' in body)
          && isUnsupportedReasoningParamError(res.status ?? 0, res.error ?? '')
        ) {
          return postCloudJson(targetSessionId, url, headers, stripReasoningEffortParams(body), timeoutMs);
        }
        return res;
      };

      const runStreamingAgentTurn = async (
        body: Record<string, unknown>,
        timeoutMs?: number
      ): Promise<StreamAgentResult> => {
        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        if (controller) {
          sessionAbortMap.set(targetSessionId, controller);
        }
        activeCloudStreamSessions.add(targetSessionId);
        const writer = createThrottledContentWriter((text) => {
          if (currentRun !== getSessionRunSeq(targetSessionId)) return;
          targetMsg.content = text;
        });
        try {
          return await streamAgentRequest(
            cloudConfig,
            body,
            {
              onChunk: (_piece, full) => {
                if (currentRun !== getSessionRunSeq(targetSessionId)) return;
                runState.phase = 'streaming';
                runState.activeToolName = '';
                runState.statusText = '正在回复…';
                const clean = sanitizeAssistantOutput(full);
                if (clean) writer.push(clean);
              },
              onToolCallStart: () => {
                if (currentRun !== getSessionRunSeq(targetSessionId)) return;
                runState.phase = 'tool';
                runState.statusText = '准备调用工具…';
              }
            },
            {
              requestId: targetSessionId,
              ...(timeoutMs ? { timeoutMs } : {}),
              ...(controller ? { signal: controller.signal } : {})
            }
          );
        } finally {
          writer.flush();
          writer.dispose();
          activeCloudStreamSessions.delete(targetSessionId);
          if (controller && sessionAbortMap.get(targetSessionId) === controller) {
            sessionAbortMap.delete(targetSessionId);
          }
        }
      };

      const parseStreamAgentOutcome = (res: StreamAgentResult) =>
        parseToolCallsFromResponse({
          choices: [{
            finish_reason: res.finishReason ?? (res.truncated ? 'length' : 'stop'),
            message: {
              role: 'assistant',
              content: res.text || '',
              ...(res.toolCalls && res.toolCalls.length > 0 ? { tool_calls: res.toolCalls } : {})
            }
          }]
        });

      try {
        // ── 分支 A：云端 + 零工具极简（严格不发 tools 与工具说明；原生支持多模态流式 + 40ms 批处理节流） ──
        if (engine === 'cloud' && cloudOk && activeTools.length === 0) {
          const sysPrompt = buildAgentSystemPrompt(basePrompt, settings.aiFeatures, contextText, {
            protocol: 'openai',
            webSearchReady,
            hasImages: hasImagesInRequest
          });
          activeCloudStreamSessions.add(targetSessionId);
          const writer = createThrottledContentWriter((text) => {
            if (currentRun !== getSessionRunSeq(targetSessionId)) return;
            targetMsg.content = text;
          });
          let res: Awaited<ReturnType<typeof streamChat>>;
          try {
            res = await streamChat(
              cloudConfig,
              allContextTurns,
              sysPrompt,
              (_piece, full) => {
                if (currentRun !== getSessionRunSeq(targetSessionId)) return;
                runState.phase = 'streaming';
                runState.activeToolName = '';
                runState.statusText = '正在回复…';
                writer.push(sanitizeAssistantOutput(full));
              },
              {
                maxTokens,
                requestId: targetSessionId,
                visionEnabled,
                ...(imageDataUrls.size > 0 ? { imageDataUrls } : {}),
                ...(streamTimeoutMs ? { timeoutMs: streamTimeoutMs } : {})
              }
            );
          } finally {
            writer.flush();
            writer.dispose();
            activeCloudStreamSessions.delete(targetSessionId);
          }
          if (currentRun !== getSessionRunSeq(targetSessionId)) return false;
          const cleanText = sanitizeAssistantOutput(res.text || targetMsg.content || '');
          if (!res.ok && !cleanText) {
            targetMsg.failed = true;
            targetMsg.content = res.error || '云端请求失败，请检查网络或配置。';
            runState.lastError = targetMsg.content;
            lab.markAiFail('');
          } else {
            targetMsg.content = cleanText || '模型返回了空内容，请点击重试。';
            targetMsg.failed = !cleanText;
            targetMsg.truncated = res.truncated === true;
            if (cleanText) {
              lab.markAiOk();
              succeeded = true;
              shouldGenerateFollowUps = !targetMsg.truncated;
            } else {
              runState.lastError = targetMsg.content;
            }
          }
          return succeeded;
        }

        // ── 分支 B：云端 + 已启用工具（全线真流式 streamAgentRequest + 4 轮工具循环 + 仅 400/422 或空正文降级 streamFallback） ──
        if (engine === 'cloud' && cloudOk) {
          const endpoint = resolveEndpoint(cloudConfig);
          if (!endpoint) {
            targetMsg.failed = true;
            targetMsg.content = '还没配置好：请确认联网总开关已打开、接口地址与 Key 有效。';
            runState.lastError = targetMsg.content;
            return false;
          }

          const reqBody = buildAgentRequestBody({
            messages: apiMessages,
            model: cloudConfig.model,
            features: settings.aiFeatures,
            systemPrompt: basePrompt,
            contextText,
            stream: true,
            protocol: 'openai',
            webSearchReady,
            hasImages: hasImagesInRequest,
            reasoningEffort: cloudConfig.reasoningEffort,
            apiBase: cloudConfig.apiBase
          });
          reqBody.max_tokens = maxTokens;

          const firstRes = await runStreamingAgentTurn(reqBody, streamTimeoutMs);
          if (currentRun !== getSessionRunSeq(targetSessionId)) return false;
          if (!firstRes.ok && !firstRes.text && !(firstRes.toolCalls && firstRes.toolCalls.length)) {
            targetMsg.failed = true;
            targetMsg.content = firstRes.error || '云端请求失败，请稍后重试。';
            runState.lastError = targetMsg.content;
            lab.markAiFail('');
            return false;
          }

          const parsed = parseStreamAgentOutcome(firstRes);
          if (parsed.toolCalls.length === 0) {
            const cleanReply = sanitizeAssistantOutput(parsed.content || firstRes.text || targetMsg.content || '');
            targetMsg.content = cleanReply || '模型返回了空内容，请换个问法或点击重试。';
            targetMsg.failed = !cleanReply;
            targetMsg.truncated = firstRes.truncated === true;
            if (cleanReply) {
              lab.markAiOk();
              succeeded = true;
              shouldGenerateFollowUps = !targetMsg.truncated;
            } else {
              runState.lastError = targetMsg.content;
            }
            return succeeded;
          }

          // 多轮工具执行（最多 4 轮，单轮工具上限统一为 12）
          const MAX_TOOL_ROUNDS = 4;
          const runtime = buildToolRuntime(mergeSources, { hasImages: hasImagesInRequest });
          const uiReceipts: AiChatReceiptItem[] = [];
          let latestParsed = parsed;
          let conversationMessages: AgentMessage[] = [...apiMessages];
          let lastRoundCalls = parsed.toolCalls.slice(0, MAX_TOOLS_PER_ROUND);
          let lastRoundReceipts: Array<Awaited<ReturnType<typeof executeAiToolCall>>> = [];
          let lastRoundAssistantContent = sanitizeAssistantOutput(parsed.content || '');
          let lastStreamStatus: number | undefined;
          let lastStreamError = '';
          let finishedInLoop = false;
          let finalLoopText = '';
          let finalLoopTruncated = false;

          for (let round = 0; round < MAX_TOOL_ROUNDS; round += 1) {
            const roundCalls = latestParsed.toolCalls.slice(0, MAX_TOOLS_PER_ROUND);
            if (!roundCalls.length) break;

            runState.phase = 'tool';
            runState.statusText = round > 0 ? `正在执行第 ${round + 1} 轮工具…` : '正在执行工具…';
            const roundReceipts: Array<Awaited<ReturnType<typeof executeAiToolCall>>> = [];
            for (const call of roundCalls) {
              runState.activeToolName = call.name;
              const rc = await executeAiToolCall(
                { name: call.name, arguments: call.arguments },
                settings.aiFeatures,
                runtime
              );
              roundReceipts.push(rc);
              const rcData = rc.data && typeof rc.data === 'object' ? (rc.data as Record<string, unknown>) : null;
              const rcUndo = rc.undoPayload && typeof rc.undoPayload === 'object' ? rc.undoPayload : null;
              const targetWordRaw = typeof rcData?.word === 'string'
                ? rcData.word.trim()
                : (typeof rcUndo?.word === 'string' ? rcUndo.word.trim() : '');
              const targetWordIdRaw = Number(rcData?.wordId ?? rcUndo?.wordId);
              const targetTierRaw = rcData?.tier === 'extended' || rcData?.tier === 'beyond' ? rcData.tier : undefined;
              uiReceipts.push({
                id: makeId('rc'),
                toolId: rc.toolId,
                group: rc.group,
                ok: rc.ok,
                summary: rc.summary,
                ...(rc.blocked ? { blocked: true } : {}),
                ...(rc.undoLabel ? { undoLabel: rc.undoLabel } : {}),
                ...(rc.undoPayload ? { undoPayload: rc.undoPayload } : {}),
                ...(targetWordRaw ? { targetWord: targetWordRaw } : {}),
                ...(Number.isFinite(targetWordIdRaw) && targetWordIdRaw > 0 ? { targetWordId: Math.floor(targetWordIdRaw) } : {}),
                ...(targetTierRaw ? { targetTier: targetTierRaw } : {}),
                undone: false
              });
              if (currentRun !== getSessionRunSeq(targetSessionId)) return false;
              targetMsg.receipts = [...uiReceipts];
            }

            lastRoundCalls = roundCalls;
            lastRoundReceipts = roundReceipts;
            lastRoundAssistantContent = sanitizeAssistantOutput(latestParsed.content || '');

            runState.phase = 'thinking';
            runState.activeToolName = '';
            runState.statusText = '正在整理分析…';
            const openaiCalls = roundCalls.map((c, idx) => ({
              id: c.id || `call_${round}_${idx}`,
              type: 'function',
              function: {
                name: c.name,
                arguments: typeof c.rawArguments === 'string' && c.rawArguments.trim()
                  ? c.rawArguments
                  : JSON.stringify(c.arguments || {})
              }
            }));
            const toolReplyMessages: AgentMessage[] = roundCalls.map((call, idx) => {
              const rc = roundReceipts[idx];
              return {
                role: 'tool',
                tool_call_id: call.id || `call_${round}_${idx}`,
                name: call.name,
                content: JSON.stringify({
                  ok: rc?.ok ?? false,
                  summary: rc?.summary ?? '',
                  ...(rc?.data !== undefined ? { data: rc.data } : {}),
                  ...(rc?.error ? { error: rc.error } : {})
                })
              };
            });
            const nextMessages: AgentMessage[] = [
              ...conversationMessages,
              {
                role: 'assistant',
                content: lastRoundAssistantContent || null,
                tool_calls: openaiCalls
              },
              ...toolReplyMessages
            ];
            const nextBody = buildAgentRequestBody({
              messages: nextMessages,
              model: cloudConfig.model,
              features: settings.aiFeatures,
              systemPrompt: basePrompt,
              contextText,
              stream: true,
              protocol: 'openai',
              webSearchReady,
              hasImages: hasImagesInRequest,
              reasoningEffort: cloudConfig.reasoningEffort,
              apiBase: cloudConfig.apiBase
            });
            nextBody.max_tokens = maxTokens;
            // 最后一轮禁止再发起工具调用，直接流式输出最终总结
            if (round === MAX_TOOL_ROUNDS - 1) {
              delete nextBody.tools;
              delete nextBody.tool_choice;
            }

            const nextRes = await runStreamingAgentTurn(nextBody, streamTimeoutMs ?? followUpTimeoutMs);
            if (currentRun !== getSessionRunSeq(targetSessionId)) return false;

            if (!nextRes.ok && !nextRes.text && !(nextRes.toolCalls && nextRes.toolCalls.length)) {
              lastStreamStatus = nextRes.status;
              lastStreamError = nextRes.error || '';
              break;
            }

            const nextParsed = parseStreamAgentOutcome(nextRes);
            if (round < MAX_TOOL_ROUNDS - 1 && nextParsed.toolCalls.length > 0) {
              conversationMessages = nextMessages;
              latestParsed = nextParsed;
              continue;
            }

            const cleanFinal = sanitizeAssistantOutput(nextParsed.content || nextRes.text || '');
            if (cleanFinal) {
              finalLoopText = cleanFinal;
              finalLoopTruncated = nextRes.truncated === true;
              finishedInLoop = true;
            } else {
              lastStreamStatus = nextRes.status;
              lastStreamError = nextRes.error || '汇总流式返回空内容';
            }
            break;
          }

          if (finishedInLoop) {
            targetMsg.content = finalLoopText;
            targetMsg.truncated = finalLoopTruncated;
            lab.markAiOk();
            succeeded = true;
            shouldGenerateFollowUps = !targetMsg.truncated;
            return succeeded;
          }

          // 仅当服务端拒收流式 role: 'tool'（HTTP 400/422）或返回空文本/异常时，降级走 runToolFollowUp（仅配对当轮调用与当轮回执）
          runState.phase = 'thinking';
          runState.activeToolName = '';
          runState.statusText = '正在整理分析…';
          const rejectedToolRole = lastStreamStatus === 400 || lastStreamStatus === 422;
          const outcome = await runToolFollowUp(
            {
              apiMessages: conversationMessages,
              assistantContent: lastRoundAssistantContent,
              toolCalls: lastRoundCalls,
              receipts: lastRoundReceipts,
              model: cloudConfig.model,
              features: settings.aiFeatures,
              systemPrompt: basePrompt,
              contextText,
              maxTokens,
              reasoningEffort: cloudConfig.reasoningEffort,
              apiBase: cloudConfig.apiBase
            },
            {
              isCancelled: () => currentRun !== getSessionRunSeq(targetSessionId),
              postStandardFollowUp: (body) => {
                if (rejectedToolRole) {
                  return Promise.resolve({
                    ok: false,
                    status: lastStreamStatus,
                    error: lastStreamError || '服务端不支持流式 role: tool，自动切流式降级总结'
                  });
                }
                return sendJsonWithReasoningFallback(endpoint.url, endpoint.headers, body, followUpTimeoutMs);
              },
              streamFallback: async (messages, fallbackSys) => {
                activeCloudStreamSessions.add(targetSessionId);
                const writer = createThrottledContentWriter((text) => {
                  if (currentRun !== getSessionRunSeq(targetSessionId)) return;
                  targetMsg.content = text;
                });
                try {
                  return await streamChat(
                    cloudConfig,
                    messages.map((m) => ({
                      role: m.role,
                      content: m.content,
                      at: Date.now()
                    })),
                    fallbackSys,
                    (_piece, full) => {
                      if (currentRun !== getSessionRunSeq(targetSessionId)) return;
                      runState.phase = 'streaming';
                      runState.activeToolName = '';
                      runState.statusText = '正在回复…';
                      writer.push(sanitizeAssistantOutput(full));
                    },
                    { maxTokens, requestId: targetSessionId, ...(streamTimeoutMs ? { timeoutMs: streamTimeoutMs } : {}) }
                  );
                } finally {
                  writer.flush();
                  writer.dispose();
                  activeCloudStreamSessions.delete(targetSessionId);
                }
              }
            }
          );

          if (currentRun !== getSessionRunSeq(targetSessionId)) return false;
          const cleanOutcome = sanitizeAssistantOutput(outcome.content || '');
          targetMsg.content = cleanOutcome || '工具已执行，但汇总回复为空，请点击重试。';
          targetMsg.truncated = outcome.truncated;
          if (outcome.ok && cleanOutcome) {
            lab.markAiOk();
            succeeded = true;
            shouldGenerateFollowUps = !targetMsg.truncated;
          } else {
            targetMsg.failed = !cleanOutcome;
            if (targetMsg.failed) runState.lastError = targetMsg.content;
            lab.markAiFail('');
          }
          return succeeded;
        }

        // ── 分支 C：本地 GGUF 模型（严守 runLocalExclusive；带图历史自动降级为纯文本占位） ──
        if (localOk) {
          const sysPrompt = buildAgentSystemPrompt(basePrompt, settings.aiFeatures, contextText, {
            protocol: 'text',
            webSearchReady,
            hasImages: false
          });
          const flatPrompt = [
            sysPrompt,
            ...allContextTurns.map((turn) => {
              const textContent = formatTurnContentForApi(turn, { visionEnabled: false });
              return `${turn.role === 'user' ? '用户' : '助教'}：${typeof textContent === 'string' ? textContent : ''}`;
            }),
            '助教：'
          ].join('\n\n');

          const localWriter = createThrottledContentWriter((text) => {
            if (currentRun !== getSessionRunSeq(targetSessionId)) return;
            targetMsg.content = text;
          });
          let res: Awaited<ReturnType<typeof localGenerateStream>>;
          try {
            res = await runLocalExclusive(() =>
              localGenerateStream(
                flatPrompt,
                (_piece, full) => {
                  if (currentRun !== getSessionRunSeq(targetSessionId)) return;
                  runState.phase = 'streaming';
                  runState.activeToolName = '';
                  runState.statusText = '本地生成中…';
                  localWriter.push(sanitizeAssistantOutput(full));
                },
                { maxTokens: settings.resolvedLocalPredict }
              )
            );
          } finally {
            localWriter.flush();
            localWriter.dispose();
          }
          if (currentRun !== getSessionRunSeq(targetSessionId)) return false;

          const finalText = (res.text || targetMsg.content || '').trim();
          if (!res.ok && !finalText) {
            targetMsg.failed = true;
            targetMsg.content = res.error || '本地模型推理失败，请重试。';
            runState.lastError = targetMsg.content;
            return false;
          }

          if (activeTools.length > 0) {
            const parsed = parseToolCallsFromResponse(finalText);
            if (parsed.toolCalls.length > 0) {
              runState.phase = 'tool';
              runState.statusText = '正在执行工具…';
              const runtime = buildToolRuntime(mergeSources, { hasImages: false });
              const uiReceipts: AiChatReceiptItem[] = [];
              for (const call of parsed.toolCalls.slice(0, MAX_TOOLS_PER_ROUND)) {
                runState.activeToolName = call.name;
                const rc = await executeAiToolCall(
                  { name: call.name, arguments: call.arguments },
                  settings.aiFeatures,
                  runtime
                );
                const rcData = rc.data && typeof rc.data === 'object' ? (rc.data as Record<string, unknown>) : null;
                const rcUndo = rc.undoPayload && typeof rc.undoPayload === 'object' ? rc.undoPayload : null;
                const targetWordRaw = typeof rcData?.word === 'string'
                  ? rcData.word.trim()
                  : (typeof rcUndo?.word === 'string' ? rcUndo.word.trim() : '');
                const targetWordIdRaw = Number(rcData?.wordId ?? rcUndo?.wordId);
                const targetTierRaw = rcData?.tier === 'extended' || rcData?.tier === 'beyond' ? rcData.tier : undefined;
                uiReceipts.push({
                  id: makeId('rc'),
                  toolId: rc.toolId,
                  group: rc.group,
                  ok: rc.ok,
                  summary: rc.summary,
                  ...(rc.blocked ? { blocked: true } : {}),
                  ...(rc.undoLabel ? { undoLabel: rc.undoLabel } : {}),
                  ...(rc.undoPayload ? { undoPayload: rc.undoPayload } : {}),
                  ...(targetWordRaw ? { targetWord: targetWordRaw } : {}),
                  ...(Number.isFinite(targetWordIdRaw) && targetWordIdRaw > 0 ? { targetWordId: Math.floor(targetWordIdRaw) } : {}),
                  ...(targetTierRaw ? { targetTier: targetTierRaw } : {}),
                  undone: false
                });
              }
              if (currentRun !== getSessionRunSeq(targetSessionId)) return false;
              targetMsg.receipts = uiReceipts;
              targetMsg.content = sanitizeAssistantOutput(parsed.content) || uiReceipts.map((r) => r.summary).join('\n');
              targetMsg.truncated = false;
              succeeded = true;
              return true;
            }
          }

          targetMsg.content = sanitizeAssistantOutput(finalText) || finalText;
          targetMsg.truncated = res.truncated === true;
          succeeded = true;
          shouldGenerateFollowUps = !targetMsg.truncated;
          return true;
        }

        return false;
      } catch (err) {
        if (currentRun !== getSessionRunSeq(targetSessionId)) return false;
        targetMsg.failed = true;
        targetMsg.content = (err as Error)?.message || '执行出错，请稍后重试。';
        runState.lastError = targetMsg.content;
        return false;
      } finally {
        targetMsg.pending = false;
        if (currentRun === getSessionRunSeq(targetSessionId)) {
          runState.sending = false;
          runState.phase = 'idle';
          runState.activeToolName = '';
          runState.statusText = '';
          runState.startedAt = 0;
          this.syncCompatRunState();
          session.updatedAt = Date.now();
          this.recordSessionUnreadIfNotViewing(targetSessionId);
          this.persistSessions();
          if (succeeded && shouldGenerateFollowUps) {
            void this.generateFollowUpsFor(targetSessionId, targetMsg.id, engine);
          }
        }
      }
    },

    async continueMessage(msgId: string, options?: SendMessageOptions): Promise<boolean> {
      this.init();
      const targetSessionId = options?.sessionId || this.activeSessionId;
      const session = this.findSession(targetSessionId);
      if (!session) return false;
      const runState = this.ensureRunState(session.id);
      if (runState.sending) return false;

      const idx = session.messages.findIndex((m) => m.id === msgId);
      if (idx < 0) return false;
      const msg = session.messages[idx];
      if (!msg || msg.role !== 'assistant' || msg.failed || !msg.truncated || !msg.content.trim()) {
        return false;
      }

      const lab = useLabStore();
      const settings = useSettingsStore();
      const aiContext = useAiContextStore();
      const cloudOk = lab.cloudReady && lab.ai.network === true;
      const localOk = lab.localLoaded;
      if (!cloudOk && !localOk) {
        uni.showToast({ title: '暂无可用 AI 引擎，无法续写', icon: 'none' });
        return false;
      }

      const engine: 'cloud' | 'local' = options?.engine
        ? (options.engine === 'cloud' && cloudOk ? 'cloud' : options.engine === 'local' && localOk ? 'local' : (cloudOk ? 'cloud' : 'local'))
        : this.activeChatEngine;
      const currentRun = nextSessionRunSeq(session.id);
      nextSessionFollowUpSeq(session.id);

      const baseText = msg.content;
      const continuePrompt = buildContinuePrompt(baseText);
      const priorTurns: ChatTurn[] = session.messages
        .slice(0, idx)
        .filter((m) => !m.pending && !m.failed && (m.content.trim() || (m.images && m.images.length > 0)))
        .slice(-6)
        .map((m) => ({
          role: m.role,
          content: m.content,
          at: m.at,
          ...(m.images?.length ? { images: m.images } : {})
        }));

      const basePrompt = lab.systemPrompt || readSystemPrompt();
      const contextText = settings.aiFeatures.aiCurrentContext !== false ? aiContext.formatContextSummary() : '';
      const sysPrompt = contextText ? `${basePrompt}\n\n${contextText}` : basePrompt;
      const maxTokens = options?.source === 'orb'
        ? settings.resolvedCloudMaxTokens('orb')
        : settings.resolvedCloudMaxTokens('chat');

      msg.pending = true;
      msg.truncated = false;
      runState.sending = true;
      runState.phase = 'streaming';
      runState.activeToolName = '';
      runState.statusText = '续写中…';
      runState.lastError = '';
      runState.startedAt = Date.now();
      this.syncCompatRunState();

      let succeeded = false;
      try {
        if (engine === 'cloud' && cloudOk) {
          activeCloudStreamSessions.add(session.id);
          const writer = createThrottledContentWriter((text) => {
            if (currentRun !== getSessionRunSeq(session.id)) return;
            msg.content = text;
          });
          let res: Awaited<ReturnType<typeof streamChat>>;
          try {
            res = await streamChat(
              lab.ai,
              [
                ...priorTurns,
                { role: 'assistant', content: baseText, at: msg.at },
                { role: 'user', content: continuePrompt, at: Date.now() }
              ],
              sysPrompt,
              (_piece, full) => {
                if (currentRun !== getSessionRunSeq(session.id)) return;
                writer.push(baseText + sanitizeAssistantOutput(full));
              },
              { maxTokens, requestId: session.id, visionEnabled: false, ...(options?.timeoutMs ? { timeoutMs: options.timeoutMs } : {}) }
            );
          } finally {
            writer.flush();
            writer.dispose();
            activeCloudStreamSessions.delete(session.id);
          }
          if (currentRun !== getSessionRunSeq(session.id)) return false;
          const cleanResText = sanitizeAssistantOutput(res.text || '');
          if (!res.ok && !cleanResText && msg.content === baseText) {
            msg.truncated = true;
            runState.lastError = res.error || '续写失败，请重试';
            lab.markAiFail('');
            uni.showToast({ title: res.error || '续写失败，请重试', icon: 'none' });
            return false;
          }
          if (cleanResText) msg.content = baseText + cleanResText;
          msg.truncated = res.truncated === true;
          lab.markAiOk();
          succeeded = true;
          return true;
        }

        if (localOk) {
          const flatPrompt = [
            sysPrompt,
            ...priorTurns.map((m) => {
              const txt = formatTurnContentForApi(m, { visionEnabled: false });
              return `${m.role === 'user' ? '用户' : '助教'}：${typeof txt === 'string' ? txt : ''}`;
            }),
            `助教：${baseText}`,
            `用户：${continuePrompt}`,
            '助教：'
          ].join('\n\n');

          const localWriter = createThrottledContentWriter((text) => {
            if (currentRun !== getSessionRunSeq(session.id)) return;
            msg.content = text;
          });
          let res: Awaited<ReturnType<typeof localGenerateStream>>;
          try {
            res = await runLocalExclusive(() =>
              localGenerateStream(
                flatPrompt,
                (_piece, full) => {
                  if (currentRun !== getSessionRunSeq(session.id)) return;
                  localWriter.push(baseText + sanitizeAssistantOutput(full));
                },
                { maxTokens: settings.resolvedLocalPredict }
              )
            );
          } finally {
            localWriter.flush();
            localWriter.dispose();
          }
          if (currentRun !== getSessionRunSeq(session.id)) return false;
          const appended = sanitizeAssistantOutput(res.text || '');
          if (!res.ok && !appended && msg.content === baseText) {
            msg.truncated = true;
            runState.lastError = res.error || '本地续写失败，请重试';
            uni.showToast({ title: res.error || '本地续写失败，请重试', icon: 'none' });
            return false;
          }
          if (appended) msg.content = baseText + appended;
          msg.truncated = res.truncated === true;
          succeeded = true;
          return true;
        }
        return false;
      } catch (err) {
        if (currentRun !== getSessionRunSeq(session.id)) return false;
        if (msg.content === baseText) msg.truncated = true;
        runState.lastError = (err as Error)?.message || '续写出错，请重试';
        uni.showToast({ title: runState.lastError, icon: 'none' });
        return false;
      } finally {
        msg.pending = false;
        if (currentRun === getSessionRunSeq(session.id)) {
          runState.sending = false;
          runState.phase = 'idle';
          runState.activeToolName = '';
          runState.statusText = '';
          runState.startedAt = 0;
          this.syncCompatRunState();
          session.updatedAt = Date.now();
          this.recordSessionUnreadIfNotViewing(session.id);
          this.persistSessions();
          if (succeeded && !msg.truncated) {
            void this.generateFollowUpsFor(session.id, msg.id, engine);
          }
        }
      }
    },

    async retryLastFailed(options?: SendMessageOptions): Promise<boolean> {
      this.init();
      const targetSessionId = options?.sessionId || this.activeSessionId;
      const session = this.findSession(targetSessionId);
      if (!session) return false;
      const runState = this.ensureRunState(session.id);
      const last = session.messages[session.messages.length - 1];
      if (!last?.failed || runState.sending) return false;
      const lastUser = [...session.messages].reverse().find((m) => m.role === 'user');
      if (!lastUser) return false;
      const userIdx = session.messages.lastIndexOf(lastUser);
      const retryImages = lastUser.images ? [...lastUser.images] : undefined;
      session.messages = session.messages.slice(0, userIdx);
      this.persistSessions();
      return this.sendMessage(lastUser.content, {
        ...options,
        sessionId: session.id,
        ...(retryImages && retryImages.length > 0 ? { images: retryImages } : {})
      });
    },

    undoReceipt(msgId: string, receiptId: string, sessionId?: string): boolean {
      const session = this.findSession(sessionId);
      const msg = session?.messages.find((m) => m.id === msgId);
      const rc = msg?.receipts?.find((r) => r.id === receiptId);
      if (!rc || rc.undone || !rc.undoPayload) return false;

      const progress = useProgressStore();
      const exam = useExamStore();
      const payload = rc.undoPayload;
      const action = String(payload.action || '');

      try {
        if (action === 'unfavorite_word') {
          const wordId = Number(payload.wordId)
            || findAnyWordByText(String(payload.word || ''))?.id
            || lookupCoreWord(String(payload.word || ''))?.id;
          if (wordId) {
            const prevFav = Boolean(payload.prevFav);
            const prevNote = typeof payload.prevNote === 'string' ? payload.prevNote : '';
            progress.setWordFavorite(wordId, prevFav, prevNote || undefined);
            if (prevFav) progress.setWordNote(wordId, prevNote);
            if (payload.addedMistake && !payload.prevMistakePresent) {
              progress.removeMistake(wordId);
            }
          }
        } else if (action === 'remove_word_mistake') {
          const wordId = Number(payload.wordId)
            || findAnyWordByText(String(payload.word || ''))?.id
            || lookupCoreWord(String(payload.word || ''))?.id;
          if (wordId && !payload.wasPresent) {
            progress.removeMistake(wordId);
          }
        } else if (action === 'delete_custom_word' || action === 'remove_custom_word') {
          const wordId = Number(payload.wordId) || findCustomWordByText(String(payload.word || ''))?.id;
          if (wordId) {
            progress.removeCustomWord(wordId);
          }
        } else if (action === 'restore_custom_word') {
          const prevSnapshot = payload.prevSnapshot as CustomWordItem | undefined;
          if (prevSnapshot && typeof prevSnapshot === 'object' && Number(prevSnapshot.id) > 0) {
            progress.restoreCustomWordSnapshot(prevSnapshot);
            const wordId = Number(prevSnapshot.id);
            const prevFav = Boolean(payload.prevFav);
            const prevNote = typeof payload.prevNote === 'string' ? payload.prevNote : '';
            progress.setWordFavorite(wordId, prevFav, prevNote || undefined);
            if (prevFav) progress.setWordNote(wordId, prevNote);
            const prevMistakePresent = Boolean(payload.prevMistakePresent);
            const currentlyMistake = progress.mistakes.some((item) => item.wordId === wordId);
            if (!prevMistakePresent && currentlyMistake) {
              progress.removeMistake(wordId);
            } else if (prevMistakePresent && !currentlyMistake) {
              progress.recordMistake(wordId, 'study');
            }
          }
        } else if (action === 'unfavorite_question') {
          const passageId = String(payload.passageId || '');
          const questionId = String(payload.questionId || '');
          if (passageId && questionId) {
            exam.setQuestionFavorite(passageId, questionId, Boolean(payload.prevFav));
          }
        } else if (action === 'unfavorite_passage') {
          const passageId = String(payload.passageId || '');
          if (passageId) {
            exam.setPassageFavorite(passageId, Boolean(payload.prevFav));
          }
        }
        rc.undone = true;
        this.persistSessions();
        uni.showToast({ title: '已撤销该操作', icon: 'success' });
        return true;
      } catch (err) {
        uni.showToast({
          title: (err as Error)?.message || '撤销失败',
          icon: 'none'
        });
        return false;
      }
    },

    /* ── 魔性串词小剧场后台执行引擎 ── */
    setStoryStyle(style: StoryStyle) {
      this.storyStyle = normalizeStoryStyle(style);
      this.storyError = '';
    },
    refreshStoryWords(seedWords?: WordItem[]): WordItem[] {
      const progress = useProgressStore();
      if (!progress.loaded) progress.init();
      this.storyError = '';

      if (seedWords && seedWords.length > 0) {
        const shuffled = [...seedWords];
        for (let i = shuffled.length - 1; i > 0; i -= 1) {
          const j = Math.floor(Math.random() * (i + 1));
          [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
        }
        const targetCount = Math.min(8, Math.max(Math.min(5, shuffled.length), Math.min(6, shuffled.length)));
        const nextWords = shuffled.slice(0, targetCount);
        this.storyPreviousWordIds = nextWords.map((w) => w.id);
        this.storyWordPool = nextWords;
        return nextWords;
      }

      const dailyWrongWords = progress.dailyLog[localDateKey()]?.wrongWords;
      const excludeIds = this.storyPreviousWordIds.length > 0
        ? new Set(this.storyPreviousWordIds)
        : undefined;
      const picked = pickStoryWords({
        dailyWrongWords,
        mistakes: progress.mistakes,
        wrongCounts: progress.wrongCounts,
        allWords: [...wordById.values()],
        count: 6,
        excludeIds
      });
      this.storyPreviousWordIds = picked.map((w) => w.id);
      this.storyWordPool = picked;
      return picked;
    },
    stopStoryGeneration() {
      const wasRunning = this.storyRunning;
      storyRunSeq += 1;
      this.storyRunning = false;
      if (wasRunning) {
        void cancelCloudStream('story_stream');
      }
    },
    async generateStory(
      words?: WordItem[],
      style?: StoryStyle,
      options?: { engine?: 'cloud' | 'local' }
    ): Promise<StoryRecord | null> {
      this.init();
      if (this.storyRunning) return null;

      const lab = useLabStore();
      lab.init();
      const cloudOk = lab.cloudReady && lab.ai.network === true;
      const localOk = lab.localLoaded;
      if (!cloudOk && !localOk) {
        this.storyError = '当前没有可用的 AI 引擎，请先配置云端或加载本地模型。';
        return null;
      }

      const targetWords = Array.isArray(words) && words.length > 0
        ? [...words]
        : (this.storyWordPool.length > 0 ? [...this.storyWordPool] : this.refreshStoryWords());
      if (!targetWords.length) {
        this.storyError = '词库暂无可用词，请先学习或刷新词库。';
        return null;
      }

      const currentStyle = style ? normalizeStoryStyle(style) : this.storyStyle;
      this.storyStyle = currentStyle;
      this.storyWordPool = targetWords;
      this.storyPreviousWordIds = targetWords.map((w) => w.id);

      const engine: 'cloud' | 'local' = options?.engine
        ? (options.engine === 'cloud' && cloudOk ? 'cloud' : options.engine === 'local' && localOk ? 'local' : (cloudOk ? 'cloud' : 'local'))
        : this.activeStoryEngine;
      this.storyPreferredEngine = engine;

      const runId = ++storyRunSeq;
      this.storyError = '';
      this.storyStreamText = '';
      this.storyRunning = true;

      const built = buildStoryPrompt(targetWords, currentStyle);
      let created: StoryRecord | null = null;

      try {
        let result: { ok: boolean; text: string; error?: string };

        if (engine === 'cloud' && cloudOk) {
          result = await streamChat(
            lab.ai,
            [{ role: 'user', content: built.userPrompt, at: Date.now() }],
            built.systemPrompt,
            (_piece, full) => {
              if (runId !== storyRunSeq) return;
              this.storyStreamText = full;
            },
            { requestId: 'story_stream' }
          );
        } else if (localOk) {
          result = await runLocalExclusive(() =>
            localGenerateStream(built.combinedPrompt, (_piece, full) => {
              if (runId !== storyRunSeq) return;
              this.storyStreamText = full;
            })
          );
        } else {
          this.storyError = '当前没有可用的 AI 引擎，请先配置云端或加载本地模型。';
          return null;
        }

        if (runId !== storyRunSeq) return null;

        const finalText = (result.text || this.storyStreamText || '').trim();
        if (!result.ok && !finalText) {
          this.storyError = result.error || '生成失败，可以试试复制 Prompt 到外部提问。';
          return null;
        }
        this.storyStreamText = finalText;

        if (finalText) {
          const record: StoryRecord = {
            id: `story_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            style: currentStyle,
            wordIds: targetWords.map((w) => w.id),
            words: targetWords.map((w) => w.word),
            content: finalText,
            createdAt: Date.now()
          };
          appendStoryRecord(record);
          this.storyCurrent = record;
          this.storyHistory = getStoryHistory();
          created = record;
        }

        if (!result.ok && result.error) {
          this.storyError = result.error;
        }
        return created;
      } catch (e) {
        if (runId !== storyRunSeq) return null;
        this.storyError = (e as Error)?.message || '生成出错，请稍后重试。';
        return null;
      } finally {
        if (runId === storyRunSeq) {
          this.storyRunning = false;
          if (created) {
            this.recordStoryUnreadIfHidden();
          }
        }
      }
    },
    deleteStory(id: string) {
      deleteStoryRecord(id);
      this.storyHistory = getStoryHistory();
      if (this.storyCurrent?.id === id) {
        this.storyCurrent = this.storyHistory[0] ?? null;
      }
    },
    reloadStoryHistory() {
      this.storyHistory = getStoryHistory();
    }
  }
});
