/**
 * 180 分钟整卷计时模考与套卷管理 Store（v6.6）
 * - 管理内置标准套卷 + 智能拼卷 + 自定义 JSON 套卷
 * - 实时草稿持久化与断点续考（每步作答、高亮、插旗、文本输入、分题型计时自动落盘）
 * - 双轨判分：客观 60 分交卷秒判 + 主观 40 分 AI 精批（复用现有云端/本地配置）与离线自评兜底
 * - 一键同步客观错题至既有错题本（examArchive → 错题本「阅读错题」频道）
 */

import { defineStore } from 'pinia';
import { BUILTIN_MOCK_PAPERS, getDefaultBuiltinMockPaper } from '@/data/mockExamPapers';
import { useExamStore } from '@/stores/exam';
import { useLabStore } from '@/stores/lab';
import { useProgressStore } from '@/stores/progress';
import { useSettingsStore } from '@/stores/settings';
import { streamChat } from '@/utils/cloudStream';
import { EXAM_ANTI_THINKING_DUP_RULE, type SubjectiveGradeReport } from '@/utils/examStudio';
import {
  buildTranslationGradePrompt,
  parseSubjectiveGradeJson
} from '@/utils/examPlugins/translation';
import {
  buildWritingGradePrompt,
  collectLearnedVocabSample
} from '@/utils/examPlugins/writing';
import { generate as localGenerate, runLocalExclusive } from '@/utils/localModel';
import {
  MOCK_TOTAL_SECONDS,
  assembleSmartMockPaper,
  buildAttemptFromDraft,
  buildTempPassageForSubjectiveGrade,
  buildWrongPassagesForExamArchive,
  computeAttemptTotals,
  computePaperStats,
  createEmptySectionSeconds,
  inspectWorkshopCoverage,
  parseMockExamPaperJson,
  roundHalf,
  type MockExamAttemptRecord,
  type MockExamDraft,
  type MockExamMode,
  type MockExamPaper,
  type MockPaperStats,
  type MockSectionId,
  type MockSubjectiveKey,
  type MockWorkshopCoverage
} from '@/utils/mockExam';
import {
  CUSTOM_MOCK_PAPERS_LIMIT,
  MOCK_RECORDS_LIMIT,
  getCustomMockPapers,
  getMockExamDraft,
  getMockExamRecords,
  saveCustomMockPapers,
  saveMockExamDraft,
  saveMockExamRecords
} from '@/utils/storage';

const MOCK_GRADE_SYSTEM_PROMPT = `你是考研英语（二）资深阅卷与精批导师。请严格遵循英语二官方五档评分标准，仅输出一个合法 JSON 对象，不要包含 markdown 代码围栏或任何多余寒暄。${EXAM_ANTI_THINKING_DUP_RULE}`;

export const useMockExamStore = defineStore('mockExam', {
  state: () => ({
    records: [] as MockExamAttemptRecord[],
    customPapers: [] as MockExamPaper[],
    draft: null as MockExamDraft | null,
    loaded: false,
    /** 当前正在 AI 批改的主观题 key（或 'all' 表示一键全批） */
    gradingAttemptId: '',
    gradingTarget: '' as '' | MockSubjectiveKey | 'all',
    gradingStatus: '',
    gradingError: ''
  }),
  getters: {
    allPapers(state): MockExamPaper[] {
      return [...BUILTIN_MOCK_PAPERS, ...state.customPapers];
    },
    hasActiveDraft(state): boolean {
      return state.draft !== null;
    },
    totalAttempts(state): number {
      return state.records.length;
    },
    overallBestScore(state): number | null {
      if (state.records.length === 0) return null;
      let best = state.records[0].totalScore;
      for (const r of state.records) {
        if (r.totalScore > best) best = r.totalScore;
      }
      return roundHalf(best);
    },
    latestAttempt(state): MockExamAttemptRecord | null {
      return state.records[0] ?? null;
    },
    getPaperById(): (paperId: string) => MockExamPaper | null {
      return (paperId: string) => {
        const clean = String(paperId ?? '').trim();
        if (!clean) return null;
        return this.allPapers.find((p) => p.id === clean) ?? null;
      };
    },
    statsOfPaper(state): (paperId: string) => MockPaperStats {
      return (paperId: string) => computePaperStats(paperId, state.records);
    },
    workshopCoverage(): MockWorkshopCoverage {
      const exam = useExamStore();
      if (!exam.loaded) exam.init();
      return inspectWorkshopCoverage(exam.archive);
    }
  },
  actions: {
    init() {
      if (this.loaded) return;
      this.reload();
    },
    reload() {
      this.records = getMockExamRecords();
      this.customPapers = getCustomMockPapers();
      this.draft = getMockExamDraft();
      this.loaded = true;
    },
    _persistRecords() {
      const trimmed = this.records.slice(0, MOCK_RECORDS_LIMIT);
      this.records = trimmed;
      saveMockExamRecords(trimmed);
    },
    _persistCustomPapers() {
      const trimmed = this.customPapers.slice(0, CUSTOM_MOCK_PAPERS_LIMIT);
      this.customPapers = trimmed;
      saveCustomMockPapers(trimmed);
    },
    _persistDraft() {
      saveMockExamDraft(this.draft);
    },

    /* ── 套卷管理：智能拼卷 / 自定义导入 / 删除 ── */
    createSmartAssembledPaper(title?: string): MockExamPaper {
      if (!this.loaded) this.init();
      const exam = useExamStore();
      if (!exam.loaded) exam.init();
      const fallback = getDefaultBuiltinMockPaper();
      const paper = assembleSmartMockPaper(exam.archive, fallback, { title });
      this.customPapers = [paper, ...this.customPapers].slice(0, CUSTOM_MOCK_PAPERS_LIMIT);
      this._persistCustomPapers();
      return paper;
    },
    importCustomPaperJson(rawJson: string): MockExamPaper {
      if (!this.loaded) this.init();
      const paper = parseMockExamPaperJson(rawJson);
      const next = [paper, ...this.customPapers.filter((p) => p.id !== paper.id)].slice(
        0,
        CUSTOM_MOCK_PAPERS_LIMIT
      );
      this.customPapers = next;
      this._persistCustomPapers();
      return paper;
    },
    deleteCustomPaper(paperId: string) {
      this.customPapers = this.customPapers.filter((p) => p.id !== paperId);
      this._persistCustomPapers();
      if (this.draft?.paperId === paperId) {
        this.discardDraft();
      }
    },

    /* ── 180 分钟考场草稿生命周期与实时落盘 ── */
    startNewExam(paperId: string, mode: MockExamMode = 'strict'): MockExamDraft | null {
      if (!this.loaded) this.init();
      const paper = this.getPaperById(paperId);
      if (!paper) return null;
      const now = Date.now();
      const draft: MockExamDraft = {
        draftId: `draft_${now}_${Math.random().toString(36).slice(2, 6)}`,
        paperId: paper.id,
        paperTitle: paper.title,
        mode,
        startedAt: now,
        updatedAt: now,
        totalSeconds: MOCK_TOTAL_SECONDS,
        remainingSeconds: MOCK_TOTAL_SECONDS,
        paused: false,
        activeSection: 'cloze',
        activeReadingIndex: 0,
        sectionSeconds: createEmptySectionSeconds(),
        objectiveAnswers: {},
        flaggedIds: [],
        highlights: [],
        subjectiveDrafts: {
          translation: '',
          writingSmall: '',
          writingBig: ''
        }
      };
      this.draft = draft;
      this._persistDraft();
      return draft;
    },
    discardDraft() {
      this.draft = null;
      this._persistDraft();
    },
    /** 推进考场计时（同时扣减总倒计时并累加当前所处题型耗时） */
    tickTimer(deltaSeconds: number, options?: { persist?: boolean }): boolean {
      const d = this.draft;
      if (!d || d.paused || d.remainingSeconds <= 0) return false;
      const dt = Math.max(0, Math.min(d.remainingSeconds, Math.floor(deltaSeconds)));
      if (dt <= 0) return false;
      d.remainingSeconds = Math.max(0, d.remainingSeconds - dt);
      d.sectionSeconds[d.activeSection] = (d.sectionSeconds[d.activeSection] || 0) + dt;
      d.updatedAt = Date.now();
      if (options?.persist) {
        this._persistDraft();
      }
      return d.remainingSeconds === 0;
    },
    flushDraft() {
      if (!this.draft) return;
      this.draft.updatedAt = Date.now();
      this._persistDraft();
    },
    setPaused(paused: boolean) {
      if (!this.draft) return;
      if (this.draft.mode === 'strict' && paused) return;
      this.draft.paused = paused;
      this.draft.updatedAt = Date.now();
      this._persistDraft();
    },
    markWarned15Min() {
      if (!this.draft || this.draft.warned15Min) return;
      this.draft.warned15Min = true;
      this._persistDraft();
    },
    setActiveSection(section: MockSectionId, readingIndex?: number) {
      if (!this.draft) return;
      this.draft.activeSection = section;
      if (section === 'readingA' && typeof readingIndex === 'number' && readingIndex >= 0 && readingIndex <= 3) {
        this.draft.activeReadingIndex = readingIndex;
      }
      this.draft.updatedAt = Date.now();
      this._persistDraft();
    },
    setActiveReadingIndex(index: number) {
      if (!this.draft) return;
      if (index < 0 || index > 3) return;
      this.draft.activeReadingIndex = index;
      this.draft.updatedAt = Date.now();
      this._persistDraft();
    },
    setObjectiveAnswer(questionId: string, optionIndex: number | null) {
      if (!this.draft) return;
      const next = { ...this.draft.objectiveAnswers };
      if (optionIndex === null) {
        delete next[questionId];
      } else {
        next[questionId] = optionIndex;
      }
      this.draft.objectiveAnswers = next;
      this.draft.updatedAt = Date.now();
      this._persistDraft();
    },
    toggleFlag(id: string): boolean {
      if (!this.draft) return false;
      const idx = this.draft.flaggedIds.indexOf(id);
      const next = [...this.draft.flaggedIds];
      let flagged = false;
      if (idx >= 0) {
        next.splice(idx, 1);
      } else {
        next.push(id);
        flagged = true;
      }
      this.draft.flaggedIds = next;
      this.draft.updatedAt = Date.now();
      this._persistDraft();
      return flagged;
    },
    toggleHighlight(highlightKey: string): boolean {
      if (!this.draft) return false;
      const idx = this.draft.highlights.indexOf(highlightKey);
      const next = [...this.draft.highlights];
      let active = false;
      if (idx >= 0) {
        next.splice(idx, 1);
      } else {
        next.push(highlightKey);
        active = true;
      }
      this.draft.highlights = next;
      this.draft.updatedAt = Date.now();
      this._persistDraft();
      return active;
    },
    updateSubjectiveDraft(key: MockSubjectiveKey, text: string, options?: { persist?: boolean }) {
      if (!this.draft) return;
      this.draft.subjectiveDrafts = {
        ...this.draft.subjectiveDrafts,
        [key]: String(text ?? '').slice(0, 8000)
      };
      this.draft.updatedAt = Date.now();
      if (options?.persist !== false) {
        this._persistDraft();
      }
    },

    /* ── 交卷判分（客观 60 分秒判 + 清空草稿） ── */
    submitCurrentDraft(): MockExamAttemptRecord | null {
      if (!this.draft) return null;
      const paper = this.getPaperById(this.draft.paperId) ?? getDefaultBuiltinMockPaper();
      const attempt = buildAttemptFromDraft(paper, this.draft, Date.now());
      this.records = [attempt, ...this.records].slice(0, MOCK_RECORDS_LIMIT);
      this._persistRecords();
      this.draft = null;
      this._persistDraft();
      return attempt;
    },

    deleteAttempt(attemptId: string) {
      this.records = this.records.filter((r) => r.id !== attemptId);
      this._persistRecords();
    },

    /* ── 主观题双轨判分：离线手动自评 + AI 官方五档精批 ── */
    saveManualSubjectiveScore(
      attemptId: string,
      key: MockSubjectiveKey,
      score: number,
      selfNote?: string
    ): MockExamAttemptRecord | null {
      const idx = this.records.findIndex((r) => r.id === attemptId);
      if (idx < 0) return null;
      const target = this.records[idx];
      const maxScore = key === 'writingSmall' ? 10 : 15;
      const clamped = Math.max(0, Math.min(maxScore, roundHalf(Number(score) || 0)));
      const bandLabel = computeManualBandLabel(clamped, maxScore);
      const nextEvals = {
        ...target.subjectiveEvals,
        [key]: {
          ...target.subjectiveEvals[key],
          score: clamped,
          maxScore,
          mode: 'manual' as const,
          bandLabel: `自评 · ${bandLabel}`,
          selfNote: typeof selfNote === 'string' ? selfNote.trim().slice(0, 600) : target.subjectiveEvals[key].selfNote,
          gradedAt: Date.now()
        }
      };
      const totals = computeAttemptTotals(target.objectiveScore, nextEvals);
      const updated: MockExamAttemptRecord = {
        ...target,
        subjectiveEvals: nextEvals,
        totalScore: totals.totalScore,
        subjectiveFullyGraded: totals.subjectiveFullyGraded
      };
      const nextList = [...this.records];
      nextList[idx] = updated;
      this.records = nextList;
      this._persistRecords();
      return updated;
    },

    dismissGradingError() {
      this.gradingError = '';
    },

    async gradeSubjectiveWithAi(
      attemptId: string,
      key: MockSubjectiveKey
    ): Promise<{ ok: boolean; report?: SubjectiveGradeReport; error?: string }> {
      if (this.gradingTarget) {
        return { ok: false, error: '当前已有批改任务在进行中，请稍候。' };
      }
      const attempt = this.records.find((r) => r.id === attemptId);
      if (!attempt) return { ok: false, error: '未找到对应的模考记录。' };
      const paper = attempt.paperSnapshot ?? this.getPaperById(attempt.paperId);
      if (!paper) return { ok: false, error: '未找到套卷原题数据，无法发起批改。' };

      const draftText = (attempt.subjectiveDrafts[key] || '').trim();
      if (!draftText) {
        const label = key === 'translation' ? '英译汉' : key === 'writingSmall' ? '小作文' : '大作文';
        const msg = `${label}交卷时未填写作答内容，建议直接按 0 分自评并对照范文复盘。`;
        this.gradingError = msg;
        return { ok: false, error: msg };
      }

      const lab = useLabStore();
      const settings = useSettingsStore();
      const progress = useProgressStore();
      lab.init();
      if (!progress.loaded) progress.init();

      const hasCloud = lab.cloudReady && lab.ai.network === true;
      const hasLocal = lab.localLoaded;
      if (!hasCloud && !hasLocal) {
        const msg = '尚未配置可用 AI 引擎：请先开启联网并配置云端 API Key（或加载本地模型），也可直接使用下方的「离线手动自评」对照范文打分。';
        this.gradingError = msg;
        return { ok: false, error: msg };
      }

      const maxScore = key === 'writingSmall' ? 10 : 15;
      const tempPassage = buildTempPassageForSubjectiveGrade(paper, key, draftText);
      const learnedSample = collectLearnedVocabSample(progress, 48);
      const userPrompt = key === 'translation'
        ? buildTranslationGradePrompt({
          passage: tempPassage,
          userDraft: draftText,
          isHandwritten: false,
          learnedWordsSample: learnedSample
        })
        : buildWritingGradePrompt({
          passage: tempPassage,
          userDraft: draftText,
          isHandwritten: false,
          learnedWordsSample: learnedSample
        });

      const labelMap: Record<MockSubjectiveKey, string> = {
        translation: '英译汉（15分）',
        writingSmall: '小作文（10分）',
        writingBig: '图表大作文（15分）'
      };

      this.gradingAttemptId = attemptId;
      this.gradingTarget = key;
      this.gradingError = '';
      this.gradingStatus = `正在调用 AI 精批${labelMap[key]}…`;

      try {
        let replyText = '';
        if (hasCloud) {
          const maxTokens = Math.max(2048, settings.resolvedCloudMaxTokens('exam'));
          const res = await streamChat(
            lab.ai,
            [{ role: 'user', content: userPrompt, at: Date.now() }],
            MOCK_GRADE_SYSTEM_PROMPT,
            (_piece, full) => {
              this.gradingStatus = `AI 正在精批${labelMap[key]}（已生成 ${full.length} 字）…`;
            },
            { maxTokens, timeoutMs: 120000 }
          );
          if (!res.ok || !res.text.trim()) {
            const msg = res.error || '云端 AI 批改未返回有效结果，请检查网络或配置后重试。';
            lab.markAiFail(msg);
            this.gradingError = msg;
            return { ok: false, error: msg };
          }
          lab.markAiOk();
          replyText = res.text;
        } else {
          const prompt = `${MOCK_GRADE_SYSTEM_PROMPT}\n\n${userPrompt}\n\n请只输出 JSON：`;
          const res = await runLocalExclusive(() => localGenerate(prompt));
          if (!res.ok || !res.text.trim()) {
            const msg = res.error || '本地模型批改失败，请稍后重试或改用手动自评。';
            this.gradingError = msg;
            return { ok: false, error: msg };
          }
          replyText = res.text;
        }

        const fallbackRef = key === 'translation'
          ? paper.translation.referenceTranslation
          : key === 'writingSmall'
            ? paper.writingSmall.referenceEssay
            : paper.writingBig.referenceEssay;

        const report = parseSubjectiveGradeJson(replyText, {
          maxScore,
          isHandwritten: false,
          fallbackReference: fallbackRef
        });

        this._applyAiGradeResult(attemptId, key, report);
        return { ok: true, report };
      } catch (err) {
        const msg = (err as Error)?.message || 'AI 批改解析失败，可重试或改用离线自评。';
        this.gradingError = msg;
        return { ok: false, error: msg };
      } finally {
        this.gradingAttemptId = '';
        this.gradingTarget = '';
        this.gradingStatus = '';
      }
    },

    async gradeAllSubjectiveWithAi(attemptId: string): Promise<{ gradedCount: number; skippedEmpty: number; errors: string[] }> {
      const attempt = this.records.find((r) => r.id === attemptId);
      if (!attempt) return { gradedCount: 0, skippedEmpty: 0, errors: ['未找到对应模考记录'] };

      const keys: MockSubjectiveKey[] = ['translation', 'writingSmall', 'writingBig'];
      let gradedCount = 0;
      let skippedEmpty = 0;
      const errors: string[] = [];

      for (const key of keys) {
        const currentAttempt = this.records.find((r) => r.id === attemptId);
        if (!currentAttempt) break;
        const text = (currentAttempt.subjectiveDrafts[key] || '').trim();
        if (!text) {
          skippedEmpty += 1;
          // 未作答项自动记 0 分以便快速算齐总分
          if (currentAttempt.subjectiveEvals[key].mode === 'ungraded') {
            this.saveManualSubjectiveScore(attemptId, key, 0, '考场未作答，自动记 0 分');
          }
          continue;
        }
        const res = await this.gradeSubjectiveWithAi(attemptId, key);
        if (res.ok) {
          gradedCount += 1;
        } else if (res.error) {
          errors.push(res.error);
          // 若未配置 AI 引擎则直接中断，不再重复报错 3 次
          if (res.error.includes('尚未配置可用 AI 引擎')) break;
        }
      }

      return { gradedCount, skippedEmpty, errors };
    },

    _applyAiGradeResult(attemptId: string, key: MockSubjectiveKey, report: SubjectiveGradeReport) {
      const idx = this.records.findIndex((r) => r.id === attemptId);
      if (idx < 0) return;
      const target = this.records[idx];
      const nextEvals = {
        ...target.subjectiveEvals,
        [key]: {
          score: report.score,
          maxScore: report.maxScore,
          mode: 'ai' as const,
          bandLabel: report.bandLabel,
          aiReport: report,
          gradedAt: report.gradedAt || Date.now()
        }
      };
      const totals = computeAttemptTotals(target.objectiveScore, nextEvals);
      const updated: MockExamAttemptRecord = {
        ...target,
        subjectiveEvals: nextEvals,
        totalScore: totals.totalScore,
        subjectiveFullyGraded: totals.subjectiveFullyGraded
      };
      const nextList = [...this.records];
      nextList[idx] = updated;
      this.records = nextList;
      this._persistRecords();
    },

    /* ── 错题闭环：一键同步客观错题到既有错题本（examArchive → 错题本→阅读错题） ── */
    syncWrongQuestionsToMistakeBook(attemptId: string): { syncedCount: number; passageCount: number } {
      const idx = this.records.findIndex((r) => r.id === attemptId);
      if (idx < 0) return { syncedCount: 0, passageCount: 0 };
      const attempt = this.records[idx];
      const paper = attempt.paperSnapshot ?? this.getPaperById(attempt.paperId);
      if (!paper) return { syncedCount: 0, passageCount: 0 };

      const { passages, syncedWrongCount } = buildWrongPassagesForExamArchive(attempt, paper);
      if (passages.length === 0) {
        return { syncedCount: 0, passageCount: 0 };
      }

      const examStore = useExamStore();
      if (!examStore.loaded) examStore.init();

      // 按确定性 id 去重更新，多次点击幂等不重复堆积
      const incomingIds = new Set(passages.map((p) => p.id));
      const kept = examStore.archive.filter((existing) => !incomingIds.has(existing.id));
      examStore._saveArchive([...passages, ...kept]);

      const nextRecords = [...this.records];
      nextRecords[idx] = {
        ...attempt,
        mistakesSyncedAt: Date.now()
      };
      this.records = nextRecords;
      this._persistRecords();

      return { syncedCount: syncedWrongCount, passageCount: passages.length };
    }
  }
});

function computeManualBandLabel(score: number, maxScore: number): string {
  if (maxScore <= 10) {
    if (score >= 9) return '第一档 9–10分';
    if (score >= 7) return '第二档 7–8分';
    if (score >= 5) return '第三档 5–6分';
    if (score >= 3) return '第四档 3–4分';
    return '第五档 0–2分';
  }
  if (score >= 13) return '第一档 13–15分';
  if (score >= 10) return '第二档 10–12分';
  if (score >= 7) return '第三档 7–9分';
  if (score >= 4) return '第四档 4–6分';
  return '第五档 0–3分';
}
