/**
 * 内容区回弹兼容钩子（v6.0 精简版）
 *
 * 原生 WebView 与现代浏览器本身具备流畅的惯性滚动体验；过去的 JS 手动橡皮筋
 * 依赖全局 touchmove (passive: false) 拦截、preventDefault 与内联 transform 改写，
 * 容易造成跟手延迟、误抢悬浮球/弹窗手势以及中段滚动掉帧。
 *
 * 保留 useContentBounce() 导出签名以兼容 App.vue 调用，内部仅清理可能遗留的
 * 内联滚动动画样式，并暴露只读调试快照，不再绑定任何全局触摸或滚动监听。
 */

export interface BounceDebugSnapshot {
  readonly max: number;
  readonly scroll: number;
  readonly dy: number;
  readonly expected: number;
  readonly over: number;
  readonly edge: string;
  readonly offset: number;
  readonly mode: 'disabled';
  readonly at: string;
  readonly speed: number;
  readonly peak: number;
  readonly targets: number;
  readonly startTop: number;
  readonly realTop: number;
  readonly edgeY: number;
}

const DISABLED_SNAPSHOT: BounceDebugSnapshot = Object.freeze({
  max: 0,
  scroll: 0,
  dy: 0,
  expected: 0,
  over: 0,
  edge: '',
  offset: 0,
  mode: 'disabled',
  at: '',
  speed: 0,
  peak: 0,
  targets: 0,
  startTop: 0,
  realTop: 0,
  edgeY: 0
});

function clearLegacyInlineStyles(): void {
  if (typeof document === 'undefined') return;
  const nodes = document.querySelectorAll<HTMLElement>('.page-content, .page');
  for (const el of nodes) {
    el.style.removeProperty('transition');
    el.style.removeProperty('will-change');
    el.style.removeProperty('transform');
  }
}

export function useContentBounce(): void {
  if (typeof window === 'undefined') return;
  clearLegacyInlineStyles();
  (window as unknown as { __bounce?: BounceDebugSnapshot }).__bounce = DISABLED_SNAPSHOT;
}
