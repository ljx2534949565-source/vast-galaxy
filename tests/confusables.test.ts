import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { meaningsConflict, type WordItem } from '@/utils/quiz';
import {
  buildConfusableChoices,
  confusablePairKey,
  diffWordChars,
  isGenuineConfusable,
  isVisualTwin,
  levenshteinDistance,
  recordConfusablePair,
  type ConfusablePairRecord
} from '@/utils/confusables';

function makeWord(id: number, word: string, meaning: string, pos = 'v.'): WordItem {
  return { id, word, phonetic: `/${word}/`, pos, meaning, unit: 1, lesson: 1 };
}

describe('confusables 纯函数（编辑距离 / 形近判定 / LCS 高亮 / 去重累加 / 干扰项构造）', () => {
  it('confusablePairKey 保证无向唯一且从小到大排列', () => {
    expect(confusablePairKey(12, 5)).toBe('5:12');
    expect(confusablePairKey(5, 12)).toBe('5:12');
    expect(confusablePairKey(7, 7)).toBe('7:7');
  });

  it('levenshteinDistance 正确计算拼写距离并忽略大小写与首尾空白', () => {
    expect(levenshteinDistance('adapt', 'adopt')).toBe(1);
    expect(levenshteinDistance('desert', 'dessert')).toBe(1);
    expect(levenshteinDistance('complement', 'compliment')).toBe(1);
    expect(levenshteinDistance(' Accept ', 'EXCEPT')).toBe(2);
    expect(levenshteinDistance('', 'abc')).toBe(3);
    expect(levenshteinDistance('same', 'same')).toBe(0);
  });

  it('isGenuineConfusable 与 isVisualTwin 严格区分形近正例与无关反例', () => {
    // 形近正例
    expect(isGenuineConfusable('adapt', 'adopt')).toBe(true);
    expect(isVisualTwin('adapt', 'adopt')).toBe(true);
    expect(isVisualTwin('desert', 'dessert')).toBe(true);
    expect(isVisualTwin('complement', 'compliment')).toBe(true);
    expect(isVisualTwin('affect', 'effect')).toBe(true);
    expect(isVisualTwin('accept', 'except')).toBe(true);
    expect(isVisualTwin('principal', 'principle')).toBe(true);
    expect(isVisualTwin('through', 'thorough')).toBe(true);
    expect(isVisualTwin('preserve', 'reserve')).toBe(true);
    expect(isVisualTwin('considerate', 'considerable')).toBe(true);
    expect(isVisualTwin(' Adapt ', 'ADOPT')).toBe(true);
    // 共享长前缀 + dist === 2
    expect(isVisualTwin('interconnect', 'intercollect')).toBe(true);

    // 同词 / 空串反例
    expect(isVisualTwin('adapt', 'adapt')).toBe(false);
    expect(isVisualTwin('Adapt', 'adapt')).toBe(false);
    expect(isVisualTwin('', 'adapt')).toBe(false);
    expect(isVisualTwin('   ', '')).toBe(false);

    // 无关词对 / 凑巧噪音 / 过短词反例
    expect(isGenuineConfusable('behave', 'expire')).toBe(false);
    expect(isGenuineConfusable('semiconductor', 'addict')).toBe(false);
    expect(isGenuineConfusable('exact', 'permanent')).toBe(false);
    expect(isGenuineConfusable('apple', 'table')).toBe(false);
    expect(isVisualTwin('apple', 'banana')).toBe(false);
    expect(isVisualTwin('abandon', 'keyboard')).toBe(false);
    expect(isVisualTwin('go', 'do')).toBe(false);
    expect(isVisualTwin('cat', 'car')).toBe(false);
  });

  it('diffWordChars 基于 LCS 高亮差异字母且保留原始大小写', () => {
    const d1 = diffWordChars('Adapt', 'adopt');
    expect(d1.targetSegments.map((s) => s.text).join('')).toBe('Adapt');
    expect(d1.otherSegments.map((s) => s.text).join('')).toBe('adopt');
    expect(d1.targetSegments.filter((s) => !s.same)).toEqual([{ text: 'a', same: false }]);
    expect(d1.otherSegments.filter((s) => !s.same)).toEqual([{ text: 'o', same: false }]);

    const d2 = diffWordChars('desert', 'dessert');
    expect(d2.targetSegments.map((s) => s.text).join('')).toBe('desert');
    expect(d2.otherSegments.map((s) => s.text).join('')).toBe('dessert');
    expect(d2.targetSegments.filter((s) => !s.same)).toEqual([]);
    expect(d2.otherSegments.filter((s) => !s.same)).toEqual([{ text: 's', same: false }]);

    const d3 = diffWordChars('complement', 'compliment');
    expect(d3.targetSegments).toEqual([
      { text: 'compl', same: true },
      { text: 'e', same: false },
      { text: 'ment', same: true }
    ]);
    expect(d3.otherSegments).toEqual([
      { text: 'compl', same: true },
      { text: 'i', same: false },
      { text: 'ment', same: true }
    ]);

    expect(diffWordChars('', 'abc')).toEqual({
      targetSegments: [],
      otherSegments: [{ text: 'abc', same: false }]
    });
  });

  it('recordConfusablePair 去重累加、不修改原数组并忽略非法或同词 ID', () => {
    const initial: ConfusablePairRecord[] = [];
    const after1 = recordConfusablePair(initial, 20, 10, false, 1000);
    expect(initial).toEqual([]);
    expect(after1).toEqual([
      { key: '10:20', wordIdA: 10, wordIdB: 20, count: 1, lastConfusedAt: 1000, visualTwin: false }
    ]);

    // 反向顺序仍合并到同一 key，且时间取最大、visualTwin 取或
    const after2 = recordConfusablePair(after1, 10, 20, true, 5000);
    expect(after2).toEqual([
      { key: '10:20', wordIdA: 10, wordIdB: 20, count: 2, lastConfusedAt: 5000, visualTwin: true }
    ]);
    // 较早时间戳不倒退
    const after3 = recordConfusablePair(after2, 20, 10, false, 2000);
    expect(after3[0].count).toBe(3);
    expect(after3[0].lastConfusedAt).toBe(5000);
    expect(after3[0].visualTwin).toBe(true);

    // 同词 / 非法 ID 不写入
    expect(recordConfusablePair(after3, 10, 10, true, 6000)).toEqual(after3);
    expect(recordConfusablePair(after3, 0, 10, true, 6000)).toEqual(after3);
    expect(recordConfusablePair(after3, 1.5, 10, true, 6000)).toEqual(after3);
  });

  it('buildConfusableChoices 强制包含 twin、避开释义冲突并优先拼写相近词', () => {
    const target = makeWord(1, 'adapt', '适应；改编');
    const twin = makeWord(2, 'adopt', '收养；采纳');
    const pool = [
      target,
      twin,
      makeWord(3, 'adept', '熟练的；内行'),
      makeWord(4, 'apart', '分离；相距'),
      makeWord(5, 'admit', '承认；准许进入'),
      makeWord(6, 'adjust', '适应；调整'), // 与 target 释义冲突，应排除
      makeWord(7, 'zebra', '斑马'),
      makeWord(8, 'oxygen', '氧气'),
      makeWord(9, 'quartz', '石英')
    ];

    const choices = buildConfusableChoices(target, twin, pool, 4);
    expect(choices).toHaveLength(4);
    expect(choices.some((item) => item.id === twin.id)).toBe(true);
    expect(choices.some((item) => item.id === target.id)).toBe(false);
    // 冲突词 adjust 不应出现
    expect(choices.some((item) => item.id === 6)).toBe(false);
    // 拼写更近的 adept(dist=1), apart(dist=2), admit(dist=2) 应优先于 zebra/oxygen/quartz
    const ids = choices.map((item) => item.id).sort((a, b) => a - b);
    expect(ids).toEqual([2, 3, 4, 5]);
    for (const item of choices) {
      expect(meaningsConflict(target.meaning, item.meaning)).toBe(false);
    }

    // 极端小词池下仍可放宽已选间冲突以尽量凑足数量
    const tinyPool = [
      makeWord(1, 'adapt', '适应'),
      makeWord(2, 'adopt', '采纳'),
      makeWord(3, 'bread', '面包；蛋糕'),
      makeWord(4, 'toast', '面包片；吐司')
    ];
    const relaxed = buildConfusableChoices(tinyPool[0], tinyPool[1], tinyPool, 3);
    expect(relaxed).toHaveLength(3);
    expect(relaxed[0].id).toBe(2);
  });
});

describe('confusables Store 联动、清洗与备份往返', () => {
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

  it('store.recordConfusion 严格门控无关词对，仅对真实易混词对持久化并正确排序', async () => {
    const { wordById } = await import('@/utils/wordLookup');
    const words = [...wordById.values()];
    const { useProgressStore } = await import('@/stores/progress');
    const storage = await import('@/utils/storage');

    const byWord = (text: string) => {
      const hit = words.find((w) => w.word.toLowerCase() === text);
      if (!hit) throw new Error(`Missing word in test: ${text}`);
      return hit;
    };

    const adapt = byWord('adapt');
    const adopt = byWord('adopt');
    const affect = byWord('affect');
    const effect = byWord('effect');
    const behave = byWord('behave');
    const expire = byWord('expire');
    const semiconductor = byWord('semiconductor');
    const addict = byWord('addict');

    const store = useProgressStore();
    store.init();
    expect(store.confusables).toEqual([]);

    // 无关词对必须被拒绝，返回 null 且不落盘
    expect(store.recordConfusion(behave.id, expire.id)).toBeNull();
    expect(store.recordConfusion(semiconductor.id, addict.id)).toBeNull();
    expect(store.confusables).toEqual([]);
    expect(storage.getConfusables()).toEqual([]);

    // 真实形近词对正常写入
    const rec1 = store.recordConfusion(adopt.id, adapt.id);
    expect(rec1).not.toBeNull();
    expect(rec1!.key).toBe(confusablePairKey(adapt.id, adopt.id));
    expect(rec1!.count).toBe(1);
    expect(rec1!.visualTwin).toBe(true);

    // 同词返回 null
    expect(store.recordConfusion(adapt.id, adapt.id)).toBeNull();

    // 记录另一对真实形近词并让它 count 更大，验证排序降序
    store.recordConfusion(affect.id, effect.id);
    const rec2 = store.recordConfusion(effect.id, affect.id);
    expect(rec2!.count).toBe(2);

    expect(store.confusablePairs.map((p) => p.key)).toEqual([
      confusablePairKey(affect.id, effect.id),
      confusablePairKey(adapt.id, adopt.id)
    ]);
    expect(store.confusableWords).toHaveLength(2);
    expect(store.confusableWords[0].wordA.id).toBe(Math.min(affect.id, effect.id));
    expect(store.confusableWords[0].wordB.id).toBe(Math.max(affect.id, effect.id));

    // 确认落盘
    expect(storage.getConfusables()).toHaveLength(2);

    // 删除指定 pair
    store.removeConfusablePair(confusablePairKey(affect.id, effect.id));
    expect(store.confusablePairs).toHaveLength(1);
    expect(storage.getConfusables()).toHaveLength(1);
  });

  it('sanitizeConfusables 与 getConfusables 自动净化历史假易混并合并重复无向对，备份导入导出正确往返', async () => {
    const { wordById } = await import('@/utils/wordLookup');
    const words = [...wordById.values()];
    const storage = await import('@/utils/storage');

    const byWord = (text: string) => {
      const hit = words.find((w) => w.word.toLowerCase() === text);
      if (!hit) throw new Error(`Missing word in test: ${text}`);
      return hit;
    };

    const adapt = byWord('adapt');
    const adopt = byWord('adopt');
    const behave = byWord('behave');
    const expire = byWord('expire');
    const semiconductor = byWord('semiconductor');
    const addict = byWord('addict');
    const exact = byWord('exact');
    const permanent = byWord('permanent');

    const minId = Math.min(adapt.id, adopt.id);
    const maxId = Math.max(adapt.id, adopt.id);
    const expectedKey = confusablePairKey(adapt.id, adopt.id);

    const cleaned = storage.sanitizeConfusables([
      { key: `${maxId}:${minId}`, wordIdA: maxId, wordIdB: minId, count: 2, lastConfusedAt: 1000, visualTwin: false },
      { key: expectedKey, wordIdA: minId, wordIdB: maxId, count: 3, lastConfusedAt: 5000, visualTwin: true },
      { key: `${behave.id}:${expire.id}`, wordIdA: behave.id, wordIdB: expire.id, count: 4, lastConfusedAt: 6000, visualTwin: false },
      { key: `${semiconductor.id}:${addict.id}`, wordIdA: semiconductor.id, wordIdB: addict.id, count: 2, lastConfusedAt: 6000, visualTwin: false },
      { key: `${exact.id}:${permanent.id}`, wordIdA: exact.id, wordIdB: permanent.id, count: 1, lastConfusedAt: 6000, visualTwin: false },
      { key: '5:5', wordIdA: 5, wordIdB: 5, count: 1, lastConfusedAt: 2000, visualTwin: true }, // 同词丢弃
      { key: 'bad', wordIdA: minId, wordIdB: maxId, count: 0, lastConfusedAt: 2000, visualTwin: false }, // count < 1 丢弃
      null
    ]);
    expect(cleaned).toEqual([
      { key: expectedKey, wordIdA: minId, wordIdB: maxId, count: 5, lastConfusedAt: 5000, visualTwin: true }
    ]);

    // 模拟历史存档中混入假易混词对：getConfusables 自动净化并回写本地存储
    bucket.set(storage.STORAGE_KEYS.confusables, [
      { key: expectedKey, wordIdA: minId, wordIdB: maxId, count: 2, lastConfusedAt: 5000, visualTwin: true },
      { key: `${behave.id}:${expire.id}`, wordIdA: behave.id, wordIdB: expire.id, count: 3, lastConfusedAt: 7000, visualTwin: false },
      { key: `${semiconductor.id}:${addict.id}`, wordIdA: semiconductor.id, wordIdB: addict.id, count: 1, lastConfusedAt: 8000, visualTwin: false }
    ]);
    const purged = storage.getConfusables();
    expect(purged).toEqual([
      { key: expectedKey, wordIdA: minId, wordIdB: maxId, count: 2, lastConfusedAt: 5000, visualTwin: true }
    ]);
    expect(bucket.get(storage.STORAGE_KEYS.confusables)).toEqual(purged);

    storage.saveConfusables(cleaned);
    const exported = storage.exportBackup();
    const parsed = JSON.parse(exported) as { data: { confusables: ConfusablePairRecord[] } };
    expect(parsed.data.confusables).toEqual(cleaned);

    bucket.clear();
    storage.importBackup(exported);
    expect(storage.getConfusables()).toEqual(cleaned);

    // 缺少 confusables 的旧备份导入时置为空数组
    const legacy = JSON.stringify({
      app: 'kaoyan-memory',
      schemaVersion: 2,
      exportedAt: '2026-04-01T00:00:00.000Z',
      data: { progress: {}, mistakes: [], settings: {} }
    });
    storage.importBackup(legacy);
    expect(storage.getConfusables()).toEqual([]);
  });

  it('易混词对两侧单词的 AI 助记可独立查询且不干扰混淆记录', async () => {
    const { wordById } = await import('@/utils/wordLookup');
    const words = [...wordById.values()];
    const { useProgressStore } = await import('@/stores/progress');

    const adapt = words.find((w) => w.word.toLowerCase() === 'adapt')!;
    const adopt = words.find((w) => w.word.toLowerCase() === 'adopt')!;

    const store = useProgressStore();
    store.init();
    store.recordConfusion(adapt.id, adopt.id);

    expect(store.getWordAiNote(adapt.id)).toBeNull();
    expect(store.getWordAiNote(adopt.id)).toBeNull();

    store.saveWordAiNote(adapt.id, 'adapt = ad + apt（适当）→ 适应/改编', 'cloud');
    expect(store.getWordAiNote(adapt.id)?.content).toContain('adapt');
    expect(store.getWordAiNote(adopt.id)).toBeNull();
    expect(store.confusableWords).toHaveLength(1);
    expect(store.confusableWords[0].count).toBe(1);
  });
});
