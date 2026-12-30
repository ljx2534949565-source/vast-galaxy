import { beforeEach, describe, expect, it } from 'vitest';
import { SCHEMA_VERSION, STORAGE_KEYS } from '@/utils/storage/core';
import * as storageFacade from '@/utils/storage';
import * as vocabStorage from '@/utils/storage/vocabStorage';
import * as examStorage from '@/utils/storage/examStorage';
import * as aiStorage from '@/utils/storage/aiStorage';
import * as settingsStorage from '@/utils/storage/settingsStorage';
import * as backupStorage from '@/utils/storage/backup';

const store = new Map<string, unknown>();

beforeEach(() => {
  store.clear();
  (globalThis as unknown as { uni: unknown }).uni = {
    getStorageSync: (key: string) => (store.has(key) ? store.get(key) : ''),
    setStorageSync: (key: string, value: unknown) => {
      store.set(key, JSON.parse(JSON.stringify(value)));
    },
    removeStorageSync: (key: string) => {
      store.delete(key);
    }
  };
});

describe('storage modularization & backward compatibility', () => {
  it('preserves all 24 v6.2.7-stable STORAGE_KEYS verbatim', () => {
    expect(SCHEMA_VERSION).toBe(2);
    expect(STORAGE_KEYS).toEqual({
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
    });
  });

  it('re-exports every domain module function from the storage.ts facade', () => {
    expect(storageFacade.getProgress).toBe(vocabStorage.getProgress);
    expect(storageFacade.saveCustomWords).toBe(vocabStorage.saveCustomWords);
    expect(storageFacade.getExamArchive).toBe(examStorage.getExamArchive);
    expect(storageFacade.saveLoreCards).toBe(examStorage.saveLoreCards);
    expect(storageFacade.getFavoriteAiReplies).toBe(aiStorage.getFavoriteAiReplies);
    expect(storageFacade.appendStoryRecord).toBe(aiStorage.appendStoryRecord);
    expect(storageFacade.getSettings).toBe(settingsStorage.getSettings);
    expect(storageFacade.useWallpaper).toBe(settingsStorage.useWallpaper);
    expect(storageFacade.exportBackup).toBe(backupStorage.exportBackup);
    expect(storageFacade.importBackup).toBe(backupStorage.importBackup);
  });

  it('round-trips full backup JSON across all domains and strips webSearchKey on export', () => {
    backupStorage.initStorage();
    vocabStorage.saveProgress({
      '1': { wordId: 1, ef: 2.5, interval: 6, repetitions: 2, dueDate: 1735600000000, status: 'learning', lapses: 1, lastQuality: 4 }
    });
    vocabStorage.saveMistakes([{ wordId: 1, wrongCount: 2, lastWrongAt: 1735600000000, sources: ['quiz'] }]);
    vocabStorage.saveCustomWords([
      {
        id: 100001,
        word: 'serendipity',
        phonetic: '/ˌserənˈdɪpəti/',
        pos: 'n.',
        meaning: '意外发现珍奇事物的运气 data:image/png;base64,AAAA',
        unit: 0,
        lesson: 0,
        isCustom: true,
        tier: 'beyond',
        source: 'ai_chat',
        createdAt: 1000,
        updatedAt: 1000
      }
    ]);
    aiStorage.saveFavoriteAiReplies([
      { id: 'fav_1', content: 'AI 精讲笔记', createdAt: 100, favoritedAt: 200, source: 'panel' }
    ]);
    settingsStorage.saveSettings({
      ...settingsStorage.getSettings(),
      bgDim: 35,
      glass: 65,
      glassMode: 'liquid',
      glassEffect: true,
      webSearchKey: 'secret-key-should-not-export'
    });

    const json = backupStorage.exportBackup();
    const parsed = JSON.parse(json);
    expect(parsed.app).toBe('kaoyan-memory');
    expect(parsed.schemaVersion).toBe(2);
    expect(parsed.data.settings.webSearchKey).toBe('');
    expect(parsed.data.customWords[0].meaning).not.toContain('data:image/');

    // 模拟本机保留私有 webSearchKey 后导入备份
    store.clear();
    backupStorage.initStorage();
    settingsStorage.saveSettings({
      ...settingsStorage.getSettings(),
      webSearchKey: 'local-device-key'
    });

    const result = backupStorage.importBackup(json);
    expect(result).toEqual({ progressCount: 1, mistakeCount: 1 });
    expect(vocabStorage.getCustomWords()).toHaveLength(1);
    expect(aiStorage.getFavoriteAiReplies()).toHaveLength(1);
    const restoredSettings = settingsStorage.getSettings();
    expect(restoredSettings.bgDim).toBe(35);
    expect(restoredSettings.glass).toBe(65);
    expect(restoredSettings.glassMode).toBe('liquid');
    expect(restoredSettings.webSearchKey).toBe('local-device-key');
  });

  it('preserves local glassEffect & sound when importing a legacy backup missing newer flags', () => {
    const current = {
      ...settingsStorage.defaultSettings(),
      glassEffect: false,
      sound: true,
      webSearchKey: 'keep-me'
    };
    const merged = settingsStorage.mergeImportedSettings(current, {
      theme: 'dark',
      bgDim: 40
    });
    expect(merged.theme).toBe('dark');
    expect(merged.bgDim).toBe(40);
    expect(merged.glassEffect).toBe(false);
    expect(merged.sound).toBe(true);
    expect(merged.webSearchKey).toBe('keep-me');
  });
});
