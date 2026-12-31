import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import type { AiConfig } from '@/utils/ai';
import type { WallpaperCheerPack } from '@/utils/cheer';
import type { LoreCard } from '@/utils/examStudio';
import type { WebSearchConfig } from '@/utils/webSearch';

const ROOT = resolve(process.cwd());
const readSrc = (rel: string) => readFileSync(resolve(ROOT, rel), 'utf8');

const stripComments = (src: string) =>
  src
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');

function extractStaticTemplateClasses(sfc: string): string[] {
  const tplMatch = sfc.match(/<template>([\s\S]*?)<\/template>/);
  if (!tplMatch) return [];
  const tpl = tplMatch[1];
  const out = new Set<string>();
  const re = /\sclass="([^"]+)"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(tpl)) !== null) {
    for (const token of m[1].split(/\s+/)) {
      if (token.trim()) out.add(token.trim());
    }
  }
  return [...out];
}

function extractStyleDefinedClasses(sfc: string): Set<string> {
  const styles = [...sfc.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)]
    .map((m) => m[1])
    .join('\n');
  const out = new Set<string>();
  const re = /\.([a-zA-Z_-][a-zA-Z0-9_-]*)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(styles)) !== null) {
    out.add(m[1]);
  }
  return out;
}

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
  containsBase64ImageString,
  formatWallpaperFocusPosition,
  sanitizeWallpaperCheerPack,
  sanitizeWallpaperFaceFocus
} = await import('@/utils/cheer');

const {
  LANDSCAPE_UNSUPPORTED_MESSAGE,
  LandscapeWallpaperError,
  buildWallpaperCheerPrompt,
  generateWallpaperCheerLines,
  parseWallpaperCheerOutcome,
  parseWallpaperCheerResponse,
  resolveCharacterReference
} = await import('@/utils/wallpaperCheer');

const {
  STORAGE_KEYS,
  exportBackup,
  getSettings,
  importBackup,
  initStorage,
  saveLoreCards
} = await import('@/utils/storage');

const { useSettingsStore } = await import('@/stores/settings');
const { useLabStore } = await import('@/stores/lab');

const FAKE_WP_CHAR = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const FAKE_WP_LANDSCAPE = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';

function makeSamplePack(overrides?: Partial<WallpaperCheerPack>): WallpaperCheerPack {
  return {
    wallpaperId: 'wp_char_1',
    wallpaperName: '壁纸 1',
    personaName: '桑多涅',
    personaTone: '冷傲优雅 · 人偶工匠',
    generatedAt: 1735600000000,
    model: 'gpt-4o-mini',
    lines: [
      { id: 'l1', text: '哼，这组词连对得勉强算及格，继续下一组。', scene: 'combo' },
      { id: 'l2', text: '破纪录了？倒也没让我白费心神看着你。', scene: 'record' },
      { id: 'l3', text: '拌一下脚就慌了？把这词拆开记牢再走。', scene: 'stumble' },
      { id: 'l4', text: '连续打卡的发条上得不错，别给我松懈。', scene: 'streak' },
      { id: 'l5', text: '歇两分钟喝口茶，零件过热可不好使。', scene: 'rest' }
    ],
    ...overrides
  };
}

function makeCloudConfig(overrides?: Partial<AiConfig>): AiConfig {
  return {
    provider: 'cloud',
    network: true,
    apiKey: 'sk-test-a34b1-key-99999',
    apiBase: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    profiles: [],
    activeProfileId: '',
    guideAt: 0,
    decidedAt: 1000,
    ...overrides
  };
}

describe('Phase A3-4b-1 ①：风景壁纸 hasCharacter:false 拒识与不覆盖其他壁纸缓存', () => {
  beforeEach(() => {
    bucket.clear();
    streamChatMock.mockReset();
    setActivePinia(createPinia());
  });

  it('Prompt 明确约束 hasCharacter 布尔判定、禁止风景拟人化凑台词，并附带 faceFocus 要求', () => {
    const prompt = buildWallpaperCheerPrompt('山海日落');
    expect(prompt.systemPrompt).toContain('hasCharacter');
    expect(prompt.systemPrompt).toContain('严禁强行拟人化凑台词');
    expect(prompt.systemPrompt).toContain('faceFocus');
    expect(prompt.userPrompt).toContain('hasCharacter:false');
  });

  it('parseWallpaperCheerOutcome 与 parseWallpaperCheerResponse 严格拒识 hasCharacter:false（即使附带假台词）', () => {
    const landscapeJson = JSON.stringify({
      hasCharacter: false,
      personaName: '温柔的晚风',
      personaTone: '治愈风景',
      faceFocus: { x: 50, y: 50 },
      lines: [
        { text: '晚风吹过山谷，陪你背完今天这组词。', scene: 'general' },
        { text: '云海翻涌，坚持就是胜利。', scene: 'streak' },
        { text: '夕阳无限好，别忘了喝口水。', scene: 'rest' }
      ]
    });

    const outcome = parseWallpaperCheerOutcome(landscapeJson, { wallpaperId: 'wp_scenery' });
    expect(outcome.hasCharacter).toBe(false);
    expect(outcome.pack).toBeNull();
    expect(outcome.faceFocus).toBeNull();

    expect(() => parseWallpaperCheerResponse(landscapeJson, { wallpaperId: 'wp_scenery' })).toThrow(
      LandscapeWallpaperError
    );
    expect(() => parseWallpaperCheerResponse(landscapeJson, { wallpaperId: 'wp_scenery' })).toThrow(
      LANDSCAPE_UNSUPPORTED_MESSAGE
    );

    // 兼容蛇形别名 has_character: false 与字符串 "false"
    expect(
      parseWallpaperCheerOutcome('{"has_character":false,"lines":[]}', { wallpaperId: 'wp_s2' }).hasCharacter
    ).toBe(false);
    expect(
      parseWallpaperCheerOutcome('{"hasCharacter":"false","lines":[]}', { wallpaperId: 'wp_s3' }).hasCharacter
    ).toBe(false);
  });

  it('收到风景拒识时不保存虚假应援词，且绝不影响其他历史壁纸已缓存词库', async () => {
    const settings = useSettingsStore();
    settings.init();
    const lab = useLabStore();
    lab.init();
    lab.setNetwork(true);
    lab.saveCloud('sk-vision-ok-88888', 'https://api.openai.com/v1', 'gpt-4o-mini');

    // 先为人物壁纸 A 保存有效词库
    await settings.setBackgroundWarm(FAKE_WP_CHAR);
    const charWpId = settings.currentWallpaperMeta!.id;
    settings.setWallpaperCheer(makeSamplePack({ wallpaperId: charWpId, personaName: '芙宁娜' }));
    expect(settings.wallpaperCheerMap[charWpId]?.personaName).toBe('芙宁娜');

    // 切到风景壁纸 B 并显式触发识图 -> AI 返回 hasCharacter: false
    await settings.setBackgroundWarm(FAKE_WP_LANDSCAPE);
    const landscapeWpId = settings.currentWallpaperMeta!.id;
    streamChatMock.mockResolvedValueOnce({
      ok: true,
      text: JSON.stringify({
        hasCharacter: false,
        personaName: '',
        personaTone: '',
        faceFocus: null,
        lines: []
      })
    });

    const res = await settings.generateWallpaperCheerFromCurrent();
    expect(res.ok).toBe(false);
    expect(res.rejectedAsLandscape).toBe(true);
    expect(res.error).toBe('风景壁纸不支持这个功能');
    expect(settings.wallpaperCheerLandscapeRejectedId).toBe(landscapeWpId);
    // 风景壁纸 B 不落库虚假词库，人物壁纸 A 词库完好无损
    expect(settings.wallpaperCheerMap[landscapeWpId]).toBeUndefined();
    expect(settings.wallpaperCheer).toBeNull();
    expect(settings.wallpaperCheerMap[charWpId]?.personaName).toBe('芙宁娜');
    expect(settings.cachedWallpaperCheerCount).toBe(1);
  });
});

describe('Phase A3-4b-1 ②：手动指定角色名 Prompt 注入、设定卡/联网补全与 manualCharacterName 持久化', () => {
  beforeEach(() => {
    bucket.clear();
    streamChatMock.mockReset();
    setActivePinia(createPinia());
  });

  it('buildWallpaperCheerPrompt 注入手动角色名与设定参考，强制 hasCharacter:true 并支持纯文本模式', () => {
    const withImage = buildWallpaperCheerPrompt({
      wallpaperName: '壁纸 2',
      manualCharacterName: '原神 桑多涅',
      characterReference: '愚人众执行官第七席傀儡，优雅冷傲、偏爱精密机械与人偶。',
      hasImage: true
    });
    expect(withImage.systemPrompt).toContain('原神 桑多涅');
    expect(withImage.systemPrompt).toContain('愚人众执行官第七席傀儡');
    expect(withImage.systemPrompt).toContain('hasCharacter 必须为 true');
    expect(withImage.systemPrompt).toContain('faceFocus');
    expect(withImage.userPrompt).toContain('原神 桑多涅');

    const textOnly = buildWallpaperCheerPrompt({
      manualCharacterName: '桑多涅',
      hasImage: false
    });
    expect(textOnly.systemPrompt).toContain('纯文本模式');
    expect(textOnly.userPrompt).toContain('faceFocus 返回 null');
  });

  it('resolveCharacterReference 优先命中本地 LoreCard，未命中且开联网时发 1 次轻量检索，失败静默降级不阻塞', async () => {
    const cards: LoreCard[] = [
      {
        id: 'lore_1',
        keyword: '桑多涅',
        summary: '愚人众第七席执行官，热衷精密人偶与发条机械，语气温雅却带几分傲气。',
        source: 'manual',
        updatedAt: 1000
      }
    ];
    const fetcher = vi.fn();
    const wsCfg: WebSearchConfig = {
      networkEnabled: true,
      webSearchEnabled: true,
      provider: 'tavily',
      apiKey: 'tvly-test-key'
    };

    // 1. 优先命中本地设定卡（支持 "原神 桑多涅" 匹配 "桑多涅"），0 网络调用
    const localHit = await resolveCharacterReference({
      characterName: '原神 桑多涅',
      loreCards: cards,
      webSearchConfig: wsCfg,
      webSearchFetcher: fetcher
    });
    expect(localHit.source).toBe('lore_card');
    expect(localHit.summary).toContain('精密人偶');
    expect(fetcher).not.toHaveBeenCalled();

    // 2. 本地未命中且联网搜索开启 -> 发起 1 次轻量检索
    fetcher.mockResolvedValueOnce({
      status: 200,
      text: JSON.stringify({
        answer: '雷电将军性格威严冷静，口癖常提及永恒与雷霆。',
        results: []
      })
    });
    const webHit = await resolveCharacterReference({
      characterName: '雷电将军',
      loreCards: cards,
      webSearchConfig: wsCfg,
      webSearchFetcher: fetcher
    });
    expect(webHit.source).toBe('web_search');
    expect(webHit.summary).toContain('永恒');
    expect(fetcher).toHaveBeenCalledTimes(1);

    // 3. 联网异常时静默降级，绝不抛错阻塞
    fetcher.mockRejectedValueOnce(new Error('network down'));
    const failedWeb = await resolveCharacterReference({
      characterName: '未知新角色',
      loreCards: [],
      webSearchConfig: wsCfg,
      webSearchFetcher: fetcher
    });
    expect(failedWeb).toEqual({ summary: '', source: 'none' });
  });

  it('手动指定角色名支持纯文本模型直出，且持久化 manualCharacterName（0 Base64，兼容备份往返）', async () => {
    saveLoreCards([
      {
        id: 'lore_sandrone',
        keyword: '桑多涅',
        summary: '冷静傲气的机械人偶师，喜欢用发条与精密齿轮作比喻。',
        source: 'manual',
        updatedAt: 2000
      }
    ]);

    streamChatMock.mockResolvedValueOnce({
      ok: true,
      text: JSON.stringify({
        hasCharacter: true,
        personaName: '桑多涅',
        personaTone: '冷傲优雅 · 精密齿轮',
        faceFocus: null,
        lines: [
          { text: '连对五题？发条咬合得还算利落，继续保持。', scene: 'combo' },
          { text: '刷新纪录倒有点意思，看来这台齿轮没白调校。', scene: 'record' },
          { text: '卡壳一个词而已，拆解词根重新组装就是。', scene: 'stumble' },
          { text: '连续打卡的节奏很稳，别让我看到你生锈。', scene: 'streak' }
        ]
      })
    });

    // 纯文本云端模型（deepseek-reasoner）在手动指定角色名时照常允许生成（不附带图片）
    const textOnlyRes = await generateWallpaperCheerLines({
      wallpaperDataUrl: FAKE_WP_CHAR,
      wallpaperId: 'wp_manual_txt',
      wallpaperName: '壁纸 1',
      aiConfig: makeCloudConfig({ apiBase: 'https://api.deepseek.com', model: 'deepseek-reasoner' }),
      manualCharacterName: '原神 桑多涅'
    });
    expect(textOnlyRes.ok).toBe(true);
    expect(textOnlyRes.pack?.manualCharacterName).toBe('原神 桑多涅');
    expect(textOnlyRes.pack?.personaName).toBe('桑多涅');
    expect(streamChatMock).toHaveBeenCalledTimes(1);
    const [, messagesArg, systemPromptArg, , optionsArg] = streamChatMock.mock.calls[0];
    expect(systemPromptArg).toContain('原神 桑多涅');
    expect(systemPromptArg).toContain('发条与精密齿轮');
    expect(messagesArg[0].images).toBeUndefined();
    expect(optionsArg.visionEnabled).toBe(false);

    // 通过 Store 保存并验证 localStorage 与 JSON 备份往返（0 Base64）
    const settings = useSettingsStore();
    settings.init();
    await settings.setBackgroundWarm(FAKE_WP_CHAR);
    const activeId = settings.currentWallpaperMeta!.id;
    settings.setWallpaperCheer({ ...textOnlyRes.pack!, wallpaperId: activeId, faceFocus: { x: 46, y: 24 } });

    const stored = bucket.get(STORAGE_KEYS.settings);
    expect(containsBase64ImageString(stored)).toBe(false);
    expect(JSON.stringify(stored)).not.toMatch(/data:image\//i);

    const exported = exportBackup();
    expect(exported).not.toMatch(/data:image\//i);
    bucket.clear();
    initStorage();
    importBackup(exported);
    const restoredPack = getSettings().wallpaperCheerMap[activeId];
    expect(restoredPack?.manualCharacterName).toBe('原神 桑多涅');
    expect(restoredPack?.faceFocus).toEqual({ x: 46, y: 24 });
  });
});

describe('Phase A3-4b-1 ③：faceFocus 坐标解析、越界钳制与缺省 50% 50% 回退', () => {
  it('sanitizeWallpaperFaceFocus 与 formatWallpaperFocusPosition 严格数值校验并钳制到 [0, 100]', () => {
    expect(sanitizeWallpaperFaceFocus({ x: 48.26, y: 24.44 })).toEqual({ x: 48.3, y: 24.4 });
    expect(sanitizeWallpaperFaceFocus({ x: -18, y: 145 })).toEqual({ x: 0, y: 100 });
    expect(sanitizeWallpaperFaceFocus({ x: '32.5', y: '19' })).toEqual({ x: 32.5, y: 19 });
    expect(sanitizeWallpaperFaceFocus(null)).toBeNull();
    expect(sanitizeWallpaperFaceFocus(undefined)).toBeNull();
    expect(sanitizeWallpaperFaceFocus({ x: Number.NaN, y: 20 })).toBeNull();
    expect(sanitizeWallpaperFaceFocus({ x: Number.POSITIVE_INFINITY, y: 20 })).toBeNull();
    expect(sanitizeWallpaperFaceFocus({ x: 'abc', y: 20 })).toBeNull();
    expect(sanitizeWallpaperFaceFocus({ x: 50 })).toBeNull();

    expect(formatWallpaperFocusPosition({ x: 42.5, y: 22 })).toBe('42.5% 22%');
    expect(formatWallpaperFocusPosition({ x: -5, y: 120 })).toBe('0% 100%');
    expect(formatWallpaperFocusPosition(null)).toBe('50% 50%');
    expect(formatWallpaperFocusPosition(undefined)).toBe('50% 50%');
  });

  it('同一次识图解析 faceFocus（0 额外请求），旧缓存缺省 faceFocus 自动回退 50% 50%', () => {
    const raw = JSON.stringify({
      hasCharacter: true,
      personaName: '芙宁娜',
      personaTone: '舞台感',
      faceFocus: { x: 53.4, y: -12 },
      lines: [
        { text: '连击节奏极佳，台下掌声雷动！', scene: 'combo' },
        { text: '新纪录！这一幕值得写进戏剧史！', scene: 'record' },
        { text: '错一题不算什么，重新登台即可！', scene: 'stumble' }
      ]
    });
    const parsed = parseWallpaperCheerResponse(raw, { wallpaperId: 'wp_focus_1' });
    expect(parsed.faceFocus).toEqual({ x: 53.4, y: 0 });
    expect(formatWallpaperFocusPosition(parsed.faceFocus)).toBe('53.4% 0%');

    // 旧版存档无 faceFocus 字段 -> sanitize 正常通过且 UI 回退 50% 50%
    const legacyClean = sanitizeWallpaperCheerPack({
      wallpaperId: 'wp_legacy',
      personaName: '旧角色',
      generatedAt: 100,
      lines: [{ id: '1', text: '继续加油背完考研英语二！', scene: 'general' }]
    });
    expect(legacyClean?.faceFocus).toBeUndefined();
    expect(formatWallpaperFocusPosition(legacyClean?.faceFocus)).toBe('50% 50%');
  });
});

describe('Phase A3-4b-1 ④：工程红线、样式自包含与防回退契约守卫', () => {
  it('本轮所有新增/改动文件 0 v-html/innerHTML、0 非法 CSS 过渡、0 样式断联，且全屏壁纸保持默认居中', () => {
    const appVue = readSrc('src/App.vue');
    const globalClasses = extractStyleDefinedClasses(appVue);

    // 确认全屏壁纸保持默认铺满居中，绝不被 faceFocus 篡改
    expect(appVue).toContain('background-position: center center, center center;');

    const wpCard = readSrc('src/components/settings/SettingsWallpaperCard.vue');
    const accentCard = readSrc('src/components/settings/SettingsAccentCard.vue');
    const glassCard = readSrc('src/components/settings/SettingsGlassCard.vue');

    // 关键交互文案与就地交互守卫
    expect(wpCard).toContain('风景壁纸不支持这个功能');
    expect(wpCard).toContain('其实画里有人物？点此手动指定');
    expect(wpCard).toContain('认错了？手动指定角色');
    expect(wpCard).toContain('按此角色重新生成');
    expect(wpCard).toContain('objectPosition: currentPreviewFocusPosition');
    expect(wpCard).toContain('objectPosition: wallpaperFocusPosition(item.id)');
    expect(accentCard).toContain('来自壁纸');
    expect(accentCard).toContain('启用自定义壁纸后自动取色');
    expect(glassCard).toContain('settings.activeAccentPalette');

    // 组件样式自包含校验（0 样式断联）
    const sfcTargets = [
      'src/components/settings/SettingsWallpaperCard.vue',
      'src/components/settings/SettingsAccentCard.vue',
      'src/components/settings/SettingsGlassCard.vue'
    ];
    for (const rel of sfcTargets) {
      const sfc = readSrc(rel);
      const used = extractStaticTemplateClasses(sfc);
      const defined = extractStyleDefinedClasses(sfc);
      const missing = used.filter((cls) => !defined.has(cls) && !globalClasses.has(cls));
      expect(missing, `${rel} has undefined template CSS classes`).toEqual([]);
    }

    // 全部改动文件红线校验
    const allTouched = [
      'src/utils/cheer.ts',
      'src/utils/wallpaperCheer.ts',
      'src/utils/wallpaperAccent.ts',
      'src/utils/accentTheme.ts',
      'src/utils/storage/settingsStorage.ts',
      'src/utils/storage.ts',
      'src/stores/settings.ts',
      ...sfcTargets
    ];
    for (const rel of allTouched) {
      const clean = stripComments(readSrc(rel));
      expect(clean, `${rel} must not use v-html/innerHTML`).not.toMatch(/v-html|\.innerHTML/);
      expect(clean, `${rel} must not transition backdrop-filter/border-radius/filter`).not.toMatch(
        /transition\s*:[^;]*(?:backdrop-filter|border-radius|\bfilter\b)/i
      );
    }
  });
});
