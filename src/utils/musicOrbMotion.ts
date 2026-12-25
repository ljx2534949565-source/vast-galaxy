export interface OrbPoint {
  x: number;
  y: number;
}

export type OrbEdge = 'left' | 'right';

export interface OrbSnapResult {
  edge: OrbEdge;
  point: OrbPoint;
}

export interface OrbTrailGhost {
  x: number;
  y: number;
  alpha: number;
  scale: number;
}

export interface OrbTilt {
  x: number;
  y: number;
}

export interface Orb3DPhase {
  ringOuter: number;
  ringInner: number;
  equator: number;
  plasma: number;
  orbitA: number;
  orbitB: number;
  orbitC: number;
  precess: number;
}

export const INITIAL_ORB_3D_PHASE: Orb3DPhase = {
  ringOuter: 0,
  ringInner: 48,
  equator: 18,
  plasma: 0,
  orbitA: -28,
  orbitB: 112,
  orbitC: 236,
  precess: 0
};

export interface OrbAudioSample {
  level: number;
  bass: number;
  beat: boolean;
}

export interface OrbPulse {
  level: number;
  bass: number;
  beat: number;
}

export const EMPTY_ORB_PULSE: OrbPulse = { level: 0, bass: 0, beat: 0 };

/** 内层液态体的角速度相对断续环的比例，慢一点才像液体在晃。 */
export const BLOB_PHASE_RATIO = 0.55;

export interface OrbPhase {
  /** 断续环角度，整圈等价，可以自由取模。 */
  ring: number;
  /** 内层液态体角度，必须自己累积，不能从环的角度换算。 */
  blob: number;
}

const TWO_PI = Math.PI * 2;

function clamp01(value: unknown): number {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(1, Math.max(0, number)) : 0;
}

function clampRange(value: number, min: number, max: number): number {
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : 0;
}

function clampFrameScale(frameScale: number): number {
  return Number.isFinite(frameScale) ? Math.min(2, Math.max(0.5, frameScale)) : 1;
}

/** 把角度收进 [0,360)，避免长时间播放后数值越滚越大。 */
function wrapDegrees(value: number): number {
  const base = Number.isFinite(value) ? value : 0;
  const wrapped = base % 360;
  return wrapped < 0 ? wrapped + 360 : wrapped;
}

/**
 * 推进悬浮球的两层旋转。
 *
 * 断续环是 360° 周期图案，跨圈时角度归零看不出来；内层液态体按 0.55 倍速旋转，
 * 如果仍用「环角度 × 0.55」，一圈只转 198°，跨圈时会从 198° 直接弹回 0°，
 * 肉眼看就是转到大半圈突然复位。所以两个相位各自累积、各自取模。
 */
export function advanceOrbPhase(phase: OrbPhase, bass: number, frameScale = 1): OrbPhase {
  const scale = clampFrameScale(frameScale);
  const spin = clamp01(bass) * 5.2 * scale;
  const current = phase ?? { ring: 0, blob: 0 };
  return {
    ring: wrapDegrees(current.ring - spin),
    blob: wrapDegrees(current.blob + spin * BLOB_PHASE_RATIO)
  };
}

/** 推进 3D 轨道舞台各层角度与慢进动，全部各自累积并收进安全周期内。 */
export function advanceOrb3DPhase(
  current: Orb3DPhase,
  pulse: number,
  bass: number,
  frameScale = 1
): Orb3DPhase {
  const scale = clampFrameScale(frameScale);
  const p = clamp01(pulse);
  const b = clamp01(bass);
  const s = current ?? INITIAL_ORB_3D_PHASE;
  const precessRaw = (Number.isFinite(s.precess) ? s.precess : 0) + (0.016 + 0.055 * p) * scale;
  return {
    ringOuter: wrapDegrees(s.ringOuter - (0.18 + 5.2 * b) * scale),
    ringInner: wrapDegrees(s.ringInner + (0.24 + 3.8 * p + 2.4 * b) * scale),
    equator: wrapDegrees(s.equator - (0.14 + 2.6 * p) * scale),
    plasma: wrapDegrees(s.plasma + (0.12 + 2.1 * p + 1.8 * b) * scale),
    orbitA: wrapDegrees(s.orbitA + (0.42 + 4.6 * p) * scale),
    orbitB: wrapDegrees(s.orbitB - (0.31 + 3.5 * p) * scale),
    orbitC: wrapDegrees(s.orbitC + (0.23 + 2.9 * p + 1.4 * b) * scale),
    precess: ((precessRaw % TWO_PI) + TWO_PI) % TWO_PI
  };
}

/** 把悬浮球限制在当前可视区域内，屏幕旋转后也不会丢到屏幕外。 */
export function clampOrbPosition(
  point: OrbPoint,
  viewportWidth: number,
  viewportHeight: number,
  orbWidth: number,
  orbHeight: number,
  margin = 8
): OrbPoint {
  const maxX = Math.max(margin, viewportWidth - orbWidth - margin);
  const maxY = Math.max(margin, viewportHeight - orbHeight - margin);
  const x = Number.isFinite(point.x) ? point.x : margin;
  const y = Number.isFinite(point.y) ? point.y : margin;
  return {
    x: Math.min(maxX, Math.max(margin, x)),
    y: Math.min(maxY, Math.max(margin, y))
  };
}

/** 结合水平惯性速度预测吸附边缘（左右半屏），并把 Y 轴钳制在安全区内。 */
export function snapOrbToEdge(
  point: OrbPoint,
  viewportWidth: number,
  viewportHeight: number,
  orbWidth: number,
  orbHeight: number,
  margin = 10,
  velocityX = 0
): OrbSnapResult {
  const clamped = clampOrbPosition(point, viewportWidth, viewportHeight, orbWidth, orbHeight, margin);
  const maxX = Math.max(margin, viewportWidth - orbWidth - margin);
  const vx = clampRange(velocityX, -2.5, 2.5);
  const edge: OrbEdge = clamped.x + 0.5 * orbWidth + 120 * vx < 0.5 * viewportWidth ? 'left' : 'right';
  return {
    edge,
    point: {
      x: edge === 'left' ? margin : maxX,
      y: clamped.y
    }
  };
}

export function easeOutCubic(t: number): number {
  const u = 1 - Math.min(1, Math.max(0, t));
  return 1 - u * u * u;
}

/** 推进拖动/吸附时的残影拖尾队列（最多 maxCount 个，自动衰减并去抖）。 */
export function stepOrbTrail(
  trail: OrbTrailGhost[],
  point: OrbPoint | null | undefined,
  active: boolean,
  frameScale = 1,
  maxCount = 6,
  minDistance = 4
): OrbTrailGhost[] {
  const scale = clampFrameScale(frameScale);
  const decay = Math.pow(active ? 0.84 : 0.78, scale);
  const next: OrbTrailGhost[] = [];
  for (const item of trail) {
    const alpha = item.alpha * decay;
    if (alpha < 0.035) continue;
    next.push({
      x: item.x,
      y: item.y,
      alpha,
      scale: Math.max(0.48, item.scale - 0.045 * scale)
    });
  }
  if (active && point && Number.isFinite(point.x) && Number.isFinite(point.y)) {
    const head = next[0];
    if (!head || Math.hypot(point.x - head.x, point.y - head.y) >= minDistance) {
      next.unshift({ x: point.x, y: point.y, alpha: 0.56, scale: 0.92 });
    }
  }
  return next.slice(0, Math.max(1, maxCount));
}

/** 根据拖拽速度计算 3D 舞台倾角，松手后平滑回正至 0°。 */
export function stepOrbTilt(
  current: OrbTilt | null | undefined,
  vx: number,
  vy: number,
  dragging: boolean,
  frameScale = 1
): OrbTilt {
  const scale = clampFrameScale(frameScale);
  const curX = Number.isFinite(current?.x) ? (current as OrbTilt).x : 0;
  const curY = Number.isFinite(current?.y) ? (current as OrbTilt).y : 0;
  const targetX = dragging ? clampRange(26 * vy, -26, 26) : 0;
  const targetY = dragging ? clampRange(26 * -vx, -26, 26) : 0;
  const lerp = Math.min(1, (dragging ? 0.28 : 0.16) * scale);
  const nextY = curY + (targetY - curY) * lerp;
  const nextX = curX + (targetX - curX) * lerp;
  return {
    x: Math.abs(nextX) < 0.05 && !dragging ? 0 : nextX,
    y: Math.abs(nextY) < 0.05 && !dragging ? 0 : nextY
  };
}

export function normalizeOrbAudio(sample: Partial<OrbAudioSample> | null | undefined): OrbAudioSample {
  return {
    level: clamp01(sample?.level),
    bass: clamp01(sample?.bass),
    beat: sample?.beat === true
  };
}

/** 上升快、回落慢；节拍单独衰减，避免音频回调频率影响观感。 */
export function nextOrbPulse(current: OrbPulse, input: Partial<OrbAudioSample>): OrbPulse {
  const sample = normalizeOrbAudio(input);
  const levelRate = sample.level > current.level ? 0.42 : 0.12;
  const bassRate = sample.bass > current.bass ? 0.48 : 0.14;
  return {
    level: clamp01(current.level + (sample.level - current.level) * levelRate),
    bass: clamp01(current.bass + (sample.bass - current.bass) * bassRate),
    beat: sample.beat ? 1 : clamp01(current.beat * 0.82)
  };
}
