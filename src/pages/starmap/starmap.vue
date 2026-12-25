<template>
  <view class="page starmap-page">
    <view class="starmap-shell">
      <!-- 顶栏与星河总览 -->
      <view class="top-bar starmap-topbar">
        <button class="icon-button starmap-back-btn" aria-label="返回" @click="goBack">
          <AppIcon name="back" :size="24" />
        </button>
        <view class="starmap-heading">
          <view class="top-title starmap-title">浩瀚星河</view>
          <view class="top-subtitle starmap-summary-line">
            <text>已点亮 {{ summary.litCount }}/{{ summary.totalCount }} 颗星</text>
            <text class="summary-dot" aria-hidden="true">·</text>
            <text class="summary-supernova">超新星 {{ summary.supernovaCount }} 颗</text>
          </view>
        </view>
        <view class="starmap-percent-badge" :aria-label="`总点亮进度 ${summary.overallPercent}%`">
          <text class="starmap-percent-num serif">{{ summary.overallPercent }}%</text>
        </view>
      </view>

      <!-- Unit 1–10 横向聚焦胶囊栏 -->
      <scroll-view scroll-x class="starmap-units-scroll" :show-scrollbar="false">
        <view class="starmap-units-row" role="tablist" aria-label="星团快速聚焦">
          <button
            v-for="cluster in starMap.clusters"
            :key="cluster.unitId"
            class="starmap-unit-pill"
            :class="{
              'is-active': activeUnitId === cluster.unitId,
              'is-complete': cluster.totalCount > 0 && cluster.litCount >= cluster.totalCount,
              'has-supernova': cluster.supernovaCount > 0
            }"
            role="tab"
            :aria-selected="activeUnitId === cluster.unitId"
            :aria-label="`聚焦 Unit ${cluster.unitId}，已点亮 ${cluster.litCount}/${cluster.totalCount}`"
            @click="focusUnit(cluster)"
          >
            <text
              class="unit-pill-dot"
              :class="{
                'is-lit': cluster.litCount > 0,
                'is-supernova': cluster.supernovaCount > 0
              }"
              aria-hidden="true"
            />
            <text class="unit-pill-label">U{{ cluster.unitId }}</text>
            <text class="unit-pill-count serif">{{ cluster.litCount }}/{{ cluster.totalCount }}</text>
          </button>
        </view>
      </scroll-view>

      <!-- 纯 GPU 交互星图画布 -->
      <view
        ref="viewportRef"
        class="starmap-viewport"
        :class="{ 'is-dragging': isDragging }"
        @touchstart="onTouchStart"
        @touchmove.stop.prevent="onTouchMove"
        @touchend="onTouchEnd"
        @touchcancel="onTouchCancel"
        @mousedown="onMouseDown"
        @wheel.prevent="onWheel"
        @click="onViewportClick"
      >
        <!-- 静态深空星云氛围层（无动态 blur） -->
        <view class="starmap-bg-nebula" aria-hidden="true" />
        <view class="starmap-bg-stars" aria-hidden="true">
          <view
            v-for="dot in ambientStars"
            :key="dot.id"
            class="bg-star"
            :class="{ 'is-twinkle': dot.twinkle }"
            :style="{
              left: `${dot.left}%`,
              top: `${dot.top}%`,
              width: `${dot.size}px`,
              height: `${dot.size}px`,
              opacity: dot.opacity,
              animationDelay: `${dot.delay}s`
            }"
          />
        </view>

        <!-- 唯一变换容器：纯 translate3d + scale -->
        <view
          class="starmap-canvas"
          :class="{ 'is-animating': isAnimating }"
          :style="canvasStyle"
        >
          <!-- 星座连线（纯 CSS 旋转细线，清晰锐利） -->
          <view
            v-for="line in renderedLinks"
            :key="line.id"
            class="constellation-link"
            :class="{
              'is-lit': line.lit,
              'is-inter-unit': line.interUnit
            }"
            :style="line.style"
            aria-hidden="true"
          />

          <!-- Unit 星团标（U1–U10） -->
          <view
            v-for="cluster in starMap.clusters"
            :key="`cluster-${cluster.unitId}`"
            class="cluster-anchor"
            :class="{
              'is-active': activeUnitId === cluster.unitId,
              'has-supernova': cluster.supernovaCount > 0
            }"
            :style="{ left: `${cluster.cx}px`, top: `${cluster.cy}px` }"
            aria-hidden="true"
          >
            <view class="cluster-badge">
              <text class="cluster-badge-code serif">{{ clusterLabelText(cluster) }}</text>
              <text class="cluster-badge-meta">{{ cluster.litCount }}/{{ cluster.totalCount }}</text>
            </view>
          </view>

          <!-- 40 颗课程星球节点 -->
          <button
            v-for="node in starMap.nodes"
            :key="node.lessonId"
            class="star-node"
            :class="[
              `tier-${node.starTier}`,
              `status-${node.status}`,
              {
                'is-selected': selectedLessonId === node.lessonId,
                'is-next': node.lessonId === nextLessonId && node.status !== 'done'
              }
            ]"
            :style="nodeStyle(node)"
            :aria-label="nodeAriaLabel(node)"
            @click.stop="onNodeTap(node)"
          >
            <!-- 超新星双层轻量呼吸光晕（仅 transform + opacity） -->
            <view v-if="node.starTier === 'supernova'" class="supernova-halo-outer" aria-hidden="true" />
            <view v-if="node.starTier === 'supernova'" class="supernova-halo-inner" aria-hidden="true" />
            <view v-if="node.starTier === 'supernova' || node.starTier === 'purple'" class="star-flare is-h" aria-hidden="true" />
            <view v-if="node.starTier === 'supernova' || node.starTier === 'purple'" class="star-flare is-v" aria-hidden="true" />

            <!-- 待学推荐与选中准星环 -->
            <view v-if="node.lessonId === nextLessonId && node.status !== 'done'" class="star-next-ring" aria-hidden="true" />
            <view v-if="selectedLessonId === node.lessonId" class="star-select-ring" aria-hidden="true" />

            <!-- 单层星光光晕与星核 -->
            <view class="star-glow" aria-hidden="true" />
            <view class="star-core" aria-hidden="true" />

            <!-- 错词角标提示（极小克制红点） -->
            <view v-if="node.mistakeCount > 0" class="star-mistake-dot" aria-hidden="true" />

            <!-- 星标 -->
            <text class="star-label serif">{{ formatNodeLabel(node.shortLabel) }}</text>
          </button>
        </view>

        <!-- 右上角悬浮视角控制按钮 -->
        <view class="starmap-controls" @click.stop @touchstart.stop @mousedown.stop>
          <button class="map-ctrl-btn" aria-label="放大星图" @click="zoomBy(1.26)">
            <text class="map-ctrl-glyph">+</text>
          </button>
          <button class="map-ctrl-btn" aria-label="缩小星图" @click="zoomBy(1 / 1.26)">
            <text class="map-ctrl-glyph">−</text>
          </button>
          <button class="map-ctrl-btn is-reset" aria-label="重置视角" @click="resetView">
            <AppIcon name="reset" :size="16" />
            <text class="map-ctrl-text">重置</text>
          </button>
        </view>

        <!-- 底部星色称号图例条 -->
        <view
          class="starmap-legend"
          :class="{ 'is-hidden': !!selectedNode }"
          @click.stop
          @touchstart.stop
          @mousedown.stop
        >
          <view class="legend-item">
            <view class="legend-dot is-dust" />
            <text class="legend-text">未学</text>
          </view>
          <view class="legend-item">
            <view class="legend-dot is-glimmer" />
            <text class="legend-text">学习中</text>
          </view>
          <view class="legend-item">
            <view class="legend-dot is-blue" />
            <text class="legend-text">基础通关</text>
          </view>
          <view class="legend-item">
            <view class="legend-dot is-purple" />
            <text class="legend-text">中阶称号</text>
          </view>
          <view class="legend-item">
            <view class="legend-dot is-supernova" />
            <text class="legend-text">超新星·顶阶</text>
          </view>
        </view>

        <!-- 底部玻璃详情抽屉卡 -->
        <view
          class="starmap-drawer-wrap"
          :class="{ 'is-open': !!selectedNode }"
          @click.stop
          @touchstart.stop
          @mousedown.stop
        >
          <view v-if="selectedNode" class="starmap-drawer">
            <view class="drawer-handle" aria-hidden="true" />

            <view class="drawer-head">
              <view class="drawer-title-group">
                <view class="drawer-star-emblem" :class="`tier-${selectedNode.starTier}`" :style="nodeStyle(selectedNode)">
                  <view class="emblem-core" />
                </view>
                <view class="drawer-title-copy">
                  <view class="drawer-title-row">
                    <text class="drawer-title serif">{{ selectedNode.name }}</text>
                    <text class="drawer-lesson-chip">L{{ selectedNode.lessonId }}</text>
                  </view>
                  <view class="drawer-sub-row">
                    <text class="drawer-status-pill" :class="`is-${selectedNode.status}`">
                      {{ statusLabel(selectedNode) }}
                    </text>
                    <text
                      v-if="selectedNode.rank"
                      class="drawer-rank-pill"
                      :style="{ background: selectedNode.rank.bg, color: selectedNode.rank.fg }"
                    >
                      {{ selectedNode.rank.title }}
                    </text>
                    <text v-else class="drawer-rank-empty">待点亮称号</text>
                  </view>
                </view>
              </view>

              <button class="drawer-close-btn" aria-label="关闭详情" @click="closeDrawer">
                <AppIcon name="close" :size="18" />
              </button>
            </view>

            <!-- 指标胶囊行 -->
            <view class="drawer-metrics">
              <view class="drawer-metric">
                <text class="metric-label">最快均速</text>
                <text class="metric-value serif">
                  {{ selectedNode.bestAvg !== null ? `${selectedNode.bestAvg.toFixed(2)}s` : '—' }}
                </text>
              </view>
              <view class="drawer-metric">
                <text class="metric-label">掌握词数</text>
                <text class="metric-value serif">{{ selectedNode.learned }}/{{ selectedNode.total }}</text>
              </view>
              <view class="drawer-metric" :class="{ 'has-mistake': selectedNode.mistakeCount > 0 }">
                <text class="metric-label">本课错词</text>
                <text class="metric-value serif">{{ selectedNode.mistakeCount }} 词</text>
              </view>
            </view>

            <!-- 掌握进度条（纯 GPU scaleX） -->
            <view class="drawer-progress-wrap">
              <view class="drawer-progress-head">
                <text class="progress-caption">星轨点亮进度</text>
                <text class="progress-pct serif">{{ Math.round(selectedNode.progressRatio * 100) }}%</text>
              </view>
              <view class="drawer-progress-track">
                <view
                  class="drawer-progress-fill"
                  :class="`tier-${selectedNode.starTier}`"
                  :style="{
                    transform: `scaleX(${Math.max(0, Math.min(1, selectedNode.progressRatio))})`
                  }"
                />
              </view>
            </view>

            <!-- 一键直达双按钮 -->
            <view class="drawer-actions">
              <button class="drawer-btn is-study" @click="startLessonStudy(selectedNode)">
                <AppIcon name="book" :size="18" />
                <text>刷这一课</text>
              </button>
              <button class="drawer-btn is-radio" @click="startLessonRadio(selectedNode)">
                <AppIcon name="music" :size="18" />
                <text>磨耳朵听这课</text>
              </button>
            </view>
          </view>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, getCurrentInstance, nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import { onShow, onUnload } from '@dcloudio/uni-app';
import AppIcon from '@/components/AppIcon.vue';
import words from '@/data/wordsData';
import { useProgressStore } from '@/stores/progress';
import type { WordItem } from '@/utils/quiz';
import {
  buildStarMap,
  STAR_MAP_HEIGHT,
  STAR_MAP_WIDTH,
  type StarNode,
  type UnitCluster
} from '@/utils/starMap';

const MIN_SCALE = 0.38;
const MAX_SCALE = 2.2;
const TAP_SLOP_PX = 8;
const ANIMATE_MS = 280;

interface AmbientStar {
  id: number;
  left: number;
  top: number;
  size: number;
  opacity: number;
  delay: number;
  twinkle: boolean;
}

function makeAmbientStars(count = 44): AmbientStar[] {
  let seed = 20261225;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  return Array.from({ length: count }, (_, idx) => {
    const twinkle = idx % 4 === 0;
    return {
      id: idx,
      left: Math.round(rand() * 980) / 10,
      top: Math.round(rand() * 980) / 10,
      size: idx % 9 === 0 ? 2.8 : idx % 3 === 0 ? 2 : 1.4,
      opacity: Math.round((0.18 + rand() * 0.56) * 100) / 100,
      delay: Math.round(rand() * 50) / 10,
      twinkle
    };
  });
}

const ambientStars = makeAmbientStars(44);
const store = useProgressStore();
const instance = getCurrentInstance();

if (!store.loaded) store.init();

const starMap = computed(() => {
  const mistakeIds = new Set(store.mistakes.map((item) => item.wordId));
  return buildStarMap({
    lessonBoard: store.lessonBoard,
    allWords: words as WordItem[],
    wrongCounts: store.wrongCounts,
    mistakeIds
  });
});

const mapWidth = computed(() => starMap.value.width || STAR_MAP_WIDTH);
const mapHeight = computed(() => starMap.value.height || STAR_MAP_HEIGHT);
const summary = computed(() => starMap.value.summary);
const nextLessonId = computed(() => store.nextLessonPoint.lesson);

const renderedLinks = computed(() => (
  starMap.value.links.map((link) => {
    const dx = link.x2 - link.x1;
    const dy = link.y2 - link.y1;
    const length = Math.hypot(dx, dy);
    const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
    return {
      ...link,
      style: {
        left: `${link.x1}px`,
        top: `${link.y1}px`,
        width: `${length}px`,
        transform: `translate3d(0, -50%, 0) rotate(${angle}deg)`
      }
    };
  })
));

const selectedLessonId = ref<number | null>(null);
const activeUnitId = ref<number>(1);
const selectedNode = computed<StarNode | null>(() => {
  if (selectedLessonId.value === null) return null;
  return starMap.value.nodes.find((n) => n.lessonId === selectedLessonId.value) ?? null;
});

/* ── 纯 GPU 视口变换状态 ──────────────────────────────── */
const viewportRef = ref<unknown>(null);
const vpWidth = ref(390);
const vpHeight = ref(600);
const tx = ref(0);
const ty = ref(0);
const scale = ref(0.75);
const isDragging = ref(false);
const isAnimating = ref(false);

let animateTimer: ReturnType<typeof setTimeout> | null = null;
let initializedCamera = false;
let gestureMoved = 0;
let gestureWasPinch = false;
let lastGestureEndAt = 0;

// 触摸手势状态
let touchMode: 'none' | 'pan' | 'pinch' = 'none';
let panStartX = 0;
let panStartY = 0;
let panOriginTx = 0;
let panOriginTy = 0;
let pinchStartDist = 1;
let pinchStartScale = 1;
let pinchWorldX = 0;
let pinchWorldY = 0;

// 桌面端鼠标拖拽状态
let mouseDragging = false;
let mouseStartX = 0;
let mouseStartY = 0;
let mouseOriginTx = 0;
let mouseOriginTy = 0;

let rafId: number | null = null;
let pendingTx: number | null = null;
let pendingTy: number | null = null;
let pendingScale: number | null = null;

const canvasStyle = computed(() => ({
  width: `${mapWidth.value}px`,
  height: `${mapHeight.value}px`,
  transform: `translate3d(${tx.value.toFixed(2)}px, ${ty.value.toFixed(2)}px, 0) scale(${scale.value.toFixed(4)})`
}));

function clampScale(next: number): number {
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, next));
}

function clampPosition(nextTx: number, nextTy: number, nextScale: number): { x: number; y: number } {
  const w = vpWidth.value || 360;
  const h = vpHeight.value || 520;
  const padX = Math.max(72, w * 0.28);
  const padY = Math.max(72, h * 0.28);
  const scaledW = mapWidth.value * nextScale;
  const scaledH = mapHeight.value * nextScale;
  const minTx = padX - scaledW;
  const maxTx = w - padX;
  const minTy = padY - scaledH;
  const maxTy = h - padY;
  return {
    x: Math.min(Math.max(nextTx, Math.min(minTx, maxTx)), Math.max(minTx, maxTx)),
    y: Math.min(Math.max(nextTy, Math.min(minTy, maxTy)), Math.max(minTy, maxTy))
  };
}

function clearAnimateTimer() {
  if (animateTimer !== null) {
    clearTimeout(animateTimer);
    animateTimer = null;
  }
}

function flushTransform() {
  rafId = null;
  if (pendingScale !== null) scale.value = pendingScale;
  if (pendingTx !== null) tx.value = pendingTx;
  if (pendingTy !== null) ty.value = pendingTy;
  pendingTx = null;
  pendingTy = null;
  pendingScale = null;
}

function scheduleTransform(nextTx: number, nextTy: number, nextScale: number) {
  pendingTx = nextTx;
  pendingTy = nextTy;
  pendingScale = nextScale;
  if (typeof requestAnimationFrame === 'function') {
    if (rafId === null) rafId = requestAnimationFrame(flushTransform);
  } else {
    flushTransform();
  }
}

function cancelScheduledFrame() {
  if (rafId !== null && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  pendingTx = null;
  pendingTy = null;
  pendingScale = null;
}

function applyCamera(nextTx: number, nextTy: number, nextScale: number, animate = false) {
  cancelScheduledFrame();
  const s = clampScale(nextScale);
  const clamped = clampPosition(nextTx, nextTy, s);
  clearAnimateTimer();
  if (animate) {
    isAnimating.value = true;
    scale.value = s;
    tx.value = clamped.x;
    ty.value = clamped.y;
    animateTimer = setTimeout(() => {
      isAnimating.value = false;
      animateTimer = null;
    }, ANIMATE_MS + 30);
  } else {
    isAnimating.value = false;
    scale.value = s;
    tx.value = clamped.x;
    ty.value = clamped.y;
  }
}

function fitAll(animate = true) {
  const w = vpWidth.value || 360;
  const h = vpHeight.value || 520;
  const marginX = 24;
  const marginY = 48;
  const sx = (w - marginX * 2) / mapWidth.value;
  const sy = (h - marginY * 2) / mapHeight.value;
  const fitScale = clampScale(Math.min(sx, sy));
  const nextTx = (w - mapWidth.value * fitScale) / 2;
  const nextTy = (h - mapHeight.value * fitScale) / 2;
  applyCamera(nextTx, nextTy, fitScale, animate);
}

function focusCluster(cluster: UnitCluster, animate = true, preferredScale?: number) {
  const w = vpWidth.value || 360;
  const h = vpHeight.value || 520;
  const fallbackScale = w >= 768 ? 1.08 : 0.96;
  let targetScale = preferredScale ?? scale.value;
  if (preferredScale === undefined) {
    if (targetScale < 0.8 || targetScale > 1.55) targetScale = fallbackScale;
  }
  targetScale = clampScale(targetScale);
  const drawerOffset = selectedNode.value ? Math.min(200, h * 0.24) : 0;
  const nextTx = w / 2 - cluster.cx * targetScale;
  const nextTy = (h - drawerOffset) / 2 - cluster.cy * targetScale;
  activeUnitId.value = cluster.unitId;
  applyCamera(nextTx, nextTy, targetScale, animate);
}

function focusUnit(cluster: UnitCluster) {
  focusCluster(cluster, true, Math.max(0.92, Math.min(1.3, vpWidth.value >= 768 ? 1.12 : 0.98)));
}

function resetView() {
  selectedLessonId.value = null;
  fitAll(true);
}

function zoomBy(factor: number) {
  const nextScale = clampScale(scale.value * factor);
  if (Math.abs(nextScale - scale.value) < 0.001) return;
  const cx = vpWidth.value / 2;
  const cy = vpHeight.value / 2;
  const worldX = (cx - tx.value) / scale.value;
  const worldY = (cy - ty.value) / scale.value;
  const nextTx = cx - worldX * nextScale;
  const nextTy = cy - worldY * nextScale;
  applyCamera(nextTx, nextTy, nextScale, true);
}

function getViewportRect(): { left: number; top: number; width: number; height: number } {
  if (typeof document !== 'undefined') {
    const el = document.querySelector('.starmap-viewport');
    if (el) {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) return rect;
    }
  }
  return { left: 0, top: 0, width: vpWidth.value, height: vpHeight.value };
}

function syncViewportSize(callback?: () => void) {
  const finish = (width: number, height: number) => {
    if (width > 0 && height > 0) {
      vpWidth.value = width;
      vpHeight.value = height;
    }
    callback?.();
  };

  if (typeof document !== 'undefined') {
    const el = document.querySelector('.starmap-viewport');
    if (el) {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        finish(rect.width, rect.height);
        return;
      }
    }
  }

  try {
    const query = uni.createSelectorQuery().in(instance?.proxy);
    query.select('.starmap-viewport').boundingClientRect((rect) => {
      const r = Array.isArray(rect) ? rect[0] : rect;
      if (r && r.width && r.height) {
        finish(r.width, r.height);
      } else {
        const sys = uni.getSystemInfoSync();
        finish(sys.windowWidth || 390, Math.max(360, (sys.windowHeight || 720) - 180));
      }
    }).exec();
  } catch {
    callback?.();
  }
}

function initializeCamera() {
  if (initializedCamera) return;
  initializedCamera = true;
  const targetUnit = store.nextLessonPoint.unit || 1;
  const cluster = starMap.value.clusters.find((c) => c.unitId === targetUnit) ?? starMap.value.clusters[0];
  if (cluster) {
    activeUnitId.value = cluster.unitId;
    const initialScale = vpWidth.value >= 768 ? 0.94 : 0.78;
    focusCluster(cluster, false, initialScale);
  } else {
    fitAll(false);
  }
}

function onResize() {
  syncViewportSize(() => {
    const clamped = clampPosition(tx.value, ty.value, scale.value);
    applyCamera(clamped.x, clamped.y, scale.value, false);
  });
}

/* ── 触摸手势：单指平移 + 双指捏合缩放 ──────────────── */
function getTouchDist(t1: { clientX: number; clientY: number }, t2: { clientX: number; clientY: number }): number {
  return Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
}

function onTouchStart(event: TouchEvent) {
  clearAnimateTimer();
  isAnimating.value = false;
  const touches = event.touches;
  if (!touches || touches.length === 0) return;

  if (touches.length === 1) {
    touchMode = 'pan';
    isDragging.value = true;
    gestureMoved = 0;
    gestureWasPinch = false;
    panStartX = touches[0].clientX;
    panStartY = touches[0].clientY;
    panOriginTx = tx.value;
    panOriginTy = ty.value;
  } else if (touches.length >= 2) {
    touchMode = 'pinch';
    isDragging.value = true;
    gestureWasPinch = true;
    gestureMoved = TAP_SLOP_PX + 1;
    const rect = getViewportRect();
    const midX = (touches[0].clientX + touches[1].clientX) / 2 - rect.left;
    const midY = (touches[0].clientY + touches[1].clientY) / 2 - rect.top;
    pinchStartDist = Math.max(12, getTouchDist(touches[0], touches[1]));
    pinchStartScale = scale.value;
    pinchWorldX = (midX - tx.value) / scale.value;
    pinchWorldY = (midY - ty.value) / scale.value;
  }
}

function onTouchMove(event: TouchEvent) {
  const touches = event.touches;
  if (!touches || touches.length === 0) return;

  if (touchMode === 'pinch' && touches.length >= 2) {
    const rect = getViewportRect();
    const midX = (touches[0].clientX + touches[1].clientX) / 2 - rect.left;
    const midY = (touches[0].clientY + touches[1].clientY) / 2 - rect.top;
    const curDist = Math.max(12, getTouchDist(touches[0], touches[1]));
    const nextScale = clampScale(pinchStartScale * (curDist / pinchStartDist));
    const rawTx = midX - pinchWorldX * nextScale;
    const rawTy = midY - pinchWorldY * nextScale;
    const clamped = clampPosition(rawTx, rawTy, nextScale);
    scheduleTransform(clamped.x, clamped.y, nextScale);
    return;
  }

  if (touchMode === 'pan' && touches.length === 1) {
    const dx = touches[0].clientX - panStartX;
    const dy = touches[0].clientY - panStartY;
    gestureMoved = Math.max(gestureMoved, Math.hypot(dx, dy));
    if (gestureMoved < 2) return;
    const clamped = clampPosition(panOriginTx + dx, panOriginTy + dy, scale.value);
    scheduleTransform(clamped.x, clamped.y, scale.value);
  }
}

function onTouchEnd(event: TouchEvent) {
  const touches = event.touches;
  if (touches && touches.length === 1 && touchMode === 'pinch') {
    // 双指松开一指时平滑接回单指拖拽，避免画面跳变
    touchMode = 'pan';
    panStartX = touches[0].clientX;
    panStartY = touches[0].clientY;
    panOriginTx = pendingTx ?? tx.value;
    panOriginTy = pendingTy ?? ty.value;
    return;
  }
  if (!touches || touches.length === 0) {
    if (gestureMoved >= TAP_SLOP_PX || gestureWasPinch) {
      lastGestureEndAt = Date.now();
    }
    touchMode = 'none';
    isDragging.value = false;
  }
}

function onTouchCancel() {
  touchMode = 'none';
  isDragging.value = false;
  lastGestureEndAt = Date.now();
}

/* ── 桌面端鼠标拖拽 + 滚轮缩放 ──────────────────────── */
function onWindowMouseMove(event: MouseEvent) {
  if (!mouseDragging) return;
  const dx = event.clientX - mouseStartX;
  const dy = event.clientY - mouseStartY;
  gestureMoved = Math.max(gestureMoved, Math.hypot(dx, dy));
  const clamped = clampPosition(mouseOriginTx + dx, mouseOriginTy + dy, scale.value);
  scheduleTransform(clamped.x, clamped.y, scale.value);
}

function onWindowMouseUp() {
  if (!mouseDragging) return;
  mouseDragging = false;
  isDragging.value = false;
  if (gestureMoved >= TAP_SLOP_PX) {
    lastGestureEndAt = Date.now();
  }
  if (typeof window !== 'undefined') {
    window.removeEventListener('mousemove', onWindowMouseMove);
    window.removeEventListener('mouseup', onWindowMouseUp);
  }
}

function onMouseDown(event: MouseEvent) {
  if (event.button !== 0) return;
  clearAnimateTimer();
  isAnimating.value = false;
  mouseDragging = true;
  isDragging.value = true;
  gestureMoved = 0;
  gestureWasPinch = false;
  mouseStartX = event.clientX;
  mouseStartY = event.clientY;
  mouseOriginTx = tx.value;
  mouseOriginTy = ty.value;
  if (typeof window !== 'undefined') {
    window.addEventListener('mousemove', onWindowMouseMove);
    window.addEventListener('mouseup', onWindowMouseUp);
  }
}

function onWheel(event: WheelEvent) {
  const rect = getViewportRect();
  const px = event.clientX - rect.left;
  const py = event.clientY - rect.top;
  const factor = event.deltaY < 0 ? 1.12 : 1 / 1.12;
  const nextScale = clampScale(scale.value * factor);
  if (Math.abs(nextScale - scale.value) < 0.001) return;
  const worldX = (px - tx.value) / scale.value;
  const worldY = (py - ty.value) / scale.value;
  const rawTx = px - worldX * nextScale;
  const rawTy = py - worldY * nextScale;
  applyCamera(rawTx, rawTy, nextScale, false);
}

/* ── 点击与拖动甄别 ──────────────────────────────────── */
function wasRealTap(): boolean {
  if (gestureWasPinch) return false;
  if (gestureMoved >= TAP_SLOP_PX) return false;
  if (Date.now() - lastGestureEndAt < 140) return false;
  return true;
}

function onNodeTap(node: StarNode) {
  if (!wasRealTap()) return;
  selectedLessonId.value = node.lessonId;
  activeUnitId.value = node.unitId;
}

function onViewportClick() {
  if (!wasRealTap()) return;
  if (selectedLessonId.value !== null) {
    selectedLessonId.value = null;
  }
}

function closeDrawer() {
  selectedLessonId.value = null;
}

/* ── 展示辅助 ───────────────────────────────────────── */
function formatNodeLabel(shortLabel: string): string {
  const trimmed = String(shortLabel || '').trim();
  if (!trimmed) return '';
  return /^L/i.test(trimmed) ? trimmed.toUpperCase() : `L${trimmed}`;
}

function clusterLabelText(cluster: UnitCluster): string {
  const trimmed = String(cluster.label || '').trim();
  if (!trimmed) return `U${cluster.unitId}`;
  return /^U/i.test(trimmed) ? trimmed.toUpperCase() : `U${cluster.unitId}`;
}

function nodeStyle(node: StarNode) {
  return {
    left: `${node.x}px`,
    top: `${node.y}px`,
    '--star-color': node.color,
    '--star-glow': node.glowColor
  } as Record<string, string>;
}

function statusLabel(node: StarNode): string {
  if (node.starTier === 'supernova') return '超新星 · 顶阶点亮';
  if (node.starTier === 'purple') return '星紫 · 进阶点亮';
  if (node.status === 'done') return '已点亮';
  if (node.status === 'learning') return '探索中';
  return '未点亮';
}

function nodeAriaLabel(node: StarNode): string {
  const rankPart = node.rank ? `，称号${node.rank.title}` : '';
  return `${node.name}，${statusLabel(node)}，掌握 ${node.learned}/${node.total} 词${rankPart}`;
}

/* ── 导航 ────────────────────────────────────────────── */
function startLessonStudy(node: StarNode) {
  uni.navigateTo({ url: `/pages/study/study?mode=new&scope=${encodeURIComponent(node.key)}` });
}

function startLessonRadio(node: StarNode) {
  uni.navigateTo({ url: `/pages/radio/radio?source=lesson&lesson=${node.lessonId}` });
}

function goBack() {
  uni.navigateBack({ delta: 1, fail: () => uni.reLaunch({ url: '/pages/index/index' }) });
}

function cleanupListeners() {
  clearAnimateTimer();
  cancelScheduledFrame();
  if (typeof window !== 'undefined') {
    window.removeEventListener('mousemove', onWindowMouseMove);
    window.removeEventListener('mouseup', onWindowMouseUp);
    window.removeEventListener('resize', onResize);
  }
}

onShow(() => {
  store.reload();
});

onMounted(() => {
  nextTick(() => {
    syncViewportSize(() => {
      initializeCamera();
    });
  });
  if (typeof window !== 'undefined') {
    window.addEventListener('resize', onResize);
  }
});

onBeforeUnmount(cleanupListeners);
onUnload(cleanupListeners);
</script>

<style scoped>
.starmap-page {
  height: 100vh;
  height: 100dvh;
  min-height: 100vh;
  padding-bottom: calc(20rpx + max(var(--inset-bottom, 0px), env(safe-area-inset-bottom, 0px)));
  display: flex;
  flex-direction: column;
  overflow: hidden;
  overflow: clip;
}

.starmap-shell {
  width: 100%;
  max-width: 1180px;
  margin: 0 auto;
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 14rpx;
}

/* 顶栏 */
.starmap-topbar {
  flex: 0 0 auto;
  margin-bottom: 0;
  gap: 18rpx;
}
.starmap-back-btn {
  flex: 0 0 auto;
}
.starmap-heading {
  flex: 1;
  min-width: 0;
}
.starmap-title {
  line-height: 1.2;
}
.starmap-summary-line {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6rpx;
  margin-top: 6rpx;
  font-size: 22rpx;
  color: var(--text-secondary);
}
.summary-dot {
  opacity: 0.6;
}
.summary-supernova {
  color: #e2863b;
  font-weight: 700;
}
.starmap-percent-badge {
  flex: 0 0 auto;
  height: 58rpx;
  padding: 0 20rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  -webkit-backdrop-filter: blur(var(--glass-blur));
  backdrop-filter: blur(var(--glass-blur));
}
.starmap-percent-num {
  font-size: 25rpx;
  font-weight: 740;
  color: var(--accent-ink);
  font-variant-numeric: tabular-nums;
}

/* Unit 1–10 聚焦胶囊栏 */
.starmap-units-scroll {
  flex: 0 0 auto;
  width: 100%;
  white-space: nowrap;
}
.starmap-units-row {
  display: inline-flex;
  align-items: center;
  gap: 10rpx;
  padding: 2rpx 2rpx 6rpx;
}
.starmap-unit-pill {
  flex: 0 0 auto;
  height: 58rpx;
  margin: 0;
  padding: 0 18rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text);
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
  transition: transform 140ms ease, opacity 140ms ease, background 180ms ease, border-color 180ms ease;
  -webkit-tap-highlight-color: transparent;
}
.starmap-unit-pill::after { border: 0; }
.starmap-unit-pill:active { transform: scale(0.95); }
.starmap-unit-pill.is-active {
  background: var(--accent-gradient);
  border-color: transparent;
  color: var(--accent-contrast);
  box-shadow: 0 8rpx 20rpx -8rpx var(--glow);
}
.starmap-unit-pill.is-complete:not(.is-active) {
  border-color: rgba(86, 178, 255, 0.42);
}
.starmap-unit-pill.has-supernova:not(.is-active) {
  border-color: rgba(255, 166, 198, 0.56);
}
.unit-pill-dot {
  width: 10rpx;
  height: 10rpx;
  border-radius: 50%;
  background: rgba(130, 148, 178, 0.45);
}
.unit-pill-dot.is-lit {
  background: #67b6ff;
}
.unit-pill-dot.is-supernova {
  background: linear-gradient(135deg, #ff99c2, #ffd978);
}
.starmap-unit-pill.is-active .unit-pill-dot {
  background: rgba(255, 255, 255, 0.92);
}
.unit-pill-label {
  font-size: 22rpx;
  font-weight: 740;
  line-height: 1;
}
.unit-pill-count {
  font-size: 19rpx;
  opacity: 0.78;
  font-variant-numeric: tabular-nums;
  line-height: 1;
}

/* 星图主视口（.starmap-viewport 用于豁免全局回弹） */
.starmap-viewport {
  position: relative;
  flex: 1;
  min-height: 360px;
  border-radius: 32rpx;
  border: 1rpx solid rgba(154, 186, 238, 0.24);
  overflow: hidden;
  background:
    radial-gradient(ellipse 68% 54% at 18% 18%, rgba(88, 114, 235, 0.26), transparent 68%),
    radial-gradient(ellipse 58% 48% at 84% 26%, rgba(164, 96, 224, 0.20), transparent 70%),
    radial-gradient(ellipse 64% 50% at 50% 88%, rgba(62, 166, 214, 0.18), transparent 72%),
    linear-gradient(160deg, #0b1326 0%, #121d38 48%, #0a1020 100%);
  box-shadow:
    0 20rpx 48rpx -20rpx rgba(4, 9, 24, 0.56),
    inset 0 1rpx 0 rgba(210, 228, 255, 0.18);
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  cursor: grab;
  contain: layout paint;
}
.starmap-viewport.is-dragging {
  cursor: grabbing;
}

/* 静态氛围层 */
.starmap-bg-nebula {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background:
    radial-gradient(circle at 28% 72%, rgba(255, 134, 182, 0.08), transparent 36%),
    radial-gradient(circle at 74% 62%, rgba(114, 184, 255, 0.10), transparent 38%),
    radial-gradient(circle at 52% 24%, rgba(255, 218, 138, 0.06), transparent 32%);
}
.starmap-bg-stars {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.bg-star {
  position: absolute;
  border-radius: 50%;
  background: #eaf2ff;
  transform: translate3d(-50%, -50%, 0);
}
.bg-star.is-twinkle {
  animation: bg-star-twinkle 4.4s ease-in-out infinite;
}
@keyframes bg-star-twinkle {
  0%, 100% { opacity: 0.22; }
  50% { opacity: 0.85; }
}

/* 唯一 GPU 变换画布 */
.starmap-canvas {
  position: absolute;
  left: 0;
  top: 0;
  transform-origin: 0 0;
  will-change: transform;
}
.starmap-canvas.is-animating {
  transition: transform 280ms cubic-bezier(0.22, 1, 0.32, 1);
}

/* 星座连线 */
.constellation-link {
  position: absolute;
  height: 2px;
  transform-origin: 0 50%;
  pointer-events: none;
  background: linear-gradient(90deg, rgba(164, 192, 240, 0.14), rgba(164, 192, 240, 0.28), rgba(164, 192, 240, 0.14));
}
.constellation-link.is-lit {
  height: 2.5px;
  background: linear-gradient(90deg, rgba(142, 214, 255, 0.50), rgba(242, 248, 255, 0.88), rgba(188, 168, 255, 0.55));
  box-shadow: 0 0 8px rgba(128, 200, 255, 0.42);
}
.constellation-link.is-inter-unit {
  height: 1.5px;
  background: transparent;
  border-top: 1.5px dashed rgba(176, 204, 250, 0.24);
}
.constellation-link.is-inter-unit.is-lit {
  border-top-color: rgba(190, 224, 255, 0.56);
  box-shadow: none;
}

/* Unit 星团标 */
.cluster-anchor {
  position: absolute;
  transform: translate3d(-50%, -50%, 0);
  pointer-events: none;
  z-index: 1;
}
.cluster-badge {
  position: relative;
  transform: translate3d(0, -86px, 0);
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 10px;
  border-radius: 999px;
  border: 1px solid rgba(176, 206, 255, 0.22);
  background: rgba(14, 24, 48, 0.62);
  white-space: nowrap;
}
.cluster-anchor.is-active .cluster-badge {
  border-color: rgba(154, 214, 255, 0.64);
  background: rgba(26, 44, 86, 0.84);
}
.cluster-anchor.has-supernova .cluster-badge {
  border-color: rgba(255, 198, 212, 0.48);
}
.cluster-badge-code {
  font-size: 13px;
  font-weight: 700;
  color: rgba(226, 238, 255, 0.92);
  letter-spacing: 0.6px;
}
.cluster-badge-meta {
  font-size: 11px;
  color: rgba(178, 202, 240, 0.78);
  font-variant-numeric: tabular-nums;
}

/* 星球节点 */
.star-node {
  position: absolute;
  width: 54px;
  height: 54px;
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
  transform: translate3d(-50%, -50%, 0);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 3;
  cursor: pointer;
  overflow: visible;
  -webkit-tap-highlight-color: transparent;
}
.star-node::after { border: 0; }
.star-node:active .star-core {
  transform: scale(0.86);
}
.star-node.is-selected {
  z-index: 6;
}
.star-node.tier-supernova {
  z-index: 5;
}

.star-glow {
  position: absolute;
  border-radius: 50%;
  pointer-events: none;
  background: radial-gradient(circle, var(--star-glow, rgba(130, 185, 255, 0.45)) 0%, transparent 72%);
}
.star-core {
  position: relative;
  border-radius: 50%;
  pointer-events: none;
  transition: transform 140ms ease;
}

/* 5 档星等视觉层级 */
/* 1. dust 未学 */
.star-node.tier-dust .star-glow {
  width: 24px;
  height: 24px;
  opacity: 0.35;
}
.star-node.tier-dust .star-core {
  width: 10px;
  height: 10px;
  background: var(--star-color, #9cb0d4);
  opacity: 0.56;
  box-shadow: 0 0 6px rgba(164, 188, 232, 0.30);
}

/* 2. glimmer 学习中 */
.star-node.tier-glimmer .star-glow {
  width: 34px;
  height: 34px;
  opacity: 0.65;
  animation: glimmer-pulse 3.2s ease-in-out infinite;
}
.star-node.tier-glimmer .star-core {
  width: 14px;
  height: 14px;
  background: radial-gradient(circle at 36% 36%, #ffffff 0%, var(--star-color, #7dd3fc) 58%, #3888d4 100%);
  box-shadow: 0 0 12px var(--star-glow, rgba(125, 211, 252, 0.62));
}
@keyframes glimmer-pulse {
  0%, 100% { opacity: 0.45; transform: scale(0.92); }
  50% { opacity: 0.85; transform: scale(1.1); }
}

/* 3. blue 基础已完成 */
.star-node.tier-blue .star-glow {
  width: 40px;
  height: 40px;
  opacity: 0.78;
}
.star-node.tier-blue .star-core {
  width: 18px;
  height: 18px;
  background: radial-gradient(circle at 34% 34%, #ffffff 0%, var(--star-color, #60b8ff) 52%, #2468d6 100%);
  box-shadow: 0 0 14px var(--star-glow, rgba(96, 184, 255, 0.68));
}

/* 4. purple 中阶称号 */
.star-node.tier-purple .star-glow {
  width: 48px;
  height: 48px;
  opacity: 0.86;
}
.star-node.tier-purple .star-core {
  width: 21px;
  height: 21px;
  background: radial-gradient(circle at 35% 35%, #ffffff 0%, #e4d4ff 26%, var(--star-color, #a78bfa) 64%, #6436d4 100%);
  box-shadow: 0 0 18px var(--star-glow, rgba(167, 139, 250, 0.78));
}

/* 5. supernova 顶阶称号：双层轻量径向光晕 + 纯 transform/opacity 呼吸 */
.star-node.tier-supernova .star-glow {
  width: 54px;
  height: 54px;
  background: radial-gradient(circle, rgba(255, 214, 154, 0.82) 0%, rgba(255, 118, 174, 0.42) 48%, transparent 74%);
  opacity: 0.92;
}
.star-node.tier-supernova .star-core {
  width: 25px;
  height: 25px;
  background: radial-gradient(circle at 35% 35%, #ffffff 0%, #fff2c2 28%, var(--star-color, #ff85b3) 66%, #e04278 100%);
  box-shadow:
    0 0 16px rgba(255, 214, 140, 0.88),
    0 0 28px var(--star-glow, rgba(255, 118, 174, 0.72));
  animation: supernova-core-breathe 2.6s ease-in-out infinite;
}
.supernova-halo-inner {
  position: absolute;
  width: 52px;
  height: 52px;
  border-radius: 50%;
  pointer-events: none;
  background: radial-gradient(circle, rgba(255, 232, 168, 0.50) 0%, rgba(255, 128, 178, 0.24) 48%, transparent 72%);
  will-change: transform, opacity;
  animation: supernova-halo-pulse 2.6s ease-in-out infinite;
}
.supernova-halo-outer {
  position: absolute;
  width: 78px;
  height: 78px;
  border-radius: 50%;
  pointer-events: none;
  background: radial-gradient(circle, rgba(255, 142, 186, 0.26) 0%, rgba(255, 208, 118, 0.14) 46%, transparent 72%);
  will-change: transform, opacity;
  animation: supernova-halo-outer 3.4s ease-in-out infinite;
}
@keyframes supernova-core-breathe {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.08); }
}
@keyframes supernova-halo-pulse {
  0%, 100% { opacity: 0.62; transform: scale(0.92); }
  50% { opacity: 0.96; transform: scale(1.16); }
}
@keyframes supernova-halo-outer {
  0%, 100% { opacity: 0.34; transform: scale(0.88); }
  50% { opacity: 0.72; transform: scale(1.18); }
}

/* 星芒十字线（纯 CSS 细条，零滤镜） */
.star-flare {
  position: absolute;
  pointer-events: none;
  border-radius: 999px;
}
.star-flare.is-h {
  width: 44px;
  height: 1.5px;
  background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.82), transparent);
}
.star-flare.is-v {
  width: 1.5px;
  height: 44px;
  background: linear-gradient(180deg, transparent, rgba(255, 255, 255, 0.82), transparent);
}
.star-node.tier-supernova .star-flare.is-h {
  width: 56px;
  height: 2px;
  background: linear-gradient(90deg, transparent, rgba(255, 240, 200, 0.95), transparent);
}
.star-node.tier-supernova .star-flare.is-v {
  width: 2px;
  height: 56px;
  background: linear-gradient(180deg, transparent, rgba(255, 224, 236, 0.95), transparent);
}

/* 推荐下一课信标环 / 选中准星环 */
.star-next-ring {
  position: absolute;
  width: 38px;
  height: 38px;
  border-radius: 50%;
  border: 1.5px dashed rgba(132, 214, 255, 0.72);
  pointer-events: none;
  animation: ring-breathe 2.4s ease-in-out infinite;
}
.star-select-ring {
  position: absolute;
  width: 46px;
  height: 46px;
  border-radius: 50%;
  border: 2px solid rgba(255, 255, 255, 0.92);
  box-shadow: 0 0 12px rgba(255, 255, 255, 0.45);
  pointer-events: none;
}
@keyframes ring-breathe {
  0%, 100% { opacity: 0.46; transform: scale(0.92); }
  50% { opacity: 0.96; transform: scale(1.1); }
}

.star-mistake-dot {
  position: absolute;
  top: 10px;
  right: 10px;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #ff6b81;
  border: 1px solid #0e1629;
  pointer-events: none;
}

.star-label {
  position: absolute;
  top: 40px;
  left: 50%;
  transform: translate3d(-50%, 0, 0);
  font-size: 11px;
  font-weight: 700;
  color: rgba(226, 236, 255, 0.86);
  text-shadow: 0 1px 4px rgba(5, 10, 24, 0.92);
  white-space: nowrap;
  pointer-events: none;
  letter-spacing: 0.3px;
}
.star-node.tier-dust .star-label {
  color: rgba(178, 196, 228, 0.62);
}
.star-node.tier-supernova .star-label {
  color: #ffe5b8;
}

/* 右上角悬浮控制按钮 */
.starmap-controls {
  position: absolute;
  top: 14px;
  right: 14px;
  z-index: 16;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.map-ctrl-btn {
  min-width: 38px;
  height: 38px;
  margin: 0;
  padding: 0 10px;
  border-radius: 12px;
  border: 1px solid rgba(190, 214, 255, 0.28);
  background: rgba(14, 24, 48, 0.72);
  color: #eef4ff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  -webkit-backdrop-filter: blur(12px);
  backdrop-filter: blur(12px);
  transition: transform 120ms ease, background 150ms ease;
}
.map-ctrl-btn::after { border: 0; }
.map-ctrl-btn:active { transform: scale(0.92); }
.map-ctrl-glyph {
  font-size: 20px;
  font-weight: 600;
  line-height: 1;
}
.map-ctrl-btn.is-reset {
  height: 36px;
  padding: 0 10px;
}
.map-ctrl-text {
  font-size: 11px;
  font-weight: 680;
  line-height: 1;
}

/* 底部图例条 */
.starmap-legend {
  position: absolute;
  left: 12px;
  right: 12px;
  bottom: 12px;
  z-index: 14;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 8px 12px;
  padding: 7px 14px;
  border-radius: 999px;
  border: 1px solid rgba(182, 208, 255, 0.20);
  background: rgba(11, 19, 38, 0.72);
  -webkit-backdrop-filter: blur(10px);
  backdrop-filter: blur(10px);
  transition: opacity 220ms ease, transform 220ms ease;
  pointer-events: auto;
}
.starmap-legend.is-hidden {
  opacity: 0;
  transform: translate3d(0, 14px, 0);
  pointer-events: none;
}
.legend-item {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.legend-dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
}
.legend-dot.is-dust {
  background: rgba(164, 184, 218, 0.56);
}
.legend-dot.is-glimmer {
  background: #7dd3fc;
  box-shadow: 0 0 6px rgba(125, 211, 252, 0.72);
}
.legend-dot.is-blue {
  background: #4ca3ff;
  box-shadow: 0 0 6px rgba(76, 163, 255, 0.80);
}
.legend-dot.is-purple {
  background: #a78bfa;
  box-shadow: 0 0 6px rgba(167, 139, 250, 0.85);
}
.legend-dot.is-supernova {
  background: linear-gradient(135deg, #ff85b3, #ffd978);
  box-shadow: 0 0 8px rgba(255, 168, 194, 0.90);
}
.legend-text {
  font-size: 11px;
  color: rgba(226, 236, 255, 0.88);
  white-space: nowrap;
}

/* 底部点星详情抽屉卡（纯 transform/opacity） */
.starmap-drawer-wrap {
  position: absolute;
  left: 12px;
  right: 12px;
  bottom: 12px;
  z-index: 24;
  transform: translate3d(0, calc(100% + 28px), 0);
  opacity: 0;
  pointer-events: none;
  transition: transform 260ms cubic-bezier(0.22, 1, 0.32, 1), opacity 220ms ease;
  will-change: transform, opacity;
}
.starmap-drawer-wrap.is-open {
  transform: translate3d(0, 0, 0);
  opacity: 1;
  pointer-events: auto;
}
.starmap-drawer {
  max-width: 560px;
  margin: 0 auto;
  padding: 12px 18px 16px;
  border-radius: 24px;
  border: 1px solid rgba(202, 222, 255, 0.28);
  background: rgba(16, 26, 48, 0.84);
  color: #f2f6ff;
  box-shadow:
    0 22px 46px -14px rgba(2, 6, 18, 0.72),
    inset 0 1px 0 rgba(255, 255, 255, 0.20);
  -webkit-backdrop-filter: blur(var(--glass-blur-strong)) saturate(160%);
  backdrop-filter: blur(var(--glass-blur-strong)) saturate(160%);
}
.drawer-handle {
  width: 38px;
  height: 4px;
  margin: 0 auto 12px;
  border-radius: 999px;
  background: rgba(204, 222, 255, 0.30);
}
.drawer-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}
.drawer-title-group {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 12px;
}
.drawer-star-emblem {
  flex: 0 0 auto;
  width: 40px;
  height: 40px;
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(200, 220, 255, 0.20);
  display: flex;
  align-items: center;
  justify-content: center;
}
.emblem-core {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: var(--star-color, #9cb0d4);
  box-shadow: 0 0 12px var(--star-glow, rgba(130, 185, 255, 0.65));
}
.drawer-star-emblem.tier-supernova .emblem-core {
  width: 18px;
  height: 18px;
  background: radial-gradient(circle at 35% 35%, #fff 0%, #ffe9b8 32%, #ff85b3 74%);
  box-shadow: 0 0 14px rgba(255, 168, 198, 0.90);
}
.drawer-title-copy {
  flex: 1;
  min-width: 0;
}
.drawer-title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.drawer-title {
  font-size: 18px;
  font-weight: 720;
  color: #f6f9ff;
  line-height: 1.25;
}
.drawer-lesson-chip {
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.12);
  color: #c8dcff;
  font-size: 11px;
  font-weight: 700;
}
.drawer-sub-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 5px;
}
.drawer-status-pill {
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 680;
  background: rgba(164, 184, 218, 0.18);
  color: #c8d6ee;
}
.drawer-status-pill.is-learning {
  background: rgba(125, 211, 252, 0.22);
  color: #a8e6ff;
}
.drawer-status-pill.is-done {
  background: rgba(110, 231, 183, 0.20);
  color: #8cf2c8;
}
.drawer-rank-pill {
  padding: 2px 10px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 760;
}
.drawer-rank-empty {
  font-size: 11px;
  color: rgba(190, 208, 240, 0.68);
}
.drawer-close-btn {
  flex: 0 0 auto;
  width: 32px;
  height: 32px;
  margin: 0;
  padding: 0;
  border-radius: 50%;
  border: 1px solid rgba(200, 220, 255, 0.22);
  background: rgba(255, 255, 255, 0.08);
  color: #dbe8ff;
  display: flex;
  align-items: center;
  justify-content: center;
}
.drawer-close-btn::after { border: 0; }
.drawer-close-btn:active { transform: scale(0.9); }

/* 指标行 */
.drawer-metrics {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  margin-top: 12px;
}
.drawer-metric {
  padding: 8px 10px;
  border-radius: 14px;
  border: 1px solid rgba(196, 218, 255, 0.14);
  background: rgba(255, 255, 255, 0.05);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
}
.metric-label {
  font-size: 11px;
  color: rgba(190, 208, 240, 0.72);
}
.metric-value {
  font-size: 16px;
  font-weight: 740;
  color: #f4f8ff;
  font-variant-numeric: tabular-nums;
}
.drawer-metric.has-mistake {
  border-color: rgba(255, 112, 138, 0.34);
  background: rgba(255, 92, 122, 0.12);
}
.drawer-metric.has-mistake .metric-value {
  color: #ff9cb0;
}

/* 进度条 */
.drawer-progress-wrap {
  margin-top: 12px;
}
.drawer-progress-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
}
.progress-caption {
  font-size: 11px;
  color: rgba(196, 214, 244, 0.78);
}
.progress-pct {
  font-size: 12px;
  font-weight: 720;
  color: #e4eeff;
  font-variant-numeric: tabular-nums;
}
.drawer-progress-track {
  width: 100%;
  height: 7px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.12);
  overflow: hidden;
}
.drawer-progress-fill {
  width: 100%;
  height: 100%;
  border-radius: 999px;
  transform-origin: left center;
  will-change: transform;
  background: linear-gradient(90deg, #60b8ff, #9a9df7);
  transition: transform 280ms cubic-bezier(0.22, 1, 0.32, 1);
}
.drawer-progress-fill.tier-purple {
  background: linear-gradient(90deg, #7c8cff, #c084fc);
}
.drawer-progress-fill.tier-supernova {
  background: linear-gradient(90deg, #ff7eb3, #ffd978);
}

/* 双按钮操作栏 */
.drawer-actions {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  margin-top: 14px;
}
.drawer-btn {
  height: 44px;
  margin: 0;
  padding: 0 14px;
  border-radius: 14px;
  border: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  font-size: 14px;
  font-weight: 720;
  transition: transform 120ms ease, opacity 140ms ease;
}
.drawer-btn::after { border: 0; }
.drawer-btn:active { transform: scale(0.96); }
.drawer-btn.is-study {
  background: var(--accent-gradient);
  color: var(--accent-contrast);
  box-shadow: 0 10px 24px -10px var(--glow), inset 0 1px 0 rgba(255, 255, 255, 0.32);
}
.drawer-btn.is-radio {
  border: 1px solid rgba(202, 224, 255, 0.28);
  background: rgba(255, 255, 255, 0.10);
  color: #edf4ff;
}

@media (prefers-reduced-motion: reduce) {
  .bg-star.is-twinkle,
  .star-node.tier-glimmer .star-glow,
  .star-node.tier-supernova .star-core,
  .supernova-halo-inner,
  .supernova-halo-outer,
  .star-next-ring {
    animation: none;
  }
  .starmap-canvas.is-animating,
  .starmap-drawer-wrap,
  .starmap-legend,
  .drawer-progress-fill,
  .starmap-unit-pill,
  .map-ctrl-btn,
  .drawer-btn {
    transition: none;
  }
}
</style>

<style>
/* 全局主题 / 壁纸 / 玻璃关闭 / 平板覆盖：必须放在非 scoped 块，并用 .starmap-page 限定作用域 */
html[data-theme="dark"] .starmap-page .summary-supernova,
html.has-photo.photo-dark .starmap-page .summary-supernova {
  color: #ffb8cc;
}

html.has-photo .starmap-page .starmap-viewport {
  background:
    radial-gradient(ellipse 68% 54% at 18% 18%, rgba(88, 114, 235, 0.24), transparent 68%),
    radial-gradient(ellipse 58% 48% at 84% 26%, rgba(164, 96, 224, 0.20), transparent 70%),
    linear-gradient(160deg, rgba(10, 17, 34, 0.84) 0%, rgba(16, 26, 52, 0.78) 50%, rgba(9, 14, 28, 0.88) 100%);
  -webkit-backdrop-filter: blur(8px);
  backdrop-filter: blur(8px);
}

html.glass-off .starmap-page .starmap-percent-badge,
html.glass-off .starmap-page .starmap-unit-pill:not(.is-active) {
  background: var(--surface);
  border-color: var(--line);
}
html.glass-off .starmap-page .starmap-viewport {
  background:
    radial-gradient(ellipse 68% 54% at 18% 18%, rgba(78, 102, 206, 0.22), transparent 68%),
    linear-gradient(160deg, #0b1326 0%, #121d38 52%, #0a1020 100%);
}
html.glass-off .starmap-page .map-ctrl-btn,
html.glass-off .starmap-page .starmap-legend {
  background: #13203b;
}
html.glass-off .starmap-page .starmap-drawer {
  background: #14213d;
  border-color: rgba(190, 214, 255, 0.26);
}

html.is-wide .starmap-page .starmap-shell {
  max-width: 1180px;
}
html.is-wide .starmap-page .starmap-legend {
  left: 50%;
  right: auto;
  transform: translate3d(-50%, 0, 0);
  flex-wrap: nowrap;
}
html.is-wide .starmap-page .starmap-legend.is-hidden {
  transform: translate3d(-50%, 14px, 0);
}
html.is-wide .starmap-page .starmap-drawer-wrap {
  left: 50%;
  right: auto;
  width: min(560px, calc(100% - 32px));
  transform: translate3d(-50%, calc(100% + 28px), 0);
}
html.is-wide .starmap-page .starmap-drawer-wrap.is-open {
  transform: translate3d(-50%, 0, 0);
}
</style>
