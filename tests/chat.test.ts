import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';

const bucket = new Map<string, unknown>();
vi.stubGlobal('uni', {
  getStorageSync: (key: string) => (bucket.has(key) ? bucket.get(key) : ''),
  setStorageSync: (key: string, value: unknown) => void bucket.set(key, value),
  removeStorageSync: (key: string) => void bucket.delete(key)
});

const {
  CHAT_KEEP,
  CHAT_STORAGE_KEY,
  FOLLOWUP_PROMPT,
  SYSTEM_PROMPT,
  buildRequestBody,
  clearChat,
  describeHttpError,
  parseFollowUps,
  parseReply,
  readChat,
  requestChat,
  resolveEndpoint,
  saveChat,
  trimChat,
  translateNetworkError
} = await import('@/utils/chat');
const { defaultAiConfig } = await import('@/utils/ai');

const now = 1763000000000;

function turn(role: 'user' | 'assistant', content: string) {
  return { role, content, at: now };
}

function cloudConfig(overrides: Record<string, unknown> = {}) {
  return {
    ...defaultAiConfig(),
    provider: 'cloud' as const,
    network: true,
    apiKey: 'sk-abcdefghijklmnopqrstuvwxyz',
    ...overrides
  };
}

beforeEach(() => {
  bucket.clear();
});

describe('对话历史整理', () => {
  it('丢掉空消息，只保留最近的消息', () => {
    const list = [
      turn('user', '第一条'),
      turn('assistant', ''),
      turn('assistant', '回答'),
      turn('user', '第二条')
    ];
    const kept = trimChat(list);
    expect(kept).toHaveLength(3);
    expect(kept[1].content).toBe('回答');
  });

  it('开头不是用户提问的残句会被剪掉', () => {
    const kept = trimChat([turn('assistant', '半截回答'), turn('user', '问题'), turn('assistant', '回答')]);
    expect(kept[0].role).toBe('user');
    expect(kept).toHaveLength(2);
  });

  it('超过上限时只留最后 CHAT_KEEP 条', () => {
    const list = Array.from({ length: CHAT_KEEP + 10 }, (_, index) => turn(index % 2 ? 'assistant' : 'user', `m${index}`));
    const kept = trimChat(list);
    expect(kept.length).toBeLessThanOrEqual(CHAT_KEEP);
    expect(kept[kept.length - 1].content).toBe(`m${CHAT_KEEP + 9}`);
  });
});

describe('请求体', () => {
  it('系统提示固定在第一条，历史跟在后面', () => {
    const body = buildRequestBody([turn('user', '你好')], 'gpt-4o-mini');
    expect(body.stream).toBe(false);
    expect(body.model).toBe('gpt-4o-mini');
    expect(body.messages[0]).toEqual({ role: 'system', content: SYSTEM_PROMPT });
    expect(body.messages[1]).toEqual({ role: 'user', content: '你好' });
  });

  it('上下文只带最近 12 条', () => {
    const list = Array.from({ length: 30 }, (_, index) => turn(index % 2 ? 'assistant' : 'user', `m${index}`));
    const body = buildRequestBody(list, 'deepseek-chat');
    // 1 条系统提示 + 12 条上下文
    expect(body.messages).toHaveLength(13);
  });

  it('模型名带空白或过长时退回默认值', () => {
    expect(buildRequestBody([], '  ').model).toBe('gpt-4o-mini');
    expect(buildRequestBody([], 'a'.repeat(80)).model).toBe('gpt-4o-mini');
    expect(buildRequestBody([], 'openai/gpt-4o-mini').model).toBe('openai/gpt-4o-mini');
  });
});

describe('接口地址', () => {
  it('三条都满足才给出地址', () => {
    expect(resolveEndpoint({ ...cloudConfig(), network: false })).toBeNull();
    expect(resolveEndpoint(cloudConfig({ apiKey: '' }))).toBeNull();
    expect(resolveEndpoint(cloudConfig({ provider: 'local' }))).toBeNull();
  });

  it('补 /chat/completions，已经写全的不重复拼', () => {
    expect(resolveEndpoint(cloudConfig())?.url).toBe('https://api.openai.com/v1/chat/completions');
    expect(resolveEndpoint(cloudConfig({ apiBase: 'https://api.deepseek.com/v1/' }))?.url).toBe(
      'https://api.deepseek.com/v1/chat/completions'
    );
    expect(resolveEndpoint(cloudConfig({ apiBase: 'https://x.cn/v1/chat/completions' }))?.url).toBe(
      'https://x.cn/v1/chat/completions'
    );
  });

  it('鉴权头走 Bearer，Key 里的空白被清掉', () => {
    const endpoint = resolveEndpoint(cloudConfig({ apiKey: '  sk-abcdefghijklmnop  ' }));
    expect(endpoint?.headers.Authorization).toBe('Bearer sk-abcdefghijklmnop');
  });
});

describe('返回解析', () => {
  it('标准 OpenAI 结构', () => {
    expect(parseReply({ choices: [{ message: { content: ' 回答 ' } }] })).toBe('回答');
  });

  it('content 是数组时拼起来', () => {
    expect(parseReply({ choices: [{ message: { content: [{ text: '前半' }, { text: '后半' }] } }] })).toBe('前半后半');
  });

  it('兼容 text / reply / 纯文本', () => {
    expect(parseReply({ choices: [{ text: '旧格式' }] })).toBe('旧格式');
    expect(parseReply({ reply: '直达' })).toBe('直达');
    expect(parseReply('就是一段话')).toBe('就是一段话');
    expect(parseReply(null)).toBe('');
  });
});

describe('错误翻译', () => {
  it('401 提示检查 Key', () => {
    expect(describeHttpError(401, '{"error":{"message":"Incorrect API key"}}')).toContain('Incorrect API key');
    expect(describeHttpError(401, '')).toContain('401');
  });

  it('429 提示额度或频率', () => {
    expect(describeHttpError(429, '')).toContain('额度');
  });

  it('非 JSON 的响应只截一小段', () => {
    const text = describeHttpError(502, '<html>'.repeat(100));
    expect(text.length).toBeLessThan(180);
  });
});

describe('会话落盘', () => {
  it('存进去再读出来，脏数据被过滤', () => {
    saveChat([turn('user', '你好'), turn('assistant', '在的')]);
    const back = readChat();
    expect(back).toHaveLength(2);
    expect(back[1].content).toBe('在的');
  });

  it('清空后读到空数组', () => {
    saveChat([turn('user', '你好')]);
    clearChat();
    expect(readChat()).toEqual([]);
    expect(bucket.has(CHAT_STORAGE_KEY)).toBe(false);
  });
});

describe('发请求', () => {
  it('没配置时直接返回提示，不发请求', async () => {
    const spy = vi.fn();
    vi.stubGlobal('fetch', spy);
    const result = await requestChat(defaultAiConfig(), [turn('user', '你好')]);
    expect(result.ok).toBe(false);
    expect(spy).not.toHaveBeenCalled();
  });

  it('正常返回时拿到正文', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: '这是回答' } }] }), { status: 200 }))
    );
    const result = await requestChat(cloudConfig(), [turn('user', '你好')]);
    expect(result.ok).toBe(true);
    expect(result.content).toBe('这是回答');
  });

  it('HTTP 错误翻成中文提示', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"error":{"message":"bad key"}}', { status: 401 })));
    const result = await requestChat(cloudConfig(), [turn('user', '你好')]);
    expect(result.ok).toBe(false);
    expect(result.error).toContain('401');
  });

  it('返回空内容时给一句能照着改的话', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ choices: [] }), { status: 200 })));
    const result = await requestChat(cloudConfig(), [turn('user', '你好')]);
    expect(result.ok).toBe(false);
    expect(result.error).toContain('空内容');
  });
});

describe('网络异常翻译', () => {
  it('真机上那句 OkHttp 超时要翻成中文，并点名是 OpenAI 直连的问题', () => {
    const raw = 'failed to connect to api.openai.com/50.23.209.199 (port 443) from /192.168.0.101 (port 38432) after 60000ms';
    const message = translateNetworkError(raw, 'https://api.openai.com/v1/chat/completions');
    expect(message).toContain('连不上');
    expect(message).toContain('api.openai.com');
    expect(message).toContain('DeepSeek');
    expect(message).not.toContain('failed to connect');
  });

  it('其它域名超时给出域名和排查方向', () => {
    const message = translateNetworkError('java.net.SocketTimeoutException: timeout', 'https://api.example.com/v1/chat/completions');
    expect(message).toContain('api.example.com');
    expect(message).toContain('检查手机网络');
  });

  it('证书错误与跨域分别给不同提示', () => {
    expect(translateNetworkError('SSLHandshakeException: trust anchor', 'https://api.example.com/v1')).toContain('安全连接');
    expect(translateNetworkError('CORS blocked', 'https://api.example.com/v1')).toContain('跨域');
  });

  it('认不出的异常保留原文但截断，不把整段日志塞进气泡', () => {
    const message = translateNetworkError('x'.repeat(300), 'https://api.example.com/v1');
    expect(message.startsWith('请求出错：')).toBe(true);
    expect(message.length).toBeLessThan(140);
  });
});

describe('追问建议解析', () => {
  it('两行纯问题原样取出', () => {
    expect(parseFollowUps('这个词还有哪些搭配？\n能出一道填空题吗？')).toEqual(['这个词还有哪些搭配？', '能出一道填空题吗？']);
  });

  it('去掉编号、项目符号和引号包装', () => {
    expect(parseFollowUps('1. 这个词还有哪些搭配？\n- 「能出一道填空题吗？」')).toEqual(['这个词还有哪些搭配？', '能出一道填空题吗？']);
  });

  it('去掉加粗星号，只取前两条，跳过空行和重复', () => {
    const raw = '**近义词怎么区分？**\n\n近义词怎么区分？\n帮我造个句子\n第三条也不要';
    expect(parseFollowUps(raw)).toEqual(['近义词怎么区分？', '帮我造个句子']);
  });

  it('过滤太短和过长的行', () => {
    const raw = '好\n' + 'x'.repeat(60) + '\n这是一个正常长度的问题吗？';
    expect(parseFollowUps(raw)).toEqual(['这是一个正常长度的问题吗？']);
  });

  it('空输入返回空数组', () => {
    expect(parseFollowUps('')).toEqual([]);
    expect(parseFollowUps('   \n\n  ')).toEqual([]);
  });

  it('剔除照抄用户原问题的复述，保留真正的新追问', () => {
    const raw = '含有“permit”这个词的歌曲\n能再给几个含 permit 的例句吗？';
    const exclude = ['帮我找含有“permit”这个词的歌曲（英文原词）'];
    expect(parseFollowUps(raw, exclude)).toEqual(['能再给几个含 permit 的例句吗？']);
  });

  it('剔除照抄回答原文的复述和表格行', () => {
    const raw = '| 歌曲 | 演唱者 | 释义 |\npermit 用作动词，意思是允许\n这个词还有哪些固定搭配？';
    const exclude = ['permit 用作动词，意思是“允许”，常见搭配 permit sb to do sth。'];
    expect(parseFollowUps(raw, exclude)).toEqual(['这个词还有哪些固定搭配？']);
  });

  it('提示词明确禁止复述、要求往下推进', () => {
    expect(FOLLOWUP_PROMPT).toContain('严禁照抄');
    expect(FOLLOWUP_PROMPT).toContain('往下推进');
  });
});

describe('aiRuntime 未读绿点与三合一状态机', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it('后台完成对话仅在未查看聊天视图时亮未读绿点，点开或全屏即清零', async () => {
    const { useAiRuntimeStore } = await import('@/stores/aiRuntime');
    const rt = useAiRuntimeStore();

    // 抽屉关闭且不在全屏 AI 页 → 完成递增未读
    rt.recordChatUnreadIfHidden();
    expect(rt.unreadChatCount).toBe(1);
    expect(rt.hasUnread).toBe(true);

    // 打开悬浮球到 story 模式 → chat 未读仍保留
    rt.openOrb('story');
    expect(rt.unreadChatCount).toBe(1);

    // 切换到 chat 模式 → 立即清零
    rt.setOrbMode('chat');
    expect(rt.unreadChatCount).toBe(0);
    expect(rt.hasUnread).toBe(false);

    // 正在看 chat 抽屉时完成 → 不增加未读
    rt.recordChatUnreadIfHidden();
    expect(rt.unreadChatCount).toBe(0);

    // 再次关抽屉完成 → 亮起；进入全屏 AI → 立即清零并隐藏悬浮球
    rt.closeOrb();
    rt.recordChatUnreadIfHidden();
    expect(rt.unreadChatCount).toBe(1);
    rt.setFullScreenAiActive(true);
    expect(rt.unreadChatCount).toBe(0);
    expect(rt.orbVisibleToUser).toBe(false);
    expect(rt.orbOpen).toBe(false);
  });

  it('全屏与悬浮球无损互转不中断 chatRunning，工具降级后 finally 必解锁', async () => {
    const { useAiRuntimeStore } = await import('@/stores/aiRuntime');
    const { useLabStore } = await import('@/stores/lab');
    const { useSettingsStore } = await import('@/stores/settings');
    const rt = useAiRuntimeStore();
    const lab = useLabStore();
    const settings = useSettingsStore();

    lab.init();
    lab.ai = cloudConfig();
    lab.setFollowUpsEnabled(false);
    // Node 测试环境无 DOM/window，直接确认默认 standard 工具集（含 4 个只读工具）
    expect(settings.aiFeatures.aiReadToolsEnabled).toBe(true);

    // 形态切换：最小化/关闭抽屉不重置 chatRunning
    rt.initFromLab();
    rt.ensureActiveSession().running = true;
    rt.setFullScreenAiActive(true);
    rt.minimizeFullScreenAiToOrb();
    expect(rt.fullScreenAiActive).toBe(false);
    expect(rt.orbOpen).toBe(true);
    expect(rt.orbMode).toBe('chat');
    expect(rt.consumeRequestedTab()).toBe(0);
    expect(rt.chatRunning).toBe(true);

    rt.closeOrb();
    expect(rt.chatRunning).toBe(true);
    rt.expandOrbToFullScreenAi();
    expect(rt.consumeRequestedTab()).toBe(1);
    expect(rt.consumePendingOpenChatView()).toBe(true);
    expect(rt.chatRunning).toBe(true);
    rt.ensureActiveSession().running = false;

    // 模拟第一轮返回 tool_call、第二轮 HTTP 400 触发流式兜底
    let callCount = 0;
    vi.stubGlobal('fetch', vi.fn(async () => {
      callCount += 1;
      if (callCount === 1) {
        return new Response(JSON.stringify({
          choices: [{
            message: {
              content: '',
              tool_calls: [{ id: 'tc_99', type: 'function', function: { name: 'get_study_summary', arguments: '{}' } }]
            }
          }]
        }), { status: 200 });
      }
      if (callCount === 2) {
        return new Response('{"error":{"message":"tool role unsupported"}}', { status: 400 });
      }
      const sse = 'data: {"choices":[{"delta":{"content":"学情诊断：今日进度良好。"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n';
      return new Response(new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode(sse));
          controller.close();
        }
      }), { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
    }));

    const ok = await rt.sendMessage('给我做学情诊断', { engine: 'cloud', source: 'orb' });
    expect(ok).toBe(true);
    expect(rt.chatRunning).toBe(false);
    expect(rt.chatPhase).toBe('idle');
    expect(rt.chatStatusText).toBe('');
    const last = rt.messages[rt.messages.length - 1];
    expect(last.role).toBe('assistant');
    expect(last.pending).toBe(false);
    expect(last.content).toContain('学情诊断');
    expect(last.receipts?.length).toBe(1);
  });

  it('超时熔断必解锁 chatRunning === false 并清理 pending，且支持连续 pendingDraft 强打断唤起', async () => {
    const { useAiRuntimeStore } = await import('@/stores/aiRuntime');
    const { useLabStore } = await import('@/stores/lab');
    const rt = useAiRuntimeStore();
    const lab = useLabStore();

    lab.init();
    lab.ai = cloudConfig();
    lab.setFollowUpsEnabled(false);

    // 模拟挂死请求（监听 AbortSignal 后拒绝），验证 60ms 超时熔断必解锁
    vi.stubGlobal('fetch', vi.fn((_url: string, init?: { signal?: AbortSignal }) => {
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const err = new Error('Aborted');
          err.name = 'AbortError';
          reject(err);
        });
      });
    }));

    const ok = await rt.sendMessage('这道题为什么选 B？', {
      engine: 'cloud',
      source: 'orb',
      timeoutMs: 60
    });
    expect(ok).toBe(false);
    expect(rt.chatRunning).toBe(false);
    expect(rt.chatPhase).toBe('idle');
    expect(rt.chatStatusText).toBe('');
    const failedMsg = rt.messages[rt.messages.length - 1];
    expect(failedMsg.pending).toBe(false);
    expect(failedMsg.failed).toBe(true);
    expect(failedMsg.content).toContain('超时');

    // 连续 pendingDraft 唤起 + forceInterrupt 打断旧请求并立刻完成新精讲
    rt.openOrb('chat', '精讲第 21 题');
    expect(rt.pendingDraft).toBe('精讲第 21 题');
    expect(rt.consumePendingDraft()).toBe('精讲第 21 题');
    rt.openOrb('chat', '精讲第 22 题');
    expect(rt.pendingDraft).toBe('精讲第 22 题');

    // 模拟旧请求尚未返回时，以 forceInterrupt 立刻发起新请求
    let callIdx = 0;
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: { signal?: AbortSignal }) => {
      callIdx += 1;
      if (callIdx === 1) {
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            const err = new Error('Aborted');
            err.name = 'AbortError';
            reject(err);
          });
        });
      }
      return new Response(JSON.stringify({
        choices: [{ message: { content: '第 22 题精讲：定位第三段转折句。' }, finish_reason: 'stop' }]
      }), { status: 200 });
    }));

    const p1 = rt.sendMessage('旧问题', { engine: 'cloud', source: 'orb', timeoutMs: 5000 });
    await Promise.resolve();
    expect(rt.chatRunning).toBe(true);

    const draft2 = rt.consumePendingDraft();
    const ok2 = await rt.sendMessage(draft2, { engine: 'cloud', source: 'orb', forceInterrupt: true });
    await p1;

    expect(ok2).toBe(true);
    expect(rt.chatRunning).toBe(false);
    expect(rt.messages.every((m) => !m.pending)).toBe(true);
    expect(rt.messages[rt.messages.length - 1].content).toContain('第 22 题精讲');
  });

  it('裸 JSON 工具调用与 web_search 来源回传全链路：零乱码泄漏且记录 sources', async () => {
    const { useAiRuntimeStore } = await import('@/stores/aiRuntime');
    const { useLabStore } = await import('@/stores/lab');
    const { useSettingsStore } = await import('@/stores/settings');
    const rt = useAiRuntimeStore();
    const lab = useLabStore();
    const settings = useSettingsStore();

    lab.init();
    lab.ai = cloudConfig();
    lab.setFollowUpsEnabled(false);
    settings.webSearchEnabled = true;
    settings.webSearchProvider = 'tavily';
    settings.webSearchKey = 'tvly-test-key';

    let step = 0;
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (String(url).includes('tavily.com')) {
        return new Response(JSON.stringify({
          answer: '2026 考研英语二满分 100 分，阅读占 40 分。',
          results: [
            { title: '考研英语二考试大纲', content: '阅读 Part A 共 40 分', url: 'https://exam.test/en2-guide' }
          ]
        }), { status: 200 });
      }
      step += 1;
      if (step === 1) {
        // 故意模拟代理把工具调用作为裸 JSON + ◇} 吐在 content 里
        return new Response(JSON.stringify({
          choices: [{
            message: {
              content: '{"name":"web_search","arguments":{"query":"2026 考研英语二分值"}} ◇}'
            }
          }]
        }), { status: 200 });
      }
      return new Response(JSON.stringify({
        choices: [{
          message: {
            content: '根据最新检索结果，考研英语二总分 100 分，其中阅读 Part A 占 40 分。◇}'
          },
          finish_reason: 'stop'
        }]
      }), { status: 200 });
    }));

    const ok = await rt.sendMessage('查一下 2026 考研英语二分值分布', { engine: 'cloud', source: 'panel' });
    expect(ok).toBe(true);
    expect(rt.chatRunning).toBe(false);
    const last = rt.messages[rt.messages.length - 1];
    expect(last.content).toContain('总分 100 分');
    expect(last.content).not.toContain('◇');
    expect(last.content).not.toContain('"name":"web_search"');
    expect(last.sources).toHaveLength(1);
    expect(last.sources?.[0].title).toBe('考研英语二考试大纲');
    expect(last.sources?.[0].url).toBe('https://exam.test/en2-guide');
  });
});
