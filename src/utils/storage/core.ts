export const SCHEMA_VERSION = 2;

export const STORAGE_KEYS = {
  meta: 'ky_v1_meta',
  progress: 'ky_v1_progress',
  mistakes: 'ky_v1_mistakes',
  wrongCounts: 'ky_v1_wrong_counts',
  dailyLog: 'ky_v1_daily_log',
  confusables: 'ky_v1_confusables',
  settings: 'ky_v1_settings',
  background: 'ky_v1_background',
  wallpapers: 'ky_v1_wallpapers',
  lessonTime: 'ky_v1_lesson_time',
  quizScope: 'ky_v1_quiz_scope',
  photoTone: 'ky_v1_photo_tone',
  storyHistory: 'ky_v1_story_history',
  radioPrefs: 'ky_v1_radio_prefs',
  examArchive: 'ky_v1_exam_archive',
  wordFavorites: 'ky_v1_word_favorites',
  loreCards: 'ky_v1_lore_cards',
  examPresets: 'ky_v1_exam_presets',
  knownWords: 'ky_v1_known_words',
  wordAiNotes: 'ky_v1_word_ai_notes',
  favoriteAiReplies: 'ky_v1_favorite_ai_replies',
  favoriteStories: 'ky_v1_favorite_stories',
  favoriteExamReports: 'ky_v1_favorite_exam_reports',
  customWords: 'ky_v1_custom_words'
} as const;

export const DATA_IMAGE_URI_CLEAN_RE = /data:image\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/=]+/gi;
export const DATA_IMAGE_FALLBACK_RE = /data:image\/[^\s"'<>]*/gi;

export const FAVORITE_LIST_LIMIT = 200;
export const FAVORITE_ID_MAX = 120;

export function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function isEmpty(value: unknown): boolean {
  return value === '' || value === null || value === undefined;
}

export function read<T>(key: string, fallback: T): T {
  try {
    const value = uni.getStorageSync(key);
    return isEmpty(value) ? clone(fallback) : (value as T);
  } catch {
    return clone(fallback);
  }
}

export function write<T>(key: string, value: T): void {
  uni.setStorageSync(key, value);
}

export function writeIfEmpty<T>(key: string, value: T): void {
  if (isEmpty(uni.getStorageSync(key))) write(key, value);
}

export function remove(key: string): void {
  uni.removeStorageSync(key);
}

export function toNonNegInt(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 0) return 0;
  return Math.floor(raw);
}

export function sanitizeTimestamp(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0) return 0;
  return Math.floor(raw);
}

export function stripBase64DataImage(text: string): string {
  return text.replace(DATA_IMAGE_URI_CLEAN_RE, '').replace(DATA_IMAGE_FALLBACK_RE, '');
}
