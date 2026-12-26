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
  getActiveAiTools,
  parseToolCallsFromResponse
} from '@/utils/aiAgentTools';

describe('aiComplexity presets & group switches', () => {
  it('defaults to standard (4 read tools active, 0 write tools)', () => {
    const std = defaultAiFeatures();
    expect(detectAiComplexityPreset(std)).toBe('standard');
    expect(getActiveAiToolIds(std)).toEqual([...AI_READ_TOOL_IDS]);
    expect(countActiveAiTools(std)).toBe(4);
    expect(std.webSearchLore).toBe(false);
  });

  it('switches cleanly between lite (0/8), standard (4/8) and pro (8/8)', () => {
    const lite = applyAiComplexityPreset('lite');
    expect(detectAiComplexityPreset(lite)).toBe('lite');
    expect(countActiveAiTools(lite)).toBe(0);
    expect(lite.examAntiRepeat).toBe(true);
    expect(lite.examCustomEnabled).toBe(false);

    const pro = applyAiComplexityPreset('pro');
    expect(detectAiComplexityPreset(pro)).toBe('pro');
    expect(countActiveAiTools(pro)).toBe(8);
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
    expect(countActiveAiTools(features)).toBe(8);
  });
});

describe('aiAgentTools complete unload & subset injection', () => {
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

  it('removes tools one-by-one from payload when disabled individually', () => {
    const features = applyAiComplexityPreset('standard');
    features.aiEnabledTools.get_exam_mistakes = false;
    features.aiEnabledTools.lookup_word_location = false;

    const body = buildAgentRequestBody({
      model: 'gpt-4o-mini',
      features,
      systemPrompt: '助教',
      messages: [{ role: 'user', content: 'hi' }]
    });
    const tools = body.tools as Array<{ function: { name: string } }>;
    expect(tools.map((t) => t.function.name)).toEqual(['get_study_summary', 'get_current_context']);
    expect(body.tool_choice).toBe('auto');

    const sys = buildAgentSystemPrompt('助教', features);
    expect(sys).toContain('get_study_summary');
    expect(sys).not.toContain('get_exam_mistakes');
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
  });
});
