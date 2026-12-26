<template>
  <view class="page starmap-page">
    <view class="starmap-shell">
      <!-- 顶栏：返回 + 标题统计 + 双视图切换胶囊 -->
      <view class="top-bar starmap-topbar">
        <button class="icon-button starmap-back-btn" aria-label="返回" @click="goBack">
          <AppIcon name="back" :size="24" />
        </button>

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

      <!-- ════════════════════ 视图一：沉浸式深空交互星图 ════════════════════ -->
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
        <!-- 纯静态多层径向星云氛围（零 filter: blur） -->
        <view class="starmap-bg-nebula" aria-hidden="true" />
        <view class="starmap-bg-vignette" aria-hidden="true" />

        <!-- 唯一 GPU 合成变换画布：translate3d + scale -->
        <view
          class="starmap-canvas"
          :class="{ 'is-animating': isAnimating }"
          :style="canvasStyle"
        >
          <!-- 确定性三层深空繁星 SVG -->
          <svg
            class="starfield-svg"
            :width="mapWidth"
            :height="mapHeight"
            :viewBox="`0 0 ${mapWidth} ${mapHeight}`"
            aria-hidden="true"
          >
            <circle
              v-for="dot in starfield"
              :key="dot.id"
              :cx="dot.x"
              :cy="dot.y"
              :r="dot.r"
              :fill="dot.color"
              :opacity="dot.opacity"
              :class="dot.twinkle ? 'sf-twinkle' : undefined"
              :style="dot.twinkle ? { animationDelay: `${dot.delay}s` } : undefined"
            />
          </svg>

          <!-- 10 大专属星域光晕团（静态多段 radial-gradient，零模糊动画） -->
          <view
            v-for="cluster in starMap.clusters"
            :key="`nebula-${cluster.unitId}`"
            class="domain-nebula"
            :class="{
              'is-active': activeUnitId === cluster.unitId,
              'is-frozen': cluster.temp.level === 'frozen',
              'is-burning': cluster.temp.level === 'burning'
            }"
            :style="domainNebulaStyle(cluster)"
            aria-hidden="true"
          />

          <!-- 平滑贝塞尔弧形星轨 SVG -->
          <svg
            class="constellation-svg"
            :width="mapWidth"
            :height="mapHeight"
            :viewBox="`0 0 ${mapWidth} ${mapHeight}`"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="starmapLitTrail" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stop-color="#7dd3fc" stop-opacity="0.82" />
                <stop offset="50%" stop-color="#f5f9ff" stop-opacity="0.96" />
                <stop offset="100%" stop-color="#c4b5fd" stop-opacity="0.86" />
              </linearGradient>
            </defs>
            <!-- 柔光底轨（仅点亮轨迹显示） -->
            <path
              v-for="link in litLinks"
              :key="`glow-${link.id}`"
              :d="link.pathD"
              class="trail-glow-path"
              :class="{ 'is-bridge': link.interUnit }"
              :stroke="link.accentColor"
            />
            <!-- 主弧形星轨 -->
            <path
              v-for="link in starMap.links"
              :key="link.id"
              :d="link.pathD"
              class="trail-main-path"
              :class="{
                'is-lit': link.lit,
                'is-bridge': link.interUnit
              }"
              :stroke="link.lit ? (link.interUnit ? link.accentColor : 'url(#starmapLitTrail)') : undefined"
            />
          </svg>

          <!-- 10 大星域中文名牌 -->
          <view
            v-for="cluster in starMap.clusters"
            :key="`domain-label-${cluster.unitId}`"
            class="domain-label-anchor"
            :class="{
              'is-active': activeUnitId === cluster.unitId,
              'is-frozen': cluster.temp.level === 'frozen',
              'is-burning': cluster.temp.level === 'burning'
            }"
            :style="domainLabelStyle(cluster)"
            aria-hidden="true"
          >
            <view class="domain-banner">
              <view class="domain-banner-top">
                <text class="domain-banner-dot" :style="{ background: cluster.accentColor }" />
                <text class="domain-banner-title serif">{{ cluster.domainName }}</text>
                <text
                  v-if="cluster.temp.level !== 'unlearned'"
                  class="domain-banner-temp"
                  :class="`temp-${cluster.temp.level}`"
                >
                  {{ cluster.temp.icon }} {{ cluster.temp.label }}
                </text>
              </view>
              <view class="domain-banner-meta">
                <text>{{ cluster.subtitle }}</text>
                <text class="banner-sep">·</text>
                <text class="banner-num serif">{{ cluster.litCount }}/{{ cluster.totalCount }} 课</text>
              </view>
            </view>
          </view>

          <!-- 40 颗大体积发光天体星球节点（直径 62–78px） -->
          <button
            v-for="node in starMap.nodes"
            :key="node.lessonId"
            class="planet-node"
            :class="[
              `tier-${node.starTier}`,
              `status-${node.status}`,
              `temp-${node.temp.level}`,
              {
                'is-selected': selectedLessonId === node.lessonId,
                'is-next': node.lessonId === nextLessonId && node.status !== 'done'
              }
            ]"
            :style="planetNodeStyle(node)"
            :aria-label="nodeAriaLabel(node)"
            @click.stop="onNodeTap(node)"
          >
            <!-- 温度外环光晕（炽热流火环 / 冰封霜晶环） -->
            <view
              v-if="node.temp.level === 'burning' || node.temp.level === 'frozen'"
              class="planet-temp-halo"
              :class="`temp-${node.temp.level}`"
              aria-hidden="true"
            />
            <!-- 超新星轻盈双层氛围（纯 transform/opacity） -->
            <view v-if="node.starTier === 'supernova'" class="planet-supernova-aura" aria-hidden="true" />
            <!-- 推荐下一课信标虚线环 -->
            <view
              v-if="node.lessonId === nextLessonId && node.status !== 'done'"
              class="planet-next-ring"
              aria-hidden="true"
            />
            <!-- 选中高亮准星环 -->
            <view v-if="selectedLessonId === node.lessonId" class="planet-select-ring" aria-hidden="true" />

            <!-- 外圈圆形 SVG 进度光环 -->
            <svg
              class="planet-ring-svg"
              :width="planetDiameter(node)"
              :height="planetDiameter(node)"
              viewBox="0 0 80 80"
              aria-hidden="true"
            >
              <circle
                cx="40"
                cy="40"
                r="34"
                class="ring-track"
              />
              <circle
                cx="40"
                cy="40"
                r="34"
                class="ring-progress"
                :stroke="planetRingColor(node)"
                :stroke-dasharray="RING_CIRCUMFERENCE"
                :stroke-dashoffset="planetRingOffset(node)"
              />
            </svg>

            <!-- 紫星/超新星斜向星环装饰 -->
            <view
              v-if="node.starTier === 'supernova' || node.starTier === 'purple'"
              class="planet-saturn-ring"
              aria-hidden="true"
            />

            <!-- 立体高光星球核心 -->
            <view class="planet-sphere" aria-hidden="true">
              <view class="planet-specular" />
              <view v-if="node.status === 'unstarted'" class="planet-crater is-a" />
              <view v-if="node.status === 'unstarted'" class="planet-crater is-b" />
            </view>

            <!-- 超新星锐利星芒 -->
            <view v-if="node.starTier === 'supernova'" class="planet-flare is-h" aria-hidden="true" />
            <view v-if="node.starTier === 'supernova'" class="planet-flare is-v" aria-hidden="true" />

            <!-- 右上角错词微标 -->
            <view v-if="node.mistakeCount > 0" class="planet-mistake-badge" aria-hidden="true">
              <text class="planet-mistake-num">{{ node.mistakeCount > 9 ? '9+' : node.mistakeCount }}</text>
            </view>

            <!-- 正下方高对比度清晰胶囊标签 -->
            <view class="planet-caption" :class="`temp-${node.temp.level}`">
              <text class="planet-caption-code serif">{{ formatLessonCode(node.lessonId) }}</text>
              <text class="planet-caption-sub">{{ formatPlanetSubLabel(node) }}</text>
            </view>
          </button>
        </view>

        <!-- 右上角简洁缩放控制 -->
        <view class="starmap-zoom-controls" @click.stop @touchstart.stop @mousedown.stop>
          <button class="map-ctrl-btn" aria-label="放大星图" @click="zoomBy(1.28)">
            <text class="map-ctrl-glyph">+</text>
          </button>
          <button class="map-ctrl-btn" aria-label="缩小星图" @click="zoomBy(1 / 1.28)">
            <text class="map-ctrl-glyph">−</text>
          </button>
        </view>

        <!-- 右下角「聚焦当前 / 概览全景」一键切换按钮 -->
        <button
          class="map-overview-fab"
          :class="{ 'is-overview': isOverviewMode, 'is-shifted': !!selectedNode }"
          :aria-label="isOverviewMode ? '聚焦当前星域' : '概览全景'"
          @click.stop="toggleOverviewMode"
          @touchstart.stop
          @mousedown.stop
        >
          <AppIcon :name="isOverviewMode ? 'target' : 'reset'" :size="16" />
          <text class="map-overview-text">{{ isOverviewMode ? '聚焦当前' : '概览全景' }}</text>
        </button>

        <!-- 底部简洁星等/温度图例条（无选中抽屉时展示） -->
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
          <view class="legend-item">
            <text class="legend-emoji">🔥</text>
            <text class="legend-text">炽热</text>
          </view>
          <view class="legend-item">
            <text class="legend-emoji">🧊</text>
            <text class="legend-text">冰封</text>
          </view>
        </view>
      </view>

      <!-- ════════════════════ 视图二：星辰玻璃星域总览卡片 ════════════════════ -->
      <scroll-view
        v-show="viewMode === 'domains'"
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
              { 'is-active': activeUnitId === cluster.unitId }
            ]"
            :style="{ '--domain-accent': cluster.accentColor, '--domain-nebula': cluster.nebulaColor }"
          >
            <!-- 顶部星云装饰色条 -->
            <view class="domain-card-glow" aria-hidden="true" />

            <!-- 星域头部 -->
            <view class="domain-card-head">
              <view class="domain-card-title-block">
                <view class="domain-card-kicker-row">
                  <text class="domain-unit-tag serif">UNIT {{ String(cluster.unitId).padStart(2, '0') }}</text>
                  <view
                    class="domain-temp-badge"
                    :class="`temp-${cluster.temp.level}`"
                  >
                    <text>{{ cluster.temp.icon }}</text>
                    <text>{{ cluster.temp.shortText }}</text>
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

            <!-- 星域总进度条 -->
            <view class="domain-progress-track">
              <view
                class="domain-progress-fill"
                :style="{
                  transform: `scaleX(${Math.max(0, Math.min(1, cluster.progressRatio))})`,
                  background: `linear-gradient(90deg, ${cluster.accentColor}, #e2ecff)`
                }"
              />
            </view>

            <!-- 2×2 课次卡片网格 -->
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
                    'is-next': node.lessonId === nextLessonId && node.status !== 'done'
                  }
                ]"
                @click="openLessonDrawer(node)"
              >
                <view class="tile-top">
                  <view class="tile-orb-wrap">
                    <view class="tile-orb" :style="{ '--star-color': node.color, '--star-glow': node.glowColor }" />
                    <text class="tile-code serif">{{ formatLessonCode(node.lessonId) }}</text>
                  </view>
                  <text class="tile-temp-pill" :class="`temp-${node.temp.level}`">
                    {{ formatTileTempText(node) }}
                  </text>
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

            <!-- 星域底部快捷动作 -->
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

      <!-- ════════════════════ 底部星球详情抽屉（双视图共用） ════════════════════ -->
      <view
        v-if="selectedNode"
        class="starmap-drawer-scrim"
        aria-hidden="true"
        @click="closeDrawer"
      />
      <view
        class="starmap-drawer-wrap"
        :class="{ 'is-open': !!selectedNode }"
        @click.stop
        @touchstart.stop
        @mousedown.stop
      >
        <view v-if="selectedNode" class="starmap-drawer" :class="`temp-${selectedNode.temp.level}`">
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

          <!-- 记忆温度高亮提示条 -->
          <view class="drawer-temp-banner" :class="`temp-${selectedNode.temp.level}`">
            <text class="drawer-temp-icon">{{ selectedNode.temp.icon }}</text>
            <text class="drawer-temp-text">{{ drawerTempMessage(selectedNode) }}</text>
            <text class="drawer-temp-status">{{ statusLabel(selectedNode) }}</text>
          </view>

          <!-- 核心指标胶囊 -->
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

          <!-- 双 CTA 按钮：刷这一课 & 听词电台 -->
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
  </view>
</template>

<script setup lang="ts">
import { computed, getCurrentInstance, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { onShow, onUnload } from '@dcloudio/uni-app';
import AppIcon from '@/components/AppIcon.vue';
import { useAiContextStore } from '@/stores/aiContext';
import { useProgressStore } from '@/stores/progress';
import { wordById } from '@/utils/wordLookup';
import {
  buildStarfield,
  buildStarMap,
  computeFocusTransform,
  pickFocusUnit,
  STAR_MAP_HEIGHT,
  STAR_MAP_WIDTH,
  type StarNode,
  type UnitCluster
} from '@/utils/starMap';

const MIN_SCALE = 0.24;
const MAX_SCALE = 2.0;
const TAP_SLOP_PX = 8;
const ANIMATE_MS = 320;
const RING_RADIUS = 34;
const RING_CIRCUMFERENCE = Number((2 * Math.PI * RING_RADIUS).toFixed(2));

const store = useProgressStore();
const aiContext = useAiContextStore();
const instance = getCurrentInstance();

if (!store.loaded) store.init();

const allWords = [...wordById.values()];
const starfield = buildStarfield(STAR_MAP_WIDTH, STAR_MAP_HEIGHT);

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
const litLinks = computed(() => starMap.value.links.filter((link) => link.lit));

/* ── 视图切换与选中状态 ──────────────────────────────── */
const viewMode = ref<'map' | 'domains'>('map');
const isOverviewMode = ref(false);
const selectedLessonId = ref<number | null>(null);
const activeUnitId = ref<number>(1);
const scrollTargetDomainId = ref<string>('');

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

watch([selectedLessonId, activeUnitId, viewMode, () => summary.value.litCount], syncAiContext);

function switchView(mode: 'map' | 'domains') {
  viewMode.value = mode;
  if (mode === 'map') {
    nextTick(() => {
      syncViewportSize(() => {
        if (!initializedCamera) {
          initializeCamera();
        } else {
          const clamped = clampPosition(tx.value, ty.value, scale.value);
          applyCamera(clamped.x, clamped.y, scale.value, false);
        }
      });
    });
  } else {
    scrollTargetDomainId.value = `domain-card-u${activeUnitId.value}`;
  }
}

/* ── 纯 GPU 视口变换状态 ──────────────────────────────── */
const vpWidth = ref(390);
const vpHeight = ref(600);
const tx = ref(0);
const ty = ref(0);
const scale = ref(0.86);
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
  const padX = Math.max(68, w * 0.28);
  const padY = Math.max(68, h * 0.28);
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
    }, ANIMATE_MS + 40);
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
  const marginY = 36;
  const sx = (w - marginX * 2) / mapWidth.value;
  const sy = (h - marginY * 2) / mapHeight.value;
  const fitScale = clampScale(Math.min(sx, sy));
  const nextTx = (w - mapWidth.value * fitScale) / 2;
  const nextTy = (h - mapHeight.value * fitScale) / 2;
  isOverviewMode.value = true;
  applyCamera(nextTx, nextTy, fitScale, animate);
}

function focusCluster(cluster: UnitCluster, animate = true, preferredScale?: number) {
  const w = vpWidth.value || 360;
  const h = vpHeight.value || 520;
  const result = computeFocusTransform(cluster, w, h, preferredScale);
  const clampedScale = clampScale(result.scale);
  const drawerOffset = selectedNode.value ? Math.min(180, h * 0.22) : 0;
  const nextTx = w / 2 - cluster.cx * clampedScale;
  const nextTy = (h - drawerOffset) / 2 - cluster.cy * clampedScale;
  activeUnitId.value = cluster.unitId;
  isOverviewMode.value = false;
  applyCamera(nextTx, nextTy, clampedScale, animate);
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
    syncViewportSize(() => {
      initializedCamera = true;
      focusCluster(cluster, true);
    });
  });
}

function toggleOverviewMode() {
  if (isOverviewMode.value) {
    const focusUnitId = activeUnitId.value || pickFocusUnit(starMap.value);
    const cluster = starMap.value.clusters.find((c) => c.unitId === focusUnitId) ?? starMap.value.clusters[0];
    if (cluster) focusCluster(cluster, true);
  } else {
    selectedLessonId.value = null;
    fitAll(true);
  }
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
  isOverviewMode.value = nextScale < 0.44;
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
  const targetUnit = pickFocusUnit(starMap.value);
  const cluster = starMap.value.clusters.find((c) => c.unitId === targetUnit) ?? starMap.value.clusters[0];
  if (cluster) {
    focusCluster(cluster, false);
  } else {
    fitAll(false);
  }
}

function onResize() {
  if (viewMode.value !== 'map') return;
  syncViewportSize(() => {
    if (isOverviewMode.value) {
      fitAll(false);
    } else {
      const clamped = clampPosition(tx.value, ty.value, scale.value);
      applyCamera(clamped.x, clamped.y, scale.value, false);
    }
  });
}

/* ── 触摸手势：单指顺滑拖拽 + 双指捏合缩放 ──────────────── */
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
    isOverviewMode.value = nextScale < 0.44;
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
  isOverviewMode.value = nextScale < 0.44;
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
  openLessonDrawer(node);
}

function openLessonDrawer(node: StarNode) {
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

/* ── 视觉与文案辅助 ──────────────────────────────────── */
function formatLessonCode(lessonId: number): string {
  return `L${String(lessonId).padStart(2, '0')}`;
}

function planetDiameter(node: StarNode): number {
  return node.radius * 2;
}

function planetRingOffset(node: StarNode): number {
  const clamped = Math.max(0, Math.min(1, node.progressRatio));
  return Number((RING_CIRCUMFERENCE * (1 - clamped)).toFixed(2));
}

function planetRingColor(node: StarNode): string {
  if (node.temp.level === 'burning') return '#fb923c';
  if (node.temp.level === 'frozen') return '#60a5fa';
  if (node.starTier === 'supernova') return '#ffd4a3';
  if (node.starTier === 'purple') return '#c084fc';
  if (node.starTier === 'blue') return '#60a5fa';
  if (node.starTier === 'glimmer') return '#7dd3fc';
  return 'rgba(148, 175, 224, 0.35)';
}

function formatPlanetSubLabel(node: StarNode): string {
  const pct = Math.round(node.progressRatio * 100);
  if (node.temp.needsThaw || node.temp.level === 'frozen') return '🧊 解冻';
  if (node.temp.level === 'burning') return `🔥 ${pct}%`;
  if (node.temp.level === 'cool') return `❄️ ${pct}%`;
  if (node.temp.level === 'warm') return `☀️ ${pct}%`;
  if (node.status === 'learning') return `${pct}%`;
  if (node.status === 'done') return '100%';
  return '未启';
}

function formatTileTempText(node: StarNode): string {
  if (node.temp.needsThaw || node.temp.level === 'frozen') {
    return node.temp.daysSince !== null ? `🧊 ${node.temp.daysSince}天` : '🧊 解冻';
  }
  if (node.temp.level === 'burning') return '🔥 炽热';
  if (node.temp.level === 'cool') return '❄️ 渐凉';
  if (node.temp.level === 'warm') return '☀️ 尚温';
  return '未点亮';
}

function clusterPillDotColor(cluster: UnitCluster): string {
  if (cluster.frozenCount > 0) return '#60a5fa';
  if (cluster.temp.level === 'burning') return '#fb923c';
  if (cluster.supernovaCount > 0) return '#ff99c2';
  if (cluster.litCount > 0) return cluster.accentColor;
  return 'rgba(148, 168, 198, 0.48)';
}

function domainNebulaStyle(cluster: UnitCluster): Record<string, string> {
  return {
    left: `${cluster.cx}px`,
    top: `${cluster.cy}px`,
    background: `radial-gradient(circle at 46% 46%, ${cluster.nebulaColor} 0%, ${cluster.nebulaSecondary} 42%, transparent 72%)`
  };
}

function domainLabelStyle(cluster: UnitCluster): Record<string, string> {
  const minNodeY = cluster.lessons.length
    ? Math.min(...cluster.lessons.map((n) => n.y))
    : cluster.cy - 60;
  return {
    left: `${cluster.cx}px`,
    top: `${Math.max(58, minNodeY - 82)}px`
  };
}

function planetNodeStyle(node: StarNode): Record<string, string> {
  const d = planetDiameter(node);
  return {
    left: `${node.x}px`,
    top: `${node.y}px`,
    width: `${d}px`,
    height: `${d}px`,
    '--star-color': node.color,
    '--star-glow': node.glowColor,
    '--accent-color': node.accentColor
  };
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
  if (node.temp.level === 'frozen' || node.temp.needsThaw) {
    return `${node.temp.shortText} · 建议立即解冻`;
  }
  if (node.temp.level === 'burning') {
    return `${node.temp.shortText} · 记忆正处于巅峰`;
  }
  if (node.temp.level === 'cool') {
    return `${node.temp.shortText} · 趁凉复习更稳固`;
  }
  if (node.temp.level === 'warm') {
    return `${node.temp.shortText} · 状态不错继续保持`;
  }
  return '尚未开启星轨 · 点亮第一颗星吧';
}

function nodeAriaLabel(node: StarNode): string {
  const rankPart = node.rank ? `，称号${node.rank.title}` : '';
  return `${node.name}，${statusLabel(node)}，${node.temp.shortText}，掌握 ${node.learned}/${node.total} 词${rankPart}`;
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
  syncAiContext();
});

onMounted(() => {
  syncAiContext();
  nextTick(() => {
    syncViewportSize(() => {
      initializeCamera();
    });
  });
  if (typeof window !== 'undefined') {
    window.addEventListener('resize', onResize);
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
  height: 100vh;
  height: 100dvh;
  min-height: 100vh;
  padding-bottom: calc(16rpx + max(var(--inset-bottom, 0px), env(safe-area-inset-bottom, 0px)));
  display: flex;
  flex-direction: column;
  overflow: hidden;
  overflow: clip;
}

.starmap-shell {
  width: 100%;
  max-width: 1220px;
  margin: 0 auto;
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 12rpx;
}

/* ── 顶栏 ── */
.starmap-topbar {
  flex: 0 0 auto;
  margin-bottom: 0;
  gap: 14rpx;
  align-items: center;
}
.starmap-back-btn {
  flex: 0 0 auto;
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
}
.starmap-percent-chip {
  height: 36rpx;
  padding: 0 12rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.starmap-percent-num {
  font-size: 20rpx;
  font-weight: 760;
  color: var(--accent-ink);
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
  color: var(--text-secondary);
}
.summary-dot { opacity: 0.52; }
.summary-supernova {
  color: #e2863b;
  font-weight: 700;
}
.summary-frozen {
  color: #3b82f6;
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
  border: 1rpx solid var(--line);
  background: var(--surface);
  display: grid;
  grid-template-columns: 1fr 1fr;
  align-items: center;
  -webkit-backdrop-filter: blur(var(--glass-blur));
  backdrop-filter: blur(var(--glass-blur));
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
  color: var(--text-secondary);
  font-size: 23rpx;
  font-weight: 720;
  line-height: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: color 180ms ease;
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
  padding: 2rpx 2rpx 6rpx;
}
.starmap-unit-pill {
  flex: 0 0 auto;
  height: 54rpx;
  margin: 0;
  padding: 0 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text);
  display: inline-flex;
  align-items: center;
  gap: 7rpx;
  transition: transform 140ms ease, background 180ms ease, border-color 180ms ease;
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
  border-color: rgba(96, 165, 250, 0.56);
}
.starmap-unit-pill.is-burning:not(.is-active) {
  border-color: rgba(251, 146, 60, 0.54);
}
.starmap-unit-pill.has-supernova:not(.is-active):not(.has-frozen) {
  border-color: rgba(255, 166, 198, 0.56);
}
.unit-pill-dot {
  width: 10rpx;
  height: 10rpx;
  border-radius: 50%;
  background: rgba(130, 148, 178, 0.45);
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
  opacity: 0.78;
  line-height: 1;
}
.unit-pill-count {
  font-size: 18rpx;
  opacity: 0.72;
  font-variant-numeric: tabular-nums;
  line-height: 1;
}

/* ════════════════════ 视图一：沉浸式深空星图 ════════════════════ */
.starmap-viewport {
  position: relative;
  flex: 1;
  min-height: 360px;
  border-radius: 32rpx;
  border: 1rpx solid rgba(154, 186, 238, 0.24);
  overflow: hidden;
  background:
    radial-gradient(ellipse 76% 58% at 18% 16%, rgba(62, 114, 232, 0.24), transparent 68%),
    radial-gradient(ellipse 64% 52% at 86% 24%, rgba(162, 86, 224, 0.20), transparent 70%),
    radial-gradient(ellipse 72% 54% at 48% 92%, rgba(44, 184, 212, 0.16), transparent 72%),
    linear-gradient(162deg, #050a18 0%, #0b142c 48%, #050915 100%);
  box-shadow:
    0 24rpx 54rpx -20rpx rgba(2, 6, 18, 0.68),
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

/* 纯静态多段径向星云背景（零 blur） */
.starmap-bg-nebula {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background:
    radial-gradient(circle at 22% 76%, rgba(255, 134, 182, 0.08), transparent 42%),
    radial-gradient(circle at 76% 64%, rgba(92, 178, 255, 0.10), transparent 44%),
    radial-gradient(circle at 52% 20%, rgba(255, 208, 132, 0.07), transparent 36%),
    radial-gradient(circle at 38% 44%, rgba(92, 232, 210, 0.06), transparent 38%);
}
.starmap-bg-vignette {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: radial-gradient(circle at 50% 50%, transparent 56%, rgba(2, 5, 14, 0.56) 100%);
}

/* 唯一合成变换画布 */
.starmap-canvas {
  position: absolute;
  left: 0;
  top: 0;
  transform-origin: 0 0;
  will-change: transform;
}
.starmap-canvas.is-animating {
  transition: transform 320ms cubic-bezier(0.22, 1, 0.32, 1);
}

/* 三层繁星 SVG */
.starfield-svg {
  position: absolute;
  left: 0;
  top: 0;
  pointer-events: none;
  z-index: 0;
}
.sf-twinkle {
  animation: sf-opacity-twinkle 4.2s ease-in-out infinite;
}
@keyframes sf-opacity-twinkle {
  0%, 100% { opacity: 0.24; }
  50% { opacity: 0.96; }
}

/* 星域星云光晕团（纯静态 radial-gradient，零模糊动画） */
.domain-nebula {
  position: absolute;
  width: 540px;
  height: 410px;
  border-radius: 50%;
  transform: translate3d(-50%, -50%, 0);
  pointer-events: none;
  z-index: 1;
  opacity: 0.72;
  transition: opacity 260ms ease;
}
.domain-nebula.is-active {
  opacity: 1;
}
.domain-nebula.is-frozen {
  box-shadow: inset 0 0 90px rgba(96, 165, 250, 0.14);
}
.domain-nebula.is-burning {
  box-shadow: inset 0 0 90px rgba(251, 146, 60, 0.14);
}

/* 贝塞尔弧形星轨 SVG */
.constellation-svg {
  position: absolute;
  left: 0;
  top: 0;
  pointer-events: none;
  overflow: visible;
  z-index: 2;
}
.trail-glow-path {
  fill: none;
  stroke-width: 9;
  stroke-linecap: round;
  opacity: 0.18;
}
.trail-glow-path.is-bridge {
  stroke-width: 6;
  opacity: 0.12;
}
.trail-main-path {
  fill: none;
  stroke: rgba(164, 196, 245, 0.28);
  stroke-width: 2.2;
  stroke-linecap: round;
  stroke-dasharray: 5 7;
}
.trail-main-path.is-bridge {
  stroke: rgba(164, 196, 245, 0.20);
  stroke-width: 1.8;
  stroke-dasharray: 7 10;
}
.trail-main-path.is-lit {
  stroke-width: 3.2;
  stroke-dasharray: none;
}
.trail-main-path.is-bridge.is-lit {
  stroke-width: 2.4;
  stroke-dasharray: 10 6;
  opacity: 0.78;
}

/* 星域名牌 */
.domain-label-anchor {
  position: absolute;
  transform: translate3d(-50%, -50%, 0);
  pointer-events: none;
  z-index: 3;
}
.domain-banner {
  padding: 6px 14px 7px;
  border-radius: 16px;
  border: 1px solid rgba(186, 212, 255, 0.22);
  background: rgba(8, 16, 36, 0.72);
  box-shadow: 0 8px 24px -8px rgba(0, 0, 0, 0.56);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  white-space: nowrap;
}
.domain-label-anchor.is-active .domain-banner {
  border-color: rgba(160, 216, 255, 0.58);
  background: rgba(14, 28, 58, 0.86);
}
.domain-label-anchor.is-frozen .domain-banner {
  border-color: rgba(96, 165, 250, 0.52);
}
.domain-label-anchor.is-burning .domain-banner {
  border-color: rgba(251, 146, 60, 0.52);
}
.domain-banner-top {
  display: inline-flex;
  align-items: center;
  gap: 7px;
}
.domain-banner-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}
.domain-banner-title {
  font-size: 16px;
  font-weight: 760;
  color: rgba(242, 248, 255, 0.96);
  letter-spacing: 0.5px;
}
.domain-banner-temp {
  font-size: 11px;
  font-weight: 720;
  padding: 1px 7px;
  border-radius: 999px;
}
.domain-banner-temp.temp-burning {
  background: rgba(249, 115, 22, 0.24);
  color: #fed7aa;
}
.domain-banner-temp.temp-warm {
  background: rgba(234, 179, 8, 0.20);
  color: #fef08a;
}
.domain-banner-temp.temp-cool {
  background: rgba(56, 189, 248, 0.20);
  color: #bae6fd;
}
.domain-banner-temp.temp-frozen {
  background: rgba(96, 165, 250, 0.26);
  color: #dbeafe;
}
.domain-banner-meta {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11.5px;
  color: rgba(188, 210, 244, 0.80);
}
.banner-sep { opacity: 0.45; }
.banner-num {
  font-variant-numeric: tabular-nums;
  color: rgba(224, 238, 255, 0.90);
}

/* ── 大体积发光天体星球节点（直径 62–78px） ── */
.planet-node {
  position: absolute;
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
  transform: translate3d(-50%, -50%, 0);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 5;
  cursor: pointer;
  overflow: visible;
  -webkit-tap-highlight-color: transparent;
}
.planet-node::after { border: 0; }
.planet-node:active .planet-sphere {
  transform: scale(0.90);
}
.planet-node.is-selected {
  z-index: 9;
}
.planet-node.tier-supernova {
  z-index: 7;
}

/* 进度光环 SVG */
.planet-ring-svg {
  position: absolute;
  inset: 0;
  transform: rotate(-90deg);
  pointer-events: none;
}
.ring-track {
  fill: none;
  stroke: rgba(200, 222, 255, 0.16);
  stroke-width: 3.4;
}
.ring-progress {
  fill: none;
  stroke-width: 4.2;
  stroke-linecap: round;
}

/* 温度外环（纯静态径向光环 + transform/opacity 呼吸） */
.planet-temp-halo {
  position: absolute;
  inset: -12px;
  border-radius: 50%;
  pointer-events: none;
}
.planet-temp-halo.temp-burning {
  background: radial-gradient(circle, rgba(251, 146, 60, 0.34) 0%, rgba(249, 115, 22, 0.18) 54%, transparent 74%);
  animation: temp-ring-breathe 2.4s ease-in-out infinite;
}
.planet-temp-halo.temp-frozen {
  border: 1.5px dashed rgba(147, 197, 253, 0.62);
  background: radial-gradient(circle, rgba(96, 165, 250, 0.24) 0%, rgba(147, 197, 253, 0.10) 58%, transparent 76%);
}
@keyframes temp-ring-breathe {
  0%, 100% { opacity: 0.64; transform: scale(0.96); }
  50% { opacity: 1; transform: scale(1.06); }
}

.planet-supernova-aura {
  position: absolute;
  inset: -22px;
  border-radius: 50%;
  pointer-events: none;
  background: radial-gradient(circle, rgba(255, 222, 162, 0.34) 0%, rgba(255, 118, 178, 0.18) 48%, transparent 72%);
  will-change: transform, opacity;
  animation: supernova-aura-breathe 2.9s ease-in-out infinite;
}
@keyframes supernova-aura-breathe {
  0%, 100% { opacity: 0.56; transform: scale(0.92); }
  50% { opacity: 0.94; transform: scale(1.10); }
}

.planet-next-ring {
  position: absolute;
  inset: -7px;
  border-radius: 50%;
  border: 1.8px dashed rgba(125, 211, 252, 0.80);
  pointer-events: none;
  animation: next-ring-pulse 2.2s ease-in-out infinite;
}
@keyframes next-ring-pulse {
  0%, 100% { opacity: 0.48; transform: scale(0.95); }
  50% { opacity: 1; transform: scale(1.07); }
}

.planet-select-ring {
  position: absolute;
  inset: -9px;
  border-radius: 50%;
  border: 2.5px solid rgba(255, 255, 255, 0.94);
  box-shadow: 0 0 18px rgba(255, 255, 255, 0.48);
  pointer-events: none;
}

/* 斜向行星光环（紫星 / 超新星专属） */
.planet-saturn-ring {
  position: absolute;
  width: 118%;
  height: 36%;
  border-radius: 50%;
  border: 2px solid rgba(255, 232, 198, 0.52);
  transform: rotate(-18deg);
  pointer-events: none;
}
.planet-node.tier-purple .planet-saturn-ring {
  border-color: rgba(216, 180, 254, 0.46);
}

/* 立体高光星球球体核心 */
.planet-sphere {
  position: relative;
  width: 66%;
  height: 66%;
  border-radius: 50%;
  overflow: hidden;
  pointer-events: none;
  transition: transform 140ms ease;
  box-shadow: inset -6px -7px 14px rgba(4, 9, 24, 0.62);
}
.planet-node.tier-dust .planet-sphere {
  background: radial-gradient(circle at 32% 28%, #9fb1cf 0%, #52627f 56%, #243047 100%);
  opacity: 0.84;
}
.planet-node.tier-glimmer .planet-sphere {
  background: radial-gradient(circle at 30% 26%, #e0f7ff 0%, #7dd3fc 38%, #2563eb 80%, #102a63 100%);
  box-shadow: 0 0 16px rgba(125, 211, 252, 0.55), inset -5px -6px 12px rgba(8, 22, 54, 0.56);
}
.planet-node.tier-blue .planet-sphere {
  background: radial-gradient(circle at 30% 26%, #e6f4ff 0%, #60a5fa 34%, #2563eb 74%, #11245b 100%);
  box-shadow: 0 0 20px rgba(96, 165, 250, 0.66), inset -6px -7px 14px rgba(6, 16, 48, 0.58);
}
.planet-node.tier-purple .planet-sphere {
  background: radial-gradient(circle at 30% 26%, #fff5ff 0%, #e9d5ff 24%, #a855f7 62%, #4c1d95 100%);
  box-shadow: 0 0 22px rgba(192, 132, 252, 0.72), inset -6px -7px 14px rgba(24, 8, 52, 0.56);
}
.planet-node.tier-supernova .planet-sphere {
  background: radial-gradient(circle at 32% 26%, #ffffff 0%, #fff0c2 28%, #ff85b3 64%, #c02660 100%);
  box-shadow:
    0 0 22px rgba(255, 216, 148, 0.88),
    0 0 34px rgba(255, 118, 174, 0.72),
    inset -5px -6px 12px rgba(84, 14, 46, 0.44);
}
.planet-node.temp-frozen .planet-sphere {
  box-shadow:
    0 0 20px rgba(96, 165, 250, 0.72),
    inset 0 0 10px rgba(219, 234, 254, 0.62);
}

.planet-specular {
  position: absolute;
  top: 14%;
  left: 18%;
  width: 34%;
  height: 22%;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.52);
  transform: rotate(-28deg);
}
.planet-crater {
  position: absolute;
  border-radius: 50%;
  background: rgba(16, 24, 42, 0.34);
}
.planet-crater.is-a {
  width: 18%;
  height: 18%;
  bottom: 22%;
  right: 22%;
}
.planet-crater.is-b {
  width: 11%;
  height: 11%;
  top: 44%;
  right: 16%;
}

/* 超新星十字芒 */
.planet-flare {
  position: absolute;
  pointer-events: none;
  border-radius: 999px;
}
.planet-flare.is-h {
  width: 108px;
  height: 2px;
  background: linear-gradient(90deg, transparent, rgba(255, 244, 206, 0.92), transparent);
}
.planet-flare.is-v {
  width: 2px;
  height: 108px;
  background: linear-gradient(180deg, transparent, rgba(255, 224, 238, 0.92), transparent);
}

/* 错词小角标 */
.planet-mistake-badge {
  position: absolute;
  top: -2px;
  right: -2px;
  min-width: 18px;
  height: 18px;
  padding: 0 4px;
  border-radius: 999px;
  background: #ef4444;
  border: 1.5px solid #081124;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
}
.planet-mistake-num {
  font-size: 10px;
  font-weight: 800;
  color: #fff;
  line-height: 1;
}

/* 星球正下方清晰高对比度胶囊标签 */
.planet-caption {
  position: absolute;
  top: calc(100% + 7px);
  left: 50%;
  transform: translate3d(-50%, 0, 0);
  padding: 3px 9px;
  border-radius: 999px;
  border: 1px solid rgba(190, 214, 255, 0.30);
  background: rgba(8, 15, 34, 0.88);
  box-shadow: 0 4px 12px rgba(2, 6, 18, 0.62);
  display: inline-flex;
  align-items: center;
  gap: 5px;
  white-space: nowrap;
  pointer-events: none;
}
.planet-caption.temp-burning {
  border-color: rgba(251, 146, 60, 0.64);
  background: rgba(42, 18, 6, 0.90);
}
.planet-caption.temp-frozen {
  border-color: rgba(96, 165, 250, 0.72);
  background: rgba(10, 28, 56, 0.92);
}
.planet-caption-code {
  font-size: 12px;
  font-weight: 800;
  color: #f4f8ff;
  letter-spacing: 0.3px;
  line-height: 1.1;
}
.planet-caption-sub {
  font-size: 11px;
  font-weight: 700;
  color: rgba(212, 228, 255, 0.90);
  line-height: 1.1;
}
.planet-caption.temp-burning .planet-caption-sub { color: #fed7aa; }
.planet-caption.temp-frozen .planet-caption-sub { color: #bae6fd; }

/* ── 悬浮控制按钮 ── */
.starmap-zoom-controls {
  position: absolute;
  top: 12px;
  right: 12px;
  z-index: 16;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.map-ctrl-btn {
  width: 38px;
  height: 38px;
  margin: 0;
  padding: 0;
  border-radius: 12px;
  border: 1px solid rgba(190, 214, 255, 0.28);
  background: rgba(11, 21, 44, 0.76);
  color: #eef4ff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  -webkit-backdrop-filter: blur(12px);
  backdrop-filter: blur(12px);
  transition: transform 120ms ease;
}
.map-ctrl-btn::after { border: 0; }
.map-ctrl-btn:active { transform: scale(0.92); }
.map-ctrl-glyph {
  font-size: 20px;
  font-weight: 600;
  line-height: 1;
}

/* 右下角「聚焦当前 / 概览全景」按钮 */
.map-overview-fab {
  position: absolute;
  right: 12px;
  bottom: 54px;
  z-index: 16;
  height: 38px;
  margin: 0;
  padding: 0 14px;
  border-radius: 999px;
  border: 1px solid rgba(176, 212, 255, 0.36);
  background: rgba(14, 28, 58, 0.84);
  color: #eef6ff;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  box-shadow: 0 10px 24px -10px rgba(0, 0, 0, 0.68);
  -webkit-backdrop-filter: blur(12px);
  backdrop-filter: blur(12px);
  transition: transform 180ms cubic-bezier(0.22, 1, 0.32, 1), opacity 180ms ease;
}
.map-overview-fab::after { border: 0; }
.map-overview-fab:active { transform: scale(0.94); }
.map-overview-fab.is-overview {
  background: var(--accent-gradient);
  border-color: transparent;
  color: var(--accent-contrast);
}
.map-overview-fab.is-shifted {
  opacity: 0;
  pointer-events: none;
  transform: translate3d(0, 12px, 0);
}
.map-overview-text {
  font-size: 12px;
  font-weight: 740;
  line-height: 1;
  white-space: nowrap;
}

/* 底部简洁图例条 */
.starmap-legend {
  position: absolute;
  left: 12px;
  bottom: 12px;
  z-index: 14;
  display: inline-flex;
  align-items: center;
  gap: 9px;
  padding: 7px 13px;
  border-radius: 999px;
  border: 1px solid rgba(182, 208, 255, 0.22);
  background: rgba(9, 17, 36, 0.78);
  -webkit-backdrop-filter: blur(10px);
  backdrop-filter: blur(10px);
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
.legend-text {
  font-size: 11px;
  color: rgba(226, 236, 255, 0.88);
  white-space: nowrap;
}

/* ════════════════════ 视图二：星辰玻璃星域卡片总览 ════════════════════ */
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
.domain-card.temp-burning {
  border-color: rgba(251, 146, 60, 0.56);
  box-shadow:
    0 16rpx 36rpx -18rpx rgba(249, 115, 22, 0.34),
    inset 0 1rpx 0 rgba(255, 220, 172, 0.28);
}
.domain-card.temp-frozen {
  border-color: rgba(96, 165, 250, 0.62);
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
  font-size: 19rpx;
  font-weight: 720;
  background: rgba(148, 163, 184, 0.18);
  color: rgba(214, 228, 252, 0.88);
}
.domain-temp-badge.temp-burning {
  background: rgba(249, 115, 22, 0.24);
  color: #fed7aa;
}
.domain-temp-badge.temp-warm {
  background: rgba(234, 179, 8, 0.20);
  color: #fef08a;
}
.domain-temp-badge.temp-cool {
  background: rgba(56, 189, 248, 0.22);
  color: #bae6fd;
}
.domain-temp-badge.temp-frozen {
  background: rgba(96, 165, 250, 0.28);
  color: #dbeafe;
}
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

/* 2×2 课次卡片网格 */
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
  transition: transform 140ms ease, background 160ms ease, border-color 160ms ease;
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
  font-size: 18rpx;
  font-weight: 700;
  padding: 2rpx 9rpx;
  border-radius: 999rpx;
  background: rgba(148, 163, 184, 0.16);
  color: rgba(210, 224, 248, 0.82);
  line-height: 1.2;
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

/* ════════════════════ 底部详情抽屉（双视图共用） ════════════════════ */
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
  background: rgba(12, 22, 44, 0.88);
  color: #f2f6ff;
  box-shadow:
    0 24px 52px -14px rgba(2, 6, 18, 0.78),
    inset 0 1px 0 rgba(255, 255, 255, 0.22);
  -webkit-backdrop-filter: blur(var(--glass-blur-strong)) saturate(160%);
  backdrop-filter: blur(var(--glass-blur-strong)) saturate(160%);
}
.starmap-drawer.temp-burning {
  border-color: rgba(251, 146, 60, 0.56);
}
.starmap-drawer.temp-frozen {
  border-color: rgba(96, 165, 250, 0.62);
}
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
.drawer-title-copy {
  flex: 1;
  min-width: 0;
}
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

/* 记忆温度提示条 */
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
.drawer-temp-banner.temp-burning {
  border-color: rgba(251, 146, 60, 0.44);
  background: rgba(249, 115, 22, 0.16);
}
.drawer-temp-banner.temp-warm {
  border-color: rgba(234, 179, 8, 0.36);
  background: rgba(234, 179, 8, 0.12);
}
.drawer-temp-banner.temp-cool {
  border-color: rgba(56, 189, 248, 0.38);
  background: rgba(56, 189, 248, 0.14);
}
.drawer-temp-banner.temp-frozen {
  border-color: rgba(96, 165, 250, 0.56);
  background: rgba(59, 130, 246, 0.20);
}
.drawer-temp-icon { font-size: 16px; line-height: 1; }
.drawer-temp-text {
  flex: 1;
  min-width: 0;
  font-size: 12.5px;
  font-weight: 680;
  color: #edf4ff;
}
.drawer-temp-status {
  flex: 0 0 auto;
  font-size: 11px;
  color: rgba(202, 222, 255, 0.84);
}

/* 指标行 */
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
.metric-label {
  font-size: 11px;
  color: rgba(190, 208, 240, 0.72);
}
.metric-value {
  font-size: 16px;
  font-weight: 760;
  color: #f4f8ff;
  font-variant-numeric: tabular-nums;
}
.drawer-metric.has-mistake {
  border-color: rgba(255, 112, 138, 0.36);
  background: rgba(255, 92, 122, 0.12);
}
.drawer-metric.has-mistake .metric-value {
  color: #ff9cb0;
}

/* 进度条 */
.drawer-progress-wrap { margin-top: 12px; }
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
  font-weight: 740;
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
  .sf-twinkle,
  .planet-temp-halo.temp-burning,
  .planet-supernova-aura,
  .planet-next-ring {
    animation: none;
  }
  .starmap-canvas.is-animating,
  .mode-switch-thumb,
  .starmap-drawer-wrap,
  .starmap-legend,
  .drawer-progress-fill,
  .domain-progress-fill,
  .starmap-unit-pill,
  .map-ctrl-btn,
  .map-overview-fab,
  .drawer-btn {
    transition: none;
  }
}
</style>

<style>
/* 全局主题 / 壁纸 / 玻璃关闭 / 平板宽屏覆盖：放独立非 scoped 块并以 .starmap-page 限定作用域 */
html[data-theme="dark"] .starmap-page .summary-supernova,
html.has-photo.photo-dark .starmap-page .summary-supernova {
  color: #ffb8cc;
}
html[data-theme="dark"] .starmap-page .summary-frozen,
html.has-photo.photo-dark .starmap-page .summary-frozen {
  color: #93c5fd;
}

html.has-photo .starmap-page .starmap-viewport {
  background:
    radial-gradient(ellipse 76% 58% at 18% 16%, rgba(62, 114, 232, 0.24), transparent 68%),
    radial-gradient(ellipse 64% 52% at 86% 24%, rgba(162, 86, 224, 0.20), transparent 70%),
    linear-gradient(162deg, rgba(6, 12, 28, 0.88) 0%, rgba(12, 22, 48, 0.84) 50%, rgba(5, 10, 22, 0.90) 100%);
}

html.glass-off .starmap-page .starmap-percent-chip,
html.glass-off .starmap-page .starmap-mode-switch,
html.glass-off .starmap-page .starmap-unit-pill:not(.is-active) {
  background: var(--surface);
  border-color: var(--line);
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
}
html.glass-off .starmap-page .map-ctrl-btn,
html.glass-off .starmap-page .map-overview-fab:not(.is-overview),
html.glass-off .starmap-page .starmap-legend {
  background: #101e3a;
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
}
html.glass-off .starmap-page .starmap-drawer {
  background: #11203d;
  border-color: rgba(190, 214, 255, 0.28);
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
}

html.is-wide .starmap-page .starmap-shell {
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
