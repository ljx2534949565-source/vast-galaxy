<template>
  <view class="page home-index-page" :class="{ 'has-nav': experimental, 'is-turning': turning, 'is-glass-dimmed': glassDimmed, 'has-entered': hasEntered }">
    <view
      class="tab-track"
      :class="{ 'is-turning': turning, 'is-returning': returning }"
      @touchstart="onTouchStart"
      @touchmove="onTouchMove"
      @touchend="onTouchEnd"
      @touchcancel="resetGesture"
    >
      <view class="tab-panel" data-tab="0" :class="{ 'is-on': tab === 0, 'is-live': liveTabs.includes(0) }">
        <WordsPanel />
      </view>
      <view v-if="experimental" class="tab-panel" data-tab="1" :class="{ 'is-on': tab === 1, 'is-live': liveTabs.includes(1) }">
        <AiPanel :active="tab === 1 && !turning && pageVisible" />
      </view>
      <view v-if="experimental" class="tab-panel" data-tab="3" :class="{ 'is-on': tab === 3, 'is-live': liveTabs.includes(3) }">
        <FavoritesPanel :embedded="true" />
      </view>
      <view v-if="experimental" class="tab-panel" data-tab="2" :class="{ 'is-on': tab === 2, 'is-live': liveTabs.includes(2) }">
        <MusicPanel />
      </view>
    </view>

    <BottomNav v-if="experimental" :current="tab" :preview="previewTab" :sync="turning" @pick="go" />
  </view>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { onHide, onShow } from '@dcloudio/uni-app';
import WordsPanel from '@/components/panels/WordsPanel.vue';
import AiPanel from '@/components/panels/AiPanel.vue';
import FavoritesPanel from '@/components/panels/FavoritesPanel.vue';
import MusicPanel from '@/components/panels/MusicPanel.vue';
import BottomNav from '@/components/BottomNav.vue';
import { TAB_ORDER } from '@/config/tabs';
import { setChatActive } from '@/utils/backNav';
import { useSettingsStore } from '@/stores/settings';
import { useLabStore } from '@/stores/lab';
import { useExamStore } from '@/stores/exam';
import { useAiContextStore } from '@/stores/aiContext';
import { useAiRuntimeStore } from '@/stores/aiRuntime';
import {
  TAB_SETTLE_EASING,
  createTabScrollMemory,
  dampBeyond,
  panelOpacity,
  poseTransform,
  settleMs,
  shouldCommit,
  spanMs
} from '@/utils/tabMotion';

const TAB_KEY = 'ky_v1_tab';
const LAST_TAB = 3;

const settings = useSettingsStore();
const lab = useLabStore();
const exam = useExamStore();
const aiContext = useAiContextStore();
const aiRuntime = useAiRuntimeStore();

const tab = ref(readTab());
const experimental = computed(() => settings.experimental);
const pageVisible = ref(true);
/** 首次进入完成后标记为 true：从二级页返回时不再重播卡片错峰淡入，避免一半已显一半空白 */
const hasEntered = ref(false);
/** 从二级页返回时的内容层平滑归位态（仅作用于 .tab-track，绝不触碰 BottomNav 的祖先） */
const returning = ref(false);
let hasHiddenOnce = false;
let savedSubPageScrollY = 0;
let returnAnimTimer = 0;
let enterMarkTimer = 0;

/** 转场中：两个（跨格时三个）面板同时摆进 3D 场景，页面锁成一屏 */
const turning = ref(false);
/** 独立毛玻璃底板层淡出/恢复态：滑动期间淡出至全透明，落定后以 750ms GPU opacity 平滑恢复 */
const glassDimmed = ref(false);
/** 需要以 3D 层显示的面板（tab 值） */
const liveTabs = ref<number[]>([]);
/** 已经确定要翻过去、但 tab 还没提交：底栏胶囊提前跟着走 */
const previewTab = ref<number | null>(null);

let glassRestoreRaf1 = 0;
let glassRestoreRaf2 = 0;
let scrollRestoreRaf = 0;
let scrollRestoreGuardOff: (() => void) | null = null;

function cancelGlassRestore() {
  if (glassRestoreRaf1 && typeof window !== 'undefined') {
    window.cancelAnimationFrame(glassRestoreRaf1);
  }
  if (glassRestoreRaf2 && typeof window !== 'undefined') {
    window.cancelAnimationFrame(glassRestoreRaf2);
  }
  glassRestoreRaf1 = 0;
  glassRestoreRaf2 = 0;
}

function scheduleGlassRestore() {
  cancelGlassRestore();
  if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
    glassDimmed.value = false;
    return;
  }
  // 等面板回归平面文档流并完成首帧提交，再将独立毛玻璃底板从 opacity: 0 以 750ms 平滑恢复至 1
  glassRestoreRaf1 = window.requestAnimationFrame(() => {
    glassRestoreRaf1 = 0;
    if (turning.value || turn) return;
    glassRestoreRaf2 = window.requestAnimationFrame(() => {
      glassRestoreRaf2 = 0;
      if (turning.value || turn) return;
      glassDimmed.value = false;
    });
  });
}

function cancelPendingScrollRestore() {
  if (scrollRestoreRaf && typeof window !== 'undefined') {
    window.cancelAnimationFrame(scrollRestoreRaf);
  }
  scrollRestoreRaf = 0;
  if (scrollRestoreGuardOff) {
    scrollRestoreGuardOff();
    scrollRestoreGuardOff = null;
  }
}

function readWindowScrollY(): number {
  if (typeof window === 'undefined') return 0;
  const docTop = typeof document !== 'undefined'
    ? (document.documentElement?.scrollTop || document.body?.scrollTop || 0)
    : 0;
  return Math.max(0, Math.round(window.scrollY || docTop || 0));
}

function restoreWindowScroll(targetY: number) {
  cancelPendingScrollRestore();
  if (typeof window === 'undefined') return;
  const y = Math.max(0, Math.round(targetY));
  window.scrollTo({ top: y, behavior: 'auto' });
  if (typeof window.requestAnimationFrame !== 'function') return;
  let userInteracted = false;
  const onUserMove = () => {
    userInteracted = true;
    cancelPendingScrollRestore();
  };
  window.addEventListener('touchstart', onUserMove, { passive: true, once: true });
  window.addEventListener('wheel', onUserMove, { passive: true, once: true });
  scrollRestoreGuardOff = () => {
    window.removeEventListener('touchstart', onUserMove);
    window.removeEventListener('wheel', onUserMove);
  };
  scrollRestoreRaf = window.requestAnimationFrame(() => {
    scrollRestoreRaf = 0;
    const off = scrollRestoreGuardOff;
    scrollRestoreGuardOff = null;
    off?.();
    if (userInteracted || turning.value || turn || !pageVisible.value) return;
    if (Math.abs(readWindowScrollY() - y) > 2) {
      window.scrollTo({ top: y, behavior: 'auto' });
    }
  });
}

/* ── 独立毛玻璃底板层 GPU opacity 750ms 平滑转场 ──
   每个面板内的 .glass-card 通过独立 ::before 承载毛玻璃与半透明底色；
   严禁在 .is-turning 时暴力硬切 backdrop-filter: none ↔ blur(...) 或突跳 --surface，
   仅通过 .is-glass-dimmed 控制 ::before 的 GPU opacity（750ms cubic-bezier(0.22, 1, 0.36, 1)）。 */

/**
 * 落地：面板回到文档流、页面解锁，随后柔和恢复毛玻璃底板不透明度。
 */
function land(after?: () => void) {
  turning.value = false;
  liveTabs.value = [];
  turn = null;
  nextTick(() => {
    after?.();
    scheduleGlassRestore();
  });
}

interface TurnState {
  from: number;
  to: number;
  /** +1 = 去视觉上的右邻（手指往左滑），-1 = 去左邻 */
  dir: 1 | -1;
  /** 跨几格：手势恒为 1，点底栏跨格时可能是 2 */
  span: number;
  progress: number;
  /** 起手时页面滚到哪，转场层要照着这个位置铺内容 */
  scroll: number;
  /** 到头了还往里拖：只跟 20%，松手弹回 */
  blocked: boolean;
}

let turn: TurnState | null = null;
let raf = 0;
let pending = 0;
let savedScroll = 0;
/** 每个板块（含单词主页 tab 0、AI、收藏、音乐）各自独立记住离开时的滚动位置。
 *  横滑来回、点底栏来回都严格恢复各自记忆值，不再把主页强行归零或被其他板块污染。 */
const scrollMemo = createTabScrollMemory();
function restorePos(value: number): number {
  return scrollMemo.get(value);
}

function readTab(): number {
  // 实验性功能关着时只有单词板块一屏：存档里残留的 AI / 收藏 / 音乐位置要丢掉，
  // 否则冷启动会停在一个没被渲染的面板上（白屏）
  if (!settings.experimental) return 0;
  try {
    const saved = Number(uni.getStorageSync(TAB_KEY));
    return Number.isInteger(saved) && saved >= 0 && saved <= LAST_TAB && TAB_ORDER.includes(saved) ? saved : 0;
  } catch {
    return 0;
  }
}

/** tab 值 → 视觉位置（AI 在 0、单词在 1、收藏在 2、音乐在 3） */
function visual(value: number) {
  return TAB_ORDER.indexOf(value);
}

function persist(value: number) {
  try {
    uni.setStorageSync(TAB_KEY, value);
  } catch {
    // 存不了就只在本次会话里记住，不影响切换
  }
}

function reduceMotion() {
  return typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** 键盘弹着的时候整页是锁死的，硬做 3D 会和锁窗布局打架，直接切 */
function keyboardLocked() {
  return typeof document !== 'undefined' && document.documentElement.classList.contains('keyboard-chat');
}

function panels(): HTMLElement[] {
  if (typeof document === 'undefined') return [];
  return Array.from(document.querySelectorAll('.tab-panel')) as HTMLElement[];
}

/** 把一个面板摆到 3D 场景里的 offset 位置 */
function placePanel(el: HTMLElement, offset: number, width: number) {
  el.style.transform = poseTransform(offset, width);
  el.style.opacity = String(panelOpacity(offset));
  // 越靠近镜头越靠上：换页时新页压在旧页上面，交界处不会闪（兼容 4 Tab 跨 3 格）
  el.style.zIndex = String(20 - Math.round(Math.min(3, Math.abs(offset)) * 5));
}

/**
 * 按进度重新摆所有面板。
 * base 是「此刻正对镜头的位置」，用视觉坐标表示；每个面板的 offset
 * 就是它离镜头的页数。progress 走到 span 时目标页正好落在 0。
 */
function paint(progress: number) {
  if (!turn) return;
  const width = window.innerWidth || 1;
  const base = visual(turn.from) + turn.dir * progress;
  for (const el of panels()) {
    const value = Number(el.dataset.tab);
    if (!liveTabs.value.includes(value)) continue;
    if (!el.style.getPropertyValue('--tab-shift')) {
      // 被翻走的页照着起手时的真实滚动位置铺；新进来的页照着它上次离开时记住的位置铺
      // （没有记忆就是 0，即从顶开始）——这样转场动画里目标页就直接落在该停的位置，
      // 落地时 window.scrollTo 接上同一个数，不会先闪一下顶部再跳回中间。
      const remembered = restorePos(value);
      el.style.setProperty('--tab-shift', `${value === turn.from ? turn.scroll : remembered}px`);
    }
    placePanel(el, visual(value) - base, width);
  }
}

function flush() {
  raf = 0;
  paint(pending);
}

function schedule(progress: number) {
  pending = progress;
  if (raf) return;
  raf = window.requestAnimationFrame(flush);
}

function cancelFrame() {
  if (raf) window.cancelAnimationFrame(raf);
  raf = 0;
}

/** 收尾的兜底定时器 + transitionend 监听，落地时一起摘掉，避免叠加 */
let settleTimer = 0;
let settleOff: (() => void) | null = null;

function stopSettle() {
  if (settleTimer) window.clearTimeout(settleTimer);
  settleTimer = 0;
  if (settleOff) settleOff();
  settleOff = null;
}

/**
 * 等收尾动画真的走完再落地。
 * 优先听 transitionend：它在终点那一帧就回调，比死等 ms+70 早得多，
 * 不会让旧页在屏幕上多停三四帧。定时器只作兜底（面板被打断时事件不会来）。
 */
function whenSettled(targets: HTMLElement[], ms: number, cb: () => void) {
  stopSettle();
  let fired = false;
  const once = () => {
    if (fired) return;
    fired = true;
    stopSettle();
    cb();
  };
  const onEnd = (event: Event) => {
    const e = event as TransitionEvent;
    if (e.propertyName !== 'transform') return;
    if (!targets.includes(e.target as HTMLElement)) return;
    once();
  };
  for (const el of targets) el.addEventListener('transitionend', onEnd);
  settleOff = () => {
    for (const el of targets) el.removeEventListener('transitionend', onEnd);
  };
  settleTimer = window.setTimeout(once, ms + 60);
}

/** 清掉所有内联样式，让面板回到文档流里的原样 */
function clearPanels() {
  for (const el of panels()) {
    el.style.transform = '';
    el.style.opacity = '';
    el.style.transition = '';
    el.style.zIndex = '';
    el.style.removeProperty('--tab-shift');
  }
}

/**
 * 开始一次转场：把 from/to 两块面板挂成 3D 层，页面锁一屏。
 * 目标越界（已经到头）时只有当前页参与，用来做撞边回弹。
 */
function beginTurn(to: number, dir: 1 | -1, span: number, blocked: boolean) {
  /* 兜底：实验性功能关着时只有一屏，不存在「翻到哪」这回事。
     正常路径已经在 onTouchStart 拦住了，这里防的是以后新加的调用点。 */
  if (!experimental.value) return;
  cancelPendingScrollRestore();
  cancelGlassRestore();
  hasEntered.value = true;
  const currentScroll = readWindowScrollY();
  turn = {
    from: tab.value,
    to,
    dir,
    span,
    progress: 0,
    scroll: currentScroll,
    blocked
  };
  savedScroll = turn.scroll;
  // 离开这一页前先把它此刻的滚动位置独立存下（所有 Tab 一视同仁，含主页 tab 0）
  scrollMemo.save(turn.from, turn.scroll);
  const live = [tab.value];
  // 跨格时把中间那块也挂上，否则动画中途会露出空白
  for (let i = 1; i < span; i++) live.push(TAB_ORDER[visual(tab.value) + dir * i]);
  if (!blocked) live.push(to);
  liveTabs.value = live.filter((v) => typeof v === 'number');
  glassDimmed.value = true;
  turning.value = true;
  nextTick(() => {
    if (!turn) return;
    // 首帧先不带过渡：起手就是要跟手，不能从上一处位置滑过来
    for (const el of panels()) el.style.transition = 'none';
    paint(0);
  });
}

/** 收尾：commit=true 翻过去，false 弹回来 */
function finish(commit: boolean) {
  if (!turn) return;
  const state = turn;
  const target = commit ? state.span : 0;
  const remain = Math.abs(target - state.progress);
  const ms = Math.round(settleMs(remain) * (state.span > 1 ? 1.15 : 1));
  cancelFrame();
  if (commit) previewTab.value = state.to;
  state.progress = target;
  const animate = panels().filter((el) => liveTabs.value.includes(Number(el.dataset.tab)));
  const transitionCss = `transform ${ms}ms ${TAB_SETTLE_EASING}, opacity ${ms}ms ${TAB_SETTLE_EASING}`;
  for (const el of animate) {
    el.style.transition = transitionCss;
    // 读一次布局，让浏览器先把「起点」记下来，否则同一帧里改两端不会补间
    void el.offsetWidth;
  }
  paint(target);

  const done = () => {
    // 收尾期间可能已经被新手势接管
    if (turn !== state) return;
    previewTab.value = null;
    // 翻过去：落到目标页各自记住的滚动位置；弹回来：回到起手页原位
    const y = commit ? restorePos(state.to) : savedScroll;
    if (commit) {
      tab.value = state.to;
      persist(state.to);
      // 同步刷新全屏 AI 激活态，杜绝离开 AI Tab 时其 ResizeObserver 晚一拍污染新面板滚动
      syncFullScreenAiActive();
    }
    clearPanels();
    // 面板回到文档流之后页面高度才恢复，这时再校正滚动位置并解锁页面
    land(() => {
      restoreWindowScroll(y);
    });
  };
  whenSettled(animate, ms, done);
}

/** 底栏点击：能动画就动画，跨格也走同一套坐标，只是跨度大一点 */
function go(next: number, options?: { skipScrollRestore?: boolean }) {
  const target = Math.min(Math.max(next, 0), experimental.value ? LAST_TAB : 0);
  if (target === tab.value) return;
  // 转场还没落地就再点一下：直接丢掉，别在半路改 tab（会把两层摆位搅乱）
  if (turn || turning.value) return;
  const skipScroll = Boolean(options?.skipScrollRestore || (target === 1 && aiRuntime.pendingOpenChatView));
  const instant = !experimental.value || reduceMotion() || keyboardLocked();
  if (instant) {
    // 这条路径不经过 beginTurn，离开页的位置要在这里自己记下（含主页 tab 0）
    cancelPendingScrollRestore();
    hasEntered.value = true;
    scrollMemo.save(tab.value, readWindowScrollY());
    tab.value = target;
    persist(target);
    syncFullScreenAiActive();
    if (!skipScroll) {
      nextTick(() => restoreWindowScroll(restorePos(target)));
    }
    return;
  }
  const fromPos = visual(tab.value);
  const toPos = visual(target);
  const dir: 1 | -1 = toPos > fromPos ? 1 : -1;
  const span = Math.abs(toPos - fromPos);
  beginTurn(target, dir, span, false);
  // 点底栏也要让胶囊和页面同时起步（以前等动画落地才提交 tab，胶囊晚 280ms 才动）
  previewTab.value = target;
  const ms = Math.round(spanMs(span));
  nextTick(() => {
    if (!turn) return;
    const state = turn;
    window.requestAnimationFrame(() => {
      if (!turn || turn !== state) return;
      const animate = panels().filter((el) => liveTabs.value.includes(Number(el.dataset.tab)));
      const transitionCss = `transform ${ms}ms ${TAB_SETTLE_EASING}, opacity ${ms}ms ${TAB_SETTLE_EASING}`;
      for (const el of animate) {
        el.style.transition = transitionCss;
        void el.offsetWidth;
      }
      state.progress = span;
      paint(span);
      whenSettled(animate, ms, () => {
        if (!turn || turn !== state) return;
        tab.value = target;
        persist(target);
        syncFullScreenAiActive();
        previewTab.value = null;
        clearPanels();
        land(() => {
          if (!skipScroll) {
            restoreWindowScroll(restorePos(target));
          }
        });
      });
    });
  });
}

/** 关掉实验性功能时，正停在 AI / 音乐上会看到空白页，直接收回单词板块 */
watch(experimental, (on) => {
  if (on) return;
  /* 正在转场时 go() 会直接丢弃（它不允许半路改 tab）。但这两块面板马上
     被 v-if 卸载，tab 却还停在 1 / 2，整屏就空白了 —— 所以先把转场拆干净。 */
  if (turn || turning.value) {
    stopSettle();
    clearPanels();
    turn = null;
    turning.value = false;
    cancelGlassRestore();
    glassDimmed.value = false;
    liveTabs.value = [];
    previewTab.value = null;
  }
  go(0);
});

/** 离开 AI 板块（tab 1）时清掉"停在二级对话页"的标记：
 *  面板是 CSS 切换、不会 unmount，若用户横滑走时还停在二级对话页，
 *  标记会残留，导致在别的板块按系统返回键被误拦截。 */
watch(tab, (now) => {
  if (now !== 1) setChatActive(false);
  syncIndexContext();
});

function syncFullScreenAiActive() {
  const active = pageVisible.value && experimental.value && tab.value === 1;
  // 细化 fullScreenChatVisible：进入 Tab 1 仅隐藏悬浮球，是否真正看见 chat 视图由 AiPanel 同步，防 models 页误吞未读
  aiRuntime.setFullScreenAiActive(active, { chatVisible: false });
}

watch([tab, experimental, pageVisible], () => {
  syncFullScreenAiActive();
});

function flushRequestedTab() {
  const requested = aiRuntime.consumeRequestedTab();
  if (requested === null || requested === undefined) return;
  if (!TAB_ORDER.includes(requested)) return;
  if (!experimental.value && requested !== 0) return;
  if (turn || turning.value) {
    stopSettle();
    clearPanels();
    turn = null;
    turning.value = false;
    cancelGlassRestore();
    glassDimmed.value = false;
    liveTabs.value = [];
    previewTab.value = null;
  }
  const skipScrollRestore = requested === 1 && aiRuntime.pendingOpenChatView;
  go(requested, { skipScrollRestore });
}

watch(() => aiRuntime.requestedTab, (val) => {
  if (val !== null) flushRequestedTab();
});

function syncIndexContext() {
  if (!exam.loaded) exam.init();
  const label = tab.value === 3 ? '首页 · 收藏夹' : '首页学情总览';
  aiContext.setContext({ page: 'index', label });
}

function triggerReturnTransition() {
  if (typeof window === 'undefined') return;
  const targetY = Math.max(0, savedSubPageScrollY || scrollMemo.get(tab.value) || 0);
  scrollMemo.save(tab.value, targetY);
  // 首帧渲染前同步恢复滚动位置，并在下一帧补一次兜底防止路由切换重写 scrollY
  restoreWindowScroll(targetY);
  if (reduceMotion() || keyboardLocked() || turning.value) return;
  if (returnAnimTimer) window.clearTimeout(returnAnimTimer);
  returning.value = true;
  returnAnimTimer = window.setTimeout(() => {
    returnAnimTimer = 0;
    returning.value = false;
  }, 260);
}

onMounted(() => {
  pageVisible.value = true;
  aiRuntime.initFromLab();
  syncIndexContext();
  syncFullScreenAiActive();
  flushRequestedTab();
  if (typeof window !== 'undefined') {
    enterMarkTimer = window.setTimeout(() => {
      enterMarkTimer = 0;
      hasEntered.value = true;
    }, 680);
  } else {
    hasEntered.value = true;
  }
});

onShow(() => {
  pageVisible.value = true;
  lab.init();
  aiRuntime.initFromLab();
  syncIndexContext();
  syncFullScreenAiActive();
  flushRequestedTab();
  if (hasHiddenOnce) {
    hasEntered.value = true;
    triggerReturnTransition();
  }
});

onHide(() => {
  if (typeof window !== 'undefined') {
    savedSubPageScrollY = readWindowScrollY();
    scrollMemo.save(tab.value, savedSubPageScrollY);
  }
  cancelPendingScrollRestore();
  hasHiddenOnce = true;
  pageVisible.value = false;
  returning.value = false;
  aiRuntime.setFullScreenAiActive(false);
});

/* ── 左右滑动：这次是真的跟手 ──
   方向跟底栏一致：AI 在最左、单词在中、音乐在最右，
   手指往右移露出来的是左边那块，往左移才是右边那块。
   起手先锁一次轴向，锁成横向就一路认到底，不再看纵向漂移 ——
   AI 面板内容长，斜着滑很容易被判成"在竖着滚"，音乐就永远到不了。 */
const EDGE_GUARD = 36;
const AXIS_LOCK = 10;
const SWIPE_SLOP = 160;
const SWIPE_MIN = 44;
let startX = 0;
let startY = 0;
let startAt = 0;
let axis: '' | 'x' | 'y' = '';
/** 已经进入转场并跟手拖过 */
let dragging = false;
let samples: { x: number; t: number }[] = [];

/** 向上检查触点是否落在任意横向可滚容器内，避免横向划条带偏整页切换 */
function hasHorizontalScroller(el: HTMLElement | null): boolean {
  if (!el || typeof window === 'undefined' || typeof window.getComputedStyle !== 'function') return false;
  let node: HTMLElement | null = el;
  while (node && node !== document.body && node !== document.documentElement) {
    if (node.classList?.contains('tab-panel')) break;
    const sw = Number(node.scrollWidth) || 0;
    const cw = Number(node.clientWidth) || 0;
    if (sw > cw + 2) {
      const ox = window.getComputedStyle(node).overflowX;
      if (ox === 'auto' || ox === 'scroll' || ox === 'overlay') return true;
    }
    node = node.parentElement;
  }
  return false;
}

function onTouchStart(event: TouchEvent) {
  axis = '';
  dragging = false;
  samples = [];
  /* 实验性功能关着时只有单词板块一屏，横向手势什么都不该做。
     这里是唯一的闸口：startAt 留 0，后面的 move / end 第一行就会返回，
     纵向滚动完全不受影响。
     必须在起手拦，不能只靠 onTouchEnd 的 step() —— 拖动那条路走的是
     beginTurn(TAB_ORDER[targetPos])，不经过 go() 的 clamp，会把 tab 改成
     1 / 2，而这两块面板是 v-if 渲染的，结果就是滑到一片空白。 */
  if (!experimental.value) {
    startAt = 0;
    return;
  }
  if (turn) {
    // 上一段收尾还没走完，这一下手势不接
    startAt = 0;
    return;
  }
  const touch = event.touches?.[0];
  if (!touch) return;
  // uni 会把 event.target 转成普通对象，不能靠它调用 closest()。
  // 直接按真实触点找 DOM，保证表格、代码块、横滑胶囊条和进度条都能独占本趟手势。
  const target = typeof document !== 'undefined'
    ? document.elementFromPoint(touch.clientX, touch.clientY) as HTMLElement | null
    : null;
  // 输入框挪光标、AI 宽表格/代码块横向阅读、收藏夹/热力图等横向滚动条、音乐进度拖动，都独占本趟手势。
  // 必须在 touchstart 就退出；等 move 再判断时，页面转场和浏览器滚动已经可能开始。
  if (target && typeof target.closest === 'function'
    && (target.closest('input, textarea, [data-horizontal-scroll], .md-table, .md-pre, .player-slider')
      || hasHorizontalScroller(target))) {
    startAt = 0;
    return;
  }
  // 贴着屏幕左右边缘起手的是系统返回手势，别和它抢
  const width = window.innerWidth || 0;
  if (touch.clientX < EDGE_GUARD || touch.clientX > width - EDGE_GUARD) {
    startAt = 0;
    return;
  }
  startX = touch.clientX;
  startY = touch.clientY;
  startAt = Date.now();
  samples.push({ x: touch.clientX, t: startAt });
}

function trackSample(x: number) {
  const now = Date.now();
  samples.push({ x, t: now });
  if (samples.length > 6) samples.shift();
}

/** 最近一小段的横向速度（px/ms，正数表示往右） */
function swipeSpeed() {
  if (samples.length < 2) return 0;
  const last = samples[samples.length - 1];
  const first = samples[0];
  // 松手前手指已经停了：那就是"放下去"，不是"甩出去"
  if (Date.now() - last.t > 90) return 0;
  const dt = last.t - first.t;
  if (dt <= 0) return 0;
  return (last.x - first.x) / dt;
}

function onTouchMove(event: TouchEvent) {
  if (!startAt || axis === 'y') return;
  const touch = event.touches?.[0];
  if (!touch) return;
  const dx = touch.clientX - startX;
  const dy = touch.clientY - startY;
  if (!axis) {
    if (Math.abs(dx) < AXIS_LOCK && Math.abs(dy) < AXIS_LOCK) return;
    // 横向要明确压过纵向，才算是想翻板块
    axis = Math.abs(dx) > Math.abs(dy) * 1.2 ? 'x' : 'y';
    if (axis === 'y') {
      startAt = 0;
      return;
    }
  }
  trackSample(touch.clientX);
  if (reduceMotion() || keyboardLocked()) return;

  const width = window.innerWidth || 1;
  const dir: 1 | -1 = dx > 0 ? -1 : 1;
  const pos = visual(tab.value);
  const targetPos = pos + dir;
  const blocked = targetPos < 0 || targetPos >= TAB_ORDER.length;

  if (!dragging) {
    if (Math.abs(dx) < 4) return;
    dragging = true;
    beginTurn(blocked ? tab.value : TAB_ORDER[targetPos], dir, blocked ? 0 : 1, blocked);
  }
  if (!turn) return;
  const signed = turn.dir === 1 ? -dx : dx;
  const progress = turn.blocked
    ? dampBeyond(signed) / width
    : Math.min(spanOf(turn), Math.max(0, signed / width));
  turn.progress = progress;
  schedule(progress);
}

function spanOf(state: TurnState) {
  return state.blocked ? 1 : state.span;
}

function onTouchEnd(event: TouchEvent) {
  if (!startAt) return;
  const touch = event.changedTouches?.[0];
  const elapsed = Date.now() - startAt;
  const locked = axis;
  const wasDragging = dragging;
  const state = turn;
  startAt = 0;
  axis = '';
  dragging = false;
  // 部分 WebView 的 touchend 不带 changedTouches，退回到最后一个移动点
  const endX = touch ? touch.clientX : samples.length ? samples[samples.length - 1].x : startX;
  const endY = touch ? touch.clientY : startY;
  const dx = endX - startX;
  const dy = endY - startY;
  const speed = swipeSpeed();

  if (wasDragging && state) {
    // 只有沿着「切到目标」方向甩才算数，反着甩是要回去。
    // 不卡总时长：跟手拖动时用户可能慢慢比划半天才松手，那也该认。
    const along = state.dir === 1 ? -speed : speed;
    const commit = !state.blocked && shouldCommit(state.progress, Math.max(0, along));
    finish(commit);
    return;
  }

  if (elapsed > 900) return;
  if (locked !== 'x') return;
  if (Math.abs(dx) < SWIPE_MIN) return;
  // 锁成横向之后又一路往下拉，多半是想滚页面
  if (Math.abs(dy) > SWIPE_SLOP) return;
  step(dx > 0 ? -1 : 1);
}

/** 按视觉顺序挪一格：+1 往右（右邻），-1 往左（左邻） */
function step(direction: -1 | 1) {
  const at = visual(tab.value);
  const next = at + direction;
  if (at < 0 || next < 0 || next >= TAB_ORDER.length) return;
  go(TAB_ORDER[next]);
}

function resetGesture() {
  if (dragging && turn) finish(false);
  startAt = 0;
  axis = '';
  dragging = false;
}

onBeforeUnmount(() => {
  pageVisible.value = false;
  aiRuntime.setFullScreenAiActive(false);
  cancelFrame();
  stopSettle();
  cancelGlassRestore();
  cancelPendingScrollRestore();
  glassDimmed.value = false;
  if (returnAnimTimer) window.clearTimeout(returnAnimTimer);
  if (enterMarkTimer) window.clearTimeout(enterMarkTimer);
  previewTab.value = null;
  if (turn) {
    clearPanels();
    turn = null;
  }
});
</script>

<style scoped>
/* 撑满一屏：面板内容短的时候（AI 还没接入、音乐只有空曲库），
   下面半屏是页面背景而不是 tab-track，从那儿起手滑就收不到事件。
   有底栏时扣掉底部让位的那段，免得短页面凭空多出一条滚动。 */
.tab-track {
  min-height: 100vh;
}
/* 从二级页返回主界面时仅对内部 .tab-track 施加轻微上浮归位，
   BottomNav 是 .tab-track 的兄弟节点（不在其内），全程 position:fixed 钉死屏幕底边零瞬移 */
.tab-track.is-returning {
  animation: homeTrackReturn 240ms cubic-bezier(0.22, 1, 0.36, 1) backwards;
}
@keyframes homeTrackReturn {
  from { transform: translate3d(0, 18rpx, 0); opacity: 0.92; }
  to { transform: translate3d(0, 0, 0); opacity: 1; }
}
.page.has-nav .tab-track {
  min-height: calc(100vh - 164rpx - max(var(--inset-bottom, 0px), env(safe-area-inset-bottom, 0px)));
}
.tab-panel { display: none; }
.tab-panel.is-on { display: block; }

/* ── 旋转木马转场（v3.6.0）────────────────────────────────────
   面板脱离文档流、全部摆进同一个 3D 场景：镜头固定在屏幕中心，
   当前页正对，邻页绕屏幕中轴转到侧后方。摆位由 tabMotion.ts 算，
   这里只负责把「一屏、可裁剪、不留滚动」的舞台搭好。
   注意：.page 此时必须锁成一屏并去掉上下 padding，让面板的 0 点
   正好落在视口顶边 —— AI 顶栏是 fixed，差 28rpx 就会跳一下。 */
.page.is-turning {
  height: 100vh;
  min-height: 0;
  padding: 0;
  overflow: hidden;
}
.page.is-turning .tab-track {
  position: relative;
  height: 100vh;
  min-height: 0;
  /* .page 的 padding 已经归零，舞台天然铺满视口宽，不要再补负 margin，
     否则每个面板会宽出 28rpx，两页交界处对不齐 */
  perspective: 850px;
  perspective-origin: 50% 50%;
}
.tab-panel.is-live {
  display: block;
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 100vh;
  padding: var(--pad-t, 0px) var(--pad-x, 28rpx) 0;
  overflow: hidden;
  backface-visibility: hidden;
  transform-origin: 50% 50%;
  will-change: transform;
}
/* 起手时页面滚到哪，转场层就从哪开始铺：内容整体上移同样的距离 */
.tab-panel.is-live > :first-child {
  margin-top: calc(-1 * var(--tab-shift, 0px));
}
/* 底栏压住内容时多留一段，最后一项不会被挡住 */
.page.has-nav { padding-bottom: calc(164rpx + max(var(--inset-bottom, 0px), env(safe-area-inset-bottom, 0px))); }
.page.has-nav.is-turning { padding-bottom: 0; }
</style>

<style>
/* ── 独立玻璃底板层（GPU opacity 750ms 平滑过渡，彻底消除滑切 Tab 毛玻璃硬闪）──
   严禁直接过渡 backdrop-filter 或在滑动起止暴力硬切 backdrop-filter: none ↔ blur(...)；
   将毛玻璃与半透明底色下沉到独立 ::before 底板层，滑动期间淡出至 opacity: 0，
   落定后通过 GPU opacity 750ms cubic-bezier(0.22, 1, 0.36, 1) 丝滑恢复。 */
.home-index-page .tab-panel .glass-card:not(.theme-epic):not(.theme-astra):not(.backup-modal):not(.session-drawer):not(.gws-panel) {
  isolation: isolate;
  background-color: transparent;
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
}
.home-index-page .tab-panel .glass-card:not(.theme-epic):not(.theme-astra):not(.backup-modal):not(.session-drawer):not(.gws-panel):not(.player-card) {
  position: relative;
}
.home-index-page .tab-panel .glass-card:not(.theme-epic):not(.theme-astra):not(.backup-modal):not(.session-drawer):not(.gws-panel)::before {
  content: "";
  position: absolute;
  inset: 0;
  z-index: -1;
  border-radius: inherit;
  pointer-events: none;
  background: var(--surface);
  -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-sat)) brightness(var(--glass-bright));
  backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-sat)) brightness(var(--glass-bright));
  opacity: 1;
  transition: opacity 750ms cubic-bezier(0.22, 1, 0.36, 1);
  will-change: opacity;
}
html.glass-liquid .home-index-page .tab-panel .glass-card:not(.theme-epic):not(.theme-astra):not(.backup-modal):not(.session-drawer):not(.gws-panel)::before {
  background-image: linear-gradient(135deg, rgba(255, 255, 255, .30), rgba(255, 255, 255, .04) 46%, rgba(255, 255, 255, .12));
}
html.glass-liquid[data-theme="dark"] .home-index-page .tab-panel .glass-card:not(.theme-epic):not(.theme-astra):not(.backup-modal):not(.session-drawer):not(.gws-panel)::before,
html.glass-liquid.has-photo.photo-dark .home-index-page .tab-panel .glass-card:not(.theme-epic):not(.theme-astra):not(.backup-modal):not(.session-drawer):not(.gws-panel)::before {
  background-image: linear-gradient(135deg, rgba(255, 255, 255, .14), rgba(255, 255, 255, .02) 46%, rgba(255, 255, 255, .06));
}
.home-index-page.is-glass-dimmed .tab-panel .glass-card:not(.theme-epic):not(.theme-astra):not(.backup-modal):not(.session-drawer):not(.gws-panel)::before {
  opacity: 0;
}
/* 玻璃总开关关闭时退回实色纸面卡片，保持清晰无模糊 */
html.glass-off .home-index-page .tab-panel .glass-card:not(.theme-epic):not(.theme-astra):not(.backup-modal):not(.session-drawer):not(.gws-panel)::before {
  -webkit-backdrop-filter: none !important;
  backdrop-filter: none !important;
  background-image: none !important;
  opacity: 1 !important;
  transition: none !important;
}
@media (prefers-reduced-motion: reduce) {
  .home-index-page .tab-panel .glass-card::before {
    transition: none !important;
  }
}
/* 首页首屏进场完成后，从二级页返回或动态显隐条目时一律禁用单卡错峰淡入，
   确保整页卡片以统一节奏一起显现，杜绝滚到中部返回时「一半实心一半空白」的闪烁空洞。 */
.home-index-page.has-entered .fade-up {
  animation: none !important;
  opacity: 1;
}
</style>
