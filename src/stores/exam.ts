import { defineStore } from 'pinia';
import { getRareMeaningWords } from '@/data/rareMeanings';
import { buildContinuePrompt } from '@/utils/chat';
import { sanitizeChatImageRefs, type ChatImageRef } from '@/utils/chatContracts';
import {
  buildExamStage1Prompt,
  buildExamStage2EnrichPrompt,
  DEFAULT_EXAM_CUSTOM_CONFIG,
  EXAM_ANTI_THINKING_DUP_RULE,
  extractRecentBlacklist,
  findLoreCardByKeyword,
  isRandomSeedKeyword,
  isTwoStageExamType,
  mergeExamStage2Enrichment,
  normalizeExamCustomConfig,
  pickNextStructure,
  resolveSelectedLoreCards,
  sanitizeExamArchive,
  sanitizeExamPresets,
  sanitizeLoreCards,
  type ExamCustomConfig,
  type ExamPreset,
  type ExamTypeId,
  type FavoriteExamReportItem,
  type FormatLoreContextOptions,
  type LoreCard,
  type ReadingPassageRecord,
  type ReadingQuestion,
  type SubjectiveGradeReport
} from '@/utils/examStudio';
import {
  buildReadingPartAPrompt,
  gradeReadingPassage,
  parseReadingJson,
  type PassageGradeResult
} from '@/utils/examPlugins/readingPartA';
import {
  buildClozePrompt,
  gradeClozePassage,
  parseClozeJson
} from '@/utils/examPlugins/cloze';
import {
  buildNewTypePrompt,
  gradeNewTypePassage,
  parseNewTypeJson
} from '@/utils/examPlugins/newType';
import {
  buildTranslationGradePrompt,
  buildTranslationPrompt,
  parseSubjectiveGradeJson,
  parseTranslationJson
} from '@/utils/examPlugins/translation';
import {
  buildWritingGradePrompt,
  buildWritingPrompt,
  collectLearnedVocabSample,
  parseWritingJson
} from '@/utils/examPlugins/writing';
import { cancelCloudStream, streamChat } from '@/utils/cloudStream';
import { deleteImage, deleteImages, getImageDataUrl } from '@/utils/imageStore';
import { generateStream as localGenerateStream, runLocalExclusive } from '@/utils/localModel';
import { canUseWebSearch, resolveLoreWithCache, type WebSearchConfig } from '@/utils/webSearch';
import { useLabStore } from '@/stores/lab';
import { useProgressStore } from '@/stores/progress';
import { useSettingsStore } from '@/stores/settings';
import {
  getExamArchive,
  getExamPresets,
  getFavoriteExamReports,
  getLoreCards,
  sanitizeFavoriteExamReports,
  saveExamArchive,
  saveExamPresets,
  saveFavoriteExamReports,
  saveLoreCards
} from '@/utils/storage';

const EXAM_SYSTEM_PROMPT = `你是考研英语（二）命题专家。请写出自然、地道、逻辑严密的主流外刊学术评述文章（严禁生造伪学术隐喻或硬塞无关词汇），并严格按照用户要求只输出一个合法 JSON 对象，不要包含 markdown 代码围栏、解释说明或多余寒暄。${EXAM_ANTI_THINKING_DUP_RULE}`;
const GRADE_SYSTEM_PROMPT = `你是考研英语（二）资深阅卷与精批导师。请严格遵循五档评分标准、手写忠实转录要求与已背词库升级规范，仅输出一个合法 JSON 对象，不要包含 markdown 代码围栏或任何多余寒暄。${EXAM_ANTI_THINKING_DUP_RULE}`;

let examGenSeq = 0;
let examGradeSeq = 0;

function gradeByExamType(
  passage: ReadingPassageRecord,
  answers: Array<number | null>
): PassageGradeResult {
  if (passage.examType === 'cloze') return gradeClozePassage(passage, answers);
  if (passage.examType === 'new_type') return gradeNewTypePassage(passage, answers);
  return gradeReadingPassage(passage, answers);
}

function collectEmbeddedWords(config: ExamCustomConfig): string[] {
  const settings = useSettingsStore();
  const progress = useProgressStore();
  if (!settings.aiFeatures.examEmbedMistakes || !config.embedMistakes) return [];
  if (!progress.loaded) progress.init();
  const picked: string[] = [];
  const seen = new Set<string>();
  const push = (word: string) => {
    const clean = String(word ?? '').trim();
    if (!clean || !/^[A-Za-z-]+$/.test(clean)) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    picked.push(clean);
  };
  for (const w of progress.wantedWords(8)) {
    push(w.word);
    if (picked.length >= 6) break;
  }
  if (picked.length < 8) {
    for (const w of progress.mistakeWords()) {
      push(w.word);
      if (picked.length >= 8) break;
    }
  }
  if (picked.length < 10) {
    const rareList = getRareMeaningWords();
    if (rareList.length > 0) {
      const start = Math.floor(Math.random() * rareList.length);
      for (let i = 0; i < rareList.length && picked.length < 10; i += 1) {
        push(rareList[(start + i) % rareList.length].word);
      }
    }
  }
  return picked.slice(0, 10);
}

function looksLikeTruncatedOutput(raw: string): boolean {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return false;
  let braces = 0;
  let inStr = false;
  let esc = false;
  for (let i = 0; i < trimmed.length; i += 1) {
    const ch = trimmed[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === '{') braces += 1;
    else if (ch === '}') braces -= 1;
  }
  return braces > 0 || inStr;
}

function evidenceTextOf(passage: ReadingPassageRecord, question: ReadingQuestion): string {
  const fromPara = passage.paragraphs[question.evidenceParagraph];
  if (typeof fromPara === 'string' && fromPara.trim()) {
    return fromPara.trim();
  }
  return question.evidenceSentence || '';
}

function stableShortHash(text: string): string {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function normalizeExamType(raw?: ExamTypeId): ExamTypeId {
  if (
    raw === 'reading_part_a'
    || raw === 'new_type'
    || raw === 'cloze'
    || raw === 'translation'
    || raw === 'writing'
  ) {
    return raw;
  }
  return 'reading_part_a';
}

const EXAM_STREAM_TIMEOUT_MS = 180000;
const EXAM_FALLBACK_MAX_TOKENS = 16384;
const EXAM_MAX_AUTO_CONTINUE = 2;

/** 识别接口因 max_tokens 超出服务端上限返回的 400 错误，用于 65536 -> 16384 自动兜底 */
function isMaxTokensExceededError(errorText: string): boolean {
  const s = String(errorText ?? '');
  if (!s) return false;
  return /(?:max_tokens|max_output_tokens|max_completion_tokens|output.?token|token.?limit|exceed|too large|must be <=|less than|maximum|range|（400）|\b400\b)/i.test(s);
}

/**
 * 满血高思考云端命题流式调用（严禁暗中降低用户选定的思考档位）：
 * 1. 严格透传 lab.ai 原样配置（选「高」全程跑「高」）与用户设定的 maxTokens（最高 65536）；
 * 2. 若 maxTokens > 16384 且接口返回超限 400，自动无感回落 16384 重试一次；
 * 3. 若触发 finish_reason === 'length' 或 JSON 未闭合截断，后台静默自动续写拼接（最多 2 次）。
 */
async function runCloudExamWithAutoContinue(params: {
  aiConfig: ReturnType<typeof useLabStore>['ai'];
  userPrompt: string;
  systemPrompt: string;
  maxTokens: number;
  stageLabel: string;
  initialAccumulated?: string;
  isActive: () => boolean;
  onStatus: (text: string) => void;
  onCharCount: (count: number) => void;
}): Promise<{
  ok: boolean;
  text: string;
  truncated: boolean;
  error: string;
  cancelled?: boolean;
}> {
  let effectiveMaxTokens = params.maxTokens;
  let accumulated = params.initialAccumulated ?? '';
  const isResuming = accumulated.trim().length > 0;

  const invokeOnce = async (
    messages: Array<{ role: 'user' | 'assistant'; content: string; at: number }>,
    baseLen: number
  ) => {
    let res = await streamChat(
      params.aiConfig,
      messages,
      params.systemPrompt,
      (_piece, full) => {
        if (!params.isActive()) return;
        params.onCharCount(baseLen + full.length);
      },
      { maxTokens: effectiveMaxTokens, timeoutMs: EXAM_STREAM_TIMEOUT_MS }
    );
    if (
      params.isActive()
      && !res.ok
      && !res.text.trim()
      && effectiveMaxTokens > EXAM_FALLBACK_MAX_TOKENS
      && isMaxTokensExceededError(res.error || '')
    ) {
      effectiveMaxTokens = EXAM_FALLBACK_MAX_TOKENS;
      params.onStatus(`${params.stageLabel}（接口上限回落 16384 重试中…）`);
      res = await streamChat(
        params.aiConfig,
        messages,
        params.systemPrompt,
        (_piece, full) => {
          if (!params.isActive()) return;
          params.onCharCount(baseLen + full.length);
        },
        { maxTokens: effectiveMaxTokens, timeoutMs: EXAM_STREAM_TIMEOUT_MS }
      );
    }
    return res;
  };

  const firstMessages: Array<{ role: 'user' | 'assistant'; content: string; at: number }> = isResuming
    ? [
      { role: 'user', content: params.userPrompt, at: Date.now() },
      { role: 'assistant', content: accumulated, at: Date.now() },
      { role: 'user', content: buildContinuePrompt(accumulated), at: Date.now() }
    ]
    : [{ role: 'user', content: params.userPrompt, at: Date.now() }];

  const firstRes = await invokeOnce(firstMessages, isResuming ? accumulated.length : 0);
  if (!params.isActive()) return { ok: false, text: accumulated, truncated: false, error: '', cancelled: true };

  if (isResuming) {
    accumulated += firstRes.text;
  } else {
    accumulated = firstRes.text;
  }
  let ok = firstRes.ok;
  let wasTruncated = firstRes.truncated === true;
  let errMsg = firstRes.error || '';

  // 后台静默自动续写（最多 2 次），仅在仍有截断且已有正文输出时触发
  let autoCount = 0;
  while (
    autoCount < EXAM_MAX_AUTO_CONTINUE
    && params.isActive()
    && accumulated.trim().length > 0
    && (wasTruncated || (ok && looksLikeTruncatedOutput(accumulated)))
  ) {
    autoCount += 1;
    params.onStatus(`${params.stageLabel} · 自动续写补全中 (${autoCount}/${EXAM_MAX_AUTO_CONTINUE})…`);
    const baseLen = accumulated.length;
    const contRes = await invokeOnce(
      [
        { role: 'user', content: params.userPrompt, at: Date.now() },
        { role: 'assistant', content: accumulated, at: Date.now() },
        { role: 'user', content: buildContinuePrompt(accumulated), at: Date.now() }
      ],
      baseLen
    );
    if (!params.isActive()) return { ok: false, text: accumulated, truncated: false, error: '', cancelled: true };
    if (!contRes || typeof contRes !== 'object' || !String(contRes.text ?? '').trim()) {
      ok = Boolean(contRes?.ok);
      wasTruncated = contRes?.truncated === true || looksLikeTruncatedOutput(accumulated);
      if (contRes?.error) errMsg = contRes.error;
      break;
    }
    accumulated += contRes.text;
    ok = contRes.ok;
    wasTruncated = contRes.truncated === true;
    errMsg = contRes.error || '';
  }

  return { ok, text: accumulated, truncated: wasTruncated, error: errMsg };
}

export const useExamStore = defineStore('exam', {
  state: () => ({
    archive: [] as ReadingPassageRecord[],
    loreCards: [] as LoreCard[],
    presets: [] as ExamPreset[],
    favoriteExamReports: [] as FavoriteExamReportItem[],
    lastCustomConfig: { ...DEFAULT_EXAM_CUSTOM_CONFIG } as ExamCustomConfig,
    activePassageId: '',
    loaded: false,
    // ── 后台独立续跑出题状态（退出 exam.vue 绝不中断） ──
    generating: false,
    generatingType: 'reading_part_a' as ExamTypeId,
    generatingChannel: '' as '' | 'cloud' | 'local',
    generatingStatus: '',
    generatingError: '',
    generatingStartedAt: 0,
    generatingCharCount: 0,
    generatingPromptText: '',
    generatingRawOutput: '',
    generatingTruncated: false,
    lastGeneratedId: '',
    lastAutoLoreCards: [] as LoreCard[],
    unreadReadyCount: 0,
    lastGenMeta: null as null | {
      examType: ExamTypeId;
      promptText: string;
      stagePromptText?: string;
      stage?: 'single' | 'stage1' | 'stage2';
      stage1Record?: ReadingPassageRecord;
      config: ExamCustomConfig;
      structureLabel: string;
      embeddedWords: string[];
      channel: 'cloud' | 'local';
    },
    // ── 主观题（英译汉 / 大小作文）精批状态 ──
    grading: false,
    gradingPassageId: '',
    gradingStatus: '',
    gradingError: '',
    lastGradedPassageId: '',
    unreadGradedCount: 0
  }),
  getters: {
    hasBackgroundActivity(state): boolean {
      return state.generating || state.grading;
    },
    totalUnreadCount(state): number {
      return state.unreadReadyCount + state.unreadGradedCount;
    },
    backgroundSummaryText(state): string {
      if (state.generating && state.grading) return '后台出题与精批中…';
      if (state.generating) return '后台出题中…';
      if (state.grading) return '后台精批中…';
      if (state.unreadReadyCount > 0 && state.unreadGradedCount > 0) {
        return `新真题与精批报告已就绪（${state.unreadReadyCount + state.unreadGradedCount}）· 点击查看`;
      }
      if (state.unreadReadyCount > 0) {
        return state.unreadReadyCount > 1
          ? `${state.unreadReadyCount} 篇新真题已就绪 · 点击查看`
          : '新真题已就绪 · 点击查看';
      }
      if (state.unreadGradedCount > 0) {
        return state.unreadGradedCount > 1
          ? `${state.unreadGradedCount} 份精批报告已就绪 · 点击查看`
          : '精批报告已就绪 · 点击查看';
      }
      return '';
    },
    activePassage(state): ReadingPassageRecord | null {
      if (!state.activePassageId) return state.archive[0] ?? null;
      return state.archive.find((item) => item.id === state.activePassageId) ?? state.archive[0] ?? null;
    },
    favoritePassages(state): ReadingPassageRecord[] {
      return state.archive.filter((item) => item.favorite);
    },
    favoriteQuestions(
      state
    ): Array<{
      passageId: string;
      passageTitle: string;
      question: ReadingQuestion;
      evidenceParagraphText: string;
    }> {
      const list: Array<{
        passageId: string;
        passageTitle: string;
        question: ReadingQuestion;
        evidenceParagraphText: string;
      }> = [];
      for (const passage of state.archive) {
        if (!passage.favoriteQuestionIds.length) continue;
        const favSet = new Set(passage.favoriteQuestionIds);
        for (const question of passage.questions) {
          if (!favSet.has(question.id)) continue;
          list.push({
            passageId: passage.id,
            passageTitle: passage.title,
            question,
            evidenceParagraphText: evidenceTextOf(passage, question)
          });
        }
      }
      return list;
    },
    wrongQuestions(
      state
    ): Array<{
      passageId: string;
      passageTitle: string;
      question: ReadingQuestion;
      userAnswer: number | null;
      evidenceParagraphText: string;
    }> {
      const list: Array<{
        passageId: string;
        passageTitle: string;
        question: ReadingQuestion;
        userAnswer: number | null;
        evidenceParagraphText: string;
      }> = [];
      for (const passage of state.archive) {
        if (!passage.wrongQuestionIds.length) continue;
        const wrongSet = new Set(passage.wrongQuestionIds);
        for (let i = 0; i < passage.questions.length; i += 1) {
          const question = passage.questions[i];
          if (!wrongSet.has(question.id)) continue;
          const userAnswer = passage.userAnswers[i];
          list.push({
            passageId: passage.id,
            passageTitle: passage.title,
            question,
            userAnswer: typeof userAnswer === 'number' ? userAnswer : null,
            evidenceParagraphText: evidenceTextOf(passage, question)
          });
        }
      }
      return list;
    },
    totalSubmittedCount(state): number {
      let count = 0;
      for (const item of state.archive) {
        if (item.submitted) count += 1;
      }
      return count;
    },
    averageScore(state): number {
      const submitted = state.archive.filter((item) => item.submitted);
      if (!submitted.length) return 0;
      const sum = submitted.reduce((acc, item) => acc + (Number(item.score) || 0), 0);
      return Math.round((sum / submitted.length) * 10) / 10;
    },
    loreCardCount(state): number {
      return state.loreCards.length;
    },
    isReportFavorited(state): (passageId: string) => boolean {
      return (passageId: string) => {
        const pid = String(passageId ?? '').trim();
        if (!pid) return false;
        const fullId = `report_${pid}`;
        return state.favoriteExamReports.some((item) => item.id === fullId);
      };
    }
  },
  actions: {
    init() {
      const wasLoaded = this.loaded;
      this.archive = getExamArchive();
      this.loreCards = getLoreCards();
      this.presets = getExamPresets();
      this.favoriteExamReports = getFavoriteExamReports();
      if (!wasLoaded) {
        const latestWithConfig = this.archive.find((item) => item.customConfig);
        if (latestWithConfig?.customConfig) {
          this.lastCustomConfig = normalizeExamCustomConfig(latestWithConfig.customConfig);
        } else if (this.presets[0]?.config) {
          this.lastCustomConfig = normalizeExamCustomConfig(this.presets[0].config);
        } else {
          this.lastCustomConfig = { ...DEFAULT_EXAM_CUSTOM_CONFIG };
        }
      }
      this._pruneStaleLoreIds();
      if (!this.archive.some((item) => item.id === this.activePassageId)) {
        this.activePassageId = this.archive[0]?.id ?? '';
      }
      this.loaded = true;
    },
    _pruneStaleLoreIds(idRemap?: Record<string, string>) {
      const validIds = new Set(this.loreCards.map((card) => card.id));
      const cleanIds = (ids?: string[]): { changed: boolean; next?: string[] } => {
        if (!Array.isArray(ids) || ids.length === 0) {
          return { changed: false, next: undefined };
        }
        const seen = new Set<string>();
        const out: string[] = [];
        for (const rawId of ids) {
          const trimmed = String(rawId ?? '').trim();
          if (!trimmed) continue;
          const mapped = idRemap && trimmed in idRemap ? idRemap[trimmed] : trimmed;
          if (!mapped || !validIds.has(mapped) || seen.has(mapped)) continue;
          seen.add(mapped);
          out.push(mapped);
          if (out.length >= 12) break;
        }
        const changed = out.length !== ids.length || out.some((val, idx) => val !== ids[idx]);
        return { changed, next: out.length > 0 ? out : undefined };
      };

      const lastRes = cleanIds(this.lastCustomConfig.selectedLoreCardIds);
      if (lastRes.changed) {
        const nextCfg = { ...this.lastCustomConfig };
        if (lastRes.next) {
          nextCfg.selectedLoreCardIds = lastRes.next;
        } else {
          delete nextCfg.selectedLoreCardIds;
        }
        this.lastCustomConfig = normalizeExamCustomConfig(nextCfg);
      }

      if (this.lastGenMeta?.config.selectedLoreCardIds) {
        const metaRes = cleanIds(this.lastGenMeta.config.selectedLoreCardIds);
        if (metaRes.changed) {
          const nextMetaCfg = { ...this.lastGenMeta.config };
          if (metaRes.next) nextMetaCfg.selectedLoreCardIds = metaRes.next;
          else delete nextMetaCfg.selectedLoreCardIds;
          this.lastGenMeta = {
            ...this.lastGenMeta,
            config: normalizeExamCustomConfig(nextMetaCfg)
          };
        }
      }

      let presetsChanged = false;
      const nextPresets = this.presets.map((preset) => {
        const res = cleanIds(preset.config.selectedLoreCardIds);
        if (!res.changed) return preset;
        presetsChanged = true;
        const nextCfg = { ...preset.config };
        if (res.next) {
          nextCfg.selectedLoreCardIds = res.next;
        } else {
          delete nextCfg.selectedLoreCardIds;
        }
        return {
          ...preset,
          config: normalizeExamCustomConfig(nextCfg)
        };
      });
      if (presetsChanged) {
        this.presets = nextPresets;
        saveExamPresets(nextPresets);
      }
    },
    reload() {
      this.init();
    },
    _saveArchive(next: ReadingPassageRecord[]) {
      const cleaned = sanitizeExamArchive(next);
      this.archive = cleaned;
      saveExamArchive(cleaned);
      if (this.activePassageId && !cleaned.some((item) => item.id === this.activePassageId)) {
        this.activePassageId = cleaned[0]?.id ?? '';
      }
    },
    _saveFavoriteReports(next: FavoriteExamReportItem[]) {
      const cleaned = sanitizeFavoriteExamReports(next);
      this.favoriteExamReports = cleaned;
      saveFavoriteExamReports(cleaned);
    },
    _updatePassage(
      passageId: string,
      updater: (passage: ReadingPassageRecord) => ReadingPassageRecord
    ): ReadingPassageRecord | null {
      const idx = this.archive.findIndex((item) => item.id === passageId);
      if (idx === -1) return null;
      const updated = updater(this.archive[idx]);
      const next = [...this.archive];
      next[idx] = updated;
      this._saveArchive(next);
      return this.archive.find((item) => item.id === passageId) ?? updated;
    },
    addPassage(record: ReadingPassageRecord) {
      const next = sanitizeExamArchive([record, ...this.archive]);
      this.archive = next;
      saveExamArchive(next);
      this.activePassageId = record.id;
      if (record.customConfig) {
        this.lastCustomConfig = normalizeExamCustomConfig(record.customConfig);
      }
    },
    setActivePassage(id: string) {
      this.activePassageId = id;
    },
    setAnswer(passageId: string, questionIndex: number, optionIndex: number | null) {
      this._updatePassage(passageId, (passage) => {
        if (questionIndex < 0 || questionIndex >= passage.questions.length) return passage;
        const maxOpt = passage.questions[questionIndex].options.length - 1;
        const userAnswers = [...passage.userAnswers];
        while (userAnswers.length < passage.questions.length) userAnswers.push(null);
        userAnswers[questionIndex] =
          optionIndex !== null && Number.isInteger(optionIndex) && optionIndex >= 0 && optionIndex <= maxOpt
            ? optionIndex
            : null;
        return { ...passage, userAnswers };
      });
    },
    submitPassage(passageId: string): PassageGradeResult | null {
      const target = this.archive.find((item) => item.id === passageId);
      if (!target) return null;
      const result = gradeByExamType(target, target.userAnswers);
      this._updatePassage(passageId, (passage) => ({
        ...passage,
        submitted: true,
        submittedAt: Date.now(),
        score: result.score,
        wrongQuestionIds: [...result.wrongQuestionIds]
      }));
      return result;
    },
    retryWrongQuestions(passageId: string, answers: Record<string, number>) {
      this._updatePassage(passageId, (passage) => {
        const nextWrong = new Set(passage.wrongQuestionIds);
        const nextAnswers = [...passage.userAnswers];
        while (nextAnswers.length < passage.questions.length) nextAnswers.push(null);
        for (let i = 0; i < passage.questions.length; i += 1) {
          const q = passage.questions[i];
          if (!(q.id in answers)) continue;
          const picked = answers[q.id];
          if (!Number.isInteger(picked) || picked < 0 || picked >= q.options.length) continue;
          nextAnswers[i] = picked;
          if (picked === q.answer) {
            nextWrong.delete(q.id);
          } else {
            nextWrong.add(q.id);
          }
        }
        return {
          ...passage,
          userAnswers: nextAnswers,
          wrongQuestionIds: [...nextWrong]
        };
      });
    },
    removeWrongQuestion(passageId: string, questionId: string) {
      this._updatePassage(passageId, (passage) => ({
        ...passage,
        wrongQuestionIds: passage.wrongQuestionIds.filter((id) => id !== questionId)
      }));
    },
    togglePassageFavorite(passageId: string): boolean {
      const target = this.archive.find((item) => item.id === passageId);
      if (!target) return false;
      const nextFav = !target.favorite;
      this.setPassageFavorite(passageId, nextFav);
      return nextFav;
    },
    setPassageFavorite(passageId: string, favorite: boolean) {
      this._updatePassage(passageId, (passage) => ({
        ...passage,
        favorite: favorite === true
      }));
    },
    toggleQuestionFavorite(passageId: string, questionId: string): boolean {
      const target = this.archive.find((item) => item.id === passageId);
      if (!target) return false;
      if (!target.questions.some((q) => q.id === questionId)) return false;
      const nextFav = !target.favoriteQuestionIds.includes(questionId);
      this.setQuestionFavorite(passageId, questionId, nextFav);
      return nextFav;
    },
    setQuestionFavorite(passageId: string, questionId: string, favorite: boolean) {
      this._updatePassage(passageId, (passage) => {
        if (!passage.questions.some((q) => q.id === questionId)) return passage;
        const set = new Set(passage.favoriteQuestionIds);
        if (favorite) set.add(questionId);
        else set.delete(questionId);
        return { ...passage, favoriteQuestionIds: [...set] };
      });
    },
    deletePassage(passageId: string) {
      const target = this.archive.find((item) => item.id === passageId);
      if (target?.handwritingImages && target.handwritingImages.length > 0) {
        void deleteImages(target.handwritingImages.map((img) => img.imageId));
      }
      this._saveArchive(this.archive.filter((item) => item.id !== passageId));
    },

    /* ── 主观题（英译汉 / 大小作文）草稿、手写照片与精批 ── */
    updateSubjectiveDraft(passageId: string, draft: string) {
      const clean = String(draft ?? '').slice(0, 8000);
      this._updatePassage(passageId, (passage) => ({
        ...passage,
        userDraft: clean
      }));
    },
    attachHandwritingImages(passageId: string, refs: ChatImageRef[]) {
      const incoming = sanitizeChatImageRefs(refs, 2);
      if (!incoming.length) return;
      this._updatePassage(passageId, (passage) => {
        const merged = sanitizeChatImageRefs([...(passage.handwritingImages ?? []), ...incoming], 2);
        return {
          ...passage,
          handwritingImages: merged
        };
      });
    },
    removeHandwritingImage(passageId: string, imageId: string) {
      const cleanId = String(imageId ?? '').trim();
      if (!cleanId) return;
      void deleteImage(cleanId);
      this._updatePassage(passageId, (passage) => {
        const nextImages = (passage.handwritingImages ?? []).filter((img) => img.imageId !== cleanId);
        return {
          ...passage,
          handwritingImages: nextImages.length ? nextImages : undefined
        };
      });
    },
    updateHandwritingTranscript(passageId: string, transcript: string) {
      const clean = String(transcript ?? '').slice(0, 8000);
      this._updatePassage(passageId, (passage) => ({
        ...passage,
        handwritingTranscript: clean
      }));
    },
    dismissGradingError() {
      this.gradingError = '';
    },
    async gradeSubjectivePassage(
      passageId: string,
      options?: { useHandwriting?: boolean; customTranscript?: string }
    ): Promise<{ ok: boolean; report?: SubjectiveGradeReport; error?: string }> {
      if (this.grading) {
        return { ok: false, error: '当前正在精批中，请稍候完成。' };
      }
      if (!this.loaded) this.init();
      const target = this.archive.find((item) => item.id === passageId);
      if (!target || (target.examType !== 'translation' && target.examType !== 'writing')) {
        return { ok: false, error: '未找到对应的英译汉或写作题目。' };
      }

      const settings = useSettingsStore();
      const progress = useProgressStore();
      const lab = useLabStore();
      lab.init();
      if (!progress.loaded) progress.init();

      const customTranscript = typeof options?.customTranscript === 'string'
        ? options.customTranscript.trim()
        : '';
      const wantsHandwriting = options?.useHandwriting === true && !customTranscript;
      const images = target.handwritingImages ?? [];

      if (wantsHandwriting) {
        if (images.length === 0) {
          const msg = '请先拍摄或上传 1–2 页手写答卷照片后再交卷。';
          this.gradingError = msg;
          return { ok: false, error: msg };
        }
        if (!lab.visionSupported) {
          const msg = lab.visionReason || '当前模型未启用识图能力，请在 AI 设置中切换支持识图的云端模型（如 Gemini / GPT-4o / Qwen-VL）或直接键盘输入文字交卷。';
          this.gradingError = msg;
          return { ok: false, error: msg };
        }
      }

      const textDraft = customTranscript || (target.userDraft ?? '').trim() || (target.handwritingTranscript ?? '').trim();
      if (!wantsHandwriting && !textDraft) {
        const msg = target.examType === 'translation'
          ? '请先输入你的中文译文，或拍摄手写译文照片后再交卷精批。'
          : '请先输入你的英文作文，或拍摄手写作文照片后再交卷精批。';
        this.gradingError = msg;
        return { ok: false, error: msg };
      }

      const cloudAvailable = lab.cloudReady && lab.ai.network === true;
      const localAvailable = lab.localLoaded;
      let selectedChannel: 'cloud' | 'local' | '' = '';
      if (wantsHandwriting) {
        selectedChannel = cloudAvailable ? 'cloud' : '';
      } else if (lab.ai.provider === 'local' && localAvailable) {
        selectedChannel = 'local';
      } else if (cloudAvailable) {
        selectedChannel = 'cloud';
      } else if (localAvailable) {
        selectedChannel = 'local';
      }

      if (!selectedChannel) {
        const msg = wantsHandwriting
          ? '手写拍照精批需要已联网且支持识图的云端模型，请先在 AI 页配置云端 API 并开启联网。'
          : '尚未配置可用 AI 引擎，请先在 AI 页配置云端 API 或加载本地模型。';
        this.gradingError = msg;
        return { ok: false, error: msg };
      }

      // 仅在内存加载手写原图 dataUrl（绝不写 localStorage / archive）
      const imageDataUrls: Record<string, string> = {};
      if (wantsHandwriting) {
        for (const ref of images) {
          const dataUrl = await getImageDataUrl(ref.imageId);
          if (dataUrl) imageDataUrls[ref.imageId] = dataUrl;
        }
        if (Object.keys(imageDataUrls).length === 0) {
          const msg = '手写照片缓存已失效，请重新拍照或从相册选择上传。';
          this.gradingError = msg;
          return { ok: false, error: msg };
        }
      }

      const token = ++examGradeSeq;
      this.grading = true;
      this.gradingPassageId = passageId;
      this.gradingError = '';
      this.gradingStatus = wantsHandwriting
        ? '正在识别手写答卷并进行考研红笔精批…'
        : '导师正在逐句精批并匹配你的已背词库…';

      try {
        const learnedWordsSample = collectLearnedVocabSample(progress, 60);
        const promptText = target.examType === 'translation'
          ? buildTranslationGradePrompt({
            passage: target,
            userDraft: textDraft,
            isHandwritten: wantsHandwriting,
            learnedWordsSample
          })
          : buildWritingGradePrompt({
            passage: target,
            userDraft: textDraft,
            isHandwritten: wantsHandwriting,
            learnedWordsSample
          });

        let rawOutput = '';
        let ok = false;
        let errMsg = '';

        if (selectedChannel === 'cloud') {
          const res = await streamChat(
            lab.ai,
            [{
              role: 'user',
              content: promptText,
              at: Date.now(),
              ...(wantsHandwriting ? { images } : {})
            }],
            GRADE_SYSTEM_PROMPT,
            (_piece, full) => {
              if (token !== examGradeSeq) return;
              if (full.length > 0) {
                this.gradingStatus = wantsHandwriting
                  ? `手写识别与红笔精批中（已生成 ${full.length} 字）…`
                  : `逐句红笔精批与词库升级中（已生成 ${full.length} 字）…`;
              }
            },
            {
              maxTokens: settings.resolvedCloudMaxTokens('exam'),
              ...(wantsHandwriting ? { visionEnabled: true, imageDataUrls } : {})
            }
          );
          ok = res.ok;
          rawOutput = res.text;
          errMsg = res.error || '';
        } else {
          const localPrompt = `${GRADE_SYSTEM_PROMPT}\n\n${promptText}`;
          const res = await runLocalExclusive(() =>
            localGenerateStream(
              localPrompt,
              (_piece, full) => {
                if (token !== examGradeSeq) return;
                if (full.length > 0) {
                  this.gradingStatus = `本地模型精批中（已生成 ${full.length} 字）…`;
                }
              },
              { maxTokens: settings.resolvedLocalPredict }
            )
          );
          ok = res.ok;
          rawOutput = res.text;
          errMsg = res.error || '';
        }

        if (token !== examGradeSeq) {
          return { ok: false, error: '批改已取消' };
        }

        if (!ok || !rawOutput.trim()) {
          const msg = errMsg || '精批请求未返回有效结果，请稍后重试。';
          this.gradingError = msg;
          return { ok: false, error: msg };
        }

        const maxScore = target.examType === 'translation'
          ? 15
          : (target.writingSpec?.part === 'small' ? 10 : 15);
        const fallbackReference = target.examType === 'translation'
          ? (target.translationSpec?.referenceTranslation || target.translations[0] || '')
          : '';

        const report = parseSubjectiveGradeJson(rawOutput, {
          maxScore,
          isHandwritten: wantsHandwriting || Boolean(customTranscript && target.handwritingImages?.length),
          fallbackReference
        });

        const nextTranscript = report.transcript || customTranscript || target.handwritingTranscript || '';
        this._updatePassage(passageId, (passage) => ({
          ...passage,
          ...(customTranscript ? { userDraft: customTranscript } : {}),
          ...(nextTranscript ? { handwritingTranscript: nextTranscript } : {}),
          gradeReport: report,
          submitted: true,
          submittedAt: Date.now(),
          score: report.score
        }));
        this.lastGradedPassageId = passageId;
        this.unreadGradedCount += 1;

        return { ok: true, report };
      } catch (err) {
        const msg = `精批解析失败：${(err as Error)?.message || '返回格式异常'}，请点击重试。`;
        this.gradingError = msg;
        return { ok: false, error: msg };
      } finally {
        if (token === examGradeSeq) {
          this.grading = false;
          this.gradingPassageId = '';
          this.gradingStatus = '';
        }
      }
    },

    /* ── 写译精批报告 & 单句范句收藏 ── */
    toggleFavoriteExamReport(passage: ReadingPassageRecord): boolean {
      if (!passage || (passage.examType !== 'translation' && passage.examType !== 'writing')) {
        return false;
      }
      const report = passage.gradeReport;
      if (!report) return false;
      const fullId = `report_${passage.id}`;
      const existing = this.favoriteExamReports.find((item) => item.id === fullId);
      if (existing) {
        this._saveFavoriteReports(this.favoriteExamReports.filter((item) => item.id !== fullId));
        return false;
      }
      const entry: FavoriteExamReportItem = {
        id: fullId,
        passageId: passage.id,
        examType: passage.examType,
        ...(passage.examType === 'writing' ? { writingPart: passage.writingSpec?.part ?? 'big' } : {}),
        title: passage.title,
        score: report.score,
        maxScore: report.maxScore,
        bandLabel: report.bandLabel,
        overallComment: report.overallComment,
        referenceModel: report.referenceModel || passage.translationSpec?.referenceTranslation || '',
        vocabUpgrades: report.vocabUpgrades,
        createdAt: passage.createdAt,
        favoritedAt: Date.now()
      };
      this._saveFavoriteReports([entry, ...this.favoriteExamReports]);
      return true;
    },
    addFavoriteExamSentence(passage: ReadingPassageRecord, sentence: string): boolean {
      if (!passage || (passage.examType !== 'translation' && passage.examType !== 'writing')) {
        return false;
      }
      const cleanSentence = String(sentence ?? '').replace(/\s+/g, ' ').trim().slice(0, 500);
      if (!cleanSentence) return false;

      const fullId = `report_${passage.id}`;
      const existingFull = this.favoriteExamReports.find((item) => item.id === fullId);
      if (existingFull) {
        const prevList = existingFull.highlightSentences ?? [];
        if (prevList.some((s) => s.trim() === cleanSentence)) return true;
        const updated: FavoriteExamReportItem = {
          ...existingFull,
          highlightSentences: [...prevList, cleanSentence].slice(0, 12),
          favoritedAt: Date.now()
        };
        this._saveFavoriteReports([
          updated,
          ...this.favoriteExamReports.filter((item) => item.id !== fullId)
        ]);
        return true;
      }

      const sentId = `sent_${passage.id}_${stableShortHash(cleanSentence)}`;
      if (this.favoriteExamReports.some((item) => item.id === sentId)) {
        return true;
      }
      const report = passage.gradeReport;
      const entry: FavoriteExamReportItem = {
        id: sentId,
        passageId: passage.id,
        examType: passage.examType,
        ...(passage.examType === 'writing' ? { writingPart: passage.writingSpec?.part ?? 'big' } : {}),
        title: `${passage.title} · 高分范句`,
        score: report?.score ?? 0,
        maxScore: report?.maxScore ?? (passage.examType === 'writing' && passage.writingSpec?.part === 'small' ? 10 : 15),
        bandLabel: report?.bandLabel || '高分范句收藏',
        overallComment: '单句高分表达 / 译句精选',
        referenceModel: cleanSentence,
        highlightSentences: [cleanSentence],
        createdAt: passage.createdAt,
        favoritedAt: Date.now()
      };
      this._saveFavoriteReports([entry, ...this.favoriteExamReports]);
      return true;
    },
    removeFavoriteExamReport(id: string) {
      const target = String(id ?? '').trim();
      if (!target) return;
      this._saveFavoriteReports(this.favoriteExamReports.filter((item) => item.id !== target));
    },

    upsertLoreCard(input: {
      id?: string;
      keyword: string;
      summary: string;
      source?: 'web' | 'manual';
    }): LoreCard | null {
      const keyword = input.keyword.replace(/\s+/g, ' ').trim().slice(0, 80);
      const summary = input.summary.replace(/\s+/g, ' ').trim().slice(0, 400);
      if (!keyword || !summary) return null;
      const inputId = input.id?.trim() || '';
      const existingById = inputId
        ? this.loreCards.find((card) => card.id === inputId)
        : undefined;
      const existingByKey = this.loreCards.find(
        (card) => card.keyword.toLowerCase() === keyword.toLowerCase()
      );
      const primary = existingByKey ?? existingById;
      const record: LoreCard = {
        id: primary?.id || inputId || `lore_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        keyword,
        summary,
        source: input.source ?? existingById?.source ?? existingByKey?.source ?? 'manual',
        updatedAt: Date.now()
      };
      const replacedIds = new Set<string>([record.id]);
      if (existingById) replacedIds.add(existingById.id);
      if (existingByKey) replacedIds.add(existingByKey.id);
      const others = this.loreCards.filter((card) => !replacedIds.has(card.id));
      const cleaned = sanitizeLoreCards([record, ...others]);
      this.loreCards = cleaned;
      saveLoreCards(cleaned);
      const survivor = cleaned.find((card) => card.keyword.toLowerCase() === keyword.toLowerCase()) ?? record;
      const idRemap: Record<string, string> = {};
      if (existingById && existingById.id !== survivor.id) {
        idRemap[existingById.id] = survivor.id;
      }
      if (existingByKey && existingByKey.id !== survivor.id) {
        idRemap[existingByKey.id] = survivor.id;
      }
      if (inputId && inputId !== survivor.id) {
        idRemap[inputId] = survivor.id;
      }
      this._pruneStaleLoreIds(Object.keys(idRemap).length > 0 ? idRemap : undefined);
      return survivor;
    },
    deleteLoreCard(id: string) {
      const next = this.loreCards.filter((card) => card.id !== id);
      this.loreCards = next;
      saveLoreCards(next);
      this._pruneStaleLoreIds();
    },
    /** 一键清理历史版本由自动联网查设写入的旧缓存卡，仅保留用户手动新建的自定义角色卡 */
    clearAutoCachedLoreCards(): number {
      const before = this.loreCards.length;
      const kept = this.loreCards.filter((card) => card.source !== 'web');
      const removed = before - kept.length;
      if (removed > 0) {
        this.loreCards = kept;
        saveLoreCards(kept);
        this._pruneStaleLoreIds();
      }
      return removed;
    },
    savePreset(name: string, config: ExamCustomConfig, id?: string): ExamPreset | null {
      const cleanName = name.replace(/\s+/g, ' ').trim().slice(0, 60);
      if (!cleanName) return null;
      const presetId = id?.trim() || `preset_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const record: ExamPreset = {
        id: presetId,
        name: cleanName,
        config: normalizeExamCustomConfig(config),
        updatedAt: Date.now()
      };
      const others = this.presets.filter((item) => item.id !== presetId);
      const cleaned = sanitizeExamPresets([record, ...others]);
      this.presets = cleaned;
      saveExamPresets(cleaned);
      return cleaned.find((item) => item.id === presetId) ?? record;
    },
    deletePreset(id: string) {
      const next = this.presets.filter((item) => item.id !== id);
      this.presets = next;
      saveExamPresets(next);
    },
    setLastCustomConfig(config: ExamCustomConfig) {
      this.lastCustomConfig = normalizeExamCustomConfig(config);
    },
    clearUnreadReady() {
      this.unreadReadyCount = 0;
    },
    clearUnreadGraded() {
      this.unreadGradedCount = 0;
    },
    consumeLastGeneratedId(): string {
      const id = this.lastGeneratedId;
      this.lastGeneratedId = '';
      this.unreadReadyCount = 0;
      return id;
    },
    consumeLastGradedId(): string {
      const id = this.lastGradedPassageId;
      this.lastGradedPassageId = '';
      this.unreadGradedCount = 0;
      return id;
    },
    dismissGeneratingError() {
      this.generatingError = '';
      this.generatingTruncated = false;
    },
    cancelBackgroundGenerate() {
      examGenSeq += 1;
      if (this.generatingChannel === 'cloud') {
        void cancelCloudStream();
      }
      this.generating = false;
      this.generatingChannel = '';
      this.generatingStatus = '';
      this.generatingCharCount = 0;
    },
    /**
     * 后台独立命题管线：支持全部 5 种考研英语二题型（reading_part_a / cloze / new_type / translation / writing）。
     * 退出 exam.vue 绝不中止，完成后自动写入 archive 并增加 unreadReadyCount。
     */
    async startBackgroundGenerate(params: {
      examType: ExamTypeId;
      config: ExamCustomConfig;
    }): Promise<{ status: 'done' | 'need_import' | 'cancelled' | 'error'; record?: ReadingPassageRecord; error?: string }> {
      if (this.generating) {
        return { status: 'error', error: '当前正在后台出题中，请稍候。' };
      }
      if (!this.loaded) this.init();
      const settings = useSettingsStore();
      const lab = useLabStore();
      lab.init();

      const examType = normalizeExamType(params.examType);
      const config = normalizeExamCustomConfig(params.config);
      this.setLastCustomConfig(config);

      const token = ++examGenSeq;
      this.generating = true;
      this.generatingType = examType;
      this.generatingChannel = '';
      this.generatingError = '';
      this.generatingRawOutput = '';
      this.generatingTruncated = false;
      this.generatingCharCount = 0;
      this.generatingStartedAt = Date.now();
      this.lastAutoLoreCards = [];
      this.generatingStatus = '正在准备命题上下文…';

      try {
        // 0. 预选通道，决定设定卡字数预算（云端 600 字 / 本地 360 字）
        const cloudAvailable = lab.cloudReady && lab.ai.network === true;
        const localAvailable = lab.localLoaded;
        let selectedChannel: 'cloud' | 'local' | '' = '';
        if (lab.ai.provider === 'local' && localAvailable) selectedChannel = 'local';
        else if (cloudAvailable) selectedChannel = 'cloud';
        else if (localAvailable) selectedChannel = 'local';

        const loreBudget: FormatLoreContextOptions = {
          maxCards: 5,
          maxTotalChars: selectedChannel === 'local' ? 360 : 600
        };

        // 1. 角色设定卡一致性策略：
        //    - 纯「随机摇梗」（fromRandomRoll === true 且用户未手动改主角/世界观）仅作当次临时上下文，
        //      跳过自动联网与入库，严禁污染角色设定卡库；
        //    - 只要用户主动指定或手动改写了非随机主角/世界观（如随机摇后手动改主角为「泉此方」），
        //      开启联网查设后真实写入并持久化到 this.loreCards；
        //    - 一致性铁律：仅当设定卡已真实落盘并在 this.loreCards 列表中可见时，才写入 lastAutoLoreCards 供横幅提示。
        const loreCards: LoreCard[] = [...resolveSelectedLoreCards(this.loreCards, config)];
        const persistedAutoLoreCards: LoreCard[] = [];
        const pushCard = (card: LoreCard | null) => {
          if (!card) return;
          const kwKey = card.keyword.trim().toLowerCase();
          if (loreCards.some((c) => c.id === card.id || c.keyword.trim().toLowerCase() === kwKey)) {
            return;
          }
          loreCards.push(card);
        };
        const keywords = config.fromRandomRoll === true
          ? []
          : [config.protagonist, config.worldview]
            .map((s) => String(s ?? '').trim())
            .filter((s) => s.length >= 2 && !isRandomSeedKeyword(s));
        const wsConfig: WebSearchConfig = {
          networkEnabled: lab.ai.network === true,
          webSearchEnabled: settings.webSearchEnabled === true,
          provider: settings.webSearchProvider,
          apiKey: settings.webSearchKey,
          endpoint: settings.webSearchEndpoint
        };
        const allowWeb = settings.aiFeatures.webSearchLore === true && canUseWebSearch(wsConfig);
        for (const keyword of keywords) {
          if (findLoreCardByKeyword(loreCards, keyword)) continue;
          const cached = findLoreCardByKeyword(this.loreCards, keyword);
          if (cached) {
            pushCard(cached);
            continue;
          }
          if (!allowWeb) continue;
          try {
            this.generatingStatus = `正在联网查设并收录「${keyword}」…`;
            const resolved = await resolveLoreWithCache({ keyword, cards: this.loreCards, config: wsConfig });
            if (resolved.card) {
              if (resolved.created) {
                const saved = this.upsertLoreCard({
                  id: resolved.card.id,
                  keyword: resolved.card.keyword,
                  summary: resolved.card.summary,
                  source: 'web'
                });
                const visibleInStore = saved
                  ? this.loreCards.find((c) => c.id === saved.id) ?? null
                  : null;
                if (visibleInStore) {
                  pushCard(visibleInStore);
                  if (!persistedAutoLoreCards.some((c) => c.id === visibleInStore.id)) {
                    persistedAutoLoreCards.push(visibleInStore);
                  }
                } else {
                  // 若落盘失败，仅作本次出题参考，绝不加入 lastAutoLoreCards 发出虚假收录提示
                  pushCard(resolved.card);
                }
              } else {
                pushCard(resolved.card);
              }
            }
          } catch {
            // 查设失败优雅降级，不阻断出题
          }
        }
        if (token !== examGenSeq) return { status: 'cancelled' };
        if (persistedAutoLoreCards.length > 0) this.lastAutoLoreCards = persistedAutoLoreCards;

        // 2. 防重黑名单与结构轮换
        const blacklist = settings.aiFeatures.examAntiRepeat
          ? extractRecentBlacklist(this.archive, 10)
          : undefined;
        const structure = pickNextStructure(blacklist?.structures ?? []);
        const embeddedWords = collectEmbeddedWords(config);

        // 3. 按题型构建 Prompt（统一经 formatLoreContextBlock 注入多卡与字数预算）
        let promptText = '';
        if (examType === 'cloze') {
          promptText = buildClozePrompt({
            config,
            blankCount: config.clozeBlankCount === 20 ? 20 : 10,
            structure,
            recentTitles: blacklist?.titles ?? [],
            targetWords: embeddedWords,
            loreCards,
            loreBudget
          });
        } else if (examType === 'new_type') {
          promptText = buildNewTypePrompt({
            config,
            subtype: config.newTypeSubtype === 'matching' ? 'matching' : 'headings',
            structure,
            recentTitles: blacklist?.titles ?? [],
            targetWords: embeddedWords,
            loreCards,
            loreBudget
          });
        } else if (examType === 'translation') {
          promptText = buildTranslationPrompt({
            config,
            blacklist,
            embeddedWords,
            loreCards,
            loreBudget
          });
        } else if (examType === 'writing') {
          promptText = buildWritingPrompt({
            config,
            blacklist,
            embeddedWords,
            loreCards,
            loreBudget
          });
        } else {
          promptText = buildReadingPartAPrompt({
            config,
            embeddedWords,
            blacklist,
            structure,
            loreCards,
            loreBudget
          });
        }
        this.generatingPromptText = promptText;

        // 4. 若无可用通道，交由外部 Prompt 导入兜底
        if (!selectedChannel) {
          return { status: 'need_import' };
        }

        const typeName = examType === 'cloze'
          ? '完形填空'
          : examType === 'new_type'
            ? '阅读新题型'
            : examType === 'translation'
              ? '英译汉段落'
              : examType === 'writing'
                ? (config.writingPart === 'small' ? '应用文小作文' : '图表大作文')
                : '英语二阅读';
        const useTwoStage = selectedChannel === 'cloud' && isTwoStageExamType(examType);
        const examMaxTokens = settings.resolvedCloudMaxTokens('exam');

        const parseSkeletonRecord = (raw: string): ReadingPassageRecord => {
          if (examType === 'cloze') {
            return parseClozeJson(raw, { config, structure: structure.label });
          }
          if (examType === 'new_type') {
            return parseNewTypeJson(raw, {
              config,
              structure: structure.label,
              subtype: config.newTypeSubtype === 'matching' ? 'matching' : 'headings'
            });
          }
          if (examType === 'translation') {
            return parseTranslationJson(raw, {
              topic: config.topic,
              structure: '英译汉 Part C',
              embeddedWords,
              customConfig: config
            });
          }
          if (examType === 'writing') {
            return parseWritingJson(raw, {
              topic: config.topic,
              structure: config.writingPart === 'small' ? '小作文 Part A' : '大作文 Part B',
              embeddedWords,
              customConfig: config,
              writingPart: config.writingPart
            });
          }
          return parseReadingJson(raw, {
            topic: config.topic,
            structure: structure.label,
            embeddedWords,
            customConfig: config,
            examType: 'reading_part_a'
          });
        };

        this.generatingChannel = selectedChannel;

        if (useTwoStage) {
          // ── 两段式流水线（阅读 / 完形 / 新题型）：1/2 命题构思 → 2/2 精译与解析 ──
          const stage1Prompt = buildExamStage1Prompt(examType, promptText);
          this.generatingStatus = `1/2 ${typeName}命题构思中（正文与设题）…`;
          this.lastGenMeta = {
            examType,
            promptText,
            stagePromptText: stage1Prompt,
            stage: 'stage1',
            config,
            structureLabel: structure.label,
            embeddedWords,
            channel: 'cloud'
          };

          const s1 = await runCloudExamWithAutoContinue({
            aiConfig: lab.ai,
            userPrompt: stage1Prompt,
            systemPrompt: EXAM_SYSTEM_PROMPT,
            maxTokens: examMaxTokens,
            stageLabel: `1/2 ${typeName}命题构思中`,
            isActive: () => token === examGenSeq,
            onStatus: (text) => {
              if (token === examGenSeq) this.generatingStatus = text;
            },
            onCharCount: (count) => {
              if (token === examGenSeq) this.generatingCharCount = count;
            }
          });
          if (s1.cancelled || token !== examGenSeq) return { status: 'cancelled' };

          if (!s1.ok && !s1.text.trim()) {
            this.generatingRawOutput = s1.text;
            this.generatingTruncated = false;
            const message = s1.truncated
              ? '模型思考耗尽长度上限且未输出正文 JSON，可在设置中提高输出上限（最高 65536）或点击「一键重试命题」。'
              : (s1.error || '第 1/2 步命题请求失败，可点击「一键重试命题」或「手动导入 JSON」。');
            this.generatingError = message;
            return { status: 'error', error: message };
          }

          let stage1Record: ReadingPassageRecord;
          try {
            stage1Record = parseSkeletonRecord(s1.text);
          } catch (parseErr) {
            const hasPartial = s1.text.trim().length > 0;
            const isTruncated = hasPartial && (s1.truncated || looksLikeTruncatedOutput(s1.text));
            this.generatingRawOutput = s1.text;
            this.generatingTruncated = isTruncated;
            const message = isTruncated
              ? '第 1/2 步输出仍因长度上限被截断（已自动续写 2 次），可点击「一键续写补全」继续生成或调高输出上限。'
              : (!hasPartial && s1.truncated)
                ? '模型思考过程耗尽了输出上限（未吐出正文 JSON），请提高输出上限（最高 65536）或点击「一键重试命题」。'
                : `第 1/2 步解析失败：${(parseErr as Error)?.message || 'JSON 格式不合规'}。可点击「一键重试命题」或手动导入。`;
            this.generatingError = message;
            return { status: 'error', error: message };
          }

          if (token !== examGenSeq) return { status: 'cancelled' };

          // ── Step 2：精译、定位证据句与逐项解析 ──
          const stage2Prompt = buildExamStage2EnrichPrompt(stage1Record);
          this.generatingStatus = `2/2 精译与解析生成中…`;
          this.generatingCharCount = 0;
          this.lastGenMeta = {
            examType,
            promptText,
            stagePromptText: stage2Prompt,
            stage: 'stage2',
            stage1Record,
            config,
            structureLabel: structure.label,
            embeddedWords,
            channel: 'cloud'
          };

          const s2 = await runCloudExamWithAutoContinue({
            aiConfig: lab.ai,
            userPrompt: stage2Prompt,
            systemPrompt: EXAM_SYSTEM_PROMPT,
            maxTokens: examMaxTokens,
            stageLabel: '2/2 精译与解析生成中',
            isActive: () => token === examGenSeq,
            onStatus: (text) => {
              if (token === examGenSeq) this.generatingStatus = text;
            },
            onCharCount: (count) => {
              if (token === examGenSeq) this.generatingCharCount = count;
            }
          });
          if (s2.cancelled || token !== examGenSeq) return { status: 'cancelled' };

          try {
            const finalRecord = mergeExamStage2Enrichment(stage1Record, s2.text);
            this.generatingRawOutput = '';
            this.generatingTruncated = false;
            this.lastGenMeta = null;
            this.addPassage(finalRecord);
            this.lastGeneratedId = finalRecord.id;
            this.unreadReadyCount += 1;
            return { status: 'done', record: finalRecord };
          } catch (parseErr) {
            const hasPartial = s2.text.trim().length > 0;
            const isTruncated = hasPartial && (s2.truncated || looksLikeTruncatedOutput(s2.text));
            this.generatingRawOutput = s2.text;
            this.generatingTruncated = isTruncated;
            const message = isTruncated
              ? '第 2/2 步精译解析被截断（已保留第 1 步正文与题目），可点击「一键续写补全」接着补完解析。'
              : `第 2/2 步精译解析失败：${(parseErr as Error)?.message || 'JSON 格式不合规'}。可点击「一键重试命题」或手动导入。`;
            this.generatingError = message;
            return { status: 'error', error: message };
          }
        }

        // ── 单步模式（英译汉 / 大小作文 / 本地离线模型） ──
        this.generatingStatus = selectedChannel === 'cloud'
          ? `云端正在后台命制${typeName}…`
          : `本地模型正在离线命制${typeName}…`;
        this.lastGenMeta = {
          examType,
          promptText,
          stagePromptText: promptText,
          stage: 'single',
          config,
          structureLabel: structure.label,
          embeddedWords,
          channel: selectedChannel
        };

        let rawOutput = '';
        let ok = false;
        let errMsg = '';
        let wasTruncated = false;

        if (selectedChannel === 'cloud') {
          const singleRes = await runCloudExamWithAutoContinue({
            aiConfig: lab.ai,
            userPrompt: promptText,
            systemPrompt: EXAM_SYSTEM_PROMPT,
            maxTokens: examMaxTokens,
            stageLabel: `云端正在后台命制${typeName}`,
            isActive: () => token === examGenSeq,
            onStatus: (text) => {
              if (token === examGenSeq) this.generatingStatus = text;
            },
            onCharCount: (count) => {
              if (token === examGenSeq) this.generatingCharCount = count;
            }
          });
          if (singleRes.cancelled || token !== examGenSeq) return { status: 'cancelled' };
          ok = singleRes.ok;
          rawOutput = singleRes.text;
          wasTruncated = singleRes.truncated;
          errMsg = singleRes.error;
        } else {
          const localPrompt = `${EXAM_SYSTEM_PROMPT}\n\n${promptText}`;
          const res = await runLocalExclusive(() =>
            localGenerateStream(
              localPrompt,
              (_piece, full) => {
                if (token !== examGenSeq) return;
                this.generatingCharCount = full.length;
              },
              { maxTokens: settings.resolvedLocalPredict }
            )
          );
          ok = res.ok;
          rawOutput = res.text;
          wasTruncated = res.truncated === true;
          errMsg = res.error || '';
        }

        if (token !== examGenSeq) return { status: 'cancelled' };

        if (!ok && !rawOutput.trim()) {
          this.generatingRawOutput = rawOutput;
          this.generatingTruncated = false;
          const message = wasTruncated
            ? '模型思考耗尽长度上限且未输出正文 JSON，可在设置中调高输出上限（最高 65536）或点击「一键重试命题」。'
            : (errMsg || '模型调用失败，可点击「一键重试命题」或「手动导入 JSON」兜底。');
          this.generatingError = message;
          return { status: 'error', error: message };
        }

        // 5. 按题型解析并落盘
        try {
          const record = parseSkeletonRecord(rawOutput);
          this.generatingRawOutput = '';
          this.generatingTruncated = false;
          this.lastGenMeta = null;
          this.addPassage(record);
          this.lastGeneratedId = record.id;
          this.unreadReadyCount += 1;
          return { status: 'done', record };
        } catch (parseErr) {
          const hasPartial = rawOutput.trim().length > 0;
          const isTruncated = hasPartial && (wasTruncated || looksLikeTruncatedOutput(rawOutput));
          this.generatingRawOutput = rawOutput;
          this.generatingTruncated = isTruncated;
          const message = isTruncated
            ? '输出因长度上限被截断（已自动续写 2 次），可点击「一键续写补全」（已保留已生成部分）。'
            : (wasTruncated && !hasPartial)
              ? '模型思考过程耗尽了输出上限（未吐出正文 JSON），请在设置中调高输出上限（最高 65536）或点击「一键重试命题」。'
              : `解析失败：${(parseErr as Error)?.message || 'JSON 格式不合规'}。可一键重试或手动导入。`;
          this.generatingError = message;
          return { status: 'error', error: message };
        }
      } catch (err) {
        if (token !== examGenSeq) return { status: 'cancelled' };
        const message = `生成异常：${(err as Error)?.message || '未知错误'}`;
        this.generatingError = message;
        return { status: 'error', error: message };
      } finally {
        if (token === examGenSeq) {
          this.generating = false;
          this.generatingChannel = '';
          this.generatingStatus = '';
        }
      }
    },
    /**
     * 后台独立截断续写管线：共用 examGenSeq，支持 cancelBackgroundGenerate()，
     * 离开 exam.vue 不中断，完成后同样写入 lastGeneratedId 与 unreadReadyCount。
     */
    async continueBackgroundGenerate(): Promise<{
      status: 'done' | 'need_import' | 'cancelled' | 'error';
      record?: ReadingPassageRecord;
      error?: string;
    }> {
      if (this.generating) {
        return { status: 'error', error: '当前正在后台出题中，请稍候。' };
      }
      if (!this.generatingRawOutput.trim() || !this.lastGenMeta) {
        return { status: 'error', error: '没有可续写的截断上下文。' };
      }
      if (!this.loaded) this.init();
      const settings = useSettingsStore();
      const lab = useLabStore();
      lab.init();

      const ctx = this.lastGenMeta;
      const baseRaw = this.generatingRawOutput;
      const cloudAvailable = lab.cloudReady && lab.ai.network === true;
      const localAvailable = lab.localLoaded;

      let selectedChannel: 'cloud' | 'local' | '' = '';
      if (ctx.channel === 'cloud' && cloudAvailable) selectedChannel = 'cloud';
      else if (ctx.channel === 'local' && localAvailable) selectedChannel = 'local';
      else if (cloudAvailable) selectedChannel = 'cloud';
      else if (localAvailable) selectedChannel = 'local';

      if (!selectedChannel) {
        return { status: 'need_import' };
      }

      const token = ++examGenSeq;
      const continuePrompt = buildContinuePrompt(baseRaw);
      this.generating = true;
      this.generatingError = '';
      this.generatingChannel = selectedChannel;
      this.generatingCharCount = baseRaw.length;
      this.generatingStatus = selectedChannel === 'cloud' ? '云端正在后台续写补全…' : '本地正在后台续写补全…';

      try {
        const activePrompt = ctx.stagePromptText || ctx.promptText;
        let merged = baseRaw;
        let ok = false;
        let errMsg = '';
        if (selectedChannel === 'cloud') {
          const contRes = await runCloudExamWithAutoContinue({
            aiConfig: lab.ai,
            userPrompt: activePrompt,
            systemPrompt: EXAM_SYSTEM_PROMPT,
            maxTokens: settings.resolvedCloudMaxTokens('exam'),
            stageLabel: ctx.stage === 'stage2' ? '2/2 精译与解析续写中' : '云端正在后台续写补全',
            initialAccumulated: baseRaw,
            isActive: () => token === examGenSeq,
            onStatus: (text) => {
              if (token === examGenSeq) this.generatingStatus = text;
            },
            onCharCount: (count) => {
              if (token === examGenSeq) this.generatingCharCount = count;
            }
          });
          if (contRes.cancelled || token !== examGenSeq) return { status: 'cancelled' };
          ok = contRes.ok;
          merged = contRes.text;
          errMsg = contRes.error;
        } else {
          const localPrompt = `${EXAM_SYSTEM_PROMPT}\n\n${activePrompt}\n\n已生成：\n${baseRaw}\n\n${continuePrompt}`;
          const res = await runLocalExclusive(() =>
            localGenerateStream(
              localPrompt,
              (_piece, full) => {
                if (token !== examGenSeq) return;
                this.generatingCharCount = baseRaw.length + full.length;
              },
              { maxTokens: settings.resolvedLocalPredict }
            )
          );
          ok = res.ok;
          merged = baseRaw + res.text;
          errMsg = res.error || '';
        }

        if (token !== examGenSeq) return { status: 'cancelled' };

        if (!ok && merged === baseRaw) {
          const message = errMsg || '续写失败，可重试或手动导入 JSON。';
          this.generatingError = message;
          return { status: 'error', error: message };
        }

        this.generatingRawOutput = merged;
        try {
          if (ctx.stage === 'stage2' && ctx.stage1Record) {
            const finalRecord = mergeExamStage2Enrichment(ctx.stage1Record, merged);
            this.generatingRawOutput = '';
            this.generatingTruncated = false;
            this.lastGenMeta = null;
            this.addPassage(finalRecord);
            this.lastGeneratedId = finalRecord.id;
            this.unreadReadyCount += 1;
            return { status: 'done', record: finalRecord };
          }

          const parsedRecord = ctx.examType === 'cloze'
            ? parseClozeJson(merged, { config: ctx.config, structure: ctx.structureLabel })
            : ctx.examType === 'new_type'
              ? parseNewTypeJson(merged, {
                config: ctx.config,
                structure: ctx.structureLabel,
                subtype: ctx.config.newTypeSubtype
              })
              : ctx.examType === 'translation'
                ? parseTranslationJson(merged, {
                  topic: ctx.config.topic,
                  structure: '英译汉 Part C',
                  embeddedWords: ctx.embeddedWords,
                  customConfig: ctx.config
                })
                : ctx.examType === 'writing'
                  ? parseWritingJson(merged, {
                    topic: ctx.config.topic,
                    structure: ctx.config.writingPart === 'small' ? '小作文 Part A' : '大作文 Part B',
                    embeddedWords: ctx.embeddedWords,
                    customConfig: ctx.config,
                    writingPart: ctx.config.writingPart
                  })
                  : parseReadingJson(merged, {
                    topic: ctx.config.topic,
                    structure: ctx.structureLabel,
                    embeddedWords: ctx.embeddedWords,
                    customConfig: ctx.config,
                    examType: 'reading_part_a'
                  });

          // 若续写完成的是 stage1，则无缝接力执行 stage2（2/2 精译与解析）
          if (ctx.stage === 'stage1' && selectedChannel === 'cloud' && isTwoStageExamType(ctx.examType)) {
            const stage2Prompt = buildExamStage2EnrichPrompt(parsedRecord);
            this.generatingStatus = '2/2 精译与解析生成中…';
            this.generatingCharCount = 0;
            this.lastGenMeta = {
              ...ctx,
              stage: 'stage2',
              stagePromptText: stage2Prompt,
              stage1Record: parsedRecord
            };
            const s2 = await runCloudExamWithAutoContinue({
              aiConfig: lab.ai,
              userPrompt: stage2Prompt,
              systemPrompt: EXAM_SYSTEM_PROMPT,
              maxTokens: settings.resolvedCloudMaxTokens('exam'),
              stageLabel: '2/2 精译与解析生成中',
              isActive: () => token === examGenSeq,
              onStatus: (text) => {
                if (token === examGenSeq) this.generatingStatus = text;
              },
              onCharCount: (count) => {
                if (token === examGenSeq) this.generatingCharCount = count;
              }
            });
            if (s2.cancelled || token !== examGenSeq) return { status: 'cancelled' };
            try {
              const enriched = mergeExamStage2Enrichment(parsedRecord, s2.text);
              this.generatingRawOutput = '';
              this.generatingTruncated = false;
              this.lastGenMeta = null;
              this.addPassage(enriched);
              this.lastGeneratedId = enriched.id;
              this.unreadReadyCount += 1;
              return { status: 'done', record: enriched };
            } catch (s2Err) {
              this.generatingRawOutput = s2.text;
              this.generatingTruncated = s2.text.trim().length > 0;
              const message = `第 2/2 步精译解析未完成：${(s2Err as Error)?.message || 'JSON 格式不合规'}。可点击「一键续写补全」继续。`;
              this.generatingError = message;
              return { status: 'error', error: message };
            }
          }

          this.generatingRawOutput = '';
          this.generatingTruncated = false;
          this.lastGenMeta = null;
          this.addPassage(parsedRecord);
          this.lastGeneratedId = parsedRecord.id;
          this.unreadReadyCount += 1;
          return { status: 'done', record: parsedRecord };
        } catch (parseErr) {
          this.generatingTruncated = true;
          const message = `续写后解析仍失败：${(parseErr as Error)?.message || 'JSON 格式不合规'}。可继续续写或手动导入 JSON。`;
          this.generatingError = message;
          return { status: 'error', error: message };
        }
      } catch (err) {
        if (token !== examGenSeq) return { status: 'cancelled' };
        const message = `续写异常：${(err as Error)?.message || '未知错误'}`;
        this.generatingError = message;
        return { status: 'error', error: message };
      } finally {
        if (token === examGenSeq) {
          this.generating = false;
          this.generatingChannel = '';
          this.generatingStatus = '';
        }
      }
    }
  }
});
