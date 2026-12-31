import {
  STORY_HISTORY_LIMIT,
  normalizeStoryStyle,
  sanitizeStoryLoreIds,
  sanitizeStoryLoreNames,
  type StoryRecord,
  type StoryStyle
} from '../storyTheater';
import {
  DEFAULT_RADIO_PREFS,
  normalizeRadioPrefs,
  type RadioPrefs
} from '../wordRadio';
import {
  FAVORITE_ID_MAX,
  FAVORITE_LIST_LIMIT,
  STORAGE_KEYS,
  read,
  sanitizeTimestamp,
  write
} from './core';

export interface FavoriteAiReplyItem {
  id: string;
  content: string;
  createdAt: number;
  favoritedAt: number;
  contextLabel?: string;
  model?: string;
  source?: 'panel' | 'orb';
}

export interface FavoriteStoryItem {
  id: string;
  createdAt: number;
  style: StoryStyle;
  wordIds: number[];
  words: string[];
  content: string;
  favoritedAt: number;
  loreCardIds?: string[];
  loreNames?: string[];
}

const FAVORITE_META_MAX = 120;
const FAVORITE_AI_CONTENT_MAX = 16000;
const FAVORITE_STORY_CONTENT_MAX = 8000;

function normalizeFavoriteContentKey(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/** 清洗故事剧场历史记录：保留合法条目、按时间倒序去重并截断最新 20 篇。 */
export function sanitizeStoryHistory(value: unknown): StoryRecord[] {
  if (!Array.isArray(value)) return [];
  const clean: StoryRecord[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const item = raw as Partial<StoryRecord>;
    const id = typeof item.id === 'string' ? item.id.trim() : '';
    const content = typeof item.content === 'string' ? item.content.trim() : '';
    if (!id || !content) continue;
    const createdAt = typeof item.createdAt === 'number' && Number.isFinite(item.createdAt) && item.createdAt >= 0
      ? Math.floor(item.createdAt)
      : 0;
    const wordIds: number[] = [];
    const seenIds = new Set<number>();
    if (Array.isArray(item.wordIds)) {
      for (const wid of item.wordIds) {
        if (typeof wid === 'number' && Number.isInteger(wid) && wid > 0 && !seenIds.has(wid)) {
          seenIds.add(wid);
          wordIds.push(wid);
        }
      }
    }
    const words: string[] = [];
    if (Array.isArray(item.words)) {
      for (const w of item.words) {
        if (typeof w === 'string' && w.trim()) words.push(w.trim());
      }
    }
    const loreCardIds = sanitizeStoryLoreIds(item.loreCardIds);
    const loreNames = sanitizeStoryLoreNames(item.loreNames);
    clean.push({
      id,
      createdAt,
      style: normalizeStoryStyle(item.style),
      wordIds,
      words,
      content,
      ...(loreCardIds.length ? { loreCardIds } : {}),
      ...(loreNames.length ? { loreNames } : {})
    });
  }
  clean.sort((a, b) => b.createdAt - a.createdAt);
  const deduped: StoryRecord[] = [];
  const seen = new Set<string>();
  for (const item of clean) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    deduped.push(item);
    if (deduped.length >= STORY_HISTORY_LIMIT) break;
  }
  return deduped;
}

export function getStoryHistory(): StoryRecord[] {
  return sanitizeStoryHistory(read<unknown>(STORAGE_KEYS.storyHistory, []));
}

export function saveStoryHistory(records: StoryRecord[]): void {
  write(STORAGE_KEYS.storyHistory, sanitizeStoryHistory(records));
}

export function appendStoryRecord(record: StoryRecord): StoryRecord[] {
  const next = sanitizeStoryHistory([record, ...getStoryHistory()]);
  write(STORAGE_KEYS.storyHistory, next);
  return next;
}

export function deleteStoryRecord(id: string): StoryRecord[] {
  const target = id.trim();
  const next = getStoryHistory().filter((item) => item.id !== target);
  write(STORAGE_KEYS.storyHistory, next);
  return next;
}

export function getRadioPrefs(): RadioPrefs {
  return normalizeRadioPrefs(read<unknown>(STORAGE_KEYS.radioPrefs, DEFAULT_RADIO_PREFS));
}

export function saveRadioPrefs(prefs: RadioPrefs): void {
  write(STORAGE_KEYS.radioPrefs, normalizeRadioPrefs(prefs));
}

/** 清洗 AI 回复收藏列表：去重（按 id 与归一化 content）、字段与长度防脏、按 favoritedAt 倒序保留最新 200 条。 */
export function sanitizeFavoriteAiReplies(value: unknown): FavoriteAiReplyItem[] {
  if (!Array.isArray(value)) return [];
  const clean: FavoriteAiReplyItem[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const item = raw as Partial<FavoriteAiReplyItem>;
    const id = typeof item.id === 'string' ? item.id.trim().slice(0, FAVORITE_ID_MAX) : '';
    const content = typeof item.content === 'string' ? item.content.trim().slice(0, FAVORITE_AI_CONTENT_MAX) : '';
    if (!id || !content) continue;
    const createdAt = sanitizeTimestamp(item.createdAt);
    const favoritedAt = sanitizeTimestamp(item.favoritedAt);
    const contextLabel = typeof item.contextLabel === 'string'
      ? item.contextLabel.trim().slice(0, FAVORITE_META_MAX)
      : '';
    const model = typeof item.model === 'string'
      ? item.model.trim().slice(0, FAVORITE_META_MAX)
      : '';
    const source: 'panel' | 'orb' | undefined = item.source === 'panel' || item.source === 'orb'
      ? item.source
      : undefined;
    clean.push({
      id,
      content,
      createdAt,
      favoritedAt,
      ...(contextLabel ? { contextLabel } : {}),
      ...(model ? { model } : {}),
      ...(source ? { source } : {})
    });
  }
  clean.sort((a, b) => (b.favoritedAt - a.favoritedAt) || (b.createdAt - a.createdAt));
  const deduped: FavoriteAiReplyItem[] = [];
  const seenIds = new Set<string>();
  const seenContents = new Set<string>();
  for (const item of clean) {
    const contentKey = normalizeFavoriteContentKey(item.content);
    if (seenIds.has(item.id) || seenContents.has(contentKey)) continue;
    seenIds.add(item.id);
    seenContents.add(contentKey);
    deduped.push(item);
    if (deduped.length >= FAVORITE_LIST_LIMIT) break;
  }
  return deduped;
}

export function getFavoriteAiReplies(): FavoriteAiReplyItem[] {
  return sanitizeFavoriteAiReplies(read<unknown>(STORAGE_KEYS.favoriteAiReplies, []));
}

export function saveFavoriteAiReplies(items: FavoriteAiReplyItem[]): void {
  write(STORAGE_KEYS.favoriteAiReplies, sanitizeFavoriteAiReplies(items));
}

/** 清洗小剧场收藏列表：去重（按 id）、字段与长度防脏、按 favoritedAt 倒序保留最新 200 条。 */
export function sanitizeFavoriteStories(value: unknown): FavoriteStoryItem[] {
  if (!Array.isArray(value)) return [];
  const clean: FavoriteStoryItem[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const item = raw as Partial<FavoriteStoryItem>;
    const id = typeof item.id === 'string' ? item.id.trim().slice(0, FAVORITE_ID_MAX) : '';
    const content = typeof item.content === 'string' ? item.content.trim().slice(0, FAVORITE_STORY_CONTENT_MAX) : '';
    if (!id || !content) continue;
    const createdAt = sanitizeTimestamp(item.createdAt);
    const favoritedAt = sanitizeTimestamp(item.favoritedAt);
    const wordIds: number[] = [];
    const seenWordIds = new Set<number>();
    if (Array.isArray(item.wordIds)) {
      for (const wid of item.wordIds) {
        if (typeof wid === 'number' && Number.isInteger(wid) && wid > 0 && !seenWordIds.has(wid)) {
          seenWordIds.add(wid);
          wordIds.push(wid);
        }
      }
    }
    const words: string[] = [];
    if (Array.isArray(item.words)) {
      for (const w of item.words) {
        if (typeof w === 'string' && w.trim()) words.push(w.trim());
      }
    }
    const loreCardIds = sanitizeStoryLoreIds(item.loreCardIds);
    const loreNames = sanitizeStoryLoreNames(item.loreNames);
    clean.push({
      id,
      createdAt,
      style: normalizeStoryStyle(item.style),
      wordIds,
      words,
      content,
      favoritedAt,
      ...(loreCardIds.length ? { loreCardIds } : {}),
      ...(loreNames.length ? { loreNames } : {})
    });
  }
  clean.sort((a, b) => (b.favoritedAt - a.favoritedAt) || (b.createdAt - a.createdAt));
  const deduped: FavoriteStoryItem[] = [];
  const seenIds = new Set<string>();
  for (const item of clean) {
    if (seenIds.has(item.id)) continue;
    seenIds.add(item.id);
    deduped.push(item);
    if (deduped.length >= FAVORITE_LIST_LIMIT) break;
  }
  return deduped;
}

export function getFavoriteStories(): FavoriteStoryItem[] {
  return sanitizeFavoriteStories(read<unknown>(STORAGE_KEYS.favoriteStories, []));
}

export function saveFavoriteStories(items: FavoriteStoryItem[]): void {
  write(STORAGE_KEYS.favoriteStories, sanitizeFavoriteStories(items));
}
