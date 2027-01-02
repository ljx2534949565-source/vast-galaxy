/**
 * 180 分钟整卷计时模考（v6.6）独立存储模块。
 * 使用专属命名空间 ky_mock_v1_*，绝不污染既有词汇进度 STORAGE_KEYS、热力图与长难句数据。
 * 严格遵循 0 Base64 落盘红线与向后兼容清洗规范。
 */

import {
  MOCK_TOTAL_SECONDS,
  computeAttemptTotals,
  createEmptySectionSeconds,
  createInitialSubjectiveEvals,
  roundHalf,
  type MockExamAttemptRecord,
  type MockExamDraft,
  type MockExamMode,
  type MockExamPaper,
  type MockSectionId,
  type MockSectionSeconds,
  type MockSubjectiveDrafts,
  type MockSubjectiveEval,
  type MockSubjectiveKey
} from '@/utils/mockExam';
import { sanitizeSubjectiveGradeReport } from '@/utils/examStudio';
import {
  read,
  remove,
  sanitizeTimestamp,
  stripBase64DataImage,
  toNonNegInt,
  write
} from './core';

export const MOCK_EXAM_STORAGE_KEYS = {
  records: 'ky_mock_v1_records',
  draft: 'ky_mock_v1_draft',
  customPapers: 'ky_mock_v1_papers'
} as const;

export const MOCK_RECORDS_LIMIT = 60;
export const CUSTOM_MOCK_PAPERS_LIMIT = 30;

const VALID_SECTIONS: ReadonlySet<string> = new Set<MockSectionId>([
  'cloze',
  'readingA',
  'newType',
  'translation',
  'writingSmall',
  'writingBig'
]);

function normalizeSectionId(value: unknown): MockSectionId {
  return typeof value === 'string' && VALID_SECTIONS.has(value)
    ? (value as MockSectionId)
    : 'cloze';
}

function normalizeMode(value: unknown): MockExamMode {
  return value === 'practice' ? 'practice' : 'strict';
}

function sanitizeSectionSeconds(raw: unknown): MockSectionSeconds {
  const base = createEmptySectionSeconds();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
  const obj = raw as Record<string, unknown>;
  for (const key of Object.keys(base) as MockSectionId[]) {
    base[key] = toNonNegInt(obj[key]);
  }
  return base;
}

function sanitizeObjectiveAnswers(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const id = String(k || '').trim().slice(0, 64);
    const n = Number(v);
    if (!id || !Number.isInteger(n) || n < 0 || n > 12) continue;
    out[id] = n;
  }
  return out;
}

function sanitizeStringList(raw: unknown, maxItems = 120, maxLen = 96): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const clean = stripBase64DataImage(item).trim().slice(0, maxLen);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= maxItems) break;
  }
  return out;
}

function sanitizeSubjectiveDrafts(raw: unknown): MockSubjectiveDrafts {
  const obj = (raw && typeof raw === 'object' && !Array.isArray(raw)
    ? raw
    : {}) as Record<string, unknown>;
  const cleanText = (v: unknown) =>
    typeof v === 'string' ? stripBase64DataImage(v).slice(0, 8000) : '';
  return {
    translation: cleanText(obj.translation),
    writingSmall: cleanText(obj.writingSmall),
    writingBig: cleanText(obj.writingBig)
  };
}

function sanitizeSubjectiveEval(raw: unknown, maxScore: number): MockSubjectiveEval {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { score: null, maxScore, mode: 'ungraded' };
  }
  const obj = raw as Record<string, unknown>;
  const mode: MockSubjectiveEval['mode'] =
    obj.mode === 'ai' || obj.mode === 'manual' ? obj.mode : 'ungraded';
  const rawScore = obj.score === null || obj.score === undefined ? null : Number(obj.score);
  const score =
    mode !== 'ungraded' && rawScore !== null && Number.isFinite(rawScore)
      ? Math.max(0, Math.min(maxScore, roundHalf(rawScore)))
      : null;
  const aiReport = obj.aiReport ? sanitizeSubjectiveGradeReport(obj.aiReport) : undefined;
  const bandLabel = typeof obj.bandLabel === 'string'
    ? stripBase64DataImage(obj.bandLabel).trim().slice(0, 48)
    : undefined;
  const selfNote = typeof obj.selfNote === 'string'
    ? stripBase64DataImage(obj.selfNote).trim().slice(0, 600)
    : undefined;
  const gradedAt = sanitizeTimestamp(obj.gradedAt);

  return {
    score,
    maxScore,
    mode: score === null ? 'ungraded' : mode,
    ...(bandLabel ? { bandLabel } : {}),
    ...(aiReport ? { aiReport } : {}),
    ...(selfNote ? { selfNote } : {}),
    ...(gradedAt > 0 ? { gradedAt } : {})
  };
}

export function sanitizeMockExamPaper(raw: unknown): MockExamPaper | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  let cleanedObj: Record<string, unknown>;
  try {
    cleanedObj = JSON.parse(stripBase64DataImage(JSON.stringify(raw))) as Record<string, unknown>;
  } catch {
    return null;
  }

  const id = typeof cleanedObj.id === 'string' ? cleanedObj.id.trim().slice(0, 80) : '';
  const title = typeof cleanedObj.title === 'string' ? cleanedObj.title.trim().slice(0, 120) : '';
  if (!id || !title) return null;

  const cloze = cleanedObj.cloze as MockExamPaper['cloze'] | undefined;
  const readingA = cleanedObj.readingA as MockExamPaper['readingA'] | undefined;
  const newType = cleanedObj.newType as MockExamPaper['newType'] | undefined;
  const translation = cleanedObj.translation as MockExamPaper['translation'] | undefined;
  const writingSmall = cleanedObj.writingSmall as MockExamPaper['writingSmall'] | undefined;
  const writingBig = cleanedObj.writingBig as MockExamPaper['writingBig'] | undefined;

  if (
    !cloze || !Array.isArray(cloze.paragraphs) || !Array.isArray(cloze.questions) || cloze.questions.length === 0
    || !Array.isArray(readingA) || readingA.length !== 4
    || !newType || !Array.isArray(newType.optionBank) || !Array.isArray(newType.questions) || newType.questions.length === 0
    || !translation || typeof translation.sourceParagraph !== 'string' || !translation.sourceParagraph.trim()
    || !writingSmall || typeof writingSmall.directions !== 'string' || !writingSmall.directions.trim()
    || !writingBig || typeof writingBig.directions !== 'string' || !writingBig.directions.trim()
  ) {
    return null;
  }

  const source: MockExamPaper['source'] =
    cleanedObj.source === 'builtin' || cleanedObj.source === 'assembled' ? cleanedObj.source : 'custom';
  const difficulty: MockExamPaper['difficulty'] =
    cleanedObj.difficulty === '基础' || cleanedObj.difficulty === '进阶' ? cleanedObj.difficulty : '标准';

  return {
    id,
    title,
    ...(typeof cleanedObj.subtitle === 'string' && cleanedObj.subtitle.trim()
      ? { subtitle: cleanedObj.subtitle.trim().slice(0, 160) }
      : {}),
    yearLabel: typeof cleanedObj.yearLabel === 'string' && cleanedObj.yearLabel.trim()
      ? cleanedObj.yearLabel.trim().slice(0, 32)
      : (source === 'assembled' ? '智能拼卷' : '自定义套卷'),
    difficulty,
    source,
    createdAt: sanitizeTimestamp(cleanedObj.createdAt),
    ...(cleanedObj.assemblyMeta && typeof cleanedObj.assemblyMeta === 'object'
      ? { assemblyMeta: cleanedObj.assemblyMeta as MockExamPaper['assemblyMeta'] }
      : {}),
    cloze,
    readingA,
    newType,
    translation,
    writingSmall,
    writingBig
  };
}

export function sanitizeCustomMockPapers(raw: unknown): MockExamPaper[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: MockExamPaper[] = [];
  for (const entry of raw) {
    const item = sanitizeMockExamPaper(entry);
    if (!item || item.source === 'builtin' || seen.has(item.id)) continue;
    seen.add(item.id);
    out.push(item);
    if (out.length >= CUSTOM_MOCK_PAPERS_LIMIT) break;
  }
  return out.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

export function sanitizeMockExamDraft(raw: unknown): MockExamDraft | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const draftId = typeof obj.draftId === 'string' ? obj.draftId.trim().slice(0, 80) : '';
  const paperId = typeof obj.paperId === 'string' ? obj.paperId.trim().slice(0, 80) : '';
  if (!draftId || !paperId) return null;

  const totalSeconds = toNonNegInt(obj.totalSeconds) || MOCK_TOTAL_SECONDS;
  const remainingSeconds = Math.min(totalSeconds, toNonNegInt(obj.remainingSeconds));
  const rawReadingIdx = Number(obj.activeReadingIndex);
  const activeReadingIndex = Number.isInteger(rawReadingIdx) && rawReadingIdx >= 0 && rawReadingIdx <= 3
    ? rawReadingIdx
    : 0;

  return {
    draftId,
    paperId,
    paperTitle: typeof obj.paperTitle === 'string'
      ? stripBase64DataImage(obj.paperTitle).trim().slice(0, 120)
      : '180 分钟整卷模考',
    mode: normalizeMode(obj.mode),
    startedAt: sanitizeTimestamp(obj.startedAt),
    updatedAt: sanitizeTimestamp(obj.updatedAt),
    totalSeconds,
    remainingSeconds,
    paused: obj.paused === true,
    activeSection: normalizeSectionId(obj.activeSection),
    activeReadingIndex,
    sectionSeconds: sanitizeSectionSeconds(obj.sectionSeconds),
    objectiveAnswers: sanitizeObjectiveAnswers(obj.objectiveAnswers),
    flaggedIds: sanitizeStringList(obj.flaggedIds, 80, 64),
    highlights: sanitizeStringList(obj.highlights, 300, 96),
    subjectiveDrafts: sanitizeSubjectiveDrafts(obj.subjectiveDrafts),
    ...(obj.warned15Min === true ? { warned15Min: true } : {})
  };
}

export function sanitizeMockExamRecords(raw: unknown): MockExamAttemptRecord[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: MockExamAttemptRecord[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const obj = entry as Record<string, unknown>;
    const id = typeof obj.id === 'string' ? obj.id.trim().slice(0, 80) : '';
    const paperId = typeof obj.paperId === 'string' ? obj.paperId.trim().slice(0, 80) : '';
    if (!id || !paperId || seen.has(id)) continue;
    seen.add(id);

    const totalSeconds = toNonNegInt(obj.totalSeconds) || MOCK_TOTAL_SECONDS;
    const remainingSeconds = Math.min(totalSeconds, toNonNegInt(obj.remainingSeconds));
    const usedSeconds = Math.min(totalSeconds, toNonNegInt(obj.usedSeconds) || (totalSeconds - remainingSeconds));

    const clozeScore = Math.max(0, Math.min(10, roundHalf(Number(obj.clozeScore) || 0)));
    const readingAScore = Math.max(0, Math.min(40, roundHalf(Number(obj.readingAScore) || 0)));
    const newTypeScore = Math.max(0, Math.min(10, roundHalf(Number(obj.newTypeScore) || 0)));
    const objectiveScore = Math.max(
      0,
      Math.min(60, roundHalf(Number.isFinite(Number(obj.objectiveScore)) ? Number(obj.objectiveScore) : clozeScore + readingAScore + newTypeScore))
    );

    const rawEvals = (obj.subjectiveEvals && typeof obj.subjectiveEvals === 'object'
      ? obj.subjectiveEvals
      : createInitialSubjectiveEvals()) as Record<string, unknown>;
    const subjectiveEvals: Record<MockSubjectiveKey, MockSubjectiveEval> = {
      translation: sanitizeSubjectiveEval(rawEvals.translation, 15),
      writingSmall: sanitizeSubjectiveEval(rawEvals.writingSmall, 10),
      writingBig: sanitizeSubjectiveEval(rawEvals.writingBig, 15)
    };
    const totals = computeAttemptTotals(objectiveScore, subjectiveEvals);
    const snapshot = obj.paperSnapshot ? sanitizeMockExamPaper(obj.paperSnapshot) : null;
    const mistakesSyncedAt = sanitizeTimestamp(obj.mistakesSyncedAt);

    out.push({
      id,
      paperId,
      paperTitle: typeof obj.paperTitle === 'string'
        ? stripBase64DataImage(obj.paperTitle).trim().slice(0, 120)
        : '考研英语二整卷模考',
      yearLabel: typeof obj.yearLabel === 'string'
        ? stripBase64DataImage(obj.yearLabel).trim().slice(0, 32)
        : '模考卷',
      mode: normalizeMode(obj.mode),
      startedAt: sanitizeTimestamp(obj.startedAt),
      submittedAt: sanitizeTimestamp(obj.submittedAt),
      totalSeconds,
      usedSeconds,
      remainingSeconds,
      sectionSeconds: sanitizeSectionSeconds(obj.sectionSeconds),
      objectiveAnswers: sanitizeObjectiveAnswers(obj.objectiveAnswers),
      flaggedIds: sanitizeStringList(obj.flaggedIds, 80, 64),
      highlights: sanitizeStringList(obj.highlights, 300, 96),
      subjectiveDrafts: sanitizeSubjectiveDrafts(obj.subjectiveDrafts),
      clozeScore,
      readingAScore,
      newTypeScore,
      objectiveScore,
      objectiveCorrectCount: toNonNegInt(obj.objectiveCorrectCount),
      objectiveTotalCount: toNonNegInt(obj.objectiveTotalCount) || 45,
      wrongQuestionIds: sanitizeStringList(obj.wrongQuestionIds, 60, 64),
      subjectiveEvals,
      totalScore: totals.totalScore,
      subjectiveFullyGraded: totals.subjectiveFullyGraded,
      ...(mistakesSyncedAt > 0 ? { mistakesSyncedAt } : {}),
      ...(snapshot ? { paperSnapshot: snapshot } : {})
    });
    if (out.length >= MOCK_RECORDS_LIMIT) break;
  }
  return out.sort((a, b) => (b.submittedAt || 0) - (a.submittedAt || 0));
}

export function getMockExamRecords(): MockExamAttemptRecord[] {
  return sanitizeMockExamRecords(read<unknown>(MOCK_EXAM_STORAGE_KEYS.records, []));
}

export function saveMockExamRecords(records: MockExamAttemptRecord[]): void {
  write(MOCK_EXAM_STORAGE_KEYS.records, sanitizeMockExamRecords(records));
}

export function getMockExamDraft(): MockExamDraft | null {
  return sanitizeMockExamDraft(read<unknown>(MOCK_EXAM_STORAGE_KEYS.draft, null));
}

export function saveMockExamDraft(draft: MockExamDraft | null): void {
  const clean = sanitizeMockExamDraft(draft);
  if (!clean) {
    remove(MOCK_EXAM_STORAGE_KEYS.draft);
    return;
  }
  write(MOCK_EXAM_STORAGE_KEYS.draft, clean);
}

export function getCustomMockPapers(): MockExamPaper[] {
  return sanitizeCustomMockPapers(read<unknown>(MOCK_EXAM_STORAGE_KEYS.customPapers, []));
}

export function saveCustomMockPapers(papers: MockExamPaper[]): void {
  write(MOCK_EXAM_STORAGE_KEYS.customPapers, sanitizeCustomMockPapers(papers));
}
