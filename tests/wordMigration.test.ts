import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import words from '@/data/wordsData';
import type { Sm2Card } from '@/utils/sm2';
import type { MistakeItem } from '@/utils/storage';
import {
  V1_WORD_COUNT,
  WORD_ID_MAP_V1_TO_V2,
  mapWordIdV1ToV2
} from '@/data/wordIdMapV1ToV2';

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

describe('WORD_ID_MAP_V1_TO_V2 完整性校验', () => {
  it('长度等于 V1_WORD_COUNT（2931）且全部为合法正整数', () => {
    expect(V1_WORD_COUNT).toBe(2931);
    expect(WORD_ID_MAP_V1_TO_V2).toHaveLength(V1_WORD_COUNT);

    let maxNewId = 0;
    for (const newId of WORD_ID_MAP_V1_TO_V2) {
      expect(Number.isInteger(newId)).toBe(true);
      expect(newId).toBeGreaterThanOrEqual(1);
      expect(newId).toBeLessThanOrEqual(V1_WORD_COUNT);
      if (newId > maxNewId) maxNewId = newId;
    }

    // 值域应覆盖 1..maxNewId 且无越界空洞
    const unique = new Set(WORD_ID_MAP_V1_TO_V2);
    expect(unique.size).toBe(maxNewId);
    for (let id = 1; id <= maxNewId; id += 1) {
      expect(unique.has(id)).toBe(true);
    }
  });

  it('mapWordIdV1ToV2 正确映射有效 ID 并拒绝非法/越界 ID', () => {
    expect(mapWordIdV1ToV2(1)).toBe(WORD_ID_MAP_V1_TO_V2[0]);
    expect(mapWordIdV1ToV2(V1_WORD_COUNT)).toBe(WORD_ID_MAP_V1_TO_V2[V1_WORD_COUNT - 1]);
    expect(mapWordIdV1ToV2(0)).toBeNull();
    expect(mapWordIdV1ToV2(-5)).toBeNull();
    expect(mapWordIdV1ToV2(V1_WORD_COUNT + 1)).toBeNull();
    expect(mapWordIdV1ToV2(1.5)).toBeNull();
    expect(mapWordIdV1ToV2(Number.NaN)).toBeNull();
    expect(mapWordIdV1ToV2(Number.POSITIVE_INFINITY)).toBeNull();
  });

  it('端到端校验：真实 WORD_ID_MAP_V1_TO_V2 与瘦身后 wordsData.js 完全对齐', () => {
    const uniqueNewIds = new Set(WORD_ID_MAP_V1_TO_V2);
    expect(uniqueNewIds.size).toBe(words.length);

    // 每个 oldId（1..2931）必须映射到合法且存在于 wordsData.js 的 newId
    for (let oldId = 1; oldId <= V1_WORD_COUNT; oldId += 1) {
      const newId = mapWordIdV1ToV2(oldId);
      expect(newId).not.toBeNull();
      expect(newId!).toBeGreaterThanOrEqual(1);
      expect(newId!).toBeLessThanOrEqual(words.length);
      expect(words[newId! - 1].id).toBe(newId);
    }

    // 典型被合并词校验：ambitious(2) -> ambition(1)
    expect(mapWordIdV1ToV2(1)).toBe(1);
    expect(mapWordIdV1ToV2(2)).toBe(1);
    expect(words[mapWordIdV1ToV2(2)! - 1].word).toBe('ambition');

    // 全量核对 10 个 Unit 规则文件中所有被合并词与代表词在真实映射表中的一致性
    let checkedMerges = 0;
    for (let unit = 1; unit <= 10; unit += 1) {
      const ruleFile = resolve(process.cwd(), `scripts/slim-rules/unit${String(unit).padStart(2, '0')}.json`);
      const rule = JSON.parse(readFileSync(ruleFile, 'utf8')) as {
        merges: Array<{ oldId: number; word: string; targetOldId: number; targetWord: string }>;
      };
      for (const merge of rule.merges) {
        const mappedOld = mapWordIdV1ToV2(merge.oldId);
        const mappedTarget = mapWordIdV1ToV2(merge.targetOldId);
        expect(mappedOld).toBe(mappedTarget);
        expect(words[mappedTarget! - 1].word).toBe(merge.targetWord);
        checkedMerges += 1;
      }
    }
    expect(checkedMerges).toBe(V1_WORD_COUNT - words.length);
  });
});

describe('纯函数迁移逻辑（SM-2 冲突合并 / 错题本合并 / 脏 ID 丢弃）', () => {
  const storageBucket = new Map<string, unknown>();

  beforeEach(() => {
    storageBucket.clear();
    vi.stubGlobal('uni', {
      getStorageSync: (key: string) => (storageBucket.has(key) ? storageBucket.get(key) : ''),
      setStorageSync: (key: string, value: unknown) => void storageBucket.set(key, value),
      removeStorageSync: (key: string) => void storageBucket.delete(key)
    });
  });

  it('mergeSm2Cards 按 status -> repetitions -> interval -> dueDate -> ef 优先级保留更优卡片', async () => {
    const { mergeSm2Cards } = await import('@/utils/storage');

    // 1. status: mastered > learning > new
    const learningHigherReps = makeCard({ wordId: 10, status: 'learning', repetitions: 9, interval: 30, dueDate: 9999, ef: 3.0 });
    const masteredLowerReps = makeCard({ wordId: 10, status: 'mastered', repetitions: 1, interval: 1, dueDate: 100, ef: 2.0 });
    expect(mergeSm2Cards(learningHigherReps, masteredLowerReps)).toEqual(masteredLowerReps);
    expect(mergeSm2Cards(masteredLowerReps, learningHigherReps)).toEqual(masteredLowerReps);

    const newCard = makeCard({ wordId: 10, status: 'new', repetitions: 5, interval: 10 });
    expect(mergeSm2Cards(newCard, learningHigherReps)).toEqual(learningHigherReps);

    // 2. 相同 status：repetitions 更大优先
    const repA = makeCard({ wordId: 10, status: 'mastered', repetitions: 2, interval: 20, dueDate: 5000, ef: 2.8 });
    const repB = makeCard({ wordId: 10, status: 'mastered', repetitions: 4, interval: 6, dueDate: 2000, ef: 2.2 });
    expect(mergeSm2Cards(repA, repB)).toEqual(repB);

    // 3. 相同 status + repetitions：interval 更长优先
    const intA = makeCard({ wordId: 10, status: 'mastered', repetitions: 3, interval: 10, dueDate: 9000, ef: 2.9 });
    const intB = makeCard({ wordId: 10, status: 'mastered', repetitions: 3, interval: 15, dueDate: 1000, ef: 2.1 });
    expect(mergeSm2Cards(intA, intB)).toEqual(intB);

    // 4. 相同 status + repetitions + interval：dueDate 更晚优先
    const dueA = makeCard({ wordId: 10, status: 'mastered', repetitions: 3, interval: 15, dueDate: 2000, ef: 3.0 });
    const dueB = makeCard({ wordId: 10, status: 'mastered', repetitions: 3, interval: 15, dueDate: 4000, ef: 2.0 });
    expect(mergeSm2Cards(dueA, dueB)).toEqual(dueB);

    // 5. 其余全相同：ef 更高优先
    const efA = makeCard({ wordId: 10, status: 'mastered', repetitions: 3, interval: 15, dueDate: 4000, ef: 2.3 });
    const efB = makeCard({ wordId: 10, status: 'mastered', repetitions: 3, interval: 15, dueDate: 4000, ef: 2.7 });
    expect(mergeSm2Cards(efA, efB)).toEqual(efB);
  });

  it('migrateProgressV1ToV2 重映射保留词与被删派生词，合并冲突卡片并丢弃脏 ID', async () => {
    const { migrateProgressV1ToV2 } = await import('@/utils/storage');
    // 1(ambition) -> 1, 2(ambitious) -> 1, 5 -> 3, 9999 -> null
    const testMap: Record<number, number> = { 1: 1, 2: 1, 5: 3 };
    const mapper = (oldId: number) => testMap[oldId] ?? null;

    const progress: Record<string, Sm2Card> = {
      '1': makeCard({ wordId: 1, status: 'learning', repetitions: 1, interval: 1, dueDate: 1000, ef: 2.4 }),
      '2': makeCard({ wordId: 2, status: 'mastered', repetitions: 3, interval: 12, dueDate: 5000, ef: 2.6 }),
      '5': makeCard({ wordId: 5, status: 'learning', repetitions: 2, interval: 4, dueDate: 2000, ef: 2.5 }),
      '9999': makeCard({ wordId: 9999, status: 'mastered', repetitions: 10 }),
      bad: makeCard({ wordId: 1, status: 'mastered' })
    };

    const migrated = migrateProgressV1ToV2(progress, mapper);
    expect(Object.keys(migrated).sort()).toEqual(['1', '3']);
    // 被删词 2 的更优卡片合并到代表词 1，且 card.wordId 更新为 1
    expect(migrated['1']).toEqual(makeCard({ wordId: 1, status: 'mastered', repetitions: 3, interval: 12, dueDate: 5000, ef: 2.6 }));
    // 保留词 5 重映射为 3，且 card.wordId 更新为 3
    expect(migrated['3'].wordId).toBe(3);
    expect(migrated['3'].repetitions).toBe(2);
    expect(migrated['9999']).toBeUndefined();
    expect(migrated.bad).toBeUndefined();
  });

  it('migrateMistakesV1ToV2 合并错题（wrongCount 求和、lastWrongAt 取最大、sources 去重并集）并丢弃脏 ID', async () => {
    const { migrateMistakesV1ToV2 } = await import('@/utils/storage');
    const testMap: Record<number, number> = { 1: 1, 2: 1, 5: 3 };
    const mapper = (oldId: number) => testMap[oldId] ?? null;

    const mistakes: MistakeItem[] = [
      { wordId: 1, wrongCount: 2, lastWrongAt: 1000, sources: ['study', 'quiz'] },
      { wordId: 2, wrongCount: 3, lastWrongAt: 5000, sources: ['quiz', 'spelling'] },
      { wordId: 5, wrongCount: 1, lastWrongAt: 2000, sources: ['study'] },
      { wordId: 9999, wrongCount: 9, lastWrongAt: 9000, sources: ['study'] },
      { wordId: -1, wrongCount: 4, lastWrongAt: 3000, sources: ['quiz'] }
    ];

    const migrated = migrateMistakesV1ToV2(mistakes, mapper);
    expect(migrated).toEqual([
      { wordId: 1, wrongCount: 5, lastWrongAt: 5000, sources: ['study', 'quiz', 'spelling'] },
      { wordId: 3, wrongCount: 1, lastWrongAt: 2000, sources: ['study'] }
    ]);
  });
});

describe('migrateSchema 幂等性 / importBackup 版本区分 / 越界 chunk 清理', () => {
  const bucket = new Map<string, unknown>();
  const setSpy = vi.fn((key: string, value: unknown) => {
    bucket.set(key, value);
  });

  beforeEach(() => {
    bucket.clear();
    setSpy.mockClear();
    vi.resetModules();
    vi.stubGlobal('uni', {
      getStorageSync: (key: string) => (bucket.has(key) ? bucket.get(key) : ''),
      setStorageSync: setSpy,
      removeStorageSync: (key: string) => void bucket.delete(key)
    });
  });

  /** 构造一个非幂等映射（1/2 -> 10, 10 -> 99）验证绝不会二次映射，并把 chunk 上限设为 5 以验证 chunk:6 清理 */
  async function loadStorageWithTestMocks() {
    const nonIdempotentMap: Record<number, number> = { 1: 10, 2: 10, 10: 99, 5: 3, 11: 1793, 12: 1793, 13: 1794 };
    vi.doMock('@/data/wordIdMapV1ToV2', () => ({
      V1_WORD_COUNT: 2931,
      WORD_ID_MAP_V1_TO_V2: Array.from({ length: 2931 }, (_, i) => nonIdempotentMap[i + 1] ?? i + 1),
      mapWordIdV1ToV2: (oldId: number) => {
        if (!Number.isInteger(oldId) || oldId < 1 || oldId > 2931) return null;
        return nonIdempotentMap[oldId] ?? oldId;
      }
    }));
    vi.doMock('@/utils/scopes', () => ({
      scopesOf: (mode: string) => {
        if (mode === 'chunk') {
          return Array.from({ length: 5 }, (_, i) => ({
            mode: 'chunk',
            id: i + 1,
            key: `chunk:${i + 1}`,
            label: `C${i + 1}`,
            name: `Chunk ${i + 1}`,
            words: new Array(400)
          }));
        }
        if (mode === 'epic') {
          return [
            { mode: 'epic', id: 1, key: 'epic:1', label: 'E1', name: 'Epic 1', words: new Array(1000) },
            { mode: 'epic', id: 2, key: 'epic:2', label: 'E2', name: 'Epic 2', words: new Array(1000) }
          ];
        }
        return Array.from({ length: 40 }, (_, i) => ({
          mode: 'lesson',
          id: i + 1,
          key: `lesson:${i + 1}`,
          label: String(i + 1),
          name: `Lesson ${i + 1}`,
          words: new Array(50)
        }));
      }
    }));
    return await import('@/utils/storage');
  }

  it('migrateSchema 从 v1 升至 v2 仅执行一次映射、保留 createdAt、清理越界 chunk:6 且多次调用完全幂等', async () => {
    const storage = await loadStorageWithTestMocks();
    const originalCreatedAt = '2026-01-01T00:00:00.000Z';

    bucket.set(storage.STORAGE_KEYS.meta, { schemaVersion: 1, createdAt: originalCreatedAt });
    bucket.set(storage.STORAGE_KEYS.progress, {
      '1': makeCard({ wordId: 1, status: 'learning', repetitions: 1 }),
      '2': makeCard({ wordId: 2, status: 'mastered', repetitions: 4, interval: 10 }),
      '9999': makeCard({ wordId: 9999, status: 'mastered' })
    });
    bucket.set(storage.STORAGE_KEYS.mistakes, [
      { wordId: 1, wrongCount: 1, lastWrongAt: 100, sources: ['study'] },
      { wordId: 2, wrongCount: 2, lastWrongAt: 300, sources: ['quiz'] },
      { wordId: 9999, wrongCount: 5, lastWrongAt: 500, sources: ['study'] }
    ]);
    bucket.set(storage.STORAGE_KEYS.lessonTime, {
      'lesson:1': { avg: 3.5, words: 50, at: 100 },
      'chunk:5': { avg: 4.1, words: 400, at: 200 },
      'chunk:6': { avg: 4.8, words: 431, at: 300 }
    });

    storage.migrateSchema();

    expect(storage.SCHEMA_VERSION).toBe(2);
    const meta1 = bucket.get(storage.STORAGE_KEYS.meta) as { schemaVersion: number; createdAt: string };
    expect(meta1.schemaVersion).toBe(2);
    expect(meta1.createdAt).toBe(originalCreatedAt);

    // 1 与 2 均合并至 10，脏 ID 9999 丢弃
    const progress1 = storage.getProgress();
    expect(Object.keys(progress1)).toEqual(['10']);
    expect(progress1['10'].status).toBe('mastered');
    expect(progress1['10'].wordId).toBe(10);
    expect(progress1['99']).toBeUndefined();

    const mistakes1 = storage.getMistakes();
    expect(mistakes1).toEqual([
      { wordId: 10, wrongCount: 3, lastWrongAt: 300, sources: ['study', 'quiz'] }
    ]);

    // 越界 chunk:6 已被物理清理，chunk:5 与 lesson:1 保留
    const rawTimes = bucket.get(storage.STORAGE_KEYS.lessonTime) as Record<string, unknown>;
    expect(rawTimes['chunk:6']).toBeUndefined();
    expect(rawTimes['chunk:5']).toBeDefined();
    expect(rawTimes['lesson:1']).toBeDefined();

    // 第二次调用 migrateSchema：不得再次将 10 映射成 99
    setSpy.mockClear();
    storage.migrateSchema();
    expect(Object.keys(storage.getProgress())).toEqual(['10']);
    expect(storage.getProgress()['99']).toBeUndefined();
    expect(storage.getMistakes()[0].wordId).toBe(10);
    expect(setSpy.mock.calls.map(([key]) => key)).toEqual([storage.STORAGE_KEYS.meta]);
    const meta2 = bucket.get(storage.STORAGE_KEYS.meta) as { schemaVersion: number; createdAt: string };
    expect(meta2.createdAt).toBe(originalCreatedAt);
  });

  it('新账号（无 progress/mistakes）跳过迁移写入并直接标记 schemaVersion: 2', async () => {
    const storage = await loadStorageWithTestMocks();

    storage.migrateSchema();

    expect(setSpy).toHaveBeenCalledTimes(1);
    expect(setSpy.mock.calls[0][0]).toBe(storage.STORAGE_KEYS.meta);
    expect((bucket.get(storage.STORAGE_KEYS.meta) as { schemaVersion: number }).schemaVersion).toBe(2);
    expect(bucket.has(storage.STORAGE_KEYS.progress)).toBe(false);
    expect(bucket.has(storage.STORAGE_KEYS.mistakes)).toBe(false);
  });

  it('getLessonTimes 过滤越界的 chunk 成绩', async () => {
    const storage = await loadStorageWithTestMocks();
    bucket.set(storage.STORAGE_KEYS.lessonTime, {
      'chunk:1': { avg: 3.1, words: 400, at: 10 },
      'chunk:5': { avg: 3.2, words: 400, at: 20 },
      'chunk:6': { avg: 3.3, words: 431, at: 30 },
      'chunk:0': { avg: 3.4, words: 400, at: 40 }
    });

    const times = storage.getLessonTimes();
    expect(Object.keys(times).sort()).toEqual(['chunk:1', 'chunk:5']);
  });

  it('importBackup 导入 v1 备份自动执行迁移并返回迁移后数量，且过滤越界 chunk:6', async () => {
    const storage = await loadStorageWithTestMocks();
    const v1Backup = JSON.stringify({
      app: 'kaoyan-memory',
      schemaVersion: 1,
      exportedAt: '2026-02-01T00:00:00.000Z',
      data: {
        progress: {
          '1': makeCard({ wordId: 1, status: 'learning', repetitions: 1 }),
          '2': makeCard({ wordId: 2, status: 'mastered', repetitions: 5, interval: 14 }),
          '5': makeCard({ wordId: 5, status: 'learning', repetitions: 2 }),
          '9999': makeCard({ wordId: 9999, status: 'mastered' })
        },
        mistakes: [
          { wordId: 1, wrongCount: 1, lastWrongAt: 100, sources: ['study'] },
          { wordId: 2, wrongCount: 4, lastWrongAt: 500, sources: ['quiz'] },
          { wordId: 9999, wrongCount: 2, lastWrongAt: 200, sources: ['study'] }
        ],
        settings: {},
        lessonTimes: {
          'chunk:5': { avg: 4.0, words: 400, at: 1 },
          'chunk:6': { avg: 4.5, words: 431, at: 2 },
          'lesson:2': { avg: 3.8, words: 50, at: 3 }
        }
      }
    });

    const result = storage.importBackup(v1Backup);
    expect(result).toEqual({ progressCount: 2, mistakeCount: 1 });
    expect(Object.keys(storage.getProgress()).sort()).toEqual(['10', '3']);
    expect(storage.getProgress()['10'].status).toBe('mastered');
    expect(storage.getMistakes()).toEqual([
      { wordId: 10, wrongCount: 5, lastWrongAt: 500, sources: ['study', 'quiz'] }
    ]);
    expect(Object.keys(storage.getLessonTimes()).sort()).toEqual(['chunk:5', 'lesson:2']);
  });

  it('importBackup 导入 v2 备份直接落盘，不重复映射', async () => {
    const storage = await loadStorageWithTestMocks();
    const v2Backup = JSON.stringify({
      app: 'kaoyan-memory',
      schemaVersion: 2,
      exportedAt: '2026-03-01T00:00:00.000Z',
      data: {
        progress: {
          '10': makeCard({ wordId: 10, status: 'mastered', repetitions: 6, interval: 20 })
        },
        mistakes: [
          { wordId: 10, wrongCount: 2, lastWrongAt: 800, sources: ['spelling'] }
        ],
        settings: {},
        lessonTimes: {
          'chunk:5': { avg: 3.9, words: 400, at: 1 },
          'chunk:6': { avg: 4.9, words: 431, at: 2 }
        }
      }
    });

    const result = storage.importBackup(v2Backup);
    expect(result).toEqual({ progressCount: 1, mistakeCount: 1 });
    // 非幂等映射会把 10 -> 99；不重复映射则保留 10
    expect(Object.keys(storage.getProgress())).toEqual(['10']);
    expect(storage.getProgress()['99']).toBeUndefined();
    expect(storage.getMistakes()[0].wordId).toBe(10);
    // 越界 chunk:6 仍被清洗
    expect(Object.keys(storage.getLessonTimes())).toEqual(['chunk:5']);
  });

  it('migrateConfusablesV1ToV2 丢弃合并到同词的 pair、合并同 key 并随 v1 备份自动迁移', async () => {
    const storage = await loadStorageWithTestMocks();
    // 测试映射表：1 -> 10, 2 -> 10, 5 -> 3, 10 -> 99
    const migrated = storage.migrateConfusablesV1ToV2(
      [
        // 1 与 2 都映射到 10 -> 自动丢弃
        { key: '1:2', wordIdA: 1, wordIdB: 2, count: 4, lastConfusedAt: 9000, visualTwin: true },
        // (1, 5) -> (3, 10) 与 (2, 5) -> (3, 10) 合并
        { key: '1:5', wordIdA: 1, wordIdB: 5, count: 2, lastConfusedAt: 1000, visualTwin: false },
        { key: '2:5', wordIdA: 2, wordIdB: 5, count: 3, lastConfusedAt: 5000, visualTwin: true },
        // 脏 ID 丢弃
        { key: '1:9999', wordIdA: 1, wordIdB: 9999, count: 5, lastConfusedAt: 3000, visualTwin: true }
      ],
      (oldId) => ({ 1: 10, 2: 10, 5: 3 }[oldId] ?? null)
    );
    expect(migrated).toEqual([
      { key: '3:10', wordIdA: 3, wordIdB: 10, count: 5, lastConfusedAt: 5000, visualTwin: true }
    ]);

    const v1Backup = JSON.stringify({
      app: 'kaoyan-memory',
      schemaVersion: 1,
      exportedAt: '2026-02-01T00:00:00.000Z',
      data: {
        progress: {},
        mistakes: [],
        confusables: [
          // 11 与 12 都映射到 1793(adapt) -> 自动丢弃
          { key: '11:12', wordIdA: 11, wordIdB: 12, count: 2, lastConfusedAt: 100, visualTwin: true },
          // (11, 13) -> (1793, 1794) adapt/adopt 与 (12, 13) -> (1793, 1794) 合并
          { key: '11:13', wordIdA: 11, wordIdB: 13, count: 1, lastConfusedAt: 200, visualTwin: false },
          { key: '12:13', wordIdA: 12, wordIdB: 13, count: 4, lastConfusedAt: 600, visualTwin: true }
        ],
        settings: {}
      }
    });
    storage.importBackup(v1Backup);
    expect(storage.getConfusables()).toEqual([
      { key: '1793:1794', wordIdA: 1793, wordIdB: 1794, count: 5, lastConfusedAt: 600, visualTwin: true }
    ]);
  });

  it('migrateKnownWordsV1ToV2 / migrateWordAiNotesV1ToV2 合并冲突并随 v1 迁移与备份生效', async () => {
    const storage = await loadStorageWithTestMocks();

    const migratedKnown = storage.migrateKnownWordsV1ToV2(
      { '1': 5000, '2': 3000, '5': 4000, '9999': 1000 },
      (oldId) => ({ 1: 10, 2: 10, 5: 3 }[oldId] ?? null)
    );
    // 冲突保留较早时间戳 3000
    expect(migratedKnown).toEqual({ '10': 3000, '3': 4000 });

    const migratedNotes = storage.migrateWordAiNotesV1ToV2(
      {
        '1': { content: '旧助记', updatedAt: 100, source: 'local' },
        '2': { content: '新助记', updatedAt: 500, source: 'cloud' },
        '5': { content: '独立词', updatedAt: 200, source: 'local' },
        '9999': { content: '脏 ID', updatedAt: 999, source: 'cloud' }
      },
      (oldId) => ({ 1: 10, 2: 10, 5: 3 }[oldId] ?? null)
    );
    // 冲突保留较新 updatedAt 500
    expect(migratedNotes).toEqual({
      '10': { content: '新助记', updatedAt: 500, source: 'cloud' },
      '3': { content: '独立词', updatedAt: 200, source: 'local' }
    });

    // migrateSchema v1 -> v2 自动迁移 knownWords 与 wordAiNotes，且二次调用幂等
    bucket.set(storage.STORAGE_KEYS.meta, { schemaVersion: 1, createdAt: '2026-01-01T00:00:00.000Z' });
    bucket.set(storage.STORAGE_KEYS.knownWords, { '1': 800, '2': 400 });
    bucket.set(storage.STORAGE_KEYS.wordAiNotes, {
      '1': { content: '老版本', updatedAt: 100, source: 'local' },
      '2': { content: '较新版本', updatedAt: 900, source: 'cloud' }
    });

    storage.migrateSchema();
    expect(storage.getKnownWords()).toEqual({ '10': 400 });
    expect(storage.getWordAiNotes()).toEqual({
      '10': { content: '较新版本', updatedAt: 900, source: 'cloud' }
    });

    // 第二次调用不把 10 再映射到 99
    storage.migrateSchema();
    expect(storage.getKnownWords()).toEqual({ '10': 400 });
    expect(storage.getWordAiNotes()['10']?.content).toBe('较新版本');

    // importBackup 导入 v1 备份同样执行迁移
    bucket.clear();
    const v1Backup = JSON.stringify({
      app: 'kaoyan-memory',
      schemaVersion: 1,
      exportedAt: '2026-02-01T00:00:00.000Z',
      data: {
        progress: {},
        mistakes: [],
        knownWords: { '1': 700, '2': 200, '5': 600 },
        wordAiNotes: {
          '1': { content: 'A', updatedAt: 10, source: 'local' },
          '2': { content: 'B', updatedAt: 50, source: 'cloud' }
        },
        settings: {}
      }
    });
    storage.importBackup(v1Backup);
    expect(storage.getKnownWords()).toEqual({ '10': 200, '3': 600 });
    expect(storage.getWordAiNotes()).toEqual({
      '10': { content: 'B', updatedAt: 50, source: 'cloud' }
    });
  });
});
