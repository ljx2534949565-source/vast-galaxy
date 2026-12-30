<template>
  <view class="page starmap-page" :class="{ 'is-map-mode': viewMode === 'map' }">
    <!-- ═══ 视图一：全视口沉浸式高清 Canvas 星图（彻底根治超大 DOM 瓦片撕裂） ═══ -->
    <view
      v-show="viewMode === 'map'"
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
      <view ref="canvasHostRef" class="starmap-canvas-host" />

      <!-- 底部简洁星等/连续温度图例条（无选中抽屉时展示，绝不遮挡悬浮球） -->
      <view
        class="starmap-legend"
        :class="{ 'is-hidden': !!selectedNode }"
        @click.stop
        @touchstart.stop
        @mousedown.stop
      >
        <view class="legend-item">
          <view class="legend-dot is-blue" />
          <text class="legend-text">星蓝</text>
        </view>
        <view class="legend-item">
          <view class="legend-dot is-purple" />
          <text class="legend-text">幻紫</text>
        </view>
        <view class="legend-item">
          <view class="legend-dot is-supernova" />
          <text class="legend-text">超新星</text>
        </view>
        <view class="legend-divider" aria-hidden="true" />
        <view class="legend-item legend-temp-spectrum">
          <text class="legend-emoji">🧊</text>
          <view class="legend-temp-bar" aria-hidden="true" />
          <text class="legend-emoji">🔥</text>
        </view>
      </view>
    </view>

    <!-- ═══ 顶部柔和深色底托：导航栏 + U1–U10 星域定焦栏（零 filter: blur() 动效） ═══ -->
    <view class="starmap-header-bar" :class="{ 'is-overlay': viewMode === 'map' }">
      <view class="starmap-header-inner">
        <view class="top-bar starmap-topbar">
          <BackButton variant="dark-glass" :size="24" extra-class="starmap-back-btn" @click="goBack" />

          <view class="starmap-heading">
            <view class="starmap-title-row">
              <view class="top-title starmap-title">浩瀚星河</view>
              <view class="starmap-percent-chip" :aria-label="`总点亮进度 ${summary.overallPercent}%`">
                <text class="starmap-percent-num serif">{{ summary.overallPercent }}%</text>
              </view>
            </view>
            <view class="top-subtitle starmap-summary-line">
              <text>点亮 {{ summary.litCount }}/{{ summary.totalCount }}</text>
              <text class="summary-dot" aria-hidden="true">·</text>
              <text class="summary-supernova">超新星 {{ summary.supernovaCount }}</text>
              <template v-if="summary.frozenCount > 0">
                <text class="summary-dot" aria-hidden="true">·</text>
                <text class="summary-frozen">🧊 待解冻 {{ summary.frozenCount }}</text>
              </template>
            </view>
          </view>

          <!-- 双视图切换胶囊：星图 / 星域 -->
          <view class="starmap-mode-switch" role="tablist" aria-label="视图切换">
            <view
              class="mode-switch-thumb"
              :class="{ 'is-domains': viewMode === 'domains' }"
              aria-hidden="true"
            />
            <button
              class="mode-switch-btn"
              :class="{ 'is-active': viewMode === 'map' }"
              role="tab"
              :aria-selected="viewMode === 'map'"
              @click="switchView('map')"
            >
              星图
            </button>
            <button
              class="mode-switch-btn"
              :class="{ 'is-active': viewMode === 'domains' }"
              role="tab"
              :aria-selected="viewMode === 'domains'"
              @click="switchView('domains')"
            >
              星域
            </button>
          </view>
        </view>

        <!-- Unit 1–10 星域快速导航胶囊 -->
        <scroll-view
          scroll-x
          class="starmap-units-scroll"
          :show-scrollbar="false"
          :scroll-into-view="`pill-u${activeUnitId}`"
          scroll-with-animation
        >
          <view class="starmap-units-row" role="tablist" aria-label="星域快速导航">
            <button
              v-for="cluster in starMap.clusters"
              :id="`pill-u${cluster.unitId}`"
              :key="cluster.unitId"
              class="starmap-unit-pill"
              :class="{
                'is-active': activeUnitId === cluster.unitId,
                'is-complete': cluster.totalCount > 0 && cluster.litCount >= cluster.totalCount,
                'has-supernova': cluster.supernovaCount > 0,
                'has-frozen': cluster.frozenCount > 0,
                'is-burning': cluster.temp.level === 'burning'
              }"
              role="tab"
              :aria-selected="activeUnitId === cluster.unitId"
              :aria-label="`定位 ${cluster.domainName}，已点亮 ${cluster.litCount}/${cluster.totalCount}`"
              @click="onUnitPillTap(cluster)"
            >
              <text
                class="unit-pill-dot"
                :style="activeUnitId !== cluster.unitId ? { background: clusterPillDotColor(cluster) } : undefined"
                aria-hidden="true"
              />
              <text class="unit-pill-label">U{{ cluster.unitId }}</text>
              <text class="unit-pill-name">{{ cluster.shortDomain.slice(0, 2) }}</text>
              <text class="unit-pill-count serif">{{ cluster.litCount }}/{{ cluster.totalCount }}</text>
            </button>
          </view>
        </scroll-view>
      </view>
    </view>

    <!-- ═══ 视图二：星辰玻璃星域总览卡片 ═══ -->
    <view v-show="viewMode === 'domains'" class="domains-shell">
      <scroll-view
        scroll-y
        class="domains-scroll"
        :show-scrollbar="false"
        :scroll-into-view="scrollTargetDomainId"
        scroll-with-animation
      >
        <view class="domains-list">
          <view
            v-for="cluster in starMap.clusters"
            :id="`domain-card-u${cluster.unitId}`"
            :key="`card-${cluster.unitId}`"
            class="domain-card"
            :class="[
              `temp-${cluster.temp.level}`,
              { 'is-active': activeUnitId === cluster.unitId, 'has-temp': cluster.temp.level !== 'unlearned' }
            ]"
            :style="{
              '--domain-accent': cluster.accentColor,
              '--domain-nebula': cluster.nebulaColor,
              '--temp-color': cluster.temp.color,
              '--temp-border': cluster.temp.borderColor,
              '--temp-bg': cluster.temp.bgColor
            }"
          >
            <view class="domain-card-glow" aria-hidden="true" />

            <view class="domain-card-head">
              <view class="domain-card-title-block">
                <view class="domain-card-kicker-row">
                  <text class="domain-unit-tag serif">UNIT {{ String(cluster.unitId).padStart(2, '0') }}</text>
                  <view
                    class="domain-temp-badge"
                    :class="`temp-${cluster.temp.level}`"
                    :style="tempBadgeStyle(cluster.temp)"
                  >
                    <view
                      v-if="cluster.temp.level !== 'unlearned'"
                      class="temp-orb-dot"
                      :style="{ background: cluster.temp.color, boxShadow: `0 0 8rpx ${cluster.temp.color}` }"
                      aria-hidden="true"
                    />
                    <text>{{ cluster.temp.level !== 'unlearned' ? `${cluster.temp.label} ${cluster.temp.score}°` : '未开启' }}</text>
                  </view>
                </view>
                <view class="domain-card-title serif">{{ cluster.shortDomain }}</view>
                <view class="domain-card-sub">{{ cluster.subtitle }}</view>
              </view>

              <view class="domain-card-stat">
                <text class="domain-stat-pct serif">{{ Math.round(cluster.progressRatio * 100) }}%</text>
                <text class="domain-stat-words">{{ cluster.learnedWords }}/{{ cluster.totalWords }} 词</text>
              </view>
            </view>

            <view class="domain-progress-track">
              <view
                class="domain-progress-fill"
                :style="{
                  transform: `scaleX(${Math.max(0, Math.min(1, cluster.progressRatio))})`,
                  background: `linear-gradient(90deg, ${cluster.accentColor}, #e2ecff)`
                }"
              />
            </view>

            <view class="domain-lessons-grid">
              <button
                v-for="node in cluster.lessons"
                :key="`tile-${node.lessonId}`"
                class="lesson-tile"
                :class="[
                  `tier-${node.starTier}`,
                  `temp-${node.temp.level}`,
                  {
                    'is-selected': selectedLessonId === node.lessonId,
                    'is-next': node.lessonId === nextLessonId && node.status !== 'done',
                    'has-temp': node.temp.level !== 'unlearned'
                  }
                ]"
                :style="node.temp.level !== 'unlearned' ? { borderColor: node.temp.borderColor, backgroundColor: node.temp.bgColor } : undefined"
                @click="openLessonDrawer(node)"
              >
                <view class="tile-top">
                  <view class="tile-orb-wrap">
                    <view class="tile-orb" :style="{ '--star-color': node.color, '--star-glow': node.glowColor }" />
                    <text class="tile-code serif">{{ formatLessonCode(node.lessonId) }}</text>
                  </view>
                  <view
                    class="tile-temp-pill"
                    :class="`temp-${node.temp.level}`"
                    :style="tempBadgeStyle(node.temp)"
                  >
                    <view
                      v-if="node.temp.level !== 'unlearned'"
                      class="tile-temp-dot"
                      :style="{ background: node.temp.color }"
                      aria-hidden="true"
                    />
                    <text>{{ formatTileTempText(node) }}</text>
                  </view>
                </view>

                <view class="tile-mid">
                  <text class="tile-pct serif">{{ Math.round(node.progressRatio * 100) }}%</text>
                  <text class="tile-words">{{ node.learned }}/{{ node.total }} 词</text>
                </view>

                <view class="tile-mini-track">
                  <view
                    class="tile-mini-fill"
                    :style="{
                      transform: `scaleX(${Math.max(0, Math.min(1, node.progressRatio))})`,
                      background: planetRingColor(node)
                    }"
                  />
                </view>

                <view class="tile-foot">
                  <text
                    v-if="node.rank"
                    class="tile-rank-chip"
                    :style="{ background: node.rank.bg, color: node.rank.fg }"
                  >
                    {{ node.rank.title }}
                  </text>
                  <text v-else class="tile-status-text">{{ shortStatusLabel(node) }}</text>
                  <text v-if="node.mistakeCount > 0" class="tile-mistake-tag">错 {{ node.mistakeCount }}</text>
                </view>
              </button>
            </view>

            <view class="domain-card-foot">
              <text class="domain-foot-info">
                已点亮 {{ cluster.litCount }}/{{ cluster.totalCount }} 课
                <template v-if="cluster.supernovaCount > 0"> · 超新星 {{ cluster.supernovaCount }}</template>
                <template v-if="cluster.frozenCount > 0"> · 🧊 {{ cluster.frozenCount }} 课待解冻</template>
              </text>
              <button class="domain-locate-btn" @click="jumpToClusterOnMap(cluster)">
                <text>星图中查看</text>
              </button>
            </view>
          </view>
        </view>
      </scroll-view>
    </view>

    <!-- ═══ 底部星球详情抽屉（双视图共用） ═══ -->
    <view
      v-if="selectedNode"
      class="starmap-drawer-scrim"
      aria-hidden="true"
      @click="onScrimClick"
    />
    <view
      class="starmap-drawer-wrap"
      :class="{ 'is-open': !!selectedNode }"
      @click.stop
      @touchstart.stop
      @mousedown.stop
    >
      <view
        v-if="selectedNode"
        class="starmap-drawer"
        :class="`temp-${selectedNode.temp.level}`"
        :style="selectedNode.temp.level !== 'unlearned' ? { borderColor: selectedNode.temp.borderColor } : undefined"
      >
        <view class="drawer-handle" aria-hidden="true" />

        <view class="drawer-head">
          <view class="drawer-title-group">
            <view
              class="drawer-planet-emblem"
              :class="[`tier-${selectedNode.starTier}`, `temp-${selectedNode.temp.level}`]"
              :style="{ '--star-color': selectedNode.color, '--star-glow': selectedNode.glowColor }"
            >
              <view class="emblem-sphere">
                <view class="emblem-specular" />
              </view>
            </view>

            <view class="drawer-title-copy">
              <view class="drawer-domain-line">{{ selectedNode.domainName }}</view>
              <view class="drawer-title-row">
                <text class="drawer-title serif">Lesson {{ selectedNode.lessonInUnit }}</text>
                <text class="drawer-lesson-chip">{{ formatLessonCode(selectedNode.lessonId) }}</text>
                <text
                  v-if="selectedNode.rank"
                  class="drawer-rank-pill"
                  :style="{ background: selectedNode.rank.bg, color: selectedNode.rank.fg }"
                >
                  {{ selectedNode.rank.title }}
                </text>
              </view>
            </view>
          </view>

          <button class="drawer-close-btn" aria-label="关闭详情" @click="closeDrawer">
            <AppIcon name="close" :size="18" />
          </button>
        </view>

        <view
          class="drawer-temp-banner"
          :class="`temp-${selectedNode.temp.level}`"
          :style="selectedNode.temp.level !== 'unlearned' ? { borderColor: selectedNode.temp.borderColor, backgroundColor: selectedNode.temp.bgColor } : undefined"
        >
          <view
            class="drawer-temp-dot"
            :style="{
              background: selectedNode.temp.level !== 'unlearned' ? selectedNode.temp.color : 'rgba(148, 175, 224, 0.56)',
              boxShadow: selectedNode.temp.level !== 'unlearned' ? `0 0 10px ${selectedNode.temp.color}` : 'none'
            }"
            aria-hidden="true"
          />
          <text class="drawer-temp-text">{{ drawerTempMessage(selectedNode) }}</text>
          <text
            v-if="selectedNode.temp.level !== 'unlearned'"
            class="drawer-temp-score serif"
            :style="{ color: selectedNode.temp.color }"
          >{{ selectedNode.temp.score }}°</text>
          <text class="drawer-temp-status">{{ statusLabel(selectedNode) }}</text>
        </view>

        <view class="drawer-metrics">
          <view class="drawer-metric">
            <text class="metric-label">已学 / 总词</text>
            <text class="metric-value serif">{{ selectedNode.learned }}/{{ selectedNode.total }}</text>
          </view>
          <view class="drawer-metric">
            <text class="metric-label">均速称号</text>
            <text class="metric-value serif">
              {{ selectedNode.bestAvg !== null ? `${selectedNode.bestAvg.toFixed(2)}s` : '—' }}
            </text>
          </view>
          <view class="drawer-metric" :class="{ 'has-mistake': selectedNode.mistakeCount > 0 }">
            <text class="metric-label">本课错词</text>
            <text class="metric-value serif">{{ selectedNode.mistakeCount }} 词</text>
          </view>
        </view>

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

        <view class="drawer-actions">
          <button class="drawer-btn is-study" @click="startLessonStudy(selectedNode)">
            <AppIcon name="book" :size="18" />
            <text>{{ selectedNode.temp.needsThaw ? '立即解冻刷课' : '刷这一课' }}</text>
          </button>
          <button class="drawer-btn is-radio" @click="startLessonRadio(selectedNode)">
            <AppIcon name="music" :size="18" />
            <text>听词电台</text>
          </button>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { onHide, onShow, onUnload } from '@dcloudio/uni-app';
import AppIcon from '@/components/AppIcon.vue';
import BackButton from '@/components/ui/BackButton.vue';
import { useAiContextStore } from '@/stores/aiContext';
import { useProgressStore } from '@/stores/progress';
import { wordById } from '@/utils/wordLookup';
import { type MemoryTempInfo } from '@/utils/memoryTemp';
import { useBackOverlay } from '@/utils/backNav';
import { useScrollLock } from '@/utils/scrollLock';
import {
  buildStarfield,
  buildStarMap,
  clampStarMapCamera,
  computeFocusTransform,
  hitTestStarNode,
  pickFocusUnit,
  STAR_MAP_DEFAULT_MARGIN,
  STAR_MAP_HEIGHT,
  STAR_MAP_TOP_MARGIN,
  STAR_MAP_WIDTH,
  type ConstellationLink,
  type StarNode,
  type UnitCluster
} from '@/utils/starMap';

const MIN_SCALE = 0.24;
const MAX_SCALE = 2.05;
const TAP_SLOP_PX = 16;
const FLY_MS = 380;
const INERTIA_FRICTION = 0.92;
const INERTIA_STOP = 0.04;
const MAX_DPR = 2.5;
const SERIF_FONT = 'Georgia, "Times New Roman", serif';
const SANS_FONT = '-apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif';

interface ParsedCurve {
  kind: 'Q' | 'C';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  cx1: number;
  cy1: number;
  cx2: number;
  cy2: number;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

const store = useProgressStore();
const aiContext = useAiContextStore();

if (!store.loaded) store.init();

const allWords = [...wordById.values()];
const starfield = buildStarfield(STAR_MAP_WIDTH, STAR_MAP_HEIGHT);
const bgStars = starfield.filter((dot) => dot.layer === 1);
const worldStars = starfield.filter((dot) => dot.layer !== 1);

const starMap = computed(() => {
  const mistakeIds = new Set(store.mistakes.map((item) => item.wordId));
  return buildStarMap({
    lessonBoard: store.lessonBoard,
    allWords,
    wrongCounts: store.wrongCounts,
    mistakeIds,
    progress: store.progress,
    scopeTimes: store.scopeTimes
  });
});

const mapWidth = computed(() => starMap.value.width || STAR_MAP_WIDTH);
const mapHeight = computed(() => starMap.value.height || STAR_MAP_HEIGHT);
const summary = computed(() => starMap.value.summary);
const nextLessonId = computed(() => store.nextLessonPoint.lesson);

const parsedLinks = computed(() =>
  starMap.value.links.map((link) => ({
    link,
    curve: parseLinkCurve(link)
  }))
);

function parseLinkCurve(link: ConstellationLink): ParsedCurve {
  const nums = (link.pathD.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
  if (link.interUnit && nums.length >= 8) {
    const [x1, y1, cx1, cy1, cx2, cy2, x2, y2] = nums;
    return {
      kind: 'C',
      x1, y1, x2, y2, cx1, cy1, cx2, cy2,
      minX: Math.min(x1, cx1, cx2, x2),
      minY: Math.min(y1, cy1, cy2, y2),
      maxX: Math.max(x1, cx1, cx2, x2),
      maxY: Math.max(y1, cy1, cy2, y2)
    };
  }
  const cx = link.cx;
  const cy = link.cy;
  return {
    kind: 'Q',
    x1: link.x1, y1: link.y1, x2: link.x2, y2: link.y2,
    cx1: cx, cy1: cy, cx2: cx, cy2: cy,
    minX: Math.min(link.x1, cx, link.x2),
    minY: Math.min(link.y1, cy, link.y2),
    maxX: Math.max(link.x1, cx, link.x2),
    maxY: Math.max(link.y1, cy, link.y2)
  };
}

/* ── 视图切换与选中状态 ──────────────────────────────── */
const viewMode = ref<'map' | 'domains'>('map');
const selectedLessonId = ref<number | null>(null);
const activeUnitId = ref<number>(1);
const scrollTargetDomainId = ref<string>('');
const isDragging = ref(false);
const canvasHostRef = ref<unknown>(null);
let nativeCanvasEl: HTMLCanvasElement | null = null;
let resizeObserver: ResizeObserver | null = null;
let sizeRetryTimer: ReturnType<typeof setTimeout> | null = null;
let sizeRetryCount = 0;
let settledInitialSize = false;

const selectedNode = computed<StarNode | null>(() => {
  if (selectedLessonId.value === null) return null;
  return starMap.value.nodes.find((n) => n.lessonId === selectedLessonId.value) ?? null;
});

function syncAiContext() {
  const node = selectedNode.value;
  const viewLabel = viewMode.value === 'map' ? '星图' : '星域';
  if (node) {
    aiContext.setContext({
      page: 'other',
      label: `浩瀚星河 · ${node.domainName}（${formatLessonCode(node.lessonId)}）`,
      extraHint: `视图：${viewLabel} · 正在查看 ${node.name}：已学 ${node.learned}/${node.total} 词，温度 ${node.temp.shortText}，错词 ${node.mistakeCount} 个。`
    });
    return;
  }
  const activeCluster = starMap.value.clusters.find((c) => c.unitId === activeUnitId.value);
  aiContext.setContext({
    page: 'other',
    label: activeCluster ? `浩瀚星河 · ${activeCluster.domainName}` : '浩瀚星河',
    extraHint: `视图：${viewLabel}${activeCluster ? ` · 聚焦星域 U${activeCluster.unitId}（点亮 ${activeCluster.litCount}/${activeCluster.totalCount} 课）` : ''} · 全书点亮 ${summary.value.litCount}/${summary.value.totalCount} 课，超新星 ${summary.value.supernovaCount} 颗，待解冻 ${summary.value.frozenCount} 课。`
  });
}

watch([selectedLessonId, activeUnitId, viewMode, () => summary.value.litCount], () => {
  syncAiContext();
  requestRender();
});

watch(starMap, () => {
  requestRender();
});

/* ── 纯 JS 相机与单一 rAF 渲染循环（零 DOM 大层平移） ──────────────── */
let vpWidth = 390;
let vpHeight = 760;
let dpr = 1;
let headerTopMargin = STAR_MAP_TOP_MARGIN;
let camTx = 0;
let camTy = 0;
let camScale = 0.88;
let velX = 0;
let velY = 0;
let initializedCamera = false;
let pageVisible = true;
let rafId: number | null = null;
let lastFrameTs = 0;
let dirty = true;

interface FlyAnim {
  startTs: number;
  duration: number;
  fromTx: number;
  fromTy: number;
  fromScale: number;
  toTx: number;
  toTy: number;
  toScale: number;
}
let flyAnim: FlyAnim | null = null;

// 手势追踪
let touchMode: 'none' | 'pan' | 'pinch' = 'none';
let panStartX = 0;
let panStartY = 0;
let panLastX = 0;
let panLastY = 0;
let panLastTs = 0;
let panOriginTx = 0;
let panOriginTy = 0;
let pinchStartDist = 1;
let pinchStartScale = 1;
let pinchWorldX = 0;
let pinchWorldY = 0;
let gestureMoved = 0;
let gestureWasPinch = false;
let lastTouchTapAt = 0;
let drawerOpenedAt = 0;

let mouseDragging = false;
let mouseStartX = 0;
let mouseStartY = 0;
let mouseLastX = 0;
let mouseLastY = 0;
let mouseLastTs = 0;
let mouseOriginTx = 0;
let mouseOriginTy = 0;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function resolveHostEl(): HTMLElement | null {
  const raw = canvasHostRef.value as { $el?: unknown } | HTMLElement | null;
  if (typeof HTMLElement !== 'undefined') {
    if (raw instanceof HTMLElement) return raw;
    if (raw && typeof raw === 'object' && '$el' in raw && raw.$el instanceof HTMLElement) {
      return raw.$el;
    }
  }
  if (typeof document !== 'undefined') {
    const found = document.querySelector('.starmap-canvas-host');
    if (found && found instanceof HTMLElement) return found;
  }
  return null;
}

/**
 * 绕开 uni-app H5 <canvas> 编译成 <uni-canvas> 外壳的陷阱：
 * 直接创建原生 HTMLCanvasElement 挂入纯容器 <view class="starmap-canvas-host" />。
 */
function ensureNativeCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    return null;
  }
  const host = resolveHostEl();
  if (!host) return nativeCanvasEl;

  if (!nativeCanvasEl) {
    const canvas = document.createElement('canvas');
    canvas.className = 'starmap-native-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.pointerEvents = 'none';
    nativeCanvasEl = canvas;
  }
  if (nativeCanvasEl.parentElement !== host) {
    host.appendChild(nativeCanvasEl);
  }
  return nativeCanvasEl;
}

function destroyNativeCanvas() {
  if (nativeCanvasEl && nativeCanvasEl.parentElement) {
    nativeCanvasEl.parentElement.removeChild(nativeCanvasEl);
  }
  nativeCanvasEl = null;
}

function getCanvasEl(): HTMLCanvasElement | null {
  return ensureNativeCanvas();
}

function getViewportRect(): { left: number; top: number; width: number; height: number } {
  const host = resolveHostEl();
  if (host) {
    const rect = host.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) return rect;
    if (host.clientWidth > 0 && host.clientHeight > 0) {
      return { left: rect.left, top: rect.top, width: host.clientWidth, height: host.clientHeight };
    }
  }
  if (typeof document !== 'undefined') {
    const el = document.querySelector('.starmap-viewport');
    if (el) {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) return rect;
    }
  }
  if (typeof window !== 'undefined' && window.innerWidth > 0 && window.innerHeight > 0) {
    return { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
  }
  return { left: 0, top: 0, width: vpWidth, height: vpHeight };
}

function measureHeaderTopMargin(viewportHeight = vpHeight): number {
  const cap = Math.max(88, Math.round(viewportHeight * 0.34));
  if (typeof document === 'undefined') return Math.min(STAR_MAP_TOP_MARGIN, cap);
  const header = document.querySelector('.starmap-header-bar');
  if (header) {
    const rect = header.getBoundingClientRect();
    if (rect.height > 0) {
      return Math.min(cap, Math.max(96, Math.ceil(rect.height + 10)));
    }
  }
  return Math.min(STAR_MAP_TOP_MARGIN, cap);
}

function clearSizeRetry() {
  if (sizeRetryTimer !== null) {
    clearTimeout(sizeRetryTimer);
    sizeRetryTimer = null;
  }
}

function scheduleSizeRetry() {
  if (sizeRetryTimer !== null || sizeRetryCount >= 8) return;
  sizeRetryCount += 1;
  sizeRetryTimer = setTimeout(() => {
    sizeRetryTimer = null;
    if (viewMode.value !== 'map' || !pageVisible) return;
    resizeCanvas();
    if (!initializedCamera) {
      initializeCamera();
    } else if (settledInitialSize) {
      applyClampedCamera(camTx, camTy, camScale);
    }
    requestRender();
    ensureLoop();
  }, 60);
}

function clampScale(next: number): number {
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, next));
}

function applyClampedCamera(nextTx: number, nextTy: number, nextScale: number) {
  const s = clampScale(nextScale);
  const clamped = clampStarMapCamera(
    nextTx,
    nextTy,
    s,
    vpWidth,
    vpHeight,
    mapWidth.value,
    mapHeight.value,
    STAR_MAP_DEFAULT_MARGIN,
    headerTopMargin
  );
  camScale = s;
  camTx = clamped.tx;
  camTy = clamped.ty;
  dirty = true;
}

function resizeCanvas(): boolean {
  const host = resolveHostEl();
  const hostRect = host ? host.getBoundingClientRect() : null;
  const hostW = host ? (host.clientWidth || (hostRect ? hostRect.width : 0)) : 0;
  const hostH = host ? (host.clientHeight || (hostRect ? hostRect.height : 0)) : 0;
  const hasRealHostSize = hostW > 10 && hostH > 10;

  const fallbackW = typeof window !== 'undefined' ? (window.innerWidth || 390) : 390;
  const fallbackH = typeof window !== 'undefined' ? (window.innerHeight || 760) : 760;
  const w = Math.max(1, Math.round(hasRealHostSize ? hostW : fallbackW));
  const h = Math.max(1, Math.round(hasRealHostSize ? hostH : fallbackH));
  const nextDpr = Math.min(typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1, MAX_DPR);
  headerTopMargin = measureHeaderTopMargin(h);

  const sizeChanged = w !== vpWidth || h !== vpHeight || nextDpr !== dpr;
  vpWidth = w;
  vpHeight = h;
  dpr = nextDpr;

  const canvas = ensureNativeCanvas();
  if (!canvas) {
    scheduleSizeRetry();
    return false;
  }

  const targetW = Math.max(1, Math.round(w * dpr));
  const targetH = Math.max(1, Math.round(h * dpr));
  if (canvas.width !== targetW || canvas.height !== targetH || sizeChanged) {
    canvas.width = targetW;
    canvas.height = targetH;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
  }

  if (hasRealHostSize) {
    sizeRetryCount = 0;
    clearSizeRetry();
    if (!settledInitialSize && initializedCamera) {
      settledInitialSize = true;
      const cluster = starMap.value.clusters.find((c) => c.unitId === activeUnitId.value) ?? starMap.value.clusters[0];
      if (cluster) focusCluster(cluster, false);
    } else if (!settledInitialSize) {
      settledInitialSize = true;
    }
  } else {
    scheduleSizeRetry();
  }

  dirty = true;
  return true;
}

function attachResizeObserver() {
  if (typeof ResizeObserver === 'undefined' || resizeObserver) return;
  const host = resolveHostEl();
  if (!host) return;
  resizeObserver = new ResizeObserver(() => {
    if (viewMode.value !== 'map' || !pageVisible) return;
    resizeCanvas();
    if (initializedCamera) {
      applyClampedCamera(camTx, camTy, camScale);
    }
    requestRender();
    ensureLoop();
  });
  resizeObserver.observe(host);
}

function detachResizeObserver() {
  if (resizeObserver) {
    resizeObserver.disconnect();
    resizeObserver = null;
  }
}

function focusCluster(cluster: UnitCluster, animate = true, preferredScale?: number) {
  headerTopMargin = measureHeaderTopMargin(vpHeight);
  const base = computeFocusTransform(cluster, vpWidth, vpHeight, preferredScale, headerTopMargin);
  const s = clampScale(base.scale);
  const drawerOffset = selectedNode.value ? Math.min(190, vpHeight * 0.24) : 0;
  const usableCenterY = headerTopMargin + Math.max(80, vpHeight - headerTopMargin - drawerOffset) / 2;
  const rawTx = vpWidth / 2 - cluster.cx * s;
  const rawTy = usableCenterY - cluster.cy * s;
  const target = clampStarMapCamera(
    rawTx,
    rawTy,
    s,
    vpWidth,
    vpHeight,
    mapWidth.value,
    mapHeight.value,
    STAR_MAP_DEFAULT_MARGIN,
    headerTopMargin
  );

  activeUnitId.value = cluster.unitId;
  velX = 0;
  velY = 0;

  if (!animate || prefersReducedMotion()) {
    flyAnim = null;
    camScale = s;
    camTx = target.tx;
    camTy = target.ty;
    requestRender();
    return;
  }

  flyAnim = {
    startTs: performance.now(),
    duration: FLY_MS,
    fromTx: camTx,
    fromTy: camTy,
    fromScale: camScale,
    toTx: target.tx,
    toTy: target.ty,
    toScale: s
  };
  ensureLoop();
}

function initializeCamera() {
  if (initializedCamera) return;
  initializedCamera = true;
  const targetUnit = pickFocusUnit(starMap.value);
  const cluster =
    starMap.value.clusters.find((c) => c.unitId === targetUnit) ?? starMap.value.clusters[0];
  if (cluster) {
    focusCluster(cluster, false);
  } else {
    applyClampedCamera(0, 0, 0.5);
  }
}

function switchView(mode: 'map' | 'domains') {
  viewMode.value = mode;
  if (mode === 'map') {
    nextTick(() => {
      ensureNativeCanvas();
      resizeCanvas();
      attachResizeObserver();
      if (!initializedCamera) {
        initializeCamera();
      } else {
        applyClampedCamera(camTx, camTy, camScale);
      }
      requestRender();
      ensureLoop();
    });
  } else {
    clearSizeRetry();
    stopLoop();
    scrollTargetDomainId.value = `domain-card-u${activeUnitId.value}`;
  }
}

function onUnitPillTap(cluster: UnitCluster) {
  activeUnitId.value = cluster.unitId;
  if (viewMode.value === 'domains') {
    scrollTargetDomainId.value = '';
    nextTick(() => {
      scrollTargetDomainId.value = `domain-card-u${cluster.unitId}`;
    });
    return;
  }
  focusCluster(cluster, true);
}

function jumpToClusterOnMap(cluster: UnitCluster) {
  activeUnitId.value = cluster.unitId;
  viewMode.value = 'map';
  nextTick(() => {
    ensureNativeCanvas();
    resizeCanvas();
    attachResizeObserver();
    initializedCamera = true;
    focusCluster(cluster, true);
    requestRender();
    ensureLoop();
  });
}

function onResize() {
  if (viewMode.value !== 'map') return;
  resizeCanvas();
  applyClampedCamera(camTx, camTy, camScale);
  requestRender();
}

/* ── Canvas 绘制核心 ──────────────────────────────────── */
function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function parseRgbaReplaceAlpha(color: string, alpha: number): string {
  const safeAlpha = Math.max(0, Math.min(1, alpha));
  const rgbaMatch = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (rgbaMatch) return `rgba(${rgbaMatch[1]}, ${rgbaMatch[2]}, ${rgbaMatch[3]}, ${safeAlpha.toFixed(3)})`;
  const hexMatch = color.trim().match(/^#([0-9a-fA-F]{6})$/);
  if (hexMatch) {
    const hex = hexMatch[1];
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${safeAlpha.toFixed(3)})`;
  }
  return color;
}

function renderBackground(ctx: CanvasRenderingContext2D, w: number, h: number) {
  // 深空主渐变
  const bg = ctx.createLinearGradient(0, 0, w * 0.4, h);
  bg.addColorStop(0, '#040816');
  bg.addColorStop(0.48, '#0a142d');
  bg.addColorStop(1, '#040814');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // 三团低透明度深空背景星云（视口空间固定柔和衬底）
  const washes: ReadonlyArray<[number, number, number, string]> = [
    [w * 0.18, h * 0.22, Math.max(w, h) * 0.46, 'rgba(62, 114, 232, 0.18)'],
    [w * 0.86, h * 0.30, Math.max(w, h) * 0.42, 'rgba(162, 86, 224, 0.14)'],
    [w * 0.48, h * 0.88, Math.max(w, h) * 0.48, 'rgba(44, 184, 212, 0.12)']
  ];
  for (const [cx, cy, r, color] of washes) {
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    grad.addColorStop(0, color);
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }

  // 微弱视差远景繁星（环绕包裹，随相机缓缓错位）
  const pxOffset = -camTx * 0.12;
  const pyOffset = -camTy * 0.12;
  const wrapW = w + 80;
  const wrapH = h + 80;
  for (let i = 0; i < bgStars.length; i += 1) {
    const star = bgStars[i];
    let sx = ((star.x - pxOffset) % wrapW + wrapW) % wrapW - 40;
    let sy = ((star.y - pyOffset) % wrapH + wrapH) % wrapH - 40;
    if (sx < -4 || sx > w + 4 || sy < -4 || sy > h + 4) continue;
    ctx.globalAlpha = star.opacity;
    ctx.fillStyle = star.color;
    ctx.beginPath();
    ctx.arc(sx, sy, star.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function renderVignette(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const maxR = Math.hypot(w, h) * 0.62;
  const vig = ctx.createRadialGradient(w / 2, h / 2, maxR * 0.46, w / 2, h / 2, maxR);
  vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vig.addColorStop(1, 'rgba(2, 5, 14, 0.50)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);
}

function renderNebulae(
  ctx: CanvasRenderingContext2D,
  visLeft: number,
  visTop: number,
  visRight: number,
  visBottom: number
) {
  const activeId = activeUnitId.value;
  for (const cluster of starMap.value.clusters) {
    const radius = 300;
    if (
      cluster.cx + radius < visLeft ||
      cluster.cx - radius > visRight ||
      cluster.cy + radius < visTop ||
      cluster.cy - radius > visBottom
    ) {
      continue;
    }
    const isActive = cluster.unitId === activeId;
    const baseAlpha = isActive ? 1.0 : 0.76;
    ctx.save();
    ctx.globalAlpha = baseAlpha;
    ctx.translate(cluster.cx, cluster.cy);

    // 1. 柔和底层星云基底
    const baseGrad = ctx.createRadialGradient(0, 0, 12, 0, 0, 265);
    baseGrad.addColorStop(0, parseRgbaReplaceAlpha(cluster.nebulaColor, 0.22));
    baseGrad.addColorStop(0.55, parseRgbaReplaceAlpha(cluster.nebulaSecondary, 0.11));
    baseGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = baseGrad;
    ctx.beginPath();
    ctx.arc(0, 0, 265, 0, Math.PI * 2);
    ctx.fill();

    // 2. 与星域名称强联动的专属星座星云轮廓
    const shape = cluster.nebulaShape;
    if (shape === 'dawn_diamond') {
      // 启明星域：竖向晨星菱芒与上升破晓辉光
      const rayV = ctx.createLinearGradient(0, -210, 0, 190);
      rayV.addColorStop(0, 'rgba(255, 218, 148, 0)');
      rayV.addColorStop(0.38, parseRgbaReplaceAlpha(cluster.accentColor, 0.34));
      rayV.addColorStop(0.68, 'rgba(255, 212, 132, 0.22)');
      rayV.addColorStop(1, 'rgba(255, 218, 148, 0)');
      ctx.fillStyle = rayV;
      ctx.beginPath();
      ctx.moveTo(0, -210);
      ctx.lineTo(148, -4);
      ctx.lineTo(0, 190);
      ctx.lineTo(-148, -4);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = parseRgbaReplaceAlpha(cluster.accentColor, 0.22);
      ctx.lineWidth = 1.4;
      ctx.stroke();
    } else if (shape === 'crescent') {
      // 弦月星湾：新月弯弧双层银波光晕
      ctx.strokeStyle = parseRgbaReplaceAlpha(cluster.accentColor, 0.34);
      ctx.lineWidth = 34;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(46, 0, 152, Math.PI * 0.62, Math.PI * 1.38);
      ctx.stroke();
      ctx.strokeStyle = parseRgbaReplaceAlpha(cluster.nebulaSecondary, 0.28);
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.arc(36, 0, 128, Math.PI * 0.66, Math.PI * 1.34);
      ctx.stroke();
    } else if (shape === 'aurora_ribbon') {
      // 极光走廊：斜向双层碧绿流光幕帘
      ctx.save();
      ctx.rotate(-0.22);
      const aur = ctx.createLinearGradient(-230, 0, 230, 0);
      aur.addColorStop(0, 'rgba(94, 234, 212, 0)');
      aur.addColorStop(0.3, parseRgbaReplaceAlpha(cluster.accentColor, 0.34));
      aur.addColorStop(0.7, parseRgbaReplaceAlpha(cluster.nebulaSecondary, 0.32));
      aur.addColorStop(1, 'rgba(92, 172, 255, 0)');
      ctx.strokeStyle = aur;
      ctx.lineWidth = 42;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-215, 22);
      ctx.bezierCurveTo(-90, -76, 86, 84, 218, -28);
      ctx.stroke();
      ctx.lineWidth = 14;
      ctx.strokeStyle = 'rgba(210, 255, 246, 0.24)';
      ctx.stroke();
      ctx.restore();
    } else if (shape === 'giant_halo') {
      // 蓝巨星海：炽烈苍蓝双环共振光冕
      ctx.strokeStyle = parseRgbaReplaceAlpha(cluster.accentColor, 0.32);
      ctx.lineWidth = 2.2;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.arc(0, -6, 152, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = parseRgbaReplaceAlpha(cluster.accentColor, 0.16);
      ctx.lineWidth = 24;
      ctx.beginPath();
      ctx.arc(0, -6, 114, 0, Math.PI * 2);
      ctx.stroke();
    } else if (shape === 'royal_ring') {
      // 紫微星环：倾斜紫金星环椭圆轨
      ctx.save();
      ctx.rotate(-0.14);
      ctx.strokeStyle = parseRgbaReplaceAlpha(cluster.accentColor, 0.34);
      ctx.lineWidth = 22;
      ctx.beginPath();
      ctx.ellipse(4, 0, 186, 98, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(244, 214, 255, 0.30)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([8, 7]);
      ctx.beginPath();
      ctx.ellipse(4, 0, 198, 108, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    } else if (shape === 'rift_canyon') {
      // 苍穹裂谷：冰晶双崖弧形穹顶 + 中央发光锯齿裂隙 + 对峙星脊线
      ctx.save();
      const leftGrad = ctx.createRadialGradient(-122, -8, 12, -122, -8, 152);
      leftGrad.addColorStop(0, parseRgbaReplaceAlpha(cluster.nebulaColor, 0.42));
      leftGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = leftGrad;
      ctx.beginPath();
      ctx.ellipse(-118, -8, 96, 158, 0.16, 0, Math.PI * 2);
      ctx.fill();

      const rightGrad = ctx.createRadialGradient(118, 10, 12, 118, 10, 152);
      rightGrad.addColorStop(0, parseRgbaReplaceAlpha(cluster.nebulaSecondary, 0.38));
      rightGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = rightGrad;
      ctx.beginPath();
      ctx.ellipse(116, 10, 96, 158, 0.16, 0, Math.PI * 2);
      ctx.fill();

      // 双侧对峙冰晶穹顶光弧
      ctx.lineCap = 'round';
      ctx.strokeStyle = parseRgbaReplaceAlpha(cluster.accentColor, 0.34);
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.arc(-52, 0, 134, Math.PI * 0.68, Math.PI * 1.32);
      ctx.stroke();
      ctx.strokeStyle = parseRgbaReplaceAlpha(cluster.nebulaSecondary, 0.34);
      ctx.beginPath();
      ctx.arc(52, 0, 134, -Math.PI * 0.32, Math.PI * 0.32);
      ctx.stroke();

      // 外围细线晶穹框
      ctx.strokeStyle = 'rgba(180, 214, 255, 0.28)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([7, 7]);
      ctx.beginPath();
      ctx.arc(-52, 0, 148, Math.PI * 0.64, Math.PI * 1.36);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(52, 0, 148, -Math.PI * 0.36, Math.PI * 0.36);
      ctx.stroke();
      ctx.setLineDash([]);

      // 中央发光锯齿裂隙（苍穹断层主视觉）
      const riftGrad = ctx.createLinearGradient(0, -168, 0, 168);
      riftGrad.addColorStop(0, 'rgba(130, 218, 255, 0)');
      riftGrad.addColorStop(0.25, 'rgba(157, 155, 255, 0.65)');
      riftGrad.addColorStop(0.5, 'rgba(125, 232, 255, 0.82)');
      riftGrad.addColorStop(0.75, 'rgba(157, 155, 255, 0.65)');
      riftGrad.addColorStop(1, 'rgba(130, 218, 255, 0)');
      ctx.strokeStyle = riftGrad;
      ctx.lineWidth = 10;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-18, -158);
      ctx.lineTo(18, -76);
      ctx.lineTo(-22, -4);
      ctx.lineTo(22, 68);
      ctx.lineTo(-10, 158);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(232, 248, 255, 0.82)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    } else if (shape === 'amber_wings') {
      // 琥珀星云：暖金六边形琥珀晶格 + 双翼流光星环
      ctx.save();
      const wL = ctx.createRadialGradient(-88, -22, 14, -88, -22, 162);
      wL.addColorStop(0, parseRgbaReplaceAlpha(cluster.nebulaColor, 0.40));
      wL.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = wL;
      ctx.beginPath();
      ctx.ellipse(-88, -22, 146, 92, -0.42, 0, Math.PI * 2);
      ctx.fill();

      const wR = ctx.createRadialGradient(88, 14, 14, 88, 14, 166);
      wR.addColorStop(0, parseRgbaReplaceAlpha(cluster.nebulaSecondary, 0.36));
      wR.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = wR;
      ctx.beginPath();
      ctx.ellipse(88, 14, 150, 96, 0.38, 0, Math.PI * 2);
      ctx.fill();

      // 暖金流光双翼轨道弧
      const wingGrad = ctx.createLinearGradient(-190, -100, 190, 110);
      wingGrad.addColorStop(0, 'rgba(251, 191, 106, 0.14)');
      wingGrad.addColorStop(0.5, 'rgba(255, 206, 120, 0.44)');
      wingGrad.addColorStop(1, 'rgba(255, 134, 148, 0.18)');
      ctx.strokeStyle = wingGrad;
      ctx.lineWidth = 20;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-176, -86);
      ctx.bezierCurveTo(-96, -138, 86, -124, 178, -62);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-158, 66);
      ctx.bezierCurveTo(-48, 148, 72, 146, 168, 42);
      ctx.stroke();

      // 中央暖金琥珀六边形晶格轮廓
      ctx.beginPath();
      const hexR = 128;
      for (let k = 0; k < 6; k += 1) {
        const ang = (Math.PI / 3) * k - Math.PI / 6;
        const hx = Math.cos(ang) * hexR;
        const hy = Math.sin(ang) * (hexR * 0.86);
        if (k === 0) ctx.moveTo(hx, hy);
        else ctx.lineTo(hx, hy);
      }
      ctx.closePath();
      ctx.fillStyle = 'rgba(251, 191, 106, 0.10)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 214, 138, 0.44)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // 内层琥珀菱形折射面
      ctx.strokeStyle = 'rgba(255, 232, 182, 0.28)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(0, -104);
      ctx.lineTo(116, 0);
      ctx.lineTo(0, 104);
      ctx.lineTo(-116, 0);
      ctx.closePath();
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    } else if (shape === 'magpie_bridge') {
      // 织女渡口：粉紫鹊桥拱形云霞
      const arch = ctx.createLinearGradient(-185, 65, 185, 65);
      arch.addColorStop(0, 'rgba(244, 143, 177, 0)');
      arch.addColorStop(0.5, parseRgbaReplaceAlpha(cluster.accentColor, 0.36));
      arch.addColorStop(1, 'rgba(182, 132, 255, 0)');
      ctx.strokeStyle = arch;
      ctx.lineWidth = 34;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-180, 72);
      ctx.quadraticCurveTo(0, -112, 180, 72);
      ctx.stroke();
    } else if (shape === 'spiral_vortex') {
      // 银心漩涡：双旋臂对数螺旋光带
      ctx.strokeStyle = parseRgbaReplaceAlpha(cluster.accentColor, 0.30);
      ctx.lineWidth = 18;
      ctx.lineCap = 'round';
      for (const rot of [0, Math.PI]) {
        ctx.save();
        ctx.rotate(rot);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.bezierCurveTo(64, -76, 178, -32, 166, 94);
        ctx.stroke();
        ctx.restore();
      }
      ctx.strokeStyle = 'rgba(255, 232, 176, 0.24)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 52, 0, Math.PI * 2);
      ctx.stroke();
    } else if (shape === 'finale_gate') {
      // 终焉星云：庄严终章十字射线 + 对称星门光环
      ctx.strokeStyle = parseRgbaReplaceAlpha(cluster.accentColor, 0.34);
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, 144, 0, Math.PI * 2);
      ctx.stroke();

      const hGrad = ctx.createLinearGradient(-220, 0, 220, 0);
      hGrad.addColorStop(0, 'rgba(255, 210, 154, 0)');
      hGrad.addColorStop(0.5, 'rgba(255, 226, 178, 0.42)');
      hGrad.addColorStop(1, 'rgba(255, 210, 154, 0)');
      ctx.fillStyle = hGrad;
      ctx.fillRect(-220, -4, 440, 8);

      const vGrad = ctx.createLinearGradient(0, -210, 0, 210);
      vGrad.addColorStop(0, 'rgba(255, 138, 178, 0)');
      vGrad.addColorStop(0.5, 'rgba(255, 178, 206, 0.42)');
      vGrad.addColorStop(1, 'rgba(255, 138, 178, 0)');
      ctx.fillStyle = vGrad;
      ctx.fillRect(-4, -210, 8, 420);
    }

    // 3. 记忆温度氛围叠加
    if (cluster.temp.level !== 'unlearned') {
      const tint = ctx.createRadialGradient(0, 0, 40, 0, 0, 240);
      const tintAlpha = 0.08 + cluster.temp.ratio * 0.09;
      tint.addColorStop(0, parseRgbaReplaceAlpha(cluster.temp.color, tintAlpha));
      tint.addColorStop(1, parseRgbaReplaceAlpha(cluster.temp.color, 0));
      ctx.fillStyle = tint;
      ctx.beginPath();
      ctx.arc(0, 0, 240, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 4. 星座专属辅助装饰微星（勾勒星座形状意象）
    if (cluster.accentStars && cluster.accentStars.length > 0) {
      ctx.save();
      for (const ms of cluster.accentStars) {
        ctx.globalAlpha = ms.opacity * baseAlpha;
        ctx.fillStyle = cluster.accentColor;
        ctx.beginPath();
        ctx.arc(ms.x, ms.y, ms.r * 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ms.x, ms.y, ms.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }
}

function renderWorldStars(
  ctx: CanvasRenderingContext2D,
  visLeft: number,
  visTop: number,
  visRight: number,
  visBottom: number,
  nowSec: number,
  reduced: boolean
) {
  for (let i = 0; i < worldStars.length; i += 1) {
    const s = worldStars[i];
    if (s.x < visLeft || s.x > visRight || s.y < visTop || s.y > visBottom) continue;
    let alpha = s.opacity;
    if (s.twinkle && !reduced) {
      const wave = 0.5 + 0.5 * Math.sin(nowSec * 1.45 + s.delay * 1.7);
      alpha = 0.22 + 0.72 * wave;
    }
    ctx.globalAlpha = alpha;
    ctx.fillStyle = s.color;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function traceCurve(ctx: CanvasRenderingContext2D, c: ParsedCurve) {
  ctx.beginPath();
  ctx.moveTo(c.x1, c.y1);
  if (c.kind === 'C') {
    ctx.bezierCurveTo(c.cx1, c.cy1, c.cx2, c.cy2, c.x2, c.y2);
  } else {
    ctx.quadraticCurveTo(c.cx1, c.cy1, c.x2, c.y2);
  }
}

function renderLinks(
  ctx: CanvasRenderingContext2D,
  visLeft: number,
  visTop: number,
  visRight: number,
  visBottom: number
) {
  const list = parsedLinks.value;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let i = 0; i < list.length; i += 1) {
    const { link, curve } = list[i];
    if (
      curve.maxX < visLeft - 24 ||
      curve.minX > visRight + 24 ||
      curve.maxY < visTop - 24 ||
      curve.minY > visBottom + 24
    ) {
      continue;
    }

    if (link.lit) {
      // 柔和底光轨迹
      ctx.setLineDash([]);
      ctx.strokeStyle = parseRgbaReplaceAlpha(link.accentColor, link.interUnit ? 0.14 : 0.22);
      ctx.lineWidth = link.interUnit ? 7 : 10;
      traceCurve(ctx, curve);
      ctx.stroke();

      // 主亮轨
      if (link.interUnit) {
        ctx.setLineDash([10, 6]);
        ctx.strokeStyle = link.accentColor;
        ctx.lineWidth = 2.6;
        ctx.globalAlpha = 0.82;
      } else {
        ctx.setLineDash([]);
        const trail = ctx.createLinearGradient(curve.x1, curve.y1, curve.x2, curve.y2);
        trail.addColorStop(0, 'rgba(125, 211, 252, 0.85)');
        trail.addColorStop(0.5, 'rgba(245, 249, 255, 0.96)');
        trail.addColorStop(1, 'rgba(196, 181, 253, 0.88)');
        ctx.strokeStyle = trail;
        ctx.lineWidth = 3.2;
        ctx.globalAlpha = 1;
      }
      traceCurve(ctx, curve);
      ctx.stroke();
      ctx.globalAlpha = 1;
    } else {
      ctx.setLineDash(link.interUnit ? [7, 10] : [5, 7]);
      ctx.strokeStyle = link.interUnit ? 'rgba(164, 196, 245, 0.22)' : 'rgba(164, 196, 245, 0.30)';
      ctx.lineWidth = link.interUnit ? 1.8 : 2.2;
      traceCurve(ctx, curve);
      ctx.stroke();
    }
  }
  ctx.setLineDash([]);
  ctx.restore();
}

function renderDomainBanners(
  ctx: CanvasRenderingContext2D,
  visLeft: number,
  visTop: number,
  visRight: number,
  visBottom: number
) {
  const activeId = activeUnitId.value;
  for (const cluster of starMap.value.clusters) {
    const minNodeY = cluster.lessons.length
      ? Math.min(...cluster.lessons.map((n) => n.y))
      : cluster.cy - 60;
    const bx = cluster.cx;
    const by = Math.max(58, minNodeY - 82);
    if (bx + 180 < visLeft || bx - 180 > visRight || by + 60 < visTop || by - 60 > visBottom) {
      continue;
    }

    const isActive = cluster.unitId === activeId;
    const hasTemp = cluster.temp.level !== 'unlearned';
    const tempText = hasTemp ? `${cluster.temp.score}°` : '';
    const subText = `${cluster.subtitle} · ${cluster.litCount}/${cluster.totalCount} 课`;

    ctx.save();
    ctx.font = `700 15.5px ${SERIF_FONT}`;
    const titleW = ctx.measureText(cluster.domainName).width;
    ctx.font = `600 11px ${SANS_FONT}`;
    const tempW = hasTemp ? ctx.measureText(tempText).width + 22 : 0;
    const subW = ctx.measureText(subText).width;
    const topRowW = 14 + titleW + (hasTemp ? 7 + tempW : 0);
    const boxW = Math.max(topRowW, subW) + 28;
    const boxH = 44;
    const x0 = bx - boxW / 2;
    const y0 = by - boxH / 2;

    // 卡片底托（连续温度边框色）
    drawRoundRect(ctx, x0, y0, boxW, boxH, 16);
    ctx.fillStyle = isActive ? 'rgba(14, 28, 58, 0.88)' : 'rgba(8, 16, 36, 0.78)';
    ctx.fill();
    ctx.lineWidth = isActive ? 1.5 : 1.1;
    ctx.strokeStyle = hasTemp
      ? parseRgbaReplaceAlpha(cluster.temp.color, isActive ? 0.78 : 0.56)
      : isActive
        ? 'rgba(160, 216, 255, 0.62)'
        : 'rgba(186, 212, 255, 0.24)';
    ctx.stroke();

    // 标题行
    let cursorX = bx - topRowW / 2;
    const topY = y0 + 15.5;
    ctx.fillStyle = hasTemp ? cluster.temp.color : cluster.accentColor;
    ctx.beginPath();
    ctx.arc(cursorX + 4, topY, 4, 0, Math.PI * 2);
    ctx.fill();
    cursorX += 14;

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `700 15.5px ${SERIF_FONT}`;
    ctx.fillStyle = 'rgba(244, 248, 255, 0.96)';
    ctx.fillText(cluster.domainName, cursorX, topY);
    cursorX += titleW;

    if (hasTemp) {
      cursorX += 7;
      const chipH = 16;
      drawRoundRect(ctx, cursorX, topY - chipH / 2, tempW, chipH, 8);
      ctx.fillStyle = parseRgbaReplaceAlpha(cluster.temp.color, 0.22);
      ctx.fill();
      ctx.strokeStyle = parseRgbaReplaceAlpha(cluster.temp.color, 0.52);
      ctx.lineWidth = 0.8;
      ctx.stroke();
      // 星海色温圆点（禁用天气图标）
      ctx.fillStyle = cluster.temp.color;
      ctx.beginPath();
      ctx.arc(cursorX + 8, topY, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = `700 10.5px ${SANS_FONT}`;
      ctx.textAlign = 'left';
      ctx.fillText(tempText, cursorX + 14, topY + 0.5);
    }

    // 副标题行
    ctx.textAlign = 'center';
    ctx.font = `500 11px ${SANS_FONT}`;
    ctx.fillStyle = 'rgba(196, 216, 246, 0.84)';
    ctx.fillText(subText, bx, y0 + 33);
    ctx.restore();
  }
}

function renderNodes(
  ctx: CanvasRenderingContext2D,
  visLeft: number,
  visTop: number,
  visRight: number,
  visBottom: number,
  nowSec: number,
  reduced: boolean
) {
  const selectedId = selectedLessonId.value;
  const nextId = nextLessonId.value;
  const showFullCaption = camScale >= 0.42;

  for (const node of starMap.value.nodes) {
    const pad = node.radius + 36;
    if (
      node.x + pad < visLeft ||
      node.x - pad > visRight ||
      node.y + pad < visTop ||
      node.y - pad > visBottom
    ) {
      continue;
    }

    const r = node.radius;
    const isSelected = node.lessonId === selectedId;
    const isNext = node.lessonId === nextId && node.status !== 'done';
    const isSupernova = node.starTier === 'supernova';
    const isPurple = node.starTier === 'purple';
    const hasTemp = node.temp.level !== 'unlearned';
    const isFrozen = node.temp.level === 'frozen' || node.temp.needsThaw;

    const pulse = reduced ? 0.5 : 0.5 + 0.5 * Math.sin(nowSec * 2.1 + node.lessonId * 0.9);

    ctx.save();
    ctx.translate(node.x, node.y);

    // 1. 连续线性温度光环（0° 霜冻冰晶 → 100° 炽热橙红平滑过渡）
    if (hasTemp) {
      const pulseAmp = node.temp.ratio >= 0.62 ? pulse * 4.5 : pulse * 2;
      const hr = r + 13 + pulseAmp;
      const innerAlpha = Math.min(0.46, Math.max(0.16, node.temp.glowAlpha * 0.50));
      const midAlpha = innerAlpha * 0.48;
      const halo = ctx.createRadialGradient(0, 0, r * 0.5, 0, 0, hr);
      halo.addColorStop(0, parseRgbaReplaceAlpha(node.temp.color, innerAlpha));
      halo.addColorStop(0.58, parseRgbaReplaceAlpha(node.temp.color, midAlpha));
      halo.addColorStop(1, parseRgbaReplaceAlpha(node.temp.color, 0));
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, hr, 0, Math.PI * 2);
      ctx.fill();

      if (isFrozen) {
        ctx.strokeStyle = parseRgbaReplaceAlpha(node.temp.color, 0.72);
        ctx.lineWidth = 1.6;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.arc(0, 0, r + 9, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // 2. 超新星光冕
    if (isSupernova) {
      const ar = r + 22 + pulse * 6;
      const aura = ctx.createRadialGradient(0, 0, r * 0.3, 0, 0, ar);
      aura.addColorStop(0, `rgba(255, 226, 168, ${(0.34 + pulse * 0.18).toFixed(3)})`);
      aura.addColorStop(0.45, `rgba(255, 118, 178, ${(0.18 + pulse * 0.10).toFixed(3)})`);
      aura.addColorStop(1, 'rgba(255, 118, 178, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, ar, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. 推荐下一课信标环
    if (isNext) {
      ctx.strokeStyle = `rgba(125, 211, 252, ${(0.52 + pulse * 0.42).toFixed(3)})`;
      ctx.lineWidth = 1.8;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, r + 5 + pulse * 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 4. 选中态准星环
    if (isSelected) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, r + 7, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 5. 圆形进度光环
    const ringR = r * 0.85;
    ctx.strokeStyle = 'rgba(200, 222, 255, 0.18)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(0, 0, ringR, 0, Math.PI * 2);
    ctx.stroke();

    if (node.progressRatio > 0) {
      const endAngle = -Math.PI / 2 + Math.PI * 2 * Math.min(1, Math.max(0, node.progressRatio));
      ctx.strokeStyle = planetRingColor(node);
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, ringR, -Math.PI / 2, endAngle);
      ctx.stroke();
    }

    // 6. 紫星/超新星斜向土星环（后半）
    if (isSupernova || isPurple) {
      ctx.save();
      ctx.rotate(-0.31);
      ctx.strokeStyle = isSupernova ? 'rgba(255, 232, 198, 0.54)' : 'rgba(216, 180, 254, 0.48)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.12, r * 0.34, 0, Math.PI, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 7. 立体高光星球核心
    const coreR = r * 0.64;
    const sphere = ctx.createRadialGradient(-coreR * 0.36, -coreR * 0.4, coreR * 0.08, 0, 0, coreR);
    if (node.starTier === 'dust') {
      sphere.addColorStop(0, '#9fb1cf');
      sphere.addColorStop(0.56, '#52627f');
      sphere.addColorStop(1, '#243047');
    } else if (node.starTier === 'glimmer') {
      sphere.addColorStop(0, '#e0f7ff');
      sphere.addColorStop(0.38, '#7dd3fc');
      sphere.addColorStop(0.80, '#2563eb');
      sphere.addColorStop(1, '#102a63');
    } else if (node.starTier === 'blue') {
      sphere.addColorStop(0, '#e6f4ff');
      sphere.addColorStop(0.34, '#60a5fa');
      sphere.addColorStop(0.74, '#2563eb');
      sphere.addColorStop(1, '#11245b');
    } else if (node.starTier === 'purple') {
      sphere.addColorStop(0, '#fff5ff');
      sphere.addColorStop(0.24, '#e9d5ff');
      sphere.addColorStop(0.62, '#a855f7');
      sphere.addColorStop(1, '#4c1d95');
    } else {
      sphere.addColorStop(0, '#ffffff');
      sphere.addColorStop(0.28, '#fff0c2');
      sphere.addColorStop(0.64, '#ff85b3');
      sphere.addColorStop(1, '#c02660');
    }
    ctx.fillStyle = sphere;
    ctx.beginPath();
    ctx.arc(0, 0, coreR, 0, Math.PI * 2);
    ctx.fill();

    // 冰封表面微霜反光
    if (isFrozen) {
      ctx.strokeStyle = 'rgba(219, 234, 254, 0.58)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, coreR - 0.8, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 高光弧斑
    ctx.save();
    ctx.translate(-coreR * 0.34, -coreR * 0.36);
    ctx.rotate(-0.48);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
    ctx.beginPath();
    ctx.ellipse(0, 0, coreR * 0.34, coreR * 0.20, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 未点亮星体陨石坑
    if (node.status === 'unstarted') {
      ctx.fillStyle = 'rgba(16, 24, 42, 0.36)';
      ctx.beginPath();
      ctx.arc(coreR * 0.32, coreR * 0.28, coreR * 0.16, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(coreR * 0.44, -coreR * 0.08, coreR * 0.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // 土星环（前半遮挡星球）
    if (isSupernova || isPurple) {
      ctx.save();
      ctx.rotate(-0.31);
      ctx.strokeStyle = isSupernova ? 'rgba(255, 242, 214, 0.72)' : 'rgba(233, 213, 255, 0.62)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.12, r * 0.34, 0, 0, Math.PI);
      ctx.stroke();
      ctx.restore();
    }

    // 8. 超新星十字锐利星芒
    if (isSupernova) {
      const flareSpan = r + 18;
      const fh = ctx.createLinearGradient(-flareSpan, 0, flareSpan, 0);
      fh.addColorStop(0, 'rgba(255, 244, 206, 0)');
      fh.addColorStop(0.5, 'rgba(255, 248, 224, 0.94)');
      fh.addColorStop(1, 'rgba(255, 244, 206, 0)');
      ctx.fillStyle = fh;
      ctx.fillRect(-flareSpan, -1.1, flareSpan * 2, 2.2);

      const fv = ctx.createLinearGradient(0, -flareSpan, 0, flareSpan);
      fv.addColorStop(0, 'rgba(255, 224, 238, 0)');
      fv.addColorStop(0.5, 'rgba(255, 236, 244, 0.94)');
      fv.addColorStop(1, 'rgba(255, 224, 238, 0)');
      ctx.fillStyle = fv;
      ctx.fillRect(-1.1, -flareSpan, 2.2, flareSpan * 2);
    }

    // 9. 右上角错词微标
    if (node.mistakeCount > 0) {
      const bx = r * 0.72;
      const by = -r * 0.72;
      const label = node.mistakeCount > 9 ? '9+' : String(node.mistakeCount);
      ctx.fillStyle = '#ef4444';
      ctx.strokeStyle = '#081124';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(bx, by, 9.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = `700 9.5px ${SANS_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, bx, by + 0.5);
    }

    // 10. 正下方高对比度圆角胶囊标签（L01 · 色温圆点 + 温度/进度）
    const code = formatLessonCode(node.lessonId);
    const sub = showFullCaption ? formatPlanetSubLabel(node) : '';
    const dotSpan = hasTemp && sub ? 9 : 0;
    ctx.font = `800 12px ${SERIF_FONT}`;
    const codeW = ctx.measureText(code).width;
    ctx.font = `700 11px ${SANS_FONT}`;
    const subW = sub ? ctx.measureText(sub).width : 0;
    const pillW = codeW + (sub ? 6 + dotSpan + subW : 0) + 18;
    const pillH = 22;
    const py = r + 7;

    drawRoundRect(ctx, -pillW / 2, py, pillW, pillH, 11);
    if (hasTemp) {
      ctx.fillStyle = 'rgba(8, 15, 34, 0.92)';
      ctx.strokeStyle = isSelected ? 'rgba(255, 255, 255, 0.92)' : parseRgbaReplaceAlpha(node.temp.color, 0.68);
    } else {
      ctx.fillStyle = 'rgba(8, 15, 34, 0.90)';
      ctx.strokeStyle = isSelected ? 'rgba(255, 255, 255, 0.85)' : 'rgba(190, 214, 255, 0.34)';
    }
    ctx.fill();
    ctx.lineWidth = hasTemp ? 1.15 : 1;
    ctx.stroke();

    ctx.textBaseline = 'middle';
    const textCenterY = py + pillH / 2 + 0.5;
    if (sub) {
      const startX = -((codeW + 6 + dotSpan + subW) / 2);
      ctx.textAlign = 'left';
      ctx.font = `800 12px ${SERIF_FONT}`;
      ctx.fillStyle = '#f4f8ff';
      ctx.fillText(code, startX, textCenterY);

      let subX = startX + codeW + 6;
      if (hasTemp) {
        ctx.fillStyle = node.temp.color;
        ctx.beginPath();
        ctx.arc(subX + 2.8, textCenterY - 0.5, 2.8, 0, Math.PI * 2);
        ctx.fill();
        subX += dotSpan;
      }

      ctx.font = `700 11px ${SANS_FONT}`;
      ctx.fillStyle = hasTemp ? node.temp.color : 'rgba(212, 228, 255, 0.92)';
      ctx.fillText(sub, subX, textCenterY);
    } else {
      ctx.textAlign = 'center';
      ctx.font = `800 12px ${SERIF_FONT}`;
      ctx.fillStyle = '#f4f8ff';
      ctx.fillText(code, 0, textCenterY);
    }

    ctx.restore();
  }
}

function renderFrame(ts: number) {
  const canvas = getCanvasEl();
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = vpWidth;
  const h = vpHeight;
  const reduced = prefersReducedMotion();
  const nowSec = ts / 1000;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  renderBackground(ctx, w, h);

  // 世界空间裁剪框（带缓冲）
  const cullPad = 240 / Math.max(0.2, camScale);
  const visLeft = -camTx / camScale - cullPad;
  const visTop = -camTy / camScale - cullPad;
  const visRight = (w - camTx) / camScale + cullPad;
  const visBottom = (h - camTy) / camScale + cullPad;

  ctx.save();
  ctx.translate(camTx, camTy);
  ctx.scale(camScale, camScale);

  renderNebulae(ctx, visLeft, visTop, visRight, visBottom);
  renderWorldStars(ctx, visLeft, visTop, visRight, visBottom, nowSec, reduced);
  renderLinks(ctx, visLeft, visTop, visRight, visBottom);
  renderDomainBanners(ctx, visLeft, visTop, visRight, visBottom);
  renderNodes(ctx, visLeft, visTop, visRight, visBottom, nowSec, reduced);

  ctx.restore();
  renderVignette(ctx, w, h);
  dirty = false;
}

function stepCamera(ts: number): boolean {
  const dt = lastFrameTs > 0 ? Math.min(48, Math.max(4, ts - lastFrameTs)) : 16.67;
  lastFrameTs = ts;
  let moving = false;

  if (flyAnim) {
    const rawT = (ts - flyAnim.startTs) / flyAnim.duration;
    const t = Math.min(1, Math.max(0, rawT));
    const eased = 1 - Math.pow(1 - t, 3);
    const nextScale = flyAnim.fromScale + (flyAnim.toScale - flyAnim.fromScale) * eased;
    const nextTx = flyAnim.fromTx + (flyAnim.toTx - flyAnim.fromTx) * eased;
    const nextTy = flyAnim.fromTy + (flyAnim.toTy - flyAnim.fromTy) * eased;
    applyClampedCamera(nextTx, nextTy, nextScale);
    if (t >= 1) {
      flyAnim = null;
    } else {
      moving = true;
    }
  } else if (touchMode === 'none' && !mouseDragging && (Math.abs(velX) > INERTIA_STOP || Math.abs(velY) > INERTIA_STOP)) {
    const prevTx = camTx;
    const prevTy = camTy;
    applyClampedCamera(camTx + velX * dt, camTy + velY * dt, camScale);
    // 撞到边界立即消除该方向惯性，手感干脆不粘连
    if (Math.abs(camTx - prevTx) < 0.05) velX = 0;
    if (Math.abs(camTy - prevTy) < 0.05) velY = 0;
    const decay = Math.pow(INERTIA_FRICTION, dt / 16.67);
    velX *= decay;
    velY *= decay;
    if (Math.abs(velX) <= INERTIA_STOP && Math.abs(velY) <= INERTIA_STOP) {
      velX = 0;
      velY = 0;
    } else {
      moving = true;
    }
  }

  return moving;
}

function tick(ts: number) {
  rafId = null;
  if (viewMode.value !== 'map' || !pageVisible) return;

  const moving = stepCamera(ts);
  const ambientActive = !prefersReducedMotion();

  if (dirty || moving || ambientActive) {
    renderFrame(ts);
  }

  if (moving || ambientActive) {
    rafId = requestAnimationFrame(tick);
  }
}

function ensureLoop() {
  if (viewMode.value !== 'map' || !pageVisible) return;
  if (rafId === null && typeof requestAnimationFrame === 'function') {
    lastFrameTs = 0;
    rafId = requestAnimationFrame(tick);
  }
}

function requestRender() {
  dirty = true;
  if (viewMode.value !== 'map' || !pageVisible) return;
  if (rafId === null) {
    if (typeof requestAnimationFrame === 'function') {
      ensureLoop();
    } else {
      renderFrame(Date.now());
    }
  }
}

function stopLoop() {
  if (rafId !== null && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  flyAnim = null;
}

/* ── 触摸手势：单指惯性平移 + 双指锚点缩放 + 精准命中 ──────── */
function getTouchDist(t1: { clientX: number; clientY: number }, t2: { clientX: number; clientY: number }): number {
  return Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
}

function handleTapAt(screenX: number, screenY: number) {
  const hit = hitTestStarNode(
    starMap.value.nodes,
    screenX,
    screenY,
    camTx,
    camTy,
    camScale,
    18
  );
  if (hit) {
    openLessonDrawer(hit);
  } else if (selectedLessonId.value !== null) {
    selectedLessonId.value = null;
  }
  requestRender();
}

function onTouchStart(event: TouchEvent) {
  const touches = event.touches;
  if (!touches || touches.length === 0) return;

  flyAnim = null;
  velX = 0;
  velY = 0;

  if (touches.length === 1) {
    touchMode = 'pan';
    isDragging.value = true;
    gestureMoved = 0;
    gestureWasPinch = false;
    panStartX = touches[0].clientX;
    panStartY = touches[0].clientY;
    panLastX = touches[0].clientX;
    panLastY = touches[0].clientY;
    panLastTs = performance.now();
    panOriginTx = camTx;
    panOriginTy = camTy;
  } else if (touches.length >= 2) {
    touchMode = 'pinch';
    isDragging.value = true;
    gestureWasPinch = true;
    gestureMoved = TAP_SLOP_PX + 1;
    const rect = getViewportRect();
    const midX = (touches[0].clientX + touches[1].clientX) / 2 - rect.left;
    const midY = (touches[0].clientY + touches[1].clientY) / 2 - rect.top;
    pinchStartDist = Math.max(12, getTouchDist(touches[0], touches[1]));
    pinchStartScale = camScale;
    pinchWorldX = (midX - camTx) / camScale;
    pinchWorldY = (midY - camTy) / camScale;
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
    applyClampedCamera(midX - pinchWorldX * nextScale, midY - pinchWorldY * nextScale, nextScale);
    requestRender();
    return;
  }

  if (touchMode === 'pan' && touches.length === 1) {
    const x = touches[0].clientX;
    const y = touches[0].clientY;
    const dx = x - panStartX;
    const dy = y - panStartY;
    gestureMoved = Math.max(gestureMoved, Math.hypot(dx, dy));

    const now = performance.now();
    const dt = now - panLastTs;
    if (dt > 0) {
      const instVx = (x - panLastX) / dt;
      const instVy = (y - panLastY) / dt;
      velX = velX * 0.35 + instVx * 0.65;
      velY = velY * 0.35 + instVy * 0.65;
    }
    panLastX = x;
    panLastY = y;
    panLastTs = now;

    if (gestureMoved < 6) return;
    applyClampedCamera(panOriginTx + dx, panOriginTy + dy, camScale);
    requestRender();
  }
}

function onTouchEnd(event: TouchEvent) {
  const touches = event.touches;
  if (touches && touches.length === 1 && touchMode === 'pinch') {
    touchMode = 'pan';
    panStartX = touches[0].clientX;
    panStartY = touches[0].clientY;
    panLastX = touches[0].clientX;
    panLastY = touches[0].clientY;
    panLastTs = performance.now();
    panOriginTx = camTx;
    panOriginTy = camTy;
    velX = 0;
    velY = 0;
    return;
  }

  if (!touches || touches.length === 0) {
    const wasTap = !gestureWasPinch && gestureMoved < TAP_SLOP_PX && touchMode === 'pan';
    const ended = event.changedTouches?.[0];
    touchMode = 'none';
    isDragging.value = false;

    if (wasTap && ended) {
      // 阻止 WebView 在 ~30ms 后补发合成 click 穿透到刚挂载的遮罩层导致抽屉秒关
      if (event.cancelable) event.preventDefault();
      lastTouchTapAt = Date.now();
      velX = 0;
      velY = 0;
      const rect = getViewportRect();
      handleTapAt(ended.clientX - rect.left, ended.clientY - rect.top);
      return;
    }

    // 停顿超过 90ms 后松手不再给惯性
    if (performance.now() - panLastTs > 90 || gestureWasPinch) {
      velX = 0;
      velY = 0;
    } else {
      const speed = Math.hypot(velX, velY);
      const maxSpeed = 2.4;
      if (speed > maxSpeed) {
        velX = (velX / speed) * maxSpeed;
        velY = (velY / speed) * maxSpeed;
      }
      ensureLoop();
    }
  }
}

function onTouchCancel() {
  touchMode = 'none';
  isDragging.value = false;
  velX = 0;
  velY = 0;
}

/* ── 桌面端鼠标拖拽 + 滚轮缩放 + 点击命中 ──────────────── */
function onWindowMouseMove(event: MouseEvent) {
  if (!mouseDragging) return;
  const x = event.clientX;
  const y = event.clientY;
  const dx = x - mouseStartX;
  const dy = y - mouseStartY;
  gestureMoved = Math.max(gestureMoved, Math.hypot(dx, dy));

  const now = performance.now();
  const dt = now - mouseLastTs;
  if (dt > 0) {
    velX = velX * 0.35 + ((x - mouseLastX) / dt) * 0.65;
    velY = velY * 0.35 + ((y - mouseLastY) / dt) * 0.65;
  }
  mouseLastX = x;
  mouseLastY = y;
  mouseLastTs = now;

  applyClampedCamera(mouseOriginTx + dx, mouseOriginTy + dy, camScale);
  requestRender();
}

function onWindowMouseUp() {
  if (!mouseDragging) return;
  mouseDragging = false;
  isDragging.value = false;
  if (typeof window !== 'undefined') {
    window.removeEventListener('mousemove', onWindowMouseMove);
    window.removeEventListener('mouseup', onWindowMouseUp);
  }
  if (performance.now() - mouseLastTs > 90 || gestureMoved < TAP_SLOP_PX) {
    velX = 0;
    velY = 0;
  } else {
    ensureLoop();
  }
}

function onMouseDown(event: MouseEvent) {
  if (event.button !== 0) return;
  flyAnim = null;
  velX = 0;
  velY = 0;
  mouseDragging = true;
  isDragging.value = true;
  gestureMoved = 0;
  gestureWasPinch = false;
  mouseStartX = event.clientX;
  mouseStartY = event.clientY;
  mouseLastX = event.clientX;
  mouseLastY = event.clientY;
  mouseLastTs = performance.now();
  mouseOriginTx = camTx;
  mouseOriginTy = camTy;
  if (typeof window !== 'undefined') {
    window.addEventListener('mousemove', onWindowMouseMove);
    window.addEventListener('mouseup', onWindowMouseUp);
  }
}

function onWheel(event: WheelEvent) {
  flyAnim = null;
  velX = 0;
  velY = 0;
  const rect = getViewportRect();
  const px = event.clientX - rect.left;
  const py = event.clientY - rect.top;
  const factor = event.deltaY < 0 ? 1.12 : 1 / 1.12;
  const nextScale = clampScale(camScale * factor);
  if (Math.abs(nextScale - camScale) < 0.001) return;
  const worldX = (px - camTx) / camScale;
  const worldY = (py - camTy) / camScale;
  applyClampedCamera(px - worldX * nextScale, py - worldY * nextScale, nextScale);
  requestRender();
}

function onViewportClick(event: MouseEvent) {
  if (Date.now() - lastTouchTapAt < 380) return;
  if (gestureWasPinch || gestureMoved >= TAP_SLOP_PX) return;
  const rect = getViewportRect();
  handleTapAt(event.clientX - rect.left, event.clientY - rect.top);
}

/* ── 抽屉与文案辅助 ──────────────────────────────────── */
function openLessonDrawer(node: StarNode) {
  drawerOpenedAt = Date.now();
  selectedLessonId.value = node.lessonId;
  activeUnitId.value = node.unitId;
}

function closeDrawer() {
  selectedLessonId.value = null;
}

function onScrimClick() {
  // 防幽灵点击（Ghost Click）：刚打开抽屉 380ms 内忽略来自同一次触摸的合成 click
  if (Date.now() - drawerOpenedAt < 380) return;
  closeDrawer();
}

useBackOverlay(() => !!selectedNode.value, () => closeDrawer(), {
  id: 'starmap-node-drawer',
  priority: 350,
  scope: 'page'
});
useScrollLock(() => !!selectedNode.value, 'starmap-node-drawer');

function formatLessonCode(lessonId: number): string {
  return `L${String(lessonId).padStart(2, '0')}`;
}

function planetRingColor(node: StarNode): string {
  if (node.temp.level !== 'unlearned') return node.temp.color;
  if (node.starTier === 'supernova') return '#ffd4a3';
  if (node.starTier === 'purple') return '#c084fc';
  if (node.starTier === 'blue') return '#60a5fa';
  if (node.starTier === 'glimmer') return '#7dd3fc';
  return 'rgba(148, 175, 224, 0.35)';
}

function tempBadgeStyle(temp: MemoryTempInfo): Record<string, string> | undefined {
  if (temp.level === 'unlearned') return undefined;
  return {
    color: temp.color,
    backgroundColor: temp.bgColor,
    borderColor: temp.borderColor
  };
}

function formatPlanetSubLabel(node: StarNode): string {
  const pct = Math.round(node.progressRatio * 100);
  if (node.temp.level !== 'unlearned') return `${node.temp.score}°`;
  if (node.status === 'learning') return `${pct}%`;
  if (node.status === 'done') return '100%';
  return '未启';
}

function formatTileTempText(node: StarNode): string {
  if (node.temp.level !== 'unlearned') {
    return `${node.temp.score}°`;
  }
  return '未点亮';
}

function clusterPillDotColor(cluster: UnitCluster): string {
  if (cluster.temp.level !== 'unlearned') return cluster.temp.color;
  if (cluster.supernovaCount > 0) return '#ff99c2';
  if (cluster.litCount > 0) return cluster.accentColor;
  return 'rgba(148, 168, 198, 0.48)';
}

function statusLabel(node: StarNode): string {
  if (node.starTier === 'supernova') return '超新星 · 顶阶';
  if (node.starTier === 'purple') return '幻紫 · 进阶';
  if (node.status === 'done') return '已点亮';
  if (node.status === 'learning') return '探索中';
  return '未点亮';
}

function shortStatusLabel(node: StarNode): string {
  if (node.status === 'done') return '已点亮';
  if (node.status === 'learning') return '探索中';
  return '待开启';
}

function drawerTempMessage(node: StarNode): string {
  const days = node.temp.daysSince ?? 0;
  if (node.temp.level === 'frozen' || node.temp.needsThaw) {
    return days > 0 ? `星轨冰封 ${days} 天 · 建议立即解冻` : '星轨寒霜待解冻 · 建议立即回顾';
  }
  if (node.temp.level === 'burning') {
    return '星核炽热 · 记忆正处于巅峰';
  }
  if (node.temp.level === 'cool') {
    return days > 0 ? `记忆渐凉 ${days} 天 · 趁凉复习更稳固` : '星温微凉 · 趁凉复习更稳固';
  }
  if (node.temp.level === 'warm') {
    return node.temp.score >= 62 ? '星温尚暖 · 状态不错继续保持' : '星温柔和 · 稳步巩固不掉队';
  }
  return '尚未开启星轨 · 点亮第一颗星吧';
}

/* ── 导航与生命周期 ──────────────────────────────────── */
function startLessonStudy(node: StarNode) {
  uni.navigateTo({ url: `/pages/study/study?mode=new&scope=${encodeURIComponent(node.key)}` });
}

function startLessonRadio(node: StarNode) {
  uni.navigateTo({ url: `/pages/radio/radio?source=lesson&lesson=${node.lessonId}` });
}

function goBack() {
  uni.navigateBack({ delta: 1, fail: () => uni.reLaunch({ url: '/pages/index/index' }) });
}

function onVisibilityChange() {
  pageVisible = typeof document === 'undefined' || document.visibilityState === 'visible';
  if (pageVisible && viewMode.value === 'map') {
    requestRender();
    ensureLoop();
  } else {
    stopLoop();
  }
}

function cleanupListeners() {
  clearSizeRetry();
  detachResizeObserver();
  stopLoop();
  if (typeof window !== 'undefined') {
    window.removeEventListener('mousemove', onWindowMouseMove);
    window.removeEventListener('mouseup', onWindowMouseUp);
    window.removeEventListener('resize', onResize);
  }
  if (typeof document !== 'undefined') {
    document.removeEventListener('visibilitychange', onVisibilityChange);
  }
  destroyNativeCanvas();
}

onShow(() => {
  pageVisible = true;
  store.reload();
  syncAiContext();
  nextTick(() => {
    if (viewMode.value === 'map') {
      ensureNativeCanvas();
      resizeCanvas();
      attachResizeObserver();
      if (!initializedCamera) {
        initializeCamera();
      } else {
        applyClampedCamera(camTx, camTy, camScale);
      }
      requestRender();
      ensureLoop();
    }
  });
});

onHide(() => {
  pageVisible = false;
  clearSizeRetry();
  stopLoop();
});

onMounted(() => {
  syncAiContext();
  nextTick(() => {
    ensureNativeCanvas();
    resizeCanvas();
    attachResizeObserver();
    initializeCamera();
    requestRender();
    ensureLoop();
  });
  if (typeof window !== 'undefined') {
    window.addEventListener('resize', onResize);
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibilityChange);
  }
});

onBeforeUnmount(() => {
  cleanupListeners();
  aiContext.clearContext('other');
});
onUnload(() => {
  cleanupListeners();
  aiContext.clearContext('other');
});
</script>

<style scoped>
.starmap-page {
  position: relative;
  height: 100vh;
  height: 100dvh;
  min-height: 100vh;
  padding: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  overflow: clip;
  background: #040816;
}

/* ═══ 视图一：全视口固定 Canvas 星图 ═══ */
.starmap-viewport {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: #040816;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  cursor: grab;
}
.starmap-viewport.is-dragging {
  cursor: grabbing;
}
.starmap-canvas-host {
  display: block;
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

/* ═══ 顶部柔和深色渐变底托（零 filter: blur() 动效） ═══ */
.starmap-header-bar {
  position: relative;
  z-index: 20;
  flex: 0 0 auto;
  width: 100%;
  padding: calc(18rpx + max(var(--inset-top, 0px), env(safe-area-inset-top, 0px))) 24rpx 18rpx;
  background: linear-gradient(
    180deg,
    rgba(5, 10, 24, 0.94) 0%,
    rgba(6, 12, 30, 0.88) 72%,
    rgba(6, 12, 30, 0.72) 100%
  );
  border-bottom: 1rpx solid rgba(154, 186, 238, 0.14);
}
.starmap-header-bar.is-overlay {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  padding-bottom: 34rpx;
  background: linear-gradient(
    180deg,
    rgba(4, 9, 22, 0.94) 0%,
    rgba(5, 11, 28, 0.84) 64%,
    rgba(5, 11, 28, 0.42) 84%,
    rgba(5, 11, 28, 0) 100%
  );
  border-bottom: 0;
}
.starmap-header-inner {
  width: 100%;
  max-width: 1220px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 12rpx;
}

.starmap-topbar {
  flex: 0 0 auto;
  margin-bottom: 0;
  gap: 14rpx;
  align-items: center;
}
.starmap-back-btn {
  flex: 0 0 auto;
  background: rgba(16, 28, 56, 0.72);
  border-color: rgba(176, 206, 255, 0.24);
  color: #f0f6ff;
  box-shadow: none;
}
.starmap-heading {
  flex: 1;
  min-width: 0;
}
.starmap-title-row {
  display: flex;
  align-items: center;
  gap: 10rpx;
}
.starmap-title {
  line-height: 1.15;
  color: #f4f8ff;
}
.starmap-percent-chip {
  height: 36rpx;
  padding: 0 12rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(176, 206, 255, 0.28);
  background: rgba(20, 34, 66, 0.72);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.starmap-percent-num {
  font-size: 20rpx;
  font-weight: 760;
  color: #c7d2fe;
  font-variant-numeric: tabular-nums;
  line-height: 1;
}
.starmap-summary-line {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4rpx 6rpx;
  margin-top: 4rpx;
  font-size: 21rpx;
  color: rgba(200, 218, 248, 0.84);
}
.summary-dot { opacity: 0.52; }
.summary-supernova {
  color: #ffb8cc;
  font-weight: 700;
}
.summary-frozen {
  color: #93c5fd;
  font-weight: 700;
}

/* ── 双视图切换胶囊（星图 / 星域） ── */
.starmap-mode-switch {
  position: relative;
  flex: 0 0 auto;
  width: 172rpx;
  height: 62rpx;
  padding: 4rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(176, 206, 255, 0.26);
  background: rgba(16, 28, 56, 0.76);
  display: grid;
  grid-template-columns: 1fr 1fr;
  align-items: center;
}
.mode-switch-thumb {
  position: absolute;
  top: 4rpx;
  left: 4rpx;
  width: calc(50% - 4rpx);
  height: calc(100% - 8rpx);
  border-radius: 999rpx;
  background: var(--accent-gradient);
  box-shadow: 0 6rpx 16rpx -6rpx var(--glow);
  transform: translate3d(0, 0, 0);
  transition: transform 240ms cubic-bezier(0.22, 1, 0.32, 1);
  pointer-events: none;
}
.mode-switch-thumb.is-domains {
  transform: translate3d(100%, 0, 0);
}
.mode-switch-btn {
  position: relative;
  z-index: 1;
  height: 100%;
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: rgba(208, 224, 252, 0.82);
  font-size: 23rpx;
  font-weight: 720;
  line-height: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: opacity 180ms ease;
  -webkit-tap-highlight-color: transparent;
}
.mode-switch-btn::after { border: 0; }
.mode-switch-btn.is-active {
  color: var(--accent-contrast);
}

/* ── Unit 1–10 星域导航胶囊 ── */
.starmap-units-scroll {
  flex: 0 0 auto;
  width: 100%;
  white-space: nowrap;
}
.starmap-units-row {
  display: inline-flex;
  align-items: center;
  gap: 10rpx;
  padding: 2rpx 2rpx 4rpx;
}
.starmap-unit-pill {
  flex: 0 0 auto;
  height: 54rpx;
  margin: 0;
  padding: 0 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(176, 206, 255, 0.24);
  background: rgba(14, 26, 52, 0.78);
  color: #edf4ff;
  display: inline-flex;
  align-items: center;
  gap: 7rpx;
  transition: transform 140ms ease, opacity 180ms ease;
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
.starmap-unit-pill.has-frozen:not(.is-active) {
  border-color: rgba(96, 165, 250, 0.62);
}
.starmap-unit-pill.is-burning:not(.is-active) {
  border-color: rgba(251, 146, 60, 0.58);
}
.starmap-unit-pill.has-supernova:not(.is-active):not(.has-frozen) {
  border-color: rgba(255, 166, 198, 0.58);
}
.unit-pill-dot {
  width: 10rpx;
  height: 10rpx;
  border-radius: 50%;
  background: rgba(148, 168, 198, 0.48);
}
.starmap-unit-pill.is-active .unit-pill-dot {
  background: rgba(255, 255, 255, 0.94);
}
.unit-pill-label {
  font-size: 21rpx;
  font-weight: 760;
  line-height: 1;
}
.unit-pill-name {
  font-size: 20rpx;
  opacity: 0.80;
  line-height: 1;
}
.unit-pill-count {
  font-size: 18rpx;
  opacity: 0.74;
  font-variant-numeric: tabular-nums;
  line-height: 1;
}

/* 底部简洁图例条（左下角轻量停靠，远离右侧悬浮球） */
.starmap-legend {
  position: absolute;
  left: 14px;
  bottom: calc(16px + max(var(--inset-bottom, 0px), env(safe-area-inset-bottom, 0px)));
  z-index: 14;
  display: inline-flex;
  align-items: center;
  gap: 9px;
  padding: 7px 13px;
  border-radius: 999px;
  border: 1px solid rgba(182, 208, 255, 0.22);
  background: rgba(9, 17, 36, 0.80);
  transition: opacity 220ms ease, transform 220ms ease;
}
.starmap-legend.is-hidden {
  opacity: 0;
  transform: translate3d(0, 14px, 0);
  pointer-events: none;
}
.legend-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.legend-divider {
  width: 1px;
  height: 11px;
  background: rgba(190, 214, 255, 0.26);
}
.legend-dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
}
.legend-dot.is-blue { background: #60a5fa; box-shadow: 0 0 6px rgba(96, 165, 250, 0.8); }
.legend-dot.is-purple { background: #c084fc; box-shadow: 0 0 6px rgba(192, 132, 252, 0.85); }
.legend-dot.is-supernova { background: linear-gradient(135deg, #ff85b3, #ffd978); box-shadow: 0 0 8px rgba(255, 168, 194, 0.9); }
.legend-emoji { font-size: 11px; line-height: 1; }
.legend-temp-spectrum {
  gap: 5px;
}
.legend-temp-bar {
  width: 56px;
  height: 6px;
  border-radius: 999px;
  background: linear-gradient(90deg, #93C5FD 0%, #3B82F6 22%, #38BDF8 42%, #FDE68A 60%, #F59E0B 78%, #FF6B4A 100%);
  box-shadow: inset 0 0 0 0.5px rgba(255, 255, 255, 0.28);
}
.legend-text {
  font-size: 11px;
  color: rgba(226, 236, 255, 0.88);
  white-space: nowrap;
}

/* ═══ 视图二：星辰玻璃星域卡片总览（保留完整不变） ═══ */
.domains-shell {
  flex: 1;
  min-height: 0;
  width: 100%;
  max-width: 1220px;
  margin: 0 auto;
  padding: 16rpx 24rpx 0;
  display: flex;
  flex-direction: column;
}
.domains-scroll {
  flex: 1;
  min-height: 0;
  width: 100%;
}
.domains-list {
  display: flex;
  flex-direction: column;
  gap: 20rpx;
  padding: 4rpx 2rpx 140rpx;
}
.domain-card {
  position: relative;
  overflow: hidden;
  padding: 24rpx 24rpx 20rpx;
  border-radius: 28rpx;
  border: 1rpx solid rgba(168, 196, 240, 0.24);
  background:
    radial-gradient(ellipse 90% 65% at 12% 0%, var(--domain-nebula, rgba(96, 165, 250, 0.18)), transparent 65%),
    rgba(14, 24, 48, 0.86);
  color: #f0f6ff;
  box-shadow:
    0 16rpx 36rpx -18rpx rgba(4, 10, 26, 0.56),
    inset 0 1rpx 0 rgba(255, 255, 255, 0.16);
  content-visibility: auto;
  contain-intrinsic-size: 0 360px;
}
.domain-card.has-temp {
  border-color: var(--temp-border, rgba(168, 196, 240, 0.24));
}
.domain-card.temp-burning {
  border-color: var(--temp-border, rgba(255, 107, 74, 0.56));
  box-shadow:
    0 16rpx 36rpx -18rpx rgba(255, 107, 74, 0.34),
    inset 0 1rpx 0 rgba(255, 220, 172, 0.28);
}
.domain-card.temp-frozen {
  border-color: var(--temp-border, rgba(147, 197, 253, 0.62));
  box-shadow:
    0 16rpx 36rpx -18rpx rgba(59, 130, 246, 0.36),
    inset 0 1rpx 0 rgba(196, 226, 255, 0.30);
}
.domain-card.is-active {
  border-color: var(--domain-accent, #7dd3fc);
}
.domain-card-glow {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 4rpx;
  background: linear-gradient(90deg, transparent, var(--domain-accent, #7dd3fc), transparent);
  opacity: 0.9;
  pointer-events: none;
}
.domain-card-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16rpx;
}
.domain-card-title-block {
  flex: 1;
  min-width: 0;
}
.domain-card-kicker-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10rpx;
}
.domain-unit-tag {
  font-size: 19rpx;
  font-weight: 760;
  letter-spacing: 1.4rpx;
  color: var(--domain-accent, #7dd3fc);
}
.domain-temp-badge {
  display: inline-flex;
  align-items: center;
  gap: 4rpx;
  padding: 2rpx 12rpx;
  border-radius: 999rpx;
  border: 1rpx solid transparent;
  font-size: 19rpx;
  font-weight: 720;
  background: rgba(148, 163, 184, 0.18);
  color: rgba(214, 228, 252, 0.88);
  font-variant-numeric: tabular-nums;
}
.domain-temp-badge.temp-burning { background: rgba(249, 115, 22, 0.24); color: #fed7aa; }
.domain-temp-badge.temp-warm { background: rgba(234, 179, 8, 0.20); color: #fef08a; }
.domain-temp-badge.temp-cool { background: rgba(56, 189, 248, 0.22); color: #bae6fd; }
.domain-temp-badge.temp-frozen { background: rgba(96, 165, 250, 0.28); color: #dbeafe; }
.domain-card-title {
  margin-top: 6rpx;
  font-size: 34rpx;
  font-weight: 760;
  color: #f8fbff;
  line-height: 1.2;
}
.domain-card-sub {
  margin-top: 4rpx;
  font-size: 22rpx;
  color: rgba(190, 210, 244, 0.78);
}
.domain-card-stat {
  flex: 0 0 auto;
  text-align: right;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2rpx;
}
.domain-stat-pct {
  font-size: 34rpx;
  font-weight: 780;
  color: #f4f8ff;
  font-variant-numeric: tabular-nums;
  line-height: 1.1;
}
.domain-stat-words {
  font-size: 20rpx;
  color: rgba(188, 210, 244, 0.76);
  font-variant-numeric: tabular-nums;
}
.domain-progress-track {
  width: 100%;
  height: 8rpx;
  margin-top: 16rpx;
  border-radius: 999rpx;
  background: rgba(255, 255, 255, 0.12);
  overflow: hidden;
}
.domain-progress-fill {
  width: 100%;
  height: 100%;
  border-radius: 999rpx;
  transform-origin: left center;
  will-change: transform;
  transition: transform 280ms cubic-bezier(0.22, 1, 0.32, 1);
}
.domain-lessons-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14rpx;
  margin-top: 18rpx;
}
.lesson-tile {
  margin: 0;
  padding: 16rpx 16rpx 14rpx;
  border-radius: 20rpx;
  border: 1rpx solid rgba(184, 210, 255, 0.18);
  background: rgba(255, 255, 255, 0.06);
  color: #f0f6ff;
  display: flex;
  flex-direction: column;
  gap: 10rpx;
  text-align: left;
  transition: transform 140ms ease, opacity 160ms ease;
  -webkit-tap-highlight-color: transparent;
}
.lesson-tile::after { border: 0; }
.lesson-tile:active { transform: scale(0.97); }
.lesson-tile.temp-burning {
  border-color: rgba(251, 146, 60, 0.44);
  background: linear-gradient(150deg, rgba(249, 115, 22, 0.14), rgba(255, 255, 255, 0.05));
}
.lesson-tile.temp-frozen {
  border-color: rgba(96, 165, 250, 0.50);
  background: linear-gradient(150deg, rgba(59, 130, 246, 0.16), rgba(255, 255, 255, 0.05));
}
.lesson-tile.is-next {
  border-color: rgba(125, 211, 252, 0.62);
}
.lesson-tile.is-selected {
  border-color: rgba(255, 255, 255, 0.86);
  background: rgba(255, 255, 255, 0.13);
}
.tile-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6rpx;
}
.tile-orb-wrap {
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
}
.tile-orb {
  width: 18rpx;
  height: 18rpx;
  border-radius: 50%;
  background: var(--star-color, #94a3b8);
  box-shadow: 0 0 10rpx var(--star-glow, rgba(148, 163, 184, 0.4));
}
.tile-code {
  font-size: 25rpx;
  font-weight: 780;
  color: #f6faff;
  line-height: 1;
}
.tile-temp-pill {
  display: inline-flex;
  align-items: center;
  gap: 5rpx;
  font-size: 18rpx;
  font-weight: 700;
  padding: 2rpx 9rpx;
  border-radius: 999rpx;
  border: 1rpx solid transparent;
  background: rgba(148, 163, 184, 0.16);
  color: rgba(210, 224, 248, 0.82);
  line-height: 1.2;
  font-variant-numeric: tabular-nums;
}
.temp-orb-dot {
  flex: 0 0 auto;
  width: 10rpx;
  height: 10rpx;
  border-radius: 50%;
}
.tile-temp-dot {
  flex: 0 0 auto;
  width: 8rpx;
  height: 8rpx;
  border-radius: 50%;
}
.tile-temp-pill.temp-burning { background: rgba(249, 115, 22, 0.24); color: #fed7aa; }
.tile-temp-pill.temp-warm { background: rgba(234, 179, 8, 0.20); color: #fef08a; }
.tile-temp-pill.temp-cool { background: rgba(56, 189, 248, 0.20); color: #bae6fd; }
.tile-temp-pill.temp-frozen { background: rgba(96, 165, 250, 0.28); color: #dbeafe; }
.tile-mid {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8rpx;
}
.tile-pct {
  font-size: 30rpx;
  font-weight: 760;
  color: #ffffff;
  font-variant-numeric: tabular-nums;
  line-height: 1;
}
.tile-words {
  font-size: 19rpx;
  color: rgba(188, 210, 244, 0.78);
  font-variant-numeric: tabular-nums;
}
.tile-mini-track {
  width: 100%;
  height: 6rpx;
  border-radius: 999rpx;
  background: rgba(255, 255, 255, 0.12);
  overflow: hidden;
}
.tile-mini-fill {
  width: 100%;
  height: 100%;
  border-radius: 999rpx;
  transform-origin: left center;
}
.tile-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6rpx;
}
.tile-rank-chip {
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  font-size: 18rpx;
  font-weight: 760;
  line-height: 1.3;
}
.tile-status-text {
  font-size: 19rpx;
  color: rgba(186, 206, 240, 0.72);
}
.tile-mistake-tag {
  font-size: 18rpx;
  font-weight: 720;
  color: #fda4af;
}
.domain-card-foot {
  margin-top: 16rpx;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
}
.domain-foot-info {
  font-size: 20rpx;
  color: rgba(190, 210, 244, 0.76);
}
.domain-locate-btn {
  margin: 0;
  padding: 8rpx 18rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(190, 218, 255, 0.28);
  background: rgba(255, 255, 255, 0.08);
  color: #e6f2ff;
  font-size: 20rpx;
  font-weight: 700;
  line-height: 1.2;
}
.domain-locate-btn::after { border: 0; }
.domain-locate-btn:active { transform: scale(0.95); }

/* ═══ 底部详情抽屉（双视图共用） ═══ */
.starmap-drawer-scrim {
  position: fixed;
  inset: 0;
  z-index: 30;
  background: rgba(2, 6, 16, 0.34);
}
.starmap-drawer-wrap {
  position: fixed;
  left: 14px;
  right: 14px;
  bottom: calc(14px + max(var(--inset-bottom, 0px), env(safe-area-inset-bottom, 0px)));
  z-index: 35;
  transform: translate3d(0, calc(100% + 40px), 0);
  opacity: 0;
  pointer-events: none;
  transition: transform 280ms cubic-bezier(0.22, 1, 0.32, 1), opacity 220ms ease;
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
  padding: 12px 18px 18px;
  border-radius: 26px;
  border: 1px solid rgba(202, 222, 255, 0.30);
  background: rgba(12, 22, 44, 0.90);
  color: #f2f6ff;
  box-shadow:
    0 24px 52px -14px rgba(2, 6, 18, 0.78),
    inset 0 1px 0 rgba(255, 255, 255, 0.22);
  -webkit-backdrop-filter: blur(var(--glass-blur-strong)) saturate(160%);
  backdrop-filter: blur(var(--glass-blur-strong)) saturate(160%);
}
.starmap-drawer.temp-burning { border-color: rgba(251, 146, 60, 0.56); }
.starmap-drawer.temp-frozen { border-color: rgba(96, 165, 250, 0.62); }
.drawer-handle {
  width: 38px;
  height: 4px;
  margin: 0 auto 12px;
  border-radius: 999px;
  background: rgba(204, 222, 255, 0.32);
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
.drawer-planet-emblem {
  flex: 0 0 auto;
  width: 48px;
  height: 48px;
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(200, 220, 255, 0.22);
  display: flex;
  align-items: center;
  justify-content: center;
}
.drawer-planet-emblem.temp-burning {
  border-color: rgba(251, 146, 60, 0.60);
  background: rgba(249, 115, 22, 0.14);
}
.drawer-planet-emblem.temp-frozen {
  border-color: rgba(96, 165, 250, 0.62);
  background: rgba(59, 130, 246, 0.16);
}
.emblem-sphere {
  position: relative;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  background: radial-gradient(circle at 30% 28%, #ffffff 0%, var(--star-color, #7dd3fc) 48%, #1e3a8a 100%);
  box-shadow: 0 0 14px var(--star-glow, rgba(125, 211, 252, 0.72));
}
.drawer-planet-emblem.tier-supernova .emblem-sphere {
  background: radial-gradient(circle at 32% 28%, #ffffff 0%, #ffe9b8 30%, #ff85b3 70%, #b91c5c 100%);
  box-shadow: 0 0 18px rgba(255, 168, 198, 0.92);
}
.emblem-specular {
  position: absolute;
  top: 4px;
  left: 5px;
  width: 8px;
  height: 5px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.62);
  transform: rotate(-28deg);
}
.drawer-title-copy { flex: 1; min-width: 0; }
.drawer-domain-line {
  font-size: 12px;
  color: rgba(186, 212, 250, 0.80);
  margin-bottom: 2px;
}
.drawer-title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 7px;
}
.drawer-title {
  font-size: 19px;
  font-weight: 760;
  color: #f6f9ff;
  line-height: 1.2;
}
.drawer-lesson-chip {
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.12);
  color: #cde0ff;
  font-size: 11px;
  font-weight: 740;
}
.drawer-rank-pill {
  padding: 2px 10px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 760;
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

.drawer-temp-banner {
  margin-top: 12px;
  padding: 9px 12px;
  border-radius: 14px;
  border: 1px solid rgba(182, 206, 245, 0.18);
  background: rgba(255, 255, 255, 0.06);
  display: flex;
  align-items: center;
  gap: 8px;
}
.drawer-temp-banner.temp-burning { border-color: rgba(251, 146, 60, 0.44); background: rgba(249, 115, 22, 0.16); }
.drawer-temp-banner.temp-warm { border-color: rgba(234, 179, 8, 0.36); background: rgba(234, 179, 8, 0.12); }
.drawer-temp-banner.temp-cool { border-color: rgba(56, 189, 248, 0.38); background: rgba(56, 189, 248, 0.14); }
.drawer-temp-banner.temp-frozen { border-color: rgba(96, 165, 250, 0.56); background: rgba(59, 130, 246, 0.20); }
.drawer-temp-dot {
  flex: 0 0 auto;
  width: 9px;
  height: 9px;
  border-radius: 50%;
}
.drawer-temp-text {
  flex: 1;
  min-width: 0;
  font-size: 12.5px;
  font-weight: 680;
  color: #edf4ff;
}
.drawer-temp-score {
  flex: 0 0 auto;
  font-size: 13px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}
.drawer-temp-status {
  flex: 0 0 auto;
  font-size: 11px;
  color: rgba(202, 222, 255, 0.84);
}
.drawer-metrics {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  margin-top: 10px;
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
.metric-label { font-size: 11px; color: rgba(190, 208, 240, 0.72); }
.metric-value { font-size: 16px; font-weight: 760; color: #f4f8ff; font-variant-numeric: tabular-nums; }
.drawer-metric.has-mistake { border-color: rgba(255, 112, 138, 0.36); background: rgba(255, 92, 122, 0.12); }
.drawer-metric.has-mistake .metric-value { color: #ff9cb0; }

.drawer-progress-wrap { margin-top: 12px; }
.drawer-progress-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
}
.progress-caption { font-size: 11px; color: rgba(196, 214, 244, 0.78); }
.progress-pct { font-size: 12px; font-weight: 740; color: #e4eeff; font-variant-numeric: tabular-nums; }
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
.drawer-progress-fill.tier-purple { background: linear-gradient(90deg, #7c8cff, #c084fc); }
.drawer-progress-fill.tier-supernova { background: linear-gradient(90deg, #ff7eb3, #ffd978); }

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
  font-weight: 740;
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
  .mode-switch-thumb,
  .starmap-drawer-wrap,
  .starmap-legend,
  .drawer-progress-fill,
  .domain-progress-fill,
  .starmap-unit-pill,
  .drawer-btn {
    transition: none;
  }
}
</style>

<style>
/* 全局主题 / 壁纸 / 玻璃关闭 / 平板宽屏覆盖：独立非 scoped 块并以 .starmap-page 限定作用域 */
html.has-photo .starmap-page {
  background: #040816;
}
html.glass-off .starmap-page .starmap-legend {
  background: #101e3a;
}
html.glass-off .starmap-page .starmap-drawer {
  background: #11203d;
  border-color: rgba(190, 214, 255, 0.28);
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
}

html.is-wide .starmap-page .domains-shell,
html.is-wide .starmap-page .starmap-header-inner {
  max-width: 1220px;
}
html.is-wide .starmap-page .domains-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 20rpx;
}
html.is-wide .starmap-page .starmap-drawer-wrap {
  left: 50%;
  right: auto;
  width: min(560px, calc(100% - 32px));
  transform: translate3d(-50%, calc(100% + 40px), 0);
}
html.is-wide .starmap-page .starmap-drawer-wrap.is-open {
  transform: translate3d(-50%, 0, 0);
}
</style>
