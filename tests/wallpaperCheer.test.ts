import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import type { AiConfig } from '@/utils/ai';
import type { WallpaperCheerPack } from '@/utils/cheer';

const bucket = new Map<string, unknown>();
vi.stubGlobal('uni', {
  getStorageSync: (key: string) => (bucket.has(key) ? bucket.get(key) : ''),
  setStorageSync: (key: string, value: unknown) => void bucket.set(key, value),
  removeStorageSync: (key: string) => void bucket.delete(key),
  getSystemInfoSync: () => ({ theme: 'light' })
});

const classSet = new Set<string>();
vi.stubGlobal('Image', class MockImage {
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  set src(_val: string) {
    queueMicrotask(() => this.onerror?.());
  }
});
vi.stubGlobal('window', {
  matchMedia: () => ({ matches: false, addEventListener: vi.fn() }),
  addEventListener: vi.fn(),
  removeEventListener: vi.fn()
});
vi.stubGlobal('document', {
  documentElement: {
    dataset: {} as Record<string, string>,
    style: {
      colorScheme: '',
      setProperty: vi.fn(),
      removeProperty: vi.fn()
    },
    classList: {
      toggle: (name: string, force?: boolean) => {
        if (force === undefined) {
          if (classSet.has(name)) classSet.delete(name);
          else classSet.add(name);
        } else if (force) {
          classSet.add(name);
        } else {
          classSet.delete(name);
        }
      },
      add: (...names: string[]) => names.forEach((n) => classSet.add(n)),
      remove: (...names: string[]) => names.forEach((n) => classSet.delete(n))
    }
  },
  querySelector: () => null
});

const streamChatMock = vi.fn();
vi.mock('@/utils/cloudStream', () => ({
  streamChat: (...args: unknown[]) => streamChatMock(...args),
  cancelCloudStream: vi.fn(async () => ({ ok: true }))
}));

const {
  CHEER_SOURCE_OPTIONS,
  DEFAULT_CHEER_CUSTOM,
  DEFAULT_CHEER_SOURCE_MODE,
  WALLPAPER_CHEER_MAX_LINES,
  containsBase64ImageString,
  normalizeCheerSourceMode,
  pickCheerMessage,
  sanitizeWallpaperCheerPack
} = await import('@/utils/cheer');

const {
  buildWallpaperCheerPrompt,
  classifyVisionCheerError,
  generateWallpaperCheerLines,
  parseWallpaperCheerResponse
} = await import('@/utils/wallpaperCheer');

const {
  STORAGE_KEYS,
  exportBackup,
  getSettings,
  importBackup,
  initStorage,
  saveSettings
} = await import('@/utils/storage');

const { useSettingsStore } = await import('@/stores/settings');

const FAKE_DATA_URL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const FAKE_DATA_URL_2 = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';

function makeSamplePack(overrides?: Partial<WallpaperCheerPack>): WallpaperCheerPack {
  return {
    wallpaperId: 'wp_demo_001',
    wallpaperName: '壁纸 1',
    personaName: '芙宁娜',
    personaTone: '优雅傲娇 · 戏剧感',
    generatedAt: 1735600000000,
    model: 'gemini-2.5-flash',
    lines: [
      { id: 'l1', text: '哼，这波连击勉强配得上本水神的喝彩！', scene: 'combo' },
      { id: 'l2', text: '刷新纪录啦？快让我看看是谁这么耀眼！', scene: 'record' },
      { id: 'l3', text: '偶尔绊一下不算退场，深呼吸把这词拿下。', scene: 'stumble' },
      { id: 'l4', text: '连续打卡的戏份，我每天都在前排看着呢。', scene: 'streak' },
      { id: 'l5', text: '喝口水歇三十秒，下一幕继续惊艳全场！', scene: 'rest' }
    ],
    ...overrides
  };
}

function makeVisionCloudConfig(overrides?: Partial<AiConfig>): AiConfig {
  return {
    provider: 'cloud',
    network: true,
    apiKey: 'sk-test-vision-key-123456',
    apiBase: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    profiles: [],
    activeProfileId: '',
    guideAt: 0,
    decidedAt: 1000,
    ...overrides
  };
}

describe('wallpaperCheer 归一化、解析与 Base64 守卫', () => {
  it('normalizeCheerSourceMode 覆盖 3 档来源并对脏值回退默认', () => {
    expect(CHEER_SOURCE_OPTIONS.map((o) => o.value)).toEqual([
      'wallpaper_first',
      'mixed',
      'default_only'
    ]);
    expect(normalizeCheerSourceMode('wallpaper_first')).toBe('wallpaper_first');
    expect(normalizeCheerSourceMode('mixed')).toBe('mixed');
    expect(normalizeCheerSourceMode('default_only')).toBe('default_only');
    expect(normalizeCheerSourceMode('invalid')).toBe(DEFAULT_CHEER_SOURCE_MODE);
    expect(normalizeCheerSourceMode(null)).toBe(DEFAULT_CHEER_SOURCE_MODE);
  });

  it('sanitizeWallpaperCheerPack 强制剔除所有 Base64 图片字符串并去重截断', () => {
    const dirty = {
      wallpaperId: FAKE_DATA_URL,
      wallpaperName: `壁纸 ${FAKE_DATA_URL}`,
      personaName: `星河猫 ${FAKE_DATA_URL}`,
      personaTone: `温柔 ${FAKE_DATA_URL}`,
      generatedAt: 12345.9,
      model: `gpt-4o ${FAKE_DATA_URL}`,
      lines: [
        { id: 'a', text: `1. 第一句 ${FAKE_DATA_URL} 加油！`, scene: 'combo' },
        { id: 'b', text: '第一句 加油！', scene: 'combo' }, // 去重
        { id: 'c', text: FAKE_DATA_URL, scene: 'general' }, // 纯 Base64 清洗后为空应丢弃
        ...Array.from({ length: 30 }, (_, i) => ({
          id: `extra_${i}`,
          text: `第 ${i + 2} 条专属应援台词，继续冲刺考研英语二！`,
          scene: i % 2 === 0 ? 'general' : 'streak'
        }))
      ]
    };

    const clean = sanitizeWallpaperCheerPack(dirty);
    expect(clean).not.toBeNull();
    expect(clean!.wallpaperId).toBe('wp_custom');
    expect(clean!.personaName).toBe('星河猫');
    expect(clean!.lines.length).toBe(WALLPAPER_CHEER_MAX_LINES);
    expect(containsBase64ImageString(clean)).toBe(false);
    expect(JSON.stringify(clean)).not.toMatch(/data:image\//i);
  });

  it('parseWallpaperCheerResponse 兼容 <think>、markdown 围栏、别名字段与纯文本兜底', () => {
    const rawJson = `<think>先观察画中人物...</think>\n\`\`\`json\n${JSON.stringify({
      character: '星穹开拓者',
      tone: '热血吐槽 · 元气满满',
      cheers: [
        { text: '连对停不下来，这波开拓能量直接拉满！', scene: 'combo' },
        { text: '刷新纪录了！今天的状态简直像抽中五星！', scene: 'record' },
        { text: '错一题没关系，排完这颗雷考场稳稳拿分。', scene: 'stumble' },
        '坚持打卡的每一天都在向理想院校跃迁！',
        '站起来伸个懒腰喝口水，准备下一轮刷词！'
      ]
    })}\n\`\`\``;

    const pack = parseWallpaperCheerResponse(rawJson, {
      wallpaperId: 'wp_abc_123',
      wallpaperName: '壁纸 2',
      model: 'gemini-2.5-flash',
      generatedAt: 1735601111000
    });

    expect(pack.wallpaperId).toBe('wp_abc_123');
    expect(pack.personaName).toBe('星穹开拓者');
    expect(pack.personaTone).toBe('热血吐槽 · 元气满满');
    expect(pack.lines.length).toBe(5);
    expect(containsBase64ImageString(pack)).toBe(false);

    // 纯文本列表兜底解析
    const plainList = [
      '1. 今天的词感在线，继续连击别停下！',
      '2. 刷新纪录啦，考场上一定也能这样丝滑！',
      '3. 记错一题不亏，现在排雷就是考场得分！',
      '4. 连续打卡这么稳，上岸已经越来越近了！'
    ].join('\n');
    const fbPack = parseWallpaperCheerResponse(plainList, { wallpaperId: 'wp_fb' });
    expect(fbPack.lines.length).toBe(4);
    expect(fbPack.lines[0].scene).toBe('combo');
    expect(fbPack.lines[1].scene).toBe('record');
    expect(fbPack.lines[2].scene).toBe('stumble');
    expect(fbPack.lines[3].scene).toBe('streak');

    // 台词过少时抛错，防止垃圾响应覆盖旧词库
    expect(() => parseWallpaperCheerResponse('{"lines":["太短"]}', { wallpaperId: 'wp_x' })).toThrow();
  });

  it('buildWallpaperCheerPrompt 明确要求 15～20 条且禁止输出图片/Base64', () => {
    const prompt = buildWallpaperCheerPrompt('壁纸 3');
    expect(prompt.systemPrompt).toContain('15～20');
    expect(prompt.systemPrompt).toContain('JSON');
    expect(prompt.userPrompt).toContain('壁纸 3');
  });
});

describe('pickCheerMessage 壁纸专属 0 耗费轮播与来源切换', () => {
  it('wallpaper_first 优先轮播壁纸专属台词并携带 persona 标签，default_only 严格忽略壁纸库', () => {
    const pack = makeSamplePack();
    const wpMsg = pickCheerMessage(
      { kind: 'combo', combo: 10 },
      {
        cheerEnabled: true,
        cheerStyle: 'catgirl',
        cheerCustom: DEFAULT_CHEER_CUSTOM,
        cheerSourceMode: 'wallpaper_first',
        wallpaperCheer: pack
      },
      undefined,
      () => 0
    );
    expect(wpMsg).not.toBeNull();
    expect(wpMsg!.source).toBe('wallpaper');
    expect(wpMsg!.persona).toBe('芙宁娜');
    expect(pack.lines.map((l) => l.text)).toContain(wpMsg!.text);

    const defMsg = pickCheerMessage(
      { kind: 'combo', combo: 10 },
      {
        cheerEnabled: true,
        cheerStyle: 'coach',
        cheerCustom: DEFAULT_CHEER_CUSTOM,
        cheerSourceMode: 'default_only',
        wallpaperCheer: pack
      },
      undefined,
      () => 0
    );
    expect(defMsg).not.toBeNull();
    expect(defMsg!.source).toBe('default');
    expect(defMsg!.persona).toBeUndefined();
  });

  it('mixed 模式在壁纸专属与默认风格之间交替轮播', () => {
    const pack = makeSamplePack();
    const cfg = {
      cheerEnabled: true,
      cheerStyle: 'gentle' as const,
      cheerCustom: DEFAULT_CHEER_CUSTOM,
      cheerSourceMode: 'mixed' as const,
      wallpaperCheer: pack
    };
    const fromWp = pickCheerMessage({ kind: 'record' }, cfg, undefined, () => 0.1);
    const fromDef = pickCheerMessage({ kind: 'record' }, cfg, undefined, () => 0.9);
    expect(fromWp?.source).toBe('wallpaper');
    expect(fromDef?.source).toBe('default');
  });
});

describe('generateWallpaperCheerLines 容错与防偷跑守卫', () => {
  beforeEach(() => {
    bucket.clear();
    streamChatMock.mockReset();
    setActivePinia(createPinia());
  });

  it('无壁纸 / 未配云端 API / 仅本地纯文本模型 / 不支持识图模型均给出友好提示且不发起网络请求', async () => {
    const noWp = await generateWallpaperCheerLines({
      wallpaperDataUrl: '',
      wallpaperId: 'wp_empty',
      aiConfig: makeVisionCloudConfig()
    });
    expect(noWp.ok).toBe(false);
    expect(noWp.error).toContain('自定义壁纸');
    expect(streamChatMock).not.toHaveBeenCalled();

    const localOnly = await generateWallpaperCheerLines({
      wallpaperDataUrl: FAKE_DATA_URL,
      wallpaperId: 'wp_1',
      aiConfig: makeVisionCloudConfig({ provider: 'local', network: false, apiKey: '' })
    });
    expect(localOnly.ok).toBe(false);
    expect(localOnly.error).toContain('本地纯文本模型');
    expect(streamChatMock).not.toHaveBeenCalled();

    const textOnlyCloud = await generateWallpaperCheerLines({
      wallpaperDataUrl: FAKE_DATA_URL,
      wallpaperId: 'wp_1',
      aiConfig: makeVisionCloudConfig({ model: 'deepseek-reasoner' })
    });
    expect(textOnlyCloud.ok).toBe(false);
    expect(textOnlyCloud.error).toContain('纯文本');
    expect(streamChatMock).not.toHaveBeenCalled();

    expect(classifyVisionCheerError('HTTP 400: image_url is not supported')).toContain('不支持图片输入');
  });

  it('更换壁纸绝不静默调用 API；手动触发失败时绝不覆盖旧词库', async () => {
    const settings = useSettingsStore();
    settings.init();
    const oldPack = makeSamplePack({ personaName: '旧角色守卫' });
    settings.setWallpaperCheer(oldPack);

    // 换壁纸只设置引导提示 ID，严禁发起任何网络请求
    await settings.setBackgroundWarm(FAKE_DATA_URL_2);
    expect(streamChatMock).not.toHaveBeenCalled();
    expect(settings.wallpaperCheerPromptId).toBeTruthy();

    // 手动触发但未配置云端 API -> 返回友好错误且旧词库完好无损
    const failRes = await settings.generateWallpaperCheerFromCurrent();
    expect(failRes.ok).toBe(false);
    expect(settings.wallpaperCheer?.personaName).toBe('旧角色守卫');
    expect(settings.wallpaperCheer?.lines.length).toBe(oldPack.lines.length);
    expect(streamChatMock).not.toHaveBeenCalled();
  });

  it('手动触发 1 次识图成功写入纯文本缓存，且 localStorage settings 与 JSON 备份 0 Base64', async () => {
    streamChatMock.mockResolvedValueOnce({
      ok: true,
      text: JSON.stringify({
        personaName: '星河橘猫',
        personaTone: '暖萌督促 · 软乎乎',
        lines: Array.from({ length: 16 }, (_, idx) => ({
          text: `喵呜第 ${idx + 1} 句：把今天这组考研核心词啃下来就给你踩奶！`,
          scene: idx % 5 === 0 ? 'combo' : idx % 5 === 1 ? 'record' : idx % 5 === 2 ? 'stumble' : idx % 5 === 3 ? 'streak' : 'rest'
        }))
      })
    });

    const settings = useSettingsStore();
    settings.init();
    await settings.setBackgroundWarm(FAKE_DATA_URL);

    // 配置云端识图模型
    const { useLabStore } = await import('@/stores/lab');
    const lab = useLabStore();
    lab.init();
    lab.setNetwork(true);
    lab.saveCloud('sk-vision-ok-999999', 'https://api.openai.com/v1', 'gpt-4o-mini');

    const res = await settings.generateWallpaperCheerFromCurrent();
    expect(res.ok).toBe(true);
    expect(res.count).toBe(16);
    expect(res.personaName).toBe('星河橘猫');
    expect(streamChatMock).toHaveBeenCalledTimes(1);

    // 守卫断言：STORAGE_KEYS.settings 中严禁出现任何 Base64 图片
    const storedSettings = bucket.get(STORAGE_KEYS.settings);
    expect(containsBase64ImageString(storedSettings)).toBe(false);
    expect(JSON.stringify(storedSettings)).not.toMatch(/data:image\//i);

    // 删除单条台词
    const firstId = settings.wallpaperCheer!.lines[0].id;
    settings.removeWallpaperCheerLine(firstId);
    expect(settings.wallpaperCheer!.lines.length).toBe(15);

    // 导出 JSON 备份：0 Base64，且可完整往返恢复
    const exported = exportBackup();
    expect(exported).not.toMatch(/data:image\//i);

    bucket.clear();
    initStorage();
    importBackup(exported);
    const restored = getSettings();
    expect(restored.cheerSourceMode).toBe('wallpaper_first');
    expect(restored.wallpaperCheer?.personaName).toBe('星河橘猫');
    expect(restored.wallpaperCheer?.lines.length).toBe(15);

    // 旧版备份缺少 cheerSourceMode / wallpaperCheer 时完全向后兼容
    const legacy = JSON.parse(exported);
    delete legacy.data.settings.cheerSourceMode;
    delete legacy.data.settings.wallpaperCheer;
    saveSettings({
      ...getSettings(),
      cheerSourceMode: 'mixed',
      wallpaperCheer: makeSamplePack()
    });
    importBackup(JSON.stringify(legacy));
    const afterLegacy = getSettings();
    expect(afterLegacy.cheerSourceMode).toBe('mixed');
    expect(afterLegacy.wallpaperCheer?.personaName).toBe('芙宁娜');
  });
});
