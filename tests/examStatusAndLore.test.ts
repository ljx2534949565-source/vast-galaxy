import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import {
  ARGUMENT_STRUCTURES,
  DEFAULT_EXAM_CUSTOM_CONFIG,
  type LoreCard
} from '@/utils/examStudio';
import {
  buildReadingPartAPrompt,
  lookupCoreWord,
  lookupLexiconWord
} from '@/utils/examPlugins/readingPartA';
import { buildClozePrompt } from '@/utils/examPlugins/cloze';
import { buildNewTypePrompt } from '@/utils/examPlugins/newType';
import { buildTranslationPrompt, parseTranslationJson } from '@/utils/examPlugins/translation';
import { buildWritingPrompt, collectLearnedVocabSample } from '@/utils/examPlugins/writing';
import {
  coreWordById,
  syncCustomWordsToLookup
} from '@/utils/wordLookup';
import { CUSTOM_WORD_ID_START, type CustomWordItem } from '@/utils/quiz';

const bucket = new Map<string, unknown>();
vi.stubGlobal('uni', {
  getStorageSync: (key: string) => (bucket.has(key) ? bucket.get(key) : ''),
  setStorageSync: (key: string, value: unknown) => void bucket.set(key, value),
  removeStorageSync: (key: string) => void bucket.delete(key)
});

const streamChatMock = vi.fn();
vi.mock('@/utils/cloudStream', () => ({
  streamChat: (...args: unknown[]) => streamChatMock(...args),
  cancelCloudStream: vi.fn().mockResolvedValue(undefined)
}));

const localGenerateStreamMock = vi.fn();
vi.mock('@/utils/localModel', () => ({
  generateStream: (...args: unknown[]) => localGenerateStreamMock(...args),
  runLocalExclusive: <T>(fn: () => Promise<T>) => fn()
}));

const resolveLoreWithCacheMock = vi.fn();
vi.mock('@/utils/webSearch', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/utils/webSearch')>();
  return {
    ...actual,
    canUseWebSearch: () => true,
    resolveLoreWithCache: (...args: unknown[]) => resolveLoreWithCacheMock(...args)
  };
});

const { getExamPresets, getLoreCards } = await import('@/utils/storage');
const { useExamStore } = await import('@/stores/exam');
const { useLabStore } = await import('@/stores/lab');
const { useSettingsStore } = await import('@/stores/settings');

function makeLongLoreCards(count: number): LoreCard[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `lore_long_${i + 1}`,
    keyword: `角色设定${i + 1}`,
    summary:
      `这是角色设定${i + 1}的核心背景简介。他长期从事公共政策与城市治理田野研究，并在多场行业听证会中坚持公开算法透明度和基层公平原则。第三句用于拉长单条设定长度以确保触发六百字或三百六十字预算裁剪规则并保持句末完整。`,
    source: 'manual',
    updatedAt: 1000 + i
  }));
}

describe('5 题型插件统一多选设定卡与 600/360 字预算控制', () => {
  it('readingPartA / cloze / newType / translation / writing 全部遵守 600 字云端预算与 360 字本地预算', () => {
    const cards = makeLongLoreCards(7);

    const promptsCloud = [
      buildReadingPartAPrompt({ config: DEFAULT_EXAM_CUSTOM_CONFIG, loreCards: cards }),
      buildClozePrompt({
        config: DEFAULT_EXAM_CUSTOM_CONFIG,
        structure: ARGUMENT_STRUCTURES[0],
        recentTitles: [],
        targetWords: [],
        loreCards: cards
      }),
      buildNewTypePrompt({
        config: DEFAULT_EXAM_CUSTOM_CONFIG,
        structure: ARGUMENT_STRUCTURES[0],
        recentTitles: [],
        targetWords: [],
        loreCards: cards
      }),
      buildTranslationPrompt({ config: DEFAULT_EXAM_CUSTOM_CONFIG, loreCards: cards }),
      buildWritingPrompt({ config: { ...DEFAULT_EXAM_CUSTOM_CONFIG, writingPart: 'small' }, loreCards: cards }),
      buildWritingPrompt({ config: { ...DEFAULT_EXAM_CUSTOM_CONFIG, writingPart: 'big' }, loreCards: cards })
    ];

    for (const p of promptsCloud) {
      expect(p).toContain('- 角色设定1：');
      expect(p).toContain('张设定卡因长度预算略去');
      expect(p).not.toContain('- 角色设定7：');
    }

    // 本地模型 360 字预算裁剪更紧，包含更少设定卡
    const localPrompt = buildReadingPartAPrompt({
      config: DEFAULT_EXAM_CUSTOM_CONFIG,
      loreCards: cards,
      loreBudget: { maxCards: 5, maxTotalChars: 360 }
    });
    const cloudPrompt = promptsCloud[0];
    expect(localPrompt).toContain('- 角色设定1：');
    expect(localPrompt).toContain('张设定卡因长度预算略去');
    expect(localPrompt.length).toBeLessThan(cloudPrompt.length);
  });

  it('cloze 与 newType 保持 loreSummary 向后兼容', () => {
    const clozeLegacy = buildClozePrompt({
      config: DEFAULT_EXAM_CUSTOM_CONFIG,
      structure: ARGUMENT_STRUCTURES[0],
      recentTitles: [],
      targetWords: [],
      loreSummary: '老版本设定摘要测试'
    });
    expect(clozeLegacy).toContain('老版本设定摘要测试');

    const newTypeLegacy = buildNewTypePrompt({
      config: DEFAULT_EXAM_CUSTOM_CONFIG,
      structure: ARGUMENT_STRUCTURES[1],
      recentTitles: [],
      targetWords: [],
      loreSummary: '新题型老版本摘要'
    });
    expect(newTypeLegacy).toContain('新题型老版本摘要');
  });
});

describe('lookupLexiconWord 与 collectLearnedVocabSample 核心词零污染', () => {
  const customItem: CustomWordItem = {
    id: CUSTOM_WORD_ID_START + 7,
    word: 'serendipity',
    phonetic: '/ˌserənˈdɪpəti/',
    pos: 'n.',
    meaning: '意外发现珍奇事物的运气',
    unit: 0,
    lesson: 0,
    isCustom: true,
    tier: 'beyond',
    source: 'ai_scan',
    createdAt: 1000,
    updatedAt: 1000
  };
  const customVerb: CustomWordItem = {
    id: CUSTOM_WORD_ID_START + 8,
    word: 'gamify',
    phonetic: '/ˈɡeɪmɪfaɪ/',
    pos: 'v.',
    meaning: '将……游戏化',
    unit: 0,
    lesson: 0,
    isCustom: true,
    tier: 'extended',
    source: 'manual',
    createdAt: 1001,
    updatedAt: 1001
  };

  beforeEach(() => {
    syncCustomWordsToLookup([customItem, customVerb]);
  });

  it('lookupCoreWord 保持纯 2192 语义，lookupLexiconWord 同时命中核心词与自定义词（含屈折还原）', () => {
    expect(lookupCoreWord('serendipity')).toBeNull();
    expect(lookupCoreWord('gamified')).toBeNull();

    expect(lookupLexiconWord('serendipity')?.id).toBe(customItem.id);
    expect(lookupLexiconWord('gamified')?.id).toBe(customVerb.id);
    expect(lookupLexiconWord('gamifying')?.id).toBe(customVerb.id);
    expect(lookupLexiconWord('observed')?.id).toBe(lookupCoreWord('observe')?.id);
  });

  it('collectLearnedVocabSample 严格过滤自定义扩展词，绝不伪造 Unit 1 · Lesson 1', () => {
    const coreFirst = Array.from(coreWordById.values())[0];
    const sample = collectLearnedVocabSample({
      progress: {
        [String(customItem.id)]: {
          wordId: customItem.id,
          ef: 2.5,
          interval: 20,
          repetitions: 5,
          dueDate: 0,
          status: 'mastered',
          lapses: 0,
          lastQuality: 5
        },
        [String(coreFirst.id)]: {
          wordId: coreFirst.id,
          ef: 2.5,
          interval: 10,
          repetitions: 3,
          dueDate: 0,
          status: 'mastered',
          lapses: 0,
          lastQuality: 5
        }
      },
      knownWords: { [String(customVerb.id)]: 9999 },
      wordFavorites: { [String(customItem.id)]: { addedAt: 9999 } }
    }, 20);

    expect(sample.map((s) => s.id)).toEqual([coreFirst.id]);
    expect(sample.some((s) => s.id >= CUSTOM_WORD_ID_START)).toBe(false);
  });
});

describe('exam store 脏 LoreCard ID 自动清理、重名合并映射与 init 非破坏保护', () => {
  beforeEach(() => {
    bucket.clear();
    streamChatMock.mockReset();
    localGenerateStreamMock.mockReset();
    resolveLoreWithCacheMock.mockReset();
    setActivePinia(createPinia());
  });

  it('删除设定卡时自动清理 lastCustomConfig 与 presets 中的脏 ID 并持久化预设', () => {
    const exam = useExamStore();
    exam.init();

    const c1 = exam.upsertLoreCard({ id: 'card_1', keyword: '林然', summary: '政策研究员' })!;
    const c2 = exam.upsertLoreCard({ id: 'card_2', keyword: '陈舒', summary: '劳动经济学者' })!;

    exam.setLastCustomConfig({
      ...DEFAULT_EXAM_CUSTOM_CONFIG,
      selectedLoreCardIds: [c1.id, c2.id]
    });
    exam.savePreset('双主角组合', {
      ...DEFAULT_EXAM_CUSTOM_CONFIG,
      selectedLoreCardIds: [c1.id, c2.id]
    });

    exam.deleteLoreCard(c1.id);

    expect(exam.lastCustomConfig.selectedLoreCardIds).toEqual([c2.id]);
    expect(exam.presets[0].config.selectedLoreCardIds).toEqual([c2.id]);
    expect(getExamPresets()[0].config.selectedLoreCardIds).toEqual([c2.id]);

    exam.deleteLoreCard(c2.id);
    expect(exam.lastCustomConfig.selectedLoreCardIds).toBeUndefined();
    expect(exam.presets[0].config.selectedLoreCardIds).toBeUndefined();
    expect(getExamPresets()[0].config.selectedLoreCardIds).toBeUndefined();
  });

  it('编辑设定卡改名与旧卡重名合并时，自动将旧 ID 映射到存活卡 ID 且去重', () => {
    const exam = useExamStore();
    exam.init();

    const cardA = exam.upsertLoreCard({ id: 'card_a', keyword: '林然', summary: '旧设定 A' })!;
    const cardB = exam.upsertLoreCard({ id: 'card_b', keyword: '周明', summary: '旧设定 B' })!;

    exam.setLastCustomConfig({
      ...DEFAULT_EXAM_CUSTOM_CONFIG,
      selectedLoreCardIds: [cardA.id]
    });
    exam.savePreset('合并前预设', {
      ...DEFAULT_EXAM_CUSTOM_CONFIG,
      selectedLoreCardIds: [cardA.id, cardB.id]
    });

    // 把 cardA 改名为与 cardB 相同的关键词「周明」，触发重名合并
    const survivor = exam.upsertLoreCard({
      id: cardA.id,
      keyword: '周明',
      summary: '合并后的周明设定'
    })!;

    expect(exam.loreCards).toHaveLength(1);
    expect(exam.loreCards[0].id).toBe(survivor.id);
    expect(exam.lastCustomConfig.selectedLoreCardIds).toEqual([survivor.id]);
    expect(exam.presets[0].config.selectedLoreCardIds).toEqual([survivor.id]);
    expect(getExamPresets()[0].config.selectedLoreCardIds).toEqual([survivor.id]);
  });

  it('已加载状态重复调用 init() 不覆盖内存中用户刚改过的 lastCustomConfig，但会清理失效 ID', () => {
    const exam = useExamStore();
    exam.init();

    const card = exam.upsertLoreCard({ id: 'card_live', keyword: '叶舟', summary: '科普专栏作家' })!;
    exam.setLastCustomConfig({
      ...DEFAULT_EXAM_CUSTOM_CONFIG,
      topic: '用户刚刚修改的题材',
      selectedLoreCardIds: [card.id, 'stale_ghost_id']
    });

    exam.init();
    expect(exam.lastCustomConfig.topic).toBe('用户刚刚修改的题材');
    expect(exam.lastCustomConfig.selectedLoreCardIds).toEqual([card.id]);
  });
});

describe('exam store 后台状态机、精批未读红点、截断续写与多卡联网融合', () => {
  beforeEach(() => {
    bucket.clear();
    streamChatMock.mockReset();
    localGenerateStreamMock.mockReset();
    resolveLoreWithCacheMock.mockReset();
    setActivePinia(createPinia());
  });

  it('精批完成后递增 unreadGradedCount 并产出准确后台摘要，consumeLastGradedId 正确消费', async () => {
    const exam = useExamStore();
    const lab = useLabStore();
    exam.init();
    lab.init();
    lab.setNetwork(true);
    lab.saveCloudProfile({
      name: 'Cloud',
      apiKey: 'sk-test-grade-key-123456',
      apiBase: 'https://api.example.com/v1',
      model: 'gpt-4o-mini'
    });

    const trans = parseTranslationJson(JSON.stringify({
      title: 'Urban Libraries',
      sourceParagraph: 'Public libraries provide quiet workspaces without purchase barriers.',
      referenceTranslation: '公共图书馆提供无消费门槛的安静学习空间。'
    }));
    exam.addPassage(trans);
    exam.updateSubjectiveDraft(trans.id, '公共图书馆提供没有消费门槛的安静空间。');

    streamChatMock.mockResolvedValueOnce({
      ok: true,
      text: JSON.stringify({
        score: 12,
        maxScore: 15,
        bandLabel: '第二档 10–12 分',
        overallComment: '译文准确通顺。',
        dimensions: { accuracy: '忠实原文', fluency: '表达流畅' },
        corrections: [],
        vocabUpgrades: [],
        referenceModel: '公共图书馆提供无消费门槛的安静工作空间。'
      })
    });

    expect(exam.hasBackgroundActivity).toBe(false);
    expect(exam.totalUnreadCount).toBe(0);
    expect(exam.backgroundSummaryText).toBe('');

    const res = await exam.gradeSubjectivePassage(trans.id, { useHandwriting: false });
    expect(res.ok).toBe(true);
    expect(exam.lastGradedPassageId).toBe(trans.id);
    expect(exam.unreadGradedCount).toBe(1);
    expect(exam.totalUnreadCount).toBe(1);
    expect(exam.backgroundSummaryText).toBe('精批报告已就绪 · 点击查看');

    expect(exam.consumeLastGradedId()).toBe(trans.id);
    expect(exam.unreadGradedCount).toBe(0);
    expect(exam.totalUnreadCount).toBe(0);
    expect(exam.backgroundSummaryText).toBe('');
  });

  it('startBackgroundGenerate 多卡融合仅对未覆盖关键词联网查设，截断后 continueBackgroundGenerate 补全并记未读', async () => {
    const exam = useExamStore();
    const lab = useLabStore();
    const settings = useSettingsStore();
    exam.init();
    lab.init();
    settings.aiFeatures.webSearchLore = true;
    lab.setNetwork(true);
    lab.saveCloudProfile({
      name: 'Cloud',
      apiKey: 'sk-test-gen-key-123456',
      apiBase: 'https://api.example.com/v1',
      model: 'gpt-4o-mini'
    });

    const c1 = exam.upsertLoreCard({ id: 'c_sel_1', keyword: '林然', summary: '公共政策研究员' })!;
    const c2 = exam.upsertLoreCard({ id: 'c_sel_2', keyword: '下北泽', summary: '东京独立音乐聚落' })!;

    resolveLoreWithCacheMock.mockResolvedValueOnce({
      created: true,
      card: {
        id: 'c_web_1',
        keyword: '海绵公园',
        summary: '生态防洪滨水改造工程',
        source: 'web',
        updatedAt: Date.now()
      }
    });

    // 首次生成与 2 次后台静默自动续写均仍处于截断态，最终暴露手动续写入口
    const halfJson = '{"title": "Truncated Translation", "sourceParagraph": "Urban planners design resilient parks';
    streamChatMock
      .mockResolvedValueOnce({ ok: true, text: halfJson, truncated: true })
      .mockResolvedValueOnce({ ok: true, text: ' and sponges', truncated: true })
      .mockResolvedValueOnce({ ok: true, text: ' across cities', truncated: true });

    const first = await exam.startBackgroundGenerate({
      examType: 'translation',
      config: {
        ...DEFAULT_EXAM_CUSTOM_CONFIG,
        selectedLoreCardIds: [c1.id, c2.id],
        protagonist: '林然', // 已被 c1 覆盖，不应重复联网
        worldview: '海绵公园' // 未被本地卡覆盖，应触发一次联网查设
      }
    });

    expect(first.status).toBe('error');
    expect(exam.generatingTruncated).toBe(true);
    expect(resolveLoreWithCacheMock).toHaveBeenCalledTimes(1);
    expect(resolveLoreWithCacheMock.mock.calls[0][0].keyword).toBe('海绵公园');
    expect(exam.generatingPromptText).toContain('林然');
    expect(exam.generatingPromptText).toContain('下北泽');
    expect(exam.generatingPromptText).toContain('海绵公园');

    // 调用下沉后的 continueBackgroundGenerate 补全截断 JSON
    streamChatMock.mockResolvedValueOnce({
      ok: true,
      text: ' for extreme rainfalls.", "referenceTranslation": "城市规划师为极端降雨设计韧性公园。"}'
    });

    const cont = await exam.continueBackgroundGenerate();
    expect(cont.status).toBe('done');
    expect(cont.record?.title).toBe('Truncated Translation');
    expect(exam.lastGeneratedId).toBe(cont.record?.id);
    expect(exam.unreadReadyCount).toBe(1);
    expect(exam.totalUnreadCount).toBe(1);
    expect(exam.backgroundSummaryText).toBe('新真题已就绪 · 点击查看');
  });

  it('满血高思考透传 + 65536 超限 400 自动回落 16384 + 两段式流水线 + 后台静默续写一次自愈', async () => {
    const exam = useExamStore();
    const lab = useLabStore();
    const settings = useSettingsStore();
    exam.init();
    lab.init();
    lab.setNetwork(true);
    lab.saveCloudProfile({
      name: 'HighReasoner',
      apiKey: 'sk-test-high-reasoner-1234',
      apiBase: 'https://api.example.com/v1',
      model: 'gemini-2.5-pro',
      reasoningEffort: 'high'
    });
    settings.setAiMaxTokens(65536);

    const stage1Part1 = '{"title":"Full Reasoning Reading","topic":"人工智能伦理","paragraphs":["AI auditing reshapes transit."],"embeddedWords":["audit"],"questions":[{"type":"detail","stem":"What reshapes transit?",';
    const stage1Part2 = '"options":["AI auditing","Low fares","New rails","Bus lanes"],"answer":0,"evidenceParagraph":0}]}';
    const stage2Full = JSON.stringify({
      translations: ['人工智能审计正在重塑公共交通。'],
      questionEnrichments: [
        {
          index: 0,
          questionTranslation: '什么正在重塑公共交通？',
          optionTranslations: ['人工智能审计', '低票价', '新铁路', '公交专用道'],
          evidenceParagraph: 0,
          evidenceSentence: 'AI auditing reshapes transit.',
          explanation: '第一段明确指出 AI auditing reshapes transit，选 A。'
        }
      ]
    });

    streamChatMock
      // 第 1 次：65536 返回 400 max_tokens 超限 -> 自动回落 16384
      .mockResolvedValueOnce({ ok: false, text: '', error: '请求失败（400）：max_tokens exceeds limit' })
      // 第 2 次：回落 16384 后 Stage 1 截断
      .mockResolvedValueOnce({ ok: true, text: stage1Part1, truncated: true })
      // 第 3 次：Stage 1 后台静默自动续写成功闭合
      .mockResolvedValueOnce({ ok: true, text: stage1Part2, truncated: false })
      // 第 4 次：Stage 2 精译与解析生成
      .mockResolvedValueOnce({ ok: true, text: stage2Full, truncated: false });

    const res = await exam.startBackgroundGenerate({
      examType: 'reading_part_a',
      config: DEFAULT_EXAM_CUSTOM_CONFIG
    });

    expect(res.status).toBe('done');
    expect(res.record?.title).toBe('Full Reasoning Reading');
    expect(res.record?.translations).toEqual(['人工智能审计正在重塑公共交通。']);
    expect(res.record?.questions[0].explanation).toContain('选 A');
    // 全程严禁降档：4 次调用的 reasoningEffort 均严格为 high
    expect(streamChatMock).toHaveBeenCalledTimes(4);
    for (const call of streamChatMock.mock.calls) {
      expect(call[0].reasoningEffort).toBe('high');
    }
    // 首次请求 65536，400 后回落 16384
    expect(streamChatMock.mock.calls[0][4]?.maxTokens).toBe(65536);
    expect(streamChatMock.mock.calls[1][4]?.maxTokens).toBe(16384);
  });

  it('角色卡库净化：随机摇梗绝不触发自动联网或写入角色卡库，且支持一键清理旧联网缓存卡', async () => {
    const exam = useExamStore();
    const lab = useLabStore();
    const settings = useSettingsStore();
    exam.init();
    lab.init();
    settings.aiFeatures.webSearchLore = true;
    lab.setNetwork(true);
    lab.saveCloudProfile({
      name: 'Cloud',
      apiKey: 'sk-test-purify-key-1234',
      apiBase: 'https://api.example.com/v1',
      model: 'gpt-4o-mini'
    });

    // 预置 1 张用户自定义角色卡 + 2 张历史遗留自动联网缓存卡
    exam.upsertLoreCard({ id: 'manual_1', keyword: '凉宫春日', summary: '自定义角色', source: 'manual' });
    exam.upsertLoreCard({ id: 'web_old_1', keyword: '旧热点A', summary: '旧联网缓存', source: 'web' });
    exam.upsertLoreCard({ id: 'web_old_2', keyword: '旧热点B', summary: '旧联网缓存', source: 'web' });

    // 随机摇梗生成的临时设定严禁触发联网查设，也严禁写入 loreCards
    streamChatMock.mockResolvedValueOnce({
      ok: true,
      text: '{"title":"Temp Roll","sourceParagraph":"Transit schedules rely on audits.","referenceTranslation":"公交调度依赖审计。"}',
      truncated: false
    });
    const rollRes = await exam.startBackgroundGenerate({
      examType: 'translation',
      config: {
        ...DEFAULT_EXAM_CUSTOM_CONFIG,
        protagonist: '公共政策研究员林然',
        worldview: '大都市公共交通调度与独立算法审计制度',
        fromRandomRoll: true
      }
    });
    expect(rollRes.status).toBe('done');
    expect(resolveLoreWithCacheMock).not.toHaveBeenCalled();
    expect(exam.loreCards).toHaveLength(3);

    // 一键清理历史遗留 web 缓存卡，仅保留用户手动新建的角色卡
    const removed = exam.clearAutoCachedLoreCards();
    expect(removed).toBe(2);
    expect(exam.loreCards.map((c) => c.keyword)).toEqual(['凉宫春日']);
  });

  it('随机摇后手动改主角（如「泉此方」）清除随机标记，联网查设真实落盘并保持提示横幅与列表严格一致', async () => {
    const exam = useExamStore();
    const lab = useLabStore();
    const settings = useSettingsStore();
    exam.init();
    lab.init();
    settings.aiFeatures.webSearchLore = true;
    lab.setNetwork(true);
    lab.saveCloudProfile({
      name: 'Cloud',
      apiKey: 'sk-test-konata-key-1234',
      apiBase: 'https://api.example.com/v1',
      model: 'gpt-4o-mini'
    });

    resolveLoreWithCacheMock.mockResolvedValueOnce({
      created: true,
      card: {
        id: 'lore_web_konata_1',
        keyword: '泉此方',
        summary: '《幸运☆星》主角，热爱二次元与游戏文化，吐槽犀利但脑洞极快。',
        source: 'web',
        updatedAt: Date.now()
      }
    });
    streamChatMock.mockResolvedValueOnce({
      ok: true,
      text: '{"title":"Konata Policy Essay","sourceParagraph":"Cultural fandom reshapes local retail.","referenceTranslation":"粉丝文化重塑本地零售。"}',
      truncated: false
    });

    // 随机摇出默认世界观后，用户手动将主角改为「泉此方」（fromRandomRoll 已清除）
    const res = await exam.startBackgroundGenerate({
      examType: 'translation',
      config: {
        ...DEFAULT_EXAM_CUSTOM_CONFIG,
        protagonist: '泉此方',
        worldview: '大都市公共交通调度与独立算法审计制度', // 未改动的随机种子，不应混入角色卡库
        fromRandomRoll: false
      }
    });

    expect(res.status).toBe('done');
    // 仅对用户手动指定的「泉此方」联网查设，未改动的随机世界观不污染
    expect(resolveLoreWithCacheMock).toHaveBeenCalledTimes(1);
    expect(resolveLoreWithCacheMock.mock.calls[0][0].keyword).toBe('泉此方');
    // 必须真实写入并持久化到角色设定卡列表
    const storedCard = exam.loreCards.find((c) => c.keyword === '泉此方');
    expect(storedCard).toBeDefined();
    expect(getLoreCards().some((c) => c.keyword === '泉此方')).toBe(true);
    // 横幅数据与列表严格一致：每条 lastAutoLoreCards 都在 exam.loreCards 中可见
    expect(exam.lastAutoLoreCards).toHaveLength(1);
    expect(exam.lastAutoLoreCards[0].id).toBe(storedCard!.id);

    // 边界验证：若联网结果因摘要为空无法落盘，严禁向 lastAutoLoreCards 发出虚假收录提示
    resolveLoreWithCacheMock.mockResolvedValueOnce({
      created: true,
      card: {
        id: 'lore_web_empty_1',
        keyword: '无效空卡',
        summary: '   ',
        source: 'web',
        updatedAt: Date.now()
      }
    });
    streamChatMock.mockResolvedValueOnce({
      ok: true,
      text: '{"title":"Empty Lore Guard","sourceParagraph":"Short academic paragraph.","referenceTranslation":"简短学术段落。"}',
      truncated: false
    });

    const guardRes = await exam.startBackgroundGenerate({
      examType: 'translation',
      config: {
        ...DEFAULT_EXAM_CUSTOM_CONFIG,
        protagonist: '无效空卡',
        worldview: ''
      }
    });
    expect(guardRes.status).toBe('done');
    expect(exam.loreCards.some((c) => c.keyword === '无效空卡')).toBe(false);
    expect(exam.lastAutoLoreCards).toEqual([]);
  });
});
