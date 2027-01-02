import type { Sm2Card } from '../sm2';
import type { DailyStudyLog } from '../heatmap';
import type { ConfusablePairRecord } from '../confusables';
import type { CustomWordItem } from '../quiz';
import { syncCustomWordsToLookup } from '../wordLookup';
import type { StoryRecord } from '../storyTheater';
import {
  sanitizeExamArchive,
  sanitizeExamPresets,
  sanitizeLoreCards,
  type ExamPreset,
  type FavoriteExamReportItem,
  type LoreCard,
  type ReadingPassageRecord,
  type WordFavoriteItem
} from '../examStudio';
import { SCHEMA_VERSION, STORAGE_KEYS, isEmpty, read, write, writeIfEmpty } from './core';
import {
  chunkRecordFits,
  getConfusables,
  getCustomWords,
  getDailyLog,
  getKnownWords,
  getLessonTimes,
  getMistakes,
  getProgress,
  getWordAiNotes,
  getWordFavorites,
  getWrongCounts,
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
  saveWordAiNotes,
  saveWordFavorites,
  saveWrongCounts,
  seedWrongCountsFromLegacy,
  type LessonTimeRecord,
  type MistakeItem,
  type WordAiNoteItem
} from './vocabStorage';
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
} from './examStorage';
import {
  getFavoriteAiReplies,
  getFavoriteStories,
  getStoryHistory,
  sanitizeFavoriteAiReplies,
  sanitizeFavoriteStories,
  sanitizeStoryHistory,
  saveFavoriteAiReplies,
  saveFavoriteStories,
  saveStoryHistory,
  type FavoriteAiReplyItem,
  type FavoriteStoryItem
} from './aiStorage';
import {
  defaultSettings,
  getSettings,
  mergeImportedSettings,
  migrateWallpaperHistory,
  purgeRemovedWallpapers,
  saveSettings,
  type Settings
} from './settingsStorage';
import {
  SYNTAX_STORAGE_KEYS,
  getCustomSyntaxSentences,
  getSyntaxProgress,
  sanitizeCustomSyntaxSentences,
  sanitizeSyntaxProgress,
  saveCustomSyntaxSentences,
  saveSyntaxProgress
} from './syntaxStorage';
import type { SyntaxSentence, SyntaxSm2Card } from '../syntaxLab';
import {
  MOCK_EXAM_STORAGE_KEYS,
  getCustomMockPapers,
  getMockExamDraft,
  getMockExamRecords,
  sanitizeCustomMockPapers,
  sanitizeMockExamDraft,
  sanitizeMockExamRecords,
  saveCustomMockPapers,
  saveMockExamDraft,
  saveMockExamRecords
} from './mockExamStorage';
import type {
  MockExamAttemptRecord,
  MockExamDraft,
  MockExamPaper
} from '../mockExam';
import {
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
} from './writingVaultStorage';
import type {
  WritingCorpusItem,
  WritingSkeletonItem,
  WritingSm2Card
} from '../writingVault';

export interface BackupPayload {
  app: 'kaoyan-memory';
  schemaVersion: number;
  exportedAt: string;
  data: {
    progress: Record<string, Sm2Card>;
    mistakes: MistakeItem[];
    wrongCounts?: Record<string, number>;
    dailyLog?: Record<string, DailyStudyLog>;
    confusables?: ConfusablePairRecord[];
    settings: Settings;
    lessonTimes?: Record<string, LessonTimeRecord>;
    storyHistory?: StoryRecord[];
    wordFavorites?: Record<string, WordFavoriteItem>;
    examArchive?: ReadingPassageRecord[];
    loreCards?: LoreCard[];
    examPresets?: ExamPreset[];
    knownWords?: Record<string, number>;
    wordAiNotes?: Record<string, WordAiNoteItem>;
    favoriteAiReplies?: FavoriteAiReplyItem[];
    favoriteStories?: FavoriteStoryItem[];
    favoriteExamReports?: FavoriteExamReportItem[];
    customWords?: CustomWordItem[];
    /** v6.5 长难句拆解室独立进度与自定义句（旧备份缺省时平滑初始化为空） */
    syntaxProgress?: Record<string, SyntaxSm2Card>;
    syntaxCustomSentences?: SyntaxSentence[];
    /** v6.6 180 分钟整卷模考记录、自定义套卷与未交卷草稿（旧备份缺省时平滑初始化为空） */
    mockExamRecords?: MockExamAttemptRecord[];
    mockExamCustomPapers?: MockExamPaper[];
    mockExamDraft?: MockExamDraft | null;
    /** v6.7 纯血写作语料库、考场骨架与 SM-2 默写进度（旧备份缺省时平滑保留/初始化内置默认种子） */
    writingVaultCorpus?: WritingCorpusItem[];
    writingVaultSkeletons?: WritingSkeletonItem[];
    writingVaultProgress?: Record<string, WritingSm2Card>;
  };
}

export function migrateSchema(): void {
  const meta = read<{ schemaVersion?: number; createdAt?: string }>(STORAGE_KEYS.meta, {});
  const version = Number(meta.schemaVersion || 0);
  if (version < 1) {
    const oldProgress = uni.getStorageSync('ky_progress');
    const oldMistakes = uni.getStorageSync('ky_mistakes');
    const oldSettings = uni.getStorageSync('ky_settings');
    if (!isEmpty(oldProgress)) writeIfEmpty(STORAGE_KEYS.progress, oldProgress);
    if (!isEmpty(oldMistakes)) writeIfEmpty(STORAGE_KEYS.mistakes, oldMistakes);
    if (!isEmpty(oldSettings)) writeIfEmpty(STORAGE_KEYS.settings, oldSettings);
  }
  if (version < 2) {
    const progress = getProgress();
    if (Object.keys(progress).length > 0) {
      saveProgress(migrateProgressV1ToV2(progress));
    }
    const mistakes = getMistakes();
    if (mistakes.length > 0) {
      saveMistakes(migrateMistakesV1ToV2(mistakes));
    }
    const wrongCounts = getWrongCounts();
    if (Object.keys(wrongCounts).length > 0) {
      saveWrongCounts(migrateWrongCountsV1ToV2(wrongCounts));
    }
    const rawConfusables = sanitizeConfusables(read<unknown>(STORAGE_KEYS.confusables, []), { requireGenuine: false });
    if (rawConfusables.length > 0) {
      saveConfusables(migrateConfusablesV1ToV2(rawConfusables));
    }
    const wordFavorites = getWordFavorites();
    if (Object.keys(wordFavorites).length > 0) {
      saveWordFavorites(migrateWordFavoritesV1ToV2(wordFavorites));
    }
    const knownWords = getKnownWords();
    if (Object.keys(knownWords).length > 0) {
      saveKnownWords(migrateKnownWordsV1ToV2(knownWords));
    }
    const wordAiNotes = getWordAiNotes();
    if (Object.keys(wordAiNotes).length > 0) {
      saveWordAiNotes(migrateWordAiNotesV1ToV2(wordAiNotes));
    }
    const rawTimes = read<Record<string, LessonTimeRecord>>(STORAGE_KEYS.lessonTime, {});
    if (rawTimes && typeof rawTimes === 'object' && !Array.isArray(rawTimes) && Object.keys(rawTimes).length > 0) {
      const cleaned: Record<string, LessonTimeRecord> = {};
      let changed = false;
      for (const [key, record] of Object.entries(rawTimes)) {
        if (!chunkRecordFits(key)) {
          changed = true;
          continue;
        }
        cleaned[key] = record;
      }
      if (changed) saveLessonTimes(cleaned);
    }
  }
  write(STORAGE_KEYS.meta, {
    schemaVersion: SCHEMA_VERSION,
    createdAt: meta.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString()
  });
}

export function initStorage(): void {
  migrateSchema();
  purgeRemovedWallpapers();
  migrateWallpaperHistory();
  writeIfEmpty(STORAGE_KEYS.progress, {});
  writeIfEmpty(STORAGE_KEYS.mistakes, []);
  if (isEmpty(uni.getStorageSync(STORAGE_KEYS.wrongCounts))) {
    write(STORAGE_KEYS.wrongCounts, seedWrongCountsFromLegacy(getProgress(), getMistakes()));
  }
  writeIfEmpty(STORAGE_KEYS.dailyLog, {});
  writeIfEmpty(STORAGE_KEYS.confusables, []);
  writeIfEmpty(STORAGE_KEYS.settings, defaultSettings());
  writeIfEmpty(STORAGE_KEYS.lessonTime, {});
  writeIfEmpty(STORAGE_KEYS.storyHistory, []);
  writeIfEmpty(STORAGE_KEYS.examArchive, []);
  writeIfEmpty(STORAGE_KEYS.wordFavorites, {});
  writeIfEmpty(STORAGE_KEYS.loreCards, []);
  writeIfEmpty(STORAGE_KEYS.examPresets, []);
  writeIfEmpty(STORAGE_KEYS.knownWords, {});
  writeIfEmpty(STORAGE_KEYS.wordAiNotes, {});
  writeIfEmpty(STORAGE_KEYS.favoriteAiReplies, []);
  writeIfEmpty(STORAGE_KEYS.favoriteStories, []);
  writeIfEmpty(STORAGE_KEYS.favoriteExamReports, []);
  writeIfEmpty(STORAGE_KEYS.customWords, []);
  writeIfEmpty(SYNTAX_STORAGE_KEYS.progress, {});
  writeIfEmpty(SYNTAX_STORAGE_KEYS.customSentences, []);
  writeIfEmpty(MOCK_EXAM_STORAGE_KEYS.records, []);
  writeIfEmpty(MOCK_EXAM_STORAGE_KEYS.customPapers, []);
  ensureWritingVaultSeeded();
  syncCustomWordsToLookup(getCustomWords());
}

export function exportBackup(): string {
  const settings = getSettings();
  const payload: BackupPayload = {
    app: 'kaoyan-memory',
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    data: {
      progress: getProgress(),
      mistakes: getMistakes(),
      wrongCounts: getWrongCounts(),
      dailyLog: getDailyLog(),
      confusables: getConfusables(),
      settings: {
        ...settings,
        // 敏感密钥仅存本机，导出备份时必须置空
        webSearchKey: ''
      },
      lessonTimes: getLessonTimes(),
      storyHistory: getStoryHistory(),
      wordFavorites: getWordFavorites(),
      examArchive: getExamArchive(),
      loreCards: getLoreCards(),
      examPresets: getExamPresets(),
      knownWords: getKnownWords(),
      wordAiNotes: getWordAiNotes(),
      favoriteAiReplies: getFavoriteAiReplies(),
      favoriteStories: getFavoriteStories(),
      favoriteExamReports: getFavoriteExamReports(),
      customWords: getCustomWords(),
      syntaxProgress: getSyntaxProgress(),
      syntaxCustomSentences: getCustomSyntaxSentences(),
      mockExamRecords: getMockExamRecords(),
      mockExamCustomPapers: getCustomMockPapers(),
      mockExamDraft: getMockExamDraft(),
      writingVaultCorpus: getWritingVaultCorpus(),
      writingVaultSkeletons: getWritingVaultSkeletons(),
      writingVaultProgress: getWritingVaultProgress()
    }
  };
  return JSON.stringify(payload, null, 2);
}

function assertBackup(value: unknown): asserts value is BackupPayload {
  if (!value || typeof value !== 'object') throw new Error('备份必须是 JSON 对象');
  const candidate = value as Partial<BackupPayload>;
  if (candidate.app !== 'kaoyan-memory') throw new Error('这不是 Vast Galaxy 备份文件');
  if (!Number.isInteger(candidate.schemaVersion) || Number(candidate.schemaVersion) > SCHEMA_VERSION) {
    throw new Error('备份版本高于当前应用，请升级应用');
  }
  if (!candidate.data || typeof candidate.data !== 'object') throw new Error('备份缺少 data 数据');
  if (!candidate.data.progress || typeof candidate.data.progress !== 'object' || Array.isArray(candidate.data.progress)) {
    throw new Error('学习进度格式不正确');
  }
  if (!Array.isArray(candidate.data.mistakes)) throw new Error('错题本格式不正确');
  for (const [key, card] of Object.entries(candidate.data.progress)) {
    if (!/^\d+$/.test(key) || !card || typeof card !== 'object' || !Number.isFinite(card.dueDate) || !Number.isFinite(card.ef)) {
      throw new Error(`单词 ${key} 的进度数据损坏`);
    }
  }
  for (const item of candidate.data.mistakes) {
    if (!item || !Number.isInteger(item.wordId) || !Number.isFinite(item.wrongCount)) throw new Error('错题记录格式不正确');
  }
}

export function importBackup(json: string): { progressCount: number; mistakeCount: number } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new Error('JSON 无法解析，请检查复制内容');
  }
  assertBackup(parsed);
  // 关键顺序：必须先恢复 customWords 并同步到 wordLookup，再执行 sanitizeConfusables 等后续依赖词库查询的步骤
  if (parsed.data.customWords !== undefined) {
    const customWords = sanitizeCustomWords(parsed.data.customWords);
    saveCustomWords(customWords);
    syncCustomWordsToLookup(customWords);
  } else {
    syncCustomWordsToLookup(getCustomWords());
  }
  const current = getSettings();
  const needsV1ToV2 = parsed.schemaVersion < 2;
  const progress = needsV1ToV2 ? migrateProgressV1ToV2(parsed.data.progress) : parsed.data.progress;
  const mistakes = needsV1ToV2 ? migrateMistakesV1ToV2(parsed.data.mistakes) : parsed.data.mistakes;
  saveProgress(progress);
  saveMistakes(mistakes);
  const wrongCounts = parsed.data.wrongCounts !== undefined
    ? (needsV1ToV2
      ? migrateWrongCountsV1ToV2(sanitizeWrongCounts(parsed.data.wrongCounts))
      : sanitizeWrongCounts(parsed.data.wrongCounts))
    : seedWrongCountsFromLegacy(progress, mistakes);
  saveWrongCounts(wrongCounts);
  saveDailyLog(sanitizeDailyLog(parsed.data.dailyLog));
  const confusables = parsed.data.confusables !== undefined
    ? (needsV1ToV2
      ? migrateConfusablesV1ToV2(sanitizeConfusables(parsed.data.confusables, { requireGenuine: false }))
      : sanitizeConfusables(parsed.data.confusables))
    : [];
  saveConfusables(confusables);
  saveSettings(mergeImportedSettings(current, parsed.data.settings));
  // 备份是"整体替换"语义：旧版本导出的包里没有这一项，按空表处理，不残留本机旧记录
  saveLessonTimes(sanitizeLessonTimes(parsed.data.lessonTimes));
  if (parsed.data.storyHistory !== undefined) {
    saveStoryHistory(sanitizeStoryHistory(parsed.data.storyHistory));
  }
  if (parsed.data.wordFavorites !== undefined) {
    const wordFavorites = needsV1ToV2
      ? migrateWordFavoritesV1ToV2(sanitizeWordFavorites(parsed.data.wordFavorites))
      : sanitizeWordFavorites(parsed.data.wordFavorites);
    saveWordFavorites(wordFavorites);
  }
  if (parsed.data.examArchive !== undefined) {
    saveExamArchive(sanitizeExamArchive(parsed.data.examArchive));
  }
  if (parsed.data.loreCards !== undefined) {
    saveLoreCards(sanitizeLoreCards(parsed.data.loreCards));
  }
  if (parsed.data.examPresets !== undefined) {
    saveExamPresets(sanitizeExamPresets(parsed.data.examPresets));
  }
  if (parsed.data.knownWords !== undefined) {
    const knownWords = needsV1ToV2
      ? migrateKnownWordsV1ToV2(sanitizeKnownWords(parsed.data.knownWords))
      : sanitizeKnownWords(parsed.data.knownWords);
    saveKnownWords(knownWords);
  }
  if (parsed.data.wordAiNotes !== undefined) {
    const wordAiNotes = needsV1ToV2
      ? migrateWordAiNotesV1ToV2(sanitizeWordAiNotes(parsed.data.wordAiNotes))
      : sanitizeWordAiNotes(parsed.data.wordAiNotes);
    saveWordAiNotes(wordAiNotes);
  }
  if (parsed.data.favoriteAiReplies !== undefined) {
    saveFavoriteAiReplies(sanitizeFavoriteAiReplies(parsed.data.favoriteAiReplies));
  }
  if (parsed.data.favoriteStories !== undefined) {
    saveFavoriteStories(sanitizeFavoriteStories(parsed.data.favoriteStories));
  }
  if (parsed.data.favoriteExamReports !== undefined) {
    saveFavoriteExamReports(sanitizeFavoriteExamReports(parsed.data.favoriteExamReports));
  }
  // v6.5 长难句拆解室：旧备份（v6.4.x 及更早）不含该字段时自动初始化为空，平滑兼容不报错
  if (parsed.data.syntaxProgress !== undefined) {
    saveSyntaxProgress(sanitizeSyntaxProgress(parsed.data.syntaxProgress));
  } else {
    saveSyntaxProgress({});
  }
  if (parsed.data.syntaxCustomSentences !== undefined) {
    saveCustomSyntaxSentences(sanitizeCustomSyntaxSentences(parsed.data.syntaxCustomSentences));
  } else {
    saveCustomSyntaxSentences([]);
  }
  // v6.6 180 分钟整卷模考：旧备份（v6.5 及更早）不含该字段时自动初始化为空记录，平滑兼容不报错
  if (parsed.data.mockExamRecords !== undefined) {
    saveMockExamRecords(sanitizeMockExamRecords(parsed.data.mockExamRecords));
  } else {
    saveMockExamRecords([]);
  }
  if (parsed.data.mockExamCustomPapers !== undefined) {
    saveCustomMockPapers(sanitizeCustomMockPapers(parsed.data.mockExamCustomPapers));
  } else {
    saveCustomMockPapers([]);
  }
  if (parsed.data.mockExamDraft !== undefined) {
    saveMockExamDraft(sanitizeMockExamDraft(parsed.data.mockExamDraft));
  } else {
    saveMockExamDraft(null);
  }
  // v6.7 纯血写作语料库与骨架：旧备份（v6.6 及更早）缺省时平滑初始化内置默认种子库且绝不报错
  const hasAnyWritingVaultField =
    parsed.data.writingVaultCorpus !== undefined
    || parsed.data.writingVaultSkeletons !== undefined
    || parsed.data.writingVaultProgress !== undefined;
  if (hasAnyWritingVaultField) {
    if (parsed.data.writingVaultCorpus !== undefined) {
      saveWritingVaultCorpus(sanitizeWritingCorpus(parsed.data.writingVaultCorpus));
    }
    if (parsed.data.writingVaultSkeletons !== undefined) {
      saveWritingVaultSkeletons(sanitizeWritingSkeletons(parsed.data.writingVaultSkeletons));
    }
    if (parsed.data.writingVaultProgress !== undefined) {
      saveWritingVaultProgress(sanitizeWritingSm2Progress(parsed.data.writingVaultProgress));
    }
  } else {
    resetWritingVaultToDefaults();
  }
  write(STORAGE_KEYS.meta, { schemaVersion: SCHEMA_VERSION, updatedAt: new Date().toISOString() });
  return { progressCount: Object.keys(progress).length, mistakeCount: mistakes.length };
}

export function downloadBackup(): string {
  const json = exportBackup();
  // #ifdef H5
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `kaoyan-memory-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
  // #endif
  return json;
}
