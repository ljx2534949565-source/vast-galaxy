import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { BUILTIN_WRITING_CORPUS, BUILTIN_WRITING_SKELETONS } from '@/data/writingVaultSeeds';
import { useWritingVaultStore } from '@/stores/writingVault';
import { addLocalDays } from '@/utils/sm2';
import {
  WRITING_CATEGORY_META,
  checkClozeTypingMatch,
  extractSlotNames,
  fillTemplateSlots,
  inferWritingCategory,
  parseDisplaySegments,
  parseWritingClozeSegments
} from '@/utils/writingVault';
import {
  MOCK_EXAM_STORAGE_KEYS,
  STORAGE_KEYS,
  SYNTAX_STORAGE_KEYS,
  WRITING_VAULT_STORAGE_KEYS,
  exportBackup,
  getWritingVaultCorpus,
  getWritingVaultProgress,
  getWritingVaultSkeletons,
  importBackup,
  initStorage
} from '@/utils/storage';

function createMemoryStorage() {
  const map = new Map<string, unknown>();
  return {
    map,
    getStorageSync(key: string) {
      return map.has(key) ? JSON.parse(JSON.stringify(map.get(key))) : '';
    },
    setStorageSync(key: string, value: unknown) {
      map.set(key, JSON.parse(JSON.stringify(value)));
    },
    removeStorageSync(key: string) {
      map.delete(key);
    },
    getSystemInfoSync() {
      return { theme: 'light' };
    },
    clear() {
      map.clear();
    }
  };
}

describe('v6.7: 纯血写作个人模板与语料库全链路', () => {
  const mem = createMemoryStorage();

  beforeEach(() => {
    mem.clear();
    vi.stubGlobal('uni', mem);
    setActivePinia(createPinia());
    initStorage();
  });

  it('内置种子库纯血专注英语二写作：24 条覆盖大作文三段与小作文六大题型 + 3 套槽位骨架', () => {
    // 严格校验无任何翻译分类
    expect(WRITING_CATEGORY_META.every((m) => m.group === 'big' || m.group === 'small')).toBe(true);
    expect(WRITING_CATEGORY_META.some((m) => /translat|翻译/i.test(m.id + m.label))).toBe(false);

    expect(BUILTIN_WRITING_CORPUS.length).toBeGreaterThanOrEqual(24);
    expect(BUILTIN_WRITING_SKELETONS.length).toBeGreaterThanOrEqual(3);

    // 全部 9 大分类均有种子覆盖
    for (const meta of WRITING_CATEGORY_META) {
      const matched = BUILTIN_WRITING_CORPUS.filter((c) => c.category === meta.id);
      expect(matched.length).toBeGreaterThanOrEqual(1);
    }

    // 小作文种子均标注了适用段落（opening / body / closing）
    const smallItems = BUILTIN_WRITING_CORPUS.filter((c) => c.group === 'small');
    expect(smallItems.every((c) => c.stage === 'opening' || c.stage === 'body' || c.stage === 'closing')).toBe(true);

    // 每套内置骨架均含可替换 {{槽位}} 与示例填槽值
    for (const sk of BUILTIN_WRITING_SKELETONS) {
      const slots = extractSlotNames(sk.content);
      expect(slots.length).toBeGreaterThanOrEqual(5);
      expect(sk.sampleSlots).toBeTruthy();
    }
  });

  it('可替换槽位解析与实战填槽预览准确替换并剥离 [[...]] 标记', () => {
    const template = 'As is illustrated in {{图表类型}}, {{指标}} [[witnessed a steady climb]] in {{年份}}.';
    expect(extractSlotNames(template)).toEqual(['图表类型', '指标', '年份']);

    const display = parseDisplaySegments(template);
    expect(display.some((s) => s.type === 'slot' && s.slotName === '图表类型')).toBe(true);
    expect(display.some((s) => s.type === 'highlight' && s.text === 'witnessed a steady climb')).toBe(true);

    const preview = fillTemplateSlots(template, { 图表类型: 'the line graph', 指标: 'green energy use' });
    expect(preview.plainText).toBe('As is illustrated in the line graph, green energy use witnessed a steady climb in {{年份}}.');
    expect(preview.segments.some((s) => s.type === 'filled' && s.text === 'the line graph')).toBe(true);
    expect(preview.segments.some((s) => s.type === 'unfilled' && s.text === '{{年份}}')).toBe(true);
  });

  it('挖空默写解析支持手动 [[...]] 与无标记智能高分短语挖空 + 打字核对', () => {
    // 1. 手动 [[...]] 优先
    const manual = parseWritingClozeSegments(
      'I am writing to [[express my enthusiastic support for]] {{活动}} and [[put forward]] two ideas.'
    );
    expect(manual.usedManualMarkers).toBe(true);
    expect(manual.blanks).toEqual(['express my enthusiastic support for', 'put forward']);
    expect(manual.segments.some((s) => s.type === 'slot' && s.slotName === '活动')).toBe(true);

    // 2. 无 [[...]] 时自动提取高分表达且不破坏 {{槽位}}
    const auto = parseWritingClozeSegments(
      'As is clearly illustrated in {{图表}}, several factors account for this shift; furthermore, it is advisable to strike a balance between {{维度A}} and {{维度B}}.'
    );
    expect(auto.usedManualMarkers).toBe(false);
    expect(auto.blanks.length).toBeGreaterThanOrEqual(2);
    expect(auto.segments.filter((s) => s.type === 'slot').map((s) => s.slotName)).toEqual(['图表', '维度A', '维度B']);

    // 3. 打字核对：忽略大小写/多余空格/撇号差异，并支持接近度提示
    expect(checkClozeTypingMatch('  Express My Enthusiastic Support For ', 'express my enthusiastic support for').matched).toBe(true);
    expect(checkClozeTypingMatch('accounts for the lions share', 'accounts for the lion’s share').matched).toBe(true);
    expect(checkClozeTypingMatch('express my great support for', 'express my enthusiastic support for').almost).toBe(true);
    expect(checkClozeTypingMatch('completely wrong', 'express my enthusiastic support for').matched).toBe(false);
  });

  it('SM-2 遗忘曲线闭环：新收库入队、评分推演下次复习、必背优先与用户删改持久化', () => {
    const store = useWritingVaultStore();
    store.init();
    const initialTotal = store.totalItemCount;
    expect(initialTotal).toBe(BUILTIN_WRITING_CORPUS.length + BUILTIN_WRITING_SKELETONS.length);
    expect(store.dueCount).toBe(initialTotal);

    // 一键收库新语料自动进入 SM-2 待默写队列
    const added = store.upsertCorpusItem({
      category: 'big_intro',
      english: 'The chart [[highlights a remarkable divergence]] across {{群体}}.',
      chinese: '图表凸显群体间显著分化',
      mustRecite: true,
      source: 'exam_ai'
    });
    expect(added).not.toBeNull();
    expect(store.dueQueue[0].mustRecite).toBe(true);

    const today = new Date(2027, 0, 2).getTime();
    // 评分「熟练」两次 → 间隔 1 天 → 6 天，状态升为 mastered，且不再出现在今日到期队列
    const r1 = store.gradeTarget(added!.id, 'corpus', 'known', today);
    expect(r1.interval).toBe(1);
    expect(r1.dueDate).toBe(addLocalDays(today, 1));
    expect(store.isDueTarget(added!.id, today)).toBe(false);

    const r2 = store.gradeTarget(added!.id, 'corpus', 'known', addLocalDays(today, 1));
    expect(r2.interval).toBe(6);
    expect(r2.status).toBe('mastered');

    // 评分「忘了」→ lapses+1，间隔重置 1 天，状态回到 learning
    const r3 = store.gradeTarget(added!.id, 'corpus', 'forgot', addLocalDays(today, 7));
    expect(r3.lapses).toBe(1);
    expect(r3.interval).toBe(1);
    expect(r3.status).toBe('learning');

    // 允许用户修改/删除内置种子，重载后不回滚；点击补回仅恢复缺失内置项不覆写用户改动
    const firstBuiltinId = BUILTIN_WRITING_CORPUS[0].id;
    store.deleteCorpusItem(firstBuiltinId);
    store.reload();
    expect(store.corpus.some((c) => c.id === firstBuiltinId)).toBe(false);

    const restored = store.restoreMissingBuiltinSeeds();
    expect(restored.corpusAdded).toBe(1);
    expect(store.corpus.some((c) => c.id === firstBuiltinId)).toBe(true);
  });

  it('分类自动推断准确匹配大作文三段与小作文六大高频应用文', () => {
    expect(inferWritingCategory('small', '建议信')).toBe('small_suggestion');
    expect(inferWritingCategory('small', '邀请信')).toBe('small_invitation');
    expect(inferWritingCategory('small', '道歉信')).toBe('small_apology');
    expect(inferWritingCategory('small', '活动通知')).toBe('small_notice');
    expect(inferWritingCategory('small', '推荐信')).toBe('small_recommendation');
    expect(inferWritingCategory('small', '感谢信')).toBe('small_thanks_inquiry');
    expect(inferWritingCategory('big', '图表作文', 'As is clearly illustrated in the bar chart, the proportion surged.')).toBe('big_intro');
    expect(inferWritingCategory('big', '图表作文', 'In my view, this trajectory warrants cautious optimism.')).toBe('big_conclusion');
    expect(inferWritingCategory('big', '图表作文', 'Rising incomes and digital convenience reshape daily habits.')).toBe('big_reason');
  });

  it('独立存储键零污染 + v6.7 备份往返 + v6.6 及更早旧备份平滑兼容不报错', () => {
    // 独立命名空间与既有 24 键、长难句键、模考键零冲突
    const otherKeys = new Set<string>([
      ...Object.values(STORAGE_KEYS),
      ...Object.values(SYNTAX_STORAGE_KEYS),
      ...Object.values(MOCK_EXAM_STORAGE_KEYS)
    ]);
    for (const k of Object.values(WRITING_VAULT_STORAGE_KEYS)) {
      expect(otherKeys.has(k)).toBe(false);
    }

    const store = useWritingVaultStore();
    store.init();
    const customItem = store.upsertCorpusItem({
      category: 'small_invitation',
      stage: 'opening',
      english: 'We cordially invite you to {{活动}} data:image/png;base64,AAAA',
      chinese: '诚挚邀请参加活动',
      mustRecite: true,
      source: 'mock_ai'
    });
    const customSkel = store.upsertSkeletonItem({
      title: '我的考场终极折线图骨架',
      group: 'big',
      subLabel: '折线图',
      content: 'The line chart depicts {{主题}} from {{起始}} to {{终止}}.',
      pinned: true,
      mustRecite: true
    });
    store.gradeTarget(customItem!.id, 'corpus', 'known');

    const exportedJson = exportBackup();
    const parsedExport = JSON.parse(exportedJson);
    expect(parsedExport.data.writingVaultCorpus.some((c: { id: string }) => c.id === customItem!.id)).toBe(true);
    expect(parsedExport.data.writingVaultSkeletons.some((s: { id: string }) => s.id === customSkel!.id)).toBe(true);
    expect(parsedExport.data.writingVaultProgress[customItem!.id]).toBeTruthy();
    // 0-Base64 红线校验
    expect(exportedJson).not.toContain('data:image/png;base64');

    // 清空存储后导入完整 v6.7 备份：自定义语料、骨架与 SM-2 进度完整还原
    mem.clear();
    initStorage();
    importBackup(exportedJson);
    expect(getWritingVaultCorpus().some((c) => c.id === customItem!.id)).toBe(true);
    expect(getWritingVaultSkeletons().some((s) => s.id === customSkel!.id)).toBe(true);
    expect(getWritingVaultProgress()[customItem!.id]).toBeTruthy();

    // 模拟导入 v6.6 及更早版本旧备份（不含 writingVault* 字段）：平滑初始化内置默认种子不报错
    const legacyV66 = JSON.parse(exportedJson);
    delete legacyV66.data.writingVaultCorpus;
    delete legacyV66.data.writingVaultSkeletons;
    delete legacyV66.data.writingVaultProgress;

    expect(() => importBackup(JSON.stringify(legacyV66))).not.toThrow();
    expect(getWritingVaultCorpus().length).toBe(BUILTIN_WRITING_CORPUS.length);
    expect(getWritingVaultSkeletons().length).toBe(BUILTIN_WRITING_SKELETONS.length);
    expect(getWritingVaultProgress()).toEqual({});
  });
});
