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
  WALLPAPER_CHEER_MAX_LINES,
  containsBase64ImageString,
  pickCheerMessage,
  resolveWallpaperCheerPack,
  sanitizeWallpaperCheerMap,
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

describe('pickCheerMessage 壁纸专属 0 耗费轮播与无词库静默', () => {
  it('开启应援且已有壁纸词库时轮播专属台词并携带 persona；无壁纸词库时优雅静默不弹预设', () => {
    const pack = makeSamplePack();
    const wpMsg = pickCheerMessage(
      { kind: 'combo', combo: 10 },
      {
        cheerEnabled: true,
        wallpaperCheer: pack
      },
      undefined,
      () => 0
    );
    expect(wpMsg).not.toBeNull();
    expect(wpMsg!.source).toBe('wallpaper');
    expect(wpMsg!.persona).toBe('芙宁娜');
    expect(pack.lines.map((l) => l.text)).toContain(wpMsg!.text);

    const silentMsg = pickCheerMessage(
      { kind: 'combo', combo: 10 },
      {
        cheerEnabled: true,
        wallpaperCheer: null
      },
      undefined,
      () => 0
    );
    expect(silentMsg).toBeNull();
  });
});

describe('generateWallpaperCheerLines 容错、DeepSeek-Flash 识图放行与防偷跑守卫', () => {
  beforeEach(() => {
    bucket.clear();
    streamChatMock.mockReset();
    setActivePinia(createPinia());
  });

  it('无壁纸 / 未配云端 API / 仅本地纯文本模型 / 已知纯文本模型均给出友好提示且不发起网络请求', async () => {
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

  it('DeepSeek-Flash 多模态模型默认通过识图校验并可成功生成壁纸专属应援词', async () => {
    streamChatMock.mockResolvedValueOnce({
      ok: true,
      text: JSON.stringify({
        personaName: '星穹向导',
        personaTone: '轻快元气',
        lines: [
          { text: '连击停不下来，这一局手感拉满！', scene: 'combo' },
          { text: '新纪录达成，实力肉眼可见在涨！', scene: 'record' },
          { text: '小失误别在意，现在记住就赚了！', scene: 'stumble' },
          { text: '连续打卡稳稳推进，离上岸又近一步！', scene: 'streak' }
        ]
      })
    });

    const dsFlashRes = await generateWallpaperCheerLines({
      wallpaperDataUrl: FAKE_DATA_URL,
      wallpaperId: 'wp_ds_1',
      wallpaperName: '壁纸 1',
      aiConfig: makeVisionCloudConfig({
        apiBase: 'https://api.deepseek.com',
        model: 'deepseek-flash'
      })
    });
    expect(dsFlashRes.ok).toBe(true);
    expect(dsFlashRes.pack?.personaName).toBe('星穹向导');
    expect(dsFlashRes.pack?.lines.length).toBe(4);
    expect(streamChatMock).toHaveBeenCalledTimes(1);
  });

  it('sanitizeWallpaperCheerMap 按 wallpaperId 独立存储多份词库、拦截 Base64 键并自动迁移旧版单对象', () => {
    const legacy = makeSamplePack({ wallpaperId: 'wp_legacy_1', personaName: '旧单对象角色' });
    const pack2 = makeSamplePack({ wallpaperId: 'wp_two', personaName: '壁纸二号角色' });
    const map = sanitizeWallpaperCheerMap(
      {
        [FAKE_DATA_URL]: makeSamplePack({ personaName: '非法Base64键' }),
        wp_two: pack2,
        wp_empty: { wallpaperId: 'wp_empty', personaName: '空词库', generatedAt: 1, lines: [] }
      },
      legacy
    );

    expect(Object.keys(map).sort()).toEqual(['wp_legacy_1', 'wp_two']);
    expect(map.wp_legacy_1.personaName).toBe('旧单对象角色');
    expect(map.wp_two.personaName).toBe('壁纸二号角色');
    expect(resolveWallpaperCheerPack(map, 'wp_legacy_1')?.personaName).toBe('旧单对象角色');
    expect(resolveWallpaperCheerPack(map, 'wp_two')?.personaName).toBe('壁纸二号角色');
    expect(resolveWallpaperCheerPack(map, 'wp_unseen')).toBeNull();
    expect(containsBase64ImageString(map)).toBe(false);
    expect(JSON.stringify(map)).not.toMatch(/data:image\//i);
  });

  it('更换壁纸绝不静默调用 API；多张历史壁纸独立缓存自动跟随，失败与清空均互不误伤，删壁纸同步清理缓存', async () => {
    const settings = useSettingsStore();
    settings.init();

    // 1. 导入壁纸 A 并写入壁纸 A 专属词库
    await settings.setBackgroundWarm(FAKE_DATA_URL);
    const wpAId = settings.currentWallpaperMeta!.id;
    const packA = makeSamplePack({ wallpaperId: wpAId, personaName: '壁纸A守卫' });
    settings.setWallpaperCheer(packA);
    expect(settings.wallpaperCheer?.personaName).toBe('壁纸A守卫');
    expect(settings.cachedWallpaperCheerCount).toBe(1);

    // 2. 换到新壁纸 B：严禁静默调用 API；当前壁纸 B 暂无词库（展示定制按钮），但壁纸 A 词库完整保留！
    await settings.setBackgroundWarm(FAKE_DATA_URL_2);
    const wpBId = settings.currentWallpaperMeta!.id;
    expect(wpBId).not.toBe(wpAId);
    expect(streamChatMock).not.toHaveBeenCalled();
    expect(settings.wallpaperCheer).toBeNull();
    expect(settings.wallpaperCheerMap[wpAId]?.personaName).toBe('壁纸A守卫');

    // 3. 在壁纸 B 手动触发但未配置云端 API -> 失败不覆盖任何已有词库
    const failRes = await settings.generateWallpaperCheerFromCurrent();
    expect(failRes.ok).toBe(false);
    expect(settings.wallpaperCheerMap[wpAId]?.personaName).toBe('壁纸A守卫');
    expect(streamChatMock).not.toHaveBeenCalled();

    // 4. 为壁纸 B 写入专属词库 -> 两张壁纸独立共存
    const packB = makeSamplePack({ wallpaperId: wpBId, personaName: '壁纸B搭子' });
    settings.setWallpaperCheer(packB);
    expect(settings.wallpaperCheer?.personaName).toBe('壁纸B搭子');
    expect(settings.cachedWallpaperCheerCount).toBe(2);

    // 5. 在历史壁纸 A ↔ B 之间自由切换 -> 专属词库自动即时跟随，0 API 调用
    await settings.selectWallpaper(wpAId);
    expect(settings.wallpaperCheer?.personaName).toBe('壁纸A守卫');
    expect(settings.cheerConfig.wallpaperCheer?.personaName).toBe('壁纸A守卫');
    await settings.selectWallpaper(wpBId);
    expect(settings.wallpaperCheer?.personaName).toBe('壁纸B搭子');
    expect(settings.cheerConfig.wallpaperCheer?.personaName).toBe('壁纸B搭子');
    expect(streamChatMock).not.toHaveBeenCalled();

    // 6. 仅清空当前壁纸 B 的词库 -> 壁纸 A 缓存完好无损
    settings.clearWallpaperCheer();
    expect(settings.wallpaperCheer).toBeNull();
    expect(settings.wallpaperCheerMap[wpAId]?.personaName).toBe('壁纸A守卫');
    expect(settings.cachedWallpaperCheerCount).toBe(1);

    // 7. 再次给壁纸 B 写入词库后，删除历史壁纸 A -> 同步清理壁纸 A 缓存，不影响壁纸 B
    settings.setWallpaperCheer(packB);
    expect(settings.cachedWallpaperCheerCount).toBe(2);
    await settings.deleteWallpaper(wpAId);
    expect(settings.wallpaperCheerMap[wpAId]).toBeUndefined();
    expect(settings.wallpaperCheerMap[wpBId]?.personaName).toBe('壁纸B搭子');
    expect(settings.cachedWallpaperCheerCount).toBe(1);
  });

  it('手动触发 1 次识图成功写入多壁纸字典缓存，0 Base64，兼容老单对象 localStorage 与 JSON 备份往返', async () => {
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
    const wp1Id = settings.currentWallpaperMeta!.id;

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

    // 再为第二张壁纸写入独立词库，验证多份字典一起备份往返
    await settings.setBackgroundWarm(FAKE_DATA_URL_2);
    const wp2Id = settings.currentWallpaperMeta!.id;
    settings.setWallpaperCheer(makeSamplePack({ wallpaperId: wp2Id, personaName: '夜空星使' }));

    // 切回壁纸 1 删除单条台词，不影响壁纸 2
    await settings.selectWallpaper(wp1Id);
    const firstId = settings.wallpaperCheer!.lines[0].id;
    settings.removeWallpaperCheerLine(firstId);
    expect(settings.wallpaperCheer!.lines.length).toBe(15);
    expect(settings.wallpaperCheerMap[wp2Id]?.personaName).toBe('夜空星使');

    // 守卫断言：STORAGE_KEYS.settings 中严禁出现任何 Base64 图片
    const storedSettings = bucket.get(STORAGE_KEYS.settings);
    expect(containsBase64ImageString(storedSettings)).toBe(false);
    expect(JSON.stringify(storedSettings)).not.toMatch(/data:image\//i);

    // 导出 JSON 备份：0 Base64，包含完整多壁纸 wallpaperCheerMap，不含已砍掉的旧字段，可完整往返恢复
    const exported = exportBackup();
    expect(exported).not.toMatch(/data:image\//i);
    const parsedExport = JSON.parse(exported);
    expect('cheerStyle' in parsedExport.data.settings).toBe(false);
    expect('cheerCustom' in parsedExport.data.settings).toBe(false);
    expect('cheerSourceMode' in parsedExport.data.settings).toBe(false);
    expect(Object.keys(parsedExport.data.settings.wallpaperCheerMap).sort()).toEqual([wp1Id, wp2Id].sort());

    bucket.clear();
    initStorage();
    importBackup(exported);
    const restored = getSettings();
    expect(restored.wallpaperCheerMap[wp1Id]?.personaName).toBe('星河橘猫');
    expect(restored.wallpaperCheerMap[wp1Id]?.lines.length).toBe(15);
    expect(restored.wallpaperCheerMap[wp2Id]?.personaName).toBe('夜空星使');

    // 兼容旧版单对象备份（只有 wallpaperCheer、没有 wallpaperCheerMap）：自动迁移进 wallpaperCheerMap
    const legacySinglePackBackup = JSON.parse(exported);
    delete legacySinglePackBackup.data.settings.wallpaperCheerMap;
    legacySinglePackBackup.data.settings.wallpaperCheer = makeSamplePack({
      wallpaperId: 'wp_legacy_single',
      personaName: '单对象老备份角色'
    });
    importBackup(JSON.stringify(legacySinglePackBackup));
    const afterSingle = getSettings();
    expect(afterSingle.wallpaperCheerMap.wp_legacy_single?.personaName).toBe('单对象老备份角色');

    // 兼容更早不含 wallpaperCheer / wallpaperCheerMap 且带老字段的备份：无报错静默忽略并保留本机词库
    const legacyWithOldFields = JSON.parse(exported);
    legacyWithOldFields.data.settings.cheerStyle = 'catgirl';
    legacyWithOldFields.data.settings.cheerCustom = { combo: '旧台词', record: '', stumble: '', streak: '' };
    legacyWithOldFields.data.settings.cheerSourceMode = 'mixed';
    delete legacyWithOldFields.data.settings.wallpaperCheer;
    delete legacyWithOldFields.data.settings.wallpaperCheerMap;
    saveSettings({
      ...getSettings(),
      wallpaperCheer: makeSamplePack(),
      wallpaperCheerMap: { wp_demo_001: makeSamplePack() }
    });
    expect(() => importBackup(JSON.stringify(legacyWithOldFields))).not.toThrow();
    const afterLegacy = getSettings();
    expect('cheerStyle' in afterLegacy).toBe(false);
    expect('cheerCustom' in afterLegacy).toBe(false);
    expect('cheerSourceMode' in afterLegacy).toBe(false);
    expect(afterLegacy.wallpaperCheerMap.wp_demo_001?.personaName).toBe('芙宁娜');
  });
});
