import {
  sanitizeExamArchive,
  sanitizeExamPresets,
  sanitizeLoreCards,
  sanitizeVocabUpgrades,
  type ExamPreset,
  type FavoriteExamReportItem,
  type LoreCard,
  type ReadingPassageRecord,
  type WritingPart
} from '../examStudio';
import {
  DATA_IMAGE_URI_CLEAN_RE,
  FAVORITE_ID_MAX,
  FAVORITE_LIST_LIMIT,
  STORAGE_KEYS,
  read,
  sanitizeTimestamp,
  write
} from './core';

/** 清洗写译精批报告/范句收藏列表：去重、剔除任何 Base64、按 favoritedAt 倒序保留最新 200 条 */
export function sanitizeFavoriteExamReports(value: unknown): FavoriteExamReportItem[] {
  if (!Array.isArray(value)) return [];
  const clean: FavoriteExamReportItem[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const item = raw as Partial<FavoriteExamReportItem>;
    const id = typeof item.id === 'string' ? item.id.trim().slice(0, FAVORITE_ID_MAX) : '';
    const passageId = typeof item.passageId === 'string' ? item.passageId.trim().slice(0, FAVORITE_ID_MAX) : '';
    const examType: 'translation' | 'writing' = item.examType === 'translation' ? 'translation' : 'writing';
    const title = typeof item.title === 'string'
      ? item.title.replace(DATA_IMAGE_URI_CLEAN_RE, '').trim().slice(0, 160)
      : '';
    const referenceModel = typeof item.referenceModel === 'string'
      ? item.referenceModel.replace(DATA_IMAGE_URI_CLEAN_RE, '').trim().slice(0, 8000)
      : '';
    const overallComment = typeof item.overallComment === 'string'
      ? item.overallComment.replace(DATA_IMAGE_URI_CLEAN_RE, '').trim().slice(0, 2000)
      : '';
    const highlightSentences = Array.isArray(item.highlightSentences)
      ? item.highlightSentences
        .map((s) => (typeof s === 'string' ? s.replace(DATA_IMAGE_URI_CLEAN_RE, '').trim().slice(0, 500) : ''))
        .filter(Boolean)
        .slice(0, 12)
      : [];
    if (!id || (!referenceModel && !highlightSentences.length && !overallComment)) continue;
    const maxScore = Number.isFinite(Number(item.maxScore)) && Number(item.maxScore) > 0
      ? Math.round(Number(item.maxScore) * 10) / 10
      : 15;
    const score = Number.isFinite(Number(item.score))
      ? Math.max(0, Math.min(maxScore, Math.round(Number(item.score) * 10) / 10))
      : 0;
    const bandLabel = typeof item.bandLabel === 'string' ? item.bandLabel.trim().slice(0, 40) : '精批收藏';
    const writingPart: WritingPart | undefined =
      item.writingPart === 'small' || item.writingPart === 'big' ? item.writingPart : undefined;
    const vocabUpgrades = sanitizeVocabUpgrades(item.vocabUpgrades);
    clean.push({
      id,
      passageId: passageId || id,
      examType,
      ...(writingPart ? { writingPart } : {}),
      title: title || (examType === 'translation' ? '英译汉精批' : '英语二写作精批'),
      score,
      maxScore,
      bandLabel: bandLabel || '精批收藏',
      ...(overallComment ? { overallComment } : {}),
      referenceModel,
      ...(highlightSentences.length ? { highlightSentences } : {}),
      ...(vocabUpgrades.length ? { vocabUpgrades } : {}),
      createdAt: sanitizeTimestamp(item.createdAt),
      favoritedAt: sanitizeTimestamp(item.favoritedAt)
    });
  }
  clean.sort((a, b) => (b.favoritedAt - a.favoritedAt) || (b.createdAt - a.createdAt));
  const deduped: FavoriteExamReportItem[] = [];
  const seen = new Set<string>();
  for (const item of clean) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    deduped.push(item);
    if (deduped.length >= FAVORITE_LIST_LIMIT) break;
  }
  return deduped;
}

export function getFavoriteExamReports(): FavoriteExamReportItem[] {
  return sanitizeFavoriteExamReports(read<unknown>(STORAGE_KEYS.favoriteExamReports, []));
}

export function saveFavoriteExamReports(items: FavoriteExamReportItem[]): void {
  write(STORAGE_KEYS.favoriteExamReports, sanitizeFavoriteExamReports(items));
}

export function getExamArchive(): ReadingPassageRecord[] {
  return sanitizeExamArchive(read<unknown>(STORAGE_KEYS.examArchive, []));
}

export function saveExamArchive(list: ReadingPassageRecord[]): void {
  write(STORAGE_KEYS.examArchive, sanitizeExamArchive(list));
}

export function getLoreCards(): LoreCard[] {
  return sanitizeLoreCards(read<unknown>(STORAGE_KEYS.loreCards, []));
}

export function saveLoreCards(cards: LoreCard[]): void {
  write(STORAGE_KEYS.loreCards, sanitizeLoreCards(cards));
}

export function getExamPresets(): ExamPreset[] {
  return sanitizeExamPresets(read<unknown>(STORAGE_KEYS.examPresets, []));
}

export function saveExamPresets(presets: ExamPreset[]): void {
  write(STORAGE_KEYS.examPresets, sanitizeExamPresets(presets));
}
