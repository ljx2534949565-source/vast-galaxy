import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { TAB_ITEMS, TAB_ORDER } from '@/config/tabs';
import { SYNTAX_BLUEPRINTS } from '@/data/syntaxBlueprints';
import { BUILTIN_SYNTAX_SENTENCES } from '@/data/syntaxSentences';
import { useSyntaxStore } from '@/stores/syntax';
import { addLocalDays, startOfDay } from '@/utils/sm2';
import { createTabScrollMemory, spanMs } from '@/utils/tabMotion';
import {
  STORAGE_KEYS,
  SYNTAX_STORAGE_KEYS,
  exportBackup,
  getCustomSyntaxSentences,
  getDailyLog,
  getProgress,
  getSyntaxProgress,
  importBackup,
  initStorage,
  saveProgress
} from '@/utils/storage';
import {
  buildDueSyntaxQueue,
  buildSyntaxTutorPrompt,
  createSyntaxCard,
  getSyntaxCardStatus,
  isSyntaxCardDue,
  parseAiSyntaxResponse,
  reviewSyntaxCard
} from '@/utils/syntaxLab';

const ROOT = resolve(process.cwd());
const readSrc = (rel: string) => readFileSync(resolve(ROOT, rel), 'utf8');

function createMemoryStorage() {
  const map = new Map<string, unknown>();
  return {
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

describe('v6.5 长难句拆解室：5 格 Dock 导航、内置题库、SM-2 与备份兼容', () => {
  const mem = createMemoryStorage();

  beforeEach(() => {
    mem.clear();
    const classList = { toggle: () => {}, add: () => {}, remove: () => {} };
    const style = { colorScheme: '', setProperty: () => {}, removeProperty: () => {} };
    vi.stubGlobal('uni', mem);
    vi.stubGlobal('window', {
      matchMedia: () => ({ matches: false, addEventListener: () => {} }),
      addEventListener: () => {}
    });
    vi.stubGlobal('document', {
      documentElement: { dataset: {}, style, classList },
      querySelector: () => null
    });
    setActivePinia(createPinia());
  });

  it('任务一：底部 Dock 升级为 5 格对称布局 AI | 单词 | 句法 | 收藏 | 音乐，原 4 格编号与独立滚动记忆完整保留', () => {
    expect(TAB_ITEMS).toEqual([
      { index: 1, label: 'AI', icon: 'spark' },
      { index: 0, label: '单词', icon: 'book' },
      { index: 4, label: '句法', icon: 'syntax' },
      { index: 3, label: '收藏', icon: 'star' },
      { index: 2, label: '音乐', icon: 'music' }
    ]);
    expect(TAB_ORDER).toEqual([1, 0, 4, 3, 2]);
    expect(spanMs(4)).toBe(470);

    // 5 个 Tab 各自拥有独立 scrollTop 记忆，互不污染
    const memo = createTabScrollMemory();
    memo.save(1, 1200);
    memo.save(0, 520);
    memo.save(4, 860);
    memo.save(3, 310);
    memo.save(2, 140);
    expect(memo.get(1)).toBe(1200);
    expect(memo.get(0)).toBe(520);
    expect(memo.get(4)).toBe(860);
    expect(memo.get(3)).toBe(310);
    expect(memo.get(2)).toBe(140);

    const bottomNav = readSrc('src/components/BottomNav.vue');
    expect(bottomNav).toContain('width: calc((100% - 16rpx) / 5);');
    expect(bottomNav).toContain('white-space: nowrap;');
    expect(bottomNav).toContain('.nav.is-dragging .nav-item:active { transform: none; }');

    const indexVue = readSrc('src/pages/index/index.vue');
    expect(indexVue).toContain('const LAST_TAB = 4;');
    expect(indexVue).toContain('data-tab="4"');
    expect(indexVue).toContain('<SyntaxPanel :panel-active="tab === 4 || liveTabs.includes(4)" />');
    expect(indexVue).toContain('data-tab="0"');
    expect(indexVue).toContain('data-tab="1"');
    expect(indexVue).toContain('data-tab="3"');
    expect(indexVue).toContain('data-tab="2"');
  });

  it('任务二(1&2)：4 大高频语法积木骨架与 24 句考研英语二内置难句题库数据完整且可交互拆解', () => {
    expect(SYNTAX_BLUEPRINTS.map((b) => b.id)).toEqual(['core_trunk', 'clauses', 'non_finite', 'special']);
    for (const bp of SYNTAX_BLUEPRINTS) {
      expect(bp.mnemonic.length).toBeGreaterThan(10);
      expect(bp.checklist.length).toBeGreaterThanOrEqual(3);
      expect(bp.examples.length).toBeGreaterThanOrEqual(2);
      expect(bp.translationTips.length).toBeGreaterThanOrEqual(2);
    }

    expect(BUILTIN_SYNTAX_SENTENCES.length).toBe(24);
    const idSet = new Set<string>();
    const topics = new Set<string>();
    const tags = new Set<string>();
    const diffs = new Set<number>();

    for (const item of BUILTIN_SYNTAX_SENTENCES) {
      expect(idSet.has(item.id)).toBe(false);
      idSet.add(item.id);
      topics.add(item.topic);
      diffs.add(item.difficulty);
      item.tags.forEach((t) => tags.add(t));

      expect(item.chunks.length).toBeGreaterThanOrEqual(3);
      expect(item.chunks.some((c) => c.isPredicate === true)).toBe(true);
      expect(item.chunks.some((c) => c.isCore === true)).toBe(true);
      expect(item.chunks.some((c) => c.foldable === true)).toBe(true);
      expect(item.tree.length).toBeGreaterThanOrEqual(2);
      expect(item.trunkEn.trim().length).toBeGreaterThan(5);
      expect(item.trunkZh.trim().length).toBeGreaterThan(3);
      expect(item.literalZh.trim().length).toBeGreaterThan(6);
      expect(item.idiomaticZh.trim().length).toBeGreaterThan(6);
      expect(item.translationTip.trim().length).toBeGreaterThan(8);
      expect(item.keyPoint.trim().length).toBeGreaterThan(8);
    }

    expect([...topics].sort()).toEqual(['biography', 'economy', 'society', 'tech']);
    expect([...tags].sort()).toEqual(['clauses', 'core_trunk', 'non_finite', 'special']);
    expect([...diffs].sort()).toEqual([1, 2, 3]);
  });

  it('任务二(3)：SM-2 遗忘曲线调度与今日难句回炉队列精准一致', () => {
    const day0 = startOfDay(new Date(2027, 0, 2));
    const card0 = createSyntaxCard('syn_01', day0);
    expect(isSyntaxCardDue(card0, day0)).toBe(true);

    // 首次秒拆（known）-> 1 天后回炉，状态 mastered
    const r1 = reviewSyntaxCard(card0, 'known', day0);
    expect(r1.interval).toBe(1);
    expect(r1.repetitions).toBe(1);
    expect(r1.status).toBe('mastered');
    expect(isSyntaxCardDue(r1, day0)).toBe(false);
    expect(isSyntaxCardDue(r1, addLocalDays(day0, 1))).toBe(true);

    // 第二次秒拆 -> 6 天后回炉
    const day1 = addLocalDays(day0, 1);
    const r2 = reviewSyntaxCard(r1, 'known', day1);
    expect(r2.interval).toBe(6);
    expect(r2.repetitions).toBe(2);

    // 遗忘（forgot）-> 重置 repetitions=0、interval=1、lapses+1、status=learning
    const day7 = addLocalDays(day1, 6);
    const r3 = reviewSyntaxCard(r2, 'forgot', day7);
    expect(r3.repetitions).toBe(0);
    expect(r3.interval).toBe(1);
    expect(r3.lapses).toBe(1);
    expect(r3.status).toBe('learning');

    // 回炉队列优先排最先到期与 lapses 更高的句子
    const queue = buildDueSyntaxQueue(
      BUILTIN_SYNTAX_SENTENCES,
      {
        syn_02: { ...createSyntaxCard('syn_02', day0), dueDate: addLocalDays(day0, 1), lapses: 0 },
        syn_03: { ...createSyntaxCard('syn_03', day0), dueDate: day0, lapses: 2 },
        syn_04: { ...createSyntaxCard('syn_04', day0), dueDate: day0, lapses: 0 },
        syn_05: { ...createSyntaxCard('syn_05', day0), dueDate: addLocalDays(day0, 5), status: 'mastered' }
      },
      addLocalDays(day0, 1)
    );
    expect(queue).toEqual(['syn_03', 'syn_04', 'syn_02']);
    expect(getSyntaxCardStatus({ ...r1, dueDate: addLocalDays(day0, 4) }, day0)).toBe('mastered');
  });

  it('任务二(4)：AI 随手丢句拆解解析器、未配置引导与入库加入 SM-2 队列', async () => {
    const rawEn = 'Despite rapid advances in automation, firms investing in human judgment still outperform rivals.';
    const mockAiJson = [
      '```json',
      JSON.stringify({
        difficulty: 2,
        tags: ['non_finite', 'core_trunk'],
        tagLabels: ['让步介词短语', '现在分词定语'],
        trunkEn: 'Firms still outperform rivals.',
        trunkZh: '企业依然胜过竞争对手。',
        chunks: [
          { text: 'Despite rapid advances in automation,', role: 'adverbial', label: '让步状语', isCore: false, foldable: true, note: '交代让步背景' },
          { text: 'firms', role: 'subject', label: '核心主语', isCore: true, note: '主句主语' },
          { text: 'investing in human judgment', role: 'non_finite', label: '现在分词定语', isCore: false, foldable: true, note: '修饰 firms' },
          { text: 'still outperform', role: 'predicate', label: '核心谓语', isCore: true, isPredicate: true, note: '主句核心谓语' },
          { text: 'rivals.', role: 'object', label: '核心宾语', isCore: true, note: '竞争对手' }
        ],
        tree: [
          { level: 0, badge: '核心主干', role: 'predicate', text: 'firms still outperform rivals', explain: '企业仍胜过竞争对手' }
        ],
        literalZh: '尽管自动化迅速进步，投资人类判断的企业仍然胜过竞争对手。',
        idiomaticZh: '尽管自动化突飞猛进，但重视人类判断力的企业依然领先于竞争对手。',
        translationTip: 'Despite 短语放句首顺译为「尽管……但……」。',
        keyPoint: '跳过分词定语 investing，锁定谓语 outperform。'
      }),
      '```'
    ].join('\n');

    const parsed = parseAiSyntaxResponse(rawEn, mockAiJson, 1735800000000);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.sentence.source).toBe('custom');
      expect(parsed.sentence.chunks.some((c) => c.isPredicate)).toBe(true);
      expect(parsed.sentence.idiomaticZh).toContain('重视人类判断力');

      const prompt = buildSyntaxTutorPrompt(parsed.sentence, 1);
      expect(prompt).toContain(rawEn);
      expect(prompt).toContain('找核心谓语动词');

      // 存入我的难句库后自动进入 SM-2 待回炉队列
      const store = useSyntaxStore();
      store.init();
      const saved = store.saveCustomSentence(parsed.sentence);
      expect(store.customCount).toBe(1);
      expect(store.dueSentenceIds).toContain(saved.id);
      expect(store.startReviewRound()).toBe(true);
      expect(store.reviewMode).toBe(true);
      expect(store.activeSentenceId).toBe(saved.id);
    }

    // 未配置 AI Key 时给出友好引导且不报错
    const store2 = useSyntaxStore();
    const res = await store2.analyzeCustomSentence(rawEn);
    expect(res.ok).toBe(false);
    expect(res.error).toContain('尚未配置可用 AI 引擎');
  });

  it('任务三：独立存储键不污染单词与热力图，全量 JSON 备份往返与 v6.4.x 旧备份平滑兼容', () => {
    // 1. 独立命名空间校验（不侵入既有 24 个 STORAGE_KEYS）
    const existingKeys = new Set<string>(Object.values(STORAGE_KEYS));
    expect(existingKeys.has(SYNTAX_STORAGE_KEYS.progress)).toBe(false);
    expect(existingKeys.has(SYNTAX_STORAGE_KEYS.customSentences)).toBe(false);
    expect(SYNTAX_STORAGE_KEYS.progress).toBe('ky_syntax_v1_progress');
    expect(SYNTAX_STORAGE_KEYS.customSentences).toBe('ky_syntax_v1_custom');

    initStorage();
    saveProgress({
      '1': { wordId: 1, ef: 2.5, interval: 6, repetitions: 2, dueDate: 1735600000000, status: 'mastered', lapses: 0, lastQuality: 5 }
    });

    const store = useSyntaxStore();
    store.init();
    store.gradeSentence('syn_01', 'known', new Date(2027, 0, 2));
    const parsed = parseAiSyntaxResponse(
      'Although markets fluctuate daily, disciplined investors focus on long-term fundamentals.',
      JSON.stringify({
        trunkEn: 'Disciplined investors focus on long-term fundamentals.',
        trunkZh: '自律的投资者关注长期基本面。',
        literalZh: '尽管市场每日波动，自律的投资者仍关注长期基本面。',
        idiomaticZh: '尽管市场日日起伏，自律的投资者始终聚焦于长期基本面。',
        translationTip: 'Although 引导让步状语从句，顺译即可。',
        keyPoint: 'focus on 是核心谓语。'
      }),
      1735800000000
    );
    expect(parsed.ok).toBe(true);
    if (parsed.ok) store.saveCustomSentence(parsed.sentence);

    // 确认单词进度与热力图完全未受污染
    expect(Object.keys(getProgress())).toEqual(['1']);
    expect(getDailyLog()).toEqual({});

    // 2. 全量备份导出与恢复往返
    const exported = exportBackup();
    const exportedObj = JSON.parse(exported);
    expect(exportedObj.data.syntaxProgress.syn_01.status).toBe('mastered');
    expect(exportedObj.data.syntaxCustomSentences).toHaveLength(1);

    mem.clear();
    initStorage();
    importBackup(exported);
    expect(getSyntaxProgress().syn_01.status).toBe('mastered');
    expect(getCustomSyntaxSentences()).toHaveLength(1);
    expect(getProgress()['1'].interval).toBe(6);

    // 3. 模拟导入 v6.4.x 旧备份（不含 syntaxProgress / syntaxCustomSentences）：平滑兼容并初始化为空不报错
    const legacyV64Backup = JSON.parse(exported);
    delete legacyV64Backup.data.syntaxProgress;
    delete legacyV64Backup.data.syntaxCustomSentences;
    expect(() => importBackup(JSON.stringify(legacyV64Backup))).not.toThrow();
    expect(getSyntaxProgress()).toEqual({});
    expect(getCustomSyntaxSentences()).toEqual([]);
    expect(getProgress()['1'].interval).toBe(6);

    store.reload();
    expect(store.customCount).toBe(0);
    expect(store.masteredCount).toBe(0);
  });

  it('工程红线守卫：长难句拆解室全部新增与改动组件 0 v-html/innerHTML、0 非法 CSS 过渡', () => {
    const targets = [
      'src/components/BottomNav.vue',
      'src/pages/index/index.vue',
      'src/components/panels/SyntaxPanel.vue',
      'src/components/syntax/SyntaxAtlasSection.vue',
      'src/components/syntax/SyntaxWorkshopSection.vue',
      'src/components/syntax/SyntaxLibrarySection.vue',
      'src/components/syntax/SyntaxAnalyzeSection.vue'
    ];
    for (const rel of targets) {
      const content = readSrc(rel);
      expect(content, `${rel} must not contain v-html/innerHTML`).not.toMatch(/v-html|\.innerHTML/);
      expect(content, `${rel} must not transition backdrop-filter/border-radius/filter`).not.toMatch(
        /transition\s*:[^;]*(?:backdrop-filter|border-radius|\bfilter\b)/i
      );
    }
  });
});
