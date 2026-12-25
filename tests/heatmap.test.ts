import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import {
  buildDailyReport,
  buildHeatmapGrid,
  computeStreak,
  formatDailyReportText,
  heatmapLevelOf,
  localDateKey,
  type DailyStudyLog
} from '@/utils/heatmap';
import type { WordItem } from '@/utils/quiz';

function entry(studied: number, correct = studied, nemesisCleared = 0): DailyStudyLog {
  return {
    studied,
    correct,
    wrong: Math.max(0, studied - correct),
    nemesisCleared
  };
}

describe('heatmap 纯函数（日期键 / 热度档位 / 网格对齐 / 连续天数 / 趋势）', () => {
  it('localDateKey 严格按本地年月日格式化，不受 UTC 零点漂移影响', () => {
    expect(localDateKey(new Date(2026, 0, 1, 0, 5, 0))).toBe('2026-01-01');
    expect(localDateKey(new Date(2026, 11, 31, 23, 59, 59))).toBe('2026-12-31');
    const ts = new Date(2026, 4, 9, 0, 1, 0).getTime();
    expect(localDateKey(ts)).toBe('2026-05-09');
  });

  it('heatmapLevelOf 正确映射 5 档阈值（0 / 1 / 19 / 20 / 49 / 50 / 99 / 100）', () => {
    expect(heatmapLevelOf(-5)).toBe(0);
    expect(heatmapLevelOf(0)).toBe(0);
    expect(heatmapLevelOf(1)).toBe(1);
    expect(heatmapLevelOf(19)).toBe(1);
    expect(heatmapLevelOf(20)).toBe(2);
    expect(heatmapLevelOf(49)).toBe(2);
    expect(heatmapLevelOf(50)).toBe(3);
    expect(heatmapLevelOf(99)).toBe(3);
    expect(heatmapLevelOf(100)).toBe(4);
    expect(heatmapLevelOf(250)).toBe(4);
  });

  it('buildHeatmapGrid 默认 14 周、周一到周日对齐并正确标记 isToday / isFuture / monthLabel / accuracy', () => {
    // 2026-05-13 为周三
    const today = '2026-05-13';
    const log: Record<string, DailyStudyLog> = {
      '2026-05-13': entry(25, 20, 2),
      '2026-05-01': entry(100, 90, 5)
    };
    const grid = buildHeatmapGrid(log, undefined, today);

    expect(grid).toHaveLength(14);
    for (const week of grid) {
      expect(week.cells).toHaveLength(7);
    }

    // 首周应有 monthLabel
    expect(grid[0].monthLabel).toMatch(/^\d+月$/);

    // 末周：周一 2026-05-11 .. 周日 2026-05-17
    const lastWeek = grid[13];
    expect(lastWeek.cells[0].date).toBe('2026-05-11');
    expect(lastWeek.cells[2].date).toBe('2026-05-13');
    expect(lastWeek.cells[2].isToday).toBe(true);
    expect(lastWeek.cells[2].isFuture).toBe(false);
    expect(lastWeek.cells[2].accuracy).toBe(80);
    expect(lastWeek.cells[2].level).toBe(2);
    expect(lastWeek.cells[3].date).toBe('2026-05-14');
    expect(lastWeek.cells[3].isFuture).toBe(true);
    expect(lastWeek.cells[6].date).toBe('2026-05-17');

    // 包含 5 月 1 日的周应标为 '5月'
    const mayFirstWeek = grid.find((w) => w.cells.some((c) => c.date === '2026-05-01'));
    expect(mayFirstWeek?.monthLabel).toBe('5月');
    const mayFirstCell = mayFirstWeek?.cells.find((c) => c.date === '2026-05-01');
    expect(mayFirstCell?.level).toBe(4);
    expect(mayFirstCell?.accuracy).toBe(90);

    // 未学日期 accuracy 为 null、level 为 0
    expect(lastWeek.cells[0].accuracy).toBeNull();
    expect(lastWeek.cells[0].level).toBe(0);
  });

  it('computeStreak 正确处理今日已学、今日未学昨日已学、断签、跨月与历史最长', () => {
    // 1. 今日已学 + 跨月连续（2026-02-27, 2026-02-28, 2026-03-01）+ 更早的 5 天最长
    const log1: Record<string, DailyStudyLog> = {
      '2026-01-01': entry(10),
      '2026-01-02': entry(10),
      '2026-01-03': entry(10),
      '2026-01-04': entry(10),
      '2026-01-05': entry(10),
      '2026-02-27': entry(15),
      '2026-02-28': entry(20),
      '2026-03-01': entry(30),
      '2026-03-02': entry(99) // 未来日期应忽略
    };
    const s1 = computeStreak(log1, '2026-03-01');
    expect(s1.currentStreak).toBe(3);
    expect(s1.longestStreak).toBe(5);
    expect(s1.totalActiveDays).toBe(8);
    expect(s1.todayStudied).toBe(30);

    // 2. 今日尚未学但昨日已学 -> 保持连续天数
    const log2: Record<string, DailyStudyLog> = {
      '2026-05-10': entry(10),
      '2026-05-11': entry(10),
      '2026-05-12': entry(10),
      '2026-05-13': entry(0)
    };
    const s2 = computeStreak(log2, '2026-05-13');
    expect(s2.currentStreak).toBe(3);
    expect(s2.todayStudied).toBe(0);

    // 3. 断签（前天学过，昨天今天都没学）
    const log3: Record<string, DailyStudyLog> = {
      '2026-05-10': entry(10),
      '2026-05-11': entry(10)
    };
    const s3 = computeStreak(log3, '2026-05-13');
    expect(s3.currentStreak).toBe(0);
    expect(s3.longestStreak).toBe(2);
  });

  it('recentAccuracyTrend 正确识别上升 / 下降 / 平稳 / 不足对比日', () => {
    // 0 天
    expect(computeStreak({}, '2026-05-10').recentAccuracyTrend).toEqual({
      direction: 'none',
      delta: 0,
      recentAvg: null,
      prevAvg: null
    });

    // 1 天
    expect(computeStreak({ '2026-05-10': entry(10, 8) }, '2026-05-10').recentAccuracyTrend).toEqual({
      direction: 'none',
      delta: 0,
      recentAvg: 80,
      prevAvg: null
    });

    // 14 天：前 7 天 70%，近 7 天 80% -> up (+10)
    const upLog: Record<string, DailyStudyLog> = {};
    for (let d = 1; d <= 14; d += 1) {
      const key = `2026-05-${String(d).padStart(2, '0')}`;
      upLog[key] = entry(10, d <= 7 ? 7 : 8);
    }
    expect(computeStreak(upLog, '2026-05-14').recentAccuracyTrend).toEqual({
      direction: 'up',
      delta: 10,
      recentAvg: 80,
      prevAvg: 70
    });

    // 短周期 4 天：前 2 天 90%，后 2 天 80% -> down (-10)
    const downLog: Record<string, DailyStudyLog> = {
      '2026-05-01': entry(10, 9),
      '2026-05-02': entry(10, 9),
      '2026-05-03': entry(10, 8),
      '2026-05-04': entry(10, 8)
    };
    expect(computeStreak(downLog, '2026-05-04').recentAccuracyTrend).toEqual({
      direction: 'down',
      delta: -10,
      recentAvg: 80,
      prevAvg: 90
    });

    // 平稳：delta 在 [-2, 2]
    const flatLog: Record<string, DailyStudyLog> = {
      '2026-05-01': entry(100, 80),
      '2026-05-02': entry(100, 82)
    };
    expect(computeStreak(flatLog, '2026-05-02').recentAccuracyTrend).toEqual({
      direction: 'flat',
      delta: 2,
      recentAvg: 82,
      prevAvg: 80
    });
  });
});

describe('dailyLog 存储清洗、Store 记账防重复与备份导入导出', () => {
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

  it('sanitizeDailyLog 过滤非法日期键并纠正 correct + wrong 与 nemesisCleared 边界', async () => {
    const { sanitizeDailyLog } = await import('@/utils/storage');
    expect(sanitizeDailyLog(null)).toEqual({});
    expect(sanitizeDailyLog([])).toEqual({});

    const clean = sanitizeDailyLog({
      '2026-02-30': entry(10),
      bad: entry(10),
      '2026-05-01': { studied: 10, correct: 8, wrong: 5, nemesisCleared: 9 },
      '2026-05-02': { studied: -3, correct: 4, wrong: 2, nemesisCleared: 1 },
      '2026-05-03': { studied: 5.9, correct: 3.7, wrong: 2.8, nemesisCleared: 1.2 },
      '2026-05-04': 'not-an-object'
    });
    expect(clean).toEqual({
      '2026-05-01': { studied: 10, correct: 8, wrong: 2, nemesisCleared: 8 },
      '2026-05-02': { studied: 0, correct: 0, wrong: 0, nemesisCleared: 0 },
      '2026-05-03': { studied: 5, correct: 3, wrong: 2, nemesisCleared: 1 }
    });
  });

  it('recordDailyAnswer 与 adjustDailyGuess 精确修正且不重复累加 studied', async () => {
    const { useProgressStore } = await import('@/stores/progress');
    const storage = await import('@/utils/storage');
    const store = useProgressStore();
    store.init();

    const d = new Date(2026, 4, 13, 23, 30, 0);
    store.recordDailyAnswer({ correct: true, isNemesisCleared: true, date: d });
    store.recordDailyAnswer({ correct: true, isNemesisCleared: false, date: d });
    store.recordDailyAnswer({ correct: false, isNemesisCleared: true, date: d }); // 答错不应增加 nemesisCleared

    expect(store.dailyLog['2026-05-13']).toEqual({
      studied: 3,
      correct: 2,
      wrong: 1,
      nemesisCleared: 1
    });

    // 第 1 题答对后点「我蒙的」：studied 保持 3，correct 2->1，wrong 1->2，nemesisCleared 1->0
    store.adjustDailyGuess({ wasNemesisCleared: true, date: d });
    expect(store.dailyLog['2026-05-13']).toEqual({
      studied: 3,
      correct: 1,
      wrong: 2,
      nemesisCleared: 0
    });
    expect(storage.getDailyLog()['2026-05-13']).toEqual({
      studied: 3,
      correct: 1,
      wrong: 2,
      nemesisCleared: 0
    });

    // 边界保护：再次 adjustDailyGuess 不产生负数
    store.adjustDailyGuess({ wasNemesisCleared: true, date: d });
    store.adjustDailyGuess({ wasNemesisCleared: true, date: d });
    expect(store.dailyLog['2026-05-13']).toEqual({
      studied: 3,
      correct: 0,
      wrong: 3,
      nemesisCleared: 0
    });
  });

  it('dailyLog 随 exportBackup / importBackup 往返并在缺失时归为空对象', async () => {
    const storage = await import('@/utils/storage');
    storage.saveDailyLog({
      '2026-05-12': entry(20, 18, 1),
      '2026-05-13': entry(35, 30, 2)
    });

    const exported = storage.exportBackup();
    const parsed = JSON.parse(exported) as { data: { dailyLog: Record<string, DailyStudyLog> } };
    expect(parsed.data.dailyLog).toEqual({
      '2026-05-12': entry(20, 18, 1),
      '2026-05-13': entry(35, 30, 2)
    });

    bucket.clear();
    storage.importBackup(exported);
    expect(storage.getDailyLog()).toEqual({
      '2026-05-12': entry(20, 18, 1),
      '2026-05-13': entry(35, 30, 2)
    });

    // 老备份缺少 dailyLog -> 清空为空对象并清洗脏数据
    const legacyBackup = JSON.stringify({
      app: 'kaoyan-memory',
      schemaVersion: 2,
      exportedAt: '2026-04-01T00:00:00.000Z',
      data: {
        progress: {},
        mistakes: [],
        settings: {}
      }
    });
    storage.importBackup(legacyBackup);
    expect(storage.getDailyLog()).toEqual({});
  });

  it('recordDailyAnswer 与 adjustDailyGuess 维护 maxCombo 与 wrongWords，且 sanitizeDailyLog 边界清洗并支持备份往返', async () => {
    const { useProgressStore } = await import('@/stores/progress');
    const storage = await import('@/utils/storage');
    const store = useProgressStore();
    store.init();

    const d = new Date(2026, 11, 25, 20, 0, 0);
    store.recordDailyAnswer({ correct: true, combo: 1, date: d });
    store.recordDailyAnswer({ correct: true, combo: 2, date: d });
    store.recordDailyAnswer({ correct: false, combo: 0, wordId: 101, date: d });
    store.recordDailyAnswer({ correct: true, combo: 1, date: d });
    // 答对后改判「我蒙的」：studied 不重复 +1，wordId=101 进入 wrongWords
    store.adjustDailyGuess({ wasNemesisCleared: false, wordId: 101, date: d });
    store.recordDailyAnswer({ correct: false, wordId: 202, date: d });

    expect(store.dailyLog['2026-12-25']).toEqual({
      studied: 5,
      correct: 2,
      wrong: 3,
      nemesisCleared: 0,
      maxCombo: 2,
      wrongWords: { '101': 2, '202': 1 }
    });

    // sanitizeDailyLog 对 maxCombo 与 wrongWords 做边界与脏键清洗
    const sanitized = storage.sanitizeDailyLog({
      '2026-12-25': {
        studied: 5,
        correct: 3,
        wrong: 2,
        nemesisCleared: 0,
        maxCombo: 99,
        wrongWords: { '101': 2, '0': 3, bad: 1, '202': -1, '303': 1.5 }
      }
    });
    expect(sanitized['2026-12-25']).toEqual({
      studied: 5,
      correct: 3,
      wrong: 2,
      nemesisCleared: 0,
      maxCombo: 3,
      wrongWords: { '101': 2 }
    });

    // 备份往返保留 maxCombo 与 wrongWords
    const exported = storage.exportBackup();
    bucket.clear();
    storage.importBackup(exported);
    expect(storage.getDailyLog()['2026-12-25']).toEqual({
      studied: 5,
      correct: 2,
      wrong: 3,
      nemesisCleared: 0,
      maxCombo: 2,
      wrongWords: { '101': 2, '202': 1 }
    });
  });

  it('buildDailyReport 与 formatDailyReportText 正确生成 Top 3 最坑词与分享文本', () => {
    const dict = new Map<number, WordItem>([
      [1, { id: 1, word: 'adapt', phonetic: '', pos: 'v.', meaning: '适应', unit: 1 }],
      [2, { id: 2, word: 'adopt', phonetic: '', pos: 'v.', meaning: '采纳', unit: 1 }],
      [3, { id: 3, word: 'adept', phonetic: '', pos: 'adj.', meaning: '熟练的', unit: 1 }],
      [4, { id: 4, word: 'apart', phonetic: '', pos: 'adv.', meaning: '分离', unit: 1 }]
    ]);
    const log: Record<string, DailyStudyLog> = {
      '2026-12-24': entry(30, 27, 1),
      '2026-12-25': {
        studied: 40,
        correct: 34,
        wrong: 6,
        nemesisCleared: 2,
        maxCombo: 12,
        wrongWords: { '1': 1, '2': 4, '3': 2, '4': 3 }
      }
    };

    const report = buildDailyReport(log, '2026-12-25', (id) => dict.get(id));
    expect(report.date).toBe('2026-12-25');
    expect(report.dateLabel).toBe('12月25日');
    expect(report.studied).toBe(40);
    expect(report.correct).toBe(34);
    expect(report.wrong).toBe(6);
    expect(report.accuracy).toBe(85);
    expect(report.maxCombo).toBe(12);
    expect(report.nemesisCleared).toBe(2);
    expect(report.currentStreak).toBe(2);
    expect(report.worstWords.map((w) => [w.word.word, w.wrongCount])).toEqual([
      ['adopt', 4],
      ['apart', 3],
      ['adept', 2]
    ]);
    expect(report.summary.length).toBeGreaterThan(0);

    const text = formatDailyReportText(report, 120);
    expect(text).toContain('12月25日');
    expect(text).toContain('120 天');
    expect(text).toContain('85%');
    expect(text).toContain('adopt');
    expect(text).toContain('apart');
    expect(text).toContain('adept');
  });

  it('首题答对后改判「我蒙的」时 maxCombo 同步收紧归零，避免 0% 正确率却有连击的矛盾', async () => {
    const { useProgressStore } = await import('@/stores/progress');
    const storage = await import('@/utils/storage');
    const store = useProgressStore();
    store.init();

    const d = new Date(2026, 11, 26, 10, 0, 0);
    store.recordDailyAnswer({ correct: true, combo: 1, wordId: 101, date: d });
    expect(store.dailyLog['2026-12-26'].maxCombo).toBe(1);

    store.adjustDailyGuess({ wasNemesisCleared: false, wordId: 101, date: d });
    expect(store.dailyLog['2026-12-26']).toEqual({
      studied: 1,
      correct: 0,
      wrong: 1,
      nemesisCleared: 0,
      wrongWords: { '101': 1 }
    });
    expect(storage.getDailyLog()['2026-12-26'].maxCombo).toBeUndefined();

    const report = buildDailyReport(store.dailyLog, '2026-12-26');
    expect(report.accuracy).toBe(0);
    expect(report.maxCombo).toBe(0);
  });
});
