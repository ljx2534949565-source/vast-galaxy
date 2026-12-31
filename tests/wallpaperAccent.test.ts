import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import {
  ACCENT_THEMES,
  WALLPAPER_ACCENT_THEME,
  accentCssVariables,
  accentThemePalette,
  applyAccentTheme,
  normalizeAccentTheme
} from '@/utils/accentTheme';
import {
  WALLPAPER_ACCENT_FALLBACK_SEED,
  buildWallpaperAccentTheme,
  contrastRatio,
  extractDominantColorFromPixels,
  hslToHex,
  resolveWallpaperAccent,
  rgbToHsl,
  sanitizeWallpaperAccentMap
} from '@/utils/wallpaperAccent';
import { containsBase64ImageString } from '@/utils/cheer';

const bucket = new Map<string, unknown>();
vi.stubGlobal('uni', {
  getStorageSync: (key: string) => (bucket.has(key) ? bucket.get(key) : ''),
  setStorageSync: (key: string, value: unknown) => void bucket.set(key, value),
  removeStorageSync: (key: string) => void bucket.delete(key),
  getSystemInfoSync: () => ({ theme: 'light' })
});

const styleProps = new Map<string, string>();
const classSet = new Set<string>();
const docDataset: Record<string, string> = {};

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
    dataset: docDataset,
    style: {
      colorScheme: '',
      setProperty: (k: string, v: string) => styleProps.set(k, v),
      removeProperty: (k: string) => styleProps.delete(k)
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

const {
  STORAGE_KEYS,
  exportBackup,
  getSettings,
  importBackup,
  initStorage
} = await import('@/utils/storage');
const { useSettingsStore } = await import('@/stores/settings');

const FAKE_WP_A = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const FAKE_WP_B = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';

function makeSolidPixels(r: number, g: number, b: number, count = 64 * 64, a = 255): Uint8ClampedArray {
  const arr = new Uint8ClampedArray(count * 4);
  for (let i = 0; i < count; i += 1) {
    arr[i * 4] = r;
    arr[i * 4 + 1] = g;
    arr[i * 4 + 2] = b;
    arr[i * 4 + 3] = a;
  }
  return arr;
}

function makeMixedPixels(blocks: Array<{ r: number; g: number; b: number; count: number }>): Uint8ClampedArray {
  const total = blocks.reduce((sum, item) => sum + item.count, 0);
  const arr = new Uint8ClampedArray(total * 4);
  let cursor = 0;
  for (const block of blocks) {
    for (let i = 0; i < block.count; i += 1) {
      arr[cursor * 4] = block.r;
      arr[cursor * 4 + 1] = block.g;
      arr[cursor * 4 + 2] = block.b;
      arr[cursor * 4 + 3] = 255;
      cursor += 1;
    }
  }
  return arr;
}

describe('wallpaperAccent 纯前端离线主色提取与灰白图兜底', () => {
  it('能从混合画面中过滤过暗/过亮/中性灰杂色，准确抽出主导高饱和色系', () => {
    // 70% 暗黑/纯白/中灰背景 + 25% 鲜明绯红主体 + 5% 蓝点缀 -> 必须选中绯红色系
    const mixedCrimson = makeMixedPixels([
      { r: 12, g: 14, b: 18, count: 1000 },     // 过暗阴影
      { r: 248, g: 249, b: 252, count: 1000 },  // 过亮高光
      { r: 132, g: 135, b: 138, count: 900 },   // 中性灰
      { r: 214, g: 52, b: 84, count: 1000 },    // 主体绯红
      { r: 44, g: 112, b: 214, count: 196 }     // 少量蓝点缀
    ]);
    const rec = extractDominantColorFromPixels(mixedCrimson, 64, 64, 1735600000000);
    expect(rec.fallback).toBe(false);
    expect(rec.seedHex).toMatch(/^#[0-9A-F]{6}$/);
    const [r, g, b] = [
      Number.parseInt(rec.seedHex.slice(1, 3), 16),
      Number.parseInt(rec.seedHex.slice(3, 5), 16),
      Number.parseInt(rec.seedHex.slice(5, 7), 16)
    ];
    const hsl = rgbToHsl(r, g, b);
    // 绯红位于 335°..15° 区间
    expect(hsl.h >= 330 || hsl.h <= 20).toBe(true);
    expect(hsl.s).toBeGreaterThanOrEqual(0.42);

    // 海洋青蓝图 -> 落在青蓝 185°..235° 区间
    const oceanPixels = makeSolidPixels(34, 146, 212);
    const oceanRec = extractDominantColorFromPixels(oceanPixels, 64, 64);
    expect(oceanRec.fallback).toBe(false);
    const oceanHsl = rgbToHsl(
      Number.parseInt(oceanRec.seedHex.slice(1, 3), 16),
      Number.parseInt(oceanRec.seedHex.slice(3, 5), 16),
      Number.parseInt(oceanRec.seedHex.slice(5, 7), 16)
    );
    expect(oceanHsl.h).toBeGreaterThanOrEqual(185);
    expect(oceanHsl.h).toBeLessThanOrEqual(225);
  });

  it('纯黑、纯白、黑白灰或极低饱和壁纸优雅回退默认星云紫，绝不抽出脏泥巴色', () => {
    const pureGray = makeSolidPixels(128, 128, 128);
    const bwMix = makeMixedPixels([
      { r: 10, g: 10, b: 10, count: 1800 },
      { r: 245, g: 245, b: 245, count: 1800 },
      { r: 118, g: 120, b: 122, count: 496 }
    ]);
    const paleNearWhite = makeSolidPixels(242, 238, 235);
    const transparent = makeSolidPixels(220, 40, 60, 100, 0);

    for (const sample of [pureGray, bwMix, paleNearWhite, transparent]) {
      const rec = extractDominantColorFromPixels(sample, 64, 64);
      expect(rec.fallback).toBe(true);
      expect(rec.seedHex).toBe(WALLPAPER_ACCENT_FALLBACK_SEED);
      const theme = buildWallpaperAccentTheme(rec);
      expect(theme.fallback).toBe(true);
      expect(theme.light.accent).toBe('#5D62D9');
      expect(theme.dark.accent).toBe('#9A9DF7');
    }
  });

  it('全色相浅/暗双模式对比度自动校准：浅色不发白、暗色不发脏、三色渐变互不重复', () => {
    const testHues = [0, 28, 56, 74, 118, 165, 195, 225, 265, 305, 338];
    for (const hue of testHues) {
      const seed = hslToHex(hue, 0.72, 0.52);
      const pair = buildWallpaperAccentTheme({ seedHex: seed, fallback: false });

      expect(pair.fallback).toBe(false);
      // 浅色与暗色必须独立校准，绝不直接沿用同一色值
      expect(pair.dark.accent).not.toBe(pair.light.accent);
      expect(pair.dark.contrast).not.toBe('#FFFFFF');

      // 三色渐变均具备独立色阶
      expect(new Set([pair.light.accent, pair.light.accent2, pair.light.accent3]).size).toBe(3);
      expect(new Set([pair.dark.accent, pair.dark.accent2, pair.dark.accent3]).size).toBe(3);

      // 浅色模式对比度守卫：按钮字对比度 >= 4.5，文字/图标 ink 在浅底 (#F4F7FC) >= 4.5
      expect(contrastRatio(pair.light.accent, pair.light.contrast)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(pair.light.ink ?? pair.light.accent, '#F4F7FC')).toBeGreaterThanOrEqual(4.5);

      // 暗色模式对比度守卫：主色在深底 (#111D2C) >= 6.0，按钮深色字在亮主色上 >= 6.0
      expect(contrastRatio(pair.dark.accent, '#111D2C')).toBeGreaterThanOrEqual(6.0);
      expect(contrastRatio(pair.dark.accent, pair.dark.contrast)).toBeGreaterThanOrEqual(6.0);
    }

    // 亮黄色域自动切换深字对比色 + 独立可读 ink，避免压成脏泥巴色
    const yellowPair = buildWallpaperAccentTheme({ seedHex: '#F4D03F', fallback: false });
    expect(yellowPair.light.contrast).not.toBe('#FFFFFF');
    expect(yellowPair.light.ink).toBeDefined();
    expect(yellowPair.light.ink).not.toBe(yellowPair.light.accent);
    expect(contrastRatio(yellowPair.light.accent, yellowPair.light.contrast)).toBeGreaterThanOrEqual(6.0);
    expect(contrastRatio(yellowPair.light.ink!, '#F4F7FC')).toBeGreaterThanOrEqual(4.5);
  });

  it('accentTheme 完整支持 wallpaper 模式与 12 项 CSS 变量体系对齐', () => {
    expect(ACCENT_THEMES).toHaveLength(12);
    expect(normalizeAccentTheme('wallpaper')).toBe(WALLPAPER_ACCENT_THEME);

    // 未传入壁纸取色时优雅回退默认星云紫
    expect(accentThemePalette('wallpaper', 'light').accent).toBe('#5D62D9');
    expect(accentThemePalette('wallpaper', 'dark').accent).toBe('#9A9DF7');

    // 传入提取配色后完整输出全部 12 个 CSS 变量
    const customPair = buildWallpaperAccentTheme('#D94E7A');
    const vars = accentCssVariables('wallpaper', 'light', customPair.light);
    const expectedKeys = [
      '--accent', '--accent-ink', '--accent-2', '--accent-3', '--accent-contrast',
      '--accent-rgb', '--accent-2-rgb', '--accent-3-rgb',
      '--accent-gradient', '--accent-gradient-soft', '--accent-track', '--glow'
    ];
    for (const key of expectedKeys) {
      expect(vars[key], `missing CSS variable ${key}`).toBeTruthy();
    }
    expect(vars['--accent']).toBe(customPair.light.accent);
    expect(vars['--accent-2']).toBe(customPair.light.accent2);
    expect(vars['--accent-3']).toBe(customPair.light.accent3);
    expect(vars['--accent-gradient']).toContain(customPair.light.accent);

    applyAccentTheme('wallpaper', 'dark', undefined, customPair.dark);
    expect(docDataset.accent).toBe('wallpaper');
    expect(styleProps.get('--accent')).toBe(customPair.dark.accent);
  });
});

describe('wallpaperAccent 持久化防线、备份往返与 Store 实时联动', () => {
  beforeEach(() => {
    bucket.clear();
    styleProps.clear();
    classSet.clear();
    delete docDataset.accent;
    setActivePinia(createPinia());
  });

  it('sanitizeWallpaperAccentMap 严禁 Base64 键与非法色值，仅保留轻量 HEX 字典', () => {
    const cleaned = sanitizeWallpaperAccentMap({
      [FAKE_WP_A]: { seedHex: '#E64A6F', updatedAt: 100 },
      wp_good_1: { seedHex: '#3b82f6', secondaryHex: '#60a5fa', updatedAt: 200 },
      wp_bad_hex: { seedHex: 'data:image/png;base64,AAA', updatedAt: 300 },
      wp_short: { seedHex: '#f80', updatedAt: 400 }
    });

    expect(Object.keys(cleaned).sort()).toEqual(['wp_good_1', 'wp_short']);
    expect(cleaned.wp_good_1.seedHex).toBe('#3B82F6');
    expect(cleaned.wp_good_1.secondaryHex).toBe('#60A5FA');
    expect(cleaned.wp_short.seedHex).toBe('#FF8800');
    expect(resolveWallpaperAccent(cleaned, 'wp_good_1')?.seedHex).toBe('#3B82F6');
    expect(resolveWallpaperAccent(cleaned, FAKE_WP_A)).toBeNull();
    expect(containsBase64ImageString(cleaned)).toBe(false);
  });

  it('选中「来自壁纸」后，切换历史壁纸、切深/浅色模式与停用壁纸均立即联动换色且 0 Base64 进备份', async () => {
    const settings = useSettingsStore();
    settings.init();

    // 1. 导入两张壁纸并写入各自的轻量提取色值
    await settings.setBackgroundWarm(FAKE_WP_A);
    const idA = settings.currentWallpaperMeta!.id;
    settings.setWallpaperAccentRecord(idA, { seedHex: '#E04868', secondaryHex: '#F08862', updatedAt: 1000 });

    await settings.setBackgroundWarm(FAKE_WP_B);
    const idB = settings.currentWallpaperMeta!.id;
    settings.setWallpaperAccentRecord(idB, { seedHex: '#18A085', secondaryHex: '#42C2B8', updatedAt: 2000 });

    // 2. 选中「来自壁纸」-> 立即应用当前壁纸 B（青绿系）浅色校准变量
    settings.setAccentTheme('wallpaper');
    const lightB = buildWallpaperAccentTheme(settings.wallpaperAccentMap[idB]).light;
    expect(docDataset.accent).toBe('wallpaper');
    expect(styleProps.get('--accent')).toBe(lightB.accent);
    expect(settings.activeAccentPalette.accent).toBe(lightB.accent);

    // 3. 切换到历史壁纸 A -> 立即切为壁纸 A（绯红系）浅色校准变量
    await settings.selectWallpaper(idA);
    const lightA = buildWallpaperAccentTheme(settings.wallpaperAccentMap[idA]).light;
    expect(styleProps.get('--accent')).toBe(lightA.accent);
    expect(lightA.accent).not.toBe(lightB.accent);

    // 4. 切换为深色模式 -> 立即切为壁纸 A 的暗色高亮校准变量
    settings.setThemeMode('dark');
    const darkA = buildWallpaperAccentTheme(settings.wallpaperAccentMap[idA]).dark;
    expect(styleProps.get('--accent')).toBe(darkA.accent);
    expect(darkA.accent).not.toBe(lightA.accent);

    // 5. 停用自定义壁纸 -> 优雅回退默认星云紫暗色，且不丢弃缓存
    settings.removeBackground();
    expect(styleProps.get('--accent')).toBe('#9A9DF7');
    expect(settings.wallpaperAccentMap[idA]?.seedHex).toBe('#E04868');

    // 6. 删除壁纸 A -> 同步清理壁纸 A 色值缓存，保留壁纸 B 色值缓存
    await settings.selectWallpaper(idB);
    await settings.deleteWallpaper(idA);
    expect(settings.wallpaperAccentMap[idA]).toBeUndefined();
    expect(settings.wallpaperAccentMap[idB]?.seedHex).toBe('#18A085');

    // 7. 持久化与 JSON 备份 0 Base64，导出导入完整往返
    const stored = bucket.get(STORAGE_KEYS.settings);
    expect(containsBase64ImageString(stored)).toBe(false);
    expect(JSON.stringify(stored)).not.toMatch(/data:image\//i);

    const exported = exportBackup();
    expect(exported).not.toMatch(/data:image\//i);
    bucket.clear();
    initStorage();
    importBackup(exported);
    const restored = getSettings();
    expect(restored.accent).toBe('wallpaper');
    expect(restored.wallpaperAccentMap[idA]).toBeUndefined();
    expect(restored.wallpaperAccentMap[idB]?.seedHex).toBe('#18A085');
  });
});
