import { defineStore } from 'pinia';
import { wordById } from '@/utils/wordLookup';
import { useAiContextStore } from '@/stores/aiContext';
import { useExamStore } from '@/stores/exam';
import { useLabStore } from '@/stores/lab';
import { useProgressStore } from '@/stores/progress';
import { useSettingsStore } from '@/stores/settings';
import { getVisionStatus, isValidApiKey } from '@/utils/ai';
import {
  getActiveAiTools,
  sanitizeAssistantOutput,
  type AgentMessage
} from '@/utils/aiAgentTools';
import { canUseWebSearch } from '@/utils/webSearch';
import {
  CHAT_CONTEXT,
  CHAT_KEEP,
  FOLLOWUP_PROMPT,
  buildContinuePrompt,
  formatTurnContentForApi,
  parseFollowUps,
  readChat,
  readSystemPrompt,
  requestFollowUps,
  saveChat,
  type ChatTurn
} from '@/utils/chat';
import {
  CHAT_ACTIVE_SESSION_KEY,
  CHAT_SESSIONS_STORAGE_KEY,
  MAX_CHAT_ATTACHMENTS,
  containsBase64Image,
  sanitizeChatImageRefs
} from '@/utils/chatContracts';
import { cancelCloudStream, streamChat } from '@/utils/cloudStream';
import { localDateKey } from '@/utils/heatmap';
import { deleteImages } from '@/utils/imageStore';
import {
  generate as localGenerate,
  generateStream as localGenerateStream,
  runLocalExclusive
} from '@/utils/localModel';
import type { WordItem } from '@/utils/quiz';
import { appendStoryRecord, deleteStoryRecord, getStoryHistory } from '@/utils/storage';
import {
  buildStoryPrompt,
  normalizeStoryStyle,
  pickStoryWords,
  resolveStoryLoreCards,
  sanitizeStoryLoreIds,
  STORY_MAX_LORE_CARDS,
  type StoryRecord,
  type StoryStyle
} from '@/utils/storyTheater';
import type { LoreCard } from '@/utils/examStudio';

import {
  CLOUD_FOLLOWUP_TIMEOUT_MS,
  DEFAULT_SESSION_TITLE,
  MAX_SESSIONS_KEEP,
  MAX_SESSION_TITLE_LEN,
  STALE_CHAT_LOCK_MS,
  type AiChatPhase,
  type AiChatReceiptItem,
  type AiChatSession,
  type AiOrbMode,
  type AiRuntimeMessage,
  type AiRuntimeSource,
  type SendMessageOptions,
  type SessionRunState
} from './aiRuntime/types';
import {
  collectReferencedImageIds,
  collectSessionImageIds,
  createBlankSession,
  createEmptyRunState,
  deriveAutoTitle,
  loadImageDataUrlsMap,
  makeId,
  runtimeMessagesToTurns,
  sanitizeRuntimeMessageForStorage,
  sanitizeStoredSessions,
  sortSessions,
  stripBase64FromText,
  turnsToRuntimeMessages
} from './aiRuntime/sessions';
import {
  abortSessionFetch,
  clearSessionSeqs,
  consumeActiveCloudStream,
  createThrottledContentWriter,
  getSessionFollowUpSeq,
  getSessionRunSeq,
  markCloudStreamActive,
  nextSessionFollowUpSeq,
  nextSessionRunSeq,
  unmarkCloudStreamActive
} from './aiRuntime/streamChannel';
import { applyUndoReceiptPayload } from './aiRuntime/toolRuntime';
import {
  runCloudAgentChat,
  runCloudMinimalChat,
  runLocalModelChat
} from './aiRuntime/chatExecutor';

export type {
  AiChatPhase,
  AiChatReceiptItem,
  AiChatSession,
  AiOrbMode,
  AiRuntimeMessage,
  AiRuntimeSource,
  SendMessageOptions,
  SessionRunState
};

let storyRunSeq = 0;

export const useAiRuntimeStore = defineStore('aiRuntime', {
  state: () => ({
    orbOpen: false,
    orbMode: 'chat' as AiOrbMode,
    /** 在 AI Tab 时置 true，AiAgentOrb 据此自动隐身避免套娃 */
    fullScreenAiActive: false,
    /** 严格整卷模考期间静默隐身 AI 悬浮球（禁用考场外挂） */
    strictExamMuted: false,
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
    /** 兼容镜像字段：同步当前激活会话的运行态 */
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
    storySelectedLoreIds: [] as string[],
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
    sortedSessions: (state): AiChatSession[] => sortSessions(state.sessions),
    activeSession: (state): AiChatSession | null => {
      if (!state.sessions.length) return null;
      return state.sessions.find((s) => s.id === state.activeSessionId) ?? state.sessions[0] ?? null;
    },
    messages(): AiRuntimeMessage[] {
      return this.activeSession?.messages ?? [];
    },
    activeRunState(state): SessionRunState {
      const sid = this.activeSession?.id || state.activeSessionId;
      return (sid && state.sessionRunStates[sid]) ? state.sessionRunStates[sid] : createEmptyRunState();
    },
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
    totalUnreadCount: (state): number => {
      let count = 0;
      for (const s of state.sessions) {
        if (s.unread) count += 1;
      }
      return Math.max(count, Math.max(0, Number(state.unreadChatCount) || 0));
    },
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
    orbVisibleToUser: (state): boolean => !state.fullScreenAiActive && !state.strictExamMuted,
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
    ensureRunState(sessionId: string): SessionRunState {
      if (!this.sessionRunStates[sessionId]) {
        this.sessionRunStates[sessionId] = createEmptyRunState();
      }
      return this.sessionRunStates[sessionId];
    },
    setStrictExamMuted(muted: boolean) {
      this.strictExamMuted = Boolean(muted);
      if (this.strictExamMuted && this.orbOpen) {
        this.orbOpen = false;
      }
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
    initFromLab() {
      this.init();
    },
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
    syncMessagesToLab() {
      this.persistSessions();
    },

    /* ── 会话 CRUD ── */
    createSession(title?: string): AiChatSession {
      this.init();
      const created = createBlankSession(title, Date.now());
      this.sessions.unshift(created);
      if (this.sessions.length > MAX_SESSIONS_KEEP) {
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
      clearSessionSeqs(sessionId);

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
    minimizeStoryToOrb() {
      this.storyOpen = false;
      this.storyGlobalOpen = false;
      this.storyMinimized = true;
      this.openOrb('story');
    },
    closeStoryModal() {
      this.storyOpen = false;
      this.storyGlobalOpen = false;
      if (this.storyRunning) {
        this.storyMinimized = true;
      }
    },

    cancelActiveRequest(sessionId?: string) {
      const sid = sessionId || this.activeSessionId;
      if (!sid) return;
      const runState = this.sessionRunStates[sid];
      const wasRunning = Boolean(runState?.sending);
      nextSessionRunSeq(sid);
      nextSessionFollowUpSeq(sid);
      abortSessionFetch(sid);

      const hadNativeStream = consumeActiveCloudStream(sid);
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
    stopChat(sessionId?: string) {
      this.cancelActiveRequest(sessionId);
    },
    recordSessionUnreadIfNotViewing(sessionId: string) {
      const session = this.findSession(sessionId);
      if (!session) return;
      const viewingThisSession = this.activeSessionId === sessionId
        && (this.fullScreenChatVisible || (this.orbOpen && this.orbMode === 'chat'));
      session.unread = !viewingThisSession;
      this.syncUnreadChatCount();
    },
    recordChatUnreadIfHidden(sessionId?: string) {
      this.init();
      this.recordSessionUnreadIfNotViewing(sessionId || this.activeSessionId);
      this.persistSessions();
    },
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
      const imageDataUrls = visionEnabled
        ? await loadImageDataUrlsMap(allContextTurns)
        : new Map<string, string>();
      if (currentRun !== getSessionRunSeq(targetSessionId)) return false;

      const apiMessages: AgentMessage[] = allContextTurns.map((turn) => ({
        role: turn.role,
        content: formatTurnContentForApi(turn, { visionEnabled, imageDataUrls })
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

      const execCtx = {
        targetSessionId,
        currentRun,
        targetMsg,
        runState,
        cloudConfig,
        allContextTurns,
        apiMessages,
        basePrompt,
        contextText,
        aiFeatures: settings.aiFeatures,
        webSearchReady,
        visionEnabled,
        imageDataUrls,
        maxTokens,
        resolvedLocalPredict: settings.resolvedLocalPredict,
        streamTimeoutMs: options?.timeoutMs,
        followUpTimeoutMs: options?.timeoutMs ?? CLOUD_FOLLOWUP_TIMEOUT_MS,
        activeToolsCount: activeTools.length,
        mergeSources,
        markAiOk: () => lab.markAiOk(),
        markAiFail: (msg: string) => lab.markAiFail(msg)
      };

      let succeeded = false;
      let shouldGenerateFollowUps = false;
      try {
        const result = (engine === 'cloud' && cloudOk)
          ? (activeTools.length === 0 ? await runCloudMinimalChat(execCtx) : await runCloudAgentChat(execCtx))
          : (localOk ? await runLocalModelChat(execCtx) : { succeeded: false, shouldGenerateFollowUps: false });
        succeeded = result.succeeded;
        shouldGenerateFollowUps = result.shouldGenerateFollowUps;
        return succeeded;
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
          markCloudStreamActive(session.id);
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
            unmarkCloudStreamActive(session.id);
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

      try {
        applyUndoReceiptPayload(rc.undoPayload);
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
    setStoryLoreIds(ids: readonly string[]) {
      this.storySelectedLoreIds = sanitizeStoryLoreIds(ids);
    },
    toggleStoryLoreId(id: string): { selected: boolean; limited?: boolean } {
      const clean = typeof id === 'string' ? id.trim() : '';
      if (!clean) return { selected: false };
      if (this.storySelectedLoreIds.includes(clean)) {
        this.storySelectedLoreIds = this.storySelectedLoreIds.filter((item) => item !== clean);
        return { selected: false };
      }
      if (this.storySelectedLoreIds.length >= STORY_MAX_LORE_CARDS) {
        return { selected: false, limited: true };
      }
      this.storySelectedLoreIds = [...this.storySelectedLoreIds, clean];
      return { selected: true };
    },
    clearStoryLoreIds() {
      this.storySelectedLoreIds = [];
    },
    pruneStoryLoreIds(validIds: ReadonlySet<string>) {
      const next = this.storySelectedLoreIds.filter((id) => validIds.has(id));
      if (next.length !== this.storySelectedLoreIds.length) {
        this.storySelectedLoreIds = next;
      }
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
      options?: { engine?: 'cloud' | 'local'; loreCards?: LoreCard[] }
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

      let selectedLoreCards: LoreCard[] = [];
      if (Array.isArray(options?.loreCards)) {
        selectedLoreCards = options.loreCards.slice(0, STORY_MAX_LORE_CARDS);
      } else if (this.storySelectedLoreIds.length > 0) {
        const exam = useExamStore();
        if (!exam.loaded) exam.init();
        selectedLoreCards = resolveStoryLoreCards(this.storySelectedLoreIds, exam.loreCards);
        this.pruneStoryLoreIds(new Set(exam.loreCards.map((c) => c.id)));
      }

      const engine: 'cloud' | 'local' = options?.engine
        ? (options.engine === 'cloud' && cloudOk ? 'cloud' : options.engine === 'local' && localOk ? 'local' : (cloudOk ? 'cloud' : 'local'))
        : this.activeStoryEngine;
      this.storyPreferredEngine = engine;

      const runId = ++storyRunSeq;
      this.storyError = '';
      this.storyStreamText = '';
      this.storyRunning = true;

      const built = buildStoryPrompt(targetWords, currentStyle, selectedLoreCards);
      const loreCardIds = selectedLoreCards.map((c) => c.id);
      const loreNames = selectedLoreCards.map((c) => c.keyword);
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
            createdAt: Date.now(),
            ...(loreCardIds.length ? { loreCardIds } : {}),
            ...(loreNames.length ? { loreNames } : {})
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
