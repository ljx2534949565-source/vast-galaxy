/**
 * 存储层统一门面（Facade）。
 * 底层按业务域拆分为 core / vocabStorage / examStorage / aiStorage / settingsStorage / backup，
 * 此处 100% 向后兼容地重导出全部常量、类型与读写方法，保证老路径与备份格式零破坏。
 */
export { SCHEMA_VERSION, STORAGE_KEYS } from './storage/core';

export {
  CUSTOM_WORDS_LIMIT,
  getConfusables,
  getCustomWords,
  getDailyLog,
  getKnownWords,
  getLessonTimes,
  getMistakes,
  getProgress,
  getQuizLessons,
  getWordAiNotes,
  getWordFavorites,
  getWrongCounts,
  mergeSm2Cards,
  migrateConfusablesV1ToV2,
  migrateKnownWordsV1ToV2,
  migrateMistakesV1ToV2,
  migrateProgressV1ToV2,
  migrateWordAiNotesV1ToV2,
  migrateWordFavoritesV1ToV2,
  migrateWrongCountsV1ToV2,
  sanitizeConfusables,
  sanitizeCustomWords,
  sanitizeDailyLog,
  sanitizeKnownWords,
  sanitizeLessonTimes,
  sanitizeWordAiNotes,
  sanitizeWordFavorites,
  sanitizeWrongCounts,
  saveConfusables,
  saveCustomWords,
  saveDailyLog,
  saveKnownWords,
  saveLessonTimes,
  saveMistakes,
  saveProgress,
  saveQuizLessons,
  saveWordAiNotes,
  saveWordFavorites,
  saveWrongCounts,
  seedWrongCountsFromLegacy,
  type LessonTimeRecord,
  type MistakeItem,
  type MistakeSource,
  type ScopeRank,
  type ScopeRound,
  type WordAiNoteItem
} from './storage/vocabStorage';

export {
  getExamArchive,
  getExamPresets,
  getFavoriteExamReports,
  getLoreCards,
  sanitizeFavoriteExamReports,
  saveExamArchive,
  saveExamPresets,
  saveFavoriteExamReports,
  saveLoreCards
} from './storage/examStorage';

export {
  appendStoryRecord,
  deleteStoryRecord,
  getFavoriteAiReplies,
  getFavoriteStories,
  getRadioPrefs,
  getStoryHistory,
  sanitizeFavoriteAiReplies,
  sanitizeFavoriteStories,
  sanitizeStoryHistory,
  saveFavoriteAiReplies,
  saveFavoriteStories,
  saveRadioPrefs,
  saveStoryHistory,
  type FavoriteAiReplyItem,
  type FavoriteStoryItem
} from './storage/aiStorage';

export {
  BG_DIM_DEFAULT,
  BG_DIM_MAX,
  BG_DIM_MIN,
  DEFAULT_HOME_ENTRY_ORDER,
  DIM_PRESETS,
  GLASS_DEFAULT,
  GLASS_MODE_DEFAULT,
  HOME_ENTRY_META,
  clearBackground,
  computeWallpaperId,
  defaultHomeEntryOrder,
  defaultHomeEntryVisibility,
  deleteWallpaper,
  getBackground,
  getPhotoTone,
  getSettings,
  getWallpapers,
  isDefaultHomeEntryOrder,
  isWallpaperUrl,
  normalizeBgDim,
  normalizeGlassMode,
  normalizeHomeEntryOrder,
  normalizeHomeEntryVisibility,
  normalizeTheme,
  replaceWallpaperData,
  saveBackground,
  savePhotoTone,
  saveSettings,
  useWallpaper,
  useWallpaperById,
  wallpaperUsage,
  type BgDim,
  type DimMode,
  type GlassMode,
  type HomeEntryKey,
  type HomeEntryVisibility,
  type Settings,
  type ThemeMode,
  type WallpaperItem
} from './storage/settingsStorage';

export {
  WALLPAPER_ACCENT_CANVAS_SIZE,
  WALLPAPER_ACCENT_FALLBACK_SECONDARY,
  WALLPAPER_ACCENT_FALLBACK_SEED,
  WALLPAPER_ACCENT_MAX_ENTRIES,
  buildWallpaperAccentTheme,
  extractDominantColorFromPixels,
  extractWallpaperAccentFromDataUrl,
  resolveWallpaperAccent,
  sanitizeWallpaperAccentMap,
  sanitizeWallpaperAccentRecord,
  type WallpaperAccentMap,
  type WallpaperAccentRecord,
  type WallpaperAccentThemePair
} from './wallpaperAccent';

export {
  CUSTOM_SYNTAX_LIMIT,
  SYNTAX_STORAGE_KEYS,
  getCustomSyntaxSentences,
  getSyntaxProgress,
  sanitizeCustomSyntaxSentences,
  sanitizeSyntaxProgress,
  saveCustomSyntaxSentences,
  saveSyntaxProgress
} from './storage/syntaxStorage';

export {
  CUSTOM_MOCK_PAPERS_LIMIT,
  MOCK_EXAM_STORAGE_KEYS,
  MOCK_RECORDS_LIMIT,
  getCustomMockPapers,
  getMockExamDraft,
  getMockExamRecords,
  sanitizeCustomMockPapers,
  sanitizeMockExamDraft,
  sanitizeMockExamPaper,
  sanitizeMockExamRecords,
  saveCustomMockPapers,
  saveMockExamDraft,
  saveMockExamRecords
} from './storage/mockExamStorage';

export {
  WRITING_CORPUS_LIMIT,
  WRITING_SKELETON_LIMIT,
  WRITING_VAULT_STORAGE_KEYS,
  ensureWritingVaultSeeded,
  getWritingVaultCorpus,
  getWritingVaultProgress,
  getWritingVaultSkeletons,
  resetWritingVaultToDefaults,
  sanitizeWritingCorpus,
  sanitizeWritingSkeletons,
  sanitizeWritingSm2Progress,
  saveWritingVaultCorpus,
  saveWritingVaultProgress,
  saveWritingVaultSkeletons
} from './storage/writingVaultStorage';

export {
  downloadBackup,
  exportBackup,
  importBackup,
  initStorage,
  migrateSchema,
  type BackupPayload
} from './storage/backup';
