import type { Sm2Card } from '../sm2';
import { scopesOf } from '../scopes';
import type { DailyStudyLog } from '../heatmap';
import { confusablePairKey, isGenuineConfusable, type ConfusablePairRecord } from '../confusables';
import {
  CUSTOM_WORD_ID_START,
  isCustomWordId,
  normalizeCustomWordTier,
  type CustomWordItem,
  type CustomWordSource
} from '../quiz';
import { getWordById } from '../wordLookup';
import type { WordFavoriteItem } from '../examStudio';
import { mapWordIdV1ToV2 } from '@/data/wordIdMapV1ToV2';
import {
  STORAGE_KEYS,
  read,
  sanitizeTimestamp,
  stripBase64DataImage,
  toNonNegInt,
  write
} from './core';

export type MistakeSource = 'study' | 'quiz' | 'spelling';

export interface MistakeItem {
  wordId: number;
  wrongCount: number;
  lastWrongAt: number;
  sources: MistakeSource[];
}

export interface WordAiNoteItem {
  content: string;
  updatedAt: number;
  source: 'cloud' | 'local';
}

/**
 * 每个背诵块的最好成绩：只保留历史最快的一次每题平均用时。
 * key 形如 lesson:1 / unit:3 / chunk:2 / epic:1 / astra:1，各模式互不覆盖。
 * words 记录当时的词数，避免以后扩词导致旧成绩口径不一致时无从判断。
 * round 是最近一次完整走完这一块时的明细，用来让「再次打开已学完的课」也能看到同一张结算卡。
 */
export interface ScopeRound {
  correct: number;
  answered: number;
  /** 每题平均用时（秒），与结算页的「答对均速」同口径 */
  avg: number;
  /** 本轮总用时（毫秒） */
  elapsedMs: number;
  at: number;
}

/** 这一块拿到的称号：首页进度格里的小圆点要用它上色 */
export interface ScopeRank {
  title: string;
  dot: string;
}

export interface LessonTimeRecord {
  avg: number;
  words: number;
  at: number;
  round?: ScopeRound;
  rank?: ScopeRank;
}

export const CUSTOM_WORDS_LIMIT = 2000;

const DAILY_LOG_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const WORD_FAVORITE_NOTE_MAX = 200;
const WORD_AI_NOTE_MAX = 4000;

const STATUS_RANK: Record<Sm2Card['status'], number> = {
  new: 0,
  learning: 1,
  mastered: 2
};

/**
 * 老版本只按课存，键是纯数字。读档时统一补成 lesson: 前缀；
 * 已经写成新格式的原样保留，认不出的键直接丢掉。
 */
function normalizeTimeKey(key: string): { key: string; legacy: boolean } | null {
  if (/^\d+$/.test(key)) return { key: `lesson:${key}`, legacy: true };
  if (/^(lesson|unit|chunk|epic|astra):\d+$/.test(key)) return { key, legacy: false };
  return null;
}

/**
 * Epic 的切法在 v2.3.1 改过：从「每 1000 词一块」改成「前 20 课 / 后 20 课」。
 * 旧记录的 words 是 1000，对不上新块，读档时直接丢掉——否则会拿 1000 词的均速
 * 去冒充 1466 词那一块的历史最好成绩。
 */
function epicRecordFits(key: string, words: number): boolean {
  const match = /^epic:(\d+)$/.exec(key);
  if (!match) return true;
  const scope = scopesOf('epic')[Number(match[1]) - 1];
  if (!scope) return false;
  return !words || words === scope.words.length;
}

export function chunkRecordFits(key: string): boolean {
  const match = /^chunk:(\d+)$/.exec(key);
  if (!match) return true;
  const id = Number(match[1]);
  return Number.isInteger(id) && id >= 1 && id <= scopesOf('chunk').length;
}

/** 结算明细只接受完整、合法的数字，任何一项不对就别拿它当结算卡 */
function normalizeRound(value: unknown): ScopeRound | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const round = value as Partial<ScopeRound>;
  const correct = Number(round.correct);
  const answered = Number(round.answered);
  const avg = Number(round.avg);
  const elapsedMs = Number(round.elapsedMs);
  if (!Number.isFinite(correct) || !Number.isFinite(answered) || answered <= 0) return undefined;
  if (correct < 0 || correct > answered) return undefined;
  if (!Number.isFinite(avg) || avg <= 0) return undefined;
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0) return undefined;
  return {
    correct: Math.round(correct),
    answered: Math.round(answered),
    avg: Math.round(avg * 1000) / 1000,
    elapsedMs: Math.max(0, Math.round(elapsedMs)),
    at: Number.isFinite(round.at) ? Number(round.at) : 0
  };
}

/** 称号只接受「名字 + 颜色」这一对，缺一个就当没记录，别画一个透明圆点 */
function normalizeRank(value: unknown): ScopeRank | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const rank = value as Partial<ScopeRank>;
  if (typeof rank.title !== 'string' || !rank.title.trim()) return undefined;
  if (typeof rank.dot !== 'string' || !rank.dot.trim()) return undefined;
  return { title: rank.title, dot: rank.dot };
}

function isValidCalendarDateKey(key: string): boolean {
  const match = DAILY_LOG_KEY_PATTERN.exec(key);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

function sanitizeFavoriteNote(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().slice(0, WORD_FAVORITE_NOTE_MAX);
}

function normalizeCustomWordSource(value: unknown): CustomWordSource {
  if (value === 'ai_scan' || value === 'ai_chat' || value === 'reading' || value === 'manual') {
    return value;
  }
  return 'manual';
}

/* ── 学习进度与错题本 ── */

export function getProgress(): Record<string, Sm2Card> {
  const value = read<Record<string, Sm2Card>>(STORAGE_KEYS.progress, {});
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

export function saveProgress(progress: Record<string, Sm2Card>): void {
  write(STORAGE_KEYS.progress, progress);
}

export function getMistakes(): MistakeItem[] {
  const value = read<MistakeItem[]>(STORAGE_KEYS.mistakes, []);
  return Array.isArray(value) ? value : [];
}

export function saveMistakes(mistakes: MistakeItem[]): void {
  write(STORAGE_KEYS.mistakes, mistakes);
}

/**
 * 合并两张映射到同一新词 ID 的 SM-2 卡片，保留学习进度更优的完整卡片。
 * 优先级：status（mastered > learning > new）→ repetitions 更大 → interval 更长 → dueDate 更晚 → ef 更高。
 */
export function mergeSm2Cards(a: Sm2Card, b: Sm2Card): Sm2Card {
  const statusDiff = (STATUS_RANK[b.status] ?? 0) - (STATUS_RANK[a.status] ?? 0);
  if (statusDiff !== 0) return { ...(statusDiff > 0 ? b : a) };
  if (b.repetitions !== a.repetitions) return { ...(b.repetitions > a.repetitions ? b : a) };
  if (b.interval !== a.interval) return { ...(b.interval > a.interval ? b : a) };
  if (b.dueDate !== a.dueDate) return { ...(b.dueDate > a.dueDate ? b : a) };
  if (b.ef !== a.ef) return { ...(b.ef > a.ef ? b : a) };
  return { ...a };
}

/** 将 v1 的学习进度重映射到 v2；冲突卡片按 mergeSm2Cards 取优，无法映射的脏 ID 丢弃。 */
export function migrateProgressV1ToV2(
  progress: Record<string, Sm2Card>,
  mapper: (oldId: number) => number | null = mapWordIdV1ToV2
): Record<string, Sm2Card> {
  const migrated: Record<string, Sm2Card> = {};
  for (const [rawKey, card] of Object.entries(progress)) {
    if (!/^\d+$/.test(rawKey) || !card || typeof card !== 'object') continue;
    const oldId = Number(rawKey);
    const newId = isCustomWordId(oldId) ? oldId : mapper(oldId);
    if (newId === null || !Number.isInteger(newId) || newId < 1) continue;
    const nextCard: Sm2Card = { ...card, wordId: newId };
    const targetKey = String(newId);
    migrated[targetKey] = migrated[targetKey]
      ? mergeSm2Cards(migrated[targetKey], nextCard)
      : nextCard;
  }
  return migrated;
}

/** 将 v1 的错题本重映射到 v2；同词合并（wrongCount 求和、lastWrongAt 取最大、sources 去重并集），脏 ID 丢弃。 */
export function migrateMistakesV1ToV2(
  mistakes: MistakeItem[],
  mapper: (oldId: number) => number | null = mapWordIdV1ToV2
): MistakeItem[] {
  const merged = new Map<number, MistakeItem>();
  for (const item of mistakes) {
    if (!item || !Number.isInteger(item.wordId)) continue;
    const newId = isCustomWordId(item.wordId) ? item.wordId : mapper(item.wordId);
    if (newId === null || !Number.isInteger(newId) || newId < 1) continue;
    const wrongCount = Number.isFinite(item.wrongCount) ? item.wrongCount : 0;
    const lastWrongAt = Number.isFinite(item.lastWrongAt) ? item.lastWrongAt : 0;
    const sources = Array.isArray(item.sources) ? item.sources : [];
    const existing = merged.get(newId);
    if (existing) {
      existing.wrongCount += wrongCount;
      existing.lastWrongAt = Math.max(existing.lastWrongAt, lastWrongAt);
      for (const source of sources) {
        if (!existing.sources.includes(source)) existing.sources.push(source);
      }
    } else {
      merged.set(newId, {
        wordId: newId,
        wrongCount,
        lastWrongAt,
        sources: [...new Set(sources)]
      });
    }
  }
  return [...merged.values()];
}

/* ── 永久错次账本 ── */

/** 清洗永久错次账本：只保留正整数 key（无前导零）与正整数 count。 */
export function sanitizeWrongCounts(value: unknown): Record<string, number> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const clean: Record<string, number> = {};
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (!/^[1-9]\d*$/.test(key)) continue;
    if (typeof raw !== 'number' || !Number.isInteger(raw) || raw <= 0) continue;
    clean[key] = raw;
  }
  return clean;
}

/** 将 v1 的永久错次账本重映射到 v2；映射到同一代表词时错次相加，脏 ID 丢弃。 */
export function migrateWrongCountsV1ToV2(
  counts: Record<string, number>,
  mapper: (oldId: number) => number | null = mapWordIdV1ToV2
): Record<string, number> {
  const migrated: Record<string, number> = {};
  for (const [rawKey, rawCount] of Object.entries(counts)) {
    if (!/^[1-9]\d*$/.test(rawKey)) continue;
    if (typeof rawCount !== 'number' || !Number.isInteger(rawCount) || rawCount <= 0) continue;
    const oldId = Number(rawKey);
    const newId = isCustomWordId(oldId) ? oldId : mapper(oldId);
    if (newId === null || !Number.isInteger(newId) || newId < 1) continue;
    const targetKey = String(newId);
    migrated[targetKey] = (migrated[targetKey] || 0) + rawCount;
  }
  return migrated;
}

export function getWrongCounts(): Record<string, number> {
  return sanitizeWrongCounts(read<unknown>(STORAGE_KEYS.wrongCounts, {}));
}

export function saveWrongCounts(counts: Record<string, number>): void {
  write(STORAGE_KEYS.wrongCounts, sanitizeWrongCounts(counts));
}

/** 从历史 progress.lapses 与 mistakes.wrongCount 无损回填永久错次种子（取两者最大值，仅保留 > 0）。 */
export function seedWrongCountsFromLegacy(
  progress: Record<string, Sm2Card>,
  mistakes: MistakeItem[]
): Record<string, number> {
  const seeded: Record<string, number> = {};
  for (const [rawKey, card] of Object.entries(progress)) {
    if (!/^[1-9]\d*$/.test(rawKey) || !card || typeof card !== 'object') continue;
    const lapses = toNonNegInt(card.lapses);
    if (lapses > 0) seeded[rawKey] = Math.max(seeded[rawKey] || 0, lapses);
  }
  for (const item of mistakes) {
    if (!item || !Number.isInteger(item.wordId) || item.wordId < 1) continue;
    const key = String(item.wordId);
    const wrongCount = toNonNegInt(item.wrongCount);
    if (wrongCount > 0) seeded[key] = Math.max(seeded[key] || 0, wrongCount);
  }
  return seeded;
}

/* ── 每日学习日志 ── */

/** 清洗每日学习日志：只保留合法 YYYY-MM-DD 键与非负整数，并纠正 correct + wrong <= studied 与 nemesisCleared <= correct。 */
export function sanitizeDailyLog(value: unknown): Record<string, DailyStudyLog> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const clean: Record<string, DailyStudyLog> = {};
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (!isValidCalendarDateKey(key)) continue;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const entry = raw as Partial<DailyStudyLog>;
    const studied = toNonNegInt(entry.studied);
    const correct = Math.min(toNonNegInt(entry.correct), studied);
    const wrong = Math.min(toNonNegInt(entry.wrong), Math.max(0, studied - correct));
    const nemesisCleared = Math.min(toNonNegInt(entry.nemesisCleared), correct);
    const item: DailyStudyLog = { studied, correct, wrong, nemesisCleared };
    const maxCombo = Math.min(toNonNegInt(entry.maxCombo), correct);
    if (maxCombo > 0) item.maxCombo = maxCombo;
    const wrongWords = sanitizeWrongCounts(entry.wrongWords);
    if (Object.keys(wrongWords).length > 0) item.wrongWords = wrongWords;
    clean[key] = item;
  }
  return clean;
}

export function getDailyLog(): Record<string, DailyStudyLog> {
  return sanitizeDailyLog(read<unknown>(STORAGE_KEYS.dailyLog, {}));
}

export function saveDailyLog(log: Record<string, DailyStudyLog>): void {
  write(STORAGE_KEYS.dailyLog, sanitizeDailyLog(log));
}

/* ── 易混词对账本 ── */

/** 清洗易混词对账本：确保 wordIdA < wordIdB、count >= 1、key 规范化、合并重复项，并默认剔除词库内非真实易混词对。 */
export function sanitizeConfusables(
  value: unknown,
  options: { requireGenuine?: boolean } = {}
): ConfusablePairRecord[] {
  if (!Array.isArray(value)) return [];
  const requireGenuine = options.requireGenuine !== false;
  const merged = new Map<string, ConfusablePairRecord>();
  for (const raw of value) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const candidate = raw as Partial<ConfusablePairRecord>;
    const idA = candidate.wordIdA;
    const idB = candidate.wordIdB;
    const count = candidate.count;
    if (
      typeof idA !== 'number' || !Number.isInteger(idA) || idA < 1 ||
      typeof idB !== 'number' || !Number.isInteger(idB) || idB < 1 ||
      idA === idB
    ) {
      continue;
    }
    if (typeof count !== 'number' || !Number.isInteger(count) || count < 1) continue;
    const wordIdA = Math.min(idA, idB);
    const wordIdB = Math.max(idA, idB);
    if (requireGenuine) {
      const wA = getWordById(wordIdA);
      const wB = getWordById(wordIdB);
      if (wA && wB && !isGenuineConfusable(wA.word, wB.word)) continue;
    }
    const key = confusablePairKey(wordIdA, wordIdB);
    const lastConfusedAt = typeof candidate.lastConfusedAt === 'number' && Number.isFinite(candidate.lastConfusedAt) && candidate.lastConfusedAt > 0
      ? Math.floor(candidate.lastConfusedAt)
      : 0;
    const visualTwin = candidate.visualTwin === true;
    const existing = merged.get(key);
    if (existing) {
      existing.count += count;
      existing.lastConfusedAt = Math.max(existing.lastConfusedAt, lastConfusedAt);
      existing.visualTwin = existing.visualTwin || visualTwin;
    } else {
      merged.set(key, {
        key,
        wordIdA,
        wordIdB,
        count,
        lastConfusedAt,
        visualTwin
      });
    }
  }
  return [...merged.values()];
}

/** 将 v1 易混词对重映射到 v2：映射后若 a === b 或脏 ID 则丢弃，同 key 合并。 */
export function migrateConfusablesV1ToV2(
  list: ConfusablePairRecord[],
  mapper: (oldId: number) => number | null = mapWordIdV1ToV2
): ConfusablePairRecord[] {
  const merged = new Map<string, ConfusablePairRecord>();
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    if (
      typeof item.wordIdA !== 'number' || !Number.isInteger(item.wordIdA) || item.wordIdA < 1 ||
      typeof item.wordIdB !== 'number' || !Number.isInteger(item.wordIdB) || item.wordIdB < 1
    ) {
      continue;
    }
    const count = typeof item.count === 'number' && Number.isInteger(item.count) && item.count >= 1
      ? item.count
      : 0;
    if (count < 1) continue;
    const mappedA = isCustomWordId(item.wordIdA) ? item.wordIdA : mapper(item.wordIdA);
    const mappedB = isCustomWordId(item.wordIdB) ? item.wordIdB : mapper(item.wordIdB);
    if (
      mappedA === null || !Number.isInteger(mappedA) || mappedA < 1 ||
      mappedB === null || !Number.isInteger(mappedB) || mappedB < 1 ||
      mappedA === mappedB
    ) {
      continue;
    }
    const wordIdA = Math.min(mappedA, mappedB);
    const wordIdB = Math.max(mappedA, mappedB);
    const key = confusablePairKey(wordIdA, wordIdB);
    const lastConfusedAt = typeof item.lastConfusedAt === 'number' && Number.isFinite(item.lastConfusedAt) && item.lastConfusedAt > 0
      ? Math.floor(item.lastConfusedAt)
      : 0;
    const visualTwin = item.visualTwin === true;
    const existing = merged.get(key);
    if (existing) {
      existing.count += count;
      existing.lastConfusedAt = Math.max(existing.lastConfusedAt, lastConfusedAt);
      existing.visualTwin = existing.visualTwin || visualTwin;
    } else {
      merged.set(key, {
        key,
        wordIdA,
        wordIdB,
        count,
        lastConfusedAt,
        visualTwin
      });
    }
  }
  return [...merged.values()];
}

export function getConfusables(): ConfusablePairRecord[] {
  const raw = read<unknown>(STORAGE_KEYS.confusables, []);
  const cleaned = sanitizeConfusables(raw);
  if (Array.isArray(raw) && raw.length !== cleaned.length) {
    write(STORAGE_KEYS.confusables, cleaned);
  }
  return cleaned;
}

export function saveConfusables(list: ConfusablePairRecord[]): void {
  write(STORAGE_KEYS.confusables, sanitizeConfusables(list));
}

/* ── 课次成绩与测验范围 ── */

/** 清洗成绩记录，非法条目直接丢掉，迁移期新格式优先。 */
export function sanitizeLessonTimes(value: unknown): Record<string, LessonTimeRecord> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const clean: Record<string, LessonTimeRecord> = {};
  for (const [rawKey, item] of Object.entries(value as Record<string, LessonTimeRecord>)) {
    if (!item || typeof item !== 'object') continue;
    if (!Number.isFinite(item.avg) || item.avg <= 0) continue;
    const normalized = normalizeTimeKey(rawKey);
    if (!normalized) continue;
    const words = Number.isFinite(item.words) ? Number(item.words) : 0;
    if (!epicRecordFits(normalized.key, words)) continue;
    if (!chunkRecordFits(normalized.key)) continue;
    // 迁移期新旧键可能共存，新格式优先，旧键不覆盖已有成绩
    if (normalized.legacy && clean[normalized.key]) continue;
    const round = normalizeRound(item.round);
    const rank = normalizeRank(item.rank);
    clean[normalized.key] = {
      avg: Number(item.avg),
      words,
      at: Number.isFinite(item.at) ? Number(item.at) : 0,
      ...(round ? { round } : {}),
      ...(rank ? { rank } : {})
    };
  }
  return clean;
}

export function getLessonTimes(): Record<string, LessonTimeRecord> {
  return sanitizeLessonTimes(read<unknown>(STORAGE_KEYS.lessonTime, {}));
}

export function saveLessonTimes(records: Record<string, LessonTimeRecord>): void {
  write(STORAGE_KEYS.lessonTime, records);
}

/**
 * 快速测验的抽查范围。
 * 第一次进来默认全选 40 课，之后记住上次勾的那几课。
 */
export function getQuizLessons(): number[] {
  const total = scopesOf('lesson').length;
  const all = Array.from({ length: total }, (_, position) => position + 1);
  const value = read<unknown>(STORAGE_KEYS.quizScope, null);
  if (!Array.isArray(value)) return all;
  const picked = new Set<number>();
  for (const item of value) {
    const lesson = Number(item);
    if (Number.isInteger(lesson) && lesson >= 1 && lesson <= total) picked.add(lesson);
  }
  return picked.size ? [...picked].sort((left, right) => left - right) : all;
}

export function saveQuizLessons(lessons: number[]): void {
  const total = scopesOf('lesson').length;
  const picked = [...new Set(lessons.filter((lesson) => Number.isInteger(lesson) && lesson >= 1 && lesson <= total))]
    .sort((left, right) => left - right);
  if (!picked.length) return;
  write(STORAGE_KEYS.quizScope, picked);
}

/* ── 单词收藏 / 已会词表 / 单词 AI 助记 ── */

/** 清洗单词收藏表：只保留正整数 key，清洗 addedAt 与 note（<= 200 字）。 */
export function sanitizeWordFavorites(value: unknown): Record<string, WordFavoriteItem> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const clean: Record<string, WordFavoriteItem> = {};
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (!/^[1-9]\d*$/.test(key)) continue;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const entry = raw as Partial<WordFavoriteItem>;
    const addedAt = sanitizeTimestamp(entry.addedAt);
    const note = sanitizeFavoriteNote(entry.note);
    clean[key] = note ? { addedAt, note } : { addedAt };
  }
  return clean;
}

/** 将 v1 的单词收藏表重映射到 v2；合入同代表词时保留较早 addedAt 与非空 note。 */
export function migrateWordFavoritesV1ToV2(
  favs: Record<string, WordFavoriteItem>,
  mapper: (oldId: number) => number | null = mapWordIdV1ToV2
): Record<string, WordFavoriteItem> {
  const migrated: Record<string, WordFavoriteItem> = {};
  for (const [rawKey, raw] of Object.entries(favs)) {
    if (!/^[1-9]\d*$/.test(rawKey)) continue;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const oldId = Number(rawKey);
    const newId = isCustomWordId(oldId) ? oldId : mapper(oldId);
    if (newId === null || !Number.isInteger(newId) || newId < 1) continue;
    const targetKey = String(newId);
    const addedAt = sanitizeTimestamp(raw.addedAt);
    const note = sanitizeFavoriteNote(raw.note);
    const existing = migrated[targetKey];
    if (existing) {
      const mergedAddedAt =
        existing.addedAt > 0 && addedAt > 0
          ? Math.min(existing.addedAt, addedAt)
          : (existing.addedAt > 0 ? existing.addedAt : addedAt);
      const mergedNote = existing.note || note;
      migrated[targetKey] = mergedNote
        ? { addedAt: mergedAddedAt, note: mergedNote }
        : { addedAt: mergedAddedAt };
    } else {
      migrated[targetKey] = note ? { addedAt, note } : { addedAt };
    }
  }
  return migrated;
}

export function getWordFavorites(): Record<string, WordFavoriteItem> {
  return sanitizeWordFavorites(read<unknown>(STORAGE_KEYS.wordFavorites, {}));
}

export function saveWordFavorites(favs: Record<string, WordFavoriteItem>): void {
  write(STORAGE_KEYS.wordFavorites, sanitizeWordFavorites(favs));
}

/** 清洗已学会词表：兼容 number[] 与 Record<string, number>，只保留正整数词 ID。 */
export function sanitizeKnownWords(value: unknown): Record<string, number> {
  const clean: Record<string, number> = {};
  if (Array.isArray(value)) {
    for (const item of value) {
      if (typeof item === 'number' && Number.isInteger(item) && item >= 1) {
        const key = String(item);
        if (!(key in clean)) clean[key] = 0;
      }
    }
    return clean;
  }
  if (!value || typeof value !== 'object') return clean;
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (!/^[1-9]\d*$/.test(key)) continue;
    clean[key] = sanitizeTimestamp(raw);
  }
  return clean;
}

/** 将 v1 已学会词表重映射到 v2；冲突合并保留较早标记时间戳。 */
export function migrateKnownWordsV1ToV2(
  known: Record<string, number>,
  mapper: (oldId: number) => number | null = mapWordIdV1ToV2
): Record<string, number> {
  const migrated: Record<string, number> = {};
  for (const [rawKey, rawTs] of Object.entries(known)) {
    if (!/^[1-9]\d*$/.test(rawKey)) continue;
    const oldId = Number(rawKey);
    const newId = isCustomWordId(oldId) ? oldId : mapper(oldId);
    if (newId === null || !Number.isInteger(newId) || newId < 1) continue;
    const targetKey = String(newId);
    const ts = sanitizeTimestamp(rawTs);
    if (targetKey in migrated) {
      const existing = migrated[targetKey];
      migrated[targetKey] = existing > 0 && ts > 0
        ? Math.min(existing, ts)
        : (existing > 0 ? existing : ts);
    } else {
      migrated[targetKey] = ts;
    }
  }
  return migrated;
}

export function getKnownWords(): Record<string, number> {
  return sanitizeKnownWords(read<unknown>(STORAGE_KEYS.knownWords, {}));
}

export function saveKnownWords(known: Record<string, number>): void {
  write(STORAGE_KEYS.knownWords, sanitizeKnownWords(known));
}

/** 清洗 AI 助记词表：裁剪 content 非空且 <= 4000 字，source 限定 'cloud' | 'local'。 */
export function sanitizeWordAiNotes(value: unknown): Record<string, WordAiNoteItem> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const clean: Record<string, WordAiNoteItem> = {};
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (!/^[1-9]\d*$/.test(key)) continue;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const entry = raw as Partial<WordAiNoteItem>;
    const content = typeof entry.content === 'string' ? entry.content.trim().slice(0, WORD_AI_NOTE_MAX) : '';
    if (!content) continue;
    const updatedAt = sanitizeTimestamp(entry.updatedAt);
    const source: 'cloud' | 'local' = entry.source === 'cloud' ? 'cloud' : 'local';
    clean[key] = { content, updatedAt, source };
  }
  return clean;
}

/** 将 v1 AI 助记重映射到 v2；冲突合并保留较新 updatedAt。 */
export function migrateWordAiNotesV1ToV2(
  notes: Record<string, WordAiNoteItem>,
  mapper: (oldId: number) => number | null = mapWordIdV1ToV2
): Record<string, WordAiNoteItem> {
  const migrated: Record<string, WordAiNoteItem> = {};
  for (const [rawKey, raw] of Object.entries(notes)) {
    if (!/^[1-9]\d*$/.test(rawKey)) continue;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const content = typeof raw.content === 'string' ? raw.content.trim().slice(0, WORD_AI_NOTE_MAX) : '';
    if (!content) continue;
    const oldId = Number(rawKey);
    const newId = isCustomWordId(oldId) ? oldId : mapper(oldId);
    if (newId === null || !Number.isInteger(newId) || newId < 1) continue;
    const targetKey = String(newId);
    const updatedAt = sanitizeTimestamp(raw.updatedAt);
    const source: 'cloud' | 'local' = raw.source === 'cloud' ? 'cloud' : 'local';
    const existing = migrated[targetKey];
    if (!existing || updatedAt >= existing.updatedAt) {
      migrated[targetKey] = { content, updatedAt, source };
    }
  }
  return migrated;
}

export function getWordAiNotes(): Record<string, WordAiNoteItem> {
  return sanitizeWordAiNotes(read<unknown>(STORAGE_KEYS.wordAiNotes, {}));
}

export function saveWordAiNotes(notes: Record<string, WordAiNoteItem>): void {
  write(STORAGE_KEYS.wordAiNotes, sanitizeWordAiNotes(notes));
}

/* ── 用户扩展生词库 ── */

/**
 * 清洗用户扩展生词库：
 * - 强制 id >= CUSTOM_WORD_ID_START、unit = 0、lesson = 0、isCustom = true
 * - tier 归一为 'extended' | 'beyond'
 * - 按 word.toLowerCase() 与 id 去重、软上限 2000 条
 * - 剥离任何 data:image/ Base64 字符串
 */
export function sanitizeCustomWords(value: unknown): CustomWordItem[] {
  if (!Array.isArray(value)) return [];
  let maxValidId = CUSTOM_WORD_ID_START - 1;
  for (const raw of value) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const rawId = (raw as Partial<CustomWordItem>).id;
    if (typeof rawId === 'number' && isCustomWordId(rawId) && rawId > maxValidId) {
      maxValidId = rawId;
    }
  }

  let nextAutoId = maxValidId;
  const clean: CustomWordItem[] = [];
  const seenIds = new Set<number>();
  const seenWords = new Set<string>();

  for (const raw of value) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const item = raw as Partial<CustomWordItem>;
    const word = typeof item.word === 'string'
      ? stripBase64DataImage(item.word).replace(/\s+/g, ' ').trim().slice(0, 80)
      : '';
    const meaning = typeof item.meaning === 'string'
      ? stripBase64DataImage(item.meaning).trim().slice(0, 400)
      : '';
    if (!word || !meaning) continue;
    const lowerWord = word.toLowerCase();
    if (seenWords.has(lowerWord)) continue;

    let id: number;
    if (typeof item.id === 'number' && isCustomWordId(item.id)) {
      if (seenIds.has(item.id)) continue;
      id = item.id;
    } else {
      nextAutoId += 1;
      while (seenIds.has(nextAutoId)) nextAutoId += 1;
      id = nextAutoId;
    }

    seenIds.add(id);
    seenWords.add(lowerWord);

    const phonetic = typeof item.phonetic === 'string'
      ? stripBase64DataImage(item.phonetic).trim().slice(0, 80)
      : '';
    const pos = typeof item.pos === 'string'
      ? stripBase64DataImage(item.pos).trim().slice(0, 40)
      : '';
    const example = typeof item.example === 'string'
      ? stripBase64DataImage(item.example).trim().slice(0, 500)
      : '';
    const note = typeof item.note === 'string'
      ? stripBase64DataImage(item.note).trim().slice(0, 500)
      : '';
    const createdAt = sanitizeTimestamp(item.createdAt);
    const updatedAt = sanitizeTimestamp(item.updatedAt) || createdAt;

    clean.push({
      id,
      word,
      phonetic,
      pos,
      meaning,
      unit: 0,
      lesson: 0,
      isCustom: true,
      tier: normalizeCustomWordTier(item.tier),
      ...(example ? { example } : {}),
      ...(note ? { note } : {}),
      source: normalizeCustomWordSource(item.source),
      createdAt,
      updatedAt
    });
    if (clean.length >= CUSTOM_WORDS_LIMIT) break;
  }
  return clean;
}

export function getCustomWords(): CustomWordItem[] {
  return sanitizeCustomWords(read<unknown>(STORAGE_KEYS.customWords, []));
}

export function saveCustomWords(list: CustomWordItem[]): void {
  write(STORAGE_KEYS.customWords, sanitizeCustomWords(list));
}
