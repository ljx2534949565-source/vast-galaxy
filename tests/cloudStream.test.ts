import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchCloudModels, parseModelsResponse, parseSseChunk } from '@/utils/cloudStream';
import { buildContinuePrompt, buildRequestBody, requestChat } from '@/utils/chat';
import { defaultAiConfig } from '@/utils/ai';

const delta = (content: string) => `data: ${JSON.stringify({ choices: [{ delta: { content } }] })}`;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('云端 SSE 增量解析', () => {
  it('从一行 data 里抠出 delta.content', () => {
    expect(parseSseChunk(delta('你')).text).toBe('你');
  });

  it('一个 chunk 多行 data 全部拼起来', () => {
    const chunk = `${delta('你')}\n\n${delta('好')}\n\n`;
    expect(parseSseChunk(chunk).text).toBe('你好');
  });

  it('识别 [DONE] 结束标记与 finish_reason（含无文本结束块）', () => {
    const chunk = `${delta('完')}\n\ndata: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: 'length' }] })}\n\ndata: [DONE]\n\n`;
    const res = parseSseChunk(chunk);
    expect(res.text).toBe('完');
    expect(res.done).toBe(true);
    expect(res.finishReason).toBe('length');

    const nullReason = parseSseChunk(`data: ${JSON.stringify({ choices: [{ delta: { content: 'a' }, finish_reason: null }] })}`);
    expect(nullReason.finishReason).toBeUndefined();
    const strNullReason = parseSseChunk(`data: ${JSON.stringify({ choices: [{ delta: { content: 'b' }, finish_reason: 'null' }] })}`);
    expect(strNullReason.finishReason).toBeUndefined();
  });

  it('兼容 choices[0].text 与顶层 content/reply', () => {
    expect(parseSseChunk(`data: ${JSON.stringify({ choices: [{ text: '甲' }] })}`).text).toBe('甲');
    expect(parseSseChunk(`data: ${JSON.stringify({ content: '乙' })}`).text).toBe('乙');
    expect(parseSseChunk(`data: ${JSON.stringify({ reply: '丙' })}`).text).toBe('丙');
  });

  it('忽略注释、心跳和半行，不抛错', () => {
    expect(parseSseChunk(': ping\n\n').text).toBe('');
    expect(parseSseChunk('data: {broken\n').text).toBe('');
    expect(() => parseSseChunk('whatever')).not.toThrow();
  });

  it('流式请求体打开 stream 开关并透传钳制后的 max_tokens', () => {
    const noStream = buildRequestBody([{ role: 'user', content: 'hi', at: 1 }], 'gpt', 'sys');
    const withStream = buildRequestBody([{ role: 'user', content: 'hi', at: 1 }], 'gpt', 'sys', true, 8192);
    const clamped = buildRequestBody([{ role: 'user', content: 'hi', at: 1 }], 'gpt', 'sys', true, 99999);
    expect(noStream.stream).toBe(false);
    expect(noStream.max_tokens).toBe(4096);
    expect(withStream.stream).toBe(true);
    expect(withStream.max_tokens).toBe(8192);
    expect(clamped.max_tokens).toBe(65536);
    expect(withStream.messages[0]).toEqual({ role: 'system', content: 'sys' });
  });

  it('buildContinuePrompt 截取尾部断点并要求无缝续写', () => {
    expect(buildContinuePrompt('')).toContain('继续');
    const prompt = buildContinuePrompt(`${'A'.repeat(300)}LAST_PART`);
    expect(prompt).toContain('LAST_PART');
    expect(prompt).toContain('不要重复');
    expect(prompt.length).toBeLessThan(320);
  });
});

describe('拉取云端模型列表与截断检测', () => {
  it('parseModelsResponse 兼容 OpenAI / Gemini / 纯数组并去重排序', () => {
    expect(parseModelsResponse({ data: [{ id: 'gpt-4o-mini' }, { id: 'gpt-4o' }, { id: 'gpt-4o-mini' }] }))
      .toEqual(['gpt-4o', 'gpt-4o-mini']);
    expect(parseModelsResponse({ models: [{ name: 'models/gemini-2.5-flash' }, { name: 'models/gemini-2.5-pro' }] }))
      .toEqual(['gemini-2.5-flash', 'gemini-2.5-pro']);
    expect(parseModelsResponse(['b-model', 'a-model', 'a-model']))
      .toEqual(['a-model', 'b-model']);
  });

  it('联网开关关闭时 fetchCloudModels 直接拒发请求', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const res = await fetchCloudModels('https://api.openai.com/v1', 'sk-test', false);
    expect(res.ok).toBe(false);
    expect(res.error).toContain('联网');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('联网开启时 fetchCloudModels 请求 /models 并返回解析结果', async () => {
    const fetchSpy = vi.fn(async () => ({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ models: [{ name: 'models/gemini-3.5-flash-lite' }] })
    }));
    vi.stubGlobal('fetch', fetchSpy);
    const res = await fetchCloudModels(
      'https://generativelanguage.googleapis.com/v1beta/openai',
      'AIza-test',
      true
    );
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect((fetchSpy.mock.calls[0] as unknown[])[0]).toBe('https://generativelanguage.googleapis.com/v1beta/openai/models');
    expect(res).toEqual({ ok: true, models: ['gemini-3.5-flash-lite'] });
  });

  it('requestChat 透传 max_tokens 并返回 finishReason 与 truncated', async () => {
    let capturedBody: Record<string, unknown> = {};
    const fetchSpy = vi.fn(async (_url: string, init?: RequestInit) => {
      capturedBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({
          choices: [{ message: { content: '未完待续' }, finish_reason: 'length' }]
        })
      };
    });
    vi.stubGlobal('fetch', fetchSpy);
    const cfg = {
      ...defaultAiConfig(),
      provider: 'cloud' as const,
      network: true,
      apiKey: 'sk-test',
      apiBase: 'https://api.openai.com/v1',
      model: 'gpt-4o-mini'
    };
    const reply = await requestChat(cfg, [{ role: 'user', content: '讲讲', at: 1 }], 'sys', 6144);
    expect(capturedBody.max_tokens).toBe(6144);
    expect(reply).toEqual({ ok: true, content: '未完待续', finishReason: 'length', truncated: true });
  });
});
