/**
 * 「星璃爆散（Starlight Shatter）」纯函数动效引擎。
 *
 * 架构职责：
 * 1. Layer 1（DOM 纯 GPU 物理迸散）：以正确项为能量爆心，为所有干扰项计算差异化抛飞向量、微倾角与冲击波错峰延迟，
 *    驱动 CSS 仅操作 transform（translate3d / rotate / scale）与 opacity，0 回流、0 重绘；
 * 2. Layer 2（单层瞬态 Canvas 星璃碎晶与光尘）：在严格粒子预算（28–44 颗）与 DPR<=2 约束下生成多边形晶面碎片与四角星尘，
 *    帧率无关物理步进（60/90/120Hz 一致手感），零 shadowBlur 开销，全部粒子消隐后自动停帧清空；
 * 3. 全主题通透色彩适配：融合语义翡翠绿、晶透白金星屑与当前全局主题色（含「来自壁纸」自动取色），
 *    在浅色、暗色、深壁纸与关闭玻璃态下自动校准明度与饱和度，绝不发灰脏乱。
 */
import type { AccentPalette } from '@/utils/accentTheme';
import { hexToRgb, hslToHex, normalizeHexColor, rgbToHsl } from '@/utils/wallpaperAccent';

export const SHATTER_MAX_DPR = 2;
export const SHATTER_MIN_PARTICLES = 28;
export const SHATTER_MAX_PARTICLES = 44;
export const SHATTER_MAX_DURATION_MS = 560;
export const DOM_SHATTER_STAGGER_STEP_MS = 22;
export const DOM_SHATTER_MIN_DURATION_MS = 280;
export const DOM_SHATTER_MAX_DURATION_MS = 380;
export const DOM_SHATTER_REDUCED_DURATION_MS = 160;

export interface RectLike {
  left: number;
  top: number;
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

export interface ShatterPalette {
  emerald: string;
  emeraldGlow: string;
  platinum: string;
  accent: string;
  accent2: string;
  accent3: string;
  facetStroke: string;
  facetGleam: string;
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
  /** 基于 60fps 标准帧的阻尼系数（如 0.935） */
  drag: number;
  angle: number;
  spin: number;
  size: number;
  /** 多边形晶面顶点（归一化单位圆局部坐标，shard 专用） */
  vertices: ReadonlyArray<readonly [number, number]>;
  color: string;
  edgeColor: string;
  baseAlpha: number;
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
 * - 干扰项按相对位置（上方上掀、下方下坠）与左右交错扇形弹开，伴随 22ms 级冲击波错峰；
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

    const tx = Math.round(sideSign * (58 + boundedDist * 9 + (i % 2) * 8));
    const ty = Math.round(dirY * (28 + boundedDist * 8));
    const rot = Number((sideSign * dirY * (3.6 + boundedDist * 1.05)).toFixed(2));
    const delayMs = (dist - 1) * DOM_SHATTER_STAGGER_STEP_MS + (relativeIndex > 0 ? 6 : 0);
    const durationMs = clamp(
      296 + (boundedDist - 1) * 20,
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

/**
 * 校准晶面碎晶色彩明度与纯度：
 * - 浅色/白底表面避免过浅发白或低饱和发灰；
 * - 暗色/深壁纸表面确保发光通透，绝不发暗发脏。
 */
export function ensureCrystalColor(
  hex: string | undefined | null,
  isDarkSurface: boolean,
  fallbackHex: string
): string {
  const normalized = normalizeHexColor(hex) ?? normalizeHexColor(fallbackHex) ?? '#5D62D9';
  const [r, g, b] = hexToRgb(normalized);
  const hsl = rgbToHsl(r, g, b);

  if (hsl.s < 0.16) {
    return isDarkSurface ? '#92E6D6' : '#3E9B8C';
  }

  if (isDarkSurface) {
    const s = clamp(Math.max(hsl.s, 0.62), 0.62, 0.94);
    const l = clamp(hsl.l, 0.66, 0.85);
    return hslToHex(hsl.h, s, l);
  }

  // 浅色表面（尤其关闭玻璃后的纯白卡片上）：黄/青柠区略降明度保清晰度，其余保持高纯度宝石质感
  const isBrightYellow = hsl.h >= 46 && hsl.h <= 84;
  const s = clamp(Math.max(hsl.s, 0.58), 0.58, 0.88);
  const l = isBrightYellow ? clamp(hsl.l, 0.40, 0.50) : clamp(hsl.l, 0.40, 0.58);
  return hslToHex(hsl.h, s, l);
}

/** 结合当前全局主题色（兼容 12 预设与「来自壁纸」自动取色）与明暗玻璃态生成星璃调色板 */
export function resolveShatterPalette(
  accentPalette: AccentPalette | null | undefined,
  surface: ShatterSurfaceContext
): ShatterPalette {
  const { isDarkSurface, glassOff } = surface;
  const fallbackAccent = isDarkSurface ? '#9A9DF7' : '#5D62D9';
  const fallbackAccent2 = isDarkSurface ? '#B08DEB' : '#8E72DB';
  const fallbackAccent3 = isDarkSurface ? '#77D6DF' : '#3EA8BA';

  const accent = ensureCrystalColor(accentPalette?.accent, isDarkSurface, fallbackAccent);
  const accent2 = ensureCrystalColor(accentPalette?.accent2, isDarkSurface, fallbackAccent2);
  const accent3 = ensureCrystalColor(accentPalette?.accent3, isDarkSurface, fallbackAccent3);

  if (isDarkSurface) {
    return {
      emerald: '#52F2BA',
      emeraldGlow: '#9AFFDE',
      platinum: '#FFF8E3',
      accent,
      accent2,
      accent3,
      facetStroke: 'rgba(255, 255, 255, 0.92)',
      facetGleam: 'rgba(255, 255, 255, 0.42)',
      sparkCore: '#FFFFFF',
      isDarkSurface: true,
      glassOff
    };
  }

  return {
    emerald: '#16B882',
    emeraldGlow: '#3BE0A8',
    // 浅色实底（glass-off）下白金星屑略带香槟暖金光泽，避免在纯白卡片上隐身
    platinum: glassOff ? '#F2C55C' : '#F8DE9A',
    accent,
    accent2,
    accent3,
    facetStroke: glassOff ? 'rgba(255, 255, 255, 0.88)' : 'rgba(255, 255, 255, 0.95)',
    facetGleam: 'rgba(255, 255, 255, 0.56)',
    sparkCore: '#FFFDF5',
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
  const sides = rng() < 0.34 ? 3 : rng() < 0.84 ? 4 : 5;
  const verts: Array<readonly [number, number]> = [];
  const step = (Math.PI * 2) / sides;
  for (let i = 0; i < sides; i += 1) {
    const angle = i * step + (rng() - 0.5) * step * 0.42;
    const radius = 0.62 + rng() * 0.52;
    // 略拉长主轴，呈现锐利玻璃碎晶棱片感
    const stretchX = i % 2 === 0 ? 1.22 : 0.82;
    verts.push([Math.cos(angle) * radius * stretchX, Math.sin(angle) * radius]);
  }
  return verts;
}

/**
 * 基于一次性批量读取的选项矩形，生成单次星璃爆散的全部碎晶与星尘粒子。
 * - prefers-reduced-motion 触发时返回空数组（0 粒子、0 rAF）；
 * - 总粒子数严格 <= SHATTER_MAX_PARTICLES (44)。
 */
export function createShatterParticles(params: CreateShatterParticlesParams): ShatterParticle[] {
  if (params.reducedMotion) return [];
  const validTargets = params.distractorRects.filter((item) => isValidRect(item.rect));
  if (validTargets.length === 0) return [];

  const totalBudget = computeParticleBudget(validTargets.length, params.maxParticles);
  if (totalBudget <= 0) return [];

  const rng = params.rng ?? Math.random;
  const { palette } = params;
  const epicenter = isValidRect(params.epicenterRect) ? params.epicenterRect : null;
  const epiCx = epicenter ? epicenter.left + epicenter.width * 0.5 : validTargets[0].rect.left + validTargets[0].rect.width * 0.5;
  const epiCy = epicenter ? epicenter.top + epicenter.height * 0.5 : validTargets[0].rect.top + validTargets[0].rect.height * 0.5;

  const epicenterSparkCount = epicenter && totalBudget >= 18 ? Math.min(6, Math.floor(totalBudget * 0.16)) : 0;
  const distractorBudget = Math.max(0, totalBudget - epicenterSparkCount);

  const shardColors = [
    palette.emerald,
    palette.accent,
    palette.emeraldGlow,
    palette.accent2,
    palette.platinum,
    palette.accent3
  ];
  const sparkColors = [
    palette.platinum,
    palette.emeraldGlow,
    palette.emerald,
    palette.accent3,
    palette.accent
  ];

  const particles: ShatterParticle[] = [];

  for (let t = 0; t < validTargets.length; t += 1) {
    const target = validTargets[t];
    const baseShare = Math.floor(distractorBudget / validTargets.length);
    const remainder = distractorBudget % validTargets.length;
    const countForRect = baseShare + (t < remainder ? 1 : 0);
    const { rect, delayMs, relativeIndex } = target;
    const clampedDelay = clamp(Math.round(delayMs || 0), 0, 100);
    const dirY = relativeIndex === 0 ? -1 : Math.sign(relativeIndex);

    for (let k = 0; k < countForRect; k += 1) {
      if (particles.length >= totalBudget) break;
      // 横向均匀分区 + 微随机扰动，确保整条选项卡片从左到右都有晶面迸裂
      const laneRatio = (k + 0.25 + rng() * 0.5) / Math.max(1, countForRect);
      const x = rect.left + rect.width * clamp(laneRatio, 0.06, 0.94);
      const y = rect.top + rect.height * (0.18 + rng() * 0.64);

      const dx = x - epiCx;
      const dy = y - epiCy;
      const dist = Math.hypot(dx, dy) || 1;
      const nx = dx / dist;
      const ny = dy / dist;

      // 前 ~58% 为多边形星璃碎晶，其余为璀璨星点微粒
      const isShard = k % 5 !== 1 && k % 5 !== 4;
      const lateralBias = (laneRatio - 0.5) * 2; // [-1, 1]
      const speed = isShard ? 145 + rng() * 215 : 110 + rng() * 195;

      const vx = (nx * 0.52 + lateralBias * 0.68 + (rng() - 0.5) * 0.45) * speed;
      const vy = (ny * 0.58 + dirY * 0.42 - 0.28 + (rng() - 0.5) * 0.35) * speed;

      const maxLifeAllowed = Math.max(320, SHATTER_MAX_DURATION_MS - clampedDelay);
      const lifeMs = Math.round(
        clamp(
          (isShard ? 390 + rng() * 115 : 365 + rng() * 135),
          320,
          maxLifeAllowed
        )
      );

      if (isShard) {
        particles.push({
          kind: 'shard',
          x,
          y,
          vx,
          vy,
          gravity: 500 + rng() * 240,
          drag: 0.935,
          angle: rng() * Math.PI * 2,
          spin: (rng() < 0.5 ? -1 : 1) * (4.2 + rng() * 6.8),
          size: 5.2 + rng() * 5.8,
          vertices: createShardVertices(rng),
          color: shardColors[(t * 3 + k) % shardColors.length],
          edgeColor: palette.facetStroke,
          baseAlpha: palette.isDarkSurface ? 0.94 : 0.92,
          ageMs: -clampedDelay,
          lifeMs,
          delayMs: clampedDelay
        });
      } else {
        particles.push({
          kind: 'spark',
          x,
          y,
          vx,
          vy: vy - 35,
          gravity: 210 + rng() * 150,
          drag: 0.945,
          angle: rng() * Math.PI,
          spin: (rng() < 0.5 ? -1 : 1) * (2.2 + rng() * 4.2),
          size: 3.4 + rng() * 3.4,
          vertices: [],
          color: sparkColors[(t * 2 + k) % sparkColors.length],
          edgeColor: palette.sparkCore,
          baseAlpha: palette.isDarkSurface ? 0.98 : 0.94,
          ageMs: -clampedDelay,
          lifeMs,
          delayMs: clampedDelay
        });
      }
    }
  }

  // 正确项四周的精炼星尘脉冲（呼应主角卡片星光扫光，不遮挡文字）
  if (epicenter && epicenterSparkCount > 0) {
    for (let s = 0; s < epicenterSparkCount; s += 1) {
      if (particles.length >= totalBudget) break;
      const edgeAngle = (s / epicenterSparkCount) * Math.PI * 2 + (rng() - 0.5) * 0.35;
      const rx = epicenter.width * 0.48;
      const ry = epicenter.height * 0.46;
      const x = epiCx + Math.cos(edgeAngle) * rx;
      const y = epiCy + Math.sin(edgeAngle) * ry;
      const speed = 95 + rng() * 135;

      particles.push({
        kind: 'spark',
        x,
        y,
        vx: Math.cos(edgeAngle) * speed,
        vy: Math.sin(edgeAngle) * speed - 40,
        gravity: 160 + rng() * 110,
        drag: 0.94,
        angle: rng() * Math.PI,
        spin: (rng() < 0.5 ? -1 : 1) * (3.0 + rng() * 3.8),
        size: 3.8 + rng() * 3.2,
        vertices: [],
        color: s % 2 === 0 ? palette.platinum : palette.emeraldGlow,
        edgeColor: palette.sparkCore,
        baseAlpha: 0.98,
        ageMs: 0,
        lifeMs: Math.round(370 + rng() * 110),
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
 * 在单一复用 2D Canvas 上绘制星璃碎晶与四角星尘（零 shadowBlur，120Hz 满帧）。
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

    // 前 10% 疾速亮起，后 58% 顺滑立方消隐
    const fadeIn = progress < 0.10 ? progress / 0.10 : 1;
    const fadeOut = progress > 0.42 ? Math.pow(1 - (progress - 0.42) / 0.58, 1.85) : 1;
    const alpha = p.baseAlpha * fadeIn * fadeOut;
    if (alpha <= 0.015) continue;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);

    if (p.kind === 'shard' && p.vertices.length >= 3) {
      const scale = 1 - progress * 0.44;
      const r = p.size * scale;

      ctx.beginPath();
      ctx.moveTo(p.vertices[0][0] * r, p.vertices[0][1] * r);
      for (let v = 1; v < p.vertices.length; v += 1) {
        ctx.lineTo(p.vertices[v][0] * r, p.vertices[v][1] * r);
      }
      ctx.closePath();

      ctx.fillStyle = p.color;
      ctx.fill();

      // 内切晶面高光三角，营造立体折射棱镜质感（零 blur 开销）
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(p.vertices[0][0] * r, p.vertices[0][1] * r);
      ctx.lineTo(p.vertices[1][0] * r, p.vertices[1][1] * r);
      ctx.closePath();
      ctx.fillStyle = palette.facetGleam;
      ctx.fill();

      // 细锐高光棱边
      ctx.lineWidth = 0.95;
      ctx.strokeStyle = p.edgeColor;
      ctx.stroke();
    } else {
      // 四角星芒星尘 + 中心白金高光核
      const pulse = progress < 0.25 ? 0.8 + progress * 1.4 : 1.15 - (progress - 0.25) * 1.05;
      const outerR = Math.max(1.2, p.size * Math.max(0.22, pulse));
      const innerR = outerR * 0.27;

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

      // 星核高光点
      const coreR = outerR * 0.34;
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
