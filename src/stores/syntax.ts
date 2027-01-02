import { defineStore } from 'pinia';
import { BUILTIN_SYNTAX_SENTENCES } from '@/data/syntaxSentences';
import { useLabStore } from '@/stores/lab';
import { useSettingsStore } from '@/stores/settings';
import { streamChat } from '@/utils/cloudStream';
import { generate as localGenerate, runLocalExclusive } from '@/utils/localModel';
import type { Grade } from '@/utils/sm2';
import {
  SYNTAX_ANALYZE_SYSTEM_PROMPT,
  buildDueSyntaxQueue,
  buildSyntaxAnalyzeUserPrompt,
  createSyntaxCard,
  getSyntaxCardStatus,
  isSyntaxCardDue,
  parseAiSyntaxResponse,
  reviewSyntaxCard,
  type SyntaxCardStatus,
  type SyntaxSentence,
  type SyntaxSm2Card
} from '@/utils/syntaxLab';
import {
  CUSTOM_SYNTAX_LIMIT,
  getCustomSyntaxSentences,
  getSyntaxProgress,
  saveCustomSyntaxSentences,
  saveSyntaxProgress
} from '@/utils/storage';

export type SyntaxSectionTab = 'workshop' | 'atlas' | 'library' | 'analyze';

export const useSyntaxStore = defineStore('syntax', {
  state: () => ({
    progress: {} as Record<string, SyntaxSm2Card>,
    customSentences: [] as SyntaxSentence[],
    loaded: false,
    activeSection: 'workshop' as SyntaxSectionTab,
    activeSentenceId: BUILTIN_SYNTAX_SENTENCES[0]?.id ?? 'syn_01',
    /** 开启「今日难句回炉」时生效的 SM-2 队列 */
    reviewQueueIds: [] as string[],
    reviewMode: false,
    /** 随手丢句拆解态 */
    analyzing: false,
    analyzeStreamChars: 0,
    analyzeError: '',
    analyzedDraft: null as SyntaxSentence | null,
    /** 跨模块带入待拆解难句（如从 180 分钟整卷模考解析页一键跳入） */
    pendingAnalyzeSentence: ''
  }),
  getters: {
    allSentences(state): SyntaxSentence[] {
      return [...state.customSentences, ...BUILTIN_SYNTAX_SENTENCES];
    },
    activeSentence(): SyntaxSentence {
      const list = this.allSentences;
      return list.find((s) => s.id === this.activeSentenceId) ?? list[0];
    },
    dueSentenceIds(state): string[] {
      return buildDueSyntaxQueue(
        [...state.customSentences, ...BUILTIN_SYNTAX_SENTENCES],
        state.progress
      );
    },
    dueCount(): number {
      return this.dueSentenceIds.length;
    },
    masteredCount(state): number {
      const all = [...state.customSentences, ...BUILTIN_SYNTAX_SENTENCES];
      let count = 0;
      for (const item of all) {
        if (getSyntaxCardStatus(state.progress[item.id]) === 'mastered') count += 1;
      }
      return count;
    },
    learningCount(state): number {
      const all = [...state.customSentences, ...BUILTIN_SYNTAX_SENTENCES];
      let count = 0;
      for (const item of all) {
        const st = getSyntaxCardStatus(state.progress[item.id]);
        if (st === 'learning' || st === 'due') count += 1;
      }
      return count;
    },
    newCount(state): number {
      const all = [...state.customSentences, ...BUILTIN_SYNTAX_SENTENCES];
      let count = 0;
      for (const item of all) {
        if (getSyntaxCardStatus(state.progress[item.id]) === 'new') count += 1;
      }
      return count;
    },
    customCount: (state): number => state.customSentences.length,
    statusOf: (state) => (sentenceId: string, now?: number | Date): SyntaxCardStatus => {
      return getSyntaxCardStatus(state.progress[sentenceId], now);
    },
    cardOf: (state) => (sentenceId: string): SyntaxSm2Card | undefined => {
      return state.progress[sentenceId];
    },
    isDueSentence: (state) => (sentenceId: string, now?: number | Date): boolean => {
      return isSyntaxCardDue(state.progress[sentenceId], now);
    }
  },
  actions: {
    init() {
      if (this.loaded) return;
      this.reload();
    },
    reload() {
      this.progress = getSyntaxProgress();
      this.customSentences = getCustomSyntaxSentences();
      this.loaded = true;
      const allIds = new Set(this.allSentences.map((s) => s.id));
      if (!allIds.has(this.activeSentenceId)) {
        this.activeSentenceId = this.allSentences[0]?.id ?? 'syn_01';
      }
      if (this.reviewMode) {
        this.reviewQueueIds = this.reviewQueueIds.filter((id) => allIds.has(id));
        if (this.reviewQueueIds.length === 0) {
          this.reviewMode = false;
        }
      }
    },
    setSection(section: SyntaxSectionTab) {
      this.activeSection = section;
    },
    queueAnalyzeSentence(sentence: string) {
      const clean = String(sentence ?? '').replace(/\s+/g, ' ').trim().slice(0, 900);
      if (!clean) return;
      this.pendingAnalyzeSentence = clean;
      this.activeSection = 'analyze';
    },
    consumePendingAnalyzeSentence(): string {
      const text = this.pendingAnalyzeSentence;
      this.pendingAnalyzeSentence = '';
      return text;
    },
    openSentenceInWorkshop(sentenceId: string, options?: { keepReviewMode?: boolean }) {
      const exists = this.allSentences.some((s) => s.id === sentenceId);
      if (!exists) return;
      if (!options?.keepReviewMode) {
        this.reviewMode = false;
        this.reviewQueueIds = [];
      }
      this.activeSentenceId = sentenceId;
      this.activeSection = 'workshop';
    },
    startReviewRound(): boolean {
      const due = this.dueSentenceIds;
      if (due.length === 0) return false;
      this.reviewQueueIds = [...due];
      this.reviewMode = true;
      this.activeSentenceId = due[0];
      this.activeSection = 'workshop';
      return true;
    },
    exitReviewRound() {
      this.reviewMode = false;
      this.reviewQueueIds = [];
    },
    gradeSentence(sentenceId: string, grade: Grade, now: number | Date = Date.now()): SyntaxSm2Card {
      const current = this.progress[sentenceId] ?? createSyntaxCard(sentenceId, now);
      const updated = reviewSyntaxCard(current, grade, now);
      this.progress = {
        ...this.progress,
        [sentenceId]: updated
      };
      saveSyntaxProgress(this.progress);
      return updated;
    },
    saveCustomSentence(sentence: SyntaxSentence, now: number | Date = Date.now()): SyntaxSentence {
      const normalized: SyntaxSentence = {
        ...sentence,
        source: 'custom',
        topic: 'custom',
        topicLabel: '我的拆句',
        createdAt: sentence.createdAt || (now instanceof Date ? now.getTime() : Number(now))
      };
      const existingIdx = this.customSentences.findIndex((s) => s.id === normalized.id);
      let nextCustom: SyntaxSentence[];
      if (existingIdx >= 0) {
        nextCustom = [...this.customSentences];
        nextCustom[existingIdx] = normalized;
      } else {
        nextCustom = [normalized, ...this.customSentences].slice(0, CUSTOM_SYNTAX_LIMIT);
      }
      this.customSentences = nextCustom;
      saveCustomSyntaxSentences(this.customSentences);

      // 自动纳入 SM-2 回炉队列（初始卡片 dueDate=今日，立即可参与回炉练习）
      if (!this.progress[normalized.id]) {
        this.progress = {
          ...this.progress,
          [normalized.id]: createSyntaxCard(normalized.id, now)
        };
        saveSyntaxProgress(this.progress);
      }
      return normalized;
    },
    saveDraftToLibrary(): SyntaxSentence | null {
      if (!this.analyzedDraft) return null;
      return this.saveCustomSentence(this.analyzedDraft);
    },
    deleteCustomSentence(sentenceId: string) {
      const before = this.customSentences.length;
      this.customSentences = this.customSentences.filter((s) => s.id !== sentenceId);
      if (this.customSentences.length === before) return;
      saveCustomSyntaxSentences(this.customSentences);

      if (this.progress[sentenceId]) {
        const nextProgress = { ...this.progress };
        delete nextProgress[sentenceId];
        this.progress = nextProgress;
        saveSyntaxProgress(this.progress);
      }
      this.reviewQueueIds = this.reviewQueueIds.filter((id) => id !== sentenceId);
      if (this.activeSentenceId === sentenceId) {
        this.activeSentenceId = this.allSentences[0]?.id ?? 'syn_01';
      }
      if (this.analyzedDraft?.id === sentenceId) {
        this.analyzedDraft = null;
      }
    },
    clearAnalyzeDraft() {
      this.analyzedDraft = null;
      this.analyzeError = '';
      this.analyzeStreamChars = 0;
    },
    async analyzeCustomSentence(rawEnglish: string): Promise<{ ok: boolean; error?: string; sentence?: SyntaxSentence }> {
      const trimmed = String(rawEnglish ?? '').replace(/\s+/g, ' ').trim();
      if (trimmed.length < 8) {
        this.analyzeError = '请粘贴至少 8 个字符的完整英文长难句。';
        return { ok: false, error: this.analyzeError };
      }

      const lab = useLabStore();
      const settings = useSettingsStore();
      lab.init();

      const hasCloud = lab.cloudReady && lab.ai.network === true;
      const hasLocal = lab.localLoaded;

      if (!hasCloud && !hasLocal) {
        this.analyzeError = '尚未配置可用 AI 引擎：请先在「AI」或设置页开启联网并填好云端 API Key（或加载本地模型）。';
        return { ok: false, error: this.analyzeError };
      }

      this.analyzing = true;
      this.analyzeError = '';
      this.analyzeStreamChars = 0;
      this.analyzedDraft = null;

      const userPrompt = buildSyntaxAnalyzeUserPrompt(trimmed);

      try {
        let replyText = '';
        if (hasCloud) {
          const maxTokens = Math.max(2048, settings.resolvedCloudMaxTokens('helper'));
          const res = await streamChat(
            lab.ai,
            [{ role: 'user', content: userPrompt, at: Date.now() }],
            SYNTAX_ANALYZE_SYSTEM_PROMPT,
            (_piece, full) => {
              this.analyzeStreamChars = full.length;
            },
            { maxTokens, timeoutMs: 95000 }
          );
          if (!res.ok || !res.text.trim()) {
            const msg = res.error || '云端 AI 未返回有效内容，请检查网络或配置后重试。';
            lab.markAiFail(msg);
            this.analyzeError = msg;
            return { ok: false, error: msg };
          }
          lab.markAiOk();
          replyText = res.text;
        } else {
          const prompt = `${SYNTAX_ANALYZE_SYSTEM_PROMPT}\n\n${userPrompt}\n\n请只输出 JSON：`;
          const res = await runLocalExclusive(() => localGenerate(prompt));
          if (!res.ok || !res.text.trim()) {
            this.analyzeError = res.error || '本地模型推理失败，请重试。';
            return { ok: false, error: this.analyzeError };
          }
          replyText = res.text;
        }

        const parsed = parseAiSyntaxResponse(trimmed, replyText);
        if (!parsed.ok) {
          this.analyzeError = parsed.error;
          return { ok: false, error: parsed.error };
        }
        this.analyzedDraft = parsed.sentence;
        return { ok: true, sentence: parsed.sentence };
      } catch (err) {
        this.analyzeError = (err as Error)?.message || '拆解请求异常，请稍后重试。';
        return { ok: false, error: this.analyzeError };
      } finally {
        this.analyzing = false;
      }
    }
  }
});
