<template>
  <view v-if="visible && trail.length" class="orb-trail-layer" aria-hidden="true">
    <view
      v-for="(ghost, idx) in trail"
      :key="idx"
      class="orb-ghost"
      :style="ghostStyle(ghost)"
    >
      <view class="orb-ghost-core"></view>
    </view>
  </view>
  <view
    v-if="visible"
    ref="orbEl"
    :data-orb-id="orbId"
    class="music-orb"
    :class="{
      'is-playing': state.playing,
      'is-touching': touching,
      'is-pressing': touching && !dragging,
      'is-tap-confirm': tapConfirming,
      'is-dragging': dragging,
      'is-snapping': snapping,
      'is-edge-left': edge === 'left',
      'is-edge-right': edge === 'right'
    }"
    :style="orbStyle"
    role="button"
    aria-label="音乐悬浮球：按住拖动并自动吸附边缘，单击播放暂停，双击下一曲"
    @click="onTap"
  >
    <!-- 3D 轨道舞台与音频律动层：全部采用纯 GPU transform / opacity / 柔和渐变，严禁每帧 border-radius 与 blur 滤镜。 -->
    <view class="orb-stage" aria-hidden="true">
      <view class="orb-aura"></view>
      <view class="orb-shadow"></view>
      <view class="orb-wave wave-a"></view>
      <view class="orb-wave wave-b"></view>
      <view v-if="tapPulseKey > 0" :key="tapPulseKey" class="orb-tap-ring" aria-hidden="true"></view>
      <view class="orb-ring orb-ring-outer"></view>
      <view class="orb-ring orb-ring-inner"></view>
      <view class="orb-equator"></view>
      <view class="orb-orbit orb-orbit-a">
        <view class="orb-satellite sat-a"></view>
      </view>
      <view class="orb-orbit orb-orbit-b">
        <view class="orb-satellite sat-b"></view>
      </view>
      <view class="orb-orbit orb-orbit-c">
        <view class="orb-satellite sat-c"></view>
      </view>
      <view class="orb-core-shell">
        <view class="orb-core">
          <view class="orb-plasma"></view>
          <view class="orb-fluid"></view>
          <view class="orb-nucleus"></view>
          <view class="orb-emblem" aria-hidden="true">
            <AppIcon class="orb-emblem-icon" name="music" :size="18" />
          </view>
          <view class="orb-sheen"></view>
          <view class="orb-rim"></view>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import {
  emptyPlayerState,
  getPlayerState,
  nativePlayerAvailable,
  nextTrack,
  onAudioLevel,
  onPlayerState,
  pausePlayback,
  readH5AudioLevel,
  resumePlayback,
  type AudioLevelSample,
  type PlayerState
} from '@/utils/musicPlayer';
import { playTapFeedback } from '@/utils/feedback';
import {
  advanceOrb3DPhase,
  advanceOrbPhase,
  clampOrbPosition,
  easeOutCubic,
  EMPTY_ORB_PULSE,
  INITIAL_ORB_3D_PHASE,
  nextOrbPulse,
  snapOrbToEdge,
  stepOrbTilt,
  stepOrbTrail,
  type Orb3DPhase,
  type OrbAudioSample,
  type OrbEdge,
  type OrbPhase,
  type OrbPoint,
  type OrbPulse,
  type OrbTilt,
  type OrbTrailGhost
} from '@/utils/musicOrbMotion';

const POSITION_KEY = 'ky_v1_music_orb_position';
const EDGE_MARGIN = 10;
const SNAP_DURATION_MS = 270;
const sharedPosition = ref<OrbPoint | null>(null);
const sharedEdge = ref<OrbEdge | null>(null);
let orbSeq = 0;

const orbId = ++orbSeq;
/** 浮球自己订阅播放状态，不依赖音乐板块是否挂载——三个板块都能用 */
const state = reactive<PlayerState>({ ...emptyPlayerState });
const visible = computed(() => state.index >= 0);
const orbEl = ref<HTMLElement | null>(null);

/** uni-app 的 <view> 在 H5 可能返回组件实例而非 DOM，统一取真实元素。 */
function orbElement(): HTMLElement | null {
  const raw = orbEl.value as unknown as { $el?: unknown } | null;
  if (raw instanceof HTMLElement) return raw;
  if (raw?.$el instanceof HTMLElement) return raw.$el;
  return typeof document !== 'undefined'
    ? (document.querySelector(`.music-orb[data-orb-id="${orbId}"]`) as HTMLElement | null)
    : null;
}

const position = sharedPosition;
const edge = sharedEdge;
const touching = ref(false);
const dragging = ref(false);
const snapping = ref(false);
const tapConfirming = ref(false);
const tapPulseKey = ref(0);
const trail = ref<OrbTrailGhost[]>([]);

const orbStyle = computed<Record<string, string>>(() => {
  if (!position.value) return {};
  return {
    left: `${position.value.x}px`,
    top: `${position.value.y}px`,
    right: 'auto'
  };
});

function ghostStyle(ghost: OrbTrailGhost): Record<string, string> {
  return {
    transform: `translate3d(${ghost.x.toFixed(1)}px, ${ghost.y.toFixed(1)}px, 0) scale(${ghost.scale.toFixed(3)})`,
    opacity: ghost.alpha.toFixed(3)
  };
}

let unsubState: (() => void) | null = null;
let unsubAudio: (() => void) | null = null;

/* ── 单击 / 双击判定 ────────────────────────────────────────────── */
const DOUBLE_TAP_MS = 260;
const TAP_CONFIRM_MS = 340;
let tapTimer: number | null = null;
let tapConfirmTimer: number | null = null;
let ignoreTapUntil = 0;

function clearTapConfirm() {
  if (tapConfirmTimer !== null) window.clearTimeout(tapConfirmTimer);
  tapConfirmTimer = null;
  tapConfirming.value = false;
}

function triggerTapConfirm(withHaptic = true) {
  clearTapConfirm();
  tapPulseKey.value += 1;
  tapConfirming.value = true;
  tapConfirmTimer = window.setTimeout(() => {
    tapConfirmTimer = null;
    tapConfirming.value = false;
  }, TAP_CONFIRM_MS);
  if (withHaptic) void playTapFeedback();
}

function cancelPendingTap() {
  if (tapTimer !== null) window.clearTimeout(tapTimer);
  tapTimer = null;
}

function registerTap() {
  if (tapTimer !== null) {
    cancelPendingTap();
    void onDouble();
  } else {
    tapTimer = window.setTimeout(() => {
      tapTimer = null;
      void onSingle();
    }, DOUBLE_TAP_MS);
  }
}

function onTap() {
  // 触摸与鼠标已在拖动结束逻辑中主动判定；这里拦截随后补发的合成 click。
  if (Date.now() < ignoreTapUntil) {
    ignoreTapUntil = 0;
    return;
  }
  registerTap();
}

async function onSingle() {
  triggerTapConfirm(true);
  try {
    if (state.playing) Object.assign(state, await pausePlayback());
    else Object.assign(state, await resumePlayback());
  } catch {
    // 播放器暂时不可用：忽略，状态由原生事件兜底刷新
  }
}

async function onDouble() {
  triggerTapConfirm(true);
  try {
    Object.assign(state, await nextTrack());
  } catch {
    // 同上
  }
}

/* ── 独占触摸 / 鼠标拖拽、速度惯性与边缘吸附 ──────────────────────
   触摸层在真实 DOM 上以 capture + passive:false 监听，避免 WebView 抢成页面滚动；
   桌面端同步挂载 mousedown + window mousemove/mouseup，松手按速度预测停靠边。 */
const DRAG_SLOP_PX = 7;
let activeTouchId: number | null = null;
let mouseDragging = false;
let startX = 0;
let startY = 0;
let originX = 0;
let originY = 0;
let dragMoved = false;
let lastPointerX = 0;
let lastPointerY = 0;
let lastPointerAt = 0;
let velX = 0;
let velY = 0;
let boundOrb: HTMLElement | null = null;
const TOUCH_LISTENER: AddEventListenerOptions = { passive: false, capture: true };

interface SnapAnim {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  edge: OrbEdge;
  startedAt: number;
  duration: number;
}
let snapAnim: SnapAnim | null = null;

function orbSize(): { width: number; height: number } {
  const rect = orbElement()?.getBoundingClientRect();
  return {
    width: rect && rect.width > 0 ? rect.width : 58,
    height: rect && rect.height > 0 ? rect.height : 58
  };
}

function clampPosition(point: OrbPoint): OrbPoint {
  const { width, height } = orbSize();
  return clampOrbPosition(point, window.innerWidth, window.innerHeight, width, height, EDGE_MARGIN);
}

function restorePosition() {
  if (!orbElement() || position.value) return;
  try {
    const saved = uni.getStorageSync(POSITION_KEY) as OrbPoint | '';
    if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
      const { width, height } = orbSize();
      const snapped = snapOrbToEdge(saved, window.innerWidth, window.innerHeight, width, height, EDGE_MARGIN, 0);
      position.value = snapped.point;
      edge.value = snapped.edge;
    }
  } catch {
    // 存储不可用时仅本次会话记住位置
  }
}

function persistPosition(point: OrbPoint | null = position.value) {
  if (!point) return;
  try {
    uni.setStorageSync(POSITION_KEY, point);
  } catch {
    // 不影响拖动与播放
  }
}

function cancelSnap() {
  snapAnim = null;
  snapping.value = false;
}

function startSnap() {
  if (!position.value) return;
  const { width, height } = orbSize();
  const target = snapOrbToEdge(position.value, window.innerWidth, window.innerHeight, width, height, EDGE_MARGIN, velX);
  edge.value = target.edge;
  persistPosition(target.point);
  if (Math.hypot(target.point.x - position.value.x, target.point.y - position.value.y) < 1.5) {
    position.value = target.point;
    cancelSnap();
    return;
  }
  snapAnim = {
    fromX: position.value.x,
    fromY: position.value.y,
    toX: target.point.x,
    toY: target.point.y,
    edge: target.edge,
    startedAt: performance.now(),
    duration: SNAP_DURATION_MS
  };
  snapping.value = true;
}

function ownTouch(event: TouchEvent) {
  event.stopPropagation();
  if (event.cancelable) event.preventDefault();
}

function touchById(event: TouchEvent): Touch | null {
  if (activeTouchId === null) return null;
  const lists = [event.touches, event.changedTouches];
  for (const list of lists) {
    for (let index = 0; index < list.length; index++) {
      if (list[index].identifier === activeTouchId) return list[index];
    }
  }
  return null;
}

function beginDrag(clientX: number, clientY: number) {
  const el = orbElement();
  if (!el) return;
  cancelSnap();
  ignoreTapUntil = 0;
  const rect = el.getBoundingClientRect();
  position.value = { x: rect.left, y: rect.top };
  startX = clientX;
  startY = clientY;
  originX = rect.left;
  originY = rect.top;
  lastPointerX = clientX;
  lastPointerY = clientY;
  lastPointerAt = performance.now();
  velX = 0;
  velY = 0;
  dragMoved = false;
  touching.value = true;
}

function moveDrag(clientX: number, clientY: number) {
  const dx = clientX - startX;
  const dy = clientY - startY;
  if (!dragMoved && Math.hypot(dx, dy) < DRAG_SLOP_PX) return;
  if (!dragMoved) {
    dragMoved = true;
    dragging.value = true;
    clearTapConfirm();
    cancelPendingTap();
  }
  const now = performance.now();
  const dt = Math.max(4, now - lastPointerAt);
  velX = 0.55 * velX + 0.45 * ((clientX - lastPointerX) / dt);
  velY = 0.55 * velY + 0.45 * ((clientY - lastPointerY) / dt);
  lastPointerX = clientX;
  lastPointerY = clientY;
  lastPointerAt = now;
  position.value = clampPosition({ x: originX + dx, y: originY + dy });
}

function endDrag(cancelled: boolean) {
  const wasDrag = dragMoved;
  if (performance.now() - lastPointerAt > 90) {
    velX = 0;
    velY = 0;
  }
  dragMoved = false;
  touching.value = false;
  dragging.value = false;
  if (wasDrag) startSnap();
  // 本趟指针手势已经在这里判定，拦截随后可能补发的合成 click。
  ignoreTapUntil = Date.now() + 500;
  if (!wasDrag && !cancelled) registerTap();
}

function onTouchStart(event: TouchEvent) {
  ownTouch(event);
  if (activeTouchId !== null) return;
  const touch = event.touches[0] || event.changedTouches[0];
  if (!touch) return;
  activeTouchId = touch.identifier;
  beginDrag(touch.clientX, touch.clientY);
}

function onTouchMove(event: TouchEvent) {
  ownTouch(event);
  const touch = touchById(event);
  if (touch) moveDrag(touch.clientX, touch.clientY);
}

function onTouchEnd(event: TouchEvent) {
  ownTouch(event);
  if (activeTouchId === null || !touchById(event)) return;
  activeTouchId = null;
  endDrag(false);
}

function onTouchCancel(event: TouchEvent) {
  ownTouch(event);
  if (activeTouchId === null || !touchById(event)) return;
  activeTouchId = null;
  endDrag(true);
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

function unbindTouchLayer() {
  if (mouseDragging) {
    mouseDragging = false;
    window.removeEventListener('mousemove', onMouseMove);
    window.removeEventListener('mouseup', onMouseUp);
  }
  if (!boundOrb) return;
  boundOrb.removeEventListener('touchstart', onTouchStart, true);
  boundOrb.removeEventListener('touchmove', onTouchMove, true);
  boundOrb.removeEventListener('touchend', onTouchEnd, true);
  boundOrb.removeEventListener('touchcancel', onTouchCancel, true);
  boundOrb.removeEventListener('mousedown', onMouseDown);
  boundOrb = null;
}

function bindTouchLayer() {
  const el = orbElement();
  if (!el || el === boundOrb) return;
  unbindTouchLayer();
  boundOrb = el;
  el.addEventListener('touchstart', onTouchStart, TOUCH_LISTENER);
  el.addEventListener('touchmove', onTouchMove, TOUCH_LISTENER);
  el.addEventListener('touchend', onTouchEnd, TOUCH_LISTENER);
  el.addEventListener('touchcancel', onTouchCancel, TOUCH_LISTENER);
  el.addEventListener('mousedown', onMouseDown);
}

function onViewportResize() {
  if (!position.value) return;
  const { width, height } = orbSize();
  const snapped = snapOrbToEdge(position.value, window.innerWidth, window.innerHeight, width, height, EDGE_MARGIN, 0);
  position.value = snapped.point;
  edge.value = snapped.edge;
}

/* ── 真实音频 3D 多层律动 ─────────────────────────────────────────
   Android：原生插件从 ExoPlayer 输出 PCM 计算音量、低频和节拍，50ms 推送一次。
   H5：Web Audio AnalyserNode 在每个动画帧读取真实输出。
   暂停态仅推进旋转与进动角度变量，不重复写入不变的缩放/透明度变量。 */
let rafId = 0;
let displayed: OrbPulse = { ...EMPTY_ORB_PULSE };
let nativeSample: OrbAudioSample = { level: 0, bass: 0, beat: false };
let lastNativeSampleAt = 0;
/** 断续环与内层液态体各存自己的角度，液态体不能由环角度换算，否则每圈会复位一次。 */
let phase: OrbPhase = { ring: 0, blob: 0 };
let phase3D: Orb3DPhase = { ...INITIAL_ORB_3D_PHASE };
let tilt: OrbTilt = { x: 0, y: 0 };
let lastFrameAt = 0;
let audioVarsDirty = true;
let tiltVarsDirty = true;

function setStyleVar(el: HTMLElement, name: string, value: number | string) {
  el.style.setProperty(name, typeof value === 'number' ? value.toFixed(3) : value);
}

function writeMotion(value: OrbPulse, forceAudio = false) {
  const el = orbElement();
  if (!el?.style) return;
  const pulse = Math.min(1, value.level * 0.72 + value.bass * 0.28);
  const rx = Math.sin(phase3D.precess) * (5.5 + 7.5 * pulse) + tilt.x;
  const ry = Math.cos(phase3D.precess * 0.82) * (6.5 + 8.5 * value.bass) + tilt.y;

  // 持续旋转/进动角度变量
  setStyleVar(el, '--stage-rx', `${rx.toFixed(2)}deg`);
  setStyleVar(el, '--stage-ry', `${ry.toFixed(2)}deg`);
  setStyleVar(el, '--ring-angle', `${phase3D.ringOuter.toFixed(2)}deg`);
  setStyleVar(el, '--ring-inner-angle', `${phase3D.ringInner.toFixed(2)}deg`);
  setStyleVar(el, '--equator-angle', `${phase3D.equator.toFixed(2)}deg`);
  setStyleVar(el, '--plasma-angle', `${phase3D.plasma.toFixed(2)}deg`);
  setStyleVar(el, '--orbit-angle', `${phase3D.orbitA.toFixed(2)}deg`);
  setStyleVar(el, '--orbit-angle-b', `${phase3D.orbitB.toFixed(2)}deg`);
  setStyleVar(el, '--orbit-angle-c', `${phase3D.orbitC.toFixed(2)}deg`);
  setStyleVar(el, '--blob-angle', `${phase.blob.toFixed(2)}deg`);

  const hasAudio = value.level > 0 || value.bass > 0 || value.beat > 0;
  const hasTilt = tilt.x !== 0 || tilt.y !== 0;

  if (hasAudio || audioVarsDirty || forceAudio) {
    audioVarsDirty = hasAudio;
    const beat = value.beat;
    const waveProgress = 1 - beat;
    const delayedBeat = Math.max(0, (beat - 0.22) / 0.78);
    setStyleVar(el, '--pulse', pulse);
    setStyleVar(el, '--bass', value.bass);
    setStyleVar(el, '--core-scale', 1 + pulse * 0.09 + beat * 0.05);
    setStyleVar(el, '--aura-scale', 1 + pulse * 0.54 + beat * 0.20);
    setStyleVar(el, '--aura-opacity', 0.24 + pulse * 0.56);
    setStyleVar(el, '--shadow-scale', 0.86 + pulse * 0.24);
    setStyleVar(el, '--wave-scale', 0.86 + waveProgress * 0.96);
    setStyleVar(el, '--wave-opacity', beat * 0.62);
    setStyleVar(el, '--wave2-scale', 0.92 + (1 - delayedBeat) * 1.24);
    setStyleVar(el, '--wave2-opacity', delayedBeat * 0.34);
    setStyleVar(el, '--ring-scale', 1 + value.bass * 0.12 + beat * 0.05);
    setStyleVar(el, '--ring-inner-scale', 1 + pulse * 0.11);
    setStyleVar(el, '--equator-scale', 1 + pulse * 0.14 + beat * 0.07);
    setStyleVar(el, '--satellite-scale', 0.76 + pulse * 0.52 + beat * 0.28);
    setStyleVar(el, '--nucleus-scale', 0.88 + value.bass * 0.26 + beat * 0.14);
    setStyleVar(el, '--nucleus-opacity', 0.24 + value.bass * 0.50);
    setStyleVar(el, '--sheen-opacity', 0.42 + pulse * 0.42);
    // 液态体形变改用纯 GPU transform（平移/旋转/非等比缩放），严禁每帧改写 border-radius。
    const rad = (phase.blob * Math.PI) / 180;
    const blobScaleX = 1 + value.bass * 0.14 - value.level * 0.04;
    const blobScaleY = 1 - value.bass * 0.08 + value.level * 0.12;
    const blobShiftX = Math.sin(rad) * value.level * 2.5;
    const blobShiftY = Math.cos(rad) * value.bass * 2.5;
    setStyleVar(el, '--blob-scale-x', blobScaleX);
    setStyleVar(el, '--blob-scale-y', blobScaleY);
    setStyleVar(el, '--blob-shift-x', `${blobShiftX.toFixed(2)}px`);
    setStyleVar(el, '--blob-shift-y', `${blobShiftY.toFixed(2)}px`);
  }

  if (hasAudio || hasTilt || tiltVarsDirty || forceAudio) {
    tiltVarsDirty = hasTilt;
    setStyleVar(el, '--sheen-shift', `${(24 * value.level - 12 + 0.55 * tilt.y).toFixed(2)}%`);
  }
}

function tick(now: number) {
  const el = orbElement();
  const rect = el?.getBoundingClientRect();
  if (!el || !rect || (rect.width === 0 && rect.height === 0)) {
    lastFrameAt = now;
    rafId = window.requestAnimationFrame(tick);
    return;
  }

  let sample: AudioLevelSample = { level: 0, bass: 0, beat: false };
  if (state.playing) {
    if (nativePlayerAvailable()) {
      sample = Date.now() - lastNativeSampleAt > 240
        ? { level: 0, bass: 0, beat: false }
        : nativeSample;
    } else {
      sample = readH5AudioLevel();
    }
  }

  const frameScale = lastFrameAt ? Math.min(2, Math.max(0.5, (now - lastFrameAt) / 16.667)) : 1;
  lastFrameAt = now;

  if (snapAnim) {
    const progress = (now - snapAnim.startedAt) / snapAnim.duration;
    if (progress >= 1) {
      position.value = { x: snapAnim.toX, y: snapAnim.toY };
      edge.value = snapAnim.edge;
      cancelSnap();
    } else {
      const eased = easeOutCubic(progress);
      position.value = {
        x: snapAnim.fromX + (snapAnim.toX - snapAnim.fromX) * eased,
        y: snapAnim.fromY + (snapAnim.toY - snapAnim.fromY) * eased
      };
    }
  }

  const trailActive = dragging.value || snapping.value;
  if (trailActive || trail.value.length > 0) {
    const point = position.value ?? { x: rect.left, y: rect.top };
    trail.value = stepOrbTrail(trail.value, point, trailActive, frameScale, 6, 4);
  }

  tilt = stepOrbTilt(tilt, velX, velY, dragging.value, frameScale);
  if (!dragging.value) {
    velX *= 0.85;
    velY *= 0.85;
  }

  displayed = state.playing ? nextOrbPulse(displayed, sample) : { ...EMPTY_ORB_PULSE };
  const pulse = Math.min(1, displayed.level * 0.72 + displayed.bass * 0.28);
  phase = advanceOrbPhase(phase, displayed.bass, frameScale);
  phase3D = advanceOrb3DPhase(phase3D, pulse, displayed.bass, frameScale);
  writeMotion(displayed);
  rafId = window.requestAnimationFrame(tick);
}

function startPulse() {
  if (rafId) return;
  lastNativeSampleAt = Date.now();
  lastFrameAt = 0;
  rafId = window.requestAnimationFrame(tick);
}

function stopPulse() {
  if (rafId) window.cancelAnimationFrame(rafId);
  rafId = 0;
  nativeSample = { level: 0, bass: 0, beat: false };
  displayed = { ...EMPTY_ORB_PULSE };
  tilt = { x: 0, y: 0 };
  trail.value = [];
  cancelSnap();
  lastFrameAt = 0;
  audioVarsDirty = true;
  tiltVarsDirty = true;
  writeMotion(displayed, true);
}

watch(() => state.playing, (playing) => {
  if (!playing) {
    nativeSample = { level: 0, bass: 0, beat: false };
    displayed = { ...EMPTY_ORB_PULSE };
  }
  if (visible.value) startPulse();
}, { flush: 'sync' });

watch(visible, async (show) => {
  if (!show) {
    stopPulse();
    unbindTouchLayer();
    return;
  }
  await nextTick();
  restorePosition();
  bindTouchLayer();
  onViewportResize();
  startPulse();
}, { flush: 'post' });

onMounted(async () => {
  try {
    Object.assign(state, await getPlayerState());
  } catch {
    // 拿不到状态就先不显示，等原生事件推送
  }
  try {
    unsubState = await onPlayerState((next) => Object.assign(state, next));
    unsubAudio = await onAudioLevel((sample) => {
      nativeSample = sample;
      lastNativeSampleAt = Date.now();
    });
  } catch {
    // 动画订阅失败不影响播放与拖动
  }
  window.addEventListener('resize', onViewportResize);
  await nextTick();
  restorePosition();
  bindTouchLayer();
  if (visible.value) startPulse();
});

onBeforeUnmount(() => {
  cancelPendingTap();
  clearTapConfirm();
  stopPulse();
  unbindTouchLayer();
  unsubState?.();
  unsubAudio?.();
  window.removeEventListener('resize', onViewportResize);
  activeTouchId = null;
  touching.value = false;
  dragging.value = false;
});
</script>

<style scoped>
.orb-trail-layer {
  position: fixed;
  inset: 0;
  z-index: 79;
  pointer-events: none;
  overflow: hidden;
}
.orb-ghost {
  position: fixed;
  left: 0;
  top: 0;
  width: 116rpx;
  height: 116rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
  will-change: transform, opacity;
}
.orb-ghost-core {
  width: 84rpx;
  height: 84rpx;
  border-radius: 50%;
  background:
    radial-gradient(circle at 32% 28%, rgba(255, 255, 255, .56) 0%, rgba(var(--accent-2-rgb), .40) 40%, rgba(var(--accent-rgb), .14) 68%, transparent 100%);
  box-shadow: 0 0 22rpx rgba(var(--accent-2-rgb), .38), 0 0 38rpx rgba(var(--accent-3-rgb), .20);
}

.music-orb {
  position: fixed;
  right: 20rpx;
  top: 44%;
  width: 116rpx;
  height: 116rpx;
  z-index: 80;
  overflow: visible;
  display: flex;
  align-items: center;
  justify-content: center;
  perspective: 440rpx;
  perspective-origin: 50% 50%;
  -webkit-tap-highlight-color: transparent;
  -webkit-touch-callout: none;
  touch-action: none !important;
  user-select: none;
  -webkit-user-select: none;
  cursor: grab;
  --pulse: 0;
  --bass: 0;
  --drag-scale: 1;
  --press-scale: 1;
  --stage-rx: 0deg;
  --stage-ry: 0deg;
  --core-scale: 1;
  --aura-scale: 1;
  --aura-opacity: 0.24;
  --shadow-scale: 0.86;
  --wave-scale: 1;
  --wave-opacity: 0;
  --wave2-scale: 1;
  --wave2-opacity: 0;
  --ring-angle: 0deg;
  --ring-scale: 1;
  --ring-inner-angle: 48deg;
  --ring-inner-scale: 1;
  --equator-angle: 18deg;
  --equator-scale: 1;
  --orbit-angle: -28deg;
  --orbit-angle-b: 112deg;
  --orbit-angle-c: 236deg;
  --satellite-scale: 0.76;
  --plasma-angle: 0deg;
  --nucleus-scale: 0.88;
  --nucleus-opacity: 0.24;
  --sheen-shift: -12%;
  --sheen-opacity: 0.42;
  --blob-angle: 0deg;
  --blob-scale-x: 1;
  --blob-scale-y: 1;
  --blob-shift-x: 0px;
  --blob-shift-y: 0px;
}
.music-orb.is-touching { z-index: 120; cursor: grabbing; }
.music-orb.is-pressing { --press-scale: 0.88; }
.music-orb.is-dragging { --drag-scale: 0.94; --press-scale: 1; }
.music-orb.is-snapping { --drag-scale: 1.03; }
.music-orb > view { pointer-events: none; }

.orb-core-shell {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  transform: translate3d(0, 0, 0) scale(var(--press-scale));
  transition: transform 120ms cubic-bezier(.22, 1.18, .36, 1);
  will-change: transform;
}
.music-orb.is-tap-confirm .orb-core-shell {
  animation: orb-tap-bounce 340ms cubic-bezier(.22, 1.24, .36, 1) forwards;
}
.orb-tap-ring {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 94rpx;
  height: 94rpx;
  margin: -47rpx 0 0 -47rpx;
  border-radius: 50%;
  border: 3rpx solid rgba(255, 255, 255, .86);
  box-shadow: 0 0 14rpx rgba(var(--accent-2-rgb), .52);
  opacity: 0;
  pointer-events: none;
  will-change: transform, opacity;
  animation: orb-tap-ripple 420ms cubic-bezier(.22, .82, .32, 1) forwards;
}
@keyframes orb-tap-bounce {
  0% { transform: translate3d(0, 0, 0) scale(0.88); }
  45% { transform: translate3d(0, 0, 0) scale(1.11); }
  75% { transform: translate3d(0, 0, 0) scale(0.97); }
  100% { transform: translate3d(0, 0, 0) scale(1); }
}
@keyframes orb-tap-ripple {
  0% { opacity: 0.92; transform: translate3d(0, 0, 0) scale(0.86); }
  55% { opacity: 0.44; transform: translate3d(0, 0, 0) scale(1.52); }
  100% { opacity: 0; transform: translate3d(0, 0, 0) scale(1.82); }
}

.orb-stage {
  position: relative;
  width: 116rpx;
  height: 116rpx;
  overflow: visible;
  display: flex;
  align-items: center;
  justify-content: center;
  transform-style: preserve-3d;
  transform: rotateX(var(--stage-rx)) rotateY(var(--stage-ry)) scale(var(--drag-scale));
  will-change: transform;
}

.orb-aura,
.orb-shadow,
.orb-wave,
.orb-ring,
.orb-equator,
.orb-orbit {
  position: absolute;
  left: 50%;
  top: 50%;
  border-radius: 50%;
  will-change: transform, opacity;
}

/* 光晕与地面阴影使用多段平滑径向渐变（零 filter: blur()），closest-side 确保 72% 处已完全透明无硬边界。 */
.orb-aura {
  width: 264rpx;
  height: 264rpx;
  margin: -132rpx 0 0 -132rpx;
  border: 0;
  overflow: visible;
  background:
    radial-gradient(
      circle closest-side at 50% 50%,
      rgba(var(--accent-2-rgb), .34) 0%,
      rgba(var(--accent-2-rgb), .22) 20%,
      rgba(var(--accent-3-rgb), .12) 38%,
      rgba(var(--accent-rgb), .04) 55%,
      rgba(var(--accent-rgb), 0) 72%,
      transparent 100%
    );
  opacity: var(--aura-opacity);
  transform: translate3d(0, 0, -36rpx) scale(var(--aura-scale));
  pointer-events: none;
}
.orb-shadow {
  width: 84rpx;
  height: 26rpx;
  margin: 50rpx 0 0 -42rpx;
  background: radial-gradient(ellipse at center, rgba(var(--accent-rgb), .30) 0%, rgba(var(--accent-rgb), .12) 48%, transparent 74%);
  opacity: .52;
  transform: translate3d(0, 0, -28rpx) scale(var(--shadow-scale));
}

/* 两层 3D 冲击波错开衰减 */
.orb-wave {
  width: 120rpx;
  height: 120rpx;
  margin: -60rpx 0 0 -60rpx;
  opacity: 0;
  border: 2rpx solid rgba(var(--accent-rgb), .76);
  box-shadow: 0 0 20rpx rgba(var(--accent-rgb), .26), inset 0 0 14rpx rgba(var(--accent-2-rgb), .18);
}
.music-orb.is-playing .wave-a {
  opacity: var(--wave-opacity);
  transform: rotateX(64deg) rotateY(-14deg) scale(var(--wave-scale));
}
.music-orb.is-playing .wave-b {
  opacity: var(--wave2-opacity);
  transform: rotateX(-54deg) rotateY(26deg) scale(var(--wave2-scale));
  border-width: 1rpx;
  border-color: rgba(var(--accent-3-rgb), .74);
}

/* 双层 3D 断续环与赤道环 */
.orb-ring-outer {
  width: 142rpx;
  height: 142rpx;
  margin: -71rpx 0 0 -71rpx;
  border: 2rpx dashed rgba(var(--accent-2-rgb), .58);
  opacity: .32;
  transform: rotateX(60deg) rotateY(18deg) rotate(var(--ring-angle)) scale(var(--ring-scale));
  box-shadow: inset 0 0 18rpx rgba(var(--accent-rgb), .10), 0 0 12rpx rgba(var(--accent-2-rgb), .14);
}
.orb-ring-inner {
  width: 124rpx;
  height: 124rpx;
  margin: -62rpx 0 0 -62rpx;
  border: 1.5rpx dotted rgba(var(--accent-3-rgb), .62);
  opacity: .30;
  transform: rotateX(-52deg) rotateY(56deg) rotate(var(--ring-inner-angle)) scale(var(--ring-inner-scale));
  box-shadow: 0 0 12rpx rgba(var(--accent-3-rgb), .16);
}
.music-orb.is-playing .orb-ring-outer { opacity: .76; }
.music-orb.is-playing .orb-ring-inner { opacity: .68; }

.orb-equator {
  width: 152rpx;
  height: 152rpx;
  margin: -76rpx 0 0 -76rpx;
  border: 2rpx solid transparent;
  border-top-color: rgba(255, 255, 255, .64);
  border-right-color: rgba(var(--accent-3-rgb), .56);
  border-bottom-color: rgba(var(--accent-2-rgb), .24);
  border-left-color: rgba(var(--accent-rgb), .42);
  opacity: .36;
  transform: rotateX(76deg) rotateY(-16deg) rotate(var(--equator-angle)) scale(var(--equator-scale));
  box-shadow: 0 0 14rpx rgba(var(--accent-3-rgb), .16);
}
.music-orb.is-playing .orb-equator { opacity: .82; }

/* 三层 3D 卫星轨道 */
.orb-orbit {
  border: 1rpx solid rgba(var(--accent-2-rgb), .44);
  opacity: .40;
  transform-style: preserve-3d;
  box-shadow: 0 0 10rpx rgba(var(--accent-rgb), .10);
}
.orb-orbit-a {
  width: 148rpx;
  height: 148rpx;
  margin: -74rpx 0 0 -74rpx;
  transform: rotateX(68deg) rotateY(-22deg) rotate(var(--orbit-angle));
}
.orb-orbit-b {
  width: 162rpx;
  height: 162rpx;
  margin: -81rpx 0 0 -81rpx;
  border-color: rgba(var(--accent-3-rgb), .38);
  opacity: .34;
  transform: rotateX(-62deg) rotateY(34deg) rotate(var(--orbit-angle-b));
}
.orb-orbit-c {
  width: 134rpx;
  height: 134rpx;
  margin: -67rpx 0 0 -67rpx;
  border-color: rgba(255, 255, 255, .34);
  opacity: .28;
  transform: rotateX(44deg) rotateY(64deg) rotate(var(--orbit-angle-c));
}
.music-orb.is-playing .orb-orbit-a { opacity: .82; }
.music-orb.is-playing .orb-orbit-b { opacity: .72; }
.music-orb.is-playing .orb-orbit-c { opacity: .64; }

.orb-satellite {
  position: absolute;
  left: 50%;
  top: -7rpx;
  width: 14rpx;
  height: 14rpx;
  margin-left: -7rpx;
  border-radius: 50%;
  background: radial-gradient(circle at 32% 28%, #fff 0 22%, var(--accent-2) 52%, var(--accent) 100%);
  box-shadow: 0 0 14rpx rgba(var(--accent-2-rgb), .84), 0 0 4rpx rgba(255, 255, 255, .90);
  transform: rotateX(-68deg) scale(var(--satellite-scale));
}
.sat-b {
  top: auto;
  bottom: -6rpx;
  width: 11rpx;
  height: 11rpx;
  margin-left: -5.5rpx;
  background: radial-gradient(circle at 32% 28%, #fff 0 22%, var(--accent-3) 54%, var(--accent-2) 100%);
  box-shadow: 0 0 12rpx rgba(var(--accent-3-rgb), .78), 0 0 4rpx rgba(255, 255, 255, .86);
  transform: rotateX(62deg) scale(var(--satellite-scale));
}
.sat-c {
  left: -5rpx;
  top: 50%;
  margin-left: 0;
  margin-top: -5rpx;
  width: 10rpx;
  height: 10rpx;
  background: radial-gradient(circle at 35% 30%, #fff 0 32%, rgba(var(--accent-3-rgb), .92) 72%, var(--accent) 100%);
  box-shadow: 0 0 12rpx rgba(255, 255, 255, .76), 0 0 16rpx rgba(var(--accent-2-rgb), .60);
  transform: rotateY(-64deg) scale(var(--satellite-scale));
}

.orb-core {
  position: relative;
  width: 88rpx;
  height: 88rpx;
  border-radius: 50%;
  overflow: hidden;
  background:
    radial-gradient(circle at 26% 18%, rgba(255, 255, 255, .90), transparent 32%),
    radial-gradient(circle at 74% 82%, rgba(var(--accent-2-rgb), .70), transparent 58%),
    var(--accent-gradient);
  border: 1rpx solid rgba(255, 255, 255, .66);
  box-shadow:
    0 14rpx 32rpx rgba(var(--accent-rgb), .28),
    0 3rpx 8rpx rgba(19, 27, 48, .18),
    inset 0 2rpx 5rpx rgba(255, 255, 255, .58),
    inset 0 -6rpx 12rpx rgba(20, 24, 54, .22);
  transform: translate3d(0, 0, 0) scale(var(--core-scale));
  transition: box-shadow 140ms ease;
  will-change: transform;
}
.music-orb.is-dragging .orb-core {
  box-shadow:
    0 22rpx 44rpx rgba(var(--accent-rgb), .38),
    0 6rpx 14rpx rgba(19, 27, 48, .22),
    inset 0 2rpx 7rpx rgba(255, 255, 255, .78),
    inset 0 -6rpx 12rpx rgba(20, 24, 54, .18);
}
.orb-emblem {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: rgba(255, 255, 255, .94);
  background: radial-gradient(circle at 50% 50%, rgba(255, 255, 255, .20) 0%, transparent 62%);
  opacity: .88;
  transition: opacity 160ms ease;
  pointer-events: none;
}
.music-orb.is-playing .orb-emblem {
  opacity: 1;
}
.orb-emblem-icon {
  display: block;
  pointer-events: none;
}

/* 等离子旋流层：柔和锥形渐变 + 纯旋转 transform，零 blur 滤镜。 */
.orb-plasma {
  position: absolute;
  inset: 4rpx;
  border-radius: 50%;
  background: conic-gradient(
    from 0deg,
    rgba(255, 255, 255, .20),
    rgba(var(--accent-3-rgb), .30) 32%,
    rgba(var(--accent-2-rgb), .08) 62%,
    rgba(255, 255, 255, .22)
  );
  opacity: .56;
  transform: translate3d(0, 0, 0) rotate(var(--plasma-angle));
  will-change: transform;
}

/* 内部液态体：固定有机圆角 + 纯 GPU transform（平移/旋转/非等比缩放），严禁每帧改写 border-radius。 */
.orb-fluid {
  position: absolute;
  inset: 10rpx;
  border-radius: 44% 56% 52% 48% / 48% 44% 56% 52%;
  background:
    radial-gradient(circle at 30% 24%, rgba(255, 255, 255, .42), transparent 40%),
    linear-gradient(145deg, rgba(var(--accent-3-rgb), .32), rgba(var(--accent-2-rgb), .18));
  border: 1rpx solid rgba(255, 255, 255, .24);
  box-shadow: inset 0 0 18rpx rgba(255, 255, 255, .18);
  transform: translate3d(var(--blob-shift-x), var(--blob-shift-y), 0) rotate(var(--blob-angle)) scale(var(--blob-scale-x), var(--blob-scale-y));
  will-change: transform;
}
.orb-nucleus {
  position: absolute;
  inset: 25rpx;
  border-radius: 50%;
  background: radial-gradient(circle at 38% 30%, rgba(255, 255, 255, .68), rgba(var(--accent-3-rgb), .28) 48%, rgba(var(--accent-rgb), .14));
  border: 1rpx solid rgba(255, 255, 255, .28);
  box-shadow: 0 0 20rpx rgba(var(--accent-3-rgb), .28);
  opacity: var(--nucleus-opacity);
  transform: translate3d(0, 0, 0) scale(var(--nucleus-scale));
  will-change: transform, opacity;
}
.orb-sheen {
  position: absolute;
  left: 16rpx;
  top: 11rpx;
  width: 34rpx;
  height: 14rpx;
  border-radius: 50%;
  background: radial-gradient(ellipse at 35% 50%, rgba(255, 255, 255, .86) 0%, rgba(255, 255, 255, .30) 48%, rgba(255, 255, 255, 0) 80%);
  opacity: var(--sheen-opacity);
  transform: translate3d(var(--sheen-shift), 0, 0) rotate(-24deg);
  will-change: transform, opacity;
}
.orb-rim {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  box-shadow:
    inset 0 -8rpx 14rpx rgba(var(--accent-3-rgb), .34),
    inset 4rpx 4rpx 10rpx rgba(255, 255, 255, .28);
  pointer-events: none;
}

@media (prefers-reduced-motion: reduce) {
  .orb-trail-layer,
  .orb-wave,
  .orb-tap-ring,
  .orb-ring,
  .orb-equator,
  .orb-orbit { display: none; }
  .orb-stage,
  .orb-aura,
  .orb-shadow,
  .orb-core-shell,
  .orb-core,
  .orb-plasma,
  .orb-fluid,
  .orb-nucleus,
  .orb-sheen {
    transform: none;
    transition: none;
    animation: none;
  }
}
</style>

<style>
html[data-theme="dark"] .music-orb .orb-core,
html.has-photo.photo-dark .music-orb .orb-core {
  border-color: rgba(255, 255, 255, .56);
  box-shadow:
    0 16rpx 36rpx rgba(0, 0, 0, .44),
    0 6rpx 22rpx rgba(var(--accent-rgb), .42),
    inset 0 2rpx 6rpx rgba(255, 255, 255, .52),
    inset 0 -8rpx 14rpx rgba(8, 12, 32, .38);
}
html.glass-liquid .music-orb .orb-core {
  border-color: rgba(255, 255, 255, .88);
  box-shadow:
    0 14rpx 32rpx rgba(var(--accent-rgb), .30),
    0 3rpx 10rpx rgba(19, 27, 48, .18),
    inset 0 2rpx 7rpx rgba(255, 255, 255, .82),
    inset 0 -6rpx 12rpx rgba(var(--accent-3-rgb), .30);
}
html.glass-off .music-orb .orb-core {
  background:
    radial-gradient(circle at 26% 18%, rgba(255, 255, 255, .86), transparent 34%),
    radial-gradient(circle at 74% 82%, rgba(var(--accent-2-rgb), .74), transparent 58%),
    var(--accent-gradient);
}
html.radio-sleep-active .music-orb,
html.radio-sleep-active .orb-trail-layer {
  opacity: 0 !important;
  pointer-events: none !important;
  visibility: hidden !important;
}
</style>
