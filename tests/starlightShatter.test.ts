import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { accentThemePalette } from '@/utils/accentTheme';
import { buildWallpaperAccentTheme, rgbToHsl } from '@/utils/wallpaperAccent';
import {
  AUTO_NEXT_REDUCED_MS,
  AUTO_NEXT_SHATTER_MS,
  DOM_SHATTER_MAX_DURATION_MS,
  DOM_SHATTER_MIN_DURATION_MS,
  DOM_SHATTER_STAGGER_STEP_MS,
  SHATTER_MAX_DPR,
  SHATTER_MAX_DURATION_MS,
  SHATTER_MAX_LIFE_MS,
  SHATTER_MAX_PARTICLES,
  SHATTER_MIN_LIFE_MS,
  SHATTER_MIN_PARTICLES,
  WALLPAPER_SAMPLE_GRID_SIZE,
  buildOptionBurstCssVars,
  buildWallpaperSampleGridFromPixels,
  clampDpr,
  clearWallpaperSampleGridCache,
  computeOptionBurstVectors,
  computeParticleBudget,
  createShatterParticles,
  resolveShatterPalette,
  sampleFallbackSurfaceColorAt,
  sampleWallpaperColorAt,
  stepShatterParticles,
  synthesizeFrostedShardMaterial,
  type RectLike,
  type RgbTuple,
  type WallpaperSampleGrid
} from '@/utils/starlightShatter';
import { useStarlightShatter, type ShatterCanvasLike } from '@/composables/useStarlightShatter';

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

function makeSeededRng(seed = 1337): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function makeOptionRects(count: number): RectLike[] {
  return Array.from({ length: count }, (_, idx) => ({
    left: 20,
    top: 320 + idx * 78,
    width: 350,
    height: 66
  }));
}

function parseRgbCss(css: string): RgbTuple {
  const m = /rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/i.exec(css);
  if (!m) throw new Error(`Expected rgb(...) string, got: ${css}`);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

function makeSolidGrid(rgb: RgbTuple, sourceWidth = 1080, sourceHeight = 2400): WallpaperSampleGrid {
  const size = WALLPAPER_SAMPLE_GRID_SIZE;
  const pixels = new Uint8ClampedArray(size * size * 4);
  for (let i = 0; i < size * size; i += 1) {
    pixels[i * 4] = rgb[0];
    pixels[i * 4 + 1] = rgb[1];
    pixels[i * 4 + 2] = rgb[2];
    pixels[i * 4 + 3] = 255;
  }
  return buildWallpaperSampleGridFromPixels({
    key: 'solid_wp',
    pixels,
    width: size,
    height: size,
    sourceWidth,
    sourceHeight
  })!;
}

/** 构造 64×64 象限色块壁纸网格（用于精确验证 background-size: cover 坐标映射） */
function makeQuadrantGrid(
  quads: { tl: RgbTuple; tr: RgbTuple; bl: RgbTuple; br: RgbTuple },
  sourceWidth = 64,
  sourceHeight = 64
): WallpaperSampleGrid {
  const size = WALLPAPER_SAMPLE_GRID_SIZE;
  const pixels = new Uint8ClampedArray(size * size * 4);
  const half = size / 2;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const rgb = y < half ? (x < half ? quads.tl : quads.tr) : x < half ? quads.bl : quads.br;
      const offset = (y * size + x) * 4;
      pixels[offset] = rgb[0];
      pixels[offset + 1] = rgb[1];
      pixels[offset + 2] = rgb[2];
      pixels[offset + 3] = 255;
    }
  }
  return buildWallpaperSampleGridFromPixels({
    key: 'quad_wp',
    pixels,
    width: size,
    height: size,
    sourceWidth,
    sourceHeight
  })!;
}

/** 构造三竖条壁纸（左 25% 红、中 50% 深蓝星空、右 25% 黄），验证横图铺满竖屏的居中裁切 */
function makeThreeBandLandscapeGrid(): WallpaperSampleGrid {
  const size = WALLPAPER_SAMPLE_GRID_SIZE;
  const pixels = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const rgb: RgbTuple = u < 0.25 ? [210, 40, 40] : u < 0.75 ? [16, 42, 112] : [220, 190, 40];
      const offset = (y * size + x) * 4;
      pixels[offset] = rgb[0];
      pixels[offset + 1] = rgb[1];
      pixels[offset + 2] = rgb[2];
      pixels[offset + 3] = 255;
    }
  }
  // 1920x1080 (16:9) 横图铺在 390x844 竖屏上时，左右各 37% 被 cover 裁切，全屏都应命中中间深蓝带
  return buildWallpaperSampleGridFromPixels({
    key: 'landscape_3band',
    pixels,
    width: size,
    height: size,
    sourceWidth: 1920,
    sourceHeight: 1080
  })!;
}

function createMockCanvas() {
  const ctx = {
    save: vi.fn(),
    restore: vi.fn(),
    setTransform: vi.fn(),
    clearRect: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    closePath: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    globalAlpha: 1,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1
  };
  const canvas: ShatterCanvasLike = {
    width: 0,
    height: 0,
    getContext: () => ctx as unknown as CanvasRenderingContext2D
  };
  return { canvas, ctx };
}

describe('Phase A3-4b-2 ①：选项迸飞向量舒展节奏（420–480ms、26–30ms 错峰、爆心扩散）', () => {
  it('正确项保持原位，上方干扰项向上掀飞、下方干扰项向下弹开，并带 26–30ms 阶梯错峰与 420–480ms 舒展时长', () => {
    const vectors = computeOptionBurstVectors(5, 2, false);
    expect(vectors).toHaveLength(5);

    expect(vectors[2]).toEqual({
      index: 2,
      relativeIndex: 0,
      tx: 0,
      ty: 0,
      rot: 0,
      scale: 1,
      delayMs: 0,
      durationMs: 0
    });

    expect(vectors[0].ty).toBeLessThan(0);
    expect(vectors[1].ty).toBeLessThan(0);
    expect(vectors[3].ty).toBeGreaterThan(0);
    expect(vectors[4].ty).toBeGreaterThan(0);

    expect(Math.sign(vectors[0].tx)).not.toBe(Math.sign(vectors[1].tx));
    expect(Math.sign(vectors[3].tx)).not.toBe(Math.sign(vectors[4].tx));

    expect(DOM_SHATTER_MIN_DURATION_MS).toBe(420);
    expect(DOM_SHATTER_MAX_DURATION_MS).toBe(480);
    for (const v of vectors.filter((item) => item.relativeIndex !== 0)) {
      expect(v.durationMs).toBeGreaterThanOrEqual(420);
      expect(v.durationMs).toBeLessThanOrEqual(480);
      expect(v.scale).toBeCloseTo(0.86, 4);
      expect(Math.abs(v.rot)).toBeGreaterThan(2);
      expect(Math.abs(v.rot)).toBeLessThan(12);
    }

    expect(DOM_SHATTER_STAGGER_STEP_MS).toBeGreaterThanOrEqual(26);
    expect(DOM_SHATTER_STAGGER_STEP_MS).toBeLessThanOrEqual(30);
    expect(vectors[0].delayMs - vectors[1].delayMs).toBe(DOM_SHATTER_STAGGER_STEP_MS);
    expect(vectors[4].delayMs - vectors[3].delayMs).toBe(DOM_SHATTER_STAGGER_STEP_MS);

    const vars = buildOptionBurstCssVars(vectors[0]);
    expect(vars['--sl-tx']).toMatch(/^-?\d+px$/);
    expect(vars['--sl-ty']).toMatch(/^-\d+px$/);
    expect(vars['--sl-rot']).toMatch(/^-?\d+(\.\d+)?deg$/);
    expect(vars['--sl-scale']).toBe('0.86');
    expect(vars['--sl-delay']).toBe(`${vectors[0].delayMs}ms`);
    expect(vars['--sl-dur']).toBe(`${vectors[0].durationMs}ms`);
  });

  it('爆心在首项或末项时全向合理排布，自动切题等待时间与动效舒展匹配（680–740ms / 低动效 300ms）', () => {
    const topEpicenter = computeOptionBurstVectors(4, 0, false);
    expect(topEpicenter[0].relativeIndex).toBe(0);
    expect(topEpicenter.slice(1).every((v) => v.ty > 0)).toBe(true);

    const bottomEpicenter = computeOptionBurstVectors(4, 3, false);
    expect(bottomEpicenter[3].relativeIndex).toBe(0);
    expect(bottomEpicenter.slice(0, 3).every((v) => v.ty < 0)).toBe(true);

    expect(computeOptionBurstVectors(0, 0, false)).toEqual([]);

    expect(AUTO_NEXT_SHATTER_MS).toBeGreaterThanOrEqual(680);
    expect(AUTO_NEXT_SHATTER_MS).toBeLessThanOrEqual(740);
    expect(AUTO_NEXT_REDUCED_MS).toBe(300);

    const normalEngine = useStarlightShatter({
      getAccentPalette: () => accentThemePalette('violet', 'dark'),
      runtime: { prefersReducedMotion: () => false }
    });
    expect(normalEngine.getAutoNextDelayMs()).toBe(AUTO_NEXT_SHATTER_MS);

    const reducedEngine = useStarlightShatter({
      getAccentPalette: () => accentThemePalette('violet', 'dark'),
      runtime: { prefersReducedMotion: () => true }
    });
    expect(reducedEngine.getAutoNextDelayMs()).toBe(AUTO_NEXT_REDUCED_MS);
  });
});

describe('Phase A3-4b-2 ②：按位置从壁纸 O(1) 取色、半透明毛玻璃材质与无壁纸底色回退', () => {
  it('sampleWallpaperColorAt 精确还原四象限坐标与 background-size: cover 居中裁切', () => {
    const quad = makeQuadrantGrid(
      {
        tl: [14, 34, 96],
        tr: [180, 118, 64],
        bl: [26, 22, 82],
        br: [24, 98, 134]
      },
      64,
      64
    );

    // 1:1 视口完整命中四象限
    expect(sampleWallpaperColorAt(quad, 40, 40, 400, 400)).toEqual([14, 34, 96]);
    expect(sampleWallpaperColorAt(quad, 360, 40, 400, 400)).toEqual([180, 118, 64]);
    expect(sampleWallpaperColorAt(quad, 40, 360, 400, 400)).toEqual([26, 22, 82]);
    expect(sampleWallpaperColorAt(quad, 360, 360, 400, 400)).toEqual([24, 98, 134]);

    // 16:9 横屏壁纸按 cover 铺满 390×844 竖屏：左右边缘红/黄带被裁掉，屏幕左右边界都只取到居中深蓝星空带
    const landscape3Band = makeThreeBandLandscapeGrid();
    expect(sampleWallpaperColorAt(landscape3Band, 10, 420, 390, 844)).toEqual([16, 42, 112]);
    expect(sampleWallpaperColorAt(landscape3Band, 195, 420, 390, 844)).toEqual([16, 42, 112]);
    expect(sampleWallpaperColorAt(landscape3Band, 380, 420, 390, 844)).toEqual([16, 42, 112]);

    // 极端越界坐标与非法值安全钳制不越界
    expect(sampleWallpaperColorAt(quad, -120, -40, 400, 400)).toEqual([14, 34, 96]);
    expect(sampleWallpaperColorAt(quad, 9999, 9999, 400, 400)).toEqual([24, 98, 134]);
  });

  it('深蓝星空壁纸下碎晶按坐标就地取色呈半透明毛玻璃态（alpha 0.38–0.68），无突兀薄荷绿/粉紫彩纸块', () => {
    const starryBlueGrid = makeSolidGrid([18, 42, 104], 1080, 2400);
    const palette = resolveShatterPalette(accentThemePalette('rose', 'dark'), {
      isDarkSurface: true,
      glassOff: false
    });
    const rects = makeOptionRects(5);
    const particles = createShatterParticles({
      distractorRects: rects.slice(1).map((rect, idx) => ({ rect, delayMs: idx * 28, relativeIndex: idx + 1 })),
      epicenterRect: rects[0],
      palette,
      wallpaperGrid: starryBlueGrid,
      viewport: { width: 390, height: 844 },
      rng: makeSeededRng(2026)
    });

    const shards = particles.filter((p) => p.kind === 'shard');
    const sparks = particles.filter((p) => p.kind === 'spark');
    expect(shards.length).toBeGreaterThanOrEqual(20);
    expect(sparks.length).toBeGreaterThanOrEqual(8);

    // 所有碎晶均为半透明毛玻璃（0.38–0.68）、带更亮的冰透白棱边、色相忠实贴合深蓝星空（hue 落在蓝色域 200°–250°）
    for (const s of shards) {
      expect(s.baseAlpha).toBeGreaterThanOrEqual(0.38);
      expect(s.baseAlpha).toBeLessThanOrEqual(0.68);
      expect(s.edgeAlpha).toBeGreaterThan(s.baseAlpha);
      const [r, g, b] = parseRgbCss(s.color);
      const hsl = rgbToHsl(r, g, b);
      // 绝不混入高饱和粉红/薄荷绿彩纸色
      expect(hsl.h).toBeGreaterThanOrEqual(195);
      expect(hsl.h).toBeLessThanOrEqual(255);
      expect(hsl.s).toBeLessThanOrEqual(0.64);
      expect(s.lifeMs).toBeGreaterThanOrEqual(SHATTER_MIN_LIFE_MS);
      expect(s.lifeMs).toBeLessThanOrEqual(SHATTER_MAX_LIFE_MS);
    }

    // 少量星尘微粒仅使用冰白与柔和微光金
    for (const sp of sparks) {
      expect([palette.sparkIce, palette.sparkStarlight]).toContain(sp.color);
    }
  });

  it('无自定义壁纸（wallpaperGrid=null）时自动回退采样页面底色与主题柔色渐变，浅/暗/关闭玻璃均自然通透', () => {
    clearWallpaperSampleGridCache();
    const wpTheme = buildWallpaperAccentTheme({ seedHex: '#5D62D9', secondaryHex: '#8E72DB', fallback: false });

    const lightPalette = resolveShatterPalette(wpTheme.light, { isDarkSurface: false, glassOff: false });
    const lightSolidPalette = resolveShatterPalette(wpTheme.light, { isDarkSurface: false, glassOff: true });
    const darkPalette = resolveShatterPalette(wpTheme.dark, { isDarkSurface: true, glassOff: false });

    for (const palette of [lightPalette, lightSolidPalette, darkPalette]) {
      const topLeft = sampleFallbackSurfaceColorAt(40, 120, 390, 844, palette);
      const bottomRight = sampleFallbackSurfaceColorAt(340, 720, 390, 844, palette);
      for (const ch of [...topLeft, ...bottomRight]) {
        expect(Number.isFinite(ch)).toBe(true);
        expect(ch).toBeGreaterThanOrEqual(0);
        expect(ch).toBeLessThanOrEqual(255);
      }

      const mat = synthesizeFrostedShardMaterial(topLeft, {
        isDarkSurface: palette.isDarkSurface,
        glassOff: palette.glassOff
      });
      expect(mat.baseAlpha).toBeGreaterThanOrEqual(0.38);
      expect(mat.baseAlpha).toBeLessThanOrEqual(0.68);
      expect(mat.edgeAlpha).toBeGreaterThan(mat.baseAlpha);

      const rects = makeOptionRects(4);
      const particles = createShatterParticles({
        distractorRects: rects.slice(1).map((rect, idx) => ({ rect, delayMs: idx * 28, relativeIndex: idx + 1 })),
        epicenterRect: rects[0],
        palette,
        wallpaperGrid: null,
        viewport: { width: 390, height: 844 },
        rng: makeSeededRng(77)
      });
      expect(particles.length).toBeGreaterThanOrEqual(SHATTER_MIN_PARTICLES);
      expect(particles.length).toBeLessThanOrEqual(SHATTER_MAX_PARTICLES);
      const shards = particles.filter((p) => p.kind === 'shard');
      expect(shards.every((s) => s.baseAlpha >= 0.38 && s.baseAlpha <= 0.68)).toBe(true);
    }
  });
});

describe('Phase A3-4b-2 ③：粒子上限守卫、DPR 钳制、一次性布局读取、rAF 取消与低动效降级', () => {
  it('单次粒子总数落在 28–44 甜点区间且绝不突破 44，寿命 580–680ms 步进后自然清空，DPR 钳制 <= 2', () => {
    expect(computeParticleBudget(3)).toBeGreaterThanOrEqual(SHATTER_MIN_PARTICLES);
    expect(computeParticleBudget(3)).toBeLessThanOrEqual(SHATTER_MAX_PARTICLES);
    expect(computeParticleBudget(4)).toBeGreaterThanOrEqual(SHATTER_MIN_PARTICLES);
    expect(computeParticleBudget(4)).toBeLessThanOrEqual(SHATTER_MAX_PARTICLES);
    expect(computeParticleBudget(20)).toBe(SHATTER_MAX_PARTICLES);
    expect(computeParticleBudget(20, 999)).toBe(SHATTER_MAX_PARTICLES);
    expect(computeParticleBudget(4, 30)).toBe(30);
    expect(computeParticleBudget(0)).toBe(0);

    expect(clampDpr(1)).toBe(1);
    expect(clampDpr(1.5)).toBe(1.5);
    expect(clampDpr(2)).toBe(2);
    expect(clampDpr(3)).toBe(SHATTER_MAX_DPR);
    expect(clampDpr(4.25)).toBe(SHATTER_MAX_DPR);
    expect(clampDpr(0)).toBe(1);
    expect(clampDpr(Number.NaN)).toBe(1);

    const palette = resolveShatterPalette(accentThemePalette('ocean', 'dark'), {
      isDarkSurface: true,
      glassOff: false
    });
    const extreme = createShatterParticles({
      distractorRects: makeOptionRects(12).map((rect, idx) => ({ rect, delayMs: 0, relativeIndex: idx + 1 })),
      epicenterRect: makeOptionRects(1)[0],
      palette,
      maxParticles: 500,
      rng: makeSeededRng(7)
    });
    expect(extreme.length).toBeLessThanOrEqual(SHATTER_MAX_PARTICLES);
    expect(extreme.every((p) => p.delayMs + p.lifeMs <= SHATTER_MAX_DURATION_MS)).toBe(true);

    let current = extreme;
    for (let step = 0; step < 60; step += 1) {
      const res = stepShatterParticles(current, 16);
      current = res.active;
      if (!res.hasAlive) break;
    }
    expect(current).toHaveLength(0);
  });

  it('一次性批量读取 getBoundingClientRect()（rAF 内 0 读布局），寿命结束后自动停帧清空', () => {
    let nowMs = 1000;
    let nextRafId = 1;
    const rafQueue = new Map<number, FrameRequestCallback>();
    const cancelSpy = vi.fn((id: number) => {
      rafQueue.delete(id);
    });
    const rafSpy = vi.fn((cb: FrameRequestCallback) => {
      const id = nextRafId++;
      rafQueue.set(id, cb);
      return id;
    });

    const { canvas, ctx } = createMockCanvas();
    const shatter = useStarlightShatter({
      getAccentPalette: () => accentThemePalette('ocean', 'dark'),
      runtime: {
        requestAnimationFrame: rafSpy,
        cancelAnimationFrame: cancelSpy,
        now: () => nowMs,
        prefersReducedMotion: () => false,
        getDevicePixelRatio: () => 3,
        getViewportSize: () => ({ width: 390, height: 844 }),
        readSurfaceContext: () => ({ isDarkSurface: true, glassOff: false }),
        getWallpaperGrid: () => makeSolidGrid([20, 48, 110]),
        rng: makeSeededRng(99)
      }
    });
    shatter.attachCanvas(canvas);

    const rects = makeOptionRects(5);
    const rectSpies = rects.map((rect) => ({ getBoundingClientRect: vi.fn(() => rect) }));

    shatter.triggerShatter({
      optionCount: 5,
      correctIndex: 1,
      optionElements: rectSpies
    });

    expect(canvas.width).toBe(780);
    expect(canvas.height).toBe(1688);
    expect(shatter.shattering.value).toBe(true);
    expect(shatter.isRunning()).toBe(true);
    for (const spy of rectSpies) {
      expect(spy.getBoundingClientRect).toHaveBeenCalledTimes(1);
    }

    let frames = 0;
    while (rafQueue.size > 0 && frames < 70) {
      frames += 1;
      nowMs += 16;
      const entries = [...rafQueue.entries()];
      rafQueue.clear();
      for (const [, cb] of entries) cb(nowMs);
    }

    expect(frames).toBeGreaterThan(34);
    expect(frames).toBeLessThan(65);
    expect(shatter.isRunning()).toBe(false);
    expect(shatter.getActiveParticleCount()).toBe(0);
    expect(ctx.clearRect).toHaveBeenCalled();

    for (const spy of rectSpies) {
      expect(spy.getBoundingClientRect).toHaveBeenCalledTimes(1);
    }
  });

  it('极速连点或手动切题/卸载时立即 cancelAnimationFrame、清空画布并彻底重置状态', () => {
    let nowMs = 500;
    let nextRafId = 10;
    const rafQueue = new Map<number, FrameRequestCallback>();
    const cancelSpy = vi.fn((id: number) => {
      rafQueue.delete(id);
    });
    const rafSpy = vi.fn((cb: FrameRequestCallback) => {
      const id = nextRafId++;
      rafQueue.set(id, cb);
      return id;
    });

    const { canvas, ctx } = createMockCanvas();
    const shatter = useStarlightShatter({
      getAccentPalette: () => accentThemePalette('violet', 'light'),
      runtime: {
        requestAnimationFrame: rafSpy,
        cancelAnimationFrame: cancelSpy,
        now: () => nowMs,
        prefersReducedMotion: () => false,
        getDevicePixelRatio: () => 2,
        getViewportSize: () => ({ width: 400, height: 800 }),
        readSurfaceContext: () => ({ isDarkSurface: false, glassOff: false }),
        getWallpaperGrid: () => null,
        rng: makeSeededRng(123)
      }
    });
    shatter.attachCanvas(canvas);

    shatter.triggerShatter({
      optionCount: 4,
      correctIndex: 2,
      optionRects: makeOptionRects(4)
    });
    expect(shatter.isRunning()).toBe(true);

    nowMs += 32;
    shatter.triggerShatter({
      optionCount: 4,
      correctIndex: 0,
      optionRects: makeOptionRects(4)
    });
    expect(cancelSpy).toHaveBeenCalledWith(10);
    expect(shatter.correctIndex.value).toBe(0);

    ctx.clearRect.mockClear();
    shatter.resetShatter();
    expect(cancelSpy).toHaveBeenCalledWith(11);
    expect(ctx.clearRect).toHaveBeenCalledTimes(1);
    expect(shatter.isRunning()).toBe(false);
    expect(shatter.shattering.value).toBe(false);
    expect(shatter.correctIndex.value).toBe(-1);
    expect(shatter.burstVectors.value).toEqual([]);
    expect(shatter.getActiveParticleCount()).toBe(0);
    expect(rafQueue.size).toBe(0);
  });

  it('prefers-reduced-motion: reduce 自动退化为零位移柔和淡出、0 粒子、0 rAF', () => {
    const vectors = computeOptionBurstVectors(5, 2, true);
    for (const v of vectors) {
      expect(v.tx).toBe(0);
      expect(v.ty).toBe(0);
      expect(v.rot).toBe(0);
      expect(v.scale).toBe(1);
      expect(v.delayMs).toBe(0);
    }

    const palette = resolveShatterPalette(accentThemePalette('forest', 'light'), {
      isDarkSurface: false,
      glassOff: false
    });
    expect(
      createShatterParticles({
        distractorRects: makeOptionRects(4).map((rect, idx) => ({ rect, delayMs: 0, relativeIndex: idx + 1 })),
        epicenterRect: makeOptionRects(1)[0],
        palette,
        reducedMotion: true
      })
    ).toEqual([]);

    const rafSpy = vi.fn(() => 1);
    const rectSpy = vi.fn(() => makeOptionRects(1)[0]);
    const { canvas } = createMockCanvas();
    const shatter = useStarlightShatter({
      getAccentPalette: () => accentThemePalette('forest', 'light'),
      runtime: {
        requestAnimationFrame: rafSpy,
        prefersReducedMotion: () => true,
        getViewportSize: () => ({ width: 390, height: 844 })
      }
    });
    shatter.attachCanvas(canvas);

    shatter.triggerShatter({
      optionCount: 4,
      correctIndex: 1,
      optionElements: Array.from({ length: 4 }, () => ({ getBoundingClientRect: rectSpy }))
    });

    expect(shatter.shattering.value).toBe(true);
    expect(shatter.reducedMotionActive.value).toBe(true);
    expect(shatter.isRunning()).toBe(false);
    expect(shatter.getActiveParticleCount()).toBe(0);
    expect(rafSpy).not.toHaveBeenCalled();
    expect(rectSpy).not.toHaveBeenCalled();
  });
});

describe('Phase A3-4b-2 ④：全场景接入、工程红线、0 持久化与 uni-app 样式自包含守卫', () => {
  it('study.vue 与 quiz.vue 接入壁纸同步、匹配舒展自动切题时长，并彻底清除老版 powder 残留', () => {
    const studySfc = readSrc('src/pages/study/study.vue');
    const quizSfc = readSrc('src/pages/quiz/quiz.vue');
    const optListSfc = readSrc('src/components/StarlightOptionList.vue');

    expect(optListSfc).toContain('cubic-bezier(0.16, 1, 0.3, 1)');

    for (const [name, sfc] of [
      ['study.vue', studySfc],
      ['quiz.vue', quizSfc]
    ] as const) {
      expect(sfc, `${name} must mount StarlightShatterOverlay`).toContain('StarlightShatterOverlay');
      expect(sfc, `${name} must mount StarlightOptionList`).toContain('StarlightOptionList');
      expect(sfc, `${name} must wire useStarlightShatter`).toContain('useStarlightShatter');
      expect(sfc, `${name} must sync wallpaper sample grid`).toContain('syncWallpaperSampleGrid');
      expect(sfc, `${name} must use shatter.getAutoNextDelayMs`).toContain('getAutoNextDelayMs');
      expect(sfc, `${name} must call shatter.triggerShatter`).toContain('shatter.triggerShatter');
      expect(sfc, `${name} must call shatter.resetShatter`).toContain('shatter.resetShatter');
      expect(sfc, `${name} must remove powder-burst`).not.toContain('powder-burst');
      expect(sfc, `${name} must remove powder-collapse`).not.toContain('powder-collapse');
      expect(sfc, `${name} must remove dust-fly`).not.toContain('dust-fly');
      expect(sfc, `${name} must remove is-powdered`).not.toContain('is-powdered');
      expect(sfc, `${name} must remove collapseTimer`).not.toContain('collapseTimer');
    }

    for (const mode of ['review', 'new', 'mistakes', 'nemesis', 'confusables', 'rare', 'emergency', 'favorites', 'custom']) {
      expect(studySfc).toContain(`'${mode}'`);
    }
  });

  it('0 v-html/innerHTML、0 localStorage 写入、0 shadowBlur、0 非法 CSS 过渡/关键帧、0 样式断联', () => {
    const appVue = readSrc('src/App.vue');
    const globalClasses = extractStyleDefinedClasses(appVue);

    const sfcTargets = [
      'src/components/StarlightShatterOverlay.vue',
      'src/components/StarlightOptionList.vue',
      'src/pages/study/study.vue',
      'src/pages/quiz/quiz.vue'
    ];

    for (const rel of sfcTargets) {
      const sfc = readSrc(rel);
      const used = extractStaticTemplateClasses(sfc);
      const defined = extractStyleDefinedClasses(sfc);
      const missing = used.filter((cls) => !defined.has(cls) && !globalClasses.has(cls));
      expect(missing, `${rel} has undefined template CSS classes`).toEqual([]);
    }

    const optListSfc = readSrc('src/components/StarlightOptionList.vue');
    const nonScopedCss = [...optListSfc.matchAll(/<style>([\s\S]*?)<\/style>/g)]
      .map((m) => m[1])
      .join('\n');
    expect(nonScopedCss).toContain('html[data-theme="dark"] .sl-opt-');
    expect(nonScopedCss).toContain('html.has-photo.photo-dark .sl-opt-');
    expect(nonScopedCss).toContain('html.glass-liquid .sl-opt-');
    expect(nonScopedCss).toContain('html.glass-off .sl-opt-');

    const engineFiles = [
      'src/utils/starlightShatter.ts',
      'src/composables/useStarlightShatter.ts'
    ];
    for (const rel of engineFiles) {
      const clean = stripComments(readSrc(rel));
      expect(clean, `${rel} must never write to localStorage/uni storage`).not.toMatch(
        /localStorage|setStorageSync|setStorage/
      );
      expect(clean, `${rel} must not use shadowBlur`).not.toMatch(/shadowBlur/);
    }

    const bannedTransitionRe =
      /transition\s*:[^;]*(?:backdrop-filter|border-radius|\bfilter\b|box-shadow|\bwidth\b|\bheight\b|\bmargin\b|\bgap\b)/i;

    for (const rel of [...engineFiles, ...sfcTargets]) {
      const clean = stripComments(readSrc(rel));
      expect(clean, `${rel} must not use v-html/innerHTML`).not.toMatch(/v-html|\.innerHTML/);
      expect(clean, `${rel} must not transition banned properties`).not.toMatch(bannedTransitionRe);

      const keyframes = [...clean.matchAll(/@keyframes\s+[a-zA-Z0-9_-]+\s*\{([\s\S]*?)\}\s*\}/g)];
      for (const kf of keyframes) {
        expect(kf[1], `${rel} @keyframes must use GPU transform/opacity only`).not.toMatch(
          /(?:backdrop-filter|border-radius|\bfilter\b|box-shadow|\bwidth\b|\bmax-height\b|\bmin-height\b|\bheight\b|\bmargin\b|\bpadding\b|\bborder-width\b)/i
        );
      }
    }
  });
});
