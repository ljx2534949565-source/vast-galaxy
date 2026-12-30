import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import words from '@/data/wordsData';
import {
  CUSTOM_WORD_ID_START,
  isCustomWordId,
  normalizeCustomWordTier,
  type CustomWordItem
} from '@/utils/quiz';
import {
  coreWordById,
  customWordById,
  customWordByLower,
  customWordTierLabel,
  findAnyWordByText,
  findCoreWordByText,
  findCustomWordByText,
  formatWordLocation,
  getAllCoreWords,
  getAllCustomWords,
  getAllWords,
  getWordById,
  isCoreWordId,
  isCustomWord,
  syncCustomWordsToLookup,
  wordById
} from '@/utils/wordLookup';
import {
  AI_ALL_TOOL_IDS,
  AI_TOOL_META,
  AI_WRITE_TOOL_IDS,
  applyAiComplexityPreset,
  normalizeAiFeatures
} from '@/utils/aiComplexity';
import {
  AI_TOOL_DEFINITIONS,
  buildAgentRequestBody,
  buildAgentSystemPrompt,
  executeAiToolCall
} from '@/utils/aiAgentTools';
import {
  CUSTOM_RADIO_SOURCE_OPTION,
  buildRadioQueue,
  getRadioSourceOptions
} from '@/utils/wordRadio';
import { defaultAiConfig } from '@/utils/ai';

const bucket = new Map<string, unknown>();

const {
  STORAGE_KEYS,
  exportBackup,
  getCustomWords,
  importBackup,
  initStorage,
  migrateConfusablesV1ToV2,
  migrateKnownWordsV1ToV2,
  migrateMistakesV1ToV2,
  migrateProgressV1ToV2,
  migrateWordAiNotesV1ToV2,
  migrateWordFavoritesV1ToV2,
  migrateWrongCountsV1ToV2,
  sanitizeCustomWords,
  saveCustomWords
} = await import('@/utils/storage');
const { useProgressStore } = await import('@/stores/progress');
const { parseSseChunk, streamAgentRequest } = await import('@/utils/cloudStream');

function cloudConfig() {
  return {
    ...defaultAiConfig(),
    provider: 'cloud' as const,
    network: true,
    apiKey: 'sk-stream-agent-test',
    apiBase: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini'
  };
}

beforeEach(() => {
  bucket.clear();
  vi.stubGlobal('uni', {
    getStorageSync: (key: string) => (bucket.has(key) ? bucket.get(key) : ''),
    setStorageSync: (key: string, value: unknown) => void bucket.set(key, value),
    removeStorageSync: (key: string) => void bucket.delete(key)
  });
  syncCustomWordsToLookup([]);
  setActivePinia(createPinia());
});

afterEach(() => {
  syncCustomWordsToLookup([]);
  vi.unstubAllGlobals();
});

describe('CustomWord 类型、查词索引与核心 2192 严格零污染', () => {
  it('新增、大小写查重（核心词命中不建新词 / 扩展词合并更新）、分类切换、快照还原与彻底删除', () => {
    const store = useProgressStore();
    store.init();

    expect(store.total).toBe(words.length);
    expect(coreWordById.size).toBe(words.length);
    expect(isCustomWordId(CUSTOM_WORD_ID_START)).toBe(true);
    expect(isCustomWordId(words.length)).toBe(false);
    expect(normalizeCustomWordTier('beyond')).toBe('beyond');
    expect(normalizeCustomWordTier('unknown')).toBe('extended');

    // 1. 命中 2192 核心词（忽略大小写）-> 不重复建词，按需同步收藏/错题
    const coreSample = words[0];
    const coreRes = store.addCustomWord({
      word: `  ${coreSample.word.toUpperCase()}  `,
      meaning: '重复提交释义',
      tier: 'beyond',
      favorite: true,
      mistake: true
    });
    expect(coreRes.status).toBe('core_hit');
    expect(coreRes.word.id).toBe(coreSample.id);
    expect(coreRes.addedFavorite).toBe(true);
    expect(coreRes.addedMistake).toBe(true);
    expect(store.customWordsCount).toBe(0);
    expect(store.isWordFavorite(coreSample.id)).toBe(true);
    expect(store.mistakes.some((m) => m.wordId === coreSample.id)).toBe(true);

    // 2. 新增扩展词（extended）与超纲词（beyond）
    const extRes = store.addCustomWord({
      word: 'ubiquitous',
      meaning: '无处不在的；普遍存在的',
      phonetic: '/juːˈbɪkwɪtəs/',
      pos: 'adj.',
      example: 'Smartphones have become ubiquitous in daily life.',
      tier: 'extended',
      source: 'ai_scan',
      favorite: true
    });
    expect(extRes.status).toBe('created');
    expect(extRes.word.id).toBe(CUSTOM_WORD_ID_START);
    expect(extRes.word.unit).toBe(0);
    expect(extRes.word.lesson).toBe(0);
    expect(extRes.word.isCustom).toBe(true);
    expect(extRes.word.tier).toBe('extended');
    expect(extRes.addedFavorite).toBe(true);

    const beyondRes = store.addCustomWord({
      word: 'sesquipedalian',
      meaning: '使用长词的；冗长的',
      tier: 'beyond',
      source: 'reading',
      mistake: true
    });
    expect(beyondRes.status).toBe('created');
    expect(beyondRes.word.id).toBe(CUSTOM_WORD_ID_START + 1);
    expect(beyondRes.word.tier).toBe('beyond');
    expect(beyondRes.addedMistake).toBe(true);

    expect(store.customWordsCount).toBe(2);
    expect(store.extendedWordsCount).toBe(1);
    expect(store.beyondWordsCount).toBe(1);
    expect(customWordById.size).toBe(2);
    expect(customWordByLower.get('ubiquitous')?.id).toBe(CUSTOM_WORD_ID_START);
    expect(findCoreWordByText('ubiquitous')).toBeUndefined();
    expect(findCustomWordByText('UBIQUITOUS')?.id).toBe(CUSTOM_WORD_ID_START);
    expect(findAnyWordByText('ubiquitous')?.id).toBe(CUSTOM_WORD_ID_START);
    expect(getWordById(CUSTOM_WORD_ID_START)?.word).toBe('ubiquitous');
    expect(wordById.get(CUSTOM_WORD_ID_START)?.word).toBe('ubiquitous');
    expect(getAllCoreWords()).toHaveLength(words.length);
    expect(getAllCustomWords()).toHaveLength(2);
    expect(getAllWords()).toHaveLength(words.length + 2);
    expect(isCustomWord(extRes.word)).toBe(true);
    expect(isCustomWord(CUSTOM_WORD_ID_START)).toBe(true);
    expect(isCustomWord(coreSample)).toBe(false);
    expect(customWordTierLabel('extended')).toBe('扩展词');
    expect(customWordTierLabel('beyond')).toBe('超纲词');
    expect(formatWordLocation(extRes.word)).toBe('扩展词');
    expect(formatWordLocation(beyondRes.word)).toBe('超纲词');
    expect(formatWordLocation(coreSample)).toBe(`U${coreSample.unit} · L${coreSample.lesson}`);

    // 3. 命中已有扩展词（大小写归一）-> 保留 prevSnapshot 并合并更新
    const updRes = store.addCustomWord({
      word: 'Ubiquitous',
      meaning: '无处不在的；随处可见的',
      note: '考研阅读高频同义替换 omnipresent',
      tier: 'beyond'
    });
    expect(updRes.status).toBe('updated');
    expect(updRes.word.id).toBe(CUSTOM_WORD_ID_START);
    expect(updRes.prevSnapshot?.meaning).toBe('无处不在的；普遍存在的');
    expect(updRes.prevSnapshot?.tier).toBe('extended');
    expect(store.beyondWordsCount).toBe(2);
    expect(store.extendedWordsCount).toBe(0);

    // 4. 手动切换 tier + 快照还原
    expect(store.setCustomWordTier(CUSTOM_WORD_ID_START, 'extended')).toBe(true);
    expect(findCustomWordByText('ubiquitous')?.tier).toBe('extended');
    expect(store.extendedWordsCount).toBe(1);

    store.restoreCustomWordSnapshot(updRes.prevSnapshot!);
    expect(findCustomWordByText('ubiquitous')?.meaning).toBe('无处不在的；普遍存在的');
    expect(findCustomWordByText('ubiquitous')?.note).toBeUndefined();

    // 5. 核心 2192 计数零污染验证（掌握/学习/已学会）
    const customId = CUSTOM_WORD_ID_START;
    store.gradeWord(customId, 'known');
    store.gradeWord(customId, 'known');
    store.gradeWord(customId, 'known');
    store.markWordKnown(customId);
    store.markWordKnown(coreSample.id);
    store.saveWordAiNote(customId, '词根 ubiq 表示到处', 'cloud');

    expect(store.total).toBe(words.length);
    expect(store.mastered).toBe(0);
    expect(store.learning).toBe(0);
    expect(store.customMasteredCount).toBe(1);
    expect(store.coreKnownCount).toBe(1);
    expect(store.knownWordCount).toBe(2);
    expect(isCoreWordId(customId)).toBe(false);
    expect(isCoreWordId(coreSample.id)).toBe(true);

    // 收藏/错题/宿敌/AI 助记/电台队列无缝包含自定义词
    expect(store.favoriteWords.some((w) => w.id === customId)).toBe(true);
    expect(store.mistakeWords().some((w) => w.id === beyondRes.word.id)).toBe(true);
    expect(store.wantedWords(30).some((w) => w.id === beyondRes.word.id)).toBe(true);
    expect(store.aiNoteWords.some((entry) => entry.word.id === customId)).toBe(true);

    const radioQueue = buildRadioQueue({
      source: 'custom',
      allWords: getAllWords(),
      mistakeWords: store.mistakeWords(),
      nemesisWords: store.nemesisPool,
      rareWords: [],
      dueWords: store.dueWords(),
      customWords: store.customWords
    });
    expect(radioQueue.map((w) => w.id)).toEqual([CUSTOM_WORD_ID_START, CUSTOM_WORD_ID_START + 1]);
    expect(getRadioSourceOptions(true)).toContainEqual(CUSTOM_RADIO_SOURCE_OPTION);

    // 6. 删除自定义词并清理全部关联账本
    expect(store.removeCustomWord(customId)).toBe(true);
    expect(store.customWordsCount).toBe(1);
    expect(getWordById(customId)).toBeUndefined();
    expect(wordById.get(customId)).toBeUndefined();
    expect(store.progress[String(customId)]).toBeUndefined();
    expect(store.isWordFavorite(customId)).toBe(false);
    expect(store.isWordKnown(customId)).toBe(false);
    expect(store.getWordAiNote(customId)).toBeNull();
  });

  it('sanitizeCustomWords 零 Base64、强制约束、去重及 importBackup 首位恢复与 v1->v2 迁移保护', () => {
    const cleaned = sanitizeCustomWords([
      {
        id: 1, // 非法核心 ID，应被强制分配 >= 100_001
        word: 'ephemeral data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==',
        meaning: '短暂的 data:image/jpeg;base64,/9j/4AAQSkZJRg==',
        unit: 9,
        lesson: 33,
        isCustom: false,
        tier: 'beyond',
        note: '图 data:image/webp;base64,UklGRh4AAABXRUJQ'
      },
      {
        id: 100_010,
        word: 'EPHEMERAL', // 同词大小写重复 -> 丢弃
        meaning: '重复项'
      },
      {
        id: 100_010,
        word: 'acumen',
        meaning: '敏锐的洞察力',
        tier: 'invalid'
      },
      {
        id: 100_010, // 同 ID 重复 -> 丢弃
        word: 'duplicateId',
        meaning: '重复 ID'
      }
    ]);
    expect(cleaned).toHaveLength(2);
    expect(cleaned[0].word).toBe('ephemeral');
    expect(cleaned[0].meaning).toBe('短暂的');
    expect(cleaned[0].note).toBe('图');
    expect(cleaned[0].id).toBeGreaterThanOrEqual(CUSTOM_WORD_ID_START);
    expect(cleaned[0].unit).toBe(0);
    expect(cleaned[0].lesson).toBe(0);
    expect(cleaned[0].isCustom).toBe(true);
    expect(cleaned[0].tier).toBe('beyond');
    expect(cleaned[1].id).toBe(100_010);
    expect(cleaned[1].tier).toBe('extended');
    expect(JSON.stringify(cleaned)).not.toContain('data:image/');

    // syncCustomWordsToLookup 绝不覆盖核心 2192 词条
    const coreFirst = words[0];
    syncCustomWordsToLookup([{ ...cleaned[0], id: coreFirst.id } as unknown as CustomWordItem]);
    expect(getWordById(coreFirst.id)?.word).toBe(coreFirst.word);

    // 备份往返：先恢复 customWords 并同步 wordLookup，使依赖词库校验的 confusables 也能通过
    initStorage();
    const pairA: CustomWordItem = {
      id: 100_050,
      word: 'adaptable',
      phonetic: '',
      pos: 'adj.',
      meaning: '适应性强的',
      unit: 0,
      lesson: 0,
      isCustom: true,
      tier: 'extended',
      source: 'ai_scan',
      createdAt: 1000,
      updatedAt: 1000
    };
    const pairB: CustomWordItem = {
      id: 100_051,
      word: 'adoptable',
      phonetic: '',
      pos: 'adj.',
      meaning: '可收养的',
      unit: 0,
      lesson: 0,
      isCustom: true,
      tier: 'beyond',
      source: 'ai_chat',
      createdAt: 2000,
      updatedAt: 2000
    };
    saveCustomWords([pairA, pairB]);
    syncCustomWordsToLookup([pairA, pairB]);
    bucket.set(STORAGE_KEYS.confusables, [
      { key: '100050:100051', wordIdA: 100_050, wordIdB: 100_051, count: 2, lastConfusedAt: 3000, visualTwin: true }
    ]);

    const exported = exportBackup();
    bucket.clear();
    syncCustomWordsToLookup([]);
    expect(getWordById(100_050)).toBeUndefined();

    importBackup(exported);
    expect(getCustomWords().map((w) => w.id)).toEqual([100_050, 100_051]);
    expect(getWordById(100_050)?.word).toBe('adaptable');
    expect(getWordById(100_051)?.tier).toBe('beyond');

    // v1 -> v2 所有 7 个迁移函数保护自定义词 ID（>= 100_001）不经映射表丢失
    const dropAllMapper = () => null;
    expect(
      migrateProgressV1ToV2(
        { '100050': { wordId: 100_050, ef: 2.5, interval: 6, repetitions: 2, dueDate: 1000, status: 'learning', lapses: 0, lastQuality: 4 } },
        dropAllMapper
      )['100050']?.wordId
    ).toBe(100_050);
    expect(
      migrateMistakesV1ToV2([{ wordId: 100_050, wrongCount: 3, lastWrongAt: 500, sources: ['study'] }], dropAllMapper)
    ).toHaveLength(1);
    expect(migrateWrongCountsV1ToV2({ '100050': 4 }, dropAllMapper)).toEqual({ '100050': 4 });
    expect(migrateWordFavoritesV1ToV2({ '100050': { addedAt: 100 } }, dropAllMapper)).toEqual({ '100050': { addedAt: 100 } });
    expect(migrateKnownWordsV1ToV2({ '100050': 200 }, dropAllMapper)).toEqual({ '100050': 200 });
    expect(
      migrateWordAiNotesV1ToV2({ '100050': { content: '助记', updatedAt: 300, source: 'cloud' } }, dropAllMapper)['100050']?.content
    ).toBe('助记');
    expect(
      migrateConfusablesV1ToV2(
        [{ key: '100050:100051', wordIdA: 100_050, wordIdB: 100_051, count: 1, lastConfusedAt: 10, visualTwin: true }],
        dropAllMapper
      )
    ).toHaveLength(1);
  });
});

describe('add_custom_word 工具注册、老存档继承与 hasImages 提示词协议', () => {
  it('注册第 10 个工具 add_custom_word 并支持老存档 custom 写工具自动继承', async () => {
    expect(AI_ALL_TOOL_IDS).toHaveLength(10);
    expect(AI_WRITE_TOOL_IDS).toContain('add_custom_word');
    expect(AI_TOOL_META.add_custom_word.group).toBe('write');
    expect(AI_TOOL_META.add_custom_word.label).toBe('新增扩展生词');
    expect(AI_TOOL_DEFINITIONS.add_custom_word.function.parameters).toMatchObject({
      required: ['word', 'meaning']
    });

    // 老存档开启写工具组与 favorite_word、但未记录 add_custom_word 键 -> 自动继承开启
    const migrated = normalizeAiFeatures(
      {
        aiWriteToolsEnabled: true,
        aiEnabledTools: {
          favorite_word: true,
          add_word_mistake: false
        }
      },
      'custom'
    );
    expect(migrated.aiEnabledTools.add_custom_word).toBe(true);

    // 显式关闭 add_custom_word: false 时尊重用户选择
    const explicitOff = normalizeAiFeatures(
      {
        aiWriteToolsEnabled: true,
        aiEnabledTools: {
          favorite_word: true,
          add_custom_word: false
        }
      },
      'custom'
    );
    expect(explicitOff.aiEnabledTools.add_custom_word).toBe(false);

    // executeAiToolCall 显式派发 add_custom_word（绝不误落入 favorite_passage）
    const addSpy = vi.fn(async (args) => ({
      summary: `已新增${args.tier === 'beyond' ? '超纲词' : '扩展词'}「${args.word}」。`,
      data: args
    }));
    const favPassageSpy = vi.fn();
    const pro = applyAiComplexityPreset('pro');
    const receipt = await executeAiToolCall(
      {
        name: 'add_custom_word',
        arguments: { word: 'ubiquitous', meaning: '无处不在的', tier: 'beyond', phonetic: '/juːˈbɪkwɪtəs/' }
      },
      pro,
      { addCustomWord: addSpy, favoritePassage: favPassageSpy }
    );
    expect(receipt.ok).toBe(true);
    expect(receipt.toolId).toBe('add_custom_word');
    expect(receipt.group).toBe('write');
    expect(receipt.undoPayload).toEqual({ action: 'remove_custom_word', word: 'ubiquitous' });
    expect(addSpy).toHaveBeenCalledWith(expect.objectContaining({
      word: 'ubiquitous',
      meaning: '无处不在的',
      tier: 'beyond',
      favorite: false,
      mistake: false
    }));
    expect(favPassageSpy).not.toHaveBeenCalled();

    // 显式要求 favorite: true 时才附带收藏
    await executeAiToolCall(
      {
        name: 'add_custom_word',
        arguments: { word: 'ephemeral', meaning: '短暂的', tier: 'extended', favorite: true }
      },
      pro,
      { addCustomWord: addSpy, favoritePassage: favPassageSpy }
    );
    expect(addSpy).toHaveBeenLastCalledWith(expect.objectContaining({
      word: 'ephemeral',
      tier: 'extended',
      favorite: true,
      mistake: false
    }));
  });

  it('buildAgentSystemPrompt：零工具无图原样返回；零工具带图注入 <<<EXAM_IMPORT>>> 且绝不提及工具名', () => {
    const lite = applyAiComplexityPreset('lite');
    const plainLite = buildAgentSystemPrompt('你是助教。', lite);
    expect(plainLite).toBe('你是助教。');

    const imageLite = buildAgentSystemPrompt('你是助教。', lite, undefined, { hasImages: true });
    expect(imageLite).toContain('<<<EXAM_IMPORT>>>');
    expect(imageLite).toContain('<<<END_EXAM_IMPORT>>>');
    expect(imageLite).not.toContain('tool_call');
    for (const id of AI_ALL_TOOL_IDS) {
      expect(imageLite).not.toContain(id);
    }

    // buildAgentRequestBody 自动感知多模态 image_url 消息
    const body = buildAgentRequestBody({
      model: 'gemini-2.5-flash',
      features: lite,
      systemPrompt: '你是助教。',
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: '帮我转录这篇阅读' },
            { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,AAA=' } }
          ]
        }
      ]
    });
    expect('tools' in body).toBe(false);
    const sysContent = (body.messages as Array<{ role: string; content: string }>)[0].content;
    expect(sysContent).toContain('<<<EXAM_IMPORT>>>');
    expect(sysContent).not.toContain('add_custom_word');

    // pro 模式下注入 add_custom_word 与扩展词/超纲词指引
    const proSys = buildAgentSystemPrompt('你是助教。', applyAiComplexityPreset('pro'));
    expect(proSys).toContain('add_custom_word');
    expect(proSys).toContain('extended');
    expect(proSys).toContain('beyond');
  });
});

describe('streamAgentRequest 与 SSE delta.tool_calls 增量拼装', () => {
  it('parseSseChunk 解析 delta.content 与分片 delta.tool_calls', () => {
    const chunk = [
      `data: ${JSON.stringify({ choices: [{ delta: { content: '我来帮你入库' } }] })}`,
      `data: ${JSON.stringify({ choices: [{ delta: { tool_calls: [{ index: 0, id: 'call_a', type: 'function', function: { name: 'add_custom_word', arguments: '{"word":"ubiq' } }] } }] })}`,
      `data: ${JSON.stringify({ choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: 'uitous","meaning":"无处不在的"}' } }] }, finish_reason: 'tool_calls' }] })}`,
      'data: [DONE]'
    ].join('\n\n');

    const parsed = parseSseChunk(chunk);
    expect(parsed.text).toBe('我来帮你入库');
    expect(parsed.done).toBe(true);
    expect(parsed.finishReason).toBe('tool_calls');
    expect(parsed.toolCallDeltas).toHaveLength(2);
    expect(parsed.toolCallDeltas?.[0].function?.name).toBe('add_custom_word');
  });

  it('streamAgentRequest 在 H5 SSE 下实时吐字、拼装多路分片 delta.tool_calls 并触发 onToolCallStart', async () => {
    const chunks = [
      `data: ${JSON.stringify({ choices: [{ delta: { content: '先记录' } }] })}\n\n`,
      `data: ${JSON.stringify({ choices: [{ delta: { content: '这两个生词：' } }] })}\n\n`,
      `data: ${JSON.stringify({
        choices: [{
          delta: {
            tool_calls: [
              { index: 0, id: 'tc_1', type: 'function', function: { name: 'add_custom_word', arguments: '{"word":"ubiqu' } }
            ]
          }
        }]
      })}\n\n`,
      `data: ${JSON.stringify({
        choices: [{
          delta: {
            tool_calls: [
              { index: 0, function: { arguments: 'itous","meaning":"无处不在的","tier":"extended"}' } },
              { index: 1, id: 'tc_2', type: 'function', function: { name: 'add_custom_word', arguments: '{"word":"ephemeral","meaning":"短暂的","tier":"beyond"}' } }
            ]
          },
          finish_reason: 'tool_calls'
        }]
      })}\n\n`,
      'data: [DONE]\n\n'
    ];

    let capturedBody: Record<string, unknown> = {};
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
      capturedBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      const encoder = new TextEncoder();
      return new Response(
        new ReadableStream({
          start(controller) {
            for (const c of chunks) {
              controller.enqueue(encoder.encode(c));
            }
            controller.close();
          }
        }),
        { status: 200, headers: { 'Content-Type': 'text/event-stream' } }
      );
    }));

    const receivedPieces: string[] = [];
    let toolStartCount = 0;
    const res = await streamAgentRequest(
      cloudConfig(),
      { model: 'gpt-4o-mini', messages: [{ role: 'user', content: '扫词入库' }], stream: false },
      {
        onChunk: (piece) => receivedPieces.push(piece),
        onToolCallStart: () => { toolStartCount += 1; }
      }
    );

    expect(capturedBody.stream).toBe(true);
    expect(res.ok).toBe(true);
    expect(res.text).toBe('先记录这两个生词：');
    expect(receivedPieces).toEqual(['先记录', '这两个生词：']);
    expect(toolStartCount).toBe(1);
    expect(res.finishReason).toBe('tool_calls');
    expect(res.toolCalls).toEqual([
      {
        id: 'tc_1',
        type: 'function',
        function: {
          name: 'add_custom_word',
          arguments: '{"word":"ubiquitous","meaning":"无处不在的","tier":"extended"}'
        }
      },
      {
        id: 'tc_2',
        type: 'function',
        function: {
          name: 'add_custom_word',
          arguments: '{"word":"ephemeral","meaning":"短暂的","tier":"beyond"}'
        }
      }
    ]);
  });

  it('streamAgentRequest 兼容非 SSE JSON 响应（含 message.tool_calls）、reasoning_effort 剥离重试与 AbortSignal', async () => {
    let callCount = 0;
    const sentBodies: Array<Record<string, unknown>> = [];
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
      callCount += 1;
      sentBodies.push(JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>);
      if (callCount === 1) {
        return new Response(
          JSON.stringify({ error: { message: 'Unknown parameter: reasoning_effort is unsupported' } }),
          { status: 400, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: '好的',
                tool_calls: [
                  {
                    id: 'tc_json',
                    type: 'function',
                    function: { name: 'lookup_word_location', arguments: '{"word":"ambition"}' }
                  }
                ]
              },
              finish_reason: 'tool_calls'
            }
          ]
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }));

    let toolStarted = false;
    const res = await streamAgentRequest(
      cloudConfig(),
      { model: 'gpt-4o-mini', reasoning_effort: 'medium', messages: [{ role: 'user', content: '查 ambition' }] },
      { onToolCallStart: () => { toolStarted = true; } }
    );
    expect(callCount).toBe(2);
    expect('reasoning_effort' in sentBodies[0]).toBe(true);
    expect('reasoning_effort' in sentBodies[1]).toBe(false);
    expect(res.ok).toBe(true);
    expect(res.text).toBe('好的');
    expect(toolStarted).toBe(true);
    expect(res.toolCalls).toEqual([
      {
        id: 'tc_json',
        type: 'function',
        function: { name: 'lookup_word_location', arguments: '{"word":"ambition"}' }
      }
    ]);

    // 预取消 AbortSignal 立即中断不发请求
    const abortCtrl = new AbortController();
    abortCtrl.abort();
    const aborted = await streamAgentRequest(
      cloudConfig(),
      { model: 'gpt-4o-mini', messages: [] },
      undefined,
      { signal: abortCtrl.signal }
    );
    expect(aborted.ok).toBe(false);
    expect(aborted.error).toContain('停止');
  });
});
