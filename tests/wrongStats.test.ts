import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import words from '@/data/wordsData';
import type { WordItem } from '@/utils/quiz';
import type { Sm2Card } from '@/utils/sm2';
import { getWordById, wordById } from '@/utils/wordLookup';
import {
  getStubbornBadge,
  getStubbornLevel,
  getWantedWords,
  sortByWrongCount,
  summarizeWanted
} from '@/utils/wrongStats';

function makeCard(overrides: Partial<Sm2Card> & { wordId: number }): Sm2Card {
  return {
    ef: 2.5,
    interval: 1,
    repetitions: 1,
    dueDate: 1000,
    status: 'learning',
    lapses: 0,
    lastQuality: 3,
    ...overrides
  };
}

function makeWord(id: number): WordItem {
  return {
    id,
    word: `w${id}`,
    phonetic: '',
    pos: 'n.',
    meaning: `释义${id}`,
    unit: 1,
    lesson: 1
  };
}

describe('wordLookup O(1) 索引', () => {
  it('覆盖全部词库并可按 id 精确查询', () => {
    expect(wordById.size).toBe(words.length);
    const first = words[0] as WordItem;
    const last = words[words.length - 1] as WordItem;
    expect(getWordById(first.id)).toBe(first);
    expect(getWordById(last.id)).toBe(last);
    expect(getWordById(0)).toBeUndefined();
    expect(getWordById(999999)).toBeUndefined();
  });
});

describe('wrongStats 纯函数（分级 / 排序 / 通缉令 / 统计）', () => {
  it('分级与徽章覆盖阈值 0 / 1 / 2 / 3 / 4 / 5 / 12 及异常输入', () => {
    expect(getStubbornLevel(0)).toBe('none');
    expect(getStubbornLevel(-2)).toBe('none');
    expect(getStubbornLevel(Number.NaN)).toBe('none');
    expect(getStubbornLevel(1)).toBe('watch');
    expect(getStubbornLevel(2)).toBe('watch');
    expect(getStubbornLevel(3)).toBe('habitual');
    expect(getStubbornLevel(4)).toBe('habitual');
    expect(getStubbornLevel(5)).toBe('nemesis');
    expect(getStubbornLevel(12)).toBe('nemesis');

    expect(getStubbornBadge(0)).toEqual({ level: 'none', count: 0, label: '' });
    expect(getStubbornBadge(1)).toEqual({ level: 'watch', count: 1, label: '错 1 次' });
    expect(getStubbornBadge(2)).toEqual({ level: 'watch', count: 2, label: '错 2 次' });
    expect(getStubbornBadge(3)).toEqual({ level: 'habitual', count: 3, label: '惯犯 · 3次' });
    expect(getStubbornBadge(4)).toEqual({ level: 'habitual', count: 4, label: '惯犯 · 4次' });
    expect(getStubbornBadge(5)).toEqual({ level: 'nemesis', count: 5, label: '宿敌 · 5次' });
    expect(getStubbornBadge(12)).toEqual({ level: 'nemesis', count: 12, label: '宿敌 · 12次' });
  });

  it('sortByWrongCount 按错次降序、同错次错题本优先、再按 id 升序且不修改原数组', () => {
    const items = [makeWord(10), makeWord(3), makeWord(7), makeWord(2), makeWord(5)];
    const snapshot = [...items];
    const wrongCounts = { '10': 2, '3': 5, '7': 2, '2': 2, '5': 5 };
    const mistakeIds = new Set([7, 5]);

    const sorted = sortByWrongCount(items, wrongCounts, mistakeIds);
    expect(sorted.map((item) => item.id)).toEqual([5, 3, 7, 2, 10]);
    expect(items).toEqual(snapshot);
  });

  it('getWantedWords 仅返回错次 >= 1 的词并遵守 limit 上限（默认 30）', () => {
    const pool = Array.from({ length: 40 }, (_, i) => makeWord(i + 1));
    const wrongCounts: Record<string, number> = {};
    for (let id = 1; id <= 35; id += 1) {
      wrongCounts[String(id)] = id;
    }
    wrongCounts['36'] = 0;

    const defaultTop = getWantedWords(pool, wrongCounts);
    expect(defaultTop).toHaveLength(30);
    expect(defaultTop[0].id).toBe(35);
    expect(defaultTop[29].id).toBe(6);

    const top5 = getWantedWords(pool, wrongCounts, 5);
    expect(top5.map((w) => w.id)).toEqual([35, 34, 33, 32, 31]);

    expect(getWantedWords(pool, wrongCounts, 0)).toEqual([]);
  });

  it('summarizeWanted 正确统计宿敌/惯犯/观察并忽略 0 与非法键', () => {
    const summary = summarizeWanted({
      '1': 5,
      '2': 9,
      '3': 3,
      '4': 4,
      '5': 1,
      '6': 2,
      '7': 0,
      '0': 5,
      bad: 10
    });
    expect(summary).toEqual({
      totalWrongWords: 6,
      nemesisCount: 2,
      habitualCount: 2,
      watchCount: 2
    });
  });
});

describe('wrongCounts 持久化、迁移、冷启动回填与备份', () => {
  const bucket = new Map<string, unknown>();

  beforeEach(() => {
    bucket.clear();
    vi.resetModules();
    vi.stubGlobal('uni', {
      getStorageSync: (key: string) => (bucket.has(key) ? bucket.get(key) : ''),
      setStorageSync: (key: string, value: unknown) => void bucket.set(key, value),
      removeStorageSync: (key: string) => void bucket.delete(key)
    });
    setActivePinia(createPinia());
  });

  it('sanitizeWrongCounts 仅保留正整数 key（无前导零）与正整数 count', async () => {
    const { sanitizeWrongCounts } = await import('@/utils/storage');
    expect(sanitizeWrongCounts(null)).toEqual({});
    expect(sanitizeWrongCounts([1, 2])).toEqual({});
    expect(
      sanitizeWrongCounts({
        '1': 3,
        '2': 0,
        '3': -1,
        '4': 1.5,
        '05': 2,
        '0': 2,
        foo: 4,
        '6': '2' as unknown as number
      })
    ).toEqual({ '1': 3 });
  });

  it('seedWrongCountsFromLegacy 对每个词取 max(wrongCount, lapses) 且仅保留 > 0', async () => {
    const { seedWrongCountsFromLegacy } = await import('@/utils/storage');
    const progress = {
      '1': makeCard({ wordId: 1, lapses: 4 }),
      '2': makeCard({ wordId: 2, lapses: 1 }),
      '3': makeCard({ wordId: 3, lapses: 0 })
    };
    const mistakes = [
      { wordId: 1, wrongCount: 2, lastWrongAt: 100, sources: ['study' as const] },
      { wordId: 2, wrongCount: 5, lastWrongAt: 200, sources: ['quiz' as const] },
      { wordId: 4, wrongCount: 3, lastWrongAt: 300, sources: ['spelling' as const] },
      { wordId: 5, wrongCount: 0, lastWrongAt: 400, sources: ['study' as const] }
    ];
    expect(seedWrongCountsFromLegacy(progress, mistakes)).toEqual({
      '1': 4,
      '2': 5,
      '4': 3
    });
  });

  it('initStorage 冷启动无损回填 wrongCounts，且已有记录时不覆盖', async () => {
    const storage = await import('@/utils/storage');
    bucket.set(storage.STORAGE_KEYS.meta, { schemaVersion: 2 });
    bucket.set(storage.STORAGE_KEYS.progress, {
      '10': makeCard({ wordId: 10, lapses: 3 })
    });
    bucket.set(storage.STORAGE_KEYS.mistakes, [
      { wordId: 10, wrongCount: 1, lastWrongAt: 100, sources: ['study'] },
      { wordId: 11, wrongCount: 2, lastWrongAt: 200, sources: ['quiz'] }
    ]);

    storage.initStorage();
    expect(storage.getWrongCounts()).toEqual({ '10': 3, '11': 2 });
    expect(storage.getDailyLog()).toEqual({});

    // 再次 initStorage 不覆盖已有 wrongCounts
    storage.saveWrongCounts({ '10': 7 });
    storage.initStorage();
    expect(storage.getWrongCounts()).toEqual({ '10': 7 });
  });

  it('recordMistake 永久累加，removeMistake 与 resetScope 绝不清零 wrongCounts 与 dailyLog', async () => {
    const { useProgressStore } = await import('@/stores/progress');
    const storage = await import('@/utils/storage');
    const store = useProgressStore();
    store.init();

    const date = new Date(2026, 4, 10, 12, 0, 0);
    store.recordDailyAnswer({ correct: false, date });
    store.recordMistake(1, 'study');
    store.recordMistake(1, 'quiz');
    store.recordMistake(2, 'spelling');
    store.gradeWord(1, 'fuzzy');

    expect(store.wrongCountOf(1)).toBe(2);
    expect(store.wrongCountOf(2)).toBe(1);
    expect(store.wantedWords().map((w) => w.id)).toEqual([1, 2]);
    expect(store.nemesisPool.map((w) => w.id)).toEqual([1, 2]);

    // 移出错题本不影响 wrongCounts
    store.removeMistake(1);
    expect(store.mistakes.find((m) => m.wordId === 1)).toBeUndefined();
    expect(store.wrongCountOf(1)).toBe(2);
    expect(storage.getWrongCounts()['1']).toBe(2);

    // 重置范围不影响 wrongCounts 和 dailyLog
    store.recordScopeTime('lesson:1', 4.5, 50);
    expect(store.resetScope('lesson:1', [1, 2])).toBe(true);
    expect(store.wrongCountOf(1)).toBe(2);
    expect(store.wrongCountOf(2)).toBe(1);
    expect(store.dailyLog['2026-05-10']).toEqual({ studied: 1, correct: 0, wrong: 1, nemesisCleared: 0 });
    expect(storage.getWrongCounts()).toEqual({ '1': 2, '2': 1 });
    expect(storage.getDailyLog()['2026-05-10']).toEqual({ studied: 1, correct: 0, wrong: 1, nemesisCleared: 0 });
  });

  it('progress.init 在 wrongCounts 未落盘但已有 progress/mistakes 时安全回填', async () => {
    const storage = await import('@/utils/storage');
    const { useProgressStore } = await import('@/stores/progress');
    bucket.set(storage.STORAGE_KEYS.progress, {
      '5': makeCard({ wordId: 5, lapses: 4 })
    });
    bucket.set(storage.STORAGE_KEYS.mistakes, [
      { wordId: 6, wrongCount: 2, lastWrongAt: 100, sources: ['study'] }
    ]);

    const store = useProgressStore();
    store.init();
    expect(store.wrongCountOf(5)).toBe(4);
    expect(store.wrongCountOf(6)).toBe(2);
  });

  it('migrateWrongCountsV1ToV2 将多词合并至同代表词时错次相加并丢弃脏 ID', async () => {
    const { migrateWrongCountsV1ToV2 } = await import('@/utils/storage');
    const mapper = (oldId: number) => ({ 1: 1, 2: 1, 5: 3 }[oldId] ?? null);
    expect(
      migrateWrongCountsV1ToV2(
        { '1': 2, '2': 3, '5': 4, '9999': 10, '0': 2, bad: 1 },
        mapper
      )
    ).toEqual({ '1': 5, '3': 4 });
  });

  it('exportBackup / importBackup 支持 v1 老备份与带/不带 wrongCounts 备份', async () => {
    const storage = await import('@/utils/storage');

    // 1. 导出带 wrongCounts 的 v2 备份并恢复
    storage.saveProgress({ '1': makeCard({ wordId: 1, lapses: 1 }) });
    storage.saveMistakes([{ wordId: 1, wrongCount: 1, lastWrongAt: 100, sources: ['study'] }]);
    storage.saveWrongCounts({ '1': 6, '3': 2 });
    const exported = storage.exportBackup();
    const parsed = JSON.parse(exported) as { data: { wrongCounts: Record<string, number> } };
    expect(parsed.data.wrongCounts).toEqual({ '1': 6, '3': 2 });

    bucket.clear();
    storage.importBackup(exported);
    expect(storage.getWrongCounts()).toEqual({ '1': 6, '3': 2 });

    // 2. 导入不带 wrongCounts 的 v2 老备份 -> 自动回填
    const v2WithoutWrongCounts = JSON.stringify({
      app: 'kaoyan-memory',
      schemaVersion: 2,
      exportedAt: '2026-05-01T00:00:00.000Z',
      data: {
        progress: { '1': makeCard({ wordId: 1, lapses: 4 }) },
        mistakes: [{ wordId: 1, wrongCount: 2, lastWrongAt: 10, sources: ['study'] }, { wordId: 4, wrongCount: 3, lastWrongAt: 20, sources: ['quiz'] }],
        settings: {}
      }
    });
    storage.importBackup(v2WithoutWrongCounts);
    expect(storage.getWrongCounts()).toEqual({ '1': 4, '4': 3 });

    // 3. 导入带 wrongCounts 的 v1 备份（真实映射：1->1, 2->1 -> 合并相加）
    const v1WithWrongCounts = JSON.stringify({
      app: 'kaoyan-memory',
      schemaVersion: 1,
      exportedAt: '2026-01-01T00:00:00.000Z',
      data: {
        progress: {},
        mistakes: [],
        wrongCounts: { '1': 2, '2': 5, '9999': 9 },
        settings: {}
      }
    });
    storage.importBackup(v1WithWrongCounts);
    expect(storage.getWrongCounts()).toEqual({ '1': 7 });

    // 4. 导入不带 wrongCounts 的 v1 老备份 -> 先迁移再回填
    const v1WithoutWrongCounts = JSON.stringify({
      app: 'kaoyan-memory',
      schemaVersion: 1,
      exportedAt: '2026-01-01T00:00:00.000Z',
      data: {
        progress: {
          '1': makeCard({ wordId: 1, lapses: 2 }),
          '2': makeCard({ wordId: 2, lapses: 5, status: 'mastered' })
        },
        mistakes: [
          { wordId: 1, wrongCount: 1, lastWrongAt: 10, sources: ['study'] },
          { wordId: 2, wrongCount: 3, lastWrongAt: 20, sources: ['quiz'] }
        ],
        settings: {}
      }
    });
    storage.importBackup(v1WithoutWrongCounts);
    expect(storage.getWrongCounts()).toEqual({ '1': 5 });
  });

  it('migrateSchema 从 v1 升至 v2 时同步迁移已有 wrongCounts', async () => {
    const storage = await import('@/utils/storage');
    bucket.set(storage.STORAGE_KEYS.meta, { schemaVersion: 1, createdAt: '2026-01-01T00:00:00.000Z' });
    bucket.set(storage.STORAGE_KEYS.wrongCounts, { '1': 3, '2': 4, '9999': 8 });

    storage.migrateSchema();
    expect(storage.getWrongCounts()).toEqual({ '1': 7 });
  });

  it('dueWords 与 mistakeWords 经由 wordById 返回并保持 id 升序', async () => {
    const { useProgressStore } = await import('@/stores/progress');
    const store = useProgressStore();
    store.progress = {
      '10': makeCard({ wordId: 10, dueDate: 0 }),
      '2': makeCard({ wordId: 2, dueDate: 0 })
    };
    store.mistakes = [
      { wordId: 15, wrongCount: 2, lastWrongAt: 100, sources: ['study'] },
      { wordId: 3, wrongCount: 1, lastWrongAt: 200, sources: ['quiz'] },
      { wordId: 999999, wrongCount: 1, lastWrongAt: 300, sources: ['study'] }
    ];
    expect(store.dueWords().map((w) => w.id)).toEqual([2, 10]);
    expect(store.mistakeWords().map((w) => w.id)).toEqual([3, 15]);
  });
});
