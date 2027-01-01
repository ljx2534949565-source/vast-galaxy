<template>
  <view class="page home-index-page" :class="{ 'has-nav': experimental, 'is-turning': turning, 'has-entered': hasEntered }">
    <view
      class="tab-track"
      :class="{ 'is-turning': turning, 'is-returning': returning }"
      @touchstart.passive="onTouchStart"
      @touchmove.passive="onTouchMove"
      @touchend.passive="onTouchEnd"
      @touchcancel.passive="resetGesture"
    >
      <view class="tab-panel" data-tab="0" :class="{ 'is-on': tab === 0, 'is-live': liveTabs.includes(0) }">
        <WordsPanel :panel-active="tab === 0 || liveTabs.includes(0)" />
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
import { isScrollLocked } from '@/utils/scrollLock';
import { useSettingsStore } from '@/stores/settings';
import { useLabStore } from '@/stores/lab';
import { useExamStore } from '@/stores/exam';
import { useAiContextStore } from '@/stores/aiContext';
import { useAiRuntimeStore } from '@/stores/aiRuntime';
import { createTabScrollMemory } from '@/utils/tabMotion';
import {
  CAROUSEL_AXIS_RATIO,
  CAROUSEL_DEADZONE_PX,
  CAROUSEL_EDGE_GUARD_PX,
  CAROUSEL_EXEMPT_SELECTOR,
  carouselDirectMs,
  carouselSettleMs,
  computeCarouselPose,
  dampCarouselBoundary,
  evalCarouselEasing,
  panelOffsetsForProgress,
  resolveCarouselAxis,
  resolveCarouselPair,
  shouldCommitCarousel,
  type CarouselDir
} from '@/utils/tabCarousel';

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

/** 转场中：相邻面板并排进入平面平推舞台，全程维持用户当前恒定玻璃参数 */
const turning = ref(false);
/** 需要以平推层显示的面板（tab 值） */
const liveTabs = ref<number[]>([]);
/** 已经确定要翻过去、但 tab 还没提交：底栏胶囊提前跟着走 */
const previewTab = ref<number | null>(null);

let scrollRestoreRaf = 0;
let scrollRestoreGuardOff: (() => void) | null = null;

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

/* ── Android WebView 零闪屏 2.5D 旋转木马引擎（Phase A3-4b-4）──
   1. 绝不使用 transform-style: preserve-3d 或外层 perspective，杜绝与 backdrop-filter 嵌套导致的闪白/玻璃击穿；
   2. 仅驱动单平面独立透视矩阵 perspective(1200px) translate3d(tx, 0, 0) rotateY(±19deg) scale(0.91..1) + 克制 opacity；
   3. 任何切页（含底栏跨格 AI ↔ 音乐）仅激活「离场页 + 入场页」2 张面板，非参与面板保持 display:none 零重绘；
   4. 单帧 rAF 精确驱动 cubic-bezier(0.22, 1, 0.36, 1)，支持转场中途触摸/连点底栏无缝接管，落定原子清零样式。 */

interface TurnState {
  from: number;
  to: number;
  /** +1 = 去视觉右侧（手指往左滑），-1 = 去视觉左侧 */
  dir: CarouselDir;
  /** 归一化进度 ∈ [0, 1]（0 = 完全在 from，1 = 完全落到 to） */
  progress: number;
  /** 起手时页面滚到哪，转场层要照着这个位置铺内容 */
  scroll: number;
  /** 首尾端阻尼（AI 左边缘 / 音乐右边缘），仅 from 面板参与微倾 */
  blocked: boolean;
  /** 低动效降级模式：退化为无 3D 旋转的极简柔和过渡 */
  reduced: boolean;
  /** 落地后跳过滚动记忆恢复（如 AI 待直达对话视图） */
  skipScrollRestore?: boolean;
}

let turn: TurnState | null = null;
let raf = 0;
let pending = 0;
let settleRaf = 0;
let settling = false;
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

/** 软键盘弹起态（含全屏 AI 对话输入态）整页锁死，绝不触发横滑旋转 */
function keyboardLocked() {
  if (typeof document === 'undefined' || !document.documentElement?.classList) return false;
  const cls = document.documentElement.classList;
  return cls.contains('keyboard-open') || cls.contains('keyboard-chat') || cls.contains('keyboard-ai-full');
}

function isGlobalDragging() {
  if (typeof document === 'undefined' || typeof document.querySelector !== 'function') return false;
  return !!document.querySelector('.today-sort-list.is-dragging-list, .is-dragging');
}

function panels(): HTMLElement[] {
  if (typeof document === 'undefined') return [];
  return Array.from(document.querySelectorAll('.tab-panel')) as HTMLElement[];
}

/** 对单张面板施加 2.5D 独立透视矩阵与克制透明度（opacity=1 时清掉内联值避免多余 Backdrop Root） */
function applyPanelPose(el: HTMLElement, offset: number, width: number, reduced: boolean) {
  const pose = computeCarouselPose(offset, width, { reducedMotion: reduced });
  el.style.transform = pose.transform;
  el.style.transformOrigin = pose.transformOrigin;
  el.style.opacity = pose.opacity >= 0.999 ? '' : String(pose.opacity);
  el.style.zIndex = String(pose.zIndex);
}

/** 按归一化进度 p ∈ [0, 1] 仅重绘参与转场的 2 张面板（或首尾阻尼态的 1 张） */
function paint(progress: number) {
  if (!turn) return;
  const width = window.innerWidth || 390;
  const { fromOffset, toOffset } = panelOffsetsForProgress(progress, turn.dir, turn.blocked);
  for (const el of panels()) {
    const value = Number(el.dataset.tab);
    if (!liveTabs.value.includes(value)) continue;
    if (!el.style.getPropertyValue('--tab-shift')) {
      const remembered = restorePos(value);
      el.style.setProperty('--tab-shift', `${value === turn.from ? turn.scroll : remembered}px`);
    }
    const offset = value === turn.from ? fromOffset : toOffset;
    applyPanelPose(el, offset, width, turn.reduced);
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

function stopSettle() {
  if (settleRaf && typeof window !== 'undefined') {
    window.cancelAnimationFrame(settleRaf);
  }
  settleRaf = 0;
  settling = false;
}

/** 清掉所有内联样式，确保静止态零残留合成层、零 fixed 包含块劫持 */
function clearPanels() {
  for (const el of panels()) {
    el.style.transform = '';
    el.style.transformOrigin = '';
    el.style.opacity = '';
    el.style.transition = '';
    el.style.zIndex = '';
    el.style.willChange = '';
    el.style.removeProperty('--tab-shift');
  }
}

/** 原子落地：更新激活 Tab 并撤除 .is-live/.is-turning，同微任务清理样式并恢复目标滚动位置 */
function commitLanding(state: TurnState, commit: boolean) {
  if (turn !== state) return;
  stopSettle();
  cancelFrame();
  previewTab.value = null;
  const targetY = commit ? restorePos(state.to) : state.scroll;
  const skipScroll = commit && Boolean(state.skipScrollRestore);
  if (commit) {
    tab.value = state.to;
    persist(state.to);
    // 同步刷新全屏 AI 激活态，杜绝离开 AI Tab 时其 ResizeObserver 晚一拍污染新面板滚动
    syncFullScreenAiActive();
  }
  turning.value = false;
  liveTabs.value = [];
  turn = null;
  nextTick(() => {
    clearPanels();
    if (!skipScroll) {
      restoreWindowScroll(targetY);
    }
  });
}

/** 单帧 rAF 驱动 cubic-bezier(0.22, 1, 0.36, 1) 收尾/直达，支持中途触摸或连点底栏无缝接管 */
function animateTurnTo(state: TurnState, targetProgress: 0 | 1, durationMs: number, commit: boolean) {
  stopSettle();
  cancelFrame();
  if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function' || durationMs <= 0) {
    state.progress = targetProgress;
    paint(targetProgress);
    commitLanding(state, commit);
    return;
  }
  const startProgress = state.progress;
  const delta = targetProgress - startProgress;
  if (Math.abs(delta) < 1e-4) {
    state.progress = targetProgress;
    paint(targetProgress);
    commitLanding(state, commit);
    return;
  }

  settling = true;
  const nowFn = () => (typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now());
  let startedAt = nowFn();
  let firstFrame = true;

  const tick = (ts?: number) => {
    settleRaf = 0;
    if (!turn || turn !== state) {
      settling = false;
      return;
    }
    const frameTime = typeof ts === 'number' && Number.isFinite(ts) ? ts : nowFn();
    if (firstFrame) {
      firstFrame = false;
      if (frameTime < startedAt || frameTime - startedAt > 1000) {
        startedAt = frameTime;
      }
    }
    const rawT = Math.min(1, Math.max(0, (frameTime - startedAt) / durationMs));
    const nextProgress = startProgress + delta * evalCarouselEasing(rawT);
    state.progress = nextProgress;
    paint(nextProgress);

    if (rawT >= 1) {
      settling = false;
      state.progress = targetProgress;
      paint(targetProgress);
      commitLanding(state, commit);
      return;
    }
    settleRaf = window.requestAnimationFrame(tick);
  };

  settleRaf = window.requestAnimationFrame(tick);
}

/**
 * 启动一次严格 2 面板的旋转木马转场（首尾阻尼态仅 1 面板）。
 * 在切出 display:none 前同步写入起始位姿与 --tab-shift，杜绝首帧闪空或位置跳变。
 */
function beginTurn(
  to: number,
  dir: CarouselDir,
  blocked: boolean,
  options?: { skipScrollRestore?: boolean }
) {
  if (!experimental.value) return;
  stopSettle();
  cancelFrame();
  cancelPendingScrollRestore();
  hasEntered.value = true;
  const currentScroll = readWindowScrollY();
  const reduced = reduceMotion();
  turn = {
    from: tab.value,
    to,
    dir,
    progress: 0,
    scroll: currentScroll,
    blocked,
    reduced,
    skipScrollRestore: options?.skipScrollRestore
  };
  scrollMemo.save(turn.from, turn.scroll);

  const nextLive = blocked ? [turn.from] : [turn.from, to];
  if (typeof window !== 'undefined') {
    const width = window.innerWidth || 390;
    const { fromOffset, toOffset } = panelOffsetsForProgress(0, dir, blocked);
    for (const el of panels()) {
      const value = Number(el.dataset.tab);
      if (!nextLive.includes(value)) continue;
      el.style.transition = '';
      const shift = value === turn.from ? turn.scroll : restorePos(value);
      el.style.setProperty('--tab-shift', `${shift}px`);
      applyPanelPose(el, value === turn.from ? fromOffset : toOffset, width, reduced);
    }
  }
  liveTabs.value = nextLive;
  turning.value = true;
  nextTick(() => {
    if (!turn) return;
    paint(turn.progress);
  });
}

/** 收尾：commit=true 翻到目标页，false 弹回起手页 */
function finish(commit: boolean) {
  if (!turn) return;
  const state = turn;
  const effectiveCommit = commit && !state.blocked;
  const target: 0 | 1 = effectiveCommit ? 1 : 0;
  const remain = Math.abs(target - state.progress);
  const ms = carouselSettleMs(remain, state.reduced);
  previewTab.value = effectiveCommit ? state.to : state.from;
  animateTurnTo(state, target, ms, effectiveCommit);
}

/** 底栏点击：统一单跳直达（含 AI ↔ 音乐），支持转场中途连点瞬间平滑接管或折返 */
function go(next: number, options?: { skipScrollRestore?: boolean }) {
  const target = Math.min(Math.max(next, 0), experimental.value ? LAST_TAB : 0);
  const skipScroll = Boolean(options?.skipScrollRestore || (target === 1 && aiRuntime.pendingOpenChatView));

  if (turn) {
    // 正在转场中：点击当前目标则继续走完；点击起手页则丝滑原路折返；点击第三页则就地收敛后直达新目标
    if (target === turn.to && !turn.blocked) {
      if (skipScroll) turn.skipScrollRestore = true;
      if (!settling) finish(true);
      return;
    }
    if (target === turn.from) {
      finish(false);
      return;
    }
    const anchor = !turn.blocked && turn.progress >= 0.5 ? turn.to : turn.from;
    stopSettle();
    cancelFrame();
    tab.value = anchor;
    persist(anchor);
    syncFullScreenAiActive();
    turning.value = false;
    liveTabs.value = [];
    turn = null;
    previewTab.value = null;
    clearPanels();
    if (anchor === target) {
      if (!skipScroll) nextTick(() => restoreWindowScroll(restorePos(target)));
      return;
    }
  }

  if (target === tab.value) return;

  if (!experimental.value || keyboardLocked()) {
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

  const pair = resolveCarouselPair(tab.value, target, TAB_ORDER);
  if (!pair || pair.blocked) return;

  beginTurn(pair.to, pair.dir, false, { skipScrollRestore: skipScroll });
  previewTab.value = target;
  const state = turn;
  if (!state) return;
  const ms = carouselDirectMs(state.reduced);
  nextTick(() => {
    if (!turn || turn !== state) return;
    animateTurnTo(state, 1, ms, true);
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
  if (turn || turning.value) {
    const finalTab = turn && !turn.blocked && turn.progress >= 0.5 ? turn.to : tab.value;
    stopSettle();
    cancelFrame();
    if (finalTab !== tab.value) {
      tab.value = finalTab;
      persist(finalTab);
    }
    turning.value = false;
    liveTabs.value = [];
    turn = null;
    previewTab.value = null;
    clearPanels();
  }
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

/* ── 左右滑动：2.5D 旋转木马实时跟手 + 中途无缝接管 + 方向锁严格互斥 ── */
const SWIPE_SLOP = 160;
const SWIPE_MIN = 44;
let startX = 0;
let startY = 0;
let startAt = 0;
let axis: '' | 'x' | 'y' = '';
/** 已经进入转场并跟手拖过 */
let dragging = false;
/** 是否在收尾动画中途截停并接管了已有转场 */
let caughtTurn = false;
let caughtProgress = 0;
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
  caughtTurn = false;
  caughtProgress = 0;
  samples = [];

  if (!experimental.value) {
    startAt = 0;
    return;
  }
  if (!event.touches || event.touches.length !== 1) {
    startAt = 0;
    return;
  }
  if (isScrollLocked() || keyboardLocked() || isGlobalDragging()) {
    startAt = 0;
    return;
  }
  const touch = event.touches[0];
  if (!touch) return;
  const rawTarget = event.target as unknown;
  const target = (typeof HTMLElement !== 'undefined' && rawTarget instanceof HTMLElement)
    ? rawTarget
    : (typeof document !== 'undefined'
      ? document.elementFromPoint(touch.clientX, touch.clientY) as HTMLElement | null
      : null);

  // 无条件让权白名单：输入、滑块、横滚容器、三颗悬浮球、底栏、拖拽排序、弹窗、全屏 AI 输入栏及 [data-no-tab-swipe]
  if (target && typeof target.closest === 'function') {
    if (target.closest(CAROUSEL_EXEMPT_SELECTOR)) {
      startAt = 0;
      return;
    }
    if (!target.closest('.today-sort-list') && hasHorizontalScroller(target)) {
      startAt = 0;
      return;
    }
  }
  // 贴着屏幕左右边缘起手的是系统返回手势，别和它抢
  const width = window.innerWidth || 0;
  if (touch.clientX < CAROUSEL_EDGE_GUARD_PX || touch.clientX > width - CAROUSEL_EDGE_GUARD_PX) {
    startAt = 0;
    return;
  }

  // 转场动画中途再次触摸：立即冻结 rAF 并在当前进度无缝接管，绝不闪白或跳回
  if (turn && settling) {
    stopSettle();
    cancelFrame();
    caughtTurn = true;
    caughtProgress = turn.progress;
    previewTab.value = null;
  } else if (turn) {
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
  if (Date.now() - last.t > 90) return 0;
  const dt = last.t - first.t;
  if (dt <= 0) return 0;
  return (last.x - first.x) / dt;
}

function onTouchMove(event: TouchEvent) {
  if (isScrollLocked() || keyboardLocked() || isGlobalDragging()) {
    if ((dragging || caughtTurn) && turn) finish(false);
    startAt = 0;
    axis = '';
    dragging = false;
    caughtTurn = false;
    return;
  }
  if (!startAt || axis === 'y') return;
  if (!event.touches || event.touches.length !== 1) {
    if ((dragging || caughtTurn) && turn) finish(false);
    startAt = 0;
    axis = '';
    dragging = false;
    caughtTurn = false;
    return;
  }
  const touch = event.touches[0];
  if (!touch) return;
  const dx = touch.clientX - startX;
  const dy = touch.clientY - startY;

  if (!axis) {
    const locked = resolveCarouselAxis(dx, dy, CAROUSEL_DEADZONE_PX, CAROUSEL_AXIS_RATIO);
    if (!locked) return;
    axis = locked;
    if (axis === 'y') {
      // 纵向主导：本次手势永久让权给原生滚动与 useContentBounce
      if (caughtTurn && turn) {
        finish(!turn.blocked && caughtProgress >= 0.5);
      }
      startAt = 0;
      caughtTurn = false;
      return;
    }
  }
  trackSample(touch.clientX);

  const width = window.innerWidth || 390;

  if (caughtTurn && turn) {
    dragging = true;
    const signed = turn.dir === 1 ? -dx : dx;
    const nextProgress = turn.blocked
      ? dampCarouselBoundary(Math.max(0, caughtProgress * width + signed), width)
      : Math.min(1, Math.max(0, caughtProgress + signed / width));
    turn.progress = nextProgress;
    schedule(nextProgress);
    return;
  }

  const dir: CarouselDir = dx > 0 ? -1 : 1;
  const pos = visual(tab.value);
  const targetPos = pos + dir;
  const blocked = targetPos < 0 || targetPos >= TAB_ORDER.length;

  if (!dragging) {
    dragging = true;
    beginTurn(blocked ? tab.value : TAB_ORDER[targetPos], dir, blocked);
  }
  if (!turn) return;
  const signed = turn.dir === 1 ? -dx : dx;
  const effectiveSigned = Math.max(0, signed - CAROUSEL_DEADZONE_PX);
  const progress = turn.blocked
    ? dampCarouselBoundary(effectiveSigned, width)
    : Math.min(1, Math.max(0, effectiveSigned / width));
  turn.progress = progress;
  schedule(progress);
}

function onTouchEnd(event: TouchEvent) {
  if (isScrollLocked() || keyboardLocked() || isGlobalDragging()) {
    if ((dragging || caughtTurn) && turn) finish(false);
    startAt = 0;
    axis = '';
    dragging = false;
    caughtTurn = false;
    return;
  }
  if (!startAt) return;
  const touch = event.changedTouches?.[0];
  const elapsed = Date.now() - startAt;
  const locked = axis;
  const wasDragging = dragging;
  const wasCaught = caughtTurn;
  const state = turn;
  startAt = 0;
  axis = '';
  dragging = false;
  caughtTurn = false;
  const endX = touch ? touch.clientX : samples.length ? samples[samples.length - 1].x : startX;
  const endY = touch ? touch.clientY : startY;
  const dx = endX - startX;
  const dy = endY - startY;
  const speed = swipeSpeed();

  if ((wasDragging || wasCaught) && state) {
    const along = state.dir === 1 ? -speed : speed;
    const commit = !state.blocked && (wasDragging
      ? shouldCommitCarousel(state.progress, Math.max(0, along))
      : state.progress >= 0.5);
    finish(commit);
    return;
  }

  if (elapsed > 900) return;
  if (locked !== 'x') return;
  if (Math.abs(dx) < SWIPE_MIN) return;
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
  if ((dragging || caughtTurn) && turn) finish(false);
  startAt = 0;
  axis = '';
  dragging = false;
  caughtTurn = false;
}

onBeforeUnmount(() => {
  pageVisible.value = false;
  aiRuntime.setFullScreenAiActive(false);
  cancelFrame();
  stopSettle();
  cancelPendingScrollRestore();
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
/* 撑满一屏：面板内容短的时候（AI 空欢迎态、音乐空曲库），扣掉 .page 上下内边距，
   确保短页面不会凭空多出 var(--pad-t) 的幽灵滚动区，彻底杜绝空对话页拖偏/回弹抢手势。 */
.tab-track {
  min-height: calc(100vh - var(--pad-t, 0px) - 42rpx - max(var(--inset-bottom, 0px), env(safe-area-inset-bottom, 0px)));
}
/* 从二级页返回主界面时仅对激活面板内部的 .page-content 施加轻微上浮归位，
   绝不对 .tab-track 施加 transform / opacity —— 否则全屏 AI 的 position:fixed 顶栏
   .ai-head.is-chat 会被降级下移、暴露硬边白矩形，同时保护 ChatComposer / player-card / BottomNav 零偏移。 */
.tab-track.is-returning > .tab-panel.is-on :deep(.page-content) {
  animation: homeContentReturn 240ms cubic-bezier(0.22, 1, 0.36, 1) backwards;
}
@keyframes homeContentReturn {
  from { transform: translate3d(0, 16rpx, 0); }
  to { transform: translate3d(0, 0, 0); }
}
.page.has-nav .tab-track {
  min-height: calc(100vh - var(--pad-t, 0px) - 164rpx - max(var(--inset-bottom, 0px), env(safe-area-inset-bottom, 0px)));
}
.tab-panel { display: none; }
.tab-panel.is-on { display: block; }

/* ── Android WebView 零闪屏 2.5D 旋转木马舞台（Phase A3-4b-4）────────────────────
   严禁设置 transform-style: preserve-3d 或在外层 .tab-track 上设 perspective / opacity：
   每张参与转场的 .tab-panel.is-live 独立应用单平面 perspective(1200px) 矩阵与 backface-visibility: hidden，
   全程仅激活 2 张面板（静止态零 will-change / transform 残留），毛玻璃卡片零闪白、零击穿、满帧 120Hz。 */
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
  overflow: hidden;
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
  -webkit-backface-visibility: hidden;
  backface-visibility: hidden;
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
/* 首页首屏进场完成后，从二级页返回或动态显隐条目时一律禁用单卡错峰淡入，
   确保整页卡片以统一节奏一起显现，杜绝滚到中部返回时「一半实心一半空白」的闪烁空洞。 */
.home-index-page.has-entered .fade-up {
  animation: none !important;
  opacity: 1;
}
</style>
