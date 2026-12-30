import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import {
  CHAT_ACTIVE_SESSION_KEY,
  CHAT_SESSIONS_STORAGE_KEY,
  containsBase64Image,
  type ChatImageRef
} from '@/utils/chatContracts';
import { CHAT_STORAGE_KEY } from '@/utils/chat';

const bucket = new Map<string, unknown>();

vi.stubGlobal('window', {
  matchMedia: () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }),
  addEventListener: vi.fn(),
  removeEventListener: vi.fn()
});
vi.stubGlobal('uni', {
  getStorageSync: (key: string) => (bucket.has(key) ? bucket.get(key) : ''),
  setStorageSync: (key: string, value: unknown) => void bucket.set(key, value),
  removeStorageSync: (key: string) => void bucket.delete(key),
  showToast: vi.fn(),
  showModal: vi.fn(),
  navigateTo: vi.fn(),
  navigateBack: vi.fn(),
  reLaunch: vi.fn()
});

interface DeferredStream {
  resolve: (res: { ok: boolean; text: string; truncated?: boolean; error?: string }) => void;
  onChunk: (piece: string, full: string) => void;
  messages: unknown[];
  options: Record<string, unknown> | undefined;
}

const pendingStreams: DeferredStream[] = [];
const streamChatMock = vi.fn(
  (
    _config: unknown,
    messages: unknown[],
    _systemPrompt: string,
    onChunk: (piece: string, full: string) => void,
    options?: Record<string, unknown>
  ) =>
    new Promise<{ ok: boolean; text: string; truncated?: boolean; error?: string }>((resolve) => {
      pendingStreams.push({ resolve, onChunk, messages, options });
    })
);
const cancelCloudStreamMock = vi.fn(async () => undefined);

vi.mock('@/utils/cloudStream', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/utils/cloudStream')>();
  return {
    ...actual,
    streamChat: (...args: Parameters<typeof streamChatMock>) => streamChatMock(...args),
    cancelCloudStream: () => cancelCloudStreamMock()
  };
});

const {
  clearAllImages,
  getImageDataUrl,
  saveImage
} = await import('@/utils/imageStore');
const { getVisionStatus } = await import('@/utils/ai');
const { useLabStore } = await import('@/stores/lab');
const { useProgressStore } = await import('@/stores/progress');
const { useSettingsStore } = await import('@/stores/settings');
const { useAiRuntimeStore } = await import('@/stores/aiRuntime');
const { applyAiComplexityPreset } = await import('@/utils/aiComplexity');
const { findCustomWordByText, syncCustomWordsToLookup } = await import('@/utils/wordLookup');

const SAMPLE_DATA_URL_A = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==';
const SAMPLE_DATA_URL_B = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

function setupCloudEnv(options?: { model?: string; supportsVision?: boolean; zeroTools?: boolean }) {
  const lab = useLabStore();
  lab.init();
  lab.setNetwork(true);
  lab.saveCloudProfile({
    name: 'Test Cloud',
    apiKey: 'sk-test-1234567890abcdef',
    apiBase: 'https://api.openai.com/v1',
    model: options?.model ?? 'gpt-4o-mini',
    ...(options?.supportsVision !== undefined ? { supportsVision: options.supportsVision } : {})
  });
  lab.setFollowUpsEnabled(false);

  const settings = useSettingsStore();
  if (options?.zeroTools !== false) {
    // 设为零工具极简（lite）以稳定走 streamChat 路径
    settings.aiFeatures = applyAiComplexityPreset('lite');
  } else {
    settings.aiFeatures = applyAiComplexityPreset('standard');
  }
  return { lab, settings };
}

describe('aiRuntime multi-session & multimodal runtime', () => {
  beforeEach(async () => {
    bucket.clear();
    pendingStreams.length = 0;
    streamChatMock.mockClear();
    cancelCloudStreamMock.mockClear();
    syncCustomWordsToLookup([]);
    await clearAllImages();
    setActivePinia(createPinia());
  });

  it('无损迁移旧 ky_v1_chat 历史记录为首个多会话并落盘且零 Base64', () => {
    const legacyTurns = [
      { role: 'user', content: '请帮我区分 affect 和 effect 的核心考点', at: 1700000001000 },
      { role: 'assistant', content: 'affect 多作动词表示影响，effect 多作名词表示结果。', at: 1700000002000 }
    ];
    bucket.set(CHAT_STORAGE_KEY, legacyTurns);

    const runtime = useAiRuntimeStore();
    runtime.init();

    expect(runtime.sessions.length).toBe(1);
    expect(runtime.activeSessionId).toBe(runtime.sessions[0].id);
    expect(runtime.messages.length).toBe(2);
    expect(runtime.messages[0].content).toBe(legacyTurns[0].content);
    expect(runtime.messages[1].content).toBe(legacyTurns[1].content);
    expect(runtime.sessions[0].title).toBe('请帮我区分 affect 和 eff');
    expect(runtime.sessions[0].autoTitled).toBe(true);

    const storedSessions = bucket.get(CHAT_SESSIONS_STORAGE_KEY);
    expect(Array.isArray(storedSessions)).toBe(true);
    expect(bucket.get(CHAT_ACTIVE_SESSION_KEY)).toBe(runtime.activeSessionId);
    expect(containsBase64Image(storedSessions)).toBe(false);
  });

  it('多会话 CRUD、置顶优先排序、手动改名与删空自动新建空白会话', async () => {
    const runtime = useAiRuntimeStore();
    runtime.init();
    const s1 = runtime.sessions[0];
    s1.updatedAt = 1000;

    const s2 = runtime.createSession();
    s2.updatedAt = 2000;
    const s3 = runtime.createSession('自定义标题');
    s3.updatedAt = 3000;

    expect(s3.autoTitled).toBe(false);
    expect(runtime.activeSessionId).toBe(s3.id);

    // 默认按 updatedAt 倒序：s3 -> s2 -> s1
    expect(runtime.sortedSessions.map((s) => s.id)).toEqual([s3.id, s2.id, s1.id]);

    // 置顶 s1 后，s1 排在最前
    runtime.togglePinSession(s1.id);
    expect(runtime.sortedSessions.map((s) => s.id)).toEqual([s1.id, s3.id, s2.id]);

    // 手动重命名 s2，标记 autoTitled = false
    runtime.renameSession(s2.id, '长难句拆解专题');
    expect(s2.title).toBe('长难句拆解专题');
    expect(s2.autoTitled).toBe(false);

    // 切换会话并删除全部会话，删空后自动新建一条空白新话题
    runtime.switchSession(s1.id);
    expect(runtime.activeSessionId).toBe(s1.id);

    await runtime.deleteSession(s1.id);
    await runtime.deleteSession(s2.id);
    await runtime.deleteSession(s3.id);

    expect(runtime.sessions.length).toBe(1);
    expect(runtime.sessions[0].title).toBe('新话题');
    expect(runtime.messages.length).toBe(0);
    expect(runtime.activeSessionId).toBe(runtime.sessions[0].id);
  });

  it('删除/清空会话时精准清理 IndexedDB 孤立图片，保留其他会话仍引用的共享图片，且 localStorage 零 Base64', async () => {
    const imgOnlyA = await saveImage({
      imageId: 'img_only_a',
      dataUrl: SAMPLE_DATA_URL_A,
      thumbDataUrl: SAMPLE_DATA_URL_A,
      width: 800,
      height: 600,
      mimeType: 'image/jpeg'
    });
    const imgShared = await saveImage({
      imageId: 'img_shared',
      dataUrl: SAMPLE_DATA_URL_B,
      thumbDataUrl: SAMPLE_DATA_URL_B,
      width: 640,
      height: 480,
      mimeType: 'image/png'
    });
    const imgOnlyB = await saveImage({
      imageId: 'img_only_b',
      dataUrl: SAMPLE_DATA_URL_A,
      thumbDataUrl: SAMPLE_DATA_URL_A,
      width: 500,
      height: 500,
      mimeType: 'image/jpeg'
    });

    const runtime = useAiRuntimeStore();
    runtime.init();
    const sessA = runtime.sessions[0];
    sessA.messages.push({
      id: 'u_a1',
      role: 'user',
      content: '图 A 问题',
      at: Date.now(),
      images: [imgOnlyA, imgShared]
    });

    const sessB = runtime.createSession('会话 B');
    sessB.messages.push({
      id: 'u_b1',
      role: 'user',
      content: '图 B 问题',
      at: Date.now(),
      images: [imgShared, imgOnlyB]
    });
    runtime.persistSessions();

    // 确认 localStorage 绝不含任何 Base64 图片数据
    expect(containsBase64Image(bucket.get(CHAT_SESSIONS_STORAGE_KEY))).toBe(false);
    expect(containsBase64Image(bucket.get(CHAT_STORAGE_KEY))).toBe(false);

    // 删除会话 A：img_only_a 成为孤立图被清理，img_shared 仍被会话 B 引用必须保留
    await runtime.deleteSession(sessA.id);
    expect(await getImageDataUrl('img_only_a')).toBeNull();
    expect(await getImageDataUrl('img_shared')).toBe(SAMPLE_DATA_URL_B);
    expect(await getImageDataUrl('img_only_b')).toBe(SAMPLE_DATA_URL_A);

    // 清空会话 B：img_shared 和 img_only_b 均成孤立图，全部清理
    await runtime.clearChat(sessB.id);
    expect(sessB.messages.length).toBe(0);
    expect(await getImageDataUrl('img_shared')).toBeNull();
    expect(await getImageDataUrl('img_only_b')).toBeNull();
  });

  it('跨会话并发后台续跑互不踩踏 + 未读状态精准追踪 + 单独取消不误伤其他会话', async () => {
    setupCloudEnv({ model: 'gpt-4o-mini', zeroTools: true });
    const runtime = useAiRuntimeStore();
    runtime.init();
    runtime.setFullScreenAiActive(true);

    const sessA = runtime.sessions[0];
    const sessB = runtime.createSession();

    // 先切回 A 发起问题，不 await 完成
    runtime.switchSession(sessA.id);
    const reqA = runtime.sendMessage('解释一下这个考研阅读长难句的倒装结构');

    // 等微任务进入 streamChat
    await vi.waitFor(() => expect(pendingStreams.length).toBe(1));
    expect(runtime.isSessionRunning(sessA.id)).toBe(true);
    expect(runtime.runningSessionCount).toBe(1);
    expect(sessA.title).toBe('解释一下这个考研阅读长难句的倒装结构'.slice(0, 18));

    // 用户立刻切到 B 发另一个问题，A 必须在后台继续运行
    runtime.switchSession(sessB.id);
    expect(runtime.sending).toBe(false); // 当前看的是 B，B 还没发
    const reqB = runtime.sendMessage('帮我总结作文图表常用上升动词');

    await vi.waitFor(() => expect(pendingStreams.length).toBe(2));
    expect(runtime.runningSessionCount).toBe(2);
    expect(runtime.isSessionRunning(sessA.id)).toBe(true);
    expect(runtime.isSessionRunning(sessB.id)).toBe(true);

    // 后台 A 流式吐字并完成（此时用户正在看 B）
    pendingStreams[0].onChunk('倒装句解析：', '倒装句解析：');
    pendingStreams[0].resolve({ ok: true, text: '倒装句解析：否定副词置于句首引起部分倒装。', truncated: false });
    await reqA;

    expect(runtime.isSessionRunning(sessA.id)).toBe(false);
    expect(runtime.isSessionRunning(sessB.id)).toBe(true);
    expect(runtime.runningSessionCount).toBe(1);
    expect(sessA.unread).toBe(true);
    expect(runtime.totalUnreadCount).toBe(1);
    expect(sessA.messages[sessA.messages.length - 1].content).toContain('部分倒装');

    // 用户当前就在看 B，B 完成时不应该标未读
    pendingStreams[1].resolve({ ok: true, text: 'rise, surge, soar, climb 等均为高分上升动词。', truncated: false });
    await reqB;

    expect(runtime.runningSessionCount).toBe(0);
    expect(sessB.unread).toBe(false);
    expect(runtime.totalUnreadCount).toBe(1); // 仍只有 A 未读

    // 切回 A 时立刻清零未读
    runtime.switchSession(sessA.id);
    expect(sessA.unread).toBe(false);
    expect(runtime.totalUnreadCount).toBe(0);

    // 验证单独取消 A 绝不中断正在跑的 B
    const reqA2 = runtime.sendMessage('A 的第二轮问题');
    await vi.waitFor(() => expect(pendingStreams.length).toBe(3));
    runtime.switchSession(sessB.id);
    const reqB2 = runtime.sendMessage('B 的第二轮问题');
    await vi.waitFor(() => expect(pendingStreams.length).toBe(4));

    runtime.cancelActiveRequest(sessA.id);
    expect(runtime.isSessionRunning(sessA.id)).toBe(false);
    expect(runtime.isSessionRunning(sessB.id)).toBe(true);

    pendingStreams[2].resolve({ ok: true, text: '已取消的旧回复不应覆盖', truncated: false });
    pendingStreams[3].resolve({ ok: true, text: 'B 第二轮正常完成', truncated: false });
    await Promise.all([reqA2, reqB2]);

    expect(sessA.messages[sessA.messages.length - 1].content).toBe('（已停止生成）');
    expect(sessB.messages[sessB.messages.length - 1].content).toBe('B 第二轮正常完成');
  });

  it('多模态发图：支持识图时仅在内存加载 dataUrl 透传且不落盘 Base64；不支持识图时拦截避免 400', async () => {
    const { lab } = setupCloudEnv({ model: 'gpt-4o-mini', zeroTools: true });
    const imgRef: ChatImageRef = await saveImage({
      imageId: 'img_vision_1',
      dataUrl: SAMPLE_DATA_URL_A,
      thumbDataUrl: SAMPLE_DATA_URL_A,
      width: 1024,
      height: 768,
      mimeType: 'image/jpeg',
      label: '阅读真题拍图'
    });

    const runtime = useAiRuntimeStore();
    runtime.init();
    runtime.setFullScreenAiActive(true);

    // 纯图提问（无文字）：应自动使用图片 label 作为标题，并在内存中透传 imageDataUrls
    const p1 = runtime.sendMessage('', { images: [imgRef] });
    await vi.waitFor(() => expect(pendingStreams.length).toBe(1));

    const opts = pendingStreams[0].options as { visionEnabled?: boolean; imageDataUrls?: Map<string, string> };
    expect(opts?.visionEnabled).toBe(true);
    expect(opts?.imageDataUrls?.get('img_vision_1')).toBe(SAMPLE_DATA_URL_A);
    expect(runtime.sessions[0].title).toBe('阅读真题拍图');

    pendingStreams[0].resolve({ ok: true, text: '已看图解析完成。', truncated: false });
    const ok1 = await p1;
    expect(ok1).toBe(true);
    // 确认落盘零 Base64
    expect(containsBase64Image(bucket.get(CHAT_SESSIONS_STORAGE_KEY))).toBe(false);
    expect(containsBase64Image(bucket.get(CHAT_STORAGE_KEY))).toBe(false);

    // 切换为纯文本模型（不支持识图）：再发带图消息时应直接友好拦截，绝不调用 streamChat
    lab.saveCloudProfile({
      name: 'DeepSeek Text',
      apiKey: 'sk-deepseek-123456',
      apiBase: 'https://api.deepseek.com',
      model: 'deepseek-flash',
      supportsVision: false
    });
    expect(lab.visionSupported).toBe(false);

    const beforeCalls = streamChatMock.mock.calls.length;
    const ok2 = await runtime.sendMessage('帮我看看这张图', { images: [imgRef] });
    expect(ok2).toBe(false);
    expect(streamChatMock.mock.calls.length).toBe(beforeCalls);
    expect(runtime.lastError).toBeTruthy();
    expect(runtime.messages[runtime.messages.length - 1].failed).toBe(true);

    // 仅发纯文字继续聊（历史里含图片）：允许发送且 visionEnabled=false，让底层自动降级为占位文本
    const p3 = runtime.sendMessage('那继续用文字讲讲刚才那段语法');
    await vi.waitFor(() => expect(pendingStreams.length).toBe(2));
    const opts3 = pendingStreams[1].options as { visionEnabled?: boolean };
    expect(opts3?.visionEnabled).toBe(false);
    pendingStreams[1].resolve({ ok: true, text: '好的，我们纯文本继续讲解。', truncated: false });
    expect(await p3).toBe(true);
  });

  it('悬浮球关闭时后台完成回复点亮未读，点开悬浮球查看立刻清零；无标签纯图会话自动命名为「识图对话」', async () => {
    setupCloudEnv({ model: 'gpt-4o-mini', zeroTools: true });
    const imgNoLabel: ChatImageRef = await saveImage({
      imageId: 'img_no_label_1',
      dataUrl: SAMPLE_DATA_URL_B,
      thumbDataUrl: SAMPLE_DATA_URL_B,
      width: 300,
      height: 300,
      mimeType: 'image/png'
    });

    const runtime = useAiRuntimeStore();
    runtime.init();
    runtime.setFullScreenAiActive(false);
    runtime.closeOrb();

    const p = runtime.sendMessage('', { images: [imgNoLabel], source: 'orb' });
    await vi.waitFor(() => expect(pendingStreams.length).toBe(1));
    expect(runtime.sessions[0].title).toBe('识图对话');

    pendingStreams[0].resolve({ ok: true, text: '识图完成。', truncated: false });
    await p;

    expect(runtime.sessions[0].unread).toBe(true);
    expect(runtime.totalUnreadCount).toBe(1);

    runtime.openOrb('chat');
    expect(runtime.sessions[0].unread).toBe(false);
    expect(runtime.totalUnreadCount).toBe(0);
  });

  it('工具调用首轮支持多模态图片数组与 activeToolName 追踪，且结果落盘零 Base64', async () => {
    setupCloudEnv({ model: 'gpt-4o-mini', zeroTools: false });
    const settings = useSettingsStore();
    const lite = applyAiComplexityPreset('lite');
    settings.aiFeatures = {
      ...lite,
      aiReadToolsEnabled: true,
      aiEnabledTools: {
        ...lite.aiEnabledTools,
        lookup_word_location: true
      }
    };

    const imgRef: ChatImageRef = await saveImage({
      imageId: 'img_tool_scan_1',
      dataUrl: SAMPLE_DATA_URL_A,
      thumbDataUrl: SAMPLE_DATA_URL_A,
      width: 800,
      height: 600,
      mimeType: 'image/jpeg'
    });

    const fetchPayloads: Array<Record<string, unknown>> = [];
    const fetchMock = vi.fn(async (_url: string, init?: { body?: string }) => {
      const parsed = init?.body ? JSON.parse(init.body) as Record<string, unknown> : {};
      fetchPayloads.push(parsed);
      if (fetchPayloads.length === 1) {
        return new Response(
          JSON.stringify({
            choices: [{
              finish_reason: 'tool_calls',
              message: {
                role: 'assistant',
                content: '',
                tool_calls: [{
                  id: 'call_scan_1',
                  type: 'function',
                  function: {
                    name: 'lookup_word_location',
                    arguments: JSON.stringify({ word: 'abandon' })
                  }
                }]
              }
            }]
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({
          choices: [{
            finish_reason: 'stop',
            message: {
              role: 'assistant',
              content: '已识别并定位核心词 abandon。'
            }
          }]
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const runtime = useAiRuntimeStore();
    runtime.init();
    runtime.setFullScreenAiActive(true);

    const ok = await runtime.sendMessage('拍照扫词入库', { images: [imgRef] });
    expect(ok).toBe(true);
    expect(fetchPayloads.length).toBeGreaterThanOrEqual(2);
    expect(fetchPayloads[0].stream).toBe(true);
    expect(fetchPayloads[1].stream).toBe(true);

    const firstMsgs = fetchPayloads[0].messages as Array<{ role: string; content: unknown }>;
    const userPayload = firstMsgs.find((m) => m.role === 'user');
    expect(Array.isArray(userPayload?.content)).toBe(true);
    const parts = userPayload?.content as Array<{ type: string; image_url?: { url: string } }>;
    expect(parts.some((p) => p.type === 'image_url' && p.image_url?.url === SAMPLE_DATA_URL_A)).toBe(true);

    const lastMsg = runtime.messages[runtime.messages.length - 1];
    expect(lastMsg.content).toContain('abandon');
    expect(lastMsg.receipts?.some((r) => r.toolId === 'lookup_word_location' && r.ok)).toBe(true);
    expect(containsBase64Image(bucket.get(CHAT_SESSIONS_STORAGE_KEY))).toBe(false);
    expect(containsBase64Image(bucket.get(CHAT_STORAGE_KEY))).toBe(false);
  });

  it('全流式工具调用：SSE delta.tool_calls 接入 add_custom_word（新建/更新）并支持一键撤销还原，且普通回复零延迟流式直出', async () => {
    setupCloudEnv({ model: 'gpt-4o-mini', zeroTools: false });
    const settings = useSettingsStore();
    settings.aiFeatures = applyAiComplexityPreset('pro');
    const progress = useProgressStore();
    progress.init();

    const makeSseResponse = (lines: string[]) => {
      const encoder = new TextEncoder();
      return new Response(
        new ReadableStream({
          start(controller) {
            for (const line of lines) {
              controller.enqueue(encoder.encode(line));
            }
            controller.close();
          }
        }),
        { status: 200, headers: { 'Content-Type': 'text/event-stream' } }
      );
    };

    let reqIndex = 0;
    const seenStreams: boolean[] = [];
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: { body?: string }) => {
      const body = init?.body ? JSON.parse(init.body) as Record<string, unknown> : {};
      seenStreams.push(body.stream === true);
      reqIndex += 1;
      // 第 1 次：触发新增扩展词 ubiquitous
      if (reqIndex === 1) {
        return makeSseResponse([
          `data: ${JSON.stringify({
            choices: [{
              delta: {
                tool_calls: [{
                  index: 0,
                  id: 'call_add_1',
                  type: 'function',
                  function: { name: 'add_custom_word', arguments: '{"word":"ubiquitous","meaning":"无处不在的","tier":"extended"}' }
                }]
              },
              finish_reason: 'tool_calls'
            }]
          })}\n\n`,
          'data: [DONE]\n\n'
        ]);
      }
      // 第 2 次：二轮继续流式总结
      if (reqIndex === 2) {
        return makeSseResponse([
          `data: ${JSON.stringify({ choices: [{ delta: { content: '已为你将 ' } }] })}\n\n`,
          `data: ${JSON.stringify({ choices: [{ delta: { content: 'ubiquitous 作为扩展词入库。' }, finish_reason: 'stop' }] })}\n\n`,
          'data: [DONE]\n\n'
        ]);
      }
      // 第 3 次：更新同一词为 beyond 超纲词
      if (reqIndex === 3) {
        return makeSseResponse([
          `data: ${JSON.stringify({
            choices: [{
              delta: {
                tool_calls: [{
                  index: 0,
                  id: 'call_upd_1',
                  type: 'function',
                  function: { name: 'add_custom_word', arguments: '{"word":"ubiquitous","meaning":"随处可见的","tier":"beyond"}' }
                }]
              },
              finish_reason: 'tool_calls'
            }]
          })}\n\n`,
          'data: [DONE]\n\n'
        ]);
      }
      return makeSseResponse([
        `data: ${JSON.stringify({ choices: [{ delta: { content: '已更新为超纲词释义。' }, finish_reason: 'stop' }] })}\n\n`,
        'data: [DONE]\n\n'
      ]);
    }));

    const runtime = useAiRuntimeStore();
    runtime.init();
    runtime.setFullScreenAiActive(true);

    const ok1 = await runtime.sendMessage('帮我录入生词 ubiquitous');
    expect(ok1).toBe(true);
    expect(seenStreams).toEqual([true, true]);
    const added = findCustomWordByText('ubiquitous');
    expect(added).toBeDefined();
    expect(added?.tier).toBe('extended');
    // 默认仅写入扩展生词库，不自动收藏
    expect(progress.isWordFavorite(added!.id)).toBe(false);

    const msg1 = runtime.messages[runtime.messages.length - 1];
    expect(msg1.content).toContain('ubiquitous');
    const createRc = msg1.receipts?.find((r) => r.toolId === 'add_custom_word');
    expect(createRc?.ok).toBe(true);
    expect(createRc?.summary).not.toContain('已收藏');
    expect(createRc?.targetWord).toBe('ubiquitous');
    expect(createRc?.targetTier).toBe('extended');
    expect(createRc?.undoPayload?.action).toBe('delete_custom_word');

    // 更新该扩展词并测试 restore_custom_word 撤销
    const ok2 = await runtime.sendMessage('把 ubiquitous 改为超纲词');
    expect(ok2).toBe(true);
    expect(findCustomWordByText('ubiquitous')?.tier).toBe('beyond');
    expect(findCustomWordByText('ubiquitous')?.meaning).toBe('随处可见的');

    const msg2 = runtime.messages[runtime.messages.length - 1];
    const updateRc = msg2.receipts?.find((r) => r.toolId === 'add_custom_word');
    expect(updateRc?.undoPayload?.action).toBe('restore_custom_word');

    expect(runtime.undoReceipt(msg2.id, updateRc!.id)).toBe(true);
    expect(findCustomWordByText('ubiquitous')?.tier).toBe('extended');
    expect(findCustomWordByText('ubiquitous')?.meaning).toBe('无处不在的');

    // 再撤销新增 -> 彻底删除自定义词
    expect(runtime.undoReceipt(msg1.id, createRc!.id)).toBe(true);
    expect(findCustomWordByText('ubiquitous')).toBeUndefined();
    expect(progress.customWordsCount).toBe(0);
  });

  it('fullScreenChatVisible 区分 AI Tab（models 页不吞未读）与 chat 视图，且 getVisionStatus 支持双引擎 preferCloud', async () => {
    const { lab } = setupCloudEnv({ model: 'gpt-4o-mini', zeroTools: true });
    const runtime = useAiRuntimeStore();
    runtime.init();

    // 停留在 AI Tab 的 models 视图：悬浮球隐身，但不吞未读
    runtime.setFullScreenAiActive(true, { chatVisible: false });
    expect(runtime.orbVisibleToUser).toBe(false);
    expect(runtime.fullScreenChatVisible).toBe(false);

    const p = runtime.sendMessage('测试 models 页不吞未读');
    await vi.waitFor(() => expect(pendingStreams.length).toBe(1));
    pendingStreams[0].resolve({ ok: true, text: '后台完成回复', truncated: false });
    await p;

    expect(runtime.sessions[0].unread).toBe(true);
    expect(runtime.totalUnreadCount).toBe(1);

    // 真正切入 chat 视图后自动清零未读
    runtime.setFullScreenChatVisible(true);
    expect(runtime.sessions[0].unread).toBe(false);
    expect(runtime.totalUnreadCount).toBe(0);

    // 双引擎用户（provider === 'local' 但仍开启联网且有有效 Key）选择云端引擎时允许识图
    const dualConfig = { ...lab.ai, provider: 'local' as const, network: true, apiKey: 'sk-dual-key', model: 'gpt-4o-mini' };
    expect(getVisionStatus(dualConfig).supported).toBe(false);
    expect(getVisionStatus(dualConfig, { preferCloud: true }).supported).toBe(true);
  });
});
