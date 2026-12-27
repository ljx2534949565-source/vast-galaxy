/**
 * 轻量容器级纵向边缘橡皮筋回弹（v6.1.2 实机修复版）
 *
 * 设计原则：
 * 1. 严格作用域隔离：仅对当前激活的单个 `.page-content`（兜底可见 `.page`）施加 translate3d(0, dy, 0)，
 *    绝不触碰 html / body / 壁纸层（html.has-photo::before）/ 底栏（.nav-layer）/ 全局悬浮球；
 * 2. 真实滚动宿主检测：统一扫描 uni-app H5 / Android WebView 可能真正滚动的节点
 *    （uni-page-body / uni-page / uni-page-wrapper / #app / uni-app / scrollingElement / documentElement / body / window），
 *    取 max(scrollHeight - clientHeight) 最大者作为真实滚动宿主；
 * 3. 短页顶部可拉、底部仅可滚页触底可拉：即使整页不满一屏，顶部轻拉仍能呈现柔和橡皮筋回弹；
 * 4. 嵌套内部可滚容器智能放行：内部未到顶/底时让位内部滚动，已到边缘则接管外层回弹；
 * 5. 松手纯 GPU transform 弹簧回正，结束后立刻清空内联 transform / transition / will-change。
 */

export interface BounceDebugSnapshot {
  max: number;
  scroll: number;
  dy: number;
  expected: number;
  over: number;
  edge: '' | 'top' | 'bottom';
  offset: number;
  mode: 'idle' | 'pulling' | 'rebound' | 'disabled';
  at: string;
  speed: number;
  peak: number;
  targets: number;
  startTop: number;
  realTop: number;
  edgeY: number;
  host?: string;
}

interface ScrollMetrics {
  scrollTop: number;
  maxScroll: number;
  host: string;
}

const EXEMPT_SELECTOR = [
  '.music-orb',
  '.ai-agent-orb-root',
  '.session-mistake-root',
  '.starmap-viewport',
  '.exam-customizer-mask',
  '.reading-word-sheet-mask',
  '.reading-import-mask',
  '.daily-report-mask',
  '.story-theater-mask',
  '.word-ai-mask',
  '.radio-sleep-shield',
  '.ai-mask',
  '.confirm-mask',
  '.bottom-nav',
  '.nav-layer',
  '[data-no-bounce]',
  '[data-horizontal-scroll]',
  'input',
  'textarea',
  'select',
  '.player-slider'
].join(', ');

const UNI_SCROLL_HOST_SELECTORS = [
  'uni-page-body',
  'uni-page',
  'uni-page-wrapper',
  '#app',
  'uni-app'
] as const;

const AXIS_LOCK_PX = 6;
const AXIS_DOMINANCE_RATIO = 1.15;
const EDGE_EPSILON_PX = 2;
const SHORT_PAGE_MIN_SCROLL_PX = 8;
const PULL_DEADZONE_COMP_PX = 4;
const MAX_PULL_PX = 64;
const DAMP_FACTOR = 4.4;
const REBOUND_MS = 340;
const REBOUND_EASING = 'cubic-bezier(.22, 1.12, .34, 1)';

const debugState: BounceDebugSnapshot = {
  max: 0,
  scroll: 0,
  dy: 0,
  expected: 0,
  over: 0,
  edge: '',
  offset: 0,
  mode: 'idle',
  at: '',
  speed: 0,
  peak: 0,
  targets: 0,
  startTop: 0,
  realTop: 0,
  edgeY: 0,
  host: ''
};

let installedCleanup: (() => void) | null = null;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/** 柔和开方阻尼拉伸：Math.min(64, Math.sqrt(over) * 4.4) */
export function dampPull(overPx: number): number {
  const abs = Math.abs(overPx);
  if (abs <= 0) return 0;
  const eased = Math.min(MAX_PULL_PX, Math.sqrt(abs) * DAMP_FACTOR);
  return overPx >= 0 ? Number(eased.toFixed(2)) : Number((-eased).toFixed(2));
}

function toElement(node: EventTarget | null): Element | null {
  if (!node || typeof node !== 'object') return null;
  if ('nodeType' in node && (node as Node).nodeType === 1) return node as Element;
  if ('parentElement' in node && (node as Node).parentElement) return (node as Node).parentElement;
  return null;
}

function isExempt(el: Element | null): boolean {
  return !!el && typeof el.closest === 'function' && !!el.closest(EXEMPT_SELECTOR);
}

function isBlockedEnvironment(): boolean {
  if (typeof document === 'undefined') return true;
  const html = document.documentElement;
  if (html?.classList?.contains('keyboard-open') || html?.classList?.contains('keyboard-chat')) {
    return true;
  }
  if (typeof document.querySelector === 'function' && document.querySelector('.page.is-turning')) {
    return true;
  }
  if (prefersReducedMotion()) return true;
  return false;
}

function isOverflowYScrollable(el: Element): boolean {
  if (typeof window === 'undefined' || typeof window.getComputedStyle !== 'function') {
    return true;
  }
  try {
    const oy = window.getComputedStyle(el).overflowY;
    return oy === 'auto' || oy === 'scroll' || oy === 'overlay';
  } catch {
    return false;
  }
}

function elementMetrics(el: Element | null | undefined, hostLabel: string): ScrollMetrics | null {
  if (!el) return null;
  const scrollHeight = Number((el as HTMLElement).scrollHeight) || 0;
  const clientHeight = Number((el as HTMLElement).clientHeight) || 0;
  const scrollTop = Math.max(0, Number((el as HTMLElement).scrollTop) || 0);
  const maxScroll = Math.max(0, scrollHeight - clientHeight);
  return { scrollTop, maxScroll, host: hostLabel };
}

function isVerticallyScrollable(el: HTMLElement): boolean {
  const scrollHeight = Number(el.scrollHeight) || 0;
  const clientHeight = Number(el.clientHeight) || 0;
  if (scrollHeight <= clientHeight + EDGE_EPSILON_PX) return false;
  const scrollTop = Number(el.scrollTop) || 0;
  if (scrollTop > 0) return true;
  return isOverflowYScrollable(el);
}

function isVisibleElement(el: HTMLElement): boolean {
  if (typeof el.getBoundingClientRect !== 'function') return true;
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function findActiveContent(hit: Element | null): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  if (hit && typeof hit.closest === 'function') {
    const owned = hit.closest('.page-content') as HTMLElement | null;
    if (owned && isVisibleElement(owned)) return owned;
  }
  if (typeof document.querySelector === 'function') {
    const activeTabContent = document.querySelector<HTMLElement>('.tab-panel.is-on .page-content');
    if (activeTabContent && isVisibleElement(activeTabContent)) return activeTabContent;
  }
  if (typeof document.querySelectorAll === 'function') {
    const candidates = document.querySelectorAll<HTMLElement>('.page-content');
    for (const el of candidates) {
      if (isVisibleElement(el)) return el;
    }
    const pageCandidates = document.querySelectorAll<HTMLElement>('.page');
    for (const el of pageCandidates) {
      if (isVisibleElement(el)) return el;
    }
  }
  return null;
}

function findInnerScroller(hit: Element | null, boundary: HTMLElement): HTMLElement | null {
  let node = hit as HTMLElement | null;
  while (
    node &&
    node !== boundary &&
    node !== document.body &&
    node !== document.documentElement
  ) {
    if ((node as Node).nodeType === 1 && isVerticallyScrollable(node)) {
      return node;
    }
    node = node.parentElement;
  }
  return null;
}

function collectScrollHostCandidates(): Array<{ el: HTMLElement; label: string }> {
  const result: Array<{ el: HTMLElement; label: string }> = [];
  const seen = new Set<Element>();

  const push = (el: Element | null | undefined, label: string) => {
    if (!el || seen.has(el)) return;
    seen.add(el);
    result.push({ el: el as HTMLElement, label });
  };

  if (typeof document.querySelectorAll === 'function') {
    for (const selector of UNI_SCROLL_HOST_SELECTORS) {
      const nodes = document.querySelectorAll<HTMLElement>(selector);
      for (const node of nodes) {
        if (!isVisibleElement(node)) continue;
        const m = elementMetrics(node, selector);
        if (!m) continue;
        // 仅当该节点自身具备纵向滚动能力或确实已发生滚动时纳入候选，
        // 避免 overflow: hidden/clip 的包裹层误抢滚动宿主判定。
        if (m.scrollTop > 0 || (m.maxScroll > EDGE_EPSILON_PX && isOverflowYScrollable(node))) {
          push(node, selector);
        }
      }
    }
  }

  const scrollingEl = (document as unknown as { scrollingElement?: Element | null }).scrollingElement;
  if (scrollingEl) push(scrollingEl, scrollingEl.tagName?.toLowerCase() || 'scrollingElement');
  return result;
}

export function readBestScrollState(containerScroller: HTMLElement | null = null): ScrollMetrics {
  if (containerScroller && isVerticallyScrollable(containerScroller)) {
    const m = elementMetrics(containerScroller, 'page-content');
    if (m) return m;
  }

  const doc = document.documentElement;
  const body = document.body;
  const winScrollY = Math.max(
    0,
    Number(window.scrollY) ||
      Number((window as unknown as { pageYOffset?: number }).pageYOffset) ||
      Number(doc?.scrollTop) ||
      Number(body?.scrollTop) ||
      0
  );
  const winClientH = Number(window.innerHeight) || Number(doc?.clientHeight) || Number(body?.clientHeight) || 0;
  const winScrollH = Math.max(Number(doc?.scrollHeight) || 0, Number(body?.scrollHeight) || 0);
  let best: ScrollMetrics = {
    scrollTop: winScrollY,
    maxScroll: Math.max(0, winScrollH - winClientH),
    host: 'window'
  };

  const candidates = collectScrollHostCandidates();
  for (const { el, label } of candidates) {
    const metrics = elementMetrics(el, label);
    if (!metrics) continue;
    const betterMax = metrics.maxScroll > best.maxScroll + 1;
    const tiedButScrolled =
      Math.abs(metrics.maxScroll - best.maxScroll) <= 1 &&
      metrics.scrollTop > 0 &&
      best.scrollTop === 0;
    const tiedUniHost =
      best.host === 'window' &&
      metrics.maxScroll >= best.maxScroll &&
      metrics.maxScroll > EDGE_EPSILON_PX &&
      best.scrollTop === 0 &&
      label === 'uni-page-body';
    if (betterMax || tiedButScrolled || tiedUniHost) {
      best = metrics;
    }
  }

  return best;
}

function clearInlineStyles(el: HTMLElement | null): void {
  if (!el || !el.style) return;
  el.style.removeProperty('transform');
  el.style.removeProperty('transition');
  el.style.removeProperty('will-change');
}

export function useContentBounce(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  if (installedCleanup) {
    installedCleanup();
    installedCleanup = null;
  }

  if (typeof document.querySelectorAll === 'function') {
    const legacyNodes = document.querySelectorAll<HTMLElement>('.page-content, .page');
    for (const el of legacyNodes) clearInlineStyles(el);
  }

  (window as unknown as { __bounce?: BounceDebugSnapshot }).__bounce = debugState;

  let activeTarget: HTMLElement | null = null;
  let scrollEl: HTMLElement | null = null;
  let innerScroller: HTMLElement | null = null;
  let tracking = false;
  let axis: '' | 'x' | 'y' = '';
  let pulling = false;
  let edge: '' | 'top' | 'bottom' = '';
  let startX = 0;
  let startY = 0;
  let edgeStartY = 0;
  let lastOffset = 0;
  let reboundTimer: ReturnType<typeof setTimeout> | null = null;
  let reboundTarget: HTMLElement | null = null;
  let reboundEndHandler: ((event: TransitionEvent) => void) | null = null;

  function stopRebound(clearTarget: boolean): void {
    if (reboundTimer !== null) {
      window.clearTimeout(reboundTimer);
      reboundTimer = null;
    }
    if (reboundTarget && reboundEndHandler && typeof reboundTarget.removeEventListener === 'function') {
      reboundTarget.removeEventListener('transitionend', reboundEndHandler);
    }
    if (clearTarget && reboundTarget) {
      clearInlineStyles(reboundTarget);
    }
    reboundTarget = null;
    reboundEndHandler = null;
  }

  function resetGestureState(): void {
    tracking = false;
    axis = '';
    pulling = false;
    edge = '';
    edgeStartY = 0;
    lastOffset = 0;
    activeTarget = null;
    scrollEl = null;
    innerScroller = null;
  }

  function finishPullWithRebound(): void {
    const el = activeTarget;
    const offset = lastOffset;
    if (!el || !pulling || Math.abs(offset) < 0.5) {
      clearInlineStyles(el);
      debugState.mode = 'idle';
      debugState.edge = '';
      debugState.offset = 0;
      resetGestureState();
      return;
    }

    stopRebound(false);
    reboundTarget = el;
    debugState.mode = 'rebound';

    const finalize = () => {
      if (reboundTarget !== el) return;
      stopRebound(true);
      debugState.mode = 'idle';
      debugState.edge = '';
      debugState.offset = 0;
      debugState.over = 0;
    };

    const onEnd = (event: TransitionEvent) => {
      if (event.target !== el || event.propertyName !== 'transform') return;
      finalize();
    };
    reboundEndHandler = onEnd;
    if (typeof el.addEventListener === 'function') {
      el.addEventListener('transitionend', onEnd);
    }
    el.style.transition = `transform ${REBOUND_MS}ms ${REBOUND_EASING}`;
    el.style.transform = 'translate3d(0, 0, 0)';
    reboundTimer = window.setTimeout(finalize, REBOUND_MS + 80);

    resetGestureState();
  }

  function onTouchStart(event: TouchEvent): void {
    if (!event.touches || event.touches.length !== 1) {
      if (pulling) finishPullWithRebound();
      else resetGestureState();
      return;
    }
    if (isBlockedEnvironment()) {
      resetGestureState();
      return;
    }

    const touch = event.touches[0];
    const targetEl = toElement(event.target);
    const pointEl =
      typeof document.elementFromPoint === 'function'
        ? document.elementFromPoint(touch.clientX, touch.clientY)
        : null;

    if (isExempt(targetEl) || isExempt(pointEl)) {
      resetGestureState();
      return;
    }

    const hit = pointEl || targetEl;
    const container = findActiveContent(hit);
    if (!container) {
      resetGestureState();
      return;
    }

    if (reboundTarget) {
      stopRebound(true);
    }

    activeTarget = container;
    scrollEl = isVerticallyScrollable(container) ? container : null;
    innerScroller = findInnerScroller(hit, container);
    tracking = true;
    axis = '';
    pulling = false;
    edge = '';
    startX = touch.clientX;
    startY = touch.clientY;
    edgeStartY = touch.clientY;
    lastOffset = 0;

    const metrics = readBestScrollState(scrollEl);
    debugState.startTop = metrics.scrollTop;
    debugState.scroll = metrics.scrollTop;
    debugState.max = metrics.maxScroll;
    debugState.host = metrics.host;
    debugState.targets = 1;
    debugState.mode = 'idle';
    debugState.at = container.className || '';
  }

  function onTouchMove(event: TouchEvent): void {
    if (!tracking || !activeTarget) return;
    if (!event.touches || event.touches.length !== 1 || isBlockedEnvironment()) {
      if (pulling) finishPullWithRebound();
      else resetGestureState();
      return;
    }

    const touch = event.touches[0];
    const dx = touch.clientX - startX;
    const dy = touch.clientY - startY;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);

    if (!axis) {
      if (absY <= AXIS_LOCK_PX && absX <= AXIS_LOCK_PX) {
        return;
      }
      // 明确纵向拖拽：|dy| > 6 且 |dy| > |dx| * 1.15；否则让位给横向切页或横向滚动
      if (absY > AXIS_LOCK_PX && absY > absX * AXIS_DOMINANCE_RATIO) {
        axis = 'y';
      } else {
        resetGestureState();
        return;
      }
    }

    // 嵌套内部可滚容器：若在该拖拽方向上尚未到顶/底，立即放行给内部滚动
    if (innerScroller && !pulling) {
      const innerMax = Math.max(0, (Number(innerScroller.scrollHeight) || 0) - (Number(innerScroller.clientHeight) || 0));
      const innerTop = Math.max(0, Number(innerScroller.scrollTop) || 0);
      if (innerMax > EDGE_EPSILON_PX) {
        const innerCanScrollDown = dy > 0 && innerTop > EDGE_EPSILON_PX;
        const innerCanScrollUp = dy < 0 && innerTop < innerMax - EDGE_EPSILON_PX;
        if (innerCanScrollDown || innerCanScrollUp) {
          resetGestureState();
          return;
        }
      }
    }

    const { scrollTop, maxScroll, host } = readBestScrollState(scrollEl);
    debugState.scroll = scrollTop;
    debugState.realTop = scrollTop;
    debugState.max = maxScroll;
    debugState.host = host;
    debugState.dy = dy;

    if (!pulling) {
      // 短页（maxScroll <= 8）也允许顶部轻下拉回弹；底部仅在可滚页面触底时拉出
      const atTop = scrollTop <= EDGE_EPSILON_PX && dy > 0;
      const atBottom = maxScroll > SHORT_PAGE_MIN_SCROLL_PX && scrollTop >= maxScroll - EDGE_EPSILON_PX && dy < 0;
      if (!atTop && !atBottom) return;

      pulling = true;
      edge = atTop ? 'top' : 'bottom';
      // 避免吞掉轴锁前几像素造成迟滞，同时防止中途滚动触边后瞬间大跳
      const comp = Math.min(absY, PULL_DEADZONE_COMP_PX);
      edgeStartY = touch.clientY - (atTop ? comp : -comp);
      activeTarget.style.willChange = 'transform';
      activeTarget.style.transition = 'none';
      debugState.edge = edge;
      debugState.edgeY = edgeStartY;
      debugState.mode = 'pulling';
    }

    const deltaFromEdge = touch.clientY - edgeStartY;
    const pushedBackToZero =
      (edge === 'top' && deltaFromEdge <= 0) ||
      (edge === 'bottom' && deltaFromEdge >= 0);

    if (pushedBackToZero) {
      clearInlineStyles(activeTarget);
      pulling = false;
      edge = '';
      lastOffset = 0;
      debugState.offset = 0;
      debugState.over = 0;
      debugState.edge = '';
      debugState.mode = 'idle';
      resetGestureState();
      return;
    }

    if (event.cancelable) {
      event.preventDefault();
    }

    const pull = dampPull(deltaFromEdge);
    lastOffset = pull;
    activeTarget.style.transform = `translate3d(0, ${pull}px, 0)`;

    debugState.over = deltaFromEdge;
    debugState.offset = pull;
    debugState.expected = pull;
    if (Math.abs(pull) > debugState.peak) debugState.peak = Math.abs(pull);
  }

  function onTouchEnd(): void {
    if (!tracking && !pulling) return;
    if (pulling) {
      finishPullWithRebound();
    } else {
      resetGestureState();
    }
  }

  function onTouchCancel(): void {
    onTouchEnd();
  }

  document.addEventListener('touchstart', onTouchStart, { passive: true });
  document.addEventListener('touchmove', onTouchMove, { passive: false });
  document.addEventListener('touchend', onTouchEnd, { passive: true });
  document.addEventListener('touchcancel', onTouchCancel, { passive: true });

  installedCleanup = () => {
    stopRebound(true);
    clearInlineStyles(activeTarget);
    document.removeEventListener('touchstart', onTouchStart);
    document.removeEventListener('touchmove', onTouchMove);
    document.removeEventListener('touchend', onTouchEnd);
    document.removeEventListener('touchcancel', onTouchCancel);
    resetGestureState();
  };
}
