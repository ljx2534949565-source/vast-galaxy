import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { accentThemePalette } from '@/utils/accentTheme';
import { buildWallpaperAccentTheme, hexToRgb, rgbToHsl } from '@/utils/wallpaperAccent';
import {
  DOM_SHATTER_MAX_DURATION_MS,
  DOM_SHATTER_MIN_DURATION_MS,
  DOM_SHATTER_STAGGER_STEP_MS,
  SHATTER_MAX_DPR,
  SHATTER_MAX_DURATION_MS,
  SHATTER_MAX_PARTICLES,
  SHATTER_MIN_PARTICLES,
  buildOptionBurstCssVars,
  clampDpr,
  computeOptionBurstVectors,
  computeParticleBudget,
  createShatterParticles,
  resolveShatterPalette,
  stepShatterParticles,
  type RectLike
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

describe('Phase A3-4b-2 ①：选项迸飞向量纯函数计算（以正确项为爆心）', () => {
  it('正确项保持原位，上方干扰项向上掀飞、下方干扰项向下弹开，并带 18–30ms 阶梯错峰', () => {
    const vectors = computeOptionBurstVectors(5, 2, false);
    expect(vectors).toHaveLength(5);

    // 爆心（索引 2）零位移零旋转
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

    // 上方选项向上飞（ty < 0），下方选项向下飞（ty > 0）
    expect(vectors[0].ty).toBeLessThan(0);
    expect(vectors[1].ty).toBeLessThan(0);
    expect(vectors[3].ty).toBeGreaterThan(0);
    expect(vectors[4].ty).toBeGreaterThan(0);

    // 相邻选项左右交错展开，形成四象限扇形爆散
    expect(Math.sign(vectors[0].tx)).not.toBe(Math.sign(vectors[1].tx));
    expect(Math.sign(vectors[3].tx)).not.toBe(Math.sign(vectors[4].tx));

    // 所有干扰项时长落在 280–380ms、缩放为 0.86、微倾角非零
    for (const v of vectors.filter((item) => item.relativeIndex !== 0)) {
      expect(v.durationMs).toBeGreaterThanOrEqual(DOM_SHATTER_MIN_DURATION_MS);
      expect(v.durationMs).toBeLessThanOrEqual(DOM_SHATTER_MAX_DURATION_MS);
      expect(v.scale).toBeCloseTo(0.86, 4);
      expect(Math.abs(v.rot)).toBeGreaterThan(2);
      expect(Math.abs(v.rot)).toBeLessThan(12);
    }

    // 冲击波由近及远按 22ms 步长错峰（18–30ms 区间）
    expect(DOM_SHATTER_STAGGER_STEP_MS).toBeGreaterThanOrEqual(18);
    expect(DOM_SHATTER_STAGGER_STEP_MS).toBeLessThanOrEqual(30);
    expect(vectors[0].delayMs - vectors[1].delayMs).toBe(DOM_SHATTER_STAGGER_STEP_MS);
    expect(vectors[4].delayMs - vectors[3].delayMs).toBe(DOM_SHATTER_STAGGER_STEP_MS);

    // CSS 自定义属性导出完整
    const vars = buildOptionBurstCssVars(vectors[0]);
    expect(vars['--sl-tx']).toMatch(/^-?\d+px$/);
    expect(vars['--sl-ty']).toMatch(/^-\d+px$/);
    expect(vars['--sl-rot']).toMatch(/^-?\d+(\.\d+)?deg$/);
    expect(vars['--sl-scale']).toBe('0.86');
    expect(vars['--sl-delay']).toBe(`${vectors[0].delayMs}ms`);
    expect(vars['--sl-dur']).toBe(`${vectors[0].durationMs}ms`);
  });

  it('爆心在首项或末项时仍全向合理排布，空选项返回空数组', () => {
    const topEpicenter = computeOptionBurstVectors(4, 0, false);
    expect(topEpicenter[0].relativeIndex).toBe(0);
    expect(topEpicenter.slice(1).every((v) => v.ty > 0)).toBe(true);

    const bottomEpicenter = computeOptionBurstVectors(4, 3, false);
    expect(bottomEpicenter[3].relativeIndex).toBe(0);
    expect(bottomEpicenter.slice(0, 3).every((v) => v.ty < 0)).toBe(true);

    expect(computeOptionBurstVectors(0, 0, false)).toEqual([]);
  });
});

describe('Phase A3-4b-2 ②：粒子预算上限守卫、DPR 钳制与色彩通透适配', () => {
  it('单次粒子总数落在 28–44 高效甜点区间，且在极端输入下绝不突破硬上限 44', () => {
    expect(computeParticleBudget(3)).toBeGreaterThanOrEqual(SHATTER_MIN_PARTICLES);
    expect(computeParticleBudget(3)).toBeLessThanOrEqual(SHATTER_MAX_PARTICLES);
    expect(computeParticleBudget(4)).toBeGreaterThanOrEqual(SHATTER_MIN_PARTICLES);
    expect(computeParticleBudget(4)).toBeLessThanOrEqual(SHATTER_MAX_PARTICLES);
    expect(computeParticleBudget(20)).toBe(SHATTER_MAX_PARTICLES);
    expect(computeParticleBudget(20, 999)).toBe(SHATTER_MAX_PARTICLES);
    expect(computeParticleBudget(4, 999)).toBeLessThanOrEqual(SHATTER_MAX_PARTICLES);
    expect(computeParticleBudget(4, 30)).toBe(30);
    expect(computeParticleBudget(0)).toBe(0);

    const palette = resolveShatterPalette(accentThemePalette('violet', 'light'), {
      isDarkSurface: false,
      glassOff: false
    });
    const rects = makeOptionRects(5);
    const particles5 = createShatterParticles({
      distractorRects: rects.slice(1).map((rect, idx) => ({ rect, delayMs: idx * 22, relativeIndex: idx + 1 })),
      epicenterRect: rects[0],
      palette,
      rng: makeSeededRng(42)
    });
    expect(particles5.length).toBeGreaterThanOrEqual(SHATTER_MIN_PARTICLES);
    expect(particles5.length).toBeLessThanOrEqual(SHATTER_MAX_PARTICLES);

    // 兼具多边形碎晶（3–5 顶点）与星点微粒
    const shards = particles5.filter((p) => p.kind === 'shard');
    const sparks = particles5.filter((p) => p.kind === 'spark');
    expect(shards.length).toBeGreaterThan(10);
    expect(sparks.length).toBeGreaterThan(8);
    expect(shards.every((s) => s.vertices.length >= 3 && s.vertices.length <= 5)).toBe(true);

    // 极端 12 个干扰项 + 传入 maxParticles=500 仍死守 <= 44
    const extreme = createShatterParticles({
      distractorRects: makeOptionRects(12).map((rect, idx) => ({ rect, delayMs: 0, relativeIndex: idx + 1 })),
      epicenterRect: rects[0],
      palette,
      maxParticles: 500,
      rng: makeSeededRng(7)
    });
    expect(extreme.length).toBeLessThanOrEqual(SHATTER_MAX_PARTICLES);

    // 所有粒子总生命周期（delay + life）严格控制在 560ms 内，步进后自然清空
    expect(particles5.every((p) => p.delayMs + p.lifeMs <= SHATTER_MAX_DURATION_MS)).toBe(true);

    let current = particles5;
    for (let step = 0; step < 40; step += 1) {
      const res = stepShatterParticles(current, 16);
      current = res.active;
      if (!res.hasAlive) break;
    }
    expect(current).toHaveLength(0);
  });

  it('DPR 严格钳制在 [1, 2]，避免高密屏像素填充率爆炸', () => {
    expect(clampDpr(1)).toBe(1);
    expect(clampDpr(1.5)).toBe(1.5);
    expect(clampDpr(2)).toBe(2);
    expect(clampDpr(3)).toBe(SHATTER_MAX_DPR);
    expect(clampDpr(4.25)).toBe(SHATTER_MAX_DPR);
    expect(clampDpr(0)).toBe(1);
    expect(clampDpr(-2)).toBe(1);
    expect(clampDpr(Number.NaN)).toBe(1);
    expect(clampDpr(undefined)).toBe(1);
  });

  it('柔和融合预设与「来自壁纸」自动取色，在浅色/暗色/关闭玻璃下均通透不发灰', () => {
    const wpTheme = buildWallpaperAccentTheme({ seedHex: '#E66B9C', secondaryHex: '#7A88F0', fallback: false });

    const lightGlass = resolveShatterPalette(wpTheme.light, { isDarkSurface: false, glassOff: false });
    const lightSolid = resolveShatterPalette(wpTheme.light, { isDarkSurface: false, glassOff: true });
    const darkSurface = resolveShatterPalette(wpTheme.dark, { isDarkSurface: true, glassOff: false });
    const lemonLight = resolveShatterPalette(accentThemePalette('lemon', 'light'), {
      isDarkSurface: false,
      glassOff: true
    });

    // 浅色/白底上晶面饱和度充足且明度不发白
    for (const hex of [lightGlass.accent, lightSolid.accent, lemonLight.accent]) {
      const hsl = rgbToHsl(...hexToRgb(hex));
      expect(hsl.s).toBeGreaterThanOrEqual(0.55);
      expect(hsl.l).toBeGreaterThanOrEqual(0.38);
      expect(hsl.l).toBeLessThanOrEqual(0.62);
    }

    // 暗色/深壁纸上粒子亮度通透明亮、不发脏
    for (const hex of [darkSurface.emerald, darkSurface.accent, darkSurface.accent2]) {
      const hsl = rgbToHsl(...hexToRgb(hex));
      expect(hsl.s).toBeGreaterThanOrEqual(0.58);
      expect(hsl.l).toBeGreaterThanOrEqual(0.60);
    }
  });
});

describe('Phase A3-4b-2 ③：切题/卸载/极速连点 rAF 取消、一次性读布局与低动效降级', () => {
  it('一次性批量读取 getBoundingClientRect()（rAF 内 0 读布局），寿命结束后自动停帧并清空画布', () => {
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
        getDevicePixelRatio: () => 3, // 应被钳制为 2
        getViewportSize: () => ({ width: 390, height: 844 }),
        readSurfaceContext: () => ({ isDarkSurface: true, glassOff: false }),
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

    // DPR=3 被严格钳制为 2 -> 390*2 x 844*2
    expect(canvas.width).toBe(780);
    expect(canvas.height).toBe(1688);
    expect(shatter.shattering.value).toBe(true);
    expect(shatter.correctIndex.value).toBe(1);
    expect(shatter.isRunning()).toBe(true);
    expect(shatter.getActiveParticleCount()).toBeGreaterThanOrEqual(SHATTER_MIN_PARTICLES);
    expect(shatter.getActiveParticleCount()).toBeLessThanOrEqual(SHATTER_MAX_PARTICLES);

    // 启动前每个选项仅读取 1 次布局
    for (const spy of rectSpies) {
      expect(spy.getBoundingClientRect).toHaveBeenCalledTimes(1);
    }

    // 推进 45 帧（每次 16ms -> 720ms > 最大粒子寿命），验证自动停帧清空，且 rAF 内 0 次布局读取
    let frames = 0;
    while (rafQueue.size > 0 && frames < 60) {
      frames += 1;
      nowMs += 16;
      const entries = [...rafQueue.entries()];
      rafQueue.clear();
      for (const [, cb] of entries) cb(nowMs);
    }

    expect(frames).toBeGreaterThan(15);
    expect(frames).toBeLessThan(45);
    expect(shatter.isRunning()).toBe(false);
    expect(shatter.getActiveParticleCount()).toBe(0);
    expect(ctx.clearRect).toHaveBeenCalled();

    // 整个 rAF 循环期间严禁再次调用 getBoundingClientRect()
    for (const spy of rectSpies) {
      expect(spy.getBoundingClientRect).toHaveBeenCalledTimes(1);
    }
  });

  it('极速连点或切题/卸载时立即 cancelAnimationFrame、清空画布并彻底重置选项动画态', () => {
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
        rng: makeSeededRng(123)
      }
    });
    shatter.attachCanvas(canvas);

    // 第一次触发
    shatter.triggerShatter({
      optionCount: 4,
      correctIndex: 2,
      optionRects: makeOptionRects(4)
    });
    const firstRafId = 10;
    expect(shatter.isRunning()).toBe(true);

    // 动画尚未播完即极速触发第二次（防串帧）-> 先取消上一次 rAF
    nowMs += 32;
    shatter.triggerShatter({
      optionCount: 4,
      correctIndex: 0,
      optionRects: makeOptionRects(4)
    });
    expect(cancelSpy).toHaveBeenCalledWith(firstRafId);
    expect(shatter.correctIndex.value).toBe(0);
    expect(shatter.isRunning()).toBe(true);

    const secondRafId = 11;
    ctx.clearRect.mockClear();

    // 切到下一题 / 退出页面 -> 立即 cancelAnimationFrame + 清画布 + 归零状态
    shatter.resetShatter();
    expect(cancelSpy).toHaveBeenCalledWith(secondRafId);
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

describe('Phase A3-4b-2 ④：全场景接入、旧动效清零、工程红线与 uni-app 样式自包含守卫', () => {
  it('study.vue（覆盖全部 9 种刷词模式）与 quiz.vue（测验与急救）均接入星璃爆散且彻底清除老版 powder 残留', () => {
    const studySfc = readSrc('src/pages/study/study.vue');
    const quizSfc = readSrc('src/pages/quiz/quiz.vue');

    for (const [name, sfc] of [
      ['study.vue', studySfc],
      ['quiz.vue', quizSfc]
    ] as const) {
      expect(sfc, `${name} must mount StarlightShatterOverlay`).toContain('StarlightShatterOverlay');
      expect(sfc, `${name} must mount StarlightOptionList`).toContain('StarlightOptionList');
      expect(sfc, `${name} must wire useStarlightShatter`).toContain('useStarlightShatter');
      expect(sfc, `${name} must call shatter.triggerShatter`).toContain('shatter.triggerShatter');
      expect(sfc, `${name} must call shatter.resetShatter`).toContain('shatter.resetShatter');
      expect(sfc, `${name} must use settings.activeAccentPalette`).toContain('settings.activeAccentPalette');

      // 彻底清理老版低性能炸开/塌缩残留
      expect(sfc, `${name} must remove powder-burst`).not.toContain('powder-burst');
      expect(sfc, `${name} must remove powder-collapse`).not.toContain('powder-collapse');
      expect(sfc, `${name} must remove dust-fly`).not.toContain('dust-fly');
      expect(sfc, `${name} must remove is-powdered`).not.toContain('is-powdered');
      expect(sfc, `${name} must remove collapseTimer`).not.toContain('collapseTimer');
    }

    // 确认 study.vue 覆盖的全部 9 种刷词模式完好
    for (const mode of ['review', 'new', 'mistakes', 'nemesis', 'confusables', 'rare', 'emergency', 'favorites', 'custom']) {
      expect(studySfc).toContain(`'${mode}'`);
    }
  });

  it('0 v-html/innerHTML、0 非法 CSS 过渡/关键帧、主题覆写带前缀置入非 scoped style、0 样式断联', () => {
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

    // 验证 StarlightOptionList.vue 主题覆写全部写在非 scoped <style> 且带 .sl-opt- 前缀
    const optListSfc = readSrc('src/components/StarlightOptionList.vue');
    const nonScopedStyleMatches = [...optListSfc.matchAll(/<style>([\s\S]*?)<\/style>/g)];
    expect(nonScopedStyleMatches.length).toBeGreaterThanOrEqual(1);
    const nonScopedCss = nonScopedStyleMatches.map((m) => m[1]).join('\n');
    expect(nonScopedCss).toContain('html[data-theme="dark"] .sl-opt-');
    expect(nonScopedCss).toContain('html.has-photo.photo-dark .sl-opt-');
    expect(nonScopedCss).toContain('html.glass-liquid .sl-opt-');
    expect(nonScopedCss).toContain('html.glass-off .sl-opt-');

    const allTouched = [
      'src/utils/starlightShatter.ts',
      'src/composables/useStarlightShatter.ts',
      ...sfcTargets
    ];

    const bannedTransitionRe =
      /transition\s*:[^;]*(?:backdrop-filter|border-radius|\bfilter\b|box-shadow|\bwidth\b|\bheight\b|\bmargin\b|\bgap\b)/i;

    for (const rel of allTouched) {
      const clean = stripComments(readSrc(rel));
      expect(clean, `${rel} must not use v-html/innerHTML`).not.toMatch(/v-html|\.innerHTML/);
      expect(clean, `${rel} must not embed base64 image strings`).not.toMatch(/data:image\//i);
      expect(clean, `${rel} must not transition banned properties`).not.toMatch(bannedTransitionRe);

      // 检查所有 @keyframes 块内严禁动到高开销或引发布局回流的属性
      const keyframes = [...clean.matchAll(/@keyframes\s+[a-zA-Z0-9_-]+\s*\{([\s\S]*?)\}\s*\}/g)];
      for (const kf of keyframes) {
        expect(kf[1], `${rel} @keyframes must use GPU transform/opacity only`).not.toMatch(
          /(?:backdrop-filter|border-radius|\bfilter\b|box-shadow|\bwidth\b|\bmax-height\b|\bmin-height\b|\bheight\b|\bmargin\b|\bpadding\b|\bborder-width\b)/i
        );
      }
    }
  });
});
