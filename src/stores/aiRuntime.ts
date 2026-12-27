import { defineStore } from 'pinia';
import { getRareMeaning } from '@/data/rareMeanings';
import { wordById } from '@/utils/wordLookup';
import { useAiContextStore } from '@/stores/aiContext';
import { useExamStore } from '@/stores/exam';
import { useLabStore } from '@/stores/lab';
import { useProgressStore } from '@/stores/progress';
import { useSettingsStore } from '@/stores/settings';
import {
  isUnsupportedReasoningParamError,
  isVisionEnabled,
  stripReasoningEffortParams
} from '@/utils/ai';
import { getImageDataUrl, pruneUnusedImages, type ChatImageRef } from '@/utils/imageStore';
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
  buildTurnContentForApi,
  describeHttpError,
  parseFollowUps,
  readSystemPrompt,
  requestFollowUps,
  resolveEndpoint,
  saveChat,
  translateNetworkError,
  type ChatTurn
} from '@/utils/chat';
import { cancelCloudStream, streamChat } from '@/utils/cloudStream';
import { lookupCoreWord } from '@/utils/examPlugins/readingPartA';
import { localDateKey } from '@/utils/heatmap';
import {
  generate as localGenerate,
  generateStream as localGenerateStream,
  runLocalExclusive
} from '@/utils/localModel';
import type { WordItem } from '@/utils/quiz';
import {
  appendStoryRecord,
  deleteStoryRecord,
  getAiSessions,
  getStoryHistory,
  saveAiSessions,
  type AiSessionRecord,
  type AiStoredMessage
} from '@/utils/storage';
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
  /** 仅存轻量 IndexedDB 图片引用，绝不往 localStorage 写入 Base64 */
  imageIds?: ChatImageRef[];
  contextLabel?: string;
  model?: string;
}

export interface SendMessageOptions {
  engine?: 'cloud' | 'local';
  source?: 'panel' | 'orb';
  /** 指定写入的目标会话 ID（省略则取调用瞬间的 activeSessionId） */
  sessionId?: string;
  /** 超时硬熔断（毫秒），省略时默认 JSON 45s / 流式 95s */
  timeoutMs?: number;
  /** 若当前已有旧请求卡住/运行中，先中止旧请求再立刻发起新提问 */
  forceInterrupt?: boolean;
  /** 轻量图片引用（将随消息持久化至 localStorage） */
  imageIds?: ChatImageRef[];
  /** 当前发送轮次的压缩 Base64 Data URL（仅请求瞬间使用，绝不落盘） */
  imageDataUrls?: string[];
}

export interface AiChatSession {
  id: string;
  title: string;
  pinned: boolean;
  createdAt: number;
  updatedAt: number;
  messages: AiRuntimeMessage[];
  /** 以下为按会话独立维护的运行态，绝不落盘 */
  running: boolean;
  phase: AiChatPhase;
  statusText: string;
  startedAt: number;
  unreadCount: number;
}

const DEFAULT_SESSION_TITLE = '新话题';
const LEGACY_SESSION_TITLE = '默认对话';
const SESSION_TITLE_MAX = 32;
const AUTO_TITLE_MAX = 16;

const CLOUD_JSON_TIMEOUT_MS = 45000;
const CLOUD_FOLLOWUP_TIMEOUT_MS = 55000;
const STALE_CHAT_LOCK_MS = 120000;

const chatRunSeqMap = new Map<string, number>();
const followUpSeqMap = new Map<string, number>();
const abortControllerMap = new Map<string, AbortController>();
let storyRunSeq = 0;

function nextSeq(map: Map<string, number>, key: string): number {
  const next = (map.get(key) ?? 0) + 1;
  map.set(key, next);
  return next;
}

function currentSeq(map: Map<string, number>, key: string): number {
  return map.get(key) ?? 0;
}

function summarizeSessionTitle(rawText: string, hasImages = false): string {
  const cleaned = String(rawText ?? '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[#>*_`[\]()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return hasImages ? '图片提问' : DEFAULT_SESSION_TITLE;
  return cleaned.length > AUTO_TITLE_MAX ? `${cleaned.slice(0, AUTO_TITLE_MAX)}…` : cleaned;
}

function isAutoTitleEligible(title: string): boolean {
  const t = String(title ?? '').trim();
  return !t || t === DEFAULT_SESSION_TITLE || t === LEGACY_SESSION_TITLE;
}

function makeSession(init?: Partial<AiChatSession>): AiChatSession {
  const now = Date.now();
  return {
    id: init?.id || makeId('sess'),
    title: (init?.title && init.title.trim()) ? init.title.trim().slice(0, SESSION_TITLE_MAX) : DEFAULT_SESSION_TITLE,
    pinned: init?.pinned === true,
    createdAt: Number.isFinite(init?.createdAt) ? Number(init?.createdAt) : now,
    updatedAt: Number.isFinite(init?.updatedAt) ? Number(init?.updatedAt) : now,
    messages: Array.isArray(init?.messages) ? init!.messages : [],
    running: false,
    phase: 'idle',
    statusText: '',
    startedAt: 0,
    unreadCount: 0
  };
}

function storedToSession(record: AiSessionRecord): AiChatSession {
  const messages: AiRuntimeMessage[] = (record.messages || []).map((m) => ({
    id: m.id,
    role: m.role,
    content: m.content,
    at: m.at,
    ...(m.failed ? { failed: true } : {}),
    ...(m.truncated ? { truncated: true } : {}),
    ...(m.imageIds?.length ? { imageIds: m.imageIds.map((img) => ({ ...img })) } : {}),
    ...(m.followUps?.length ? { followUps: [...m.followUps] } : {}),
    ...(m.receipts?.length
      ? {
          receipts: m.receipts.map((rc) => ({
            ...rc,
            toolId: rc.toolId as AiToolId
          }))
        }
      : {}),
    ...(m.sources?.length ? { sources: m.sources.map((s) => ({ ...s })) } : {}),
    ...(m.contextLabel ? { contextLabel: m.contextLabel } : {}),
    ...(m.model ? { model: m.model } : {})
  }));
  return makeSession({
    id: record.id,
    title: record.title,
    pinned: record.pinned === true,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    messages
  });
}

function sessionToStored(session: AiChatSession): AiSessionRecord {
  const messages: AiStoredMessage[] = session.messages
    .filter((m) => !m.pending && (m.content.trim().length > 0 || (m.imageIds?.length ?? 0) > 0))
    .map((m) => ({
      id: m.id,
      role: m.role,
      content: m.content,
      at: m.at,
      ...(m.failed ? { failed: true } : {}),
      ...(m.truncated ? { truncated: true } : {}),
      ...(m.imageIds?.length
        ? {
            imageIds: m.imageIds.map((img) => ({
              id: img.id,
              width: img.width,
              height: img.height,
              ...(img.mimeType ? { mimeType: img.mimeType } : {})
            }))
          }
        : {}),
      ...(m.followUps?.length ? { followUps: [...m.followUps] } : {}),
      ...(m.receipts?.length ? { receipts: m.receipts.map((rc) => ({ ...rc })) } : {}),
      ...(m.sources?.length ? { sources: m.sources.map((s) => ({ ...s })) } : {}),
      ...(m.contextLabel ? { contextLabel: m.contextLabel } : {}),
      ...(m.model ? { model: m.model } : {})
    }));
  return {
    id: session.id,
    title: session.title,
    ...(session.pinned ? { pinned: true } : {}),
    createdAt: session.createdAt,
    updatedAt: session.updatedAt,
    messages
  };
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function turnsToRuntimeMessages(turns: ChatTurn[]): AiRuntimeMessage[] {
  const result: AiRuntimeMessage[] = [];
  for (let idx = 0; idx < turns.length; idx += 1) {
    const turn = turns[idx];
    if (turn.role !== 'user' && turn.role !== 'assistant') continue;
    const at = Number.isFinite(turn.at) && turn.at >= 0 ? Math.floor(turn.at) : 0;
    result.push({
      id: `lab_${at}_${idx}_${turn.role}`,
      role: turn.role,
      content: turn.content,
      at,
      ...(turn.failed ? { failed: true } : {}),
      ...(turn.truncated ? { truncated: true } : {}),
      ...(turn.imageIds?.length ? { imageIds: turn.imageIds.map((img) => ({ ...img })) } : {}),
      ...(turn.followUps?.length ? { followUps: [...turn.followUps] } : {})
    });
  }
  return result;
}

function runtimeMessagesToTurns(messages: AiRuntimeMessage[]): ChatTurn[] {
  const turns: ChatTurn[] = messages
    .filter((msg) => !msg.pending && (msg.content.trim().length > 0 || (msg.imageIds?.length ?? 0) > 0))
    .map((msg) => ({
      role: msg.role,
      content: msg.content,
      at: msg.at,
      ...(msg.failed ? { failed: true } : {}),
      ...(msg.truncated ? { truncated: true } : {}),
      ...(msg.imageIds?.length ? { imageIds: msg.imageIds.map((img) => ({ id: img.id, width: img.width, height: img.height, ...(img.mimeType ? { mimeType: img.mimeType } : {}) })) } : {}),
      ...(msg.followUps?.length ? { followUps: [...msg.followUps] } : {})
    }));
  const sliced = turns.slice(-CHAT_KEEP);
  while (sliced.length && sliced[0].role !== 'user') sliced.shift();
  return sliced;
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
  url: string,
  headers: Record<string, string>,
  body: Record<string, unknown>,
  timeoutMs = CLOUD_JSON_TIMEOUT_MS,
  sessionId = '__default__'
): Promise<{ ok: boolean; status?: number; payload?: unknown; error?: string }> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  if (controller) abortControllerMap.set(sessionId, controller);
  let timedOut = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  try {
    const native = getNativeHttp();
    let status = 0;
    let rawData: unknown = null;
    let rawText = '';

    if (native) {
      // Android CapacitorHttp 不支持 AbortController.signal，必须用 JS 层 Promise.race 实现硬超时与手动中止
      const guardPromise = new Promise<never>((_, reject) => {
        const makeAbortError = (msg: string) => {
          const e = new Error(msg);
          e.name = 'AbortError';
          return e;
        };
        timer = setTimeout(() => {
          timedOut = true;
          void cancelCloudStream();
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
          connectTimeout: 12000,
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
    if (abortControllerMap.get(sessionId) === controller) abortControllerMap.delete(sessionId);
  }
}

function buildToolRuntime(onSources?: (items: AiRuntimeSource[]) => void): AiToolRuntime {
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
      const hit = lookupCoreWord(word);
      const rare = getRareMeaning(word);
      if (!hit) {
        return { found: false, word, message: '未在核心 2192 词库中找到该词。', rare };
      }
      return {
        found: true,
        wordId: hit.id,
        word: hit.word,
        phonetic: hit.phonetic,
        pos: hit.pos,
        meaning: hit.meaning,
        unit: hit.unit,
        lesson: hit.lesson ?? null,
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
      const hit = lookupCoreWord(word);
      if (!hit) {
        throw new Error(`未在核心词库中找到单词「${word}」`);
      }
      const prevFav = progress.isWordFavorite(hit.id);
      const prevNote = progress.getWordNote(hit.id) || '';
      progress.setWordFavorite(hit.id, true, note || prevNote || undefined);
      return {
        summary: `已收藏核心词「${hit.word}」${note ? `（笔记：${note}）` : ''}。`,
        data: { wordId: hit.id, word: hit.word, unit: hit.unit, lesson: hit.lesson },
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
      const hit = lookupCoreWord(word);
      if (!hit) {
        throw new Error(`未在核心词库中找到单词「${word}」`);
      }
      const wasPresent = progress.mistakes.some((item) => item.wordId === hit.id);
      progress.recordMistake(hit.id, 'study');
      return {
        summary: `已将「${hit.word}」加入错题本${reason ? `（${reason}）` : ''}。`,
        data: { wordId: hit.id, word: hit.word },
        undoLabel: `撤回错词「${hit.word}」`,
        undoPayload: {
          action: 'remove_word_mistake',
          wordId: hit.id,
          word: hit.word,
          wasPresent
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
    /** 在全屏 AI 对话页时置 true，AiAgentOrb 据此自动隐身避免套娃 */
    fullScreenAiActive: false,
    /** 供悬浮球「全屏展开」通知 index.vue 切到 AI Tab (1)，或全屏「最小化到悬浮球」切离 AI Tab */
    requestedTab: null as number | null,
    /** 供 AiPanel 感知「从悬浮球全屏展开」并自动进入 chat 视图 */
    pendingOpenChatView: false,
    /** 多会话列表（置顶优先，按 updatedAt 倒序展示） */
    sessions: [] as AiChatSession[],
    /** 当前聚焦的会话 ID（全屏与悬浮球共享同一激活会话） */
    activeSessionId: '' as string,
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
    unreadStoryCount: 0,
    pendingDraft: '',
    initialized: false
  }),
  getters: {
    sortedSessions: (state): AiChatSession[] => {
      return [...state.sessions].sort((a, b) => {
        const pinDiff = (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
        if (pinDiff !== 0) return pinDiff;
        return (b.updatedAt - a.updatedAt) || (b.createdAt - a.createdAt);
      });
    },
    activeSession(state): AiChatSession | null {
      if (!state.sessions.length) return null;
      return state.sessions.find((s) => s.id === state.activeSessionId) ?? state.sessions[0];
    },
    /** 向后兼容：始终返回当前激活会话的消息列表 */
    messages(): AiRuntimeMessage[] {
      return this.activeSession?.messages ?? [];
    },
    /** 向后兼容：仅代表当前激活会话是否在生成（不阻塞用户切到其他会话继续聊） */
    chatRunning(): boolean {
      return this.activeSession?.running === true;
    },
    chatPhase(): AiChatPhase {
      return this.activeSession?.phase ?? 'idle';
    },
    chatStatusText(): string {
      return this.activeSession?.statusText ?? '';
    },
    anyChatRunning: (state): boolean => state.sessions.some((s) => s.running),
    unreadChatCount: (state): number =>
      state.sessions.reduce((sum, s) => sum + (s.unreadCount > 0 ? s.unreadCount : 0), 0),
    hasBackgroundActivity(): boolean {
      return this.anyChatRunning || this.storyRunning;
    },
    hasUnread(): boolean {
      return this.unreadChatCount > 0 || this.unreadStoryCount > 0;
    },
    unreadTotal(): number {
      return this.unreadChatCount + this.unreadStoryCount;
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
    findSession(sessionId?: string): AiChatSession | null {
      if (!this.sessions.length) return null;
      const targetId = sessionId || this.activeSessionId;
      return this.sessions.find((s) => s.id === targetId) ?? null;
    },
    ensureActiveSession(): AiChatSession {
      const existing = this.findSession(this.activeSessionId) ?? this.sessions[0];
      if (existing) {
        if (this.activeSessionId !== existing.id) this.activeSessionId = existing.id;
        return existing;
      }
      const created = makeSession({ title: DEFAULT_SESSION_TITLE });
      this.sessions.push(created);
      this.activeSessionId = created.id;
      this.persistSessions();
      return created;
    },
    collectAllImageIds(): string[] {
      const ids = new Set<string>();
      for (const s of this.sessions) {
        for (const m of s.messages) {
          if (!Array.isArray(m.imageIds)) continue;
          for (const ref of m.imageIds) {
            if (ref?.id) ids.add(ref.id);
          }
        }
      }
      return [...ids];
    },
    persistSessions() {
      saveAiSessions(this.sessions.map(sessionToStored));
    },
    /** 幂等初始化：老版本单轨 lab.chat 自动无损迁移为第一条默认会话 */
    initFromLab() {
      if (this.initialized) return;
      const lab = useLabStore();
      lab.init();
      const stored = getAiSessions();
      if (stored.length > 0) {
        this.sessions = stored.map(storedToSession);
        this.activeSessionId = this.sortedSessions[0].id;
      } else if (lab.chat.length > 0) {
        const legacyMsgs = turnsToRuntimeMessages(lab.chat);
        const firstUser = legacyMsgs.find((m) => m.role === 'user');
        const createdAt = legacyMsgs[0]?.at || Date.now();
        const updatedAt = legacyMsgs[legacyMsgs.length - 1]?.at || createdAt;
        const migrated = makeSession({
          id: 'session_default',
          title: firstUser
            ? summarizeSessionTitle(firstUser.content, (firstUser.imageIds?.length ?? 0) > 0)
            : LEGACY_SESSION_TITLE,
          createdAt,
          updatedAt,
          messages: legacyMsgs
        });
        this.sessions = [migrated];
        this.activeSessionId = migrated.id;
        this.persistSessions();
      } else {
        const initial = makeSession({ title: DEFAULT_SESSION_TITLE });
        this.sessions = [initial];
        this.activeSessionId = initial.id;
      }
      this.storyHistory = getStoryHistory();
      if (!this.storyCurrent && this.storyHistory.length > 0) {
        this.storyCurrent = this.storyHistory[0];
      }
      this.preferredEngine = (lab.cloudReady && lab.ai.network === true) ? 'cloud' : 'local';
      this.storyPreferredEngine = this.preferredEngine;
      this.initialized = true;
    },
    /** 落盘全部会话并将当前激活会话同步回写 lab.chat（向后兼容旧版读取） */
    syncMessagesToLab() {
      this.persistSessions();
      const lab = useLabStore();
      lab.init();
      const active = this.findSession(this.activeSessionId);
      const next = active ? runtimeMessagesToTurns(active.messages) : [];
      if (!next.length) {
        lab.chat = [];
        saveChat([]);
        return;
      }
      lab.chat = next;
      saveChat(next);
    },
    createSession(title?: string): string {
      this.initFromLab();
      const session = makeSession({
        title: title && title.trim() ? title.trim().slice(0, SESSION_TITLE_MAX) : DEFAULT_SESSION_TITLE
      });
      this.sessions.unshift(session);
      this.activeSessionId = session.id;
      this.syncMessagesToLab();
      return session.id;
    },
    /** 切换会话：绝不中止其他会话的后台任务，仅清除目标会话的未读计数 */
    switchSession(id: string): boolean {
      this.initFromLab();
      const target = this.sessions.find((s) => s.id === id);
      if (!target) return false;
      this.activeSessionId = target.id;
      target.unreadCount = 0;
      this.syncMessagesToLab();
      return true;
    },
    renameSession(id: string, title: string): boolean {
      const target = this.findSession(id);
      if (!target) return false;
      const clean = String(title ?? '').trim().slice(0, SESSION_TITLE_MAX);
      if (!clean) return false;
      target.title = clean;
      this.persistSessions();
      return true;
    },
    togglePinSession(id: string): boolean {
      const target = this.findSession(id);
      if (!target) return false;
      target.pinned = !target.pinned;
      this.persistSessions();
      return target.pinned;
    },
    /** 删除会话：仅终止该会话自身任务，并触发 IndexedDB 孤儿图片垃圾回收 */
    deleteSession(id: string): boolean {
      this.initFromLab();
      const idx = this.sessions.findIndex((s) => s.id === id);
      if (idx < 0) return false;
      this.stopChat(id);
      this.sessions.splice(idx, 1);
      chatRunSeqMap.delete(id);
      followUpSeqMap.delete(id);
      abortControllerMap.delete(id);
      if (!this.sessions.length) {
        const fresh = makeSession({ title: DEFAULT_SESSION_TITLE });
        this.sessions.push(fresh);
        this.activeSessionId = fresh.id;
      } else if (this.activeSessionId === id) {
        this.activeSessionId = this.sortedSessions[0].id;
      }
      this.syncMessagesToLab();
      void pruneUnusedImages(this.collectAllImageIds());
      return true;
    },
    /** 删除单条消息并联动清理不再被引用的 IndexedDB 图片 */
    deleteMessage(sessionId: string, msgId: string): boolean {
      const target = this.findSession(sessionId);
      if (!target) return false;
      const idx = target.messages.findIndex((m) => m.id === msgId);
      if (idx < 0) return false;
      target.messages.splice(idx, 1);
      target.updatedAt = Date.now();
      this.syncMessagesToLab();
      void pruneUnusedImages(this.collectAllImageIds());
      return true;
    },
    setPreferredEngine(engine: 'cloud' | 'local') {
      this.preferredEngine = engine;
    },
    setStoryPreferredEngine(engine: 'cloud' | 'local') {
      this.storyPreferredEngine = engine;
    },
    /** 打开悬浮球并按当前模式清除当前查看会话的未读（保留其他会话未读） */
    openOrb(mode?: AiOrbMode, prompt?: string) {
      this.initFromLab();
      if (mode === 'chat' || mode === 'story') {
        this.orbMode = mode;
      }
      if (typeof prompt === 'string') {
        this.pendingDraft = prompt;
      }
      this.orbOpen = true;
      if (this.orbMode === 'chat') {
        const active = this.findSession(this.activeSessionId);
        if (active) active.unreadCount = 0;
      } else {
        this.unreadStoryCount = 0;
      }
    },
    /** 仅隐藏 UI，绝不中断后台任务 */
    closeOrb() {
      this.orbOpen = false;
    },
    setOrbMode(mode: AiOrbMode) {
      this.orbMode = mode;
      if (mode === 'chat') {
        const active = this.findSession(this.activeSessionId);
        if (active) active.unreadCount = 0;
      } else if (mode === 'story') {
        this.unreadStoryCount = 0;
      }
    },
    /** 进入全屏 AI 时置 true、关闭半屏抽屉并清空当前激活会话未读 */
    setFullScreenAiActive(active: boolean) {
      this.fullScreenAiActive = active;
      if (active) {
        this.orbOpen = false;
        const cur = this.findSession(this.activeSessionId);
        if (cur) cur.unreadCount = 0;
      }
    },
    markChatRead(sessionId?: string) {
      const target = this.findSession(sessionId);
      if (target) target.unreadCount = 0;
    },
    markStoryRead() {
      this.unreadStoryCount = 0;
    },
    markAllRead() {
      for (const s of this.sessions) s.unreadCount = 0;
      this.unreadStoryCount = 0;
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
      this.initFromLab();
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
    clearConversation(sessionId?: string) {
      const target = this.findSession(sessionId) ?? this.ensureActiveSession();
      this.stopChat(target.id);
      nextSeq(followUpSeqMap, target.id);
      target.messages = [];
      target.unreadCount = 0;
      target.statusText = '';
      target.phase = 'idle';
      target.updatedAt = Date.now();
      this.syncMessagesToLab();
      void pruneUnusedImages(this.collectAllImageIds());
    },
    /** 仅终止指定会话的任务（默认当前激活会话），不影响其他后台并发会话 */
    stopChat(sessionId?: string) {
      const target = this.findSession(sessionId);
      if (!target) return;
      const sid = target.id;
      const wasRunning = target.running;
      nextSeq(chatRunSeqMap, sid);
      nextSeq(followUpSeqMap, sid);
      target.startedAt = 0;
      target.running = false;
      target.phase = 'idle';
      target.statusText = '';
      const abort = abortControllerMap.get(sid);
      if (abort) {
        try { abort.abort(); } catch { /* 忽略 */ }
        abortControllerMap.delete(sid);
      }
      if (wasRunning && !this.sessions.some((s) => s.id !== sid && s.running)) {
        void cancelCloudStream();
      }
      for (const msg of target.messages) {
        if (msg.pending) {
          msg.pending = false;
          if (!msg.content.trim()) {
            msg.content = '（已停止生成）';
          }
        }
      }
      this.syncMessagesToLab();
    },
    /** 在完成一次后台聊天任务时判断是否点亮该会话未读标记（并汇总到悬浮球绿点） */
    recordChatUnreadIfHidden(sessionId?: string) {
      this.initFromLab();
      const target = this.findSession(sessionId) ?? this.ensureActiveSession();
      const viewingThisSession =
        this.activeSessionId === target.id &&
        (this.fullScreenAiActive || (this.orbOpen && this.orbMode === 'chat'));
      if (viewingThisSession) {
        target.unreadCount = 0;
      } else {
        target.unreadCount += 1;
      }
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
    async generateFollowUpsFor(msgId: string, engine: 'cloud' | 'local', sessionId?: string) {
      const lab = useLabStore();
      if (!lab.followUpsEnabled) return;
      const session = this.findSession(sessionId);
      if (!session) return;
      const sid = session.id;
      const idx = session.messages.findIndex((m) => m.id === msgId);
      if (idx < 0 || idx !== session.messages.length - 1) return;
      const target = session.messages[idx];
      if (!target || target.role !== 'assistant' || target.failed || target.pending || !target.content.trim()) return;

      const seq = nextSeq(followUpSeqMap, sid);
      const contextTurns: ChatTurn[] = session.messages
        .slice(0, idx + 1)
        .filter((m) => !m.pending && !m.failed && m.content.trim())
        .map((m) => ({
          role: m.role,
          content: m.content,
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

      if (seq !== currentSeq(followUpSeqMap, sid) || !list.length) return;
      const latestSession = this.findSession(sid);
      if (!latestSession) return;
      const latestIdx = latestSession.messages.findIndex((m) => m.id === msgId);
      if (latestIdx < 0 || latestIdx !== latestSession.messages.length - 1) return;
      const latest = latestSession.messages[latestIdx];
      if (!latest || latest.role !== 'assistant' || latest.failed || latest.pending) return;
      latest.followUps = list;
      this.syncMessagesToLab();
    },
    async sendMessage(rawText: string, options?: SendMessageOptions): Promise<boolean> {
      this.initFromLab();
      const attachedRefs = Array.isArray(options?.imageIds) ? options.imageIds.filter((r) => r && r.id) : [];
      const attachedUrls = Array.isArray(options?.imageDataUrls)
        ? options.imageDataUrls.filter((u) => typeof u === 'string' && u.startsWith('data:image/'))
        : [];
      const prompt = String(rawText ?? '').trim() || (attachedRefs.length > 0 ? '请分析这些图片。' : '');
      if (!prompt && attachedRefs.length === 0) return false;
      const targetSession = (options?.sessionId ? this.findSession(options.sessionId) : null) ?? this.ensureActiveSession();
      const targetSessionId = targetSession.id;
      if (targetSession.running) {
        const isStaleLock = targetSession.startedAt > 0 && Date.now() - targetSession.startedAt > STALE_CHAT_LOCK_MS;
        if (options?.forceInterrupt || isStaleLock) {
          this.stopChat(targetSessionId);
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

      const cloudOk = lab.cloudReady && lab.ai.network === true;
      const localOk = lab.localLoaded;
      const contextEnabled = settings.aiFeatures.aiCurrentContext !== false;
      const contextBadge = contextEnabled ? aiContext.contextBadge : undefined;
      const contextText = contextEnabled ? aiContext.formatContextSummary() : '';

      const userMsg: AiRuntimeMessage = {
        id: makeId('u'),
        role: 'user',
        content: prompt,
        at: Date.now(),
        ...(attachedRefs.length > 0 ? { imageIds: attachedRefs.map((r) => ({ id: r.id, width: r.width, height: r.height, ...(r.mimeType ? { mimeType: r.mimeType } : {}) })) } : {}),
        ...(contextBadge ? { contextLabel: contextBadge } : {})
      };

      if (!cloudOk && !localOk) {
        targetSession.messages.push(userMsg, {
          id: makeId('a'),
          role: 'assistant',
          at: Date.now(),
          failed: true,
          content: '当前尚未开启可用 AI 引擎。请前往「AI」页面开启联网总开关并配置云端 API，或加载离线 GGUF 模型后再提问。'
        });
        targetSession.updatedAt = Date.now();
        if (isAutoTitleEligible(targetSession.title)) {
          targetSession.title = summarizeSessionTitle(prompt, attachedRefs.length > 0);
        }
        this.syncMessagesToLab();
        return false;
      }

      const engine: 'cloud' | 'local' = options?.engine
        ? (options.engine === 'cloud' && cloudOk ? 'cloud' : options.engine === 'local' && localOk ? 'local' : (cloudOk ? 'cloud' : 'local'))
        : this.activeChatEngine;
      this.preferredEngine = engine;

      const currentRun = nextSeq(chatRunSeqMap, targetSessionId);
      targetSession.startedAt = Date.now();
      nextSeq(followUpSeqMap, targetSessionId);
      if (isAutoTitleEligible(targetSession.title)) {
        targetSession.title = summarizeSessionTitle(prompt, attachedRefs.length > 0);
      }
      targetSession.updatedAt = Date.now();

      const visionReady = engine === 'cloud' && cloudOk && isVisionEnabled(lab.ai);
      // 若本条带图但当前模型不支持识图或处于本地纯文本模式，直接友好提示避免 400
      if ((attachedRefs.length > 0 || attachedUrls.length > 0) && !visionReady) {
        targetSession.messages.push(userMsg, {
          id: makeId('a'),
          role: 'assistant',
          at: Date.now(),
          failed: true,
          content: engine === 'local'
            ? '当前为本地纯文本模型，暂不支持图片识别。请切换到支持视觉的云端模型（如 Gemini / GPT-4o）后再发图。'
            : `当前模型「${lab.ai.model}」未开启视觉识图支持。请在 AI 配置弹窗打开「视觉识图」开关或更换视觉模型后再发图。`
        });
        this.syncMessagesToLab();
        return false;
      }

      // 历史消息回放：支持识图则按需读取 IndexedDB 图片（仅最近 1 轮带原图省流量/防爆包），否则降级为 [附带 N 张图片]
      const recentHistory = targetSession.messages
        .filter((m) => !m.pending && !m.failed && (m.content.trim() || (m.imageIds?.length ?? 0) > 0))
        .slice(-CHAT_CONTEXT);
      const historyBefore: AgentMessage[] = [];
      for (const m of recentHistory) {
        const cleanText = m.role === 'assistant' ? sanitizeAssistantOutput(m.content) : m.content;
        const imgCount = m.imageIds?.length ?? 0;
        if (m.role === 'user' && imgCount > 0) {
          const marker = `[附带 ${imgCount} 张图片]`;
          historyBefore.push({
            role: 'user',
            content: cleanText.trim() ? `${cleanText}\n${marker}` : marker
          });
        } else if (cleanText.trim()) {
          historyBefore.push({ role: m.role, content: cleanText });
        }
      }

      // 本轮若只传了 imageIds 未传 imageDataUrls，自动从 IndexedDB 异步读出
      let resolvedCurrentUrls = attachedUrls;
      if (visionReady && attachedRefs.length > 0 && resolvedCurrentUrls.length === 0) {
        const fetched = await Promise.all(attachedRefs.map((ref) => getImageDataUrl(ref.id)));
        resolvedCurrentUrls = fetched.filter((u) => u.startsWith('data:image/'));
      }
      const currentUserContent = buildTurnContentForApi(
        { content: prompt, imageIds: attachedRefs, imageDataUrls: resolvedCurrentUrls },
        visionReady
      );
      const apiMessages: AgentMessage[] = [...historyBefore, { role: 'user', content: currentUserContent }];

      targetSession.messages.push(userMsg);
      const assistantMsg: AiRuntimeMessage = {
        id: makeId('a'),
        role: 'assistant',
        content: '',
        at: Date.now(),
        pending: true,
        receipts: [],
        sources: [],
        model: engine === 'cloud' ? lab.ai.model : (lab.localModelName || 'local'),
        ...(contextBadge ? { contextLabel: contextBadge } : {})
      };
      targetSession.messages.push(assistantMsg);
      const targetMsg = targetSession.messages[targetSession.messages.length - 1];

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

      targetSession.running = true;
      targetSession.phase = 'thinking';
      targetSession.statusText = '思考中…';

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
      const jsonTimeoutMs = options?.timeoutMs ?? CLOUD_JSON_TIMEOUT_MS;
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
      const res = await postCloudJson(url, headers, body, timeoutMs, targetSessionId);
      if (
        !res.ok
        && ('reasoning_effort' in body || 'thinking' in body)
        && isUnsupportedReasoningParamError(res.status ?? 0, res.error ?? '')
      ) {
        return postCloudJson(url, headers, stripReasoningEffortParams(body), timeoutMs, targetSessionId);
      }
      return res;
    };

      try {
        // ── 分支 A：云端 + 零工具极简（严格不发 tools 与工具说明） ──
        if (engine === 'cloud' && cloudOk && activeTools.length === 0) {
          const sysPrompt = buildAgentSystemPrompt(basePrompt, settings.aiFeatures, contextText, {
            protocol: 'openai',
            webSearchReady
          });
          const res = await streamChat(
            lab.ai,
            apiMessages.map((m) => ({
              role: m.role === 'assistant' ? 'assistant' : 'user',
              content: typeof m.content === 'string' ? m.content : prompt,
              ...(m.role === 'user' && Array.isArray(m.content)
                ? { imageIds: attachedRefs, imageDataUrls: resolvedCurrentUrls }
                : {}),
              at: Date.now()
            })),
            sysPrompt,
            (_piece, full) => {
              if (currentRun !== currentSeq(chatRunSeqMap, targetSessionId)) return;
              targetSession.phase = 'streaming';
              targetSession.statusText = '正在回复…';
              targetMsg.content = sanitizeAssistantOutput(full);
            },
            { maxTokens, ...(streamTimeoutMs ? { timeoutMs: streamTimeoutMs } : {}) }
          );
          if (currentRun !== currentSeq(chatRunSeqMap, targetSessionId)) return false;
          const cleanText = sanitizeAssistantOutput(res.text || targetMsg.content || '');
          if (!res.ok && !cleanText) {
            targetMsg.failed = true;
            targetMsg.content = res.error || '云端请求失败，请检查网络或配置。';
            lab.markAiFail('');
          } else {
            targetMsg.content = cleanText || '模型返回了空内容，请点击重试。';
            targetMsg.failed = !cleanText;
            targetMsg.truncated = res.truncated === true;
            if (cleanText) {
              lab.markAiOk();
              succeeded = true;
              shouldGenerateFollowUps = !targetMsg.truncated;
            }
          }
          return succeeded;
        }

        // ── 分支 B：云端 + 已启用工具（稳健多轮最多 4 轮 + DSML 兼容 + 自动降级双保险） ──
        if (engine === 'cloud' && cloudOk) {
          const endpoint = resolveEndpoint(lab.ai);
          if (!endpoint) {
            targetMsg.failed = true;
            targetMsg.content = '还没配置好：请确认联网总开关已打开、接口地址与 Key 有效。';
            return false;
          }

          const reqBody = buildAgentRequestBody({
            messages: apiMessages,
            model: lab.ai.model,
            features: settings.aiFeatures,
            systemPrompt: basePrompt,
            contextText,
            stream: false,
            protocol: 'openai',
            webSearchReady,
            reasoningEffort: lab.ai.reasoningEffort,
            apiBase: lab.ai.apiBase
          });
          reqBody.max_tokens = maxTokens;

          const firstRes = await sendJsonWithReasoningFallback(
            endpoint.url,
            endpoint.headers,
            reqBody,
            jsonTimeoutMs
          );
          if (currentRun !== currentSeq(chatRunSeqMap, targetSessionId)) return false;
          if (!firstRes.ok) {
            targetMsg.failed = true;
            targetMsg.content = firstRes.error || '云端请求失败，请稍后重试。';
            lab.markAiFail('');
            return false;
          }

          const firstTruncated = isFinishReasonLength(firstRes.payload);
          const parsed = parseToolCallsFromResponse(firstRes.payload);
          if (parsed.toolCalls.length === 0) {
            const cleanReply = sanitizeAssistantOutput(parsed.content || '');
            targetMsg.content = cleanReply || '模型返回了空内容，请换个问法或点击重试。';
            targetMsg.failed = !cleanReply;
            targetMsg.truncated = firstTruncated;
            if (cleanReply) {
              lab.markAiOk();
              succeeded = true;
              shouldGenerateFollowUps = !targetMsg.truncated;
            }
            return succeeded;
          }

          // 多轮工具执行（最多 4 轮，支持一次请求连续测试读写全部 9 个工具）
          const MAX_TOOL_ROUNDS = 4;
          const runtime = buildToolRuntime(mergeSources);
          const uiReceipts: AiChatReceiptItem[] = [];
          const allReceipts: Array<Awaited<ReturnType<typeof executeAiToolCall>>> = [];
          let latestParsed = parsed;
          let conversationMessages: AgentMessage[] = [...apiMessages];
          let finishedInLoop = false;
          let finalLoopText = '';
          let finalLoopTruncated = false;

          for (let round = 0; round < MAX_TOOL_ROUNDS; round += 1) {
            const roundCalls = latestParsed.toolCalls.slice(0, 10);
            if (!roundCalls.length) break;

            targetSession.phase = 'tool';
            targetSession.statusText = round > 0 ? `正在执行第 ${round + 1} 轮工具…` : '正在执行工具…';
            const roundReceipts: Array<Awaited<ReturnType<typeof executeAiToolCall>>> = [];
            for (const call of roundCalls) {
              const rc = await executeAiToolCall(
                { name: call.name, arguments: call.arguments },
                settings.aiFeatures,
                runtime
              );
              roundReceipts.push(rc);
              allReceipts.push(rc);
              uiReceipts.push({
                id: makeId('rc'),
                toolId: rc.toolId,
                group: rc.group,
                ok: rc.ok,
                summary: rc.summary,
                ...(rc.blocked ? { blocked: true } : {}),
                ...(rc.undoLabel ? { undoLabel: rc.undoLabel } : {}),
                ...(rc.undoPayload ? { undoPayload: rc.undoPayload } : {}),
                undone: false
              });
              if (currentRun !== currentSeq(chatRunSeqMap, targetSessionId)) return false;
              targetMsg.receipts = [...uiReceipts];
            }

            if (round < MAX_TOOL_ROUNDS - 1) {
              targetSession.phase = 'thinking';
              targetSession.statusText = '正在整理分析…';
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
                  content: sanitizeAssistantOutput(latestParsed.content || '') || null,
                  tool_calls: openaiCalls
                },
                ...toolReplyMessages
              ];
              const nextBody = buildAgentRequestBody({
                messages: nextMessages,
                model: lab.ai.model,
                features: settings.aiFeatures,
                systemPrompt: basePrompt,
                contextText,
                stream: false,
                protocol: 'openai',
                webSearchReady,
                reasoningEffort: lab.ai.reasoningEffort,
                apiBase: lab.ai.apiBase
              });
              nextBody.max_tokens = maxTokens;

              const nextRes = await sendJsonWithReasoningFallback(
                endpoint.url,
                endpoint.headers,
                nextBody,
                followUpTimeoutMs
              );
              if (currentRun !== currentSeq(chatRunSeqMap, targetSessionId)) return false;
              if (!nextRes.ok) {
                break;
              }
              const nextTruncated = isFinishReasonLength(nextRes.payload);
              const nextParsed = parseToolCallsFromResponse(nextRes.payload);
              if (nextParsed.toolCalls.length > 0) {
                conversationMessages = nextMessages;
                latestParsed = nextParsed;
                continue;
              }
              const cleanFinal = sanitizeAssistantOutput(nextParsed.content || '');
              if (cleanFinal) {
                finalLoopText = cleanFinal;
                finalLoopTruncated = nextTruncated;
                finishedInLoop = true;
              }
              break;
            }
          }

          if (finishedInLoop) {
            targetMsg.content = finalLoopText;
            targetMsg.truncated = finalLoopTruncated;
            lab.markAiOk();
            succeeded = true;
            shouldGenerateFollowUps = !targetMsg.truncated;
            return succeeded;
          }

          // 若达到轮数上限或标准 tool role 失败/空正文，走稳健汇总降级（不带 tools）
          targetSession.phase = 'thinking';
          targetSession.statusText = '正在整理分析…';
          const outcome = await runToolFollowUp(
            {
              apiMessages: conversationMessages,
              assistantContent: sanitizeAssistantOutput(latestParsed.content || ''),
              toolCalls: latestParsed.toolCalls,
              receipts: allReceipts,
              model: lab.ai.model,
              features: settings.aiFeatures,
              systemPrompt: basePrompt,
              contextText,
              maxTokens,
              reasoningEffort: lab.ai.reasoningEffort,
              apiBase: lab.ai.apiBase
            },
            {
              isCancelled: () => currentRun !== currentSeq(chatRunSeqMap, targetSessionId),
              postStandardFollowUp: (body) =>
                sendJsonWithReasoningFallback(endpoint.url, endpoint.headers, body, followUpTimeoutMs),
              streamFallback: async (messages, fallbackSys) => {
                const res = await streamChat(
                  lab.ai,
                  messages.map((m) => ({
                    role: m.role,
                    content: m.content,
                    at: Date.now()
                  })),
                  fallbackSys,
                  (_piece, full) => {
                    if (currentRun !== currentSeq(chatRunSeqMap, targetSessionId)) return;
                    targetSession.phase = 'streaming';
                    targetSession.statusText = '正在回复…';
                    targetMsg.content = sanitizeAssistantOutput(full);
                  },
                  { maxTokens, ...(streamTimeoutMs ? { timeoutMs: streamTimeoutMs } : {}) }
                );
                return res;
              }
            }
          );

          if (currentRun !== currentSeq(chatRunSeqMap, targetSessionId)) return false;
          const cleanOutcome = sanitizeAssistantOutput(outcome.content || '');
          targetMsg.content = cleanOutcome || '工具已执行，但汇总回复为空，请点击重试。';
          targetMsg.truncated = outcome.truncated;
          if (outcome.ok && cleanOutcome) {
            lab.markAiOk();
            succeeded = true;
            shouldGenerateFollowUps = !targetMsg.truncated;
          } else {
            targetMsg.failed = !cleanOutcome;
            lab.markAiFail('');
          }
          return succeeded;
        }

        // ── 分支 C：本地 GGUF 模型（严守 runLocalExclusive；使用轻量文本块协议） ──
        if (localOk) {
          const sysPrompt = buildAgentSystemPrompt(basePrompt, settings.aiFeatures, contextText, {
            protocol: 'text',
            webSearchReady
          });
          const flatPrompt = [
            sysPrompt,
            ...apiMessages.map((m) => `${m.role === 'user' ? '用户' : '助教'}：${String(m.content ?? '')}`),
            '助教：'
          ].join('\n\n');

          const res = await runLocalExclusive(() =>
            localGenerateStream(
              flatPrompt,
              (_piece, full) => {
                if (currentRun !== currentSeq(chatRunSeqMap, targetSessionId)) return;
                targetSession.phase = 'streaming';
                targetSession.statusText = '本地生成中…';
                targetMsg.content = sanitizeAssistantOutput(full);
              },
              { maxTokens: settings.resolvedLocalPredict }
            )
          );
          if (currentRun !== currentSeq(chatRunSeqMap, targetSessionId)) return false;

          const finalText = (res.text || targetMsg.content || '').trim();
          if (!res.ok && !finalText) {
            targetMsg.failed = true;
            targetMsg.content = res.error || '本地模型推理失败，请重试。';
            return false;
          }

          if (activeTools.length > 0) {
            const parsed = parseToolCallsFromResponse(finalText);
            if (parsed.toolCalls.length > 0) {
              targetSession.phase = 'tool';
              targetSession.statusText = '正在执行工具…';
              const runtime = buildToolRuntime(mergeSources);
              const uiReceipts: AiChatReceiptItem[] = [];
              for (const call of parsed.toolCalls.slice(0, 4)) {
                const rc = await executeAiToolCall(
                  { name: call.name, arguments: call.arguments },
                  settings.aiFeatures,
                  runtime
                );
                uiReceipts.push({
                  id: makeId('rc'),
                  toolId: rc.toolId,
                  group: rc.group,
                  ok: rc.ok,
                  summary: rc.summary,
                  ...(rc.blocked ? { blocked: true } : {}),
                  ...(rc.undoLabel ? { undoLabel: rc.undoLabel } : {}),
                  ...(rc.undoPayload ? { undoPayload: rc.undoPayload } : {}),
                  undone: false
                });
              }
              if (currentRun !== currentSeq(chatRunSeqMap, targetSessionId)) return false;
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
        if (currentRun !== currentSeq(chatRunSeqMap, targetSessionId)) return false;
        targetMsg.failed = true;
        targetMsg.content = (err as Error)?.message || '执行出错，请稍后重试。';
        return false;
      } finally {
        targetMsg.pending = false;
        if (currentRun === currentSeq(chatRunSeqMap, targetSessionId)) {
          targetSession.startedAt = 0;
          targetSession.running = false;
          targetSession.phase = 'idle';
          targetSession.statusText = '';
          targetSession.updatedAt = Date.now();
          this.syncMessagesToLab();
          this.recordChatUnreadIfHidden(targetSessionId);
          if (succeeded && shouldGenerateFollowUps) {
            void this.generateFollowUpsFor(targetMsg.id, engine, targetSessionId);
          }
        }
      }
    },
    async continueMessage(msgId: string, options?: SendMessageOptions): Promise<boolean> {
      const targetSession = (options?.sessionId ? this.findSession(options.sessionId) : null) ?? this.activeSession;
      if (!targetSession || targetSession.running) return false;
      const targetSessionId = targetSession.id;
      const idx = targetSession.messages.findIndex((m) => m.id === msgId);
      if (idx < 0) return false;
      const msg = targetSession.messages[idx];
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
      const currentRun = nextSeq(chatRunSeqMap, targetSessionId);
      targetSession.startedAt = Date.now();
      nextSeq(followUpSeqMap, targetSessionId);

      const baseText = msg.content;
      const continuePrompt = buildContinuePrompt(baseText);
      const priorTurns = targetSession.messages
        .slice(0, idx)
        .filter((m) => !m.pending && !m.failed && m.content.trim())
        .slice(-6)
        .map((m) => ({
          role: m.role,
          content: m.content,
          at: m.at
        }));

      const basePrompt = lab.systemPrompt || readSystemPrompt();
      const contextText = settings.aiFeatures.aiCurrentContext !== false ? aiContext.formatContextSummary() : '';
      const sysPrompt = contextText ? `${basePrompt}\n\n${contextText}` : basePrompt;
      const maxTokens = options?.source === 'orb'
        ? settings.resolvedCloudMaxTokens('orb')
        : settings.resolvedCloudMaxTokens('chat');

      msg.pending = true;
      msg.truncated = false;
      targetSession.running = true;
      targetSession.phase = 'streaming';
      targetSession.statusText = '续写中…';

      let succeeded = false;
      try {
        if (engine === 'cloud' && cloudOk) {
          const res = await streamChat(
            lab.ai,
            [
              ...priorTurns,
              { role: 'assistant', content: baseText, at: msg.at },
              { role: 'user', content: continuePrompt, at: Date.now() }
            ],
            sysPrompt,
            (_piece, full) => {
              if (currentRun !== currentSeq(chatRunSeqMap, targetSessionId)) return;
              msg.content = baseText + sanitizeAssistantOutput(full);
            },
            { maxTokens, ...(options?.timeoutMs ? { timeoutMs: options.timeoutMs } : {}) }
          );
          if (currentRun !== currentSeq(chatRunSeqMap, targetSessionId)) return false;
          const cleanResText = sanitizeAssistantOutput(res.text || '');
          if (!res.ok && !cleanResText && msg.content === baseText) {
            msg.truncated = true;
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
            ...priorTurns.map((m) => `${m.role === 'user' ? '用户' : '助教'}：${m.content}`),
            `助教：${baseText}`,
            `用户：${continuePrompt}`,
            '助教：'
          ].join('\n\n');

          const res = await runLocalExclusive(() =>
            localGenerateStream(
              flatPrompt,
              (_piece, full) => {
                if (currentRun !== currentSeq(chatRunSeqMap, targetSessionId)) return;
                msg.content = baseText + sanitizeAssistantOutput(full);
              },
              { maxTokens: settings.resolvedLocalPredict }
            )
          );
          if (currentRun !== currentSeq(chatRunSeqMap, targetSessionId)) return false;
          const appended = sanitizeAssistantOutput(res.text || '');
          if (!res.ok && !appended && msg.content === baseText) {
            msg.truncated = true;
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
        if (currentRun !== currentSeq(chatRunSeqMap, targetSessionId)) return false;
        if (msg.content === baseText) msg.truncated = true;
        uni.showToast({ title: (err as Error)?.message || '续写出错，请重试', icon: 'none' });
        return false;
      } finally {
        msg.pending = false;
        if (currentRun === currentSeq(chatRunSeqMap, targetSessionId)) {
          targetSession.startedAt = 0;
          targetSession.running = false;
          targetSession.phase = 'idle';
          targetSession.statusText = '';
          targetSession.updatedAt = Date.now();
          this.syncMessagesToLab();
          this.recordChatUnreadIfHidden(targetSessionId);
          if (succeeded && !msg.truncated) {
            void this.generateFollowUpsFor(msg.id, engine, targetSessionId);
          }
        }
      }
    },
    async retryLastFailed(options?: SendMessageOptions): Promise<boolean> {
      const targetSession = (options?.sessionId ? this.findSession(options.sessionId) : null) ?? this.activeSession;
      if (!targetSession || targetSession.running) return false;
      const last = targetSession.messages[targetSession.messages.length - 1];
      if (!last?.failed) return false;
      const lastUser = [...targetSession.messages].reverse().find((m) => m.role === 'user');
      if (!lastUser) return false;
      const userIdx = targetSession.messages.lastIndexOf(lastUser);
      const retryImages = lastUser.imageIds ? lastUser.imageIds.map((r) => ({ ...r })) : undefined;
      targetSession.messages = targetSession.messages.slice(0, userIdx);
      this.syncMessagesToLab();
      return this.sendMessage(lastUser.content, {
        ...options,
        sessionId: targetSession.id,
        ...(retryImages?.length ? { imageIds: retryImages } : {})
      });
    },
    undoReceipt(msgId: string, receiptId: string, sessionId?: string): boolean {
      const session = sessionId
        ? this.findSession(sessionId)
        : (this.activeSession?.messages.some((m) => m.id === msgId)
          ? this.activeSession
          : this.sessions.find((s) => s.messages.some((m) => m.id === msgId)) ?? null);
      const msg = session?.messages.find((m) => m.id === msgId);
      const rc = msg?.receipts?.find((r) => r.id === receiptId);
      if (!rc || rc.undone || !rc.undoPayload) return false;

      const progress = useProgressStore();
      const exam = useExamStore();
      const payload = rc.undoPayload;
      const action = String(payload.action || '');

      try {
        if (action === 'unfavorite_word') {
          const wordId = Number(payload.wordId) || lookupCoreWord(String(payload.word || ''))?.id;
          if (wordId) {
            const prevFav = Boolean(payload.prevFav);
            const prevNote = typeof payload.prevNote === 'string' ? payload.prevNote : '';
            progress.setWordFavorite(wordId, prevFav, prevNote || undefined);
            if (prevFav) progress.setWordNote(wordId, prevNote);
          }
        } else if (action === 'remove_word_mistake') {
          const wordId = Number(payload.wordId) || lookupCoreWord(String(payload.word || ''))?.id;
          if (wordId && !payload.wasPresent) {
            progress.removeMistake(wordId);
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
        void cancelCloudStream();
      }
    },
    async generateStory(
      words?: WordItem[],
      style?: StoryStyle,
      options?: { engine?: 'cloud' | 'local' }
    ): Promise<StoryRecord | null> {
      this.initFromLab();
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
            }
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
