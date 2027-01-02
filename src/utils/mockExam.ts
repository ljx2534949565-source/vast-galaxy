/**
 * 考研英语（二）180 分钟整卷计时模考引擎（v6.6）
 * - 严格对齐英语二 100 分制：完形 20×0.5=10、阅读A 4篇 20×2=40、新题型 5×2=10、翻译 15、小作文 10、图表大作文 15
 * - 分题型计时基准（15/70/15/25/15/35 + 5m 机动检查 = 180m）与考场节奏诊断
 * - 智能拼卷（自动复用「英语二真题工坊」存档，不足自动用内置高质量题补齐）
 * - 自定义 JSON 整卷导入解析与模板说明
 * - 客观错题同步转换至既有错题本（examArchive / 错题本→阅读错题）
 */

import type {
  OptionBankItem,
  ReadingPassageRecord,
  ReadingQuestion,
  ReadingQuestionType,
  SubjectiveGradeReport,
  TranslationPromptSpec,
  WritingChartSpec,
  WritingPromptSpec
} from '@/utils/examStudio';
import { sanitizeWritingChartSpec } from '@/utils/examStudio';
import { extractResilientJsonObject } from '@/utils/examPlugins/translation';

export type MockSectionId =
  | 'cloze'
  | 'readingA'
  | 'newType'
  | 'translation'
  | 'writingSmall'
  | 'writingBig';

export type MockExamMode = 'strict' | 'practice';
export type MockPaperSource = 'builtin' | 'assembled' | 'custom';
export type MockSubjectiveKey = 'translation' | 'writingSmall' | 'writingBig';

export const MOCK_TOTAL_SECONDS = 180 * 60; // 10800s = 180 分钟
export const MOCK_BUFFER_SECONDS = 5 * 60; // 5 分钟机动检查

export interface MockSectionMeta {
  id: MockSectionId;
  label: string;
  shortLabel: string;
  partLabel: string;
  maxScore: number;
  questionCount: number;
  /** 考研英语二黄金建议耗时（分钟） */
  recommendedMinutes: number;
  /** 黄金建议耗时（秒） */
  recommendedSeconds: number;
  isObjective: boolean;
}

export const MOCK_SECTIONS: ReadonlyArray<MockSectionMeta> = [
  {
    id: 'cloze',
    label: '英语知识运用（完形）',
    shortLabel: '完形',
    partLabel: 'Section I · 20题×0.5分',
    maxScore: 10,
    questionCount: 20,
    recommendedMinutes: 15,
    recommendedSeconds: 15 * 60,
    isObjective: true
  },
  {
    id: 'readingA',
    label: '阅读理解 Part A',
    shortLabel: '阅读A',
    partLabel: 'Section II Part A · 4篇20题×2分',
    maxScore: 40,
    questionCount: 20,
    recommendedMinutes: 70,
    recommendedSeconds: 70 * 60,
    isObjective: true
  },
  {
    id: 'newType',
    label: '阅读新题型 Part B',
    shortLabel: '新题型',
    partLabel: 'Section II Part B · 5题×2分',
    maxScore: 10,
    questionCount: 5,
    recommendedMinutes: 15,
    recommendedSeconds: 15 * 60,
    isObjective: true
  },
  {
    id: 'translation',
    label: '英译汉（Part C）',
    shortLabel: '翻译',
    partLabel: 'Section III · 1篇15分',
    maxScore: 15,
    questionCount: 1,
    recommendedMinutes: 25,
    recommendedSeconds: 25 * 60,
    isObjective: false
  },
  {
    id: 'writingSmall',
    label: '小作文（应用文）',
    shortLabel: '小作文',
    partLabel: 'Section IV Part A · 10分',
    maxScore: 10,
    questionCount: 1,
    recommendedMinutes: 15,
    recommendedSeconds: 15 * 60,
    isObjective: false
  },
  {
    id: 'writingBig',
    label: '大作文（图表作文）',
    shortLabel: '大作文',
    partLabel: 'Section IV Part B · 15分',
    maxScore: 15,
    questionCount: 1,
    recommendedMinutes: 35,
    recommendedSeconds: 35 * 60,
    isObjective: false
  }
];

export const MOCK_SECTION_MAP: Readonly<Record<MockSectionId, MockSectionMeta>> = {
  cloze: MOCK_SECTIONS[0],
  readingA: MOCK_SECTIONS[1],
  newType: MOCK_SECTIONS[2],
  translation: MOCK_SECTIONS[3],
  writingSmall: MOCK_SECTIONS[4],
  writingBig: MOCK_SECTIONS[5]
};

export interface MockObjectiveQuestion {
  /** 整卷唯一题号 ID：如 cloze_1..20, r1_1..r4_5, nt_1..5 */
  id: string;
  /** 卷面题号（1..45） */
  number: number;
  type: ReadingQuestionType;
  stem: string;
  options: string[];
  questionTranslation?: string;
  optionTranslations?: string[];
  answer: number;
  evidenceParagraph: number;
  evidenceSentence: string;
  explanation: string;
}

export interface MockClozeSection {
  title: string;
  topic: string;
  directions?: string;
  paragraphs: string[];
  translations: string[];
  questions: MockObjectiveQuestion[]; // 20题 × 0.5分 = 10分
}

export interface MockReadingPassage {
  id: string;
  label: string; // Text 1 .. Text 4
  title: string;
  topic: string;
  paragraphs: string[];
  translations: string[];
  questions: MockObjectiveQuestion[]; // 每篇 5 题 × 2分 = 10分
}

export interface MockNewTypeSection {
  title: string;
  topic: string;
  subtype: 'headings' | 'matching';
  directions: string;
  paragraphs: string[];
  translations: string[];
  optionBank: OptionBankItem[]; // A-G 7 选项
  questions: MockObjectiveQuestion[]; // 5 题 × 2分 = 10分
}

export interface MockTranslationSection {
  title: string;
  topic?: string;
  directions: string;
  sourceParagraph: string;
  referenceTranslation: string;
  keyPoints: string[];
}

export interface MockWritingSection {
  part: 'small' | 'big';
  title: string;
  genre: string;
  directions: string;
  requirements: string[];
  wordLimit: { min: number; max: number };
  chart?: WritingChartSpec;
  sampleOutline: string[];
  referenceEssay: string;
}

export interface MockPaperAssemblyMeta {
  fromWorkshopCount: number;
  fromBuiltinCount: number;
  details: string[];
}

export interface MockExamPaper {
  id: string;
  title: string;
  subtitle?: string;
  yearLabel: string;
  difficulty: '基础' | '标准' | '进阶';
  source: MockPaperSource;
  createdAt: number;
  assemblyMeta?: MockPaperAssemblyMeta;
  cloze: MockClozeSection;
  readingA: MockReadingPassage[]; // 严格 4 篇
  newType: MockNewTypeSection;
  translation: MockTranslationSection;
  writingSmall: MockWritingSection;
  writingBig: MockWritingSection;
}

export type MockSectionSeconds = Record<MockSectionId, number>;

export function createEmptySectionSeconds(): MockSectionSeconds {
  return {
    cloze: 0,
    readingA: 0,
    newType: 0,
    translation: 0,
    writingSmall: 0,
    writingBig: 0
  };
}

export interface MockSubjectiveDrafts {
  translation: string;
  writingSmall: string;
  writingBig: string;
}

/** 考场进行中的实时落盘草稿（支持退后台/重启后一键断点续考） */
export interface MockExamDraft {
  draftId: string;
  paperId: string;
  paperTitle: string;
  mode: MockExamMode;
  startedAt: number;
  updatedAt: number;
  totalSeconds: number;
  remainingSeconds: number;
  paused: boolean;
  activeSection: MockSectionId;
  activeReadingIndex: number; // 0..3
  sectionSeconds: MockSectionSeconds;
  /** 客观题作答：questionId -> optionIndex */
  objectiveAnswers: Record<string, number>;
  /** 插旗待复查：questionId 或 subjective key ('translation' | 'writingSmall' | 'writingBig') */
  flaggedIds: string[];
  /** 原文句子高亮键列表：如 `readingA:0:p1:s2` */
  highlights: string[];
  subjectiveDrafts: MockSubjectiveDrafts;
  /** 记录已触发过的 15 分钟临期提醒，避免重复弹窗 */
  warned15Min?: boolean;
}

export interface MockSubjectiveEval {
  score: number | null;
  maxScore: number;
  mode: 'ungraded' | 'ai' | 'manual';
  bandLabel?: string;
  aiReport?: SubjectiveGradeReport;
  selfNote?: string;
  gradedAt?: number;
}

export interface MockSectionScoreSummary {
  sectionId: MockSectionId;
  label: string;
  shortLabel: string;
  earned: number;
  max: number;
  graded: boolean;
  correctCount?: number;
  totalCount?: number;
  actualSeconds: number;
  recommendedSeconds: number;
}

/** 交卷后的整卷模考存档记录 */
export interface MockExamAttemptRecord {
  id: string;
  paperId: string;
  paperTitle: string;
  yearLabel: string;
  mode: MockExamMode;
  startedAt: number;
  submittedAt: number;
  totalSeconds: number;
  usedSeconds: number;
  remainingSeconds: number;
  sectionSeconds: MockSectionSeconds;
  objectiveAnswers: Record<string, number>;
  flaggedIds: string[];
  highlights: string[];
  subjectiveDrafts: MockSubjectiveDrafts;
  /** 客观题得分明细 */
  clozeScore: number;
  readingAScore: number;
  newTypeScore: number;
  objectiveScore: number;
  objectiveCorrectCount: number;
  objectiveTotalCount: number;
  wrongQuestionIds: string[];
  /** 主观题判分（AI 批改或离线手动自评） */
  subjectiveEvals: Record<MockSubjectiveKey, MockSubjectiveEval>;
  /** 当前合计总分（客观 + 已评主观） */
  totalScore: number;
  /** 主观题是否已全部评完（AI 或自评） */
  subjectiveFullyGraded: boolean;
  /** 是否已一键同步客观错题到项目错题本 */
  mistakesSyncedAt?: number;
  /** 保留套卷快照，确保自定义套卷删除或智能拼卷变更后历史成绩单依然完整可复盘 */
  paperSnapshot?: MockExamPaper;
}

export interface MockPaceDiagnosisItem {
  sectionId: MockSectionId;
  label: string;
  shortLabel: string;
  actualSeconds: number;
  recommendedSeconds: number;
  actualMinutes: number;
  recommendedMinutes: number;
  deltaMinutes: number;
  ratio: number; // actual / recommended
  status: 'overtime_severe' | 'overtime_mild' | 'balanced' | 'fast_risk' | 'fast_ok' | 'untouched';
  statusLabel: string;
  advice: string;
}

export interface MockPaperStats {
  attemptCount: number;
  bestScore: number | null;
  latestScore: number | null;
  latestUsedSeconds: number | null;
  latestSubmittedAt: number | null;
  latestStatusText: string;
}

export interface MockWorkshopCoverage {
  cloze20Count: number;
  cloze10Count: number;
  readingACount: number;
  newTypeCount: number;
  translationCount: number;
  writingSmallCount: number;
  writingBigCount: number;
  reusableSlots: number;
  totalSlots: number; // 9 = 1 cloze + 4 readingA + 1 newType + 1 translation + 1 small + 1 big
}

/* ── 基础工具函数 ── */

export function formatClockMMSS(totalSec: number): string {
  const sec = Math.max(0, Math.floor(Number.isFinite(totalSec) ? totalSec : 0));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export function formatMinutesLabel(totalSec: number): string {
  const sec = Math.max(0, Math.floor(Number.isFinite(totalSec) ? totalSec : 0));
  if (sec === 0) return '0m';
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return s === 0 ? `${m}m` : `${m}m${String(s).padStart(2, '0')}s`;
}

export function countEnglishWords(text: string): number {
  const matches = String(text ?? '').trim().match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g);
  return matches ? matches.length : 0;
}

export function countChineseChars(text: string): number {
  return String(text ?? '').replace(/\s+/g, '').length;
}

export function roundHalf(val: number): number {
  return Math.round(val * 2) / 2;
}

/** 将英文段落切分为句子数组（用于考场轻点高亮与解析一键带入句法拆解室） */
export function splitParagraphSentences(paragraph: string): string[] {
  const text = String(paragraph ?? '').trim();
  if (!text) return [];
  const out: string[] = [];
  let buf = '';
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    buf += ch;
    if ((ch === '.' || ch === '?' || ch === '!') && (i === text.length - 1 || /\s|["”’)\]]/.test(text[i + 1]))) {
      // 跳过常见缩写如 Dr. / Mr. / Ms. / Prof. / U.S. / e.g. / i.e. / Fig. / No.
      const tail = buf.trim();
      if (/(?:Dr|Mr|Mrs|Ms|Prof|St|vs|etc|Fig|No|Inc|Ltd|Jan|Feb|Mar|Apr|Aug|Sep|Sept|Oct|Nov|Dec|U\.S|e\.g|i\.e)\.$/i.test(tail)) {
        continue;
      }
      // 如果后面紧跟引号，一并吸纳
      while (i + 1 < text.length && /["”’)\]]/.test(text[i + 1])) {
        i += 1;
        buf += text[i];
      }
      const trimmed = buf.trim();
      if (trimmed) out.push(trimmed);
      buf = '';
    }
  }
  if (buf.trim()) out.push(buf.trim());
  return out.length > 0 ? out : [text];
}

export function getAllObjectiveQuestions(paper: MockExamPaper): Array<{
  sectionId: 'cloze' | 'readingA' | 'newType';
  passageIndex: number;
  question: MockObjectiveQuestion;
  points: number;
}> {
  const list: Array<{
    sectionId: 'cloze' | 'readingA' | 'newType';
    passageIndex: number;
    question: MockObjectiveQuestion;
    points: number;
  }> = [];

  for (const q of paper.cloze.questions) {
    list.push({ sectionId: 'cloze', passageIndex: 0, question: q, points: 0.5 });
  }
  paper.readingA.forEach((passage, pIdx) => {
    for (const q of passage.questions) {
      list.push({ sectionId: 'readingA', passageIndex: pIdx, question: q, points: 2 });
    }
  });
  for (const q of paper.newType.questions) {
    list.push({ sectionId: 'newType', passageIndex: 0, question: q, points: 2 });
  }
  return list;
}

/* ── 1. 客观题 60 分秒判引擎 ── */

export interface MockObjectiveGradeResult {
  clozeScore: number;
  clozeCorrect: number;
  readingAScore: number;
  readingACorrect: number;
  newTypeScore: number;
  newTypeCorrect: number;
  objectiveScore: number;
  objectiveCorrectCount: number;
  objectiveTotalCount: number;
  wrongQuestionIds: string[];
}

export function gradeMockObjective(
  paper: MockExamPaper,
  answers: Record<string, number>
): MockObjectiveGradeResult {
  let clozeCorrect = 0;
  let readingACorrect = 0;
  let newTypeCorrect = 0;
  const wrongQuestionIds: string[] = [];

  for (const q of paper.cloze.questions) {
    const picked = answers[q.id];
    if (typeof picked === 'number' && picked === q.answer) {
      clozeCorrect += 1;
    } else {
      wrongQuestionIds.push(q.id);
    }
  }

  for (const passage of paper.readingA) {
    for (const q of passage.questions) {
      const picked = answers[q.id];
      if (typeof picked === 'number' && picked === q.answer) {
        readingACorrect += 1;
      } else {
        wrongQuestionIds.push(q.id);
      }
    }
  }

  for (const q of paper.newType.questions) {
    const picked = answers[q.id];
    if (typeof picked === 'number' && picked === q.answer) {
      newTypeCorrect += 1;
    } else {
      wrongQuestionIds.push(q.id);
    }
  }

  const clozeScore = roundHalf(clozeCorrect * 0.5);
  const readingAScore = readingACorrect * 2;
  const newTypeScore = newTypeCorrect * 2;
  const objectiveScore = roundHalf(clozeScore + readingAScore + newTypeScore);
  const objectiveCorrectCount = clozeCorrect + readingACorrect + newTypeCorrect;
  const objectiveTotalCount =
    paper.cloze.questions.length
    + paper.readingA.reduce((acc, p) => acc + p.questions.length, 0)
    + paper.newType.questions.length;

  return {
    clozeScore,
    clozeCorrect,
    readingAScore,
    readingACorrect,
    newTypeScore,
    newTypeCorrect,
    objectiveScore,
    objectiveCorrectCount,
    objectiveTotalCount,
    wrongQuestionIds
  };
}

export function createInitialSubjectiveEvals(): Record<MockSubjectiveKey, MockSubjectiveEval> {
  return {
    translation: { score: null, maxScore: 15, mode: 'ungraded' },
    writingSmall: { score: null, maxScore: 10, mode: 'ungraded' },
    writingBig: { score: null, maxScore: 15, mode: 'ungraded' }
  };
}

export function computeAttemptTotals(
  objectiveScore: number,
  evals: Record<MockSubjectiveKey, MockSubjectiveEval>
): { totalScore: number; subjectiveEarned: number; subjectiveFullyGraded: boolean } {
  const keys: MockSubjectiveKey[] = ['translation', 'writingSmall', 'writingBig'];
  let subjectiveEarned = 0;
  let gradedCount = 0;
  for (const key of keys) {
    const ev = evals[key];
    if (ev && ev.mode !== 'ungraded' && typeof ev.score === 'number' && Number.isFinite(ev.score)) {
      subjectiveEarned += Math.max(0, Math.min(ev.maxScore, ev.score));
      gradedCount += 1;
    }
  }
  const totalScore = roundHalf(objectiveScore + subjectiveEarned);
  return {
    totalScore,
    subjectiveEarned: roundHalf(subjectiveEarned),
    subjectiveFullyGraded: gradedCount === 3
  };
}

export function buildAttemptFromDraft(
  paper: MockExamPaper,
  draft: MockExamDraft,
  submittedAt = Date.now()
): MockExamAttemptRecord {
  const graded = gradeMockObjective(paper, draft.objectiveAnswers);
  const usedSeconds = Math.max(0, Math.min(draft.totalSeconds, draft.totalSeconds - draft.remainingSeconds));
  const subjectiveEvals = createInitialSubjectiveEvals();

  return {
    id: `attempt_${submittedAt}_${Math.random().toString(36).slice(2, 7)}`,
    paperId: paper.id,
    paperTitle: paper.title,
    yearLabel: paper.yearLabel,
    mode: draft.mode,
    startedAt: draft.startedAt,
    submittedAt,
    totalSeconds: draft.totalSeconds,
    usedSeconds,
    remainingSeconds: Math.max(0, draft.remainingSeconds),
    sectionSeconds: { ...draft.sectionSeconds },
    objectiveAnswers: { ...draft.objectiveAnswers },
    flaggedIds: [...draft.flaggedIds],
    highlights: [...draft.highlights],
    subjectiveDrafts: { ...draft.subjectiveDrafts },
    clozeScore: graded.clozeScore,
    readingAScore: graded.readingAScore,
    newTypeScore: graded.newTypeScore,
    objectiveScore: graded.objectiveScore,
    objectiveCorrectCount: graded.objectiveCorrectCount,
    objectiveTotalCount: graded.objectiveTotalCount,
    wrongQuestionIds: graded.wrongQuestionIds,
    subjectiveEvals,
    totalScore: graded.objectiveScore,
    subjectiveFullyGraded: false,
    paperSnapshot: paper
  };
}

/* ── 2. 分题型耗时 vs 黄金基准诊断引擎 ── */

export function buildSectionScoreSummaries(attempt: MockExamAttemptRecord): MockSectionScoreSummary[] {
  const paper = attempt.paperSnapshot;
  const clozeTotal = paper?.cloze.questions.length ?? 20;
  const readingATotal = paper ? paper.readingA.reduce((acc, p) => acc + p.questions.length, 0) : 20;
  const newTypeTotal = paper?.newType.questions.length ?? 5;

  const evalT = attempt.subjectiveEvals.translation;
  const evalS = attempt.subjectiveEvals.writingSmall;
  const evalB = attempt.subjectiveEvals.writingBig;

  return [
    {
      sectionId: 'cloze',
      label: MOCK_SECTION_MAP.cloze.label,
      shortLabel: '完形',
      earned: attempt.clozeScore,
      max: 10,
      graded: true,
      correctCount: Math.round(attempt.clozeScore * 2),
      totalCount: clozeTotal,
      actualSeconds: attempt.sectionSeconds.cloze || 0,
      recommendedSeconds: MOCK_SECTION_MAP.cloze.recommendedSeconds
    },
    {
      sectionId: 'readingA',
      label: MOCK_SECTION_MAP.readingA.label,
      shortLabel: '阅读A',
      earned: attempt.readingAScore,
      max: 40,
      graded: true,
      correctCount: Math.round(attempt.readingAScore / 2),
      totalCount: readingATotal,
      actualSeconds: attempt.sectionSeconds.readingA || 0,
      recommendedSeconds: MOCK_SECTION_MAP.readingA.recommendedSeconds
    },
    {
      sectionId: 'newType',
      label: MOCK_SECTION_MAP.newType.label,
      shortLabel: '新题型',
      earned: attempt.newTypeScore,
      max: 10,
      graded: true,
      correctCount: Math.round(attempt.newTypeScore / 2),
      totalCount: newTypeTotal,
      actualSeconds: attempt.sectionSeconds.newType || 0,
      recommendedSeconds: MOCK_SECTION_MAP.newType.recommendedSeconds
    },
    {
      sectionId: 'translation',
      label: MOCK_SECTION_MAP.translation.label,
      shortLabel: '翻译',
      earned: evalT.mode !== 'ungraded' && typeof evalT.score === 'number' ? evalT.score : 0,
      max: 15,
      graded: evalT.mode !== 'ungraded' && typeof evalT.score === 'number',
      actualSeconds: attempt.sectionSeconds.translation || 0,
      recommendedSeconds: MOCK_SECTION_MAP.translation.recommendedSeconds
    },
    {
      sectionId: 'writingSmall',
      label: MOCK_SECTION_MAP.writingSmall.label,
      shortLabel: '小作文',
      earned: evalS.mode !== 'ungraded' && typeof evalS.score === 'number' ? evalS.score : 0,
      max: 10,
      graded: evalS.mode !== 'ungraded' && typeof evalS.score === 'number',
      actualSeconds: attempt.sectionSeconds.writingSmall || 0,
      recommendedSeconds: MOCK_SECTION_MAP.writingSmall.recommendedSeconds
    },
    {
      sectionId: 'writingBig',
      label: MOCK_SECTION_MAP.writingBig.label,
      shortLabel: '大作文',
      earned: evalB.mode !== 'ungraded' && typeof evalB.score === 'number' ? evalB.score : 0,
      max: 15,
      graded: evalB.mode !== 'ungraded' && typeof evalB.score === 'number',
      actualSeconds: attempt.sectionSeconds.writingBig || 0,
      recommendedSeconds: MOCK_SECTION_MAP.writingBig.recommendedSeconds
    }
  ];
}

export function diagnoseExamPace(attempt: MockExamAttemptRecord): {
  items: MockPaceDiagnosisItem[];
  bufferSeconds: number;
  headline: string;
} {
  const summaries = buildSectionScoreSummaries(attempt);
  const items: MockPaceDiagnosisItem[] = summaries.map((sum) => {
    const recSec = sum.recommendedSeconds;
    const actSec = Math.max(0, sum.actualSeconds);
    const actualMinutes = Math.round((actSec / 60) * 10) / 10;
    const recommendedMinutes = Math.round(recSec / 60);
    const deltaMinutes = Math.round((actualMinutes - recommendedMinutes) * 10) / 10;
    const ratio = recSec > 0 ? actSec / recSec : 0;
    const scoreRate = sum.max > 0 ? sum.earned / sum.max : 0;

    let status: MockPaceDiagnosisItem['status'] = 'balanced';
    let statusLabel = '节奏稳健';
    let advice = '时间分配贴合英语二黄金节奏，继续保持。';

    if (actSec === 0) {
      status = 'untouched';
      statusLabel = '未投入计时';
      advice = '本题型未停留作答，正式考场建议预留基准时间稳拿分。';
    } else if (ratio >= 1.25 || deltaMinutes >= 8) {
      status = 'overtime_severe';
      statusLabel = '严重超时';
      advice = `超出建议 ${Math.abs(deltaMinutes).toFixed(1)} 分钟，挤压后续题型与检查时间，建议限时止损。`;
    } else if (ratio >= 1.12 || deltaMinutes >= 3.5) {
      status = 'overtime_mild';
      statusLabel = '略微超时';
      advice = `比基准多用 ${Math.abs(deltaMinutes).toFixed(1)} 分钟，可提炼定位步骤压缩耗时。`;
    } else if (ratio < 0.55 && (!sum.graded || scoreRate < 0.75)) {
      status = 'fast_risk';
      statusLabel = '偏快需防粗心';
      advice = '作答耗时明显偏短且得分仍有提升空间，建议放慢审题避免陷阱干扰项。';
    } else if (ratio < 0.65) {
      status = 'fast_ok';
      statusLabel = '高效速通';
      advice = '用时充裕且准确度稳健，为翻译/写作腾出了宝贵缓冲。';
    }

    return {
      sectionId: sum.sectionId,
      label: sum.label,
      shortLabel: sum.shortLabel,
      actualSeconds: actSec,
      recommendedSeconds: recSec,
      actualMinutes,
      recommendedMinutes,
      deltaMinutes,
      ratio,
      status,
      statusLabel,
      advice
    };
  });

  const severe = items.filter((i) => i.status === 'overtime_severe');
  const fastRisk = items.filter((i) => i.status === 'fast_risk');
  const bufferSeconds = Math.max(0, attempt.remainingSeconds);

  let headline = '整体考场时间分配均衡，各板块节奏控制良好。';
  if (severe.length > 0) {
    headline = `重点预警：${severe.map((s) => s.shortLabel).join('、')}耗时严重超标，下次模考建议设定单题止损线。`;
  } else if (fastRisk.length > 0) {
    headline = `节奏提示：${fastRisk.map((s) => s.shortLabel).join('、')}作答过快但仍有失分，建议多花 2–3 分钟核对细节与题干定位。`;
  } else if (bufferSeconds < MOCK_BUFFER_SECONDS && attempt.usedSeconds > 0) {
    headline = '机动检查时间不足 5 分钟，建议将阅读或完形单题纠结时间压至 1 分钟内。';
  }

  return { items, bufferSeconds, headline };
}

/* ── 3. 套卷统计计算 ── */

export function computePaperStats(
  paperId: string,
  records: ReadonlyArray<MockExamAttemptRecord>
): MockPaperStats {
  const matched = records
    .filter((r) => r.paperId === paperId)
    .sort((a, b) => b.submittedAt - a.submittedAt);

  if (matched.length === 0) {
    return {
      attemptCount: 0,
      bestScore: null,
      latestScore: null,
      latestUsedSeconds: null,
      latestSubmittedAt: null,
      latestStatusText: '尚未模考'
    };
  }

  let best = matched[0].totalScore;
  for (const r of matched) {
    if (r.totalScore > best) best = r.totalScore;
  }
  const latest = matched[0];
  const latestStatusText = latest.subjectiveFullyGraded
    ? `已全评 · ${latest.totalScore}分`
    : `客观${latest.objectiveScore}分 · 主观待评`;

  return {
    attemptCount: matched.length,
    bestScore: roundHalf(best),
    latestScore: roundHalf(latest.totalScore),
    latestUsedSeconds: latest.usedSeconds,
    latestSubmittedAt: latest.submittedAt,
    latestStatusText
  };
}

/* ── 4. 智能拼卷引擎（检测并复用「英语二真题工坊」存档） ── */

function isUsableCloze20(r: ReadingPassageRecord): boolean {
  return r.examType === 'cloze'
    && r.paragraphs.length > 0
    && r.questions.length === 20
    && r.questions.every((q) => q.options.length >= 4 && q.answer >= 0 && q.answer <= 3);
}

function isUsableReadingA(r: ReadingPassageRecord): boolean {
  return (r.examType === 'reading_part_a' || !r.examType)
    && r.paragraphs.length > 0
    && r.questions.length === 5
    && r.questions.every((q) => q.options.length >= 4 && q.answer >= 0 && q.answer <= 3);
}

function isUsableNewType(r: ReadingPassageRecord): boolean {
  return r.examType === 'new_type'
    && r.paragraphs.length >= 5
    && Array.isArray(r.optionBank) && r.optionBank.length >= 7
    && r.questions.length === 5
    && r.questions.every((q) => q.answer >= 0 && q.answer <= 6);
}

function isUsableTranslation(r: ReadingPassageRecord): boolean {
  return r.examType === 'translation'
    && Boolean(r.translationSpec?.sourceParagraph?.trim() || r.paragraphs.join('').trim());
}

function isUsableWritingSmall(r: ReadingPassageRecord): boolean {
  return r.examType === 'writing'
    && r.writingSpec?.part === 'small'
    && Boolean(r.writingSpec.directions?.trim());
}

function isUsableWritingBig(r: ReadingPassageRecord): boolean {
  return r.examType === 'writing'
    && r.writingSpec?.part === 'big'
    && Boolean(r.writingSpec.directions?.trim())
    && Boolean(r.writingSpec.chart);
}

export function inspectWorkshopCoverage(archive: ReadonlyArray<ReadingPassageRecord>): MockWorkshopCoverage {
  let cloze20Count = 0;
  let cloze10Count = 0;
  let readingACount = 0;
  let newTypeCount = 0;
  let translationCount = 0;
  let writingSmallCount = 0;
  let writingBigCount = 0;

  for (const r of archive) {
    if (isUsableCloze20(r)) cloze20Count += 1;
    else if (r.examType === 'cloze' && r.questions.length === 10) cloze10Count += 1;
    else if (isUsableReadingA(r)) readingACount += 1;
    else if (isUsableNewType(r)) newTypeCount += 1;
    else if (isUsableTranslation(r)) translationCount += 1;
    else if (isUsableWritingSmall(r)) writingSmallCount += 1;
    else if (isUsableWritingBig(r)) writingBigCount += 1;
  }

  const reusableSlots =
    Math.min(1, cloze20Count)
    + Math.min(4, readingACount)
    + Math.min(1, newTypeCount)
    + Math.min(1, translationCount)
    + Math.min(1, writingSmallCount)
    + Math.min(1, writingBigCount);

  return {
    cloze20Count,
    cloze10Count,
    readingACount,
    newTypeCount,
    translationCount,
    writingSmallCount,
    writingBigCount,
    reusableSlots,
    totalSlots: 9
  };
}

function shufflePool<T>(items: readonly T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.max(0, Math.min(0.999999, rng())) * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function convertArchiveCloze(record: ReadingPassageRecord): MockClozeSection {
  return {
    title: record.title,
    topic: record.topic || '完形填空',
    directions: 'Read the following text. Choose the best word(s) for each numbered blank and mark A, B, C or D. (10 points)',
    paragraphs: [...record.paragraphs],
    translations: record.paragraphs.map((_, idx) => record.translations[idx] || ''),
    questions: record.questions.slice(0, 20).map((q, idx) => ({
      id: `cloze_${idx + 1}`,
      number: idx + 1,
      type: q.type || 'cloze_vocab',
      stem: q.stem || `Blank [${idx + 1}]`,
      options: q.options.slice(0, 4),
      ...(q.optionTranslations ? { optionTranslations: q.optionTranslations.slice(0, 4) } : {}),
      answer: Math.max(0, Math.min(3, q.answer)),
      evidenceParagraph: Math.max(0, Math.min(record.paragraphs.length - 1, q.evidenceParagraph || 0)),
      evidenceSentence: q.evidenceSentence || '',
      explanation: q.explanation || '请结合上下文语义与固定搭配理解。'
    }))
  };
}

function convertArchiveReadingA(record: ReadingPassageRecord, slotIndex: number): MockReadingPassage {
  const baseNum = 21 + slotIndex * 5;
  return {
    id: `reading_t${slotIndex + 1}`,
    label: `Text ${slotIndex + 1}`,
    title: record.title,
    topic: record.topic || '学术评述',
    paragraphs: [...record.paragraphs],
    translations: record.paragraphs.map((_, idx) => record.translations[idx] || ''),
    questions: record.questions.slice(0, 5).map((q, idx) => ({
      id: `r${slotIndex + 1}_${idx + 1}`,
      number: baseNum + idx,
      type: q.type || 'detail',
      stem: q.stem,
      options: q.options.slice(0, 4),
      ...(q.questionTranslation ? { questionTranslation: q.questionTranslation } : {}),
      ...(q.optionTranslations ? { optionTranslations: q.optionTranslations.slice(0, 4) } : {}),
      answer: Math.max(0, Math.min(3, q.answer)),
      evidenceParagraph: Math.max(0, Math.min(record.paragraphs.length - 1, q.evidenceParagraph || 0)),
      evidenceSentence: q.evidenceSentence || '',
      explanation: q.explanation || '请回文定位对应段落关键句分析。'
    }))
  };
}

function convertArchiveNewType(record: ReadingPassageRecord): MockNewTypeSection {
  const bank = (record.optionBank ?? []).slice(0, 7);
  const subtype = record.newTypeSubtype === 'matching' ? 'matching' : 'headings';
  return {
    title: record.title,
    topic: record.topic || '阅读新题型',
    subtype,
    directions: subtype === 'headings'
      ? 'Read the following text and answer questions 41–45 by finding the best heading from A–G for each numbered paragraph. There are two extra choices. (10 points)'
      : 'Read the following text and match each person/organization (41–45) with the corresponding statement from A–G. There are two extra choices. (10 points)',
    paragraphs: [...record.paragraphs],
    translations: record.paragraphs.map((_, idx) => record.translations[idx] || ''),
    optionBank: bank.map((b, i) => ({
      key: b.key || String.fromCharCode(65 + i),
      text: b.text,
      ...(b.translation ? { translation: b.translation } : {})
    })),
    questions: record.questions.slice(0, 5).map((q, idx) => ({
      id: `nt_${idx + 1}`,
      number: 41 + idx,
      type: subtype === 'matching' ? 'new_matching' : 'new_headings',
      stem: q.stem || (subtype === 'headings' ? `Paragraph ${idx + 1}` : `Item ${idx + 1}`),
      options: bank.map((b) => b.text),
      ...(q.questionTranslation ? { questionTranslation: q.questionTranslation } : {}),
      answer: Math.max(0, Math.min(bank.length - 1, q.answer)),
      evidenceParagraph: Math.max(0, Math.min(record.paragraphs.length - 1, q.evidenceParagraph || idx)),
      evidenceSentence: q.evidenceSentence || '',
      explanation: q.explanation || '请对比段落主题句与选项主旨概括。'
    }))
  };
}

function convertArchiveTranslation(record: ReadingPassageRecord): MockTranslationSection {
  const spec = record.translationSpec;
  return {
    title: record.title,
    topic: record.topic || '英译汉',
    directions: spec?.directions || 'Directions: Translate the following text into Chinese. Write your translation neatly. (15 points)',
    sourceParagraph: spec?.sourceParagraph || record.paragraphs.join('\n\n'),
    referenceTranslation: spec?.referenceTranslation || record.translations.join('\n\n') || '（可点击 AI 批改获取高分参考译文）',
    keyPoints: spec?.keyPoints?.length ? [...spec.keyPoints] : ['准确拆分长难句主干与从句逻辑', '结合语境处理熟词僻义与代词指代']
  };
}

function convertArchiveWriting(record: ReadingPassageRecord, part: 'small' | 'big'): MockWritingSection {
  const spec = record.writingSpec!;
  return {
    part,
    title: record.title,
    genre: spec.genre || (part === 'small' ? '应用文' : '图表作文'),
    directions: spec.directions,
    requirements: spec.requirements?.length ? [...spec.requirements] : (part === 'small' ? ['覆盖题干全部要点', '格式语域得体'] : ['概括图表数据与趋势', '分析原因并给出评论']),
    wordLimit: spec.wordLimit ?? (part === 'small' ? { min: 100, max: 120 } : { min: 150, max: 200 }),
    ...(spec.chart ? { chart: spec.chart } : {}),
    sampleOutline: spec.sampleOutline?.length ? [...spec.sampleOutline] : [],
    referenceEssay: record.gradeReport?.referenceModel || '（本题来自真题工坊，交卷后可一键调用 AI 精批生成第一档范文）'
  };
}

/**
 * 智能拼卷：自动从「英语二真题工坊」筛选合规题目，按英语二 100 分制标准结构拼装；
 * 任一题型库中不足时，无缝以内置高质量标准卷对应题型补齐，确保随时开考！
 */
export function assembleSmartMockPaper(
  archive: ReadonlyArray<ReadingPassageRecord>,
  fallbackPaper: MockExamPaper,
  options?: { title?: string; now?: number; rng?: () => number }
): MockExamPaper {
  const now = options?.now ?? Date.now();
  const rng = options?.rng ?? Math.random;
  const details: string[] = [];
  let fromWorkshopCount = 0;
  let fromBuiltinCount = 0;

  // 1. 完形（需 20 空）
  const clozePool = shufflePool(archive.filter(isUsableCloze20), rng);
  const cloze = clozePool.length > 0
    ? (() => {
      fromWorkshopCount += 1;
      details.push(`完形：真题工坊《${clozePool[0].title}》`);
      return convertArchiveCloze(clozePool[0]);
    })()
    : (() => {
      fromBuiltinCount += 1;
      details.push('完形：内置标准卷补齐（20空）');
      return JSON.parse(JSON.stringify(fallbackPaper.cloze)) as MockClozeSection;
    })();

  // 2. 阅读 A（4 篇）
  const readingPool = shufflePool(archive.filter(isUsableReadingA), rng);
  const readingA: MockReadingPassage[] = [];
  for (let i = 0; i < 4; i += 1) {
    if (readingPool[i]) {
      fromWorkshopCount += 1;
      details.push(`阅读 Text ${i + 1}：真题工坊《${readingPool[i].title}》`);
      readingA.push(convertArchiveReadingA(readingPool[i], i));
    } else {
      fromBuiltinCount += 1;
      const fb = JSON.parse(JSON.stringify(fallbackPaper.readingA[i])) as MockReadingPassage;
      fb.id = `reading_t${i + 1}`;
      fb.label = `Text ${i + 1}`;
      fb.questions = fb.questions.map((q, qIdx) => ({
        ...q,
        id: `r${i + 1}_${qIdx + 1}`,
        number: 21 + i * 5 + qIdx
      }));
      details.push(`阅读 Text ${i + 1}：内置标准卷补齐`);
      readingA.push(fb);
    }
  }

  // 3. 新题型（7选5）
  const ntPool = shufflePool(archive.filter(isUsableNewType), rng);
  const newType = ntPool.length > 0
    ? (() => {
      fromWorkshopCount += 1;
      details.push(`新题型：真题工坊《${ntPool[0].title}》`);
      return convertArchiveNewType(ntPool[0]);
    })()
    : (() => {
      fromBuiltinCount += 1;
      details.push('新题型：内置标准卷补齐');
      return JSON.parse(JSON.stringify(fallbackPaper.newType)) as MockNewTypeSection;
    })();

  // 4. 英译汉
  const transPool = shufflePool(archive.filter(isUsableTranslation), rng);
  const translation = transPool.length > 0
    ? (() => {
      fromWorkshopCount += 1;
      details.push(`英译汉：真题工坊《${transPool[0].title}》`);
      return convertArchiveTranslation(transPool[0]);
    })()
    : (() => {
      fromBuiltinCount += 1;
      details.push('英译汉：内置标准卷补齐');
      return JSON.parse(JSON.stringify(fallbackPaper.translation)) as MockTranslationSection;
    })();

  // 5. 小作文
  const smallPool = shufflePool(archive.filter(isUsableWritingSmall), rng);
  const writingSmall = smallPool.length > 0
    ? (() => {
      fromWorkshopCount += 1;
      details.push(`小作文：真题工坊《${smallPool[0].title}》`);
      return convertArchiveWriting(smallPool[0], 'small');
    })()
    : (() => {
      fromBuiltinCount += 1;
      details.push('小作文：内置标准卷补齐');
      return JSON.parse(JSON.stringify(fallbackPaper.writingSmall)) as MockWritingSection;
    })();

  // 6. 大作文
  const bigPool = shufflePool(archive.filter(isUsableWritingBig), rng);
  const writingBig = bigPool.length > 0
    ? (() => {
      fromWorkshopCount += 1;
      details.push(`大作文：真题工坊《${bigPool[0].title}》`);
      return convertArchiveWriting(bigPool[0], 'big');
    })()
    : (() => {
      fromBuiltinCount += 1;
      details.push('大作文：内置标准卷补齐');
      return JSON.parse(JSON.stringify(fallbackPaper.writingBig)) as MockWritingSection;
    })();

  const dateObj = new Date(now);
  const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
  const dd = String(dateObj.getDate()).padStart(2, '0');
  const hh = String(dateObj.getHours()).padStart(2, '0');
  const min = String(dateObj.getMinutes()).padStart(2, '0');

  return {
    id: `mock_asm_${now}_${Math.random().toString(36).slice(2, 6)}`,
    title: options?.title?.trim() || `智能拼卷 · 英语二整卷 (${mm}/${dd} ${hh}:${min})`,
    subtitle: `真题工坊 ${fromWorkshopCount} 项 + 内置标准补齐 ${fromBuiltinCount} 项`,
    yearLabel: '智能拼卷',
    difficulty: '标准',
    source: 'assembled',
    createdAt: now,
    assemblyMeta: {
      fromWorkshopCount,
      fromBuiltinCount,
      details
    },
    cloze,
    readingA,
    newType,
    translation,
    writingSmall,
    writingBig
  };
}

/* ── 5. 自定义 JSON 整卷导入解析器与标准模板 ── */

function parseOptionAnswer(raw: unknown, maxIndex: number): number {
  if (typeof raw === 'number' && Number.isInteger(raw) && raw >= 0 && raw <= maxIndex) return raw;
  if (typeof raw === 'string') {
    const s = raw.trim().toUpperCase();
    if (/^[A-G]$/.test(s)) {
      const idx = s.charCodeAt(0) - 65;
      if (idx >= 0 && idx <= maxIndex) return idx;
    }
    if (/^\d+$/.test(s)) {
      const idx = Number(s);
      if (idx >= 0 && idx <= maxIndex) return idx;
    }
  }
  return 0;
}

function sanitizeImportedQuestion(
  raw: unknown,
  id: string,
  number: number,
  maxOptIndex: number,
  defaultType: ReadingQuestionType,
  maxParagraph: number,
  fallbackOptions?: string[]
): MockObjectiveQuestion {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const options = Array.isArray(obj.options) && obj.options.length > 0
    ? obj.options.map((o) => String(o ?? '').trim()).filter(Boolean)
    : (fallbackOptions ?? ['A', 'B', 'C', 'D']);

  const finalMax = Math.max(0, Math.min(maxOptIndex, options.length - 1));
  const answer = parseOptionAnswer(obj.answer, finalMax);
  const evPara = Number.isInteger(Number(obj.evidenceParagraph))
    ? Math.max(0, Math.min(maxParagraph, Number(obj.evidenceParagraph)))
    : 0;

  return {
    id,
    number,
    type: (typeof obj.type === 'string' && obj.type.trim() ? obj.type.trim() : defaultType) as ReadingQuestionType,
    stem: typeof obj.stem === 'string' && obj.stem.trim() ? obj.stem.trim() : `Question ${number}`,
    options,
    ...(typeof obj.questionTranslation === 'string' && obj.questionTranslation.trim()
      ? { questionTranslation: obj.questionTranslation.trim() }
      : {}),
    ...(Array.isArray(obj.optionTranslations)
      ? { optionTranslations: obj.optionTranslations.map((t) => String(t ?? '').trim()) }
      : {}),
    answer,
    evidenceParagraph: evPara,
    evidenceSentence: typeof obj.evidenceSentence === 'string' ? obj.evidenceSentence.trim() : '',
    explanation: typeof obj.explanation === 'string' && obj.explanation.trim()
      ? obj.explanation.trim()
      : '请结合原文对应段落分析选项。'
  };
}

export function parseMockExamPaperJson(rawJson: string, now = Date.now()): MockExamPaper {
  const jsonStr = extractResilientJsonObject(rawJson, '整卷模考 JSON');
  let parsed: Record<string, unknown>;
  try {
    const obj = JSON.parse(jsonStr);
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
      throw new Error('顶层必须是 JSON 对象');
    }
    parsed = obj as Record<string, unknown>;
  } catch (err) {
    throw new Error(`JSON 语法解析失败：${(err as Error).message}`);
  }

  const title = typeof parsed.title === 'string' && parsed.title.trim()
    ? parsed.title.trim().slice(0, 80)
    : '';
  if (!title) throw new Error('缺少套卷名称 title 字段');

  const rawCloze = parsed.cloze as Record<string, unknown> | undefined;
  if (!rawCloze || !Array.isArray(rawCloze.paragraphs) || !Array.isArray(rawCloze.questions) || rawCloze.questions.length !== 20) {
    throw new Error('cloze（完形填空）必须包含 paragraphs 数组与恰好 20 道 questions');
  }
  const clozeParas = rawCloze.paragraphs.map((p) => String(p ?? '').trim()).filter(Boolean);
  if (!clozeParas.length) throw new Error('cloze.paragraphs 不能为空');

  const cloze: MockClozeSection = {
    title: typeof rawCloze.title === 'string' && rawCloze.title.trim() ? rawCloze.title.trim() : 'Section I Use of English',
    topic: typeof rawCloze.topic === 'string' ? rawCloze.topic.trim() : '英语知识运用',
    directions: typeof rawCloze.directions === 'string' ? rawCloze.directions.trim() : undefined,
    paragraphs: clozeParas,
    translations: Array.isArray(rawCloze.translations)
      ? clozeParas.map((_, i) => String((rawCloze.translations as unknown[])[i] ?? '').trim())
      : clozeParas.map(() => ''),
    questions: rawCloze.questions.map((q, idx) =>
      sanitizeImportedQuestion(q, `cloze_${idx + 1}`, idx + 1, 3, 'cloze_vocab', clozeParas.length - 1)
    )
  };

  if (!Array.isArray(parsed.readingA) || parsed.readingA.length !== 4) {
    throw new Error('readingA（阅读理解 Part A）必须包含恰好 4 篇短文');
  }
  const readingA: MockReadingPassage[] = parsed.readingA.map((rawPassage, pIdx) => {
    const pObj = (rawPassage && typeof rawPassage === 'object' ? rawPassage : {}) as Record<string, unknown>;
    const paras = Array.isArray(pObj.paragraphs)
      ? pObj.paragraphs.map((p) => String(p ?? '').trim()).filter(Boolean)
      : [];
    const qs = Array.isArray(pObj.questions) ? pObj.questions : [];
    if (!paras.length || qs.length !== 5) {
      throw new Error(`readingA 第 ${pIdx + 1} 篇（Text ${pIdx + 1}）必须包含非空 paragraphs 与恰好 5 道 questions`);
    }
    const baseNum = 21 + pIdx * 5;
    return {
      id: `reading_t${pIdx + 1}`,
      label: typeof pObj.label === 'string' && pObj.label.trim() ? pObj.label.trim() : `Text ${pIdx + 1}`,
      title: typeof pObj.title === 'string' && pObj.title.trim() ? pObj.title.trim() : `Text ${pIdx + 1}`,
      topic: typeof pObj.topic === 'string' ? pObj.topic.trim() : '学术评述',
      paragraphs: paras,
      translations: Array.isArray(pObj.translations)
        ? paras.map((_, i) => String((pObj.translations as unknown[])[i] ?? '').trim())
        : paras.map(() => ''),
      questions: qs.map((q, qIdx) =>
        sanitizeImportedQuestion(q, `r${pIdx + 1}_${qIdx + 1}`, baseNum + qIdx, 3, 'detail', paras.length - 1)
      )
    };
  });

  const rawNt = parsed.newType as Record<string, unknown> | undefined;
  if (
    !rawNt
    || !Array.isArray(rawNt.paragraphs)
    || !Array.isArray(rawNt.optionBank)
    || rawNt.optionBank.length < 7
    || !Array.isArray(rawNt.questions)
    || rawNt.questions.length !== 5
  ) {
    throw new Error('newType（阅读新题型）必须包含 paragraphs、至少 7 个 optionBank（A–G）与恰好 5 道 questions');
  }
  const ntParas = rawNt.paragraphs.map((p) => String(p ?? '').trim()).filter(Boolean);
  const ntBank: OptionBankItem[] = rawNt.optionBank.slice(0, 7).map((b, i) => {
    const bo = (b && typeof b === 'object' ? b : {}) as Record<string, unknown>;
    return {
      key: typeof bo.key === 'string' && bo.key.trim() ? bo.key.trim().toUpperCase().slice(0, 1) : String.fromCharCode(65 + i),
      text: typeof bo.text === 'string' ? bo.text.trim() : String(b ?? ''),
      ...(typeof bo.translation === 'string' && bo.translation.trim() ? { translation: bo.translation.trim() } : {})
    };
  });
  const ntSubtype: 'headings' | 'matching' = rawNt.subtype === 'matching' ? 'matching' : 'headings';
  const newType: MockNewTypeSection = {
    title: typeof rawNt.title === 'string' && rawNt.title.trim() ? rawNt.title.trim() : 'Section II Part B',
    topic: typeof rawNt.topic === 'string' ? rawNt.topic.trim() : '阅读新题型',
    subtype: ntSubtype,
    directions: typeof rawNt.directions === 'string' && rawNt.directions.trim()
      ? rawNt.directions.trim()
      : 'Match items 41–45 with the best option from A–G. (10 points)',
    paragraphs: ntParas,
    translations: Array.isArray(rawNt.translations)
      ? ntParas.map((_, i) => String((rawNt.translations as unknown[])[i] ?? '').trim())
      : ntParas.map(() => ''),
    optionBank: ntBank,
    questions: rawNt.questions.map((q, idx) =>
      sanitizeImportedQuestion(
        q,
        `nt_${idx + 1}`,
        41 + idx,
        6,
        ntSubtype === 'matching' ? 'new_matching' : 'new_headings',
        Math.max(0, ntParas.length - 1),
        ntBank.map((b) => b.text)
      )
    )
  };

  const rawTrans = parsed.translation as Record<string, unknown> | undefined;
  if (!rawTrans || typeof rawTrans.sourceParagraph !== 'string' || !rawTrans.sourceParagraph.trim()) {
    throw new Error('translation（英译汉）必须包含非空 sourceParagraph');
  }
  const translation: MockTranslationSection = {
    title: typeof rawTrans.title === 'string' && rawTrans.title.trim() ? rawTrans.title.trim() : 'Section III Translation',
    topic: typeof rawTrans.topic === 'string' ? rawTrans.topic.trim() : '英译汉',
    directions: typeof rawTrans.directions === 'string' && rawTrans.directions.trim()
      ? rawTrans.directions.trim()
      : 'Directions: Translate the following text into Chinese. (15 points)',
    sourceParagraph: rawTrans.sourceParagraph.trim(),
    referenceTranslation: typeof rawTrans.referenceTranslation === 'string' ? rawTrans.referenceTranslation.trim() : '',
    keyPoints: Array.isArray(rawTrans.keyPoints)
      ? rawTrans.keyPoints.map((k) => String(k ?? '').trim()).filter(Boolean)
      : []
  };

  const rawSmall = parsed.writingSmall as Record<string, unknown> | undefined;
  if (!rawSmall || typeof rawSmall.directions !== 'string' || !rawSmall.directions.trim()) {
    throw new Error('writingSmall（小作文）必须包含非空 directions');
  }
  const writingSmall: MockWritingSection = {
    part: 'small',
    title: typeof rawSmall.title === 'string' && rawSmall.title.trim() ? rawSmall.title.trim() : 'Part A 应用文小作文',
    genre: typeof rawSmall.genre === 'string' && rawSmall.genre.trim() ? rawSmall.genre.trim() : '应用文',
    directions: rawSmall.directions.trim(),
    requirements: Array.isArray(rawSmall.requirements)
      ? rawSmall.requirements.map((r) => String(r ?? '').trim()).filter(Boolean)
      : ['覆盖题目全部要点'],
    wordLimit: { min: 100, max: 120 },
    sampleOutline: Array.isArray(rawSmall.sampleOutline)
      ? rawSmall.sampleOutline.map((o) => String(o ?? '').trim()).filter(Boolean)
      : [],
    referenceEssay: typeof rawSmall.referenceEssay === 'string' ? rawSmall.referenceEssay.trim() : ''
  };

  const rawBig = parsed.writingBig as Record<string, unknown> | undefined;
  if (!rawBig || typeof rawBig.directions !== 'string' || !rawBig.directions.trim()) {
    throw new Error('writingBig（大作文）必须包含非空 directions');
  }
  const sanitizedChart = rawBig.chart ? sanitizeWritingChartSpec(rawBig.chart) : undefined;
  const writingBig: MockWritingSection = {
    part: 'big',
    title: typeof rawBig.title === 'string' && rawBig.title.trim() ? rawBig.title.trim() : 'Part B 图表大作文',
    genre: typeof rawBig.genre === 'string' && rawBig.genre.trim() ? rawBig.genre.trim() : '图表作文',
    directions: rawBig.directions.trim(),
    requirements: Array.isArray(rawBig.requirements)
      ? rawBig.requirements.map((r) => String(r ?? '').trim()).filter(Boolean)
      : ['概括图表数据趋势', '分析成因并给出个人评论'],
    wordLimit: { min: 150, max: 200 },
    ...(sanitizedChart ? { chart: sanitizedChart } : {}),
    sampleOutline: Array.isArray(rawBig.sampleOutline)
      ? rawBig.sampleOutline.map((o) => String(o ?? '').trim()).filter(Boolean)
      : [],
    referenceEssay: typeof rawBig.referenceEssay === 'string' ? rawBig.referenceEssay.trim() : ''
  };

  const difficulty: MockExamPaper['difficulty'] =
    parsed.difficulty === '基础' || parsed.difficulty === '进阶' ? parsed.difficulty : '标准';

  return {
    id: typeof parsed.id === 'string' && parsed.id.trim()
      ? `mock_custom_${parsed.id.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32)}`
      : `mock_custom_${now}_${Math.random().toString(36).slice(2, 6)}`,
    title,
    subtitle: typeof parsed.subtitle === 'string' ? parsed.subtitle.trim().slice(0, 120) : '自定义导入整卷',
    yearLabel: typeof parsed.yearLabel === 'string' && parsed.yearLabel.trim()
      ? parsed.yearLabel.trim().slice(0, 24)
      : '自定义套卷',
    difficulty,
    source: 'custom',
    createdAt: now,
    cloze,
    readingA,
    newType,
    translation,
    writingSmall,
    writingBig
  };
}

export const MOCK_PAPER_IMPORT_TEMPLATE = `{
  "title": "2025年考研英语（二）真题整卷（示例模板）",
  "subtitle": "100分标准结构：完形20 + 阅读A 4篇20 + 新题型5 + 翻译 + 小作文 + 大作文",
  "yearLabel": "2025真题",
  "difficulty": "标准",
  "cloze": {
    "title": "Cloze Title",
    "topic": "完形主题",
    "paragraphs": ["Paragraph containing [1] ... [20] blanks."],
    "translations": ["对应中文译文"],
    "questions": [
      { "stem": "Blank [1]", "options": ["optA", "optB", "optC", "optD"], "answer": "A", "explanation": "中文解析", "evidenceParagraph": 0, "evidenceSentence": "..." }
    ]
  },
  "readingA": [
    {
      "label": "Text 1",
      "title": "Passage 1 Title",
      "topic": "题材标签",
      "paragraphs": ["Para 1...", "Para 2..."],
      "translations": ["译文1", "译文2"],
      "questions": [
        { "type": "detail", "stem": "21. Question stem?", "options": ["A opt", "B opt", "C opt", "D opt"], "answer": "B", "evidenceParagraph": 0, "evidenceSentence": "...", "explanation": "中文解析" }
      ]
    }
  ],
  "newType": {
    "title": "Part B Title",
    "topic": "新题型题材",
    "subtype": "headings",
    "directions": "Choose the best heading from A-G for each paragraph.",
    "paragraphs": ["Para 1", "Para 2", "Para 3", "Para 4", "Para 5"],
    "translations": ["译1", "译2", "译3", "译4", "译5"],
    "optionBank": [
      { "key": "A", "text": "Heading A", "translation": "标题A" },
      { "key": "B", "text": "Heading B", "translation": "标题B" },
      { "key": "C", "text": "Heading C", "translation": "标题C" },
      { "key": "D", "text": "Heading D", "translation": "标题D" },
      { "key": "E", "text": "Heading E", "translation": "标题E" },
      { "key": "F", "text": "Heading F", "translation": "标题F" },
      { "key": "G", "text": "Heading G", "translation": "标题G" }
    ],
    "questions": [
      { "stem": "41. Paragraph 1", "answer": "C", "evidenceParagraph": 0, "evidenceSentence": "...", "explanation": "解析" }
    ]
  },
  "translation": {
    "title": "Part C Translation",
    "directions": "Directions: Translate the following text into Chinese. (15 points)",
    "sourceParagraph": "About 150 words English paragraph...",
    "referenceTranslation": "标准参考中文译文...",
    "keyPoints": ["得分点1", "得分点2"]
  },
  "writingSmall": {
    "title": "Part A 小作文",
    "genre": "建议信",
    "directions": "Directions: Write an email...",
    "requirements": ["要点1", "要点2"],
    "referenceEssay": "Dear Sir or Madam, ..."
  },
  "writingBig": {
    "title": "Part B 图表大作文",
    "genre": "图表作文",
    "directions": "Directions: Write an essay based on the chart below...",
    "requirements": ["描述图表趋势", "分析原因并评论"],
    "chart": {
      "type": "bar",
      "title": "图表标题",
      "unit": "%",
      "categories": ["2022", "2023", "2024"],
      "series": [{ "name": "占比", "values": [32, 48, 64] }]
    },
    "referenceEssay": "As is clearly illustrated in the bar chart, ..."
  }
}`;

/* ── 6. 主观题转适配器（复用现有真题工坊 AI 精批 Prompt 生成器） ── */

export function buildTempPassageForSubjectiveGrade(
  paper: MockExamPaper,
  key: MockSubjectiveKey,
  userDraft: string
): ReadingPassageRecord {
  const now = Date.now();
  if (key === 'translation') {
    const spec: TranslationPromptSpec = {
      directions: paper.translation.directions,
      sourceParagraph: paper.translation.sourceParagraph,
      referenceTranslation: paper.translation.referenceTranslation,
      keyPoints: paper.translation.keyPoints
    };
    return {
      id: `mock_grade_${paper.id}_translation`,
      examType: 'translation',
      createdAt: now,
      title: paper.translation.title,
      topic: paper.translation.topic || '英译汉',
      structure: '英译汉 Part C',
      wordCount: countEnglishWords(paper.translation.sourceParagraph),
      paragraphs: [paper.translation.sourceParagraph],
      translations: [paper.translation.referenceTranslation],
      questions: [],
      embeddedWords: [],
      translationSpec: spec,
      userDraft,
      userAnswers: [],
      submitted: true,
      score: 0,
      favorite: false,
      favoriteQuestionIds: [],
      wrongQuestionIds: []
    };
  }

  const sec = key === 'writingSmall' ? paper.writingSmall : paper.writingBig;
  const spec: WritingPromptSpec = {
    part: sec.part,
    genre: sec.genre,
    directions: sec.directions,
    requirements: sec.requirements,
    wordLimit: sec.wordLimit,
    ...(sec.chart ? { chart: sec.chart } : {}),
    ...(sec.sampleOutline.length ? { sampleOutline: sec.sampleOutline } : {})
  };
  return {
    id: `mock_grade_${paper.id}_${key}`,
    examType: 'writing',
    createdAt: now,
    title: sec.title,
    topic: sec.genre,
    structure: sec.part === 'small' ? '小作文 Part A' : '大作文 Part B',
    wordCount: countEnglishWords(sec.directions),
    paragraphs: [sec.directions],
    translations: [''],
    questions: [],
    embeddedWords: [],
    writingSpec: spec,
    userDraft,
    userAnswers: [],
    submitted: true,
    score: 0,
    favorite: false,
    favoriteQuestionIds: [],
    wrongQuestionIds: []
  };
}

/* ── 7. 客观错题同步至现有错题本（生成合规 ReadingPassageRecord） ── */

export function buildWrongPassagesForExamArchive(
  attempt: MockExamAttemptRecord,
  paper: MockExamPaper
): { passages: ReadingPassageRecord[]; syncedWrongCount: number } {
  const wrongSet = new Set(attempt.wrongQuestionIds);
  const passages: ReadingPassageRecord[] = [];
  let syncedWrongCount = 0;
  const now = attempt.submittedAt || Date.now();

  const toReadingQuestions = (qs: MockObjectiveQuestion[]): ReadingQuestion[] =>
    qs.map((q, idx) => ({
      id: q.id,
      index: idx,
      type: q.type,
      stem: `(${q.number}) ${q.stem}`,
      options: [...q.options],
      ...(q.questionTranslation ? { questionTranslation: q.questionTranslation } : {}),
      ...(q.optionTranslations ? { optionTranslations: [...q.optionTranslations] } : {}),
      answer: q.answer,
      evidenceParagraph: q.evidenceParagraph,
      evidenceSentence: q.evidenceSentence,
      explanation: q.explanation
    }));

  // 1) 完形错题
  const clozeWrongIds = paper.cloze.questions.filter((q) => wrongSet.has(q.id)).map((q) => q.id);
  if (clozeWrongIds.length > 0) {
    syncedWrongCount += clozeWrongIds.length;
    passages.push({
      id: `mock_err_${paper.id}_cloze`,
      examType: 'cloze',
      createdAt: now,
      title: `[整卷模考·完形] ${paper.cloze.title}`,
      topic: paper.cloze.topic || paper.yearLabel,
      structure: '整卷模考错题同步',
      wordCount: countEnglishWords(paper.cloze.paragraphs.join(' ')),
      paragraphs: [...paper.cloze.paragraphs],
      translations: [...paper.cloze.translations],
      questions: toReadingQuestions(paper.cloze.questions),
      embeddedWords: [],
      blankCount: paper.cloze.questions.length,
      userAnswers: paper.cloze.questions.map((q) =>
        typeof attempt.objectiveAnswers[q.id] === 'number' ? attempt.objectiveAnswers[q.id] : null
      ),
      submitted: true,
      submittedAt: now,
      score: attempt.clozeScore,
      favorite: false,
      favoriteQuestionIds: [],
      wrongQuestionIds: clozeWrongIds
    });
  }

  // 2) 阅读 A 四篇错题
  paper.readingA.forEach((p, idx) => {
    const pWrongIds = p.questions.filter((q) => wrongSet.has(q.id)).map((q) => q.id);
    if (pWrongIds.length === 0) return;
    syncedWrongCount += pWrongIds.length;
    const correctCount = p.questions.length - pWrongIds.length;
    passages.push({
      id: `mock_err_${paper.id}_r${idx + 1}`,
      examType: 'reading_part_a',
      createdAt: now - (idx + 1),
      title: `[整卷模考·${p.label}] ${p.title}`,
      topic: p.topic || paper.yearLabel,
      structure: '整卷模考错题同步',
      wordCount: countEnglishWords(p.paragraphs.join(' ')),
      paragraphs: [...p.paragraphs],
      translations: [...p.translations],
      questions: toReadingQuestions(p.questions),
      embeddedWords: [],
      userAnswers: p.questions.map((q) =>
        typeof attempt.objectiveAnswers[q.id] === 'number' ? attempt.objectiveAnswers[q.id] : null
      ),
      submitted: true,
      submittedAt: now,
      score: correctCount * 2,
      favorite: false,
      favoriteQuestionIds: [],
      wrongQuestionIds: pWrongIds
    });
  });

  // 3) 新题型错题
  const ntWrongIds = paper.newType.questions.filter((q) => wrongSet.has(q.id)).map((q) => q.id);
  if (ntWrongIds.length > 0) {
    syncedWrongCount += ntWrongIds.length;
    const bankTexts = paper.newType.optionBank.map((b) => b.text);
    passages.push({
      id: `mock_err_${paper.id}_newtype`,
      examType: 'new_type',
      createdAt: now - 10,
      title: `[整卷模考·新题型] ${paper.newType.title}`,
      topic: paper.newType.topic || paper.yearLabel,
      structure: '整卷模考错题同步',
      wordCount: countEnglishWords(paper.newType.paragraphs.join(' ')),
      paragraphs: [...paper.newType.paragraphs],
      translations: [...paper.newType.translations],
      newTypeSubtype: paper.newType.subtype,
      optionBank: paper.newType.optionBank.map((b) => ({ ...b })),
      questions: paper.newType.questions.map((q, idx) => ({
        id: q.id,
        index: idx,
        type: q.type,
        stem: `(${q.number}) ${q.stem}`,
        options: q.options.length >= 7 ? [...q.options] : bankTexts,
        ...(q.questionTranslation ? { questionTranslation: q.questionTranslation } : {}),
        answer: q.answer,
        evidenceParagraph: q.evidenceParagraph,
        evidenceSentence: q.evidenceSentence,
        explanation: q.explanation
      })),
      embeddedWords: [],
      userAnswers: paper.newType.questions.map((q) =>
        typeof attempt.objectiveAnswers[q.id] === 'number' ? attempt.objectiveAnswers[q.id] : null
      ),
      submitted: true,
      submittedAt: now,
      score: attempt.newTypeScore,
      favorite: false,
      favoriteQuestionIds: [],
      wrongQuestionIds: ntWrongIds
    });
  }

  return { passages, syncedWrongCount };
}
