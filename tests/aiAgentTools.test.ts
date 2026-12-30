import { describe, expect, it, vi } from 'vitest';
import {
  AI_ALL_TOOL_IDS,
  AI_READ_TOOL_IDS,
  AI_WRITE_TOOL_IDS,
  applyAiComplexityPreset,
  countActiveAiTools,
  defaultAiFeatures,
  detectAiComplexityPreset,
  getActiveAiToolIds,
  normalizeAiComplexityPreset,
  normalizeAiFeatures,
  normalizeWebSearchProvider
} from '@/utils/aiComplexity';
import {
  buildAgentRequestBody,
  buildAgentSystemPrompt,
  executeAiToolCall,
  formatToolReceiptDisplay,
  getActiveAiTools,
  parseToolCallsFromResponse,
  runToolFollowUp,
  sanitizeAssistantOutput
} from '@/utils/aiAgentTools';

describe('aiComplexity presets & group switches', () => {
  it('defaults to standard (5 read tools incl. web_search active, 0 write tools)', () => {
    const std = defaultAiFeatures();
    expect(detectAiComplexityPreset(std)).toBe('standard');
    expect(getActiveAiToolIds(std)).toEqual([...AI_READ_TOOL_IDS]);
    expect(AI_READ_TOOL_IDS).toContain('web_search');
    expect(AI_ALL_TOOL_IDS).toHaveLength(10);
    expect(countActiveAiTools(std)).toBe(5);
    expect(std.webSearchLore).toBe(false);
  });

  it('switches cleanly between lite (0/10), standard (5/10) and pro (10/10)', () => {
    const lite = applyAiComplexityPreset('lite');
    expect(detectAiComplexityPreset(lite)).toBe('lite');
    expect(countActiveAiTools(lite)).toBe(0);
    expect(lite.aiEnabledTools.web_search).toBe(false);
    expect(lite.examAntiRepeat).toBe(true);
    expect(lite.examCustomEnabled).toBe(false);

    const pro = applyAiComplexityPreset('pro');
    expect(detectAiComplexityPreset(pro)).toBe('pro');
    expect(countActiveAiTools(pro)).toBe(10);
    expect(pro.aiEnabledTools.web_search).toBe(true);
    expect(pro.webSearchLore).toBe(true);
  });

  it('auto-detects custom on single tweak and restores preset name when realigned', () => {
    const features = applyAiComplexityPreset('standard');
    features.webSearchLore = true;
    expect(detectAiComplexityPreset(features)).toBe('custom');

    features.webSearchLore = false;
    expect(detectAiComplexityPreset(features)).toBe('standard');

    expect(normalizeAiComplexityPreset('invalid')).toBe('standard');
    expect(normalizeWebSearchProvider('unknown')).toBe('tavily');
    expect(normalizeAiFeatures({ webSearchLore: true }, 'lite').examCustomEnabled).toBe(false);
    // 向后兼容旧存档：缺失 web_search 字段按对应预设默认值回落
    expect(normalizeAiFeatures({ aiEnabledTools: { get_study_summary: true } }, 'standard').aiEnabledTools.web_search).toBe(true);
    expect(normalizeAiFeatures({ aiEnabledTools: { get_study_summary: false } }, 'lite').aiEnabledTools.web_search).toBe(false);
  });

  it('masks tools at runtime when group switch is off while keeping per-tool memory', () => {
    const features = applyAiComplexityPreset('pro');
    features.aiWriteToolsEnabled = false;

    expect(getActiveAiToolIds(features)).toEqual([...AI_READ_TOOL_IDS]);
    // 子项记忆仍保持勾选
    for (const id of AI_WRITE_TOOL_IDS) {
      expect(features.aiEnabledTools[id]).toBe(true);
    }

    features.aiWriteToolsEnabled = true;
    expect(countActiveAiTools(features)).toBe(10);
  });
});

describe('aiAgentTools complete unload, protocol isolation & web_search gating', () => {
  it('omits tools, tool_choice and tool prompt instructions completely when 0 tools are active', () => {
    const lite = applyAiComplexityPreset('lite');
    expect(getActiveAiTools(lite)).toEqual([]);

    const sys = buildAgentSystemPrompt('你是考研英语助教。', lite);
    expect(sys).toBe('你是考研英语助教。');
    expect(sys).not.toContain('tool_call');
    for (const id of AI_ALL_TOOL_IDS) {
      expect(sys).not.toContain(id);
    }

    const body = buildAgentRequestBody({
      model: 'gpt-4o-mini',
      features: lite,
      systemPrompt: '你是考研英语助教。',
      messages: [{ role: 'user', content: '解释 yield' }]
    });
    expect('tools' in body).toBe(false);
    expect('tool_choice' in body).toBe(false);
  });

  it('cloud openai protocol omits ```tool_call``` text template and guards against smalltalk misuse', () => {
    const std = applyAiComplexityPreset('standard');
    const cloudSys = buildAgentSystemPrompt('你是考研英语助教。', std, undefined, { protocol: 'openai' });
    expect(cloudSys).toContain('普通闲聊');
    expect(cloudSys).toContain('严禁调用任何工具');
    expect(cloudSys).not.toContain('```tool_call');

    const localSys = buildAgentSystemPrompt('你是考研英语助教。', std, undefined, { protocol: 'text' });
    expect(localSys).toContain('```tool_call');
    expect(localSys).toContain('严禁调用任何工具');
  });

  it('excludes web_search when webSearchReady is false, while keeping pure config semantics when omitted', () => {
    const std = applyAiComplexityPreset('standard');
    expect(getActiveAiTools(std).map((t) => t.function.name)).toContain('web_search');
    expect(getActiveAiTools(std, { webSearchReady: false }).map((t) => t.function.name)).not.toContain('web_search');
    expect(getActiveAiTools(std, { webSearchReady: true }).map((t) => t.function.name)).toContain('web_search');

    // 当且仅开启了 web_search 但未配好搜索 Key 时，同样遵循 0 工具彻底卸载铁律
    const onlyWeb = applyAiComplexityPreset('lite');
    onlyWeb.aiReadToolsEnabled = true;
    onlyWeb.aiEnabledTools.web_search = true;
    const body = buildAgentRequestBody({
      model: 'gpt-4o-mini',
      features: onlyWeb,
      systemPrompt: '助教',
      messages: [{ role: 'user', content: '你好' }],
      webSearchReady: false
    });
    expect('tools' in body).toBe(false);
    expect('tool_choice' in body).toBe(false);
    const sysMsg = (body.messages as Array<{ role: string; content: string }>)[0];
    expect(sysMsg.content).toBe('助教');
  });

  it('removes tools one-by-one from payload when disabled individually and cleans dirty history', () => {
    const features = applyAiComplexityPreset('standard');
    features.aiEnabledTools.get_exam_mistakes = false;
    features.aiEnabledTools.lookup_word_location = false;
    features.aiEnabledTools.web_search = false;

    const body = buildAgentRequestBody({
      model: 'gpt-4o-mini',
      features,
      systemPrompt: '助教',
      messages: [
        { role: 'user', content: '你好' },
        { role: 'assistant', content: '你好呀！{"name":"get_study_summary","arguments":{}} ◇}' },
        { role: 'user', content: 'hi' }
      ]
    });
    const tools = body.tools as Array<{ function: { name: string } }>;
    expect(tools.map((t) => t.function.name)).toEqual(['get_study_summary', 'get_current_context']);
    expect(body.tool_choice).toBe('auto');
    const msgs = body.messages as Array<{ role: string; content: string }>;
    expect(msgs[2].content).toBe('你好呀！');

    const sys = buildAgentSystemPrompt('助教', features);
    expect(sys).toContain('get_study_summary');
    expect(sys).not.toContain('get_exam_mistakes');
  });
});

describe('sanitizeAssistantOutput & bare tool JSON stripping', () => {
  it('strips bare JSON tool calls with ◇}, <tool_call>, control tokens, and preserves normal prose/code', () => {
    expect(sanitizeAssistantOutput('{"name":"get_study_summary","arguments":{}} ◇}')).toBe('');
    expect(
      sanitizeAssistantOutput(
        '你好！请问今天想复习什么？\n{"name":"lookup_word_location","arguments":{"word":"yield"}} ◇}<|eot_id|><|endoftext|>'
      )
    ).toBe('你好！请问今天想复习什么？');
    expect(
      sanitizeAssistantOutput(
        '前文<tool_call>{"name":"web_search","arguments":{"query":"2026 考研英语二大纲"}}</tool_call>后文<|tool_call|>{"name":"get_study_summary","arguments":{}}<|/tool_call|>'
      )
    ).toBe('前文后文');

    // 不误伤正常非工具 JSON 示例
    const normalJson = '示例：```json\n{"name":"Alice","score":95}\n```';
    expect(sanitizeAssistantOutput(normalJson)).toBe(normalJson);
  });

  it('extracts bare JSON tool calls cleanly without leaking JSON or ◇} into content', () => {
    const res = parseToolCallsFromResponse('{"name":"get_study_summary","arguments":{}} ◇}');
    expect(res.content).toBe('');
    expect(res.toolCalls).toHaveLength(1);
    expect(res.toolCalls[0].name).toBe('get_study_summary');
    expect(res.toolCalls[0].source).toBe('bare');

    const res2 = parseToolCallsFromResponse('<tool_call>{"name":"web_search","arguments":{"query":"考研英语二评分标准"}}</tool_call> ◇}');
    expect(res2.content).toBe('');
    expect(res2.toolCalls).toHaveLength(1);
    expect(res2.toolCalls[0].name).toBe('web_search');
    expect(res2.toolCalls[0].arguments).toEqual({ query: '考研英语二评分标准' });
  });
});

describe('parseToolCallsFromResponse (dual-track)', () => {
  it('parses OpenAI native message.tool_calls', () => {
    const res = parseToolCallsFromResponse({
      choices: [
        {
          message: {
            content: '我先查一下词库。',
            tool_calls: [
              {
                id: 'tc_1',
                type: 'function',
                function: { name: 'lookup_word_location', arguments: '{"word":"yield"}' }
              }
            ]
          }
        }
      ]
    });
    expect(res.content).toBe('我先查一下词库。');
    expect(res.toolCalls).toEqual([
      {
        id: 'tc_1',
        name: 'lookup_word_location',
        arguments: { word: 'yield' },
        rawArguments: '{"word":"yield"}',
        source: 'openai'
      }
    ]);
  });

  it('parses fenced ```tool_call``` and [[TOOL_CALL:...]] blocks and strips them from content', () => {
    const text = [
      '好的，我来帮你记下来。',
      '```tool_call',
      '{"name":"favorite_word","arguments":{"word":"novel","note":"新颖的"}}',
      '```',
      '并且顺便定位一下：',
      '[[TOOL_CALL:{"name":"lookup_word_location","arguments":{"word":"novel"}}]]'
    ].join('\n');

    const res = parseToolCallsFromResponse(text);
    expect(res.toolCalls).toHaveLength(2);
    expect(res.toolCalls[0].name).toBe('favorite_word');
    expect(res.toolCalls[0].source).toBe('fence');
    expect(res.toolCalls[1].name).toBe('lookup_word_location');
    expect(res.toolCalls[1].source).toBe('tag');
    expect(res.content).not.toContain('tool_call');
    expect(res.content).not.toContain('TOOL_CALL');
    expect(res.content).toContain('好的，我来帮你记下来。');
  });
});

describe('executeAiToolCall gating & write receipts', () => {
  it('blocks disabled tools without calling runtime callback', async () => {
    const std = applyAiComplexityPreset('standard'); // write tools off
    const favSpy = vi.fn();
    const receipt = await executeAiToolCall(
      { name: 'favorite_word', arguments: { word: 'novel' } },
      std,
      { favoriteWord: favSpy }
    );
    expect(receipt.ok).toBe(false);
    expect(receipt.blocked).toBe(true);
    expect(favSpy).not.toHaveBeenCalled();
  });

  it('executes enabled read and write tools and attaches undoLabel + undoPayload for writes', async () => {
    const pro = applyAiComplexityPreset('pro');
    const summarySpy = vi.fn(async () => ({ todayDone: 25, streak: 7 }));
    const readRes = await executeAiToolCall(
      { name: 'get_study_summary' },
      pro,
      { getStudySummary: summarySpy }
    );
    expect(readRes.ok).toBe(true);
    expect(readRes.data).toEqual({ todayDone: 25, streak: 7 });

    const favRes = await executeAiToolCall(
      { name: 'favorite_word', arguments: { word: 'yield', note: '出产/屈服' } },
      pro,
      { favoriteWord: async () => undefined }
    );
    expect(favRes.ok).toBe(true);
    expect(favRes.group).toBe('write');
    expect(favRes.undoLabel).toContain('yield');
    expect(favRes.undoPayload).toEqual({ action: 'unfavorite_word', word: 'yield' });

    const mistakeRes = await executeAiToolCall(
      { name: 'add_word_mistake', arguments: { word: 'sanction' } },
      pro,
      { addWordMistake: async () => ({ summary: '已记入宿敌队列' }) }
    );
    expect(mistakeRes.ok).toBe(true);
    expect(mistakeRes.summary).toBe('已记入宿敌队列');
    expect(mistakeRes.undoPayload).toEqual({ action: 'remove_word_mistake', word: 'sanction' });

    const qRes = await executeAiToolCall(
      { name: 'favorite_question', arguments: { passageId: 'p1', questionId: 'q2' } },
      pro,
      { favoriteQuestion: async () => undefined }
    );
    expect(qRes.ok).toBe(true);
    expect(qRes.undoPayload).toEqual({ action: 'unfavorite_question', questionId: 'q2', passageId: 'p1' });

    const pRes = await executeAiToolCall(
      { name: 'favorite_passage', arguments: { passageId: 'p1' } },
      pro,
      { favoritePassage: async () => undefined }
    );
    expect(pRes.ok).toBe(true);
    expect(pRes.undoPayload).toEqual({ action: 'unfavorite_passage', passageId: 'p1' });

    const wsRes = await executeAiToolCall(
      { name: 'web_search', arguments: { query: '2026 考研英语二阅读题型' } },
      pro,
      {
        webSearch: async ({ query }) => ({
          ok: true,
          query,
          summary: '考研英语二阅读 Part A 共 4 篇 20 题。',
          snippets: [{ title: '考研英语二大纲解读', snippet: 'Part A 40分', url: 'https://exam.example.com/en2' }]
        })
      }
    );
    expect(wsRes.ok).toBe(true);
    expect(wsRes.group).toBe('read');
    expect(wsRes.summary).toContain('已联网检索');
    expect((wsRes.data as { query: string; sources: Array<{ title: string }> }).query).toBe('2026 考研英语二阅读题型');
    expect((wsRes.data as { sources: Array<{ title: string; url?: string }> }).sources).toHaveLength(1);
  });
});

describe('formatToolReceiptDisplay (no duplicate prefixes)', () => {
  it('never duplicates 已读取 when read summary already starts with verb prefix', () => {
    const r1 = formatToolReceiptDisplay({ group: 'read', ok: true, summary: '已读取学情总览。' });
    expect(r1.tag).toBe('');
    expect(r1.showReadIcon).toBe(true);
    expect(r1.text).toBe('已读取学情总览。');
    expect(`${r1.tag} ${r1.text}`.trim()).not.toContain('已读取 已读取');

    const r2 = formatToolReceiptDisplay({ group: 'read', ok: true, summary: '已查询单词「yield」。' });
    expect(r2.tag).toBe('');
    expect(r2.text).toBe('已查询单词「yield」。');

    const r3 = formatToolReceiptDisplay({ group: 'read', ok: true, summary: '共 3 条错题' });
    expect(r3.tag).toBe('学情查询');
    expect(r3.text).toBe('共 3 条错题');
  });

  it('strips duplicate 已执行 prefix for write receipts and handles undone/blocked states', () => {
    const w1 = formatToolReceiptDisplay({ group: 'write', ok: true, summary: '已收藏核心词「yield」。' });
    expect(w1.tag).toBe('已执行');
    expect(w1.text).toBe('已收藏核心词「yield」。');

    const w2 = formatToolReceiptDisplay({ group: 'write', ok: true, summary: '已执行「收藏单词」。' });
    expect(w2.tag).toBe('已执行');
    expect(w2.text).toBe('「收藏单词」。');

    const undone = formatToolReceiptDisplay({ group: 'write', ok: true, undone: true, summary: '已撤销收藏「yield」' });
    expect(undone.tag).toBe('已撤销');
    expect(undone.text).toBe('收藏「yield」');

    const blocked = formatToolReceiptDisplay({ group: 'write', ok: false, blocked: true, summary: '工具未启用' });
    expect(blocked.tag).toBe('已拦截');
  });
});

describe('runToolFollowUp (two-round & automatic fallback)', () => {
  const baseReq = {
    apiMessages: [{ role: 'user' as const, content: '给我做学情诊断' }],
    assistantContent: '',
    toolCalls: [{ id: 'tc_1', name: 'get_study_summary', arguments: {}, source: 'openai' as const }],
    receipts: [{ ok: true, toolId: 'get_study_summary' as const, group: 'read' as const, summary: '已读取学情总览。', data: { mastered: 120, mistakeCount: 8 } }],
    model: 'gemini-2.5-flash',
    features: applyAiComplexityPreset('standard'),
    systemPrompt: '你是考研英语助教。',
    maxTokens: 1024
  };

  it('uses standard assistant(tool_calls) + role:tool without tools/tool_choice when supported', async () => {
    const postSpy = vi.fn(async (_body: Record<string, unknown>) => ({
      ok: true,
      payload: { choices: [{ message: { content: '你已掌握 120 词，有 8 个错词建议优先复习。' }, finish_reason: 'stop' }] }
    }));
    const fallbackSpy = vi.fn(async (_msgs: Array<{ role: string; content: string }>, _sys: string) => ({
      ok: true,
      text: ''
    }));

    const out = await runToolFollowUp(baseReq, {
      postStandardFollowUp: postSpy,
      streamFallback: fallbackSpy
    });

    expect(out.ok).toBe(true);
    expect(out.usedFallback).toBe(false);
    expect(out.content).toContain('120 词');
    expect(fallbackSpy).not.toHaveBeenCalled();

    const sentBody = postSpy.mock.calls[0][0] as Record<string, unknown>;
    expect('tools' in sentBody).toBe(false);
    expect('tool_choice' in sentBody).toBe(false);
    const msgs = sentBody.messages as Array<Record<string, unknown>>;
    expect(msgs.some((m) => m.role === 'tool' && m.tool_call_id === 'tc_1')).toBe(true);
  });

  it('falls back cleanly to streamFallback user message when round 2 returns 400', async () => {
    const postSpy = vi.fn(async (_body: Record<string, unknown>) => ({ ok: false, status: 400, error: 'Bad Request: role tool unsupported' }));
    const fallbackSpy = vi.fn(async (_msgs: Array<{ role: string; content: string }>, _sys: string) => ({
      ok: true,
      text: '【降级诊断】目前掌握 120 词，建议先攻克 8 个错词。',
      truncated: false
    }));

    const out = await runToolFollowUp(baseReq, {
      postStandardFollowUp: postSpy,
      streamFallback: fallbackSpy
    });

    expect(out.ok).toBe(true);
    expect(out.usedFallback).toBe(true);
    expect(out.content).toContain('降级诊断');
    expect(fallbackSpy).toHaveBeenCalledTimes(1);
    const fbMsgs = fallbackSpy.mock.calls[0][0] as Array<{ role: string; content: string }>;
    expect(fbMsgs[fbMsgs.length - 1].role).toBe('user');
    expect(fbMsgs[fbMsgs.length - 1].content).toContain('120');
  });

  it('falls back cleanly when round 2 returns empty content or nested tool_calls only', async () => {
    const postSpy = vi.fn(async () => ({
      ok: true,
      payload: { choices: [{ message: { content: '', tool_calls: [{ id: 'tc_2', function: { name: 'get_study_summary', arguments: '{}' } }] } }] }
    }));
    const fallbackSpy = vi.fn(async () => ({
      ok: true,
      text: '已整理完你的学情报告。'
    }));

    const out = await runToolFollowUp(baseReq, {
      postStandardFollowUp: postSpy,
      streamFallback: fallbackSpy
    });

    expect(out.ok).toBe(true);
    expect(out.usedFallback).toBe(true);
    expect(out.content).toBe('已整理完你的学情报告。');
  });

  it('never hangs empty even if both round 2 and fallback fail', async () => {
    const out = await runToolFollowUp(baseReq, {
      postStandardFollowUp: async () => ({ ok: false, status: 500, error: 'server error' }),
      streamFallback: async () => ({ ok: false, text: '', error: 'network down' })
    });
    expect(out.ok).toBe(true);
    expect(out.content).toContain('已读取学情总览');
  });
});

describe('DeepSeek DSML tool_calls parsing and streaming leak prevention', () => {
  it('extracts fullwidth and ASCII DSML invoke calls into structured ParsedToolCall list', () => {
    const raw = [
      '先帮你执行测试：',
      '<｜DSML｜calls>',
      '<｜DSML｜invoke name="favorite_word">',
      '<｜DSML｜parameter name="word" string="true">ambition</｜DSML｜parameter>',
      '</｜DSML｜invoke>',
      '< | | DSML | | invoke name="get_exam_mistakes">',
      '< | | DSML | | parameter name="limit" string="false">5</ | | DSML | | parameter>',
      '</ | | DSML | | invoke>',
      '</｜DSML｜calls>'
    ].join('\n');

    const parsed = parseToolCallsFromResponse(raw);
    expect(parsed.toolCalls).toHaveLength(2);
    expect(parsed.toolCalls[0]).toMatchObject({
      name: 'favorite_word',
      source: 'dsml',
      arguments: { word: 'ambition' }
    });
    expect(parsed.toolCalls[1]).toMatchObject({
      name: 'get_exam_mistakes',
      source: 'dsml',
      arguments: { limit: 5 }
    });
    expect(parsed.content).toBe('先帮你执行测试：');
    expect(parsed.content).not.toContain('DSML');
  });

  it('strips partial unclosed DSML tail during streaming so raw tags never leak', () => {
    const streamChunk = '正在查询中…\n< | | DSML | | calls>\n< | | DSML | | invoke name="favorite_word">';
    const cleaned = sanitizeAssistantOutput(streamChunk);
    expect(cleaned).toBe('正在查询中…');
    expect(cleaned).not.toContain('DSML');
    expect(cleaned).not.toContain('invoke');
  });
});
