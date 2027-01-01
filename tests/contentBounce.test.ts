import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AXIS_DEADZONE_PX,
  BOTTOM_EDGE_EPS,
  BOUNCE_MAX_PULL,
  BOUNCE_SHORT_MAX_PULL,
  FLING_IMPACT_MIN,
  FLING_MIN_SPEED,
  REBOUND_MAX_MS,
  REBOUND_MIN_MS,
  TOP_EDGE_EPS,
  WALL_HIT_MAX_PX,
  WALL_HIT_MIN_PX,
  canEngageEdgeDrag,
  canScrollerConsumeDelta,
  computeDecayedSpeed,
  computeReboundOffset,
  computeReleaseVelocity,
  computeWallHitPeak,
  computeWallHitRiseOffset,
  dampPull,
  getScrollEdgeState,
  invertDampPull,
  reboundDecay,
  reboundDurationMs,
  resistPull,
  resolveAxisLock,
  resolveBounceEngagement,
  stepBounceOffset
} from '@/utils/bouncePhysics';
import {
  resolveBounceTargets,
  useContentBounce
} from '@/composables/useContentBounce';
import { acquireScrollLock, releaseScrollLock } from '@/utils/scrollLock';

const ROOT = resolve(process.cwd());
const readSrc = (rel: string) => readFileSync(resolve(ROOT, rel), 'utf8');
const stripComments = (src: string) =>
  src
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');

function createMockStyle() {
  const props = new Map<string, string>();
  return {
    get transform() {
      return props.get('transform') || '';
    },
    get transition() {
      return props.get('transition') || '';
    },
    get willChange() {
      return props.get('will-change') || '';
    },
    setProperty: vi.fn((key: string, val: string) => {
      if (val === '') props.delete(key);
      else props.set(key, val);
    }),
    removeProperty: vi.fn((key: string) => {
      props.delete(key);
    }),
    hasAnyBounceProp: () =>
      props.has('transform') || props.has('transition') || props.has('will-change')
  };
}

function createMockElement(opts: {
  id?: string;
  tagName?: string;
  className?: string;
  attrs?: Record<string, string>;
  scrollTop?: number;
  scrollHeight?: number;
  clientHeight?: number;
  overflowY?: string;
  visible?: boolean;
  parentElement?: any;
  children?: any[];
}) {
  const style = createMockStyle();
  const classes = new Set((opts.className || '').split(/\s+/).filter(Boolean));
  const attrs = opts.attrs ?? {};
  const tag = (opts.tagName || 'DIV').toUpperCase();
  const getBoundingClientRect = vi.fn(() => ({
    top: 0,
    left: 0,
    width: 390,
    height: opts.clientHeight ?? 800
  }));

  const matchesSingle = (sel: string): boolean => {
    const trimmed = sel.trim();
    if (!trimmed) return false;
    if (trimmed.startsWith('#')) return opts.id === trimmed.slice(1);
    if (trimmed.startsWith('[')) {
      const m = trimmed.match(/^\[([^=\]]+)(?:="([^"]*)")?\]$/);
      if (!m) return false;
      const [, attr, expected] = m;
      if (!(attr in attrs)) return false;
      return expected === undefined ? true : attrs[attr] === expected;
    }
    if (trimmed.includes('.')) {
      const parts = trimmed.split('.').filter(Boolean);
      const startsWithDot = trimmed.startsWith('.');
      if (!startsWithDot) {
        if (parts[0].toUpperCase() !== tag) return false;
        return parts.slice(1).every((c) => classes.has(c));
      }
      return parts.every((c) => classes.has(c));
    }
    return trimmed.toUpperCase() === tag;
  };

  const el: any = {
    nodeType: 1,
    id: opts.id ?? '',
    tagName: tag,
    className: opts.className ?? '',
    classList: { contains: (c: string) => classes.has(c) },
    scrollTop: opts.scrollTop ?? 0,
    scrollHeight: opts.scrollHeight ?? 800,
    clientHeight: opts.clientHeight ?? 800,
    overflowY: opts.overflowY ?? 'visible',
    parentElement: opts.parentElement ?? null,
    firstElementChild: opts.children?.[0] ?? null,
    style,
    getBoundingClientRect,
    getClientRects: () => (opts.visible === false ? [] : [{ width: 390, height: opts.clientHeight ?? 800 }]),
    closest: (selector: string): any => {
      const list = selector.split(',');
      if (list.some(matchesSingle)) return el;
      return el.parentElement?.closest ? el.parentElement.closest(selector) : null;
    },
    querySelector: (selector: string): any => {
      for (const child of opts.children ?? []) {
        if (selector.split(',').some((s) => child.closest && child === child.closest(s))) return child;
      }
      return null;
    }
  };
  return el;
}

interface HarnessOptions {
  scrollTop?: number;
  clientHeight?: number;
  scrollHeight?: number;
  reducedMotion?: boolean;
  keyboardClass?: string;
  turning?: boolean;
  dragging?: boolean;
  innerScroller?: {
    scrollTop: number;
    clientHeight: number;
    scrollHeight: number;
    overflowY?: string;
  };
}

function createBounceHarness(opts: HarnessOptions = {}) {
  const originalWindow = (globalThis as any).window;
  const originalDoc = (globalThis as any).document;
  const originalRaf = globalThis.requestAnimationFrame;
  const originalCancelRaf = globalThis.cancelAnimationFrame;

  const docListeners: Array<{ type: string; fn: (e: any) => void; options: any }> = [];
  const winListeners: Array<{ type: string; fn: (e: any) => void }> = [];
  const rafCallbacks = new Map<number, (ts: number) => void>();
  let nextRafId = 1;
  let now = 1000;

  const content = createMockElement({
    id: 'active-content',
    className: 'page-content',
    scrollTop: 0,
    clientHeight: opts.clientHeight ?? 800,
    scrollHeight: opts.scrollHeight ?? 1600
  });

  const inner = opts.innerScroller
    ? createMockElement({
        id: 'nested-scroll',
        className: 'nested-chat-scroll',
        scrollTop: opts.innerScroller.scrollTop,
        clientHeight: opts.innerScroller.clientHeight,
        scrollHeight: opts.innerScroller.scrollHeight,
        overflowY: opts.innerScroller.overflowY ?? 'auto',
        parentElement: content
      })
    : null;

  const htmlClasses = new Set<string>(opts.keyboardClass ? [opts.keyboardClass] : []);
  let visibilityState: DocumentVisibilityState = 'visible';
  let isTurning = Boolean(opts.turning);
  let isDragging = Boolean(opts.dragging);
  let reducedMotion = Boolean(opts.reducedMotion);

  const state = {
    scrollTop: opts.scrollTop ?? 0,
    clientHeight: opts.clientHeight ?? 800,
    scrollHeight: opts.scrollHeight ?? 1600
  };

  const cancelRafSpy = vi.fn((id: number) => {
    rafCallbacks.delete(id);
  });

  globalThis.requestAnimationFrame = ((cb: FrameRequestCallback) => {
    const id = nextRafId++;
    rafCallbacks.set(id, (ts: number) => cb(ts));
    return id;
  }) as any;
  globalThis.cancelAnimationFrame = cancelRafSpy as any;

  (globalThis as any).window = {
    get scrollY() {
      return state.scrollTop;
    },
    get innerHeight() {
      return state.clientHeight;
    },
    matchMedia: (query: string) => ({
      matches: query.includes('prefers-reduced-motion') ? reducedMotion : false
    }),
    getComputedStyle: (el: any) => ({
      overflowY: el?.overflowY ?? 'visible'
    }),
    addEventListener: (type: string, fn: (e: any) => void) => {
      winListeners.push({ type, fn });
    },
    removeEventListener: (type: string, fn: (e: any) => void) => {
      const idx = winListeners.findIndex((l) => l.type === type && l.fn === fn);
      if (idx >= 0) winListeners.splice(idx, 1);
    },
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis)
  };

  (globalThis as any).document = {
    get visibilityState() {
      return visibilityState;
    },
    documentElement: {
      classList: {
        contains: (c: string) => htmlClasses.has(c),
        add: (c: string) => void htmlClasses.add(c),
        remove: (c: string) => void htmlClasses.delete(c)
      },
      get scrollTop() {
        return state.scrollTop;
      },
      get clientHeight() {
        return state.clientHeight;
      },
      get scrollHeight() {
        return state.scrollHeight;
      }
    },
    body: {
      get scrollTop() {
        return state.scrollTop;
      },
      get clientHeight() {
        return state.clientHeight;
      },
      get scrollHeight() {
        return state.scrollHeight;
      }
    },
    addEventListener: (type: string, fn: (e: any) => void, options?: any) => {
      docListeners.push({ type, fn, options });
    },
    removeEventListener: (type: string, fn: (e: any) => void) => {
      const idx = docListeners.findIndex((l) => l.type === type && l.fn === fn);
      if (idx >= 0) docListeners.splice(idx, 1);
    },
    querySelector: (sel: string) => {
      if (isTurning && sel.includes('.is-turning')) return {};
      if (isDragging && sel.includes('.is-dragging')) return {};
      return null;
    },
    querySelectorAll: (sel: string) => {
      if (sel.includes('.page-content')) return [content];
      return [];
    },
    elementFromPoint: () => content
  };

  const emitDoc = (type: string, event: any = {}) => {
    for (const l of [...docListeners]) {
      if (l.type === type) l.fn(event);
    }
  };
  const emitWin = (type: string, event: any = {}) => {
    for (const l of [...winListeners]) {
      if (l.type === type) l.fn(event);
    }
  };

  const stepRaf = (deltaMs = 16) => {
    now += deltaMs;
    const entries = [...rafCallbacks.entries()];
    rafCallbacks.clear();
    for (const [, cb] of entries) cb(now);
  };

  const flushAllRaf = (stepMs = 40, maxSteps = 30) => {
    let count = 0;
    while (rafCallbacks.size > 0 && count < maxSteps) {
      stepRaf(stepMs);
      count++;
    }
  };

  const restore = () => {
    globalThis.requestAnimationFrame = originalRaf;
    globalThis.cancelAnimationFrame = originalCancelRaf;
    (globalThis as any).window = originalWindow;
    (globalThis as any).document = originalDoc;
  };

  return {
    content,
    inner,
    state,
    docListeners,
    winListeners,
    rafCallbacks,
    cancelRafSpy,
    setTurning: (v: boolean) => { isTurning = v; },
    setDragging: (v: boolean) => { isDragging = v; },
    setReducedMotion: (v: boolean) => { reducedMotion = v; },
    setVisibility: (v: DocumentVisibilityState) => { visibilityState = v; },
    addHtmlClass: (c: string) => htmlClasses.add(c),
    emitDoc,
    emitWin,
    stepRaf,
    flushAllRaf,
    restore
  };
}

function parseTranslateY(transform: string): number {
  const m = transform.match(/translate3d\(0,\s*(-?\d+(?:\.\d+)?)px,\s*0\)/);
  return m ? Number(m[1]) : Number.NaN;
}

describe('Phase A3-4b-3 bouncePhysics pure math & gesture rules', () => {
  it('1. 渐近双曲阻尼曲线严格单调递增、阻力递增且上限钳制在 64–84px 甜点区间', () => {
    expect(BOUNCE_MAX_PULL).toBeGreaterThanOrEqual(64);
    expect(BOUNCE_MAX_PULL).toBeLessThanOrEqual(84);
    expect(dampPull(0)).toBe(0);
    expect(dampPull(-100)).toBe(0);
    expect(dampPull(Number.NaN)).toBe(0);
    expect(resistPull(120)).toBeCloseTo(dampPull(120), 6);

    const samples = [10, 40, 80, 150, 300, 600, 1200, 4000];
    let prev = 0;
    let prevSlope = Infinity;
    let prevPull = 0;
    for (const pull of samples) {
      const y = dampPull(pull);
      expect(y).toBeGreaterThan(prev);
      expect(y).toBeLessThan(BOUNCE_MAX_PULL);
      const slope = (y - prev) / (pull - prevPull);
      expect(slope).toBeLessThan(prevSlope);
      prevSlope = slope;
      prev = y;
      prevPull = pull;
    }

    // 解析反函数往返精度，支撑回弹中途无缝接管
    for (const pull of [15, 60, 180, 420]) {
      const offset = dampPull(pull);
      expect(invertDampPull(offset)).toBeCloseTo(pull, 5);
    }
  });

  it('2. 方向锁与死区判定：死区内保持 null，离开死区横向占优则锁定 x 永久让权', () => {
    expect(AXIS_DEADZONE_PX).toBeGreaterThanOrEqual(6);
    expect(AXIS_DEADZONE_PX).toBeLessThanOrEqual(8);
    expect(resolveAxisLock(0, 0)).toBeNull();
    expect(resolveAxisLock(5, 4)).toBeNull();
    expect(resolveAxisLock(-5.9, 5.9)).toBeNull();
    expect(resolveAxisLock(8, 7)).toBe('x');
    expect(resolveAxisLock(-12, 4)).toBe('x');
    expect(resolveAxisLock(6, 7)).toBe('y');
    expect(resolveAxisLock(6, 6)).toBe('y');
  });

  it('3. 顶/底滚动边界精确判定（兼容高 DPR 浮点残留）与短页防底部露馅策略', () => {
    // 顶部容差 <= TOP_EDGE_EPS (2.5px，覆盖 DPR=3 亚像素残留)
    expect(getScrollEdgeState({ scrollTop: 0, clientHeight: 800, scrollHeight: 1600 })).toEqual({
      scrollable: true,
      atTop: true,
      atBottom: false
    });
    expect(getScrollEdgeState({ scrollTop: 1.5, clientHeight: 800, scrollHeight: 1600 }).atTop).toBe(true);
    expect(getScrollEdgeState({ scrollTop: TOP_EDGE_EPS, clientHeight: 800, scrollHeight: 1600 }).atTop).toBe(true);
    expect(getScrollEdgeState({ scrollTop: TOP_EDGE_EPS + 0.5, clientHeight: 800, scrollHeight: 1600 }).atTop).toBe(false);

    // 底部容差 scrollTop + clientHeight >= scrollHeight - BOTTOM_EDGE_EPS
    expect(getScrollEdgeState({ scrollTop: 800 - BOTTOM_EDGE_EPS, clientHeight: 800, scrollHeight: 1600 }).atBottom).toBe(true);
    expect(getScrollEdgeState({ scrollTop: 800 - BOTTOM_EDGE_EPS - 0.5, clientHeight: 800, scrollHeight: 1600 }).atBottom).toBe(false);

    // 可滚页顶/底双向接入，中段返回 null
    const mid = getScrollEdgeState({ scrollTop: 300, clientHeight: 800, scrollHeight: 1600 });
    expect(resolveBounceEngagement(mid, 40)).toBeNull();
    expect(resolveBounceEngagement(mid, -40)).toBeNull();

    const top = getScrollEdgeState({ scrollTop: 0, clientHeight: 800, scrollHeight: 1600 });
    expect(resolveBounceEngagement(top, 30)).toEqual({ edge: 'top', maxPull: BOUNCE_MAX_PULL });
    expect(resolveBounceEngagement(top, -30)).toBeNull();

    const bottom = getScrollEdgeState({ scrollTop: 800, clientHeight: 800, scrollHeight: 1600 });
    expect(resolveBounceEngagement(bottom, -30)).toEqual({ edge: 'bottom', maxPull: BOUNCE_MAX_PULL });
    expect(resolveBounceEngagement(bottom, 30)).toBeNull();

    // 短页/不可滚页（如 AI 首页）：禁止底部上拉露白，仅顶部克制微阻尼轻拉
    const shortPage = getScrollEdgeState({ scrollTop: 0, clientHeight: 800, scrollHeight: 800 });
    expect(shortPage.scrollable).toBe(false);
    expect(resolveBounceEngagement(shortPage, -40)).toBeNull();
    expect(resolveBounceEngagement(shortPage, 40)).toEqual({ edge: 'top', maxPull: BOUNCE_SHORT_MAX_PULL });
  });

  it('4. 嵌套可滚子容器智能方向判定与临界阻尼回弹曲线单调无过冲', () => {
    const innerMid = { scrollTop: 100, clientHeight: 240, scrollHeight: 640 };
    expect(canScrollerConsumeDelta(innerMid, 20)).toBe(true);
    expect(canScrollerConsumeDelta(innerMid, -20)).toBe(true);

    const innerTop = { scrollTop: 0, clientHeight: 240, scrollHeight: 640 };
    expect(canScrollerConsumeDelta(innerTop, -20)).toBe(true);
    expect(canScrollerConsumeDelta(innerTop, 20)).toBe(false);

    const innerBottom = { scrollTop: 400, clientHeight: 240, scrollHeight: 640 };
    expect(canScrollerConsumeDelta(innerBottom, 20)).toBe(true);
    expect(canScrollerConsumeDelta(innerBottom, -20)).toBe(false);

    // 临界阻尼回弹时长在 280–360ms，严格单调归零无过冲
    expect(reboundDurationMs(10)).toBeGreaterThanOrEqual(REBOUND_MIN_MS);
    expect(reboundDurationMs(BOUNCE_MAX_PULL)).toBeLessThanOrEqual(REBOUND_MAX_MS);
    expect(reboundDecay(0)).toBe(1);
    expect(reboundDecay(1)).toBe(0);

    let prev = 60;
    for (const t of [40, 80, 120, 180, 240, 300, 350]) {
      const next = computeReboundOffset(60, t, 340);
      expect(next).toBeGreaterThanOrEqual(0);
      expect(next).toBeLessThanOrEqual(prev);
      prev = next;
    }
    expect(computeReboundOffset(60, 340, 340)).toBe(0);
    expect(computeReboundOffset(-55, 340, 340)).toBe(0);

    // 拖拽单步演进：拉出 -> 回推 -> 反手再拉零跳变 -> 推过零点退出
    const s1 = stepBounceOffset(0, 0, 'top', 100);
    expect(s1.offset).toBeCloseTo(dampPull(100), 5);
    const s2 = stepBounceOffset(s1.offset, s1.virtualPull, 'top', -10);
    expect(s2.offset).toBeCloseTo(s1.offset - 10, 5);
    const s3 = stepBounceOffset(s2.offset, s2.virtualPull, 'top', 10);
    expect(s3.offset).toBeGreaterThan(s2.offset);
    const s4 = stepBounceOffset(s3.offset, s3.virtualPull, 'top', -200);
    expect(s4).toEqual({ offset: 0, virtualPull: 0, exited: true });

    // 合成器让权判定
    expect(canEngageEdgeDrag(false, false)).toBe(false);
    expect(canEngageEdgeDrag(true, false)).toBe(true);
    expect(canEngageEdgeDrag(false, true)).toBe(true);
  });
});

describe('Phase A3-4b-3 useContentBounce DOM, gestures & lifecycle', () => {
  afterEach(() => {
    releaseScrollLock('test-bounce-lock');
  });

  it('5. 页面中段正常滑动零阻塞、零 getBoundingClientRect、零 transform/will-change 写入', () => {
    const h = createBounceHarness({ scrollTop: 320, clientHeight: 800, scrollHeight: 1600 });
    try {
      const dispose = useContentBounce();
      const preventDefault = vi.fn();

      h.emitDoc('touchstart', { touches: [{ clientX: 160, clientY: 300 }], target: h.content });
      h.emitDoc('touchmove', { touches: [{ clientX: 160, clientY: 360 }], cancelable: true, preventDefault });
      h.emitDoc('touchmove', { touches: [{ clientX: 160, clientY: 420 }], cancelable: false, preventDefault });
      h.flushAllRaf();
      h.emitDoc('touchend', {});

      expect(preventDefault).not.toHaveBeenCalled();
      expect(h.content.getBoundingClientRect).not.toHaveBeenCalled();
      expect(h.content.style.hasAnyBounceProp()).toBe(false);
      dispose();
    } finally {
      h.restore();
    }
  });

  it('6. 方向锁横向占优后本次手势永久让权，绝不中途抢夺切 Tab 或横滑卡片', () => {
    const h = createBounceHarness({ scrollTop: 0, clientHeight: 800, scrollHeight: 1600 });
    try {
      const dispose = useContentBounce();
      const preventDefault = vi.fn();

      h.emitDoc('touchstart', { touches: [{ clientX: 100, clientY: 200 }], target: h.content });
      // 横向占优（dx=14, dy=4）锁定 'x'
      h.emitDoc('touchmove', { touches: [{ clientX: 114, clientY: 204 }], cancelable: true, preventDefault });
      // 随后手指大幅向下偏移，仍必须永久让权给横向手势
      h.emitDoc('touchmove', { touches: [{ clientX: 120, clientY: 360 }], cancelable: true, preventDefault });
      h.flushAllRaf();
      h.emitDoc('touchend', {});

      expect(preventDefault).not.toHaveBeenCalled();
      expect(h.content.style.transform).toBe('');
      expect(h.content.style.willChange).toBe('');
      dispose();
    } finally {
      h.restore();
    }
  });

  it('7. 顶/底边界拉动与单帧 rAF 回弹：纯 GPU translate3d、归位后 transform/will-change 彻底清空', () => {
    // 顶部拉动 + 归位清零
    const hTop = createBounceHarness({ scrollTop: 0, clientHeight: 800, scrollHeight: 1600 });
    try {
      const dispose = useContentBounce();
      const preventDefault = vi.fn();

      hTop.emitDoc('touchstart', { touches: [{ clientX: 160, clientY: 200 }], target: hTop.content });
      // 微小抖动（< 3px）不触发也不写入 transform
      hTop.emitDoc('touchmove', { touches: [{ clientX: 160, clientY: 202 }], cancelable: true, preventDefault });
      expect(preventDefault).not.toHaveBeenCalled();
      expect(hTop.content.style.transform).toBe('');

      // 越过死区向下拉
      hTop.emitDoc('touchmove', { touches: [{ clientX: 160, clientY: 280 }], cancelable: true, preventDefault });
      hTop.stepRaf(16);
      expect(preventDefault).toHaveBeenCalled();
      const pulledY = parseTranslateY(hTop.content.style.transform);
      expect(pulledY).toBeGreaterThan(0);
      expect(pulledY).toBeLessThan(BOUNCE_MAX_PULL);
      expect(hTop.content.style.willChange).toBe('transform');
      expect(hTop.content.style.transition).toBe('');
      expect(hTop.content.getBoundingClientRect).not.toHaveBeenCalled();

      // 松手回弹直至静止：transform、transition、will-change 必须彻底清空
      hTop.emitDoc('touchend', {});
      hTop.stepRaf(16);
      hTop.stepRaf(110);
      const midY = parseTranslateY(hTop.content.style.transform);
      expect(midY).toBeGreaterThan(0);
      expect(midY).toBeLessThan(pulledY);

      hTop.flushAllRaf(120);
      expect(hTop.content.style.transform).toBe('');
      expect(hTop.content.style.transition).toBe('');
      expect(hTop.content.style.willChange).toBe('');
      expect(hTop.content.style.hasAnyBounceProp()).toBe(false);
      dispose();
    } finally {
      hTop.restore();
    }

    // 底部拉动（负向 translate3d）+ 归位清零
    const hBottom = createBounceHarness({ scrollTop: 800, clientHeight: 800, scrollHeight: 1600 });
    try {
      const dispose = useContentBounce();
      const preventDefault = vi.fn();

      hBottom.emitDoc('touchstart', { touches: [{ clientX: 160, clientY: 500 }], target: hBottom.content });
      hBottom.emitDoc('touchmove', { touches: [{ clientX: 160, clientY: 360 }], cancelable: true, preventDefault });
      hBottom.stepRaf(16);
      expect(preventDefault).toHaveBeenCalled();
      const pulledY = parseTranslateY(hBottom.content.style.transform);
      expect(pulledY).toBeLessThan(0);
      expect(Math.abs(pulledY)).toBeLessThan(BOUNCE_MAX_PULL);

      hBottom.emitDoc('touchend', {});
      hBottom.flushAllRaf(120);
      expect(hBottom.content.style.transform).toBe('');
      expect(hBottom.content.style.willChange).toBe('');
      dispose();
    } finally {
      hBottom.restore();
    }
  });

  it('8. 回弹中途手指再次按下无缝接管当前位置，不闪跳归零且可继续流畅拉伸', () => {
    const h = createBounceHarness({ scrollTop: 0, clientHeight: 800, scrollHeight: 1600 });
    try {
      const dispose = useContentBounce();
      const preventDefault = vi.fn();

      // 先拉出一段并松手进入回弹
      h.emitDoc('touchstart', { touches: [{ clientX: 160, clientY: 200 }], target: h.content });
      h.emitDoc('touchmove', { touches: [{ clientX: 160, clientY: 380 }], cancelable: true, preventDefault });
      h.stepRaf(16);
      h.emitDoc('touchend', {});
      // 推进至回弹中段（尚未归零）
      h.stepRaf(16);
      h.stepRaf(90);
      const caughtY = parseTranslateY(h.content.style.transform);
      expect(caughtY).toBeGreaterThan(5);

      // 回弹中途手指按下：立刻冻结回弹 rAF，当前位移保持纹丝不动不闪跳
      h.emitDoc('touchstart', { touches: [{ clientX: 160, clientY: 260 }], target: h.content });
      expect(h.cancelRafSpy).toHaveBeenCalled();
      expect(parseTranslateY(h.content.style.transform)).toBeCloseTo(caughtY, 2);

      // 继续向下拉 40px：从 caughtY 平滑增长
      h.emitDoc('touchmove', { touches: [{ clientX: 160, clientY: 300 }], cancelable: true, preventDefault });
      h.stepRaf(16);
      const continuedY = parseTranslateY(h.content.style.transform);
      expect(continuedY).toBeGreaterThan(caughtY);

      // 再次松手彻底归零清空
      h.emitDoc('touchend', {});
      h.flushAllRaf(120);
      expect(h.content.style.transform).toBe('');
      expect(h.content.style.willChange).toBe('');
      dispose();
    } finally {
      h.restore();
    }
  });

  it('9. 短页（如 AI 首页）防露馅：底部上拉完全不触发，顶部轻拉受限于微阻尼上限', () => {
    const h = createBounceHarness({ scrollTop: 0, clientHeight: 800, scrollHeight: 800 });
    try {
      const dispose = useContentBounce();
      const preventUp = vi.fn();

      // 底部上拉必须静默
      h.emitDoc('touchstart', { touches: [{ clientX: 160, clientY: 500 }], target: h.content });
      h.emitDoc('touchmove', { touches: [{ clientX: 160, clientY: 320 }], cancelable: true, preventDefault: preventUp });
      h.flushAllRaf();
      expect(preventUp).not.toHaveBeenCalled();
      expect(h.content.style.transform).toBe('');

      // 顶部轻拉允许且不超过短页微阻尼上限
      const preventDown = vi.fn();
      h.emitDoc('touchstart', { touches: [{ clientX: 160, clientY: 200 }], target: h.content });
      h.emitDoc('touchmove', { touches: [{ clientX: 160, clientY: 600 }], cancelable: true, preventDefault: preventDown });
      h.stepRaf(16);
      const y = parseTranslateY(h.content.style.transform);
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThanOrEqual(BOUNCE_SHORT_MAX_PULL);

      h.emitDoc('touchend', {});
      h.flushAllRaf(120);
      expect(h.content.style.hasAnyBounceProp()).toBe(false);
      dispose();
    } finally {
      h.restore();
    }
  });

  it('10. 嵌套可滚子容器未触边绝不抢滑，触边后外层可自然接管', () => {
    const h = createBounceHarness({
      scrollTop: 0,
      clientHeight: 800,
      scrollHeight: 1600,
      innerScroller: { scrollTop: 120, clientHeight: 220, scrollHeight: 600, overflowY: 'auto' }
    });
    try {
      const dispose = useContentBounce();
      const preventMid = vi.fn();

      // 子容器尚未到顶（scrollTop=120），向下拉必须让权给子容器
      h.emitDoc('touchstart', { touches: [{ clientX: 160, clientY: 200 }], target: h.inner });
      h.emitDoc('touchmove', { touches: [{ clientX: 160, clientY: 280 }], cancelable: true, preventDefault: preventMid });
      h.flushAllRaf();
      expect(preventMid).not.toHaveBeenCalled();
      expect(h.content.style.transform).toBe('');

      // 当子容器已滚到顶（scrollTop=0），外层页也在顶 -> 向下拉允许外层橡皮筋优雅接管
      h.inner.scrollTop = 0;
      const preventAtTop = vi.fn();
      h.emitDoc('touchstart', { touches: [{ clientX: 160, clientY: 200 }], target: h.inner });
      h.emitDoc('touchmove', { touches: [{ clientX: 160, clientY: 280 }], cancelable: true, preventDefault: preventAtTop });
      h.stepRaf(16);
      expect(preventAtTop).toHaveBeenCalled();
      expect(parseTranslateY(h.content.style.transform)).toBeGreaterThan(0);

      h.emitDoc('touchend', {});
      h.flushAllRaf(120);
      dispose();
    } finally {
      h.restore();
    }
  });

  it('11. 滑块、输入、悬浮球、长按拖拽、scrollLock、多指触摸与低动效全场景无条件让权', () => {
    const h = createBounceHarness({ scrollTop: 0, clientHeight: 800, scrollHeight: 1600 });
    try {
      const dispose = useContentBounce();

      // A. 输入框、设置页滑块、角色滑块、三颗悬浮球、data-no-bounce
      const exemptTargets = [
        createMockElement({ tagName: 'INPUT' }),
        createMockElement({ tagName: 'TEXTAREA' }),
        createMockElement({ tagName: 'SELECT' }),
        createMockElement({ tagName: 'UNI-SLIDER', className: 'dim-slider' }),
        createMockElement({ className: 'player-slider', attrs: { role: 'slider' } }),
        createMockElement({ className: 'music-orb' }),
        createMockElement({ className: 'ai-agent-orb-root' }),
        createMockElement({ className: 'session-mistake-root' }),
        createMockElement({ attrs: { 'data-no-bounce': '' } })
      ];
      for (const target of exemptTargets) {
        const pd = vi.fn();
        h.emitDoc('touchstart', { touches: [{ clientX: 100, clientY: 200 }], target });
        h.emitDoc('touchmove', { touches: [{ clientX: 100, clientY: 300 }], cancelable: true, preventDefault: pd });
        h.flushAllRaf();
        expect(pd).not.toHaveBeenCalled();
        expect(h.content.style.transform).toBe('');
      }

      // B. 首页卡片长按拖拽态 (.is-dragging) 让权
      h.setDragging(true);
      const pdDrag = vi.fn();
      h.emitDoc('touchstart', { touches: [{ clientX: 100, clientY: 200 }], target: h.content });
      h.emitDoc('touchmove', { touches: [{ clientX: 100, clientY: 300 }], cancelable: true, preventDefault: pdDrag });
      h.flushAllRaf();
      expect(pdDrag).not.toHaveBeenCalled();
      h.setDragging(false);

      // C. scrollLock 激活时橡皮筋完全静默（不产生位移也不进入 drag 态）；回弹中途锁定时立即清空样式防 fixed 弹窗劫持
      const pdLock = vi.fn();
      const unlock = acquireScrollLock('test-bounce-lock');
      h.emitDoc('touchstart', { touches: [{ clientX: 100, clientY: 200 }], target: h.content });
      h.emitDoc('touchmove', { touches: [{ clientX: 100, clientY: 300 }], cancelable: true, preventDefault: pdLock });
      h.flushAllRaf();
      expect(h.content.style.hasAnyBounceProp()).toBe(false);
      expect((globalThis as any).window.__bounce?.mode).toBe('none');
      unlock();

      // 拉出后中途开启 scrollLock -> 立即清零
      const pdBeforeLock = vi.fn();
      h.emitDoc('touchstart', { touches: [{ clientX: 100, clientY: 200 }], target: h.content });
      h.emitDoc('touchmove', { touches: [{ clientX: 100, clientY: 300 }], cancelable: true, preventDefault: pdBeforeLock });
      h.stepRaf(16);
      expect(parseTranslateY(h.content.style.transform)).toBeGreaterThan(0);
      h.emitDoc('touchend', {});
      const unlockMid = acquireScrollLock('test-bounce-lock');
      h.stepRaf(16);
      expect(h.content.style.hasAnyBounceProp()).toBe(false);
      unlockMid();

      // D. 多指触摸立即终止拖拽并优雅回弹归零
      const pdMulti = vi.fn();
      h.emitDoc('touchstart', { touches: [{ clientX: 100, clientY: 200 }], target: h.content });
      h.emitDoc('touchmove', { touches: [{ clientX: 100, clientY: 320 }], cancelable: true, preventDefault: pdMulti });
      h.stepRaf(16);
      expect(parseTranslateY(h.content.style.transform)).toBeGreaterThan(0);
      h.emitDoc('touchmove', {
        touches: [{ clientX: 100, clientY: 320 }, { clientX: 200, clientY: 320 }],
        cancelable: true,
        preventDefault: pdMulti
      });
      h.flushAllRaf(120);
      expect(h.content.style.hasAnyBounceProp()).toBe(false);

      // E. prefers-reduced-motion: reduce 静默关闭
      h.setReducedMotion(true);
      const pdReduced = vi.fn();
      h.emitDoc('touchstart', { touches: [{ clientX: 100, clientY: 200 }], target: h.content });
      h.emitDoc('touchmove', { touches: [{ clientX: 100, clientY: 320 }], cancelable: true, preventDefault: pdReduced });
      h.flushAllRaf();
      expect(pdReduced).not.toHaveBeenCalled();
      expect(h.content.style.transform).toBe('');
      h.setReducedMotion(false);

      // F. 软键盘打开态（keyboard-chat / keyboard-open）完全静默
      h.addHtmlClass('keyboard-chat');
      const pdKb = vi.fn();
      h.emitDoc('touchstart', { touches: [{ clientX: 100, clientY: 200 }], target: h.content });
      h.emitDoc('touchmove', { touches: [{ clientX: 100, clientY: 320 }], cancelable: true, preventDefault: pdKb });
      h.flushAllRaf();
      expect(pdKb).not.toHaveBeenCalled();
      dispose();
    } finally {
      h.restore();
    }
  });

  it('12. 挂载点隔离（零 fixed 劫持）与页面隐藏 / 组件卸载 100% 清理监听器与样式', () => {
    // 隐藏的 index tab-panel 不得遮蔽顶层二级页（如 settings.vue）的 .page-content
    const hiddenTab = createMockElement({ id: 'hidden-tab', className: 'tab-panel is-on', visible: false });
    const settingsBody = createMockElement({ id: 'settings-body', className: 'page-content settings-body', visible: true });
    const starmapPage = createMockElement({ id: 'starmap', className: 'page starmap-page', visible: true });

    const docSettings = {
      querySelector: (sel: string) => (sel === '.tab-panel.is-on' ? hiddenTab : null),
      querySelectorAll: (sel: string) => {
        if (sel === '.tab-panel.is-on') return [hiddenTab];
        if (sel === '.page-content') return [settingsBody];
        return [];
      }
    } as unknown as Document;
    expect(resolveBounceTargets(docSettings)).toEqual([settingsBody]);

    const docStarmap = {
      querySelector: () => null,
      querySelectorAll: (sel: string) => (sel === '.page' ? [starmapPage] : [])
    } as unknown as Document;
    expect(resolveBounceTargets(docStarmap)).toEqual([]);

    // 卸载与页面隐藏清零：移除全部监听、取消 rAF、清空节点样式
    const h = createBounceHarness({ scrollTop: 0, clientHeight: 800, scrollHeight: 1600 });
    try {
      const dispose = useContentBounce();
      expect(h.docListeners.length).toBe(6);
      expect(h.winListeners.length).toBe(4);

      // 拉出后触发页面隐藏（visibilitychange: hidden）立即清零
      const pd = vi.fn();
      h.emitDoc('touchstart', { touches: [{ clientX: 100, clientY: 200 }], target: h.content });
      h.emitDoc('touchmove', { touches: [{ clientX: 100, clientY: 320 }], cancelable: true, preventDefault: pd });
      h.stepRaf(16);
      expect(parseTranslateY(h.content.style.transform)).toBeGreaterThan(0);

      h.setVisibility('hidden');
      h.emitDoc('visibilitychange', {});
      expect(h.content.style.hasAnyBounceProp()).toBe(false);

      // 路由切换（hashchange）与 pagehide 同样立即清零
      h.setVisibility('visible');
      h.emitDoc('touchstart', { touches: [{ clientX: 100, clientY: 200 }], target: h.content });
      h.emitDoc('touchmove', { touches: [{ clientX: 100, clientY: 320 }], cancelable: true, preventDefault: pd });
      h.stepRaf(16);
      expect(parseTranslateY(h.content.style.transform)).toBeGreaterThan(0);
      h.emitWin('hashchange', {});
      expect(h.content.style.hasAnyBounceProp()).toBe(false);

      // 再拉出进入回弹中途直接 dispose()（模拟 onHide / onUnmounted）
      h.emitDoc('touchstart', { touches: [{ clientX: 100, clientY: 200 }], target: h.content });
      h.emitDoc('touchmove', { touches: [{ clientX: 100, clientY: 320 }], cancelable: true, preventDefault: pd });
      h.stepRaf(16);
      h.emitDoc('touchend', {});
      expect(h.rafCallbacks.size).toBeGreaterThan(0);

      dispose();
      expect(h.docListeners.length).toBe(0);
      expect(h.winListeners.length).toBe(0);
      expect(h.rafCallbacks.size).toBe(0);
      expect(h.content.style.hasAnyBounceProp()).toBe(false);
    } finally {
      h.restore();
    }
  });

  it('13. 工程红线与 App.vue 生命周期守卫：零 getBoundingClientRect、零非法 CSS 过渡、onHide/onUnmounted 闭环', () => {
    const physicsSrc = stripComments(readSrc('src/utils/bouncePhysics.ts'));
    const bounceSrc = stripComments(readSrc('src/composables/useContentBounce.ts'));
    const appSrc = stripComments(readSrc('src/App.vue'));
    const glassCardSrc = stripComments(readSrc('src/components/settings/SettingsGlassCard.vue'));

    for (const [name, src] of [
      ['bouncePhysics.ts', physicsSrc],
      ['useContentBounce.ts', bounceSrc],
      ['App.vue', appSrc],
      ['SettingsGlassCard.vue', glassCardSrc]
    ]) {
      expect(src, `${name} must not use v-html/innerHTML`).not.toMatch(/v-html|\.innerHTML/);
      expect(src, `${name} must not transition backdrop-filter/border-radius/filter`).not.toMatch(
        /transition\s*:[^;]*(?:backdrop-filter|border-radius|\bfilter\b)/i
      );
    }

    // 橡皮筋热路径零 getBoundingClientRect 强制回流
    expect(physicsSrc).not.toContain('getBoundingClientRect');
    expect(bounceSrc).not.toContain('getBoundingClientRect');

    // App.vue 在 onHide / onUnmounted 完整清理，SettingsGlassCard 滑块显式声明 data-no-bounce
    expect(appSrc).toContain('onHide');
    expect(appSrc).toContain('onUnmounted');
    expect(appSrc).toContain('unmountContentBounce');
    expect(glassCardSrc).toContain('data-no-bounce');
  });

  it('14. 连续 10 次顶下拉与连续 10 次底上拉零哑火（含高 DPR 亚像素残留与慢速多步拉动）', () => {
    // 顶部连续 10 次（含 scrollTop=1.5px 浮点残留）
    const hTop = createBounceHarness({ scrollTop: 1.5, clientHeight: 800, scrollHeight: 1600 });
    try {
      const dispose = useContentBounce();
      for (let round = 1; round <= 10; round++) {
        const pd = vi.fn();
        hTop.emitDoc('touchstart', { touches: [{ clientX: 180, clientY: 220 }], target: hTop.content, timeStamp: round * 1000 });
        // 模拟真实高刷手机小步缓慢下拉（每步 2px，测试 3px 抢先 preventDefault 不被系统吞掉）
        for (let step = 1; step <= 25; step++) {
          hTop.emitDoc('touchmove', {
            touches: [{ clientX: 180, clientY: 220 + step * 2 }],
            cancelable: true,
            preventDefault: pd,
            timeStamp: round * 1000 + step * 8
          });
        }
        hTop.stepRaf(16);
        const y = parseTranslateY(hTop.content.style.transform);
        expect(y, `top pull #${round} must engage`).toBeGreaterThan(5);
        expect(pd, `top pull #${round} must preventDefault`).toHaveBeenCalled();

        hTop.emitDoc('touchend', {});
        hTop.flushAllRaf(120);
        expect(hTop.content.style.hasAnyBounceProp(), `top pull #${round} must clear styles`).toBe(false);
      }
      dispose();
    } finally {
      hTop.restore();
    }

    // 底部连续 10 次（含距底 1.5px 浮点残留）
    const hBot = createBounceHarness({ scrollTop: 798.5, clientHeight: 800, scrollHeight: 1600 });
    try {
      const dispose = useContentBounce();
      for (let round = 1; round <= 10; round++) {
        const pd = vi.fn();
        hBot.emitDoc('touchstart', { touches: [{ clientX: 180, clientY: 600 }], target: hBot.content, timeStamp: round * 1000 });
        for (let step = 1; step <= 25; step++) {
          hBot.emitDoc('touchmove', {
            touches: [{ clientX: 180, clientY: 600 - step * 2 }],
            cancelable: true,
            preventDefault: pd,
            timeStamp: round * 1000 + step * 8
          });
        }
        hBot.stepRaf(16);
        const y = parseTranslateY(hBot.content.style.transform);
        expect(y, `bottom pull #${round} must engage negatively`).toBeLessThan(-5);
        expect(pd, `bottom pull #${round} must preventDefault`).toHaveBeenCalled();

        hBot.emitDoc('touchend', {});
        hBot.flushAllRaf(120);
        expect(hBot.content.style.hasAnyBounceProp(), `bottom pull #${round} must clear styles`).toBe(false);
      }
      dispose();
    } finally {
      hBot.restore();
    }
  });

  it('15. 高速惯性撞顶墙/撞底墙按速度成比例触发弹性回弹，低速与短页绝不误触且归位清空样式', () => {
    // 纯函数验证：速度采样、衰减、撞墙深度随速度单调递增且钳制在 [WALL_HIT_MIN_PX, WALL_HIT_MAX_PX]
    expect(computeReleaseVelocity([{ y: 500, t: 100 }, { y: 380, t: 160 }])).toBeCloseTo(2.0, 4);
    expect(computeReleaseVelocity([{ y: 200, t: 100 }, { y: 320, t: 160 }])).toBeCloseTo(-2.0, 4);
    expect(computeDecayedSpeed(2.0, 0)).toBe(2.0);
    expect(computeDecayedSpeed(2.0, 260)).toBeLessThan(1.0);
    expect(computeWallHitPeak(FLING_IMPACT_MIN - 0.02)).toBe(0);

    const slowPeak = computeWallHitPeak(0.35);
    const midPeak = computeWallHitPeak(1.0);
    const fastPeak = computeWallHitPeak(2.5);
    expect(slowPeak).toBeGreaterThanOrEqual(WALL_HIT_MIN_PX);
    expect(midPeak).toBeGreaterThan(slowPeak);
    expect(fastPeak).toBeGreaterThan(midPeak);
    expect(fastPeak).toBeLessThanOrEqual(WALL_HIT_MAX_PX);
    expect(computeWallHitRiseOffset('top', 40, 135, 135)).toBeCloseTo(40, 4);
    expect(computeWallHitRiseOffset('bottom', 40, 135, 135)).toBeCloseTo(-40, 4);

    // 端到端场景 A：高速下滑惯性撞顶墙 -> 先压出正位移再回弹归零清空样式，且速度越快顶出越深
    const runWallHit = (startScrollTop: number, startY: number, endY: number, dtMs: number, targetScrollOnHit: number) => {
      const h = createBounceHarness({ scrollTop: startScrollTop, clientHeight: 800, scrollHeight: 2400 });
      try {
        const dispose = useContentBounce();
        const pd = vi.fn();
        h.emitDoc('touchstart', { touches: [{ clientX: 180, clientY: startY }], target: h.content, timeStamp: 100 });
        h.emitDoc('touchmove', { touches: [{ clientX: 180, clientY: endY }], cancelable: false, preventDefault: pd, timeStamp: 100 + dtMs });
        expect(pd).not.toHaveBeenCalled();
        h.emitDoc('touchend', {});

        // 模拟原生惯性快速滚动直至撞墙
        h.state.scrollTop = targetScrollOnHit;
        h.emitDoc('scroll', {});

        // 推进起跳阶段拿到最大位移峰值
        let maxAbs = 0;
        let peakSign = 0;
        for (let i = 0; i < 12 && h.rafCallbacks.size > 0; i++) {
          h.stepRaf(25);
          const y = parseTranslateY(h.content.style.transform);
          if (Number.isFinite(y) && Math.abs(y) > maxAbs) {
            maxAbs = Math.abs(y);
            peakSign = Math.sign(y);
          }
        }
        // 跑完回弹必须彻底清零
        h.flushAllRaf(120);
        expect(h.content.style.hasAnyBounceProp()).toBe(false);
        dispose();
        return { maxAbs, peakSign };
      } finally {
        h.restore();
      }
    };

    // 撞顶墙（手指下滑 -> scrollTop 冲到 0）：正向弹出，且高速 > 中速
    const topMid = runWallHit(500, 200, 250, 80, 0);     // 0.625 px/ms
    const topFast = runWallHit(500, 200, 380, 80, 0);    // 2.25 px/ms
    expect(topMid.peakSign).toBe(1);
    expect(topFast.peakSign).toBe(1);
    expect(topMid.maxAbs).toBeGreaterThanOrEqual(WALL_HIT_MIN_PX - 1);
    expect(topFast.maxAbs).toBeGreaterThan(topMid.maxAbs);

    // 撞底墙（手指上滑 -> scrollTop 冲到 1600）：负向弹出
    const bottomFast = runWallHit(1000, 600, 420, 80, 1600);
    expect(bottomFast.peakSign).toBe(-1);
    expect(bottomFast.maxAbs).toBeGreaterThanOrEqual(WALL_HIT_MIN_PX);

    // 低速慢滑到顶（< FLING_MIN_SPEED）：绝不误触发撞墙回弹
    const topSlow = runWallHit(200, 200, 215, 120, 0);   // 0.125 px/ms < 0.28
    expect(topSlow.maxAbs).toBe(0);

    // 短页不可滚（scrollHeight === clientHeight）：高速甩动绝不误触发撞墙
    const hShort = createBounceHarness({ scrollTop: 0, clientHeight: 800, scrollHeight: 800 });
    try {
      const dispose = useContentBounce();
      hShort.emitDoc('touchstart', { touches: [{ clientX: 180, clientY: 500 }], target: hShort.content, timeStamp: 100 });
      hShort.emitDoc('touchmove', { touches: [{ clientX: 180, clientY: 200 }], cancelable: false, preventDefault: vi.fn(), timeStamp: 160 });
      hShort.emitDoc('touchend', {});
      hShort.emitDoc('scroll', {});
      hShort.flushAllRaf(40);
      expect(hShort.content.style.hasAnyBounceProp()).toBe(false);
      expect((globalThis as any).window.__bounce?.mode).toBe('none');
      expect(FLING_MIN_SPEED).toBeGreaterThan(0);
      dispose();
    } finally {
      hShort.restore();
    }
  });
});
