/**
 * 「星璃爆散（Starlight Shatter）」纯函数动效引擎。
 *
 * 架构职责：
 * 1. Layer 1（DOM 纯 GPU 物理迸散）：以正确项为能量爆心，为干扰项计算差异化抛飞向量、微倾角与冲击波错峰延迟，
 *    采用「初速爆发 + 尾段轻盈缓停」曲线（420ms–480ms），严格仅驱动 transform 与 opacity，0 回流、0 重绘；
 * 2. Layer 2（单层瞬态 Canvas 位置取色毛玻璃星璃碎晶）：
 *    - 在内存中为当前自定义壁纸缓存 64×64 RGBA 像素表（约 16KB，0 持久化、0 Base64 进 localStorage），
 *      按 CSS background-size: cover 裁切映射到视口坐标；
 *    - 每颗碎晶生成时按屏幕坐标 (x, y) O(1) 采样背后壁纸颜色，合成半透明毛玻璃材质（0.38–0.68 透明度）与冰透白星光棱边；
 *    - 无自定义壁纸时自动回退采样当前页面底色与主题柔色渐变，少量微粒点缀冰白/微光金星尘；
 *    - 严格粒子预算（28–44 颗）、DPR<=2、零 shadowBlur、帧率无关阻尼漂浮（580ms–680ms 寿命），消隐后自动停帧清空。
 */
import type { AccentPalette } from '@/utils/accentTheme';
import { hexToRgb, hslToRgb, normalizeHexColor, rgbToHsl } from '@/utils/wallpaperAccent';

export const SHATTER_MAX_DPR = 2;
export const SHATTER_MIN_PARTICLES = 28;
export const SHATTER_MAX_PARTICLES = 44;
export const SHATTER_MIN_LIFE_MS = 580;
export const SHATTER_MAX_LIFE_MS = 680;
export const SHATTER_MAX_DURATION_MS = 790;
export const DOM_SHATTER_STAGGER_STEP_MS = 28;
export const DOM_SHATTER_MIN_DURATION_MS = 420;
export const DOM_SHATTER_MAX_DURATION_MS = 480;
export const DOM_SHATTER_REDUCED_DURATION_MS = 160;
export const AUTO_NEXT_SHATTER_MS = 700;
export const AUTO_NEXT_REDUCED_MS = 300;
export const WALLPAPER_SAMPLE_GRID_SIZE = 64;

export type RgbTuple = readonly [number, number, number];

export interface RectLike {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface ViewportSize {
  width: number;
  height: number;
}

export interface OptionBurstVector {
  index: number;
  /** 相对正确项的槽位偏移：<0 位于上方，>0 位于下方，0 为正确项（爆心） */
  relativeIndex: number;
  /** 纯 GPU translate3d X 抛飞位移（px） */
  tx: number;
  /** 纯 GPU translate3d Y 抛飞位移（px） */
  ty: number;
  /** 纯 GPU 微倾角（deg） */
  rot: number;
  /** 终点缩放比 */
  scale: number;
  /** 冲击波阶梯错峰延迟（ms） */
  delayMs: number;
  /** 迸散动画时长（ms） */
  durationMs: number;
}

export interface ShatterSurfaceContext {
  isDarkSurface: boolean;
  glassOff: boolean;
}

/** 仅驻留内存的 64×64 壁纸像素采样表（约 16KB，严禁持久化到 localStorage） */
export interface WallpaperSampleGrid {
  key: string;
  width: number;
  height: number;
  /** 原图自然宽高比（naturalWidth / naturalHeight），用于精确还原 cover 居中裁切 */
  sourceAspect: number;
  pixels: Uint8ClampedArray;
}

export interface ShatterPalette {
  /** 无壁纸时的底板基色（RGB） */
  baseBgRgb: RgbTuple;
  baseBgDeepRgb: RgbTuple;
  /** 柔和主题光晕色（无壁纸时以低权重融入毛玻璃碎晶，避免突兀彩纸感） */
  accentRgb: RgbTuple;
  accent2Rgb: RgbTuple;
  accent3Rgb: RgbTuple;
  /** 冰透白 / 星光高光棱边 */
  facetStroke: string;
  facetStrokeWarm: string;
  facetGleam: string;
  /** 精炼星尘微粒色（仅冰白与微光金，绝不使用大块霓虹彩纸色） */
  sparkIce: string;
  sparkStarlight: string;
  sparkCore: string;
  isDarkSurface: boolean;
  glassOff: boolean;
}

export type ShatterParticleKind = 'shard' | 'spark';

export interface ShatterParticle {
  kind: ShatterParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  /** 基于 60fps 标准帧的空气阻尼系数（如 0.922），形成初速爆发 + 尾段轻盈漂浮感 */
  drag: number;
  angle: number;
  spin: number;
  size: number;
  /** 多边形晶面顶点（归一化单位圆局部坐标，shard 专用） */
  vertices: ReadonlyArray<readonly [number, number]>;
  /** 碎晶主填色（RGB，绘制时结合半透明毛玻璃 alpha 渲染）或星尘颜色 */
  color: string;
  /** 细锐冰透白/星光棱边颜色 */
  edgeColor: string;
  /** 碎晶半透明毛玻璃基准不透明度（shard: 0.38–0.68；spark: 0.72–0.92） */
  baseAlpha: number;
  /** 棱边高光基准不透明度（略高于玻璃本体以勾勒冰透折射轮廓） */
  edgeAlpha: number;
  /** 相对启动的生命周期（ms）；<0 表示处于冲击波延迟等待阶段 */
  ageMs: number;
  lifeMs: number;
  delayMs: number;
}

export interface DistractorTargetRect {
  rect: RectLike;
  delayMs: number;
  relativeIndex: number;
}

export interface CreateShatterParticlesParams {
  distractorRects: ReadonlyArray<DistractorTargetRect>;
  epicenterRect: RectLike | null;
  palette: ShatterPalette;
  /** 当前自定义壁纸的内存 64×64 像素采样表（无壁纸时为 null/undefined） */
  wallpaperGrid?: WallpaperSampleGrid | null;
  /** 视口尺寸（用于将屏幕坐标映射到壁纸 cover 裁切区或无壁纸底色渐变） */
  viewport?: ViewportSize | null;
  rng?: () => number;
  reducedMotion?: boolean;
  maxParticles?: number;
}

export interface StepParticlesResult {
  active: ShatterParticle[];
  hasAlive: boolean;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}

function mixRgb(a: RgbTuple, b: RgbTuple, t: number): RgbTuple {
  const k = clamp(t, 0, 1);
  return [
    Math.round(lerp(a[0], b[0], k)),
    Math.round(lerp(a[1], b[1], k)),
    Math.round(lerp(a[2], b[2], k))
  ];
}

function toRgbCss(rgb: RgbTuple): string {
  return `rgb(${clamp(Math.round(rgb[0]), 0, 255)}, ${clamp(Math.round(rgb[1]), 0, 255)}, ${clamp(Math.round(rgb[2]), 0, 255)})`;
}

function isValidRect(rect: RectLike | null | undefined): rect is RectLike {
  return (
    !!rect &&
    Number.isFinite(rect.left) &&
    Number.isFinite(rect.top) &&
    Number.isFinite(rect.width) &&
    Number.isFinite(rect.height) &&
    rect.width > 1 &&
    rect.height > 1
  );
}

/** 钳制画布 DPR 至 [1, 2]，兼顾高清锐度与高刷机型像素填充率预算 */
export function clampDpr(dpr: number | undefined | null): number {
  if (typeof dpr !== 'number' || !Number.isFinite(dpr) || dpr <= 0) return 1;
  return clamp(dpr, 1, SHATTER_MAX_DPR);
}

/**
 * 以用户选中的正确项为能量爆心，计算每个选项的纯 GPU 迸散向量。
 * - 正确项固定在原位作为主角高光爆心（位移/倾角均为 0）；
 * - 干扰项按相对位置（上方上掀、下方下坠）与左右交错扇形弹开，时长 420ms–480ms、阶梯错峰 28ms；
 * - prefers-reduced-motion 下退化为零位移、零旋转的柔和淡出。
 */
export function computeOptionBurstVectors(
  optionCount: number,
  correctIndex: number,
  reducedMotion = false
): OptionBurstVector[] {
  const count = Number.isFinite(optionCount) ? Math.max(0, Math.floor(optionCount)) : 0;
  if (count === 0) return [];
  const safeCorrect = clamp(Math.floor(correctIndex), 0, count - 1);
  const vectors: OptionBurstVector[] = [];

  for (let i = 0; i < count; i += 1) {
    const relativeIndex = i - safeCorrect;
    if (relativeIndex === 0) {
      vectors.push({
        index: i,
        relativeIndex: 0,
        tx: 0,
        ty: 0,
        rot: 0,
        scale: 1,
        delayMs: 0,
        durationMs: 0
      });
      continue;
    }

    if (reducedMotion) {
      vectors.push({
        index: i,
        relativeIndex,
        tx: 0,
        ty: 0,
        rot: 0,
        scale: 1,
        delayMs: 0,
        durationMs: DOM_SHATTER_REDUCED_DURATION_MS
      });
      continue;
    }

    const dist = Math.abs(relativeIndex);
    const dirY = relativeIndex < 0 ? -1 : 1;
    // 相邻选项左右交错展开，形成爆心四周的均衡晶面飞散扇形
    const sideSign = (i + (relativeIndex > 0 ? 1 : 0)) % 2 === 0 ? -1 : 1;
    const boundedDist = Math.min(dist, 4);

    const tx = Math.round(sideSign * (62 + boundedDist * 10 + (i % 2) * 8));
    const ty = Math.round(dirY * (30 + boundedDist * 8));
    const rot = Number((sideSign * dirY * (3.8 + boundedDist * 1.05)).toFixed(2));
    const delayMs = (dist - 1) * DOM_SHATTER_STAGGER_STEP_MS + (relativeIndex > 0 ? 6 : 0);
    const durationMs = clamp(
      DOM_SHATTER_MIN_DURATION_MS + (boundedDist - 1) * 20,
      DOM_SHATTER_MIN_DURATION_MS,
      DOM_SHATTER_MAX_DURATION_MS
    );

    vectors.push({
      index: i,
      relativeIndex,
      tx,
      ty,
      rot,
      scale: 0.86,
      delayMs,
      durationMs
    });
  }

  return vectors;
}

/** 将迸散向量转为驱动纯 GPU CSS 动画的自定义属性 */
export function buildOptionBurstCssVars(vector: OptionBurstVector | undefined): Record<string, string> {
  if (!vector || vector.relativeIndex === 0) {
    return {
      '--sl-tx': '0px',
      '--sl-ty': '0px',
      '--sl-rot': '0deg',
      '--sl-scale': '1',
      '--sl-delay': '0ms',
      '--sl-dur': '0ms'
    };
  }
  return {
    '--sl-tx': `${vector.tx}px`,
    '--sl-ty': `${vector.ty}px`,
    '--sl-rot': `${vector.rot}deg`,
    '--sl-scale': String(vector.scale),
    '--sl-delay': `${vector.delayMs}ms`,
    '--sl-dur': `${vector.durationMs}ms`
  };
}

function resolveRgbOrFallback(hex: string | undefined | null, fallback: RgbTuple): RgbTuple {
  const clean = normalizeHexColor(hex);
  if (!clean) return fallback;
  return hexToRgb(clean);
}

/** 结合当前全局主题色与明暗玻璃态，生成毛玻璃星璃底板与冰白/微光金星尘配色 */
export function resolveShatterPalette(
  accentPalette: AccentPalette | null | undefined,
  surface: ShatterSurfaceContext
): ShatterPalette {
  const { isDarkSurface, glassOff } = surface;
  const accentRgb = resolveRgbOrFallback(
    accentPalette?.accent,
    isDarkSurface ? [154, 157, 247] : [93, 98, 217]
  );
  const accent2Rgb = resolveRgbOrFallback(
    accentPalette?.accent2,
    isDarkSurface ? [176, 141, 235] : [142, 114, 219]
  );
  const accent3Rgb = resolveRgbOrFallback(
    accentPalette?.accent3,
    isDarkSurface ? [119, 214, 223] : [91, 190, 207]
  );

  if (isDarkSurface) {
    return {
      baseBgRgb: [18, 28, 44],
      baseBgDeepRgb: [28, 44, 68],
      accentRgb,
      accent2Rgb,
      accent3Rgb,
      facetStroke: 'rgba(236, 247, 255, 0.88)',
      facetStrokeWarm: 'rgba(255, 245, 218, 0.82)',
      facetGleam: 'rgba(235, 246, 255, 0.34)',
      sparkIce: '#F0F7FF',
      sparkStarlight: '#FFF1CE',
      sparkCore: '#FFFFFF',
      isDarkSurface: true,
      glassOff
    };
  }

  return {
    baseBgRgb: [232, 238, 247],
    baseBgDeepRgb: [212, 225, 242],
    accentRgb,
    accent2Rgb,
    accent3Rgb,
    // 浅色/实底模式下冰透白边与浅银蓝晶边兼顾清晰度与玻璃感
    facetStroke: glassOff ? 'rgba(182, 206, 236, 0.90)' : 'rgba(255, 255, 255, 0.94)',
    facetStrokeWarm: glassOff ? 'rgba(226, 204, 158, 0.86)' : 'rgba(255, 249, 232, 0.90)',
    facetGleam: 'rgba(255, 255, 255, 0.48)',
    sparkIce: glassOff ? '#D8E8FA' : '#F4F9FF',
    sparkStarlight: glassOff ? '#E8C87A' : '#F7DF9E',
    sparkCore: '#FFFFFF',
    isDarkSurface: false,
    glassOff
  };
}

/** 读取当前 DOM 的深浅背景与关闭玻璃状态（在节点环境安全回退） */
export function readDomSurfaceContext(): ShatterSurfaceContext {
  if (typeof document === 'undefined' || !document.documentElement) {
    return { isDarkSurface: false, glassOff: false };
  }
  const root = document.documentElement;
  const isDarkTheme = root.dataset?.theme === 'dark';
  const isDarkPhoto =
    root.classList?.contains('has-photo') && root.classList?.contains('photo-dark');
  const glassOff = !!root.classList?.contains('glass-off');
  return {
    isDarkSurface: Boolean(isDarkTheme || isDarkPhoto),
    glassOff
  };
}

/**
 * 构建内存 64×64 壁纸像素采样表（纯函数，便于单测）。
 */
export function buildWallpaperSampleGridFromPixels(params: {
  key: string;
  pixels: Uint8ClampedArray;
  width: number;
  height: number;
  sourceWidth?: number;
  sourceHeight?: number;
}): WallpaperSampleGrid | null {
  const width = Math.max(0, Math.floor(params.width));
  const height = Math.max(0, Math.floor(params.height));
  if (width <= 0 || height <= 0 || params.pixels.length < width * height * 4) {
    return null;
  }
  const sw = params.sourceWidth && params.sourceWidth > 0 ? params.sourceWidth : width;
  const sh = params.sourceHeight && params.sourceHeight > 0 ? params.sourceHeight : height;
  const sourceAspect = Number.isFinite(sw / sh) && sw / sh > 0 ? sw / sh : 1;
  return {
    key: params.key,
    width,
    height,
    sourceAspect,
    pixels: params.pixels
  };
}

/** 单例内存缓存：仅保留当前一张壁纸的 64×64 RGBA 像素表（~16KB），绝不写入任何存储 */
let cachedWallpaperGrid: WallpaperSampleGrid | null = null;
let inflightWallpaperKey = '';
let inflightWallpaperPromise: Promise<WallpaperSampleGrid | null> | null = null;

export function getCachedWallpaperSampleGrid(key?: string | null): WallpaperSampleGrid | null {
  if (!cachedWallpaperGrid) return null;
  if (key && cachedWallpaperGrid.key !== key) return null;
  return cachedWallpaperGrid;
}

export function clearWallpaperSampleGridCache(): void {
  cachedWallpaperGrid = null;
  inflightWallpaperKey = '';
  inflightWallpaperPromise = null;
}

/**
 * 在内存中离线解码当前壁纸至 64×64 采样表（0 联网、0 Base64 落盘、约 16KB 内存）。
 * 切换壁纸时自动替换旧缓存，清空壁纸时自动释放。
 */
export function loadWallpaperSampleGrid(
  key: string,
  dataUrl: string,
  gridSize = WALLPAPER_SAMPLE_GRID_SIZE
): Promise<WallpaperSampleGrid | null> {
  const safeKey = typeof key === 'string' ? key.trim() : '';
  const safeUrl = typeof dataUrl === 'string' ? dataUrl.trim() : '';
  if (!safeKey || !safeUrl || !safeUrl.startsWith('data:image/')) {
    clearWallpaperSampleGridCache();
    return Promise.resolve(null);
  }
  if (cachedWallpaperGrid && cachedWallpaperGrid.key === safeKey) {
    return Promise.resolve(cachedWallpaperGrid);
  }
  if (inflightWallpaperPromise && inflightWallpaperKey === safeKey) {
    return inflightWallpaperPromise;
  }
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return Promise.resolve(null);
  }

  const edge = clamp(Math.round(gridSize), 16, 128);
  inflightWallpaperKey = safeKey;
  inflightWallpaperPromise = new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = edge;
        canvas.height = edge;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, edge, edge);
        const pixels = ctx.getImageData(0, 0, edge, edge).data;
        const grid = buildWallpaperSampleGridFromPixels({
          key: safeKey,
          pixels,
          width: edge,
          height: edge,
          sourceWidth: img.naturalWidth || img.width || edge,
          sourceHeight: img.naturalHeight || img.height || edge
        });
        if (inflightWallpaperKey === safeKey) {
          cachedWallpaperGrid = grid;
        }
        resolve(grid);
      } catch {
        resolve(null);
      } finally {
        if (inflightWallpaperKey === safeKey) {
          inflightWallpaperPromise = null;
        }
      }
    };
    img.onerror = () => {
      if (inflightWallpaperKey === safeKey) {
        inflightWallpaperPromise = null;
      }
      resolve(null);
    };
    img.src = safeUrl;
  });

  return inflightWallpaperPromise;
}

/**
 * O(1) 坐标采样当前壁纸在屏幕点 (x, y) 正后方的颜色，精确还原 CSS `background-size: cover; background-position: center center`。
 */
export function sampleWallpaperColorAt(
  grid: WallpaperSampleGrid,
  x: number,
  y: number,
  viewportWidth: number,
  viewportHeight: number
): RgbTuple {
  const safeVpW = viewportWidth > 0 ? viewportWidth : 390;
  const safeVpH = viewportHeight > 0 ? viewportHeight : 844;
  const vx = clamp(Number.isFinite(x) ? x / safeVpW : 0.5, 0, 1);
  const vy = clamp(Number.isFinite(y) ? y / safeVpH : 0.5, 0, 1);

  const vpAspect = safeVpW / safeVpH;
  const imgAspect = grid.sourceAspect > 0 ? grid.sourceAspect : 1;

  let u = vx;
  let v = vy;
  if (imgAspect > vpAspect) {
    // 壁纸更宽：左右对称裁切，屏幕横向仅看到居中一段
    const visibleW = vpAspect / imgAspect;
    u = 0.5 + (vx - 0.5) * visibleW;
  } else if (imgAspect < vpAspect) {
    // 壁纸更高：上下对称裁切，屏幕纵向仅看到居中一段
    const visibleH = imgAspect / vpAspect;
    v = 0.5 + (vy - 0.5) * visibleH;
  }

  const px = clamp(Math.floor(u * grid.width), 0, grid.width - 1);
  const py = clamp(Math.floor(v * grid.height), 0, grid.height - 1);
  const offset = (py * grid.width + px) * 4;
  return [
    grid.pixels[offset] ?? 128,
    grid.pixels[offset + 1] ?? 140,
    grid.pixels[offset + 2] ?? 168
  ];
}

/**
 * 无自定义壁纸时的柔和位置回退采样：
 * 还原 App.vue 纯色/主题渐变底板 + 三个柔光球，保持低饱和通透质感，绝不产生突兀彩纸块。
 */
export function sampleFallbackSurfaceColorAt(
  x: number,
  y: number,
  viewportWidth: number,
  viewportHeight: number,
  palette: ShatterPalette
): RgbTuple {
  const safeVpW = viewportWidth > 0 ? viewportWidth : 390;
  const safeVpH = viewportHeight > 0 ? viewportHeight : 844;
  const vx = clamp(Number.isFinite(x) ? x / safeVpW : 0.5, 0, 1);
  const vy = clamp(Number.isFinite(y) ? y / safeVpH : 0.5, 0, 1);

  // 对角渐变底色
  const gradT = clamp((vx + vy) * 0.5, 0, 1);
  let color = mixRgb(palette.baseBgRgb, palette.baseBgDeepRgb, gradT);

  // 与 App.vue 背景光晕方位呼应的柔和主色/副色微染（低权重 <= 26%，维持玻璃通透感）
  const d1 = Math.hypot(vx - 0.16, vy - 0.22);
  const d2 = Math.hypot(vx - 0.86, vy - 0.36);
  const d3 = Math.hypot(vx - 0.48, vy - 0.78);
  const w1 = clamp(1 - d1 / 0.85, 0, 1) * 0.24;
  const w2 = clamp(1 - d2 / 0.85, 0, 1) * 0.22;
  const w3 = clamp(1 - d3 / 0.88, 0, 1) * 0.24;

  color = mixRgb(color, palette.accentRgb, w1);
  color = mixRgb(color, palette.accent3Rgb, w2);
  color = mixRgb(color, palette.accent2Rgb, w3);
  return color;
}

/**
 * 将位置采样到的背景色转化为「就地碎裂的半透明毛玻璃星璃」材质：
 * - 保留原位置色相，按深浅背景柔和校准明度与纯净度（抑制过饱和刺眼彩纸感，提亮极暗阴影）；
 * - 输出 RGB 填色 + 0.38–0.68 半透明玻璃不透明度，叠加冰透白棱边后呈现通透星璃质感。
 */
export function synthesizeFrostedShardMaterial(
  sampledRgb: RgbTuple,
  surface: ShatterSurfaceContext,
  shimmerJitter = 0.5
): { color: string; baseAlpha: number; edgeAlpha: number } {
  const hsl = rgbToHsl(sampledRgb[0], sampledRgb[1], sampledRgb[2]);
  const j = clamp(shimmerJitter, 0, 1);

  if (surface.isDarkSurface) {
    // 暗色/深星空壁纸：适度提亮成半透霜雾星璃，保留本地色相但不出现发脏死黑或刺眼霓虹
    const sat = clamp(hsl.s * 0.84, 0.08, 0.60);
    const light = clamp(hsl.l * 0.68 + 0.26 + (j - 0.5) * 0.08, 0.30, 0.74);
    const rgb = hslToRgb(hsl.h, sat, light);
    // 混入微弱冰霜白，模拟毛玻璃表面漫反射
    const frosted = mixRgb(rgb, [232, 244, 255], 0.16 + j * 0.08);
    return {
      color: toRgbCss(frosted),
      baseAlpha: Number((0.42 + j * 0.22).toFixed(3)), // [0.42, 0.64] 严格落在 [0.38, 0.68]
      edgeAlpha: Number((0.76 + j * 0.16).toFixed(3))
    };
  }

  // 浅色/实底界面：保留本地背景色相并微带清冷水晶感，避免纯白底上隐身或灰脏
  const sat = clamp(hsl.s * 0.78, 0.10, 0.52);
  const baseL = surface.glassOff ? 0.54 : 0.62;
  const light = clamp(hsl.l * 0.56 + baseL * 0.44 + (j - 0.5) * 0.08, 0.46, 0.82);
  const rgb = hslToRgb(hsl.h, sat, light);
  const frosted = mixRgb(rgb, [246, 250, 255], surface.glassOff ? 0.12 : 0.22);
  return {
    color: toRgbCss(frosted),
    baseAlpha: Number((0.40 + j * 0.26).toFixed(3)), // [0.40, 0.66] 严格落在 [0.38, 0.68]
    edgeAlpha: Number((0.78 + j * 0.14).toFixed(3))
  };
}

/** 动态分配高效粒子总数，严格钳制在预算上限 SHATTER_MAX_PARTICLES (44) 以内 */
export function computeParticleBudget(
  distractorCount: number,
  maxParticles?: number
): number {
  const validDistractors = Number.isFinite(distractorCount)
    ? Math.max(0, Math.floor(distractorCount))
    : 0;
  if (validDistractors === 0) return 0;

  const hardCap =
    typeof maxParticles === 'number' && Number.isFinite(maxParticles)
      ? clamp(Math.floor(maxParticles), 0, SHATTER_MAX_PARTICLES)
      : SHATTER_MAX_PARTICLES;
  if (hardCap === 0) return 0;

  // 3 干扰项（4选1测验）-> 36 颗；4 干扰项（5选1刷词）-> 40 颗；始终 <= 44 颗
  const desired = clamp(24 + validDistractors * 4, SHATTER_MIN_PARTICLES, SHATTER_MAX_PARTICLES);
  return Math.min(desired, hardCap);
}

/** 生成 3–5 边形不规则晶面多边形顶点（围绕局部原点归一化） */
function createShardVertices(rng: () => number): Array<readonly [number, number]> {
  const sides = rng() < 0.30 ? 3 : rng() < 0.82 ? 4 : 5;
  const verts: Array<readonly [number, number]> = [];
  const step = (Math.PI * 2) / sides;
  for (let i = 0; i < sides; i += 1) {
    const angle = i * step + (rng() - 0.5) * step * 0.40;
    const radius = 0.62 + rng() * 0.50;
    // 略拉长主轴，呈现锐利玻璃碎晶棱片感
    const stretchX = i % 2 === 0 ? 1.24 : 0.82;
    verts.push([Math.cos(angle) * radius * stretchX, Math.sin(angle) * radius]);
  }
  return verts;
}

/**
 * 基于一次性批量读取的选项矩形与内存壁纸采样表，生成单次「星璃爆散」全部毛玻璃碎晶与细微星尘。
 * - prefers-reduced-motion 触发时返回空数组（0 粒子、0 rAF）；
 * - 总粒子数严格 <= SHATTER_MAX_PARTICLES (44)，单颗寿命 580ms–680ms；
 * - 每颗碎晶按其初始屏幕坐标 (x, y) O(1) 实时取色，半透明玻璃本体 + 冰透白棱边。
 */
export function createShatterParticles(params: CreateShatterParticlesParams): ShatterParticle[] {
  if (params.reducedMotion) return [];
  const validTargets = params.distractorRects.filter((item) => isValidRect(item.rect));
  if (validTargets.length === 0) return [];

  const totalBudget = computeParticleBudget(validTargets.length, params.maxParticles);
  if (totalBudget <= 0) return [];

  const rng = params.rng ?? Math.random;
  const { palette, wallpaperGrid } = params;
  const surface: ShatterSurfaceContext = {
    isDarkSurface: palette.isDarkSurface,
    glassOff: palette.glassOff
  };
  const vpW = params.viewport?.width && params.viewport.width > 0 ? params.viewport.width : 390;
  const vpH = params.viewport?.height && params.viewport.height > 0 ? params.viewport.height : 844;

  const epicenter = isValidRect(params.epicenterRect) ? params.epicenterRect : null;
  const epiCx = epicenter
    ? epicenter.left + epicenter.width * 0.5
    : validTargets[0].rect.left + validTargets[0].rect.width * 0.5;
  const epiCy = epicenter
    ? epicenter.top + epicenter.height * 0.5
    : validTargets[0].rect.top + validTargets[0].rect.height * 0.5;

  // 正确项四周仅保留 5 颗极细冰白/星光金星尘微粒，呼应星光扫光而不抢戏
  const epicenterSparkCount =
    epicenter && totalBudget >= 18 ? Math.min(5, Math.floor(totalBudget * 0.13)) : 0;
  const distractorBudget = Math.max(0, totalBudget - epicenterSparkCount);

  const particles: ShatterParticle[] = [];

  for (let t = 0; t < validTargets.length; t += 1) {
    const target = validTargets[t];
    const baseShare = Math.floor(distractorBudget / validTargets.length);
    const remainder = distractorBudget % validTargets.length;
    const countForRect = baseShare + (t < remainder ? 1 : 0);
    const { rect, delayMs, relativeIndex } = target;
    const clampedDelay = clamp(Math.round(delayMs || 0), 0, 110);
    const dirY = relativeIndex === 0 ? -1 : Math.sign(relativeIndex);

    for (let k = 0; k < countForRect; k += 1) {
      if (particles.length >= totalBudget) break;
      const laneRatio = (k + 0.22 + rng() * 0.56) / Math.max(1, countForRect);
      const x = rect.left + rect.width * clamp(laneRatio, 0.05, 0.95);
      const y = rect.top + rect.height * (0.16 + rng() * 0.68);

      const dx = x - epiCx;
      const dy = y - epiCy;
      const dist = Math.hypot(dx, dy) || 1;
      const nx = dx / dist;
      const ny = dy / dist;

      // ~70% 为位置取色半透明毛玻璃碎晶，~30% 为极细冰白/微光金星尘微粒
      const isShard = k % 3 !== 2;
      const lateralBias = (laneRatio - 0.5) * 2; // [-1, 1]
      const speed = isShard ? 140 + rng() * 205 : 105 + rng() * 170;

      const vx = (nx * 0.50 + lateralBias * 0.68 + (rng() - 0.5) * 0.42) * speed;
      const vy = (ny * 0.56 + dirY * 0.40 - 0.26 + (rng() - 0.5) * 0.34) * speed;

      const lifeMs = Math.round(
        clamp(
          SHATTER_MIN_LIFE_MS + rng() * (SHATTER_MAX_LIFE_MS - SHATTER_MIN_LIFE_MS),
          SHATTER_MIN_LIFE_MS,
          Math.min(SHATTER_MAX_LIFE_MS, SHATTER_MAX_DURATION_MS - clampedDelay)
        )
      );

      if (isShard) {
        // O(1) 按初始屏幕坐标采样正后方壁纸色（无壁纸则柔和回退页面底色）
        const bgRgb = wallpaperGrid
          ? sampleWallpaperColorAt(wallpaperGrid, x, y, vpW, vpH)
          : sampleFallbackSurfaceColorAt(x, y, vpW, vpH, palette);
        const material = synthesizeFrostedShardMaterial(bgRgb, surface, rng());
        const useWarmEdge = (t + k) % 4 === 0;

        particles.push({
          kind: 'shard',
          x,
          y,
          vx,
          vy,
          gravity: 310 + rng() * 165,
          drag: 0.922,
          angle: rng() * Math.PI * 2,
          spin: (rng() < 0.5 ? -1 : 1) * (3.2 + rng() * 5.6),
          size: 5.8 + rng() * 6.0,
          vertices: createShardVertices(rng),
          color: material.color,
          edgeColor: useWarmEdge ? palette.facetStrokeWarm : palette.facetStroke,
          baseAlpha: material.baseAlpha,
          edgeAlpha: material.edgeAlpha,
          ageMs: -clampedDelay,
          lifeMs,
          delayMs: clampedDelay
        });
      } else {
        const useGoldSpark = (t + k) % 3 === 0;
        particles.push({
          kind: 'spark',
          x,
          y,
          vx,
          vy: vy - 30,
          gravity: 115 + rng() * 90,
          drag: 0.930,
          angle: rng() * Math.PI,
          spin: (rng() < 0.5 ? -1 : 1) * (1.8 + rng() * 3.4),
          size: 2.5 + rng() * 2.5,
          vertices: [],
          color: useGoldSpark ? palette.sparkStarlight : palette.sparkIce,
          edgeColor: palette.sparkCore,
          baseAlpha: palette.isDarkSurface ? 0.88 : 0.82,
          edgeAlpha: 0.94,
          ageMs: -clampedDelay,
          lifeMs,
          delayMs: clampedDelay
        });
      }
    }
  }

  // 正确项四周的细腻冰白/微光金星尘点缀
  if (epicenter && epicenterSparkCount > 0) {
    for (let s = 0; s < epicenterSparkCount; s += 1) {
      if (particles.length >= totalBudget) break;
      const edgeAngle = (s / epicenterSparkCount) * Math.PI * 2 + (rng() - 0.5) * 0.32;
      const rx = epicenter.width * 0.48;
      const ry = epicenter.height * 0.46;
      const x = epiCx + Math.cos(edgeAngle) * rx;
      const y = epiCy + Math.sin(edgeAngle) * ry;
      const speed = 82 + rng() * 115;

      particles.push({
        kind: 'spark',
        x,
        y,
        vx: Math.cos(edgeAngle) * speed,
        vy: Math.sin(edgeAngle) * speed - 36,
        gravity: 95 + rng() * 80,
        drag: 0.928,
        angle: rng() * Math.PI,
        spin: (rng() < 0.5 ? -1 : 1) * (2.2 + rng() * 3.0),
        size: 2.8 + rng() * 2.4,
        vertices: [],
        color: s % 2 === 0 ? palette.sparkIce : palette.sparkStarlight,
        edgeColor: palette.sparkCore,
        baseAlpha: 0.90,
        edgeAlpha: 0.95,
        ageMs: 0,
        lifeMs: Math.round(SHATTER_MIN_LIFE_MS + rng() * (SHATTER_MAX_LIFE_MS - SHATTER_MIN_LIFE_MS)),
        delayMs: 0
      });
    }
  }

  return particles.slice(0, SHATTER_MAX_PARTICLES);
}

/** 帧率无关物理步进（自动钳制掉帧 dt<=48ms，全部耗尽时 hasAlive=false） */
export function stepShatterParticles(
  particles: readonly ShatterParticle[],
  dtMs: number
): StepParticlesResult {
  if (particles.length === 0) return { active: [], hasAlive: false };
  const clampedDt = clamp(Number.isFinite(dtMs) ? dtMs : 16.67, 0, 48);
  const dtSec = clampedDt / 1000;
  const frameScale = dtSec * 60;
  const active: ShatterParticle[] = [];

  for (let i = 0; i < particles.length; i += 1) {
    const p = particles[i];
    const nextAge = p.ageMs + clampedDt;
    if (nextAge >= p.lifeMs) continue;

    if (nextAge <= 0) {
      active.push({ ...p, ageMs: nextAge });
      continue;
    }

    const activeDtSec = p.ageMs < 0 ? nextAge / 1000 : dtSec;
    const activeFrameScale = p.ageMs < 0 ? activeDtSec * 60 : frameScale;
    const dragFactor = Math.pow(p.drag, activeFrameScale);

    const nextVx = p.vx * dragFactor;
    const nextVy = (p.vy + p.gravity * activeDtSec) * dragFactor;
    const nextX = p.x + nextVx * activeDtSec;
    const nextY = p.y + nextVy * activeDtSec;
    const nextAngle = p.angle + p.spin * activeDtSec;

    active.push({
      ...p,
      x: nextX,
      y: nextY,
      vx: nextVx,
      vy: nextVy,
      angle: nextAngle,
      ageMs: nextAge
    });
  }

  return { active, hasAlive: active.length > 0 };
}

/**
 * 在单一复用 2D Canvas 上绘制半透明毛玻璃星璃碎晶与细腻星尘（零 shadowBlur，120Hz 满帧）。
 */
export function drawShatterParticles(
  ctx: CanvasRenderingContext2D,
  particles: readonly ShatterParticle[],
  palette: ShatterPalette
): void {
  for (let i = 0; i < particles.length; i += 1) {
    const p = particles[i];
    if (p.ageMs < 0) continue;
    const progress = clamp(p.ageMs / p.lifeMs, 0, 1);

    // 前 8% 瞬亮，中段轻盈漂浮，后 54% 舒缓消隐（不生硬断灭）
    const fadeIn = progress < 0.08 ? progress / 0.08 : 1;
    const fadeOut = progress > 0.46 ? Math.pow(1 - (progress - 0.46) / 0.54, 1.48) : 1;
    const envelope = fadeIn * fadeOut;
    if (envelope <= 0.015) continue;

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);

    if (p.kind === 'shard' && p.vertices.length >= 3) {
      const scale = 1 - progress * 0.36;
      const r = p.size * scale;

      ctx.beginPath();
      ctx.moveTo(p.vertices[0][0] * r, p.vertices[0][1] * r);
      for (let v = 1; v < p.vertices.length; v += 1) {
        ctx.lineTo(p.vertices[v][0] * r, p.vertices[v][1] * r);
      }
      ctx.closePath();

      // 1. 半透明毛玻璃本体（0.38–0.68 透明度，背景自然透出）
      ctx.globalAlpha = p.baseAlpha * envelope;
      ctx.fillStyle = p.color;
      ctx.fill();

      // 2. 内切冰霜折射高光面（极淡斜切反光，营造厚实玻璃晶面感）
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(p.vertices[0][0] * r, p.vertices[0][1] * r);
      ctx.lineTo(p.vertices[1][0] * r, p.vertices[1][1] * r);
      ctx.closePath();
      ctx.globalAlpha = 0.65 * envelope;
      ctx.fillStyle = palette.facetGleam;
      ctx.fill();

      // 3. 外轮廓细锐冰透白 / 星光高光棱边
      ctx.beginPath();
      ctx.moveTo(p.vertices[0][0] * r, p.vertices[0][1] * r);
      for (let v = 1; v < p.vertices.length; v += 1) {
        ctx.lineTo(p.vertices[v][0] * r, p.vertices[v][1] * r);
      }
      ctx.closePath();
      ctx.globalAlpha = p.edgeAlpha * envelope;
      ctx.lineWidth = 0.9;
      ctx.strokeStyle = p.edgeColor;
      ctx.stroke();
    } else {
      // 极细冰白 / 微光金四角星尘微粒
      const pulse = progress < 0.22 ? 0.78 + progress * 1.35 : 1.08 - (progress - 0.22) * 0.85;
      const outerR = Math.max(1.0, p.size * Math.max(0.24, pulse));
      const innerR = outerR * 0.26;

      ctx.globalAlpha = p.baseAlpha * envelope;
      ctx.beginPath();
      for (let k = 0; k < 8; k += 1) {
        const theta = (k * Math.PI) / 4;
        const rad = k % 2 === 0 ? outerR : innerR;
        const px = Math.cos(theta) * rad;
        const py = Math.sin(theta) * rad;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = p.color;
      ctx.fill();

      const coreR = outerR * 0.34;
      ctx.globalAlpha = p.edgeAlpha * envelope;
      ctx.beginPath();
      ctx.moveTo(0, -coreR);
      ctx.lineTo(coreR, 0);
      ctx.lineTo(0, coreR);
      ctx.lineTo(-coreR, 0);
      ctx.closePath();
      ctx.fillStyle = p.edgeColor;
      ctx.fill();
    }

    ctx.restore();
  }
}
