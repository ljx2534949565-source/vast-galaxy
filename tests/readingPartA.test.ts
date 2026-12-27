import { describe, expect, it } from 'vitest';
import {
  ARGUMENT_STRUCTURES,
  EXAM_ARCHIVE_LIMIT,
  EXAM_PLUGINS,
  extractRecentBlacklist,
  findLoreCardByKeyword,
  getExamPlugin,
  normalizeExamCustomConfig,
  pickNextRandomScenario,
  pickNextStructure,
  pickRandomScenario,
  RANDOM_SCENARIO_SEEDS,
  sanitizeExamArchive,
  sanitizeExamPresets,
  sanitizeLoreCards,
  scenarioSeedKey,
  STYLE_OPTIONS,
  TOPIC_OPTIONS,
  type LoreCard,
  type ReadingPassageRecord
} from '@/utils/examStudio';
import {
  buildReadingPartAPrompt,
  gradeReadingPassage,
  lookupCoreWord,
  parseReadingJson,
  tokenizeReadingParagraph
} from '@/utils/examPlugins/readingPartA';

function makeValidPayload(overrides: Record<string, unknown> = {}) {
  return {
    title: 'Algorithmic Transparency in Transit',
    topic: '科技与AI伦理',
    structure: '对比评述',
    paragraphs: [
      'Public transit agencies have rapidly adopted automated scheduling systems. Critics argue the novel software overlooks edge cases.',
      'Researchers observed that commuters stopped trusting opaque dashboards when delays occurred without explanation.',
      'However, pilot audits yielded encouraging results after agencies released summary metrics.',
      'Ultimately, regulators must strike a balanced compromise between efficiency and accountability.'
    ],
    translations: ['第一段译文', '第二段译文', '第三段译文', '第四段译文'],
    embeddedWords: ['overlook', 'yield'],
    questions: [
      {
        type: 'detail',
        stem: 'What do critics say about the software?',
        options: ['A. It lowers costs', '(B) It overlooks edge cases', 'C、It replaces trains', 'D: It lacks speed'],
        answer: 'B',
        evidenceParagraph: 0,
        evidenceSentence: 'Critics argue the novel software overlooks edge cases.',
        explanation: '首段第二句明确指出批评者认为新软件忽略了边缘场景。'
      },
      {
        type: 'vocab',
        stem: 'The word "novel" in Paragraph 1 most nearly means ___.',
        options: ['fictional', 'innovative', 'lengthy', 'outdated'],
        answer: 1,
        evidenceParagraph: 0,
        evidenceSentence: 'the novel software overlooks edge cases.',
        explanation: '熟词僻义：novel 此处作形容词表示“新颖的”。'
      },
      {
        type: 'inference',
        stem: 'Why did commuters lose trust?',
        options: ['High fares', 'Lack of explanation', 'Fewer buses', 'Too many audits'],
        answer: '1',
        evidenceParagraph: 1,
        evidenceSentence: 'when delays occurred without explanation.',
        explanation: '第二段指出延误缺少解释导致信任下降。'
      },
      {
        type: 'attitude',
        stem: 'The author’s attitude toward regulation is ___.',
        options: ['indifferent', 'hostile', 'balanced', 'sarcastic'],
        answer: 2,
        evidenceParagraph: 99,
        evidenceSentence: 'regulators must strike a balanced compromise',
        explanation: '末段主张在效率与问责之间取得平衡。'
      },
      {
        type: 'main_idea',
        stem: 'What is the main idea of the passage?',
        options: ['Software is useless', 'Transit needs transparency and efficiency', 'Audits are costly', 'Commuters reject tech'],
        answer: 'B.',
        evidenceParagraph: -3,
        evidenceSentence: 'balance between efficiency and accountability',
        explanation: '全文围绕算法效率与透明问责展开。'
      }
    ],
    ...overrides
  };
}

function makeRecord(id: string, createdAt: number, extras: Partial<ReadingPassageRecord> = {}): ReadingPassageRecord {
  const base = parseReadingJson(JSON.stringify(makeValidPayload()), { id, createdAt });
  return { ...base, ...extras };
}

describe('examStudio plugins & helpers', () => {
  it('registers 5 exam plugins with objective types available (reading_part_a / new_type / cloze)', () => {
    expect(EXAM_PLUGINS).toHaveLength(5);
    const available = EXAM_PLUGINS.filter((p) => p.available);
    expect(available.map((p) => p.id)).toEqual(['reading_part_a', 'new_type', 'cloze']);
    expect(available[0].questionCount).toBe(5);
    expect(available[0].scorePerQuestion).toBe(2);
    expect(available[0].totalScore).toBe(10);
    for (const plugin of EXAM_PLUGINS) {
      if (!plugin.available) expect(plugin.badge).toBe('敬请期待');
    }
    expect(EXAM_PLUGINS.filter((p) => !p.available).map((p) => p.id)).toEqual(['translation', 'writing']);
    expect(getExamPlugin('cloze').shortLabel).toBe('完形');
  });

  it('extracts recent blacklist deduplicated from latest N passages', () => {
    const archive = Array.from({ length: 14 }, (_, i) =>
      makeRecord(`r${i}`, 1000 + i * 100, {
        title: i % 2 === 0 ? `Title ${i}` : `Title ${i - 1}`,
        topic: `Topic ${i % 4}`,
        structure: ARGUMENT_STRUCTURES[i % ARGUMENT_STRUCTURES.length].label
      })
    );
    const blacklist = extractRecentBlacklist(archive, 10);
    expect(blacklist.titles).toHaveLength(5);
    expect(blacklist.titles).toContain('Title 12');
    expect(blacklist.titles).not.toContain('Title 0');
    expect(blacklist.topics.length).toBeLessThanOrEqual(4);
  });

  it('picks unused argument structures before repeating', () => {
    const used = [
      ARGUMENT_STRUCTURES[0].label,
      ARGUMENT_STRUCTURES[1].label,
      ARGUMENT_STRUCTURES[2].label
    ];
    expect(pickNextStructure(used, () => 0).id).toBe(ARGUMENT_STRUCTURES[3].id);
  });

  it('never evicts favorite, favorite-question, or wrong-question passages past EXAM_ARCHIVE_LIMIT', () => {
    const archive: ReadingPassageRecord[] = [];
    for (let i = 0; i < EXAM_ARCHIVE_LIMIT + 10; i += 1) {
      archive.push(makeRecord(`p_${i}`, i + 1));
    }
    // 最老的三篇分别标收藏、题目收藏、错题
    archive[0].favorite = true;
    archive[1].favoriteQuestionIds = [archive[1].questions[0].id];
    archive[2].wrongQuestionIds = [archive[2].questions[1].id];

    const sanitized = sanitizeExamArchive(archive, EXAM_ARCHIVE_LIMIT);
    const ids = new Set(sanitized.map((r) => r.id));
    expect(ids.has('p_0')).toBe(true);
    expect(ids.has('p_1')).toBe(true);
    expect(ids.has('p_2')).toBe(true);
    // 普通最老篇（p_3）应被淘汰，最新 60 篇保留
    expect(ids.has('p_3')).toBe(false);
    expect(ids.has(`p_${EXAM_ARCHIVE_LIMIT + 9}`)).toBe(true);
    expect(sanitized.length).toBe(EXAM_ARCHIVE_LIMIT + 3);
  });

  it('normalizes configs, random scenarios, lore cards and presets', () => {
    expect(normalizeExamCustomConfig(null).embedMistakes).toBe(true);
    expect(pickRandomScenario(() => 0.1).style.length).toBeGreaterThan(0);

    const cards: LoreCard[] = sanitizeLoreCards([
      { id: 'c1', keyword: '林然', summary: '城市治理研究员', source: 'manual', updatedAt: 100 },
      { id: 'c2', keyword: 'lin ran', summary: 'updated', source: 'web', updatedAt: 200 }
    ]);
    expect(findLoreCardByKeyword(cards, '林然研究员')?.id).toBe('c1');
    expect(findLoreCardByKeyword(cards, '不存在的词')).toBeNull();

    const presets = sanitizeExamPresets([
      { id: 'ps1', name: '科技评论', config: { topic: '科技与AI伦理', embedMistakes: false }, updatedAt: 50 },
      { id: '', name: 'bad' }
    ]);
    expect(presets).toHaveLength(1);
    expect(presets[0].config.embedMistakes).toBe(false);
  });

  it('provides expanded style/topic/scenario pools (>=10 / >=14 / >=24) and shuffles without repeats per cycle', () => {
    expect(STYLE_OPTIONS.length).toBeGreaterThanOrEqual(10);
    expect(TOPIC_OPTIONS.length).toBeGreaterThanOrEqual(14);
    expect(RANDOM_SCENARIO_SEEDS.length).toBeGreaterThanOrEqual(24);

    // 所有随机种子 key 唯一且字段非空
    const seedKeys = RANDOM_SCENARIO_SEEDS.map((s) => scenarioSeedKey(s));
    expect(new Set(seedKeys).size).toBe(RANDOM_SCENARIO_SEEDS.length);

    // 连续摇满一轮：零重复、不触发 cycleReset
    const recent: string[] = [];
    let tick = 0;
    const deterministicRng = () => {
      tick = (tick * 37 + 13) % 97;
      return tick / 97;
    };
    for (let i = 0; i < RANDOM_SCENARIO_SEEDS.length; i += 1) {
      const res = pickNextRandomScenario(recent, deterministicRng);
      expect(res.cycleReset).toBe(false);
      expect(recent).not.toContain(res.key);
      expect(res.config.style.length).toBeGreaterThan(0);
      expect(res.config.topic.length).toBeGreaterThan(0);
      recent.push(res.key);
    }
    expect(new Set(recent).size).toBe(RANDOM_SCENARIO_SEEDS.length);

    // 进入新一轮时 cycleReset = true，且不会与上一轮最后一条连续撞车
    const lastKeyOfCycle1 = recent[recent.length - 1];
    const firstOfCycle2 = pickNextRandomScenario(recent, deterministicRng);
    expect(firstOfCycle2.cycleReset).toBe(true);
    expect(firstOfCycle2.key).not.toBe(lastKeyOfCycle1);
  });
});

describe('readingPartA parser & prompt', () => {
  it('parses dirty JSON with chitchat, fences, trailing commas, option prefixes and clamps paragraph index', () => {
    const json = JSON.stringify(makeValidPayload(), null, 2)
      .replace(/\n\s*\]/, ',\n  ]') // 构造尾逗号
      .replace(/\n\s*\}\s*$/, ',\n}');
    const dirty = `好的，下面为您生成英语二阅读真题：\n\`\`\`json\n${json}\n\`\`\`\n祝学习顺利！`;
    const record = parseReadingJson(dirty, { id: 'test_1', createdAt: 12345 });

    expect(record.id).toBe('test_1');
    expect(record.paragraphs).toHaveLength(4);
    expect(record.questions).toHaveLength(5);
    expect(record.questions[0].options).toEqual([
      'It lowers costs',
      'It overlooks edge cases',
      'It replaces trains',
      'It lacks speed'
    ]);
    expect(record.questions[0].answer).toBe(1);
    expect(record.questions[2].answer).toBe(1);
    expect(record.questions[4].answer).toBe(1);
    // 越界夹紧
    expect(record.questions[3].evidenceParagraph).toBe(3);
    expect(record.questions[4].evidenceParagraph).toBe(0);
    expect(record.wordCount).toBeGreaterThan(20);
  });

  it('throws readable Chinese errors on broken payloads', () => {
    expect(() => parseReadingJson('')).toThrow(/为空/);
    expect(() => parseReadingJson('这里没有 JSON')).toThrow(/JSON/);
    expect(() => parseReadingJson('{"title":"x","paragraphs":[],"questions":[]}')).toThrow(/段落/);
    expect(() =>
      parseReadingJson(JSON.stringify({ title: 'x', paragraphs: ['p1'], questions: [{ stem: 'q', options: ['a', 'b'], answer: 0 }] }))
    ).toThrow(/4 项/);
  });

  it('builds English II Part A prompt with natural prose iron rule, semantic-first 2-4 words, and question/option translations', () => {
    const prompt = buildReadingPartAPrompt({
      config: { style: '经济学人社评', topic: '人工智能伦理', protagonist: '林然' },
      embeddedWords: ['overlook', 'yield', 'semiconductor'],
      blacklist: { titles: ['Old Title 1'], topics: ['旧题材'] },
      structure: ARGUMENT_STRUCTURES[1],
      loreCards: [{ id: '1', keyword: '林然', summary: '政策审计研究员', source: 'manual', updatedAt: 1 }]
    });
    expect(prompt).toContain('350–420');
    expect(prompt).toContain('写作第一铁律');
    expect(prompt).toContain('clinical semiconductor of social currents');
    expect(prompt).toContain('语义优先');
    expect(prompt).toContain('2–4');
    expect(prompt).toContain('跳过不埋');
    expect(prompt).not.toContain('必须自然埋入');
    expect(prompt).toContain('questionTranslation');
    expect(prompt).toContain('optionTranslations');
    expect(prompt).toContain('overlook, yield, semiconductor');
    expect(prompt).toContain('Old Title 1');
    expect(prompt).toContain('现象反转');
    expect(prompt).toContain('政策审计研究员');
  });

  it('parses questionTranslation & optionTranslations (with alias & prefix cleanup) while remaining backward-compatible', () => {
    const base = makeValidPayload();
    const qs = base.questions as Array<Record<string, unknown>>;
    // Q1：标准字段 + 含冗余 A./(B)/C、/D：前缀
    qs[0].questionTranslation = '批评者对这款软件提出了什么看法？';
    qs[0].optionTranslations = ['A. 它降低了成本', '(B) 它忽略了边缘场景', 'C、它取代了列车', 'D：它速度不够快'];
    // Q2：别名 stemTranslation + 不足 4 项（应安全省略 optionTranslations 且不拒收整篇）
    qs[1].stemTranslation = '第一段中 “novel” 最接近什么含义？';
    qs[1].optionTranslations = ['虚构的', '新颖的'];
    // Q3：别名 questionZh + 无 optionTranslations（兼容老模型）
    qs[2].questionZh = '为什么通勤者失去了信任？';
    // Q4 & Q5：完全无译文字段（兼容旧数据）

    const record = parseReadingJson(
      JSON.stringify({
        ...base,
        usedEmbeddedWords: ['overlook'],
        embeddedWords: ['overlook', 'yield']
      }),
      {
        id: 'trans_1',
        createdAt: 1000,
        embeddedWords: ['overlook', 'yield', 'semiconductor']
      }
    );

    expect(record.questions[0].questionTranslation).toBe('批评者对这款软件提出了什么看法？');
    expect(record.questions[0].optionTranslations).toEqual([
      '它降低了成本',
      '它忽略了边缘场景',
      '它取代了列车',
      '它速度不够快'
    ]);
    expect(record.questions[1].questionTranslation).toBe('第一段中 “novel” 最接近什么含义？');
    expect(record.questions[1].optionTranslations).toBeUndefined();
    expect(record.questions[2].questionTranslation).toBe('为什么通勤者失去了信任？');
    expect(record.questions[2].optionTranslations).toBeUndefined();
    expect(record.questions[3].questionTranslation).toBeUndefined();
    expect(record.questions[3].optionTranslations).toBeUndefined();
    // 模型已声明实际契合词时，不把无关候选词 semiconductor 硬塞入 embeddedWords
    expect(record.embeddedWords).toEqual(['overlook', 'yield']);
  });
});

describe('readingPartA tokenizer & grading', () => {
  it('hits core words and inflected forms (plurals, -ed, -ing, double consonant)', () => {
    const base = lookupCoreWord('observe');
    expect(base).not.toBeNull();
    expect(lookupCoreWord('observed')?.id).toBe(base?.id);
    expect(lookupCoreWord('observing')?.id).toBe(base?.id);
    expect(lookupCoreWord('observes')?.id).toBe(base?.id);

    const stop = lookupCoreWord('stop');
    if (stop) {
      expect(lookupCoreWord('stopped')?.id).toBe(stop.id);
      expect(lookupCoreWord('stopping')?.id).toBe(stop.id);
    }

    const novel = lookupCoreWord('novel');
    expect(novel).not.toBeNull();
    expect(lookupCoreWord('novels')?.id).toBe(novel?.id);
  });

  it('ranks highlight levels (nemesis > rare > embedded > core), prevents spoilers when hidden, and flags evidence', () => {
    const overlook = lookupCoreWord('overlook');
    expect(overlook).not.toBeNull();
    const sentence = 'Critics overlook novel metrics that yielded results.';
    const tokens = tokenizeReadingParagraph(sentence, {
      nemesisIds: overlook ? new Set([overlook.id]) : new Set(),
      embeddedWords: new Set(['yield']),
      evidenceSentence: 'novel metrics that yielded',
      showHighlights: true
    });
    expect(tokens.map((t) => t.text).join('')).toBe(sentence);

    const overlookTok = tokens.find((t) => t.text === 'overlook');
    const novelTok = tokens.find((t) => t.text === 'novel');
    const yieldedTok = tokens.find((t) => t.text === 'yielded');
    expect(overlookTok?.level).toBe('nemesis');
    expect(novelTok?.level).toBe('rare');
    expect(yieldedTok?.level).toBe('rare'); // yield 自身也在熟词僻义表，优先级高于 embedded
    expect(novelTok?.isEvidence).toBe(true);
    expect(overlookTok?.isEvidence).toBe(false);

    // 防剧透模式：level 全为 none，但仍保留 wordId / unit / lesson 供点击查词
    const hiddenTokens = tokenizeReadingParagraph(sentence, {
      nemesisIds: overlook ? new Set([overlook.id]) : new Set(),
      showHighlights: false
    });
    const hiddenOverlook = hiddenTokens.find((t) => t.text === 'overlook');
    expect(hiddenOverlook?.level).toBe('none');
    expect(hiddenOverlook?.wordId).toBe(overlook?.id);
    expect(hiddenOverlook?.unit).toBe(overlook?.unit);
  });

  it('grades reading passage at 2 points per question (max 10)', () => {
    const record = parseReadingJson(JSON.stringify(makeValidPayload()), { id: 'g1', createdAt: 1 });
    // 正确答案分别是 1, 1, 1, 2, 1
    const result = gradeReadingPassage(record, [1, 0, 1, 2, null]);
    expect(result.totalScore).toBe(10);
    expect(result.correctCount).toBe(3);
    expect(result.score).toBe(6);
    expect(result.wrongQuestionIds).toEqual([record.questions[1].id, record.questions[4].id]);
  });
});
