import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import type { ReadingPassageRecord } from '@/utils/examStudio';

const bucket = new Map<string, unknown>();
vi.stubGlobal('uni', {
  getStorageSync: (key: string) => (bucket.has(key) ? bucket.get(key) : ''),
  setStorageSync: (key: string, value: unknown) => void bucket.set(key, value),
  removeStorageSync: (key: string) => void bucket.delete(key)
});

const {
  SCHEMA_VERSION,
  STORAGE_KEYS,
  exportBackup,
  getExamArchive,
  getExamPresets,
  getLoreCards,
  getWordFavorites,
  importBackup,
  migrateSchema,
  migrateWordFavoritesV1ToV2,
  sanitizeWordFavorites
} = await import('@/utils/storage');
const { useExamStore } = await import('@/stores/exam');
const { useProgressStore } = await import('@/stores/progress');
const { useAiContextStore } = await import('@/stores/aiContext');

function makePassage(
  id: string,
  createdAt: number,
  overrides: Partial<ReadingPassageRecord> = {}
): ReadingPassageRecord {
  return {
    id,
    examType: 'reading_part_a',
    createdAt,
    title: `Passage ${id}`,
    topic: '科技与AI伦理',
    structure: '对比评述',
    wordCount: 380,
    paragraphs: ['Paragraph one evidence sentence.', 'Paragraph two details.'],
    translations: ['第一段译文', '第二段译文'],
    questions: [
      {
        id: `${id}_q1`,
        index: 0,
        type: 'detail',
        stem: `Stem 1 for ${id}`,
        options: ['A', 'B', 'C', 'D'],
        answer: 1,
        evidenceParagraph: 0,
        evidenceSentence: 'Paragraph one evidence sentence.',
        explanation: 'Explanation 1'
      },
      {
        id: `${id}_q2`,
        index: 1,
        type: 'inference',
        stem: `Stem 2 for ${id}`,
        options: ['A', 'B', 'C', 'D'],
        answer: 2,
        evidenceParagraph: 1,
        evidenceSentence: 'Paragraph two details.',
        explanation: 'Explanation 2'
      }
    ],
    embeddedWords: ['abandon'],
    userAnswers: [null, null],
    submitted: false,
    score: 0,
    favorite: false,
    favoriteQuestionIds: [],
    wrongQuestionIds: [],
    ...overrides
  };
}

describe('exam store', () => {
  beforeEach(() => {
    bucket.clear();
    setActivePinia(createPinia());
  });

  it('归档超过 60 篇时仅淘汰普通旧文章，收藏文章 / 含收藏单题 / 含未攻克错题的文章永不淘汰', () => {
    const store = useExamStore();
    store.init();

    // 最早的 3 篇分别具有不同保护条件
    store.addPassage(makePassage('old_fav_passage', 100, { favorite: true }));
    store.addPassage(makePassage('old_fav_question', 200, { favoriteQuestionIds: ['old_fav_question_q1'] }));
    store.addPassage(makePassage('old_wrong', 300, { wrongQuestionIds: ['old_wrong_q2'] }));
    store.addPassage(makePassage('old_plain', 400));

    // 再加入 60 篇普通新文章
    for (let i = 1; i <= 60; i += 1) {
      store.addPassage(makePassage(`new_${i}`, 1000 + i));
    }

    const ids = new Set(store.archive.map((item) => item.id));
    expect(ids.has('old_fav_passage')).toBe(true);
    expect(ids.has('old_fav_question')).toBe(true);
    expect(ids.has('old_wrong')).toBe(true);
    expect(ids.has('old_plain')).toBe(false);
    expect(store.archive.length).toBe(63);
    expect(store.activePassageId).toBe('new_60');
  });

  it('提交打分、重做错题答对自动销账、移除错题与统计均值', () => {
    const store = useExamStore();
    store.init();

    store.addPassage(makePassage('p1', 1000));
    store.setAnswer('p1', 0, 1); // 正确（2分）
    store.setAnswer('p1', 1, 0); // 错误（正解为2）
    const grade = store.submitPassage('p1');

    expect(grade).not.toBeNull();
    expect(grade?.score).toBe(2);
    expect(store.totalSubmittedCount).toBe(1);
    expect(store.averageScore).toBe(2);
    expect(store.wrongQuestions).toHaveLength(1);
    expect(store.wrongQuestions[0].question.id).toBe('p1_q2');
    expect(store.wrongQuestions[0].userAnswer).toBe(0);
    expect(store.wrongQuestions[0].evidenceParagraphText).toBe('Paragraph two details.');

    // 重做答错仍留在错题列表
    store.retryWrongQuestions('p1', { p1_q2: 3 });
    expect(store.wrongQuestions).toHaveLength(1);
    expect(store.wrongQuestions[0].userAnswer).toBe(3);

    // 重做答对自动销账
    store.retryWrongQuestions('p1', { p1_q2: 2 });
    expect(store.wrongQuestions).toHaveLength(0);

    // 再提交一篇满分 4 分 -> 平均分 (2 + 4) / 2 = 3
    store.addPassage(makePassage('p2', 2000));
    store.setAnswer('p2', 0, 1);
    store.setAnswer('p2', 1, 2);
    store.submitPassage('p2');
    expect(store.totalSubmittedCount).toBe(2);
    expect(store.averageScore).toBe(3);

    // 手动移除错题
    store.addPassage(makePassage('p3', 3000, { wrongQuestionIds: ['p3_q1'] }));
    expect(store.wrongQuestions).toHaveLength(1);
    store.removeWrongQuestion('p3', 'p3_q1');
    expect(store.wrongQuestions).toHaveLength(0);
  });

  it('文章收藏与单题收藏支持跨篇汇总及删除后同步切换 activePassageId', () => {
    const store = useExamStore();
    store.init();

    store.addPassage(makePassage('a', 1000));
    store.addPassage(makePassage('b', 2000));

    expect(store.togglePassageFavorite('a')).toBe(true);
    expect(store.favoritePassages.map((p) => p.id)).toEqual(['a']);
    expect(store.togglePassageFavorite('a')).toBe(false);
    store.setPassageFavorite('a', true);
    expect(store.favoritePassages).toHaveLength(1);

    expect(store.toggleQuestionFavorite('a', 'a_q1')).toBe(true);
    expect(store.toggleQuestionFavorite('b', 'b_q2')).toBe(true);
    expect(store.favoriteQuestions.map((item) => item.question.id)).toEqual(['b_q2', 'a_q1']);
    expect(store.favoriteQuestions[0].passageTitle).toBe('Passage b');
    expect(store.favoriteQuestions[0].evidenceParagraphText).toBe('Paragraph two details.');

    store.setQuestionFavorite('a', 'a_q1', false);
    expect(store.favoriteQuestions.map((item) => item.question.id)).toEqual(['b_q2']);

    store.setActivePassage('b');
    store.deletePassage('b');
    expect(store.activePassageId).toBe('a');
  });

  it('loreCards 与 presets 完整增删改并持久化，lastCustomConfig 可用', () => {
    const store = useExamStore();
    store.init();

    const created = store.upsertLoreCard({
      keyword: '林然',
      summary: '公共政策研究员，关注算法审计。',
      source: 'manual'
    });
    expect(created).not.toBeNull();
    expect(getLoreCards()).toHaveLength(1);

    // 同关键词大小写/再次写入视为更新
    const updated = store.upsertLoreCard({
      keyword: '林然',
      summary: '更新后的角色设定。',
      source: 'web'
    });
    expect(updated?.id).toBe(created?.id);
    expect(updated?.summary).toBe('更新后的角色设定。');
    expect(updated?.source).toBe('web');
    expect(store.loreCards).toHaveLength(1);

    store.deleteLoreCard(created!.id);
    expect(store.loreCards).toHaveLength(0);
    expect(store.loreCardCount).toBe(0);

    const cfg = {
      style: '商业观察评论',
      topic: '商业与消费',
      worldview: '订阅制经济',
      protagonist: '陈舒',
      plot: '维修权博弈',
      embedMistakes: true
    };
    const preset = store.savePreset('维修权剧本', cfg);
    expect(preset).not.toBeNull();
    expect(getExamPresets()).toHaveLength(1);

    store.savePreset('维修权剧本 v2', { ...cfg, plot: '听证会冲突' }, preset!.id);
    expect(store.presets).toHaveLength(1);
    expect(store.presets[0].name).toBe('维修权剧本 v2');
    expect(store.presets[0].config.plot).toBe('听证会冲突');

    store.setLastCustomConfig(cfg);
    expect(store.lastCustomConfig.protagonist).toBe('陈舒');

    store.deletePreset(preset!.id);
    expect(store.presets).toHaveLength(0);
  });

  it('带 questionTranslation / optionTranslations 的文章持久化、老存档无译文兼容及备份导入导出完整往返', () => {
    const store = useExamStore();
    store.init();

    // 带题干译文与选项逐项译文的新文章（含冗余选项前缀，持久化清洗后应去掉）
    const withTrans = makePassage('with_trans', 3000, {
      questions: [
        {
          id: 'with_trans_q1',
          index: 0,
          type: 'detail',
          stem: 'What does Paragraph 1 highlight?',
          questionTranslation: '第一段强调了什么？',
          options: ['Cost', 'Efficiency', 'Privacy', 'Speed'],
          optionTranslations: ['A. 成本', '(B) 效率', 'C、隐私', 'D: 速度'],
          answer: 1,
          evidenceParagraph: 0,
          evidenceSentence: 'Paragraph one evidence sentence.',
          explanation: '首段聚焦效率。'
        },
        {
          id: 'with_trans_q2',
          index: 1,
          type: 'inference',
          stem: 'What can be inferred from Paragraph 2?',
          options: ['Opt A', 'Opt B', 'Opt C', 'Opt D'],
          answer: 2,
          evidenceParagraph: 1,
          evidenceSentence: 'Paragraph two details.',
          explanation: '次段可推断为 C。'
        }
      ]
    });
    // 老存档无译文字段
    const legacyNoTrans = makePassage('legacy_no_trans', 2000);

    store.addPassage(legacyNoTrans);
    store.addPassage(withTrans);

    const persisted = getExamArchive();
    const savedNew = persisted.find((p) => p.id === 'with_trans');
    const savedLegacy = persisted.find((p) => p.id === 'legacy_no_trans');
    expect(savedNew?.questions[0].questionTranslation).toBe('第一段强调了什么？');
    expect(savedNew?.questions[0].optionTranslations).toEqual(['成本', '效率', '隐私', '速度']);
    expect(savedNew?.questions[1].questionTranslation).toBeUndefined();
    expect(savedNew?.questions[1].optionTranslations).toBeUndefined();
    expect(savedLegacy?.questions[0].questionTranslation).toBeUndefined();
    expect(savedLegacy?.questions[0].optionTranslations).toBeUndefined();

    // 备份导出导入完整往返
    const exported = exportBackup();
    bucket.clear();
    importBackup(exported);

    const restored = getExamArchive();
    const restoredNew = restored.find((p) => p.id === 'with_trans');
    const restoredLegacy = restored.find((p) => p.id === 'legacy_no_trans');
    expect(restoredNew?.questions[0].questionTranslation).toBe('第一段强调了什么？');
    expect(restoredNew?.questions[0].optionTranslations).toEqual(['成本', '效率', '隐私', '速度']);
    expect(restoredLegacy?.questions[0].stem).toBe('Stem 1 for legacy_no_trans');
    expect(restoredLegacy?.questions[0].optionTranslations).toBeUndefined();
  });
});

describe('progress store 单词收藏与笔记（独立于错题本）', () => {
  beforeEach(() => {
    bucket.clear();
    setActivePinia(createPinia());
  });

  it('toggleWordFavorite / setWordFavorite / setWordNote 与 mistakes 完全解耦', () => {
    const store = useProgressStore();
    store.init();

    // 收藏单词不影响 mistakes
    expect(store.toggleWordFavorite(1, '核心动词')).toBe(true);
    expect(store.isWordFavorite(1)).toBe(true);
    expect(store.getWordNote(1)).toBe('核心动词');
    expect(store.mistakes).toHaveLength(0);

    // 给未收藏的词写笔记会自动收藏
    store.setWordNote(2, '  熟词僻义注意  ');
    expect(store.isWordFavorite(2)).toBe(true);
    expect(store.getWordNote(2)).toBe('熟词僻义注意');
    expect(store.mistakes).toHaveLength(0);

    // 排序：按 addedAt 倒序（手动写一条更早的时间验证）
    store.setWordFavorite(3, true, 'note3');
    expect(store.favoriteWordIds[0]).toBe(3);
    expect(store.favoriteWords.map((w) => w.id)).toEqual(store.favoriteWordIds);

    // 取消收藏不影响 mistakes，移除错题也不影响收藏
    store.recordMistake(2, 'study');
    expect(store.mistakes).toHaveLength(1);
    store.removeMistake(2);
    expect(store.isWordFavorite(2)).toBe(true);

    expect(store.toggleWordFavorite(2)).toBe(false);
    expect(store.isWordFavorite(2)).toBe(false);
    expect(store.getWordNote(2)).toBe('');
    expect(getWordFavorites()['2']).toBeUndefined();
  });

  it('sanitizeWordFavorites 过滤非法键并截断超长笔记', () => {
    const longNote = 'x'.repeat(250);
    const clean = sanitizeWordFavorites({
      '0': { addedAt: 10 },
      '-1': { addedAt: 10 },
      '01': { addedAt: 10 },
      abc: { addedAt: 10 },
      '12': { addedAt: 1234.9, note: `  ${longNote}  ` },
      '15': { addedAt: -5, note: '   ' },
      '18': 'invalid'
    });
    expect(Object.keys(clean).sort()).toEqual(['12', '15']);
    expect(clean['12'].addedAt).toBe(1234);
    expect(clean['12'].note?.length).toBe(200);
    expect(clean['15']).toEqual({ addedAt: 0 });
  });

  it('migrateWordFavoritesV1ToV2 合并同代表词时保留较早 addedAt 与非空 note', () => {
    const mapper = (oldId: number) => {
      if (oldId === 10 || oldId === 11) return 5;
      if (oldId === 99) return null;
      return oldId;
    };
    const migrated = migrateWordFavoritesV1ToV2(
      {
        '10': { addedAt: 2000 },
        '11': { addedAt: 1000, note: '旧词笔记' },
        '99': { addedAt: 500, note: '应丢弃' },
        '7': { addedAt: 3000, note: '保留' }
      },
      mapper
    );
    expect(migrated).toEqual({
      '5': { addedAt: 1000, note: '旧词笔记' },
      '7': { addedAt: 3000, note: '保留' }
    });
  });

  it('migrateSchema version < 2 时迁移 wordFavorites 并保持 SCHEMA_VERSION = 2', () => {
    expect(SCHEMA_VERSION).toBe(2);
    bucket.set(STORAGE_KEYS.meta, { schemaVersion: 1 });
    bucket.set(STORAGE_KEYS.wordFavorites, {
      '1': { addedAt: 100, note: '迁移测试' }
    });
    migrateSchema();
    const meta = bucket.get(STORAGE_KEYS.meta) as { schemaVersion: number };
    expect(meta.schemaVersion).toBe(2);
    expect(getWordFavorites()['1']).toBeDefined();
  });

  it('备份导入导出完整往返 wordFavorites / examArchive / loreCards / examPresets', () => {
    const progress = useProgressStore();
    const exam = useExamStore();
    progress.init();
    exam.init();

    progress.setWordFavorite(1, true, '好词');
    exam.addPassage(makePassage('bk_p1', 5000, { favorite: true, wrongQuestionIds: ['bk_p1_q2'] }));
    exam.upsertLoreCard({ keyword: '周明', summary: '策展人', source: 'manual' });
    exam.savePreset('默认剧本', {
      style: '文化批评随笔',
      topic: '文化与艺术',
      worldview: '数字博物馆',
      protagonist: '周明',
      plot: '客流反转',
      embedMistakes: true
    });

    const exported = exportBackup();
    bucket.clear();
    importBackup(exported);

    expect(getWordFavorites()['1']?.note).toBe('好词');
    expect(getExamArchive().map((p) => p.id)).toEqual(['bk_p1']);
    expect(getLoreCards().map((c) => c.keyword)).toEqual(['周明']);
    expect(getExamPresets().map((p) => p.name)).toEqual(['默认剧本']);

    // 老备份不含这些字段时不破坏本机现有数据
    const legacy = JSON.parse(exported);
    delete legacy.data.wordFavorites;
    delete legacy.data.examArchive;
    delete legacy.data.loreCards;
    delete legacy.data.examPresets;
    importBackup(JSON.stringify(legacy));
    expect(getWordFavorites()['1']?.note).toBe('好词');
    expect(getExamArchive().map((p) => p.id)).toEqual(['bk_p1']);
    expect(getLoreCards().map((c) => c.keyword)).toEqual(['周明']);
    expect(getExamPresets().map((p) => p.name)).toEqual(['默认剧本']);
  });
});

describe('aiContext store', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it('上下文注册、清除、唤起悬浮球与摘要格式化', () => {
    const ctx = useAiContextStore();
    expect(ctx.contextBadge).toBe('学情总览');

    ctx.setContext({
      page: 'exam',
      label: '阅读 Part A · 第 2 题',
      word: { id: 1, word: 'abandon', unit: 1, lesson: 1, meaning: 'v. 放弃' },
      passageId: 'p1',
      passageTitle: 'AI Governance',
      questionIndex: 1,
      questionStem: 'What does the author imply?',
      questionOptions: ['Opt A', 'Opt B', 'Opt C', 'Opt D'],
      userPicked: 2,
      submitted: true
    });
    expect(ctx.contextBadge).toBe('阅读 Part A · 第 2 题');
    const summary = ctx.formatContextSummary();
    expect(summary).toContain('abandon');
    expect(summary).toContain('Unit 1 · Lesson 1');
    expect(summary).toContain('第 2 题');
    expect(summary).toContain('C. Opt C');
    expect(summary).toContain('用户作答：C（已提交）');

    ctx.openOrbWithPrompt('请解析这题');
    expect(ctx.orbOpen).toBe(true);
    expect(ctx.consumePendingPrompt()).toBe('请解析这题');
    expect(ctx.consumePendingPrompt()).toBe('');
    ctx.closeOrb();
    expect(ctx.orbOpen).toBe(false);

    // 传入不匹配的 page 不会误清当前上下文
    ctx.clearContext('study');
    expect(ctx.current).not.toBeNull();
    ctx.clearContext('exam');
    expect(ctx.current).toBeNull();
    expect(ctx.contextBadge).toBe('学情总览');
  });

  it('两段式流水线工具：Stage 1 提示词与 Stage 2 精译解析合并无损', async () => {
    const {
      buildExamStage1Prompt,
      buildExamStage2EnrichPrompt,
      isTwoStageExamType,
      mergeExamStage2Enrichment
    } = await import('@/utils/examStudio');
    const { parseReadingJson } = await import('@/utils/examPlugins/readingPartA');

    expect(isTwoStageExamType('reading_part_a')).toBe(true);
    expect(isTwoStageExamType('cloze')).toBe(true);
    expect(isTwoStageExamType('new_type')).toBe(true);
    expect(isTwoStageExamType('translation')).toBe(false);
    expect(isTwoStageExamType('writing')).toBe(false);

    const s1Prompt = buildExamStage1Prompt('reading_part_a', 'BASE');
    expect(s1Prompt).toContain('第 1/2 步');
    expect(s1Prompt).toContain('严禁在思考过程中预演');

    const baseRecord = parseReadingJson(JSON.stringify({
      title: 'Urban Commons',
      topic: '城市公共空间',
      paragraphs: ['Public parks anchor modern neighborhoods.', 'Yet maintenance budgets often shrink.'],
      embeddedWords: ['anchor'],
      questions: [
        {
          type: 'detail',
          stem: 'What do public parks do?',
          options: ['Anchor neighborhoods', 'Raise rents', 'Block transit', 'Cut taxes'],
          answer: 0,
          evidenceParagraph: 0
        }
      ]
    }));
    expect(baseRecord.translations).toEqual(['', '']);
    expect(baseRecord.questions[0].explanation).toBe('');

    const s2Prompt = buildExamStage2EnrichPrompt(baseRecord);
    expect(s2Prompt).toContain('第 2/2 步');
    expect(s2Prompt).toContain('Urban Commons');

    const merged = mergeExamStage2Enrichment(baseRecord, JSON.stringify({
      translations: ['公园是现代社区的基石。', '然而维护预算经常缩水。'],
      questionEnrichments: [
        {
          index: 0,
          questionTranslation: '公园有什么作用？',
          optionTranslations: ['维系社区', '推高租金', '阻碍交通', '削减税收'],
          evidenceParagraph: 0,
          evidenceSentence: 'Public parks anchor modern neighborhoods.',
          explanation: '第一段首句明确指出公园维系现代社区，故选 A。'
        }
      ]
    }));

    expect(merged.translations).toEqual(['公园是现代社区的基石。', '然而维护预算经常缩水。']);
    expect(merged.questions[0].questionTranslation).toBe('公园有什么作用？');
    expect(merged.questions[0].optionTranslations).toEqual(['维系社区', '推高租金', '阻碍交通', '削减税收']);
    expect(merged.questions[0].evidenceSentence).toBe('Public parks anchor modern neighborhoods.');
    expect(merged.questions[0].explanation).toContain('故选 A');
  });
});
