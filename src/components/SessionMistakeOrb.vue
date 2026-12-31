<template>
  <view v-if="items.length > 0" class="session-mistake-root">
    <!-- 全屏自由拖动、松手左右贴边吸附、纯 GPU transform 合成（对齐音乐悬浮球无空气墙） -->
    <view
      ref="orbEl"
      class="mistake-orb-anchor"
      :class="{ 'is-dragging': isDragging, 'is-snapping': isSnapping }"
      :style="anchorStyle"
      role="button"
      :aria-label="`本轮错词 ${items.length} 个，轻点查看，按住可全屏自由拖动`"
      @click="onClickOrb"
    >
      <view class="mistake-orb-body" :class="{ 'is-bouncing': isBouncing }">
        <view class="mistake-orb-aura" aria-hidden="true" />
        <view class="mistake-orb-halo" aria-hidden="true" />
        <view class="mistake-orb-sphere" aria-hidden="true">
          <view class="mistake-orb-pearl" />
          <view class="mistake-orb-sheen" />
          <view class="mistake-orb-rim" />
        </view>
        <view class="mistake-orb-emblem" aria-hidden="true">
          <AppIcon class="mistake-orb-icon" name="target" :size="20" />
        </view>
        <view class="mistake-orb-badge" aria-hidden="true">{{ badgeText }}</view>
      </view>
    </view>

    <!-- 随手回看浮层：关闭后完全卸载，不残留 backdrop-filter -->
    <view
      v-if="panelMounted"
      class="mistake-sheet-mask"
      :class="{ 'is-open': isOpen }"
      @click="close"
    >
      <view
        class="mistake-sheet glass-card"
        :class="{ 'is-open': isOpen }"
        role="dialog"
        aria-modal="true"
        aria-label="本轮错词回看"
        @click.stop
      >
        <view class="mistake-sheet-head">
          <view class="mistake-sheet-titles">
            <view class="mistake-sheet-title-row">
              <text class="mistake-sheet-title">本轮错词</text>
              <text class="mistake-sheet-count">{{ items.length }}</text>
            </view>
            <text class="mistake-sheet-sub">最新答错置顶 · 点小喇叭即时跟读</text>
          </view>
          <button
            class="mistake-sheet-close"
            aria-label="关闭本轮错词浮层"
            @click="close"
          >
            <AppIcon name="close" :size="18" />
          </button>
        </view>

        <view class="mistake-list">
          <view
            v-for="row in viewRows"
            :key="row.entry.word.id"
            class="mistake-row"
          >
            <view class="mistake-row-main">
              <view class="mistake-word-line">
                <text class="mistake-word serif">{{ row.entry.word.word }}</text>
                <text v-if="row.entry.word.phonetic" class="mistake-phonetic">{{ row.entry.word.phonetic }}</text>
              </view>

              <view class="mistake-meaning-line">
                <text v-if="row.posLabel" class="mistake-pos">{{ row.posLabel }}</text>
                <text class="mistake-meaning">{{ row.meaningText }}</text>
              </view>

              <view v-if="row.badge.level !== 'none' || row.entry.sessionWrongCount > 1" class="mistake-tags">
                <text
                  v-if="row.badge.level !== 'none'"
                  class="mistake-tag"
                  :class="`is-${row.badge.level}`"
                >{{ row.badge.label }}</text>
                <text v-if="row.entry.sessionWrongCount > 1" class="mistake-tag is-session">
                  本轮×{{ row.entry.sessionWrongCount }}
                </text>
              </view>
            </view>

            <button
              class="mistake-speak-btn"
              :class="{ 'is-speaking': speakingWord === row.entry.word.word }"
              :aria-label="`朗读 ${row.entry.word.word}`"
              @click.stop="playWord(row.entry.word.word)"
            >
              <AppIcon name="volume" :size="18" />
            </button>
          </view>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import { useTTS } from '@/composables/useTTS';
import { clampOrbPosition, snapOrbToEdge, type OrbPoint } from '@/utils/musicOrbMotion';
import type { SessionMistakeEntry } from '@/utils/sessionMistakes';
import { getStubbornBadge } from '@/utils/wrongStats';
import { useBackOverlay } from '@/utils/backNav';
import { useScrollLock } from '@/utils/scrollLock';

const props = defineProps<{
  items: SessionMistakeEntry[];
  wrongCounts: Record<string, number>;
}>();

const emit = defineEmits<{
  (e: 'open'): void;
  (e: 'close'): void;
}>();

const { speak, stop } = useTTS();

const orbEl = ref<HTMLElement | null>(null);
const position = ref<OrbPoint | null>(null);
const isDragging = ref(false);
const isSnapping = ref(false);
const isBouncing = ref(false);
const isOpen = ref(false);
const panelMounted = ref(false);
const sheetActive = ref(false);
const speakingWord = ref('');

const badgeText = computed(() => (props.items.length > 99 ? '99+' : String(props.items.length)));

const anchorStyle = computed<Record<string, string>>(() => {
  const pos = position.value ?? computeDefaultPosition();
  return {
    transform: `translate3d(${pos.x.toFixed(1)}px, ${pos.y.toFixed(1)}px, 0)`
  };
});

const viewRows = computed(() =>
  props.items.map((entry) => {
    const rawPos = (entry.word.pos || '').trim();
    const rawMeaning = (entry.word.meaning || '').trim();
    const alreadyPrefixed =
      rawPos.length > 0 && rawMeaning.toLowerCase().startsWith(rawPos.toLowerCase());
    return {
      entry,
      posLabel: rawPos && !alreadyPrefixed ? rawPos : '',
      meaningText: rawMeaning,
      badge: getStubbornBadge(props.wrongCounts[String(entry.word.id)] || 0)
    };
  })
);

function resolveOrbElement(): HTMLElement | null {
  const raw = orbEl.value as unknown as { $el?: unknown } | null;
  if (raw instanceof HTMLElement) return raw;
  if (raw?.$el instanceof HTMLElement) return raw.$el;
  return typeof document !== 'undefined'
    ? (document.querySelector('.mistake-orb-anchor') as HTMLElement | null)
    : null;
}

/* ── 浮层开合（仅 transform / opacity 过渡） ──────────────────────── */
const CLOSE_DURATION_MS = 190;
let unmountTimer: ReturnType<typeof setTimeout> | null = null;
let bounceTimer: ReturnType<typeof setTimeout> | null = null;
let rafOpenId = 0;
let emittedOpen = false;

function clearUnmountTimer() {
  if (unmountTimer !== null) {
    clearTimeout(unmountTimer);
    unmountTimer = null;
  }
}

function clearBounceTimer() {
  if (bounceTimer !== null) {
    clearTimeout(bounceTimer);
    bounceTimer = null;
  }
}

function openPanel() {
  if (props.items.length === 0 || emittedOpen) return;
  emittedOpen = true;
  sheetActive.value = true;
  clearUnmountTimer();
  panelMounted.value = true;
  emit('open');
  if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
    if (rafOpenId) window.cancelAnimationFrame(rafOpenId);
    rafOpenId = window.requestAnimationFrame(() => {
      rafOpenId = window.requestAnimationFrame(() => {
        rafOpenId = 0;
        if (emittedOpen) isOpen.value = true;
      });
    });
  } else {
    isOpen.value = true;
  }
}

function close() {
  if (rafOpenId && typeof window !== 'undefined') {
    window.cancelAnimationFrame(rafOpenId);
    rafOpenId = 0;
  }
  if (!emittedOpen && !isOpen.value && !panelMounted.value && !sheetActive.value) return;
  const shouldEmit = emittedOpen;
  emittedOpen = false;
  sheetActive.value = false;
  isOpen.value = false;
  speakingWord.value = '';
  stop();
  clearUnmountTimer();
  unmountTimer = setTimeout(() => {
    unmountTimer = null;
    if (!isOpen.value) panelMounted.value = false;
  }, CLOSE_DURATION_MS);
  if (shouldEmit) emit('close');
}

const overlayId = `session-mistake-orb-${Math.random().toString(36).slice(2, 8)}`;
useBackOverlay(sheetActive, () => close(), {
  id: overlayId,
  priority: 320,
  scope: 'page'
});
useScrollLock(sheetActive, overlayId);

function playWord(word: string) {
  speakingWord.value = word;
  speak(word)
    .catch(() => undefined)
    .finally(() => {
      if (speakingWord.value === word) speakingWord.value = '';
    });
}

function triggerBounce() {
  clearBounceTimer();
  isBouncing.value = false;
  const start = () => {
    isBouncing.value = true;
    bounceTimer = setTimeout(() => {
      bounceTimer = null;
      isBouncing.value = false;
    }, 440);
  };
  if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
    window.requestAnimationFrame(start);
  } else {
    start();
  }
}

/* ── 全屏自由拖动 + 左右贴边吸附（对齐音乐悬浮球无上下空气墙，仅保留最小边缘安全留白） ── */
const DRAG_THRESHOLD_PX = 6;
const EDGE_MARGIN = 10;
const ORB_FALLBACK_SIZE = 46;
const ORB_POS_KEY = 'ky_v1_session_mistake_orb_pos';
const LEGACY_ORB_OFFSET_KEY = 'ky_v1_session_mistake_orb_offset_y';
const TOUCH_OPTS: AddEventListenerOptions = { passive: false, capture: true };

let boundEl: HTMLElement | null = null;
let activeTouchId: number | null = null;
let mouseDragging = false;
let startX = 0;
let startY = 0;
let originX = 0;
let originY = 0;
let moved = false;
let ignoreClickUntil = 0;
let snapTimer: ReturnType<typeof setTimeout> | null = null;

function clearSnapTimer() {
  if (snapTimer !== null) {
    clearTimeout(snapTimer);
    snapTimer = null;
  }
}

function viewportSize(): { vw: number; vh: number } {
  if (typeof window === 'undefined') return { vw: 390, vh: 844 };
  return {
    vw: window.innerWidth || 390,
    vh: window.innerHeight || 844
  };
}

function orbSize(): { width: number; height: number } {
  const rect = resolveOrbElement()?.getBoundingClientRect();
  return {
    width: rect && rect.width > 0 ? rect.width : ORB_FALLBACK_SIZE,
    height: rect && rect.height > 0 ? rect.height : ORB_FALLBACK_SIZE
  };
}

function clampPoint(p: OrbPoint): OrbPoint {
  const { vw, vh } = viewportSize();
  const { width, height } = orbSize();
  return clampOrbPosition(p, vw, vh, width, height, EDGE_MARGIN);
}

function snapPoint(p: OrbPoint): OrbPoint {
  const { vw, vh } = viewportSize();
  const { width, height } = orbSize();
  return snapOrbToEdge(p, vw, vh, width, height, EDGE_MARGIN, 0).point;
}

function computeDefaultPosition(): OrbPoint {
  const { vh } = viewportSize();
  return clampPoint({ x: EDGE_MARGIN, y: vh * 0.78 });
}

function restorePosition() {
  try {
    const saved = uni.getStorageSync(ORB_POS_KEY) as OrbPoint | '';
    if (saved && typeof saved === 'object' && Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
      position.value = snapPoint(saved);
      return;
    }
    const legacyOffset = Number(uni.getStorageSync(LEGACY_ORB_OFFSET_KEY));
    if (Number.isFinite(legacyOffset) && legacyOffset !== 0) {
      const { vh } = viewportSize();
      position.value = snapPoint({ x: EDGE_MARGIN, y: vh * 0.78 + legacyOffset });
      return;
    }
  } catch {
    // 忽略存储异常
  }
  position.value = computeDefaultPosition();
}

function persistPosition(p: OrbPoint) {
  try {
    uni.setStorageSync(ORB_POS_KEY, { x: Math.round(p.x), y: Math.round(p.y) });
  } catch {
    // 忽略存储异常
  }
}

function findTouch(event: TouchEvent): Touch | null {
  if (activeTouchId === null) return null;
  const lists = [event.touches, event.changedTouches];
  for (const list of lists) {
    for (let i = 0; i < list.length; i += 1) {
      if (list[i].identifier === activeTouchId) return list[i];
    }
  }
  return null;
}

function beginDrag(clientX: number, clientY: number) {
  clearSnapTimer();
  isSnapping.value = false;
  ignoreClickUntil = 0;
  const cur = position.value ?? computeDefaultPosition();
  position.value = cur;
  startX = clientX;
  startY = clientY;
  originX = cur.x;
  originY = cur.y;
  moved = false;
}

function moveDrag(clientX: number, clientY: number) {
  const dx = clientX - startX;
  const dy = clientY - startY;
  if (!moved && Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
  if (!moved) {
    moved = true;
    isDragging.value = true;
  }
  position.value = clampPoint({ x: originX + dx, y: originY + dy });
}

function endDrag(cancelled: boolean) {
  const wasDrag = moved;
  moved = false;
  isDragging.value = false;
  ignoreClickUntil = Date.now() + 500;
  if (wasDrag) {
    const snapped = snapPoint(position.value ?? computeDefaultPosition());
    isSnapping.value = true;
    position.value = snapped;
    persistPosition(snapped);
    clearSnapTimer();
    snapTimer = setTimeout(() => {
      snapTimer = null;
      isSnapping.value = false;
    }, 260);
  } else if (!cancelled) {
    openPanel();
  }
}

function onTouchStart(event: TouchEvent) {
  event.stopPropagation();
  if (event.cancelable) event.preventDefault();
  if (activeTouchId !== null) return;
  const touch = event.touches[0] || event.changedTouches[0];
  if (!touch) return;
  activeTouchId = touch.identifier;
  beginDrag(touch.clientX, touch.clientY);
}

function onTouchMove(event: TouchEvent) {
  event.stopPropagation();
  if (event.cancelable) event.preventDefault();
  const touch = findTouch(event);
  if (!touch) return;
  moveDrag(touch.clientX, touch.clientY);
}

function finishTouch(event: TouchEvent, cancelled: boolean) {
  event.stopPropagation();
  if (event.cancelable) event.preventDefault();
  if (activeTouchId === null || !findTouch(event)) return;
  activeTouchId = null;
  endDrag(cancelled);
}

function onTouchEnd(event: TouchEvent) {
  finishTouch(event, false);
}

function onTouchCancel(event: TouchEvent) {
  finishTouch(event, true);
}

function onMouseDown(event: MouseEvent) {
  if (event.button !== 0 || activeTouchId !== null) return;
  event.preventDefault();
  mouseDragging = true;
  beginDrag(event.clientX, event.clientY);
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mouseup', onMouseUp);
}

function onMouseMove(event: MouseEvent) {
  if (!mouseDragging) return;
  event.preventDefault();
  moveDrag(event.clientX, event.clientY);
}

function onMouseUp() {
  if (!mouseDragging) return;
  mouseDragging = false;
  window.removeEventListener('mousemove', onMouseMove);
  window.removeEventListener('mouseup', onMouseUp);
  endDrag(false);
}

function onClickOrb() {
  if (Date.now() < ignoreClickUntil) {
    ignoreClickUntil = 0;
    return;
  }
  openPanel();
}

function unbindTouch() {
  if (mouseDragging) {
    mouseDragging = false;
    window.removeEventListener('mousemove', onMouseMove);
    window.removeEventListener('mouseup', onMouseUp);
  }
  if (!boundEl) return;
  boundEl.removeEventListener('touchstart', onTouchStart, true);
  boundEl.removeEventListener('touchmove', onTouchMove, true);
  boundEl.removeEventListener('touchend', onTouchEnd, true);
  boundEl.removeEventListener('touchcancel', onTouchCancel, true);
  boundEl.removeEventListener('mousedown', onMouseDown);
  boundEl = null;
}

function bindTouch() {
  const el = resolveOrbElement();
  if (!el || el === boundEl) return;
  unbindTouch();
  boundEl = el;
  el.addEventListener('touchstart', onTouchStart, TOUCH_OPTS);
  el.addEventListener('touchmove', onTouchMove, TOUCH_OPTS);
  el.addEventListener('touchend', onTouchEnd, TOUCH_OPTS);
  el.addEventListener('touchcancel', onTouchCancel, TOUCH_OPTS);
  el.addEventListener('mousedown', onMouseDown);
}

function onViewportResize() {
  if (props.items.length > 0 && position.value) {
    position.value = snapPoint(position.value);
  }
}

watch(
  () => [props.items.length, props.items[0]?.lastWrongAt ?? 0] as const,
  async ([nextLen, nextAt], [prevLen, prevAt]) => {
    if (nextLen === 0) {
      if (prevLen > 0) {
        if (emittedOpen || isOpen.value || panelMounted.value) close();
        clearUnmountTimer();
        panelMounted.value = false;
      }
      unbindTouch();
      return;
    }

    if (prevLen === 0) {
      await nextTick();
      bindTouch();
      restorePosition();
      triggerBounce();
      return;
    }

    if (nextLen !== prevLen || nextAt !== prevAt) {
      triggerBounce();
    }
  },
  { flush: 'post' }
);

onMounted(async () => {
  if (typeof window !== 'undefined') {
    window.addEventListener('resize', onViewportResize);
  }
  if (props.items.length > 0) {
    await nextTick();
    bindTouch();
    restorePosition();
  }
});

onBeforeUnmount(() => {
  clearUnmountTimer();
  clearBounceTimer();
  clearSnapTimer();
  if (rafOpenId && typeof window !== 'undefined') {
    window.cancelAnimationFrame(rafOpenId);
    rafOpenId = 0;
  }
  unbindTouch();
  if (typeof window !== 'undefined') {
    window.removeEventListener('resize', onViewportResize);
  }
  if (emittedOpen || isOpen.value || speakingWord.value) stop();
  emittedOpen = false;
});

defineExpose({ close });
</script>

<style scoped>
/* 层级高于页面内容与 celebrate-layer(40)，低于 screen-feedback(60, pointer-events:none)
   及全局 ConfirmDialog(999) */
.mistake-orb-anchor {
  position: fixed;
  left: 0;
  top: 0;
  z-index: 58;
  width: 92rpx;
  height: 92rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-tap-highlight-color: transparent;
  cursor: grab;
  will-change: transform;
}
.mistake-orb-anchor.is-snapping {
  transition: transform 240ms cubic-bezier(0.22, 1, 0.36, 1);
}
.mistake-orb-anchor.is-dragging {
  cursor: grabbing;
}

.mistake-orb-body {
  position: relative;
  width: 86rpx;
  height: 86rpx;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: visible;
  transform: scale(1);
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
  will-change: transform;
}
.mistake-orb-anchor:active .mistake-orb-body {
  transform: scale(0.94);
}
.mistake-orb-anchor.is-dragging .mistake-orb-body {
  transform: scale(0.92);
}
.mistake-orb-body.is-bouncing {
  animation: mistake-orb-bounce 420ms cubic-bezier(0.22, 1.38, 0.36, 1);
}
@keyframes mistake-orb-bounce {
  0% { transform: scale(1); }
  28% { transform: scale(1.18); }
  58% { transform: scale(0.93); }
  80% { transform: scale(1.06); }
  100% { transform: scale(1); }
}

/* 星璃珠光外晕（绯珊瑚柔光，纯径向渐变零 filter: blur()） */
.mistake-orb-aura {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 176rpx;
  height: 176rpx;
  margin: -88rpx 0 0 -88rpx;
  border-radius: 50%;
  background:
    radial-gradient(
      circle closest-side at 50% 50%,
      rgba(244, 92, 126, 0.34) 0%,
      rgba(251, 146, 108, 0.16) 40%,
      rgba(235, 76, 108, 0.04) 64%,
      transparent 78%
    );
  pointer-events: none;
}
.mistake-orb-halo {
  position: absolute;
  inset: -5rpx;
  border-radius: 50%;
  border: 1.5rpx solid rgba(255, 224, 232, 0.44);
  box-shadow: 0 0 16rpx rgba(244, 92, 126, 0.28);
  opacity: 0.76;
  pointer-events: none;
}
/* 3D 半透明珠光星璃球体（绯红珊瑚光晕，告别平涂灰底） */
.mistake-orb-sphere {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  overflow: hidden;
  border: 1.5rpx solid rgba(255, 255, 255, 0.78);
  background:
    radial-gradient(circle at 27% 19%, rgba(255, 255, 255, 0.92) 0%, rgba(255, 240, 244, 0.34) 26%, transparent 50%),
    radial-gradient(circle at 76% 82%, rgba(255, 186, 132, 0.76) 0%, rgba(244, 102, 134, 0.38) 46%, transparent 74%),
    linear-gradient(140deg, rgba(246, 102, 132, 0.88) 0%, rgba(228, 66, 102, 0.86) 55%, rgba(248, 138, 104, 0.82) 100%);
  box-shadow:
    0 14rpx 30rpx -6rpx rgba(228, 66, 102, 0.42),
    0 4rpx 12rpx rgba(36, 14, 24, 0.22),
    inset 0 2rpx 6rpx rgba(255, 255, 255, 0.72),
    inset 0 -8rpx 14rpx rgba(116, 20, 46, 0.28);
  pointer-events: none;
}
.mistake-orb-pearl {
  position: absolute;
  inset: 7rpx;
  border-radius: 50%;
  background:
    radial-gradient(circle at 32% 26%, rgba(255, 255, 255, 0.46), transparent 44%),
    linear-gradient(145deg, rgba(255, 198, 168, 0.34), rgba(244, 92, 126, 0.16));
  border: 1rpx solid rgba(255, 255, 255, 0.30);
  box-shadow: inset 0 0 14rpx rgba(255, 255, 255, 0.22);
  pointer-events: none;
}
.mistake-orb-sheen {
  position: absolute;
  left: 14rpx;
  top: 9rpx;
  width: 34rpx;
  height: 13rpx;
  border-radius: 50%;
  background: radial-gradient(ellipse at 35% 50%, rgba(255, 255, 255, 0.92) 0%, rgba(255, 255, 255, 0.34) 50%, rgba(255, 255, 255, 0) 82%);
  transform: rotate(-24deg);
  pointer-events: none;
}
.mistake-orb-rim {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  box-shadow:
    inset 0 -8rpx 14rpx rgba(255, 194, 146, 0.44),
    inset 4rpx 4rpx 10rpx rgba(255, 255, 255, 0.38);
  pointer-events: none;
}
.mistake-orb-emblem {
  position: relative;
  z-index: 2;
  width: 56rpx;
  height: 56rpx;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #ffffff;
  background: radial-gradient(circle at 50% 50%, rgba(255, 255, 255, 0.24) 0%, transparent 68%);
  pointer-events: none;
}
.mistake-orb-icon {
  display: block;
  pointer-events: none;
}

.mistake-orb-badge {
  position: absolute;
  z-index: 3;
  top: -8rpx;
  right: -8rpx;
  min-width: 38rpx;
  height: 38rpx;
  padding: 0 10rpx;
  border-radius: 999rpx;
  background:
    radial-gradient(circle at 30% 22%, rgba(255, 255, 255, 0.46), transparent 56%),
    linear-gradient(138deg, #ff6c4c 0%, #df2954 100%);
  color: #ffffff;
  font-size: 20rpx;
  font-weight: 800;
  line-height: 34rpx;
  text-align: center;
  font-variant-numeric: tabular-nums;
  border: 2rpx solid rgba(255, 255, 255, 0.94);
  box-shadow:
    0 6rpx 16rpx rgba(223, 41, 84, 0.46),
    inset 0 2rpx 2rpx rgba(255, 255, 255, 0.56);
  pointer-events: none;
}

/* ── 随手回看浮层：层级高于页内元素与 MusicOrb(80)，严格低于 ConfirmDialog(999) ── */
.mistake-sheet-mask {
  position: fixed;
  inset: 0;
  z-index: 320;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: calc(36rpx + max(var(--inset-top, 0px), env(safe-area-inset-top, 0px)))
    28rpx
    calc(42rpx + max(var(--inset-bottom, 0px), env(safe-area-inset-bottom, 0px)));
  background: var(--dialog-mask);
  -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-sat));
  backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-sat));
  opacity: 0;
  transition: opacity 180ms ease;
  will-change: opacity;
}
.mistake-sheet-mask.is-open {
  opacity: 1;
}

.mistake-sheet {
  width: 100%;
  max-width: 660rpx;
  max-height: 76vh;
  display: flex;
  flex-direction: column;
  padding: 30rpx 26rpx 24rpx;
  border-radius: 30rpx;
  border: 1rpx solid var(--line);
  background:
    linear-gradient(158deg, var(--surface-strong), var(--surface) 74%) padding-box,
    linear-gradient(140deg, var(--glass-sheen), rgba(255, 255, 255, 0.06) 46%, var(--glass-refract)) border-box;
  -webkit-backdrop-filter: blur(var(--glass-blur-strong)) saturate(var(--glass-sat)) brightness(var(--glass-bright));
  backdrop-filter: blur(var(--glass-blur-strong)) saturate(var(--glass-sat)) brightness(var(--glass-bright));
  box-shadow: 0 30rpx 64rpx -28rpx var(--shadow-dark), inset 0 2rpx 0 var(--glass-sheen);
  opacity: 0;
  transform: translate3d(-24rpx, 16rpx, 0) scale(0.95);
  transition: transform 200ms cubic-bezier(0.22, 1, 0.32, 1), opacity 180ms ease;
  will-change: transform, opacity;
}
.mistake-sheet.is-open {
  opacity: 1;
  transform: translate3d(0, 0, 0) scale(1);
}

.mistake-sheet-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16rpx;
  padding-bottom: 18rpx;
  border-bottom: 1rpx solid var(--line);
}
.mistake-sheet-titles {
  min-width: 0;
  flex: 1;
}
.mistake-sheet-title-row {
  display: flex;
  align-items: center;
  gap: 12rpx;
}
.mistake-sheet-title {
  color: var(--text);
  font-size: 32rpx;
  font-weight: 760;
  letter-spacing: 0.4rpx;
}
.mistake-sheet-count {
  min-width: 38rpx;
  height: 36rpx;
  padding: 0 12rpx;
  border-radius: 999rpx;
  background: rgba(235, 92, 68, 0.16);
  color: var(--danger);
  font-size: 21rpx;
  font-weight: 800;
  line-height: 36rpx;
  text-align: center;
  font-variant-numeric: tabular-nums;
}
.mistake-sheet-sub {
  display: block;
  margin-top: 6rpx;
  color: var(--text-secondary);
  font-size: 21rpx;
}
.mistake-sheet-close {
  flex: 0 0 auto;
  width: 60rpx;
  height: 60rpx;
  margin: 0;
  padding: 0;
  border-radius: 18rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 120ms ease;
}
.mistake-sheet-close:active {
  transform: scale(0.94);
}

.mistake-list {
  flex: 1;
  min-height: 0;
  margin-top: 14rpx;
  overflow-y: auto;
  overscroll-behavior-y: contain;
  -webkit-overflow-scrolling: touch;
  display: flex;
  flex-direction: column;
  gap: 14rpx;
  padding-right: 4rpx;
}

.mistake-row {
  display: flex;
  align-items: center;
  gap: 16rpx;
  padding: 18rpx 18rpx 18rpx 20rpx;
  border-radius: 22rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
}
.mistake-row-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6rpx;
}
.mistake-word-line {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 8rpx 12rpx;
}
.mistake-word {
  color: var(--text);
  font-size: 32rpx;
  font-weight: 720;
  line-height: 1.25;
  overflow-wrap: anywhere;
}
.mistake-phonetic {
  color: var(--text-secondary);
  font-size: 21rpx;
  line-height: 1.25;
}
.mistake-meaning-line {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 8rpx;
  font-size: 24rpx;
  line-height: 1.45;
  color: var(--text-secondary);
}
.mistake-pos {
  flex: 0 0 auto;
  padding: 1rpx 8rpx;
  border-radius: 8rpx;
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
  font-size: 19rpx;
  font-weight: 700;
}
.mistake-meaning {
  color: var(--text);
  font-size: 24rpx;
  word-break: break-word;
}
.mistake-tags {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8rpx;
  margin-top: 4rpx;
}
.mistake-tag {
  padding: 3rpx 12rpx;
  border-radius: 999rpx;
  font-size: 19rpx;
  font-weight: 720;
  line-height: 1.35;
  border: 1rpx solid transparent;
}
/* 观察：淡橙 */
.mistake-tag.is-watch {
  color: #b45d14;
  background: rgba(245, 166, 35, 0.14);
  border-color: rgba(245, 166, 35, 0.34);
}
/* 惯犯：醒目橙 */
.mistake-tag.is-habitual {
  color: #c2410c;
  background: rgba(249, 115, 22, 0.22);
  border-color: rgba(249, 115, 22, 0.48);
}
/* 宿敌：警示红 */
.mistake-tag.is-nemesis {
  color: #c81e3a;
  background: rgba(235, 64, 92, 0.20);
  border-color: rgba(235, 64, 92, 0.50);
}
/* 本轮多次答错标记 */
.mistake-tag.is-session {
  color: var(--text-secondary);
  background: var(--surface);
  border-color: var(--line);
}

.mistake-speak-btn {
  flex: 0 0 auto;
  width: 68rpx;
  height: 68rpx;
  margin: 0;
  padding: 0;
  border-radius: 20rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--accent-ink);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 120ms ease, opacity 120ms ease;
}
.mistake-speak-btn:active {
  transform: scale(0.92);
}
.mistake-speak-btn.is-speaking {
  color: var(--accent-contrast);
  background: var(--accent-gradient);
  border-color: transparent;
}

@media (prefers-reduced-motion: reduce) {
  .mistake-orb-anchor.is-snapping,
  .mistake-orb-body,
  .mistake-orb-body.is-bouncing,
  .mistake-sheet-mask,
  .mistake-sheet {
    animation: none;
    transition: none;
  }
}
</style>

<!-- 全局覆盖样式必须写在非 scoped block 中，防止 uni 编译器剥离 html.xxx 后半段选择器 -->
<style>
html[data-theme="dark"] .mistake-tag.is-watch,
html.has-photo.photo-dark .mistake-tag.is-watch {
  color: #f6c473;
  background: rgba(245, 166, 35, 0.20);
  border-color: rgba(245, 166, 35, 0.42);
}
html[data-theme="dark"] .mistake-tag.is-habitual,
html.has-photo.photo-dark .mistake-tag.is-habitual {
  color: #fd9b59;
  background: rgba(249, 115, 22, 0.26);
  border-color: rgba(249, 115, 22, 0.56);
}
html[data-theme="dark"] .mistake-tag.is-nemesis,
html.has-photo.photo-dark .mistake-tag.is-nemesis {
  color: #ff8ea1;
  background: rgba(239, 83, 111, 0.28);
  border-color: rgba(255, 112, 136, 0.58);
}
html[data-theme="dark"] .session-mistake-root .mistake-orb-sphere,
html.has-photo.photo-dark .session-mistake-root .mistake-orb-sphere {
  border-color: rgba(255, 232, 238, 0.58);
  background:
    radial-gradient(circle at 27% 19%, rgba(255, 255, 255, 0.86) 0%, rgba(255, 234, 240, 0.26) 26%, transparent 50%),
    radial-gradient(circle at 76% 82%, rgba(255, 168, 120, 0.68) 0%, rgba(235, 76, 108, 0.36) 46%, transparent 74%),
    linear-gradient(142deg, rgba(242, 92, 124, 0.86) 0%, rgba(210, 48, 86, 0.86) 56%, rgba(88, 20, 42, 0.90) 100%);
  box-shadow:
    0 16rpx 36rpx -6rpx rgba(0, 0, 0, 0.56),
    0 6rpx 22rpx rgba(235, 76, 108, 0.44),
    inset 0 2rpx 6rpx rgba(255, 255, 255, 0.58),
    inset 0 -10rpx 16rpx rgba(48, 8, 22, 0.46);
}
html[data-theme="dark"] .session-mistake-root .mistake-orb-halo,
html.has-photo.photo-dark .session-mistake-root .mistake-orb-halo {
  border-color: rgba(255, 210, 222, 0.34);
  box-shadow: 0 0 18rpx rgba(244, 92, 126, 0.36);
}
html[data-theme="dark"] .session-mistake-root .mistake-orb-badge,
html.has-photo.photo-dark .session-mistake-root .mistake-orb-badge {
  border-color: rgba(20, 28, 42, 0.92);
  box-shadow:
    0 6rpx 16rpx rgba(0, 0, 0, 0.46),
    0 2rpx 10rpx rgba(235, 64, 96, 0.46),
    inset 0 2rpx 2rpx rgba(255, 255, 255, 0.52);
}
html.glass-liquid .session-mistake-root .mistake-orb-sphere {
  border-color: rgba(255, 255, 255, 0.92);
  box-shadow:
    0 14rpx 30rpx -6rpx rgba(228, 66, 102, 0.40),
    0 4rpx 12rpx rgba(36, 14, 24, 0.18),
    inset 0 2rpx 7rpx rgba(255, 255, 255, 0.86),
    inset 0 -8rpx 14rpx rgba(255, 192, 144, 0.38);
}
html.glass-liquid[data-theme="dark"] .session-mistake-root .mistake-orb-sphere,
html.glass-liquid.has-photo.photo-dark .session-mistake-root .mistake-orb-sphere {
  border-color: rgba(255, 236, 242, 0.72);
}
html.glass-off .session-mistake-root .mistake-orb-sphere {
  background:
    radial-gradient(circle at 27% 19%, rgba(255, 255, 255, 0.84) 0%, rgba(255, 238, 242, 0.24) 28%, transparent 52%),
    radial-gradient(circle at 76% 82%, rgba(255, 178, 128, 0.66) 0%, transparent 64%),
    linear-gradient(140deg, #f46684 0%, #df3b64 58%, #f48668 100%);
  border-color: rgba(255, 255, 255, 0.66);
}
html.glass-off[data-theme="dark"] .session-mistake-root .mistake-orb-sphere,
html.glass-off.has-photo.photo-dark .session-mistake-root .mistake-orb-sphere {
  background:
    radial-gradient(circle at 27% 19%, rgba(255, 255, 255, 0.78) 0%, rgba(255, 236, 242, 0.20) 28%, transparent 52%),
    radial-gradient(circle at 76% 82%, rgba(255, 166, 118, 0.56) 0%, transparent 64%),
    linear-gradient(142deg, #e85878 0%, #c83258 60%, #5c1930 100%);
  border-color: rgba(255, 224, 234, 0.48);
}
html.glass-liquid .session-mistake-root .mistake-sheet {
  border-color: var(--glass-edge);
}
html.glass-off .session-mistake-root .mistake-sheet {
  background: var(--dialog-fill);
  border-color: var(--line);
}
html.is-wide .session-mistake-root .mistake-sheet {
  max-width: 520px;
}
</style>
