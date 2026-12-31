import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import {
  containsBase64Image,
  extractTranscribedReading,
  type ChatImageRef
} from '@/utils/chatContracts';
import {
  defaultAiConfig,
  getVisionStatus,
  inferModelSupportsVision,
  isVisionCapable,
  upsertCloudProfile
} from '@/utils/ai';
import {
  CHAT_IMAGE_QUALITY,
  MAX_CHAT_IMAGE_EDGE,
  extractClipboardImageFiles,
  pickChatImageFiles
} from '@/utils/photo';
import {
  applyAiComplexityPreset
} from '@/utils/aiComplexity';
import {
  buildAgentRequestBody,
  buildAgentSystemPrompt,
  runToolFollowUp,
  type AgentMessage
} from '@/utils/aiAgentTools';

const bucket = new Map<string, unknown>();

const {
  buildRequestBody,
  formatTurnContentForApi,
  readChat,
  saveChat,
  trimChat
} = await import('@/utils/chat');
const {
  DEFAULT_STREAM_TIMEOUT_MS,
  DEFAULT_VISION_STREAM_TIMEOUT_MS,
  streamChat
} = await import('@/utils/cloudStream');
const { useLabStore } = await import('@/stores/lab');

const SAMPLE_IMG_1: ChatImageRef = {
  imageId: 'img_scan_1',
  width: 1280,
  height: 960,
  mimeType: 'image/jpeg',
  sizeBytes: 42000,
  createdAt: 1763000000000,
  label: '词表第 1 页'
};
const SAMPLE_IMG_2: ChatImageRef = {
  imageId: 'img_scan_2',
  width: 960,
  height: 1280,
  mimeType: 'image/webp',
  sizeBytes: 31000,
  createdAt: 1763000001000
};
const DATA_URL_1 = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgc=';
const DATA_URL_2 = 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';

function cloudConfig(overrides: Record<string, unknown> = {}) {
  return {
    ...defaultAiConfig(),
    provider: 'cloud' as const,
    network: true,
    apiKey: 'sk-vision-test-key',
    apiBase: 'https://generativelanguage.googleapis.com/v1beta/openai',
    model: 'gemini-3.5-flash-lite',
    ...overrides
  };
}

beforeEach(() => {
  bucket.clear();
  vi.stubGlobal('uni', {
    getStorageSync: (key: string) => (bucket.has(key) ? bucket.get(key) : ''),
    setStorageSync: (key: string, value: unknown) => void bucket.set(key, value),
    removeStorageSync: (key: string) => void bucket.delete(key)
  });
  setActivePinia(createPinia());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('supportsVision 启发式检测、手动覆盖与 lab store 联动', () => {
  it('准确识别主流识图模型（含 DeepSeek-Flash 及新版中转模型）与已知纯文本/非视觉模型', () => {
    expect(inferModelSupportsVision('gemini-3.5-flash-lite')).toBe(true);
    expect(inferModelSupportsVision('gemini-2.5-pro')).toBe(true);
    expect(inferModelSupportsVision('deepseek-flash')).toBe(true);
    expect(inferModelSupportsVision('deepseek-vl2')).toBe(true);
    expect(inferModelSupportsVision('deepseek-v4')).toBe(true);
    expect(inferModelSupportsVision('gpt-4o-mini')).toBe(true);
    expect(inferModelSupportsVision('openai/gpt-4.1')).toBe(true);
    expect(inferModelSupportsVision('claude-sonnet-4-20250514')).toBe(true);
    expect(inferModelSupportsVision('qwen2.5-vl-72b-instruct')).toBe(true);
    expect(inferModelSupportsVision('glm-4v-plus')).toBe(true);
    expect(inferModelSupportsVision('kimi-vl-a3b-thinking')).toBe(true);
    // 未知/新版中转自定义模型默认放行，不因过度保守提前拦截
    expect(inferModelSupportsVision('my-relay-next-2026')).toBe(true);
    expect(inferModelSupportsVision('custom-vlm')).toBe(true);

    // 已知纯文本历史模型与非视觉模型准确判为 false
    expect(inferModelSupportsVision('deepseek-chat')).toBe(false);
    expect(inferModelSupportsVision('deepseek-reasoner')).toBe(false);
    expect(inferModelSupportsVision('moonshot-v1-8k')).toBe(false);
    expect(inferModelSupportsVision('glm-4-flash')).toBe(false);
    expect(inferModelSupportsVision('text-embedding-3-small')).toBe(false);
    expect(inferModelSupportsVision('whisper-1')).toBe(false);
  });

  it('getVisionStatus 结合 provider、联网、Key 与手动覆盖返回准确状态与原因', () => {
    expect(isVisionCapable(defaultAiConfig())).toBe(false);
    expect(getVisionStatus(defaultAiConfig()).reason).toContain('尚未接入');

    const localCfg = cloudConfig({ provider: 'local' });
    expect(isVisionCapable(localCfg)).toBe(false);
    expect(getVisionStatus(localCfg).reason).toContain('离线本地');

    const offlineCfg = cloudConfig({ network: false });
    expect(isVisionCapable(offlineCfg)).toBe(false);
    expect(getVisionStatus(offlineCfg).reason).toContain('联网');

    // DeepSeek-Flash 自动识别为支持识图
    const dsFlashAuto = cloudConfig({ apiBase: 'https://api.deepseek.com', model: 'deepseek-flash' });
    expect(isVisionCapable(dsFlashAuto)).toBe(true);
    expect(getVisionStatus(dsFlashAuto).autoDetected).toBe(true);

    // DeepSeek-Reasoner 自动识别为纯文本
    const dsReasonerAuto = cloudConfig({ apiBase: 'https://api.deepseek.com', model: 'deepseek-reasoner' });
    expect(isVisionCapable(dsReasonerAuto)).toBe(false);
    expect(getVisionStatus(dsReasonerAuto).autoDetected).toBe(false);

    // 手动强制开启覆盖纯文本模型（适配中转站自定义名称）
    const dsForcedOn = cloudConfig({
      apiBase: 'https://proxy.example.com/v1',
      model: 'deepseek-chat',
      supportsVision: true
    });
    expect(isVisionCapable(dsForcedOn)).toBe(true);
    expect(getVisionStatus(dsForcedOn).override).toBe(true);

    // 手动强制关闭覆盖默认识图模型
    const geminiForcedOff = cloudConfig({
      model: 'gemini-3.5-flash-lite',
      supportsVision: false
    });
    expect(isVisionCapable(geminiForcedOff)).toBe(false);
    expect(getVisionStatus(geminiForcedOff).reason).toContain('已手动关闭');
  });

  it('lab.saveCloudProfile 与 setSupportsVision 正确持久化并同步多配置识图状态', () => {
    const lab = useLabStore();
    lab.init();
    lab.setNetwork(true);

    const saved1 = lab.saveCloudProfile({
      name: '自建中转纯文本强开视觉',
      apiBase: 'https://proxy.example.com/v1',
      apiKey: 'sk-custom',
      model: 'deepseek-chat',
      supportsVision: true
    });
    expect(saved1.ok).toBe(true);
    expect(lab.visionSupported).toBe(true);
    expect(lab.visionStatus.override).toBe(true);

    // 切为强制关闭
    lab.setSupportsVision(false);
    expect(lab.visionSupported).toBe(false);
    expect(lab.visionReason).toContain('已手动关闭');

    // 传 null 恢复自动识别（deepseek-chat 默认纯文本）
    lab.setSupportsVision(null);
    expect(lab.ai.supportsVision).toBeUndefined();
    expect(lab.visionSupported).toBe(false);

    // 切到 Gemini 配置自动启用识图
    const saved2 = lab.saveCloudProfile({
      name: 'Gemini 主力',
      apiBase: 'https://generativelanguage.googleapis.com/v1beta/openai',
      apiKey: 'AIza-key',
      model: 'gemini-3.5-flash-lite',
      supportsVision: null
    });
    expect(saved2.ok).toBe(true);
    expect(lab.visionSupported).toBe(true);
    expect(lab.visionReason).toBe('');

    // upsertCloudProfile 切换配置时 supportsVision 同步镜像
    const back = upsertCloudProfile(lab.ai, {
      id: saved1.profileId,
      apiBase: 'https://proxy.example.com/v1',
      apiKey: 'sk-custom',
      model: 'deepseek-chat',
      supportsVision: true
    }).config;
    expect(back.supportsVision).toBe(true);
  });
});

describe('多模态请求组装、纯文本优雅降级与零 Base64 落盘', () => {
  it('trimChat 保留纯图提问且不误丢，saveChat/readChat 严格零 Base64 落盘', () => {
    const turns = [
      { role: 'user' as const, content: '', at: 1, images: [SAMPLE_IMG_1] },
      { role: 'assistant' as const, content: '', at: 2 },
      { role: 'assistant' as const, content: '图中单词是 ubiquitous', at: 3 }
    ];
    const trimmed = trimChat(turns);
    expect(trimmed).toHaveLength(2);
    expect(trimmed[0].images).toEqual([SAMPLE_IMG_1]);

    // 即使有人强行塞进带 dataUrl 字段的脏对象，落盘时也会被 sanitizeChatImageRefs 彻底剔除
    const dirtyTurn = {
      role: 'user' as const,
      content: '帮我扫词',
      at: 4,
      images: [{ ...SAMPLE_IMG_1, dataUrl: DATA_URL_1 } as unknown as ChatImageRef]
    };
    saveChat([dirtyTurn]);
    const storedRaw = bucket.get('ky_v1_chat');
    expect(containsBase64Image(storedRaw)).toBe(false);
    const restored = readChat();
    expect(restored).toHaveLength(1);
    expect(restored[0].images).toEqual([SAMPLE_IMG_1]);
  });

  it('formatTurnContentForApi：visionEnabled=true 且图片存在时生成 OpenAI 兼容多模态数组', () => {
    const map = new Map<string, string>([
      [SAMPLE_IMG_1.imageId, DATA_URL_1],
      [SAMPLE_IMG_2.imageId, DATA_URL_2]
    ]);
    const content = formatTurnContentForApi(
      { role: 'user', content: '提取考研核心词', at: 1, images: [SAMPLE_IMG_1, SAMPLE_IMG_2] },
      { visionEnabled: true, imageDataUrls: map }
    );
    expect(Array.isArray(content)).toBe(true);
    expect(content).toEqual([
      { type: 'text', text: '提取考研核心词' },
      { type: 'image_url', image_url: { url: DATA_URL_1 } },
      { type: 'image_url', image_url: { url: DATA_URL_2 } }
    ]);

    // 纯图无文字提问同样生成合法多模态数组
    const imageOnly = formatTurnContentForApi(
      { role: 'user', content: '', at: 2, images: [SAMPLE_IMG_1] },
      { visionEnabled: true, imageDataUrls: { [SAMPLE_IMG_1.imageId]: DATA_URL_1 } }
    );
    expect(Array.isArray(imageOnly)).toBe(true);
    expect((imageOnly as Array<{ type: string }>)[0].type).toBe('text');
    expect((imageOnly as Array<{ type: string; image_url?: { url: string } }>)[1]).toEqual({
      type: 'image_url',
      image_url: { url: DATA_URL_1 }
    });
  });

  it('formatTurnContentForApi：visionEnabled=false 或图片数据缺失时优雅降级纯文本，绝不发 image_url', () => {
    const map = new Map<string, string>([[SAMPLE_IMG_1.imageId, DATA_URL_1]]);

    // 切回纯文本模型
    const downgradedWithText = formatTurnContentForApi(
      { role: 'user', content: '解释这两个词', at: 1, images: [SAMPLE_IMG_1, SAMPLE_IMG_2] },
      { visionEnabled: false, imageDataUrls: map }
    );
    expect(typeof downgradedWithText).toBe('string');
    expect(downgradedWithText).toBe('[附带 2 张图片]\n解释这两个词');

    // 纯图消息切回纯文本模型
    const downgradedImageOnly = formatTurnContentForApi(
      { role: 'user', content: '', at: 1, images: [SAMPLE_IMG_1] },
      { visionEnabled: false, imageDataUrls: map }
    );
    expect(downgradedImageOnly).toBe('[附带 1 张图片]');

    // visionEnabled=true 但原图已从 IndexedDB 清理（历史回放）
    const missingData = formatTurnContentForApi(
      { role: 'user', content: '再讲一遍', at: 1, images: [SAMPLE_IMG_2] },
      { visionEnabled: true, imageDataUrls: new Map() }
    );
    expect(missingData).toBe('[附带 1 张图片]\n再讲一遍');

    // buildRequestBody 第 7 参数透传多模态并保持向后兼容
    const multimodalBody = buildRequestBody(
      [{ role: 'user', content: '扫词', at: 1, images: [SAMPLE_IMG_1] }],
      'gemini-3.5-flash-lite',
      'sys',
      true,
      4096,
      undefined,
      { visionEnabled: true, imageDataUrls: map }
    );
    const sentUserMsg = (multimodalBody.messages as Array<{ role: string; content: unknown }>)[1];
    expect(Array.isArray(sentUserMsg.content)).toBe(true);

    const legacyBody = buildRequestBody(
      [{ role: 'user', content: '扫词', at: 1, images: [SAMPLE_IMG_1] }],
      'deepseek-flash',
      'sys'
    );
    const legacyUserMsg = (legacyBody.messages as Array<{ role: string; content: unknown }>)[1];
    expect(legacyUserMsg.content).toBe('[附带 1 张图片]\n扫词');
  });

  it('streamChat 透传多模态图片并在含图时默认放宽超时至 120000ms', async () => {
    expect(DEFAULT_STREAM_TIMEOUT_MS).toBe(95000);
    expect(DEFAULT_VISION_STREAM_TIMEOUT_MS).toBe(120000);

    let capturedBody: Record<string, unknown> = {};
    const timeoutSpies: number[] = [];
    const origSetTimeout = globalThis.setTimeout;
    vi.stubGlobal('setTimeout', ((fn: TimerHandler, ms?: number, ...args: unknown[]) => {
      if (typeof ms === 'number') timeoutSpies.push(ms);
      return origSetTimeout(fn, ms, ...args);
    }) as typeof setTimeout);

    vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
      capturedBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      const sse = 'data: {"choices":[{"delta":{"content":"已识别图片中的词汇"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n';
      return new Response(new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode(sse));
          controller.close();
        }
      }), { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
    }));

    const res = await streamChat(
      cloudConfig(),
      [{ role: 'user', content: '帮我扫词', at: 1, images: [SAMPLE_IMG_1] }],
      '你是考研助教',
      () => {},
      {
        visionEnabled: true,
        imageDataUrls: new Map([[SAMPLE_IMG_1.imageId, DATA_URL_1]])
      }
    );

    expect(res.ok).toBe(true);
    expect(res.text).toBe('已识别图片中的词汇');
    expect(timeoutSpies).toContain(120000);
    const msgs = capturedBody.messages as Array<{ role: string; content: unknown }>;
    expect(Array.isArray(msgs[1].content)).toBe(true);
    expect(msgs[1].content).toEqual([
      { type: 'text', text: '帮我扫词' },
      { type: 'image_url', image_url: { url: DATA_URL_1 } }
    ]);
  });
});

describe('aiAgentTools 多模态消息、扫词/转录指引与工具联动', () => {
  it('保持零工具零提及铁律；开启工具时按已启用工具精准注入扫词与转录协议指引', () => {
    const lite = applyAiComplexityPreset('lite');
    const liteSys = buildAgentSystemPrompt('基础提示', lite);
    expect(liteSys).toBe('基础提示');
    expect(liteSys).not.toContain('EXAM_IMPORT');
    expect(liteSys).not.toContain('lookup_word_location');

    const std = applyAiComplexityPreset('standard');
    const stdSys = buildAgentSystemPrompt('基础提示', std);
    expect(stdSys).toContain('lookup_word_location');
    expect(stdSys).toContain('<<<EXAM_IMPORT>>>');
    expect(stdSys).not.toContain('favorite_word');
    expect(stdSys).not.toContain('add_word_mistake');

    const pro = applyAiComplexityPreset('pro');
    const proSys = buildAgentSystemPrompt('基础提示', pro);
    expect(proSys).toContain('lookup_word_location');
    expect(proSys).toContain('favorite_word');
    expect(proSys).toContain('add_word_mistake');
    expect(proSys).toContain('<<<EXAM_IMPORT>>>');
  });

  it('AgentMessage 兼容多模态内容数组并在工具二轮降级时安全展平不出现 [object Object]', async () => {
    const multimodalMsg: AgentMessage = {
      role: 'user',
      content: [
        { type: 'text', text: '帮我定位图片里的 yield 并加入收藏' },
        { type: 'image_url', image_url: { url: DATA_URL_1 } }
      ]
    };

    const body = buildAgentRequestBody({
      model: 'gemini-3.5-flash-lite',
      features: applyAiComplexityPreset('pro'),
      systemPrompt: '助教',
      messages: [multimodalMsg]
    });
    const sentMessages = body.messages as AgentMessage[];
    expect(Array.isArray(sentMessages[1].content)).toBe(true);

    let capturedFallbackText = '';
    const out = await runToolFollowUp(
      {
        apiMessages: [multimodalMsg],
        assistantContent: '',
        toolCalls: [{ id: 'tc_v1', name: 'lookup_word_location', arguments: { word: 'yield' }, source: 'openai' }],
        receipts: [{
          ok: true,
          toolId: 'lookup_word_location',
          group: 'read',
          summary: '已查询单词「yield」。',
          data: { word: 'yield', unit: 3, lesson: 2 }
        }],
        model: 'gemini-3.5-flash-lite',
        features: applyAiComplexityPreset('pro'),
        systemPrompt: '助教'
      },
      {
        postStandardFollowUp: async () => ({ ok: false, status: 400, error: 'tool role unsupported' }),
        streamFallback: async (msgs) => {
          capturedFallbackText = msgs.map((m) => m.content).join('\n');
          return { ok: true, text: 'yield 位于 Unit 3 · Lesson 2。' };
        }
      }
    );

    expect(out.ok).toBe(true);
    expect(out.usedFallback).toBe(true);
    expect(capturedFallbackText).toContain('[附带 1 张图片]');
    expect(capturedFallbackText).toContain('帮我定位图片里的 yield');
    expect(capturedFallbackText).not.toContain('[object Object]');
  });

  it('协议块 <<<EXAM_IMPORT>>> 可被 extractTranscribedReading 无损解析导入真题工坊', () => {
    const aiReply = [
      '已为你整理纸质阅读正文：',
      '<<<EXAM_IMPORT>>>',
      '{"title":"Digital Fatigue in Modern Classrooms","paragraphs":["Paragraph one discusses attention economy in detail.","Paragraph two analyzes study habits among graduates."]}',
      '<<<END_EXAM_IMPORT>>>'
    ].join('\n');

    const draft = extractTranscribedReading(aiReply);
    expect(draft).not.toBeNull();
    expect(draft?.title).toBe('Digital Fatigue in Modern Classrooms');
    expect(draft?.paragraphs).toHaveLength(2);
    expect(draft?.wordCount).toBeGreaterThan(10);
  });
});

describe('photo.ts 多模态工具函数', () => {
  it('导出约定的图片压缩常量并在无 DOM 环境安全降级 pickChatImageFiles', async () => {
    expect(MAX_CHAT_IMAGE_EDGE).toBe(1280);
    expect(CHAT_IMAGE_QUALITY).toBe(0.82);
    expect(await pickChatImageFiles({ capture: 'environment' })).toEqual([]);
  });

  it('extractClipboardImageFiles 从剪贴板事件提取图片并去重、过滤非图片文件', () => {
    const imgFile = { name: 'shot.png', type: 'image/png', size: 1200, lastModified: 10 } as unknown as File;
    const txtFile = { name: 'note.txt', type: 'text/plain', size: 50, lastModified: 11 } as unknown as File;

    const eventWithItems = {
      clipboardData: {
        items: [
          { kind: 'file', type: 'image/png', getAsFile: () => imgFile },
          { kind: 'file', type: 'image/png', getAsFile: () => imgFile },
          { kind: 'file', type: 'text/plain', getAsFile: () => txtFile }
        ],
        files: []
      }
    } as unknown as ClipboardEvent;
    expect(extractClipboardImageFiles(eventWithItems)).toEqual([imgFile]);

    const eventWithFilesOnly = {
      clipboardData: {
        items: [],
        files: [txtFile, imgFile]
      }
    } as unknown as ClipboardEvent;
    expect(extractClipboardImageFiles(eventWithFilesOnly)).toEqual([imgFile]);
  });
});
