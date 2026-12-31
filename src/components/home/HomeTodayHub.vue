<template>
  <view class="home-block home-block-today">
    <view class="section-head">
      <view class="section-title">今日学习</view>
      <view class="section-head-actions">
        <button
          v-if="visibleOrderKeys.length > 1"
          class="sort-toggle-pill"
          :class="{ 'is-active': sortMode }"
          :aria-pressed="sortMode"
          :aria-label="sortMode ? '完成排序' : '排序今日学习卡片'"
          @click="toggleSortMode"
        >
          <text class="sort-toggle-icon" aria-hidden="true">{{ sortMode ? '✓' : '⇅' }}</text>
          <text class="sort-toggle-text">{{ sortMode ? '完成' : '排序' }}</text>
        </button>
        <button class="report-pill" aria-label="查看今日战报" @click="emit('open-report')">
          <AppIcon name="sparkles" :size="15" />
          <text class="report-pill-text">今日战报</text>
        </button>
      </view>
    </view>

    <view v-if="sortMode" class="sort-mode-tip">
      <text class="sort-mode-tip-text">按住右侧把手或长按任意卡片上下拖动 · 松手自动保存</text>
    </view>

    <view
      v-if="visibleOrderKeys.length > 0"
      ref="listRef"
      class="today-sort-list"
      :class="{
        'is-sort-mode': sortMode,
        'is-dragging-list': draggingKey !== null || settlingKey !== null,
        'has-reordered': hasReordered
      }"
      @contextmenu.prevent
    >
      <view
        v-for="(key, index) in visibleOrderKeys"
        :key="key"
        class="today-sort-item"
        :data-entry-key="key"
        :class="{
          'is-dragging': draggingKey === key,
          'is-settling': settlingKey === key,
          'is-shifting': (draggingKey !== null || settlingKey !== null) && draggingKey !== key && settlingKey !== key && !suppressTransition
        }"
        :style="itemMotionStyle(key, index)"
        @touchstart="onItemTouchStart(key, index, $event)"
      >
        <!-- 基础 5 项入口：今日复习 / 学新词 / 看单词 / 错题本 / 快速测验 -->
        <button
          v-if="basicEntryMap[key]"
          class="entry glass-card fade-up"
          :class="[
            `action-${key}`,
            key === 'new' && nextLessonTemp && nextLessonTemp.level !== 'unlearned'
              ? ['has-temp', `is-temp-${nextLessonTemp.level}`]
              : ''
          ]"
          :style="key === 'new' && nextLessonTemp ? tempCardStyle(nextLessonTemp) : undefined"
          @click="handleCardAction(() => emit('open-entry', key))"
        >
          <view class="entry-icon" :class="key"><AppIcon :name="basicEntryMap[key]!.icon" :size="26" /></view>
          <view class="entry-copy">
            <view class="entry-title-row">
              <text class="entry-title">{{ basicEntryMap[key]!.title }}</text>
              <text
                v-if="key === 'new' && nextLessonTemp && nextLessonTemp.level !== 'unlearned'"
                class="entry-temp-pill"
                :class="`is-${nextLessonTemp.level}`"
                :style="tempBadgeStyle(nextLessonTemp)"
              >{{ nextLessonTemp.icon }} {{ nextLessonTemp.score }}° {{ nextLessonTemp.label }}</text>
            </view>
            <view class="entry-description">{{ basicEntryMap[key]!.description }}</view>
          </view>
          <view v-if="basicEntryMap[key]!.badge !== undefined && !sortMode" class="entry-badge">{{ basicEntryMap[key]!.badge }}</view>
          <view
            v-if="sortMode"
            class="today-drag-handle"
            data-no-bounce
            data-drag-handle
            aria-label="拖动排序"
            @touchstart.stop="onHandleTouchStart(key, index, $event)"
            @mousedown.stop.prevent="onHandleMouseDown(key, index, $event)"
            @click.stop
          >
            <view class="today-drag-dots" aria-hidden="true">
              <text class="today-drag-dot" /><text class="today-drag-dot" />
              <text class="today-drag-dot" /><text class="today-drag-dot" />
              <text class="today-drag-dot" /><text class="today-drag-dot" />
            </view>
          </view>
          <text v-else class="entry-arrow">›</text>
        </button>

        <!-- 扩展生词库 -->
        <view
          v-else-if="key === 'customLexicon'"
          class="custom-lexicon-banner glass-card fade-up"
          role="button"
          @click="handleCardAction(() => emit('open-custom-words'))"
        >
          <view class="custom-banner-icon"><AppIcon name="book" :size="24" /></view>
          <view class="custom-banner-copy">
            <view class="custom-banner-title">
              <text>扩展生词库</text>
              <text class="custom-banner-total serif">{{ customWordsCount }} 词</text>
            </view>
            <view class="custom-banner-sub">
              <text class="custom-tier-chip is-tier-extended">扩展词 {{ extendedWordsCount }}</text>
              <text class="custom-tier-chip is-tier-beyond">超纲词 {{ beyondWordsCount }}</text>
              <text class="custom-banner-note">独立存放 · 不占 2192 进度</text>
            </view>
          </view>
          <view class="custom-banner-actions">
            <button
              v-if="customWordsCount > 0 && !sortMode"
              class="custom-banner-study"
              aria-label="刷扩展生词"
              @touchstart.stop
              @click.stop="handleCardAction(() => emit('start-custom-practice'))"
            >刷词</button>
            <view
              v-if="sortMode"
              class="today-drag-handle"
              data-no-bounce
              data-drag-handle
              aria-label="拖动排序"
              @touchstart.stop="onHandleTouchStart(key, index, $event)"
              @mousedown.stop.prevent="onHandleMouseDown(key, index, $event)"
              @click.stop
            >
              <view class="today-drag-dots" aria-hidden="true">
                <text class="today-drag-dot" /><text class="today-drag-dot" />
                <text class="today-drag-dot" /><text class="today-drag-dot" />
                <text class="today-drag-dot" /><text class="today-drag-dot" />
              </view>
            </view>
            <text v-else class="entry-arrow custom-banner-arrow">›</text>
          </view>
        </view>

        <!-- 熟词僻义攻坚 -->
        <button
          v-else-if="key === 'rareMeanings'"
          class="rare-banner glass-card fade-up"
          @click="handleCardAction(() => emit('open-rare-practice'))"
        >
          <view class="rare-banner-icon"><AppIcon name="sparkles" :size="24" /></view>
          <view class="rare-banner-copy">
            <view class="rare-banner-title">
              <text>熟词僻义攻坚</text>
              <text class="rare-banner-badge">{{ rareCount }} 词 · 真题高频</text>
            </view>
            <view class="rare-banner-sub">集中攻克阅读里最容易“认识却译错”的熟词生义与避坑提示</view>
          </view>
          <view
            v-if="sortMode"
            class="today-drag-handle"
            data-no-bounce
            data-drag-handle
            aria-label="拖动排序"
            @touchstart.stop="onHandleTouchStart(key, index, $event)"
            @mousedown.stop.prevent="onHandleMouseDown(key, index, $event)"
            @click.stop
          >
            <view class="today-drag-dots" aria-hidden="true">
              <text class="today-drag-dot" /><text class="today-drag-dot" />
              <text class="today-drag-dot" /><text class="today-drag-dot" />
              <text class="today-drag-dot" /><text class="today-drag-dot" />
            </view>
          </view>
          <text v-else class="entry-arrow rare-banner-arrow">›</text>
        </button>

        <!-- 听词电台 -->
        <button
          v-else-if="key === 'radio'"
          class="radio-entry glass-card fade-up"
          aria-label="打开听词电台，躺平磨耳朵"
          @click="handleCardAction(() => emit('open-radio'))"
        >
          <view class="radio-entry-icon">
            <AppIcon name="music" :size="24" />
          </view>
          <view class="radio-entry-copy">
            <view class="radio-entry-head">
              <text class="radio-entry-title">听词电台 · 躺平磨耳朵</text>
              <text class="radio-entry-tag">电台</text>
            </view>
            <view class="radio-entry-desc">自动朗读回想 · 闪避 BGM · 暗夜屏保</view>
          </view>
          <view
            v-if="sortMode"
            class="today-drag-handle"
            data-no-bounce
            data-drag-handle
            aria-label="拖动排序"
            @touchstart.stop="onHandleTouchStart(key, index, $event)"
            @mousedown.stop.prevent="onHandleMouseDown(key, index, $event)"
            @click.stop
          >
            <view class="today-drag-dots" aria-hidden="true">
              <text class="today-drag-dot" /><text class="today-drag-dot" />
              <text class="today-drag-dot" /><text class="today-drag-dot" />
              <text class="today-drag-dot" /><text class="today-drag-dot" />
            </view>
          </view>
          <text v-else class="entry-arrow radio-entry-arrow">›</text>
        </button>

        <!-- 浩瀚星河星图 -->
        <button
          v-else-if="key === 'starmap'"
          class="starmap-entry glass-card fade-up"
          :aria-label="`打开浩瀚星河星图，已点亮 ${starSummary.litCount} 共 ${starSummary.totalCount} 颗星`"
          @click="handleCardAction(() => emit('open-starmap'))"
        >
          <view class="starmap-entry-icon">
            <AppIcon name="sparkles" :size="24" />
          </view>
          <view class="starmap-entry-copy">
            <view class="starmap-entry-head">
              <text class="starmap-entry-title">浩瀚星河星图</text>
              <text class="starmap-entry-tag">{{ starSummary.overallPercent }}%</text>
            </view>
            <view class="starmap-entry-desc">已点亮 {{ starSummary.litCount }}/{{ starSummary.totalCount }} 颗星 · 超新星 {{ starSummary.supernovaCount }} 颗</view>
            <view class="starmap-entry-track" aria-hidden="true">
              <view class="starmap-entry-fill" :style="{ transform: `scaleX(${starProgressRatio})` }" />
            </view>
          </view>
          <view
            v-if="sortMode"
            class="today-drag-handle"
            data-no-bounce
            data-drag-handle
            aria-label="拖动排序"
            @touchstart.stop="onHandleTouchStart(key, index, $event)"
            @mousedown.stop.prevent="onHandleMouseDown(key, index, $event)"
            @click.stop
          >
            <view class="today-drag-dots" aria-hidden="true">
              <text class="today-drag-dot" /><text class="today-drag-dot" />
              <text class="today-drag-dot" /><text class="today-drag-dot" />
              <text class="today-drag-dot" /><text class="today-drag-dot" />
            </view>
          </view>
          <text v-else class="entry-arrow starmap-entry-arrow">›</text>
        </button>

        <!-- 考前保命急救包 -->
        <button
          v-else-if="key === 'emergency'"
          class="emergency-entry glass-card fade-up"
          aria-label="打开考前保命急救包"
          @click="handleCardAction(() => emit('open-emergency'))"
        >
          <view class="emergency-entry-icon">
            <AppIcon name="target" :size="24" />
          </view>
          <view class="emergency-entry-copy">
            <view class="emergency-entry-head">
              <text class="emergency-entry-title">考前保命急救包</text>
              <text class="emergency-entry-tag">急救</text>
            </view>
            <view class="emergency-entry-desc">多维紧迫度直击薄弱词 · 刷题/测验/电台</view>
          </view>
          <view
            v-if="sortMode"
            class="today-drag-handle"
            data-no-bounce
            data-drag-handle
            aria-label="拖动排序"
            @touchstart.stop="onHandleTouchStart(key, index, $event)"
            @mousedown.stop.prevent="onHandleMouseDown(key, index, $event)"
            @click.stop
          >
            <view class="today-drag-dots" aria-hidden="true">
              <text class="today-drag-dot" /><text class="today-drag-dot" />
              <text class="today-drag-dot" /><text class="today-drag-dot" />
              <text class="today-drag-dot" /><text class="today-drag-dot" />
            </view>
          </view>
          <text v-else class="entry-arrow emergency-entry-arrow">›</text>
        </button>

        <!-- 英语二真题工坊 -->
        <button
          v-else-if="key === 'exam'"
          class="exam-entry glass-card fade-up"
          aria-label="打开英语二真题工坊"
          @click="handleCardAction(() => emit('open-exam'))"
        >
          <view class="exam-entry-icon">
            <AppIcon name="book" :size="24" />
          </view>
          <view class="exam-entry-copy">
            <view class="exam-entry-head">
              <text class="exam-entry-title">英语二真题工坊</text>
              <text class="exam-entry-tag">{{ examTagText }}</text>
            </view>
            <view class="exam-entry-desc">{{ examDescText }}</view>
          </view>
          <view v-if="examTotalUnreadCount > 0 && !sortMode" class="exam-entry-badge is-unread">
            <text class="exam-unread-dot" aria-hidden="true" />
            <text>NEW</text>
          </view>
          <view v-else-if="examWrongCount > 0 && !sortMode" class="exam-entry-badge">{{ examWrongCount }}</view>
          <view
            v-if="sortMode"
            class="today-drag-handle"
            data-no-bounce
            data-drag-handle
            aria-label="拖动排序"
            @touchstart.stop="onHandleTouchStart(key, index, $event)"
            @mousedown.stop.prevent="onHandleMouseDown(key, index, $event)"
            @click.stop
          >
            <view class="today-drag-dots" aria-hidden="true">
              <text class="today-drag-dot" /><text class="today-drag-dot" />
              <text class="today-drag-dot" /><text class="today-drag-dot" />
              <text class="today-drag-dot" /><text class="today-drag-dot" />
            </view>
          </view>
          <text v-else class="entry-arrow exam-entry-arrow">›</text>
        </button>

        <!-- 魔性串词小剧场 -->
        <button
          v-else-if="key === 'storyTheater'"
          class="story-entry glass-card fade-up"
          aria-label="打开魔性串词小剧场"
          @click="handleCardAction(() => emit('open-story'))"
        >
          <view class="story-entry-icon">
            <AppIcon name="sparkles" :size="24" />
          </view>
          <view class="story-entry-copy">
            <view class="story-entry-head">
              <text class="story-entry-title">魔性串词小剧场</text>
              <text class="story-entry-tag">
                {{ storyRunning ? '创作中…' : storyWrongCount > 0 ? `可串 ${storyWrongCount} 错词` : '随机串记' }}
              </text>
            </view>
            <view class="story-entry-desc">把易错词编成上头短剧，点词查义点读</view>
          </view>
          <view
            v-if="sortMode"
            class="today-drag-handle"
            data-no-bounce
            data-drag-handle
            aria-label="拖动排序"
            @touchstart.stop="onHandleTouchStart(key, index, $event)"
            @mousedown.stop.prevent="onHandleMouseDown(key, index, $event)"
            @click.stop
          >
            <view class="today-drag-dots" aria-hidden="true">
              <text class="today-drag-dot" /><text class="today-drag-dot" />
              <text class="today-drag-dot" /><text class="today-drag-dot" />
              <text class="today-drag-dot" /><text class="today-drag-dot" />
            </view>
          </view>
          <text v-else class="entry-arrow story-entry-arrow">›</text>
        </button>
      </view>
    </view>

    <!-- 收藏夹 & AI 助记：底部轻量快捷条（始终固定） -->
    <view class="today-favorites-wrap">
      <button
        class="favorites-entry is-compact glass-card fade-up"
        :aria-label="`打开收藏夹与 AI 助记本，${favoriteCount} 词收藏，${aiNoteCount} 条助记`"
        @click="handleCardAction(() => emit('open-favorites'))"
      >
        <view class="favorites-entry-icon" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
            <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
          </svg>
        </view>
        <text class="favorites-entry-title">收藏夹 &amp; AI 助记</text>
        <text class="favorites-entry-meta">⭐ {{ favoriteCount }} · ✨ {{ aiNoteCount }}</text>
        <text class="entry-arrow favorites-entry-arrow">›</text>
      </button>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onUnmounted, ref, watch } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import type { MemoryTempInfo } from '@/utils/memoryTemp';
import type { HomeEntryKey, HomeEntryVisibility } from '@/utils/storage';
import {
  computeDragTargetIndex,
  computeSettleDeltaY,
  computeSiblingShiftY,
  reorderVisibleHomeEntries,
  resolveVisibleHomeEntryOrder,
  type DragItemRect
} from '@/utils/homeEntryOrder';
import { acquireScrollLock, releaseScrollLock } from '@/utils/scrollLock';
import { playTapFeedback } from '@/utils/feedback';

export interface HomeEntryCard {
  key: string;
  title: string;
  description: string;
  icon: string;
  badge?: number;
}

const props = defineProps<{
  entries: HomeEntryCard[];
  homeVis: HomeEntryVisibility;
  homeOrder: HomeEntryKey[];
  hapticEnabled: boolean;
  nextLessonTemp: MemoryTempInfo | null;
  customWordsCount: number;
  extendedWordsCount: number;
  beyondWordsCount: number;
  rareCount: number;
  starSummary: { overallPercent: number; litCount: number; totalCount: number; supernovaCount: number };
  starProgressRatio: number;
  examTagText: string;
  examDescText: string;
  examTotalUnreadCount: number;
  examWrongCount: number;
  storyRunning: boolean;
  storyWrongCount: number;
  favoriteCount: number;
  aiNoteCount: number;
}>();

const emit = defineEmits<{
  'open-report': [];
  'open-entry': [key: string];
  'open-custom-words': [];
  'start-custom-practice': [];
  'open-rare-practice': [];
  'open-radio': [];
  'open-starmap': [];
  'open-emergency': [];
  'open-exam': [];
  'open-story': [];
  'open-favorites': [];
  'reorder': [order: HomeEntryKey[]];
}>();

const DRAG_LOCK_ID = 'home-today-drag';
/** 长按触发阈值：340ms（位于 320–360ms 黄金手感区间） */
const LONG_PRESS_MS = 340;
/** 长按等待期内位移容差（严格小于 index.vue 的 AXIS_LOCK=10，确保竖滑/横滑零冲突） */
const PRESS_MOVE_SLOP = 8;
/** 松手落位过渡时长（仅 GPU transform） */
const SETTLE_MS = 180;
/** 拖拽贴近视口边缘时的温和自动滚动区 */
const AUTO_SCROLL_ZONE = 84;
const AUTO_SCROLL_MAX_STEP = 9;

const listRef = ref<unknown>(null);
const sortMode = ref(false);
const hasReordered = ref(false);

const draggingKey = ref<HomeEntryKey | null>(null);
const settlingKey = ref<HomeEntryKey | null>(null);
const dragIndex = ref(-1);
const targetIndex = ref(-1);
const dragDeltaY = ref(0);
const settleDeltaY = ref(0);
const dragSpan = ref(0);
const suppressTransition = ref(false);

let itemRects: DragItemRect[] = [];
let listDocTop = 0;
let listDocBottom = 0;
let pressTimer = 0;
let settleTimer = 0;
let autoScrollRaf = 0;
let pendingKey: HomeEntryKey | null = null;
let pendingIndex = -1;
let pressStartX = 0;
let pressStartY = 0;
let dragStartClientY = 0;
let dragStartScrollY = 0;
let lastClientY = 0;
let suppressClickUntil = 0;
let lastTouchTime = 0;
let pendingListenersOff: (() => void) | null = null;
let activeListenersOff: (() => void) | null = null;
let mouseListenersOff: (() => void) | null = null;

const basicEntryMap = computed<Partial<Record<HomeEntryKey, HomeEntryCard>>>(() => {
  const map: Partial<Record<HomeEntryKey, HomeEntryCard>> = {};
  for (const item of props.entries) {
    map[item.key as HomeEntryKey] = item;
  }
  return map;
});

const visibleOrderKeys = computed<HomeEntryKey[]>(() =>
  resolveVisibleHomeEntryOrder(props.homeOrder, props.homeVis)
);

watch(visibleOrderKeys, (list) => {
  if (list.length <= 1 && sortMode.value) {
    sortMode.value = false;
  }
});

function readScrollY(): number {
  if (typeof window === 'undefined') return 0;
  return Math.max(
    0,
    window.scrollY
      || (typeof document !== 'undefined'
        ? (document.documentElement?.scrollTop || document.body?.scrollTop || 0)
        : 0)
  );
}

function resolveListElement(): HTMLElement | null {
  const raw = listRef.value;
  if (!raw || typeof raw !== 'object') return null;
  if ('querySelectorAll' in raw) return raw as HTMLElement;
  const el = (raw as { $el?: unknown }).$el;
  if (el && typeof el === 'object' && 'querySelectorAll' in el) return el as HTMLElement;
  return null;
}

function triggerDragVibrate(): void {
  if (!props.hapticEnabled) return;
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(15);
    }
  } catch {
    // 优雅降级：不支持震动的环境静默忽略
  }
}

function toggleSortMode(): void {
  cancelDragImmediate();
  sortMode.value = !sortMode.value;
  if (props.hapticEnabled) void playTapFeedback();
}

function handleCardAction(action: () => void): void {
  if (sortMode.value) return;
  if (draggingKey.value !== null || settlingKey.value !== null) return;
  if (Date.now() < suppressClickUntil) return;
  action();
}

function clearPendingPress(): void {
  if (pressTimer) {
    window.clearTimeout(pressTimer);
    pressTimer = 0;
  }
  if (pendingListenersOff) {
    pendingListenersOff();
    pendingListenersOff = null;
  }
  pendingKey = null;
  pendingIndex = -1;
}

function stopAutoScroll(): void {
  if (autoScrollRaf && typeof window !== 'undefined') {
    window.cancelAnimationFrame(autoScrollRaf);
  }
  autoScrollRaf = 0;
}

function clearActiveListeners(): void {
  if (activeListenersOff) {
    activeListenersOff();
    activeListenersOff = null;
  }
  if (mouseListenersOff) {
    mouseListenersOff();
    mouseListenersOff = null;
  }
}

function snapshotLayout(): boolean {
  const listEl = resolveListElement();
  if (!listEl) return false;
  const nodes = Array.from(listEl.querySelectorAll<HTMLElement>('.today-sort-item'));
  if (nodes.length < 2) return false;
  const scrollY = readScrollY();
  itemRects = nodes.map((node) => {
    const r = node.getBoundingClientRect();
    return { top: r.top + scrollY, height: r.height };
  });
  const first = itemRects[0];
  const last = itemRects[itemRects.length - 1];
  listDocTop = first.top;
  listDocBottom = last.top + last.height;
  const gap = itemRects.length >= 2
    ? Math.max(0, itemRects[1].top - (itemRects[0].top + itemRects[0].height))
    : 0;
  const idx = dragIndex.value;
  dragSpan.value = (itemRects[idx]?.height ?? 0) + gap;
  return dragSpan.value > 0;
}

function updateDragPosition(clientY: number): void {
  if (draggingKey.value === null || dragIndex.value < 0) return;
  lastClientY = clientY;
  const rawDelta = (clientY - dragStartClientY) + (readScrollY() - dragStartScrollY);
  // 限位在「今日学习」列表边界上下各半张卡余量内，防拖飞出视野
  const cur = itemRects[dragIndex.value];
  const minDelta = cur ? (listDocTop - cur.top - 24) : rawDelta;
  const maxDelta = cur ? (listDocBottom - (cur.top + cur.height) + 24) : rawDelta;
  const clamped = Math.min(maxDelta, Math.max(minDelta, rawDelta));
  dragDeltaY.value = clamped;
  const nextTarget = computeDragTargetIndex(itemRects, dragIndex.value, clamped);
  if (nextTarget !== targetIndex.value) {
    targetIndex.value = nextTarget;
  }
}

function runAutoScrollLoop(): void {
  if (draggingKey.value === null || typeof window === 'undefined') {
    autoScrollRaf = 0;
    return;
  }
  const vh = window.innerHeight || 0;
  let step = 0;
  if (vh > AUTO_SCROLL_ZONE * 2) {
    if (lastClientY < AUTO_SCROLL_ZONE) {
      const ratio = Math.min(1, (AUTO_SCROLL_ZONE - lastClientY) / AUTO_SCROLL_ZONE);
      step = -Math.max(2, Math.round(ratio * AUTO_SCROLL_MAX_STEP));
    } else if (lastClientY > vh - AUTO_SCROLL_ZONE) {
      const ratio = Math.min(1, (lastClientY - (vh - AUTO_SCROLL_ZONE)) / AUTO_SCROLL_ZONE);
      step = Math.max(2, Math.round(ratio * AUTO_SCROLL_MAX_STEP));
    }
  }
  if (step !== 0) {
    const before = readScrollY();
    const minScroll = Math.max(0, listDocTop - 120);
    const maxDocScroll = Math.max(
      0,
      ((document.documentElement?.scrollHeight || document.body?.scrollHeight || 0) - vh)
    );
    const maxScroll = Math.min(maxDocScroll, Math.max(before, listDocBottom - vh + 140));
    const nextScroll = Math.min(maxScroll, Math.max(minScroll, before + step));
    if (Math.abs(nextScroll - before) >= 0.5) {
      window.scrollTo(0, nextScroll);
      updateDragPosition(lastClientY);
    }
  }
  autoScrollRaf = window.requestAnimationFrame(runAutoScrollLoop);
}

function startActiveDrag(key: HomeEntryKey, index: number, clientY: number, isMouse = false): void {
  if (visibleOrderKeys.value.length < 2) return;
  if (settleTimer) {
    window.clearTimeout(settleTimer);
    settleTimer = 0;
    settlingKey.value = null;
  }
  dragIndex.value = index;
  targetIndex.value = index;
  if (!snapshotLayout()) {
    dragIndex.value = -1;
    targetIndex.value = -1;
    return;
  }

  acquireScrollLock(DRAG_LOCK_ID);
  draggingKey.value = key;
  dragStartClientY = clientY;
  dragStartScrollY = readScrollY();
  lastClientY = clientY;
  dragDeltaY.value = 0;
  suppressTransition.value = false;
  suppressClickUntil = Date.now() + 600;
  triggerDragVibrate();

  if (typeof document !== 'undefined') {
    if (isMouse) {
      const onMouseMove = (ev: MouseEvent) => {
        ev.preventDefault();
        updateDragPosition(ev.clientY);
      };
      const onMouseUp = () => finishActiveDrag(false);
      document.addEventListener('mousemove', onMouseMove);
      document.addEventListener('mouseup', onMouseUp);
      window.addEventListener('blur', onMouseUp);
      mouseListenersOff = () => {
        document.removeEventListener('mousemove', onMouseMove);
        document.removeEventListener('mouseup', onMouseUp);
        window.removeEventListener('blur', onMouseUp);
      };
    } else {
      const onDocTouchMove = (ev: TouchEvent) => {
        if (draggingKey.value === null) return;
        const touch = ev.touches?.[0];
        if (!touch) return;
        if (ev.cancelable) ev.preventDefault();
        updateDragPosition(touch.clientY);
      };
      const onDocTouchEnd = (ev: TouchEvent) => {
        if (ev.touches && ev.touches.length > 0) return;
        finishActiveDrag(false);
      };
      const onDocTouchCancel = () => finishActiveDrag(true);
      const onWindowBlur = () => finishActiveDrag(true);
      document.addEventListener('touchmove', onDocTouchMove, { passive: false });
      document.addEventListener('touchend', onDocTouchEnd, { passive: true });
      document.addEventListener('touchcancel', onDocTouchCancel, { passive: true });
      window.addEventListener('blur', onWindowBlur);
      activeListenersOff = () => {
        document.removeEventListener('touchmove', onDocTouchMove);
        document.removeEventListener('touchend', onDocTouchEnd);
        document.removeEventListener('touchcancel', onDocTouchCancel);
        window.removeEventListener('blur', onWindowBlur);
      };
    }
  }

  stopAutoScroll();
  if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
    autoScrollRaf = window.requestAnimationFrame(runAutoScrollLoop);
  }
}

function finishActiveDrag(cancelled: boolean): void {
  clearPendingPress();
  stopAutoScroll();
  clearActiveListeners();
  releaseScrollLock(DRAG_LOCK_ID);

  const key = draggingKey.value;
  const from = dragIndex.value;
  const to = targetIndex.value;
  if (key === null) return;

  suppressClickUntil = Date.now() + 450;

  if (cancelled || from < 0) {
    draggingKey.value = null;
    settlingKey.value = null;
    dragIndex.value = -1;
    targetIndex.value = -1;
    dragDeltaY.value = 0;
    settleDeltaY.value = 0;
    itemRects = [];
    return;
  }

  const finalDelta = computeSettleDeltaY(itemRects, from, to);
  draggingKey.value = null;
  settlingKey.value = key;
  settleDeltaY.value = finalDelta;

  const currentVisible = [...visibleOrderKeys.value];
  const commit = () => {
    settleTimer = 0;
    suppressTransition.value = true;
    if (from !== to) {
      hasReordered.value = true;
      const nextOrder = reorderVisibleHomeEntries(props.homeOrder, currentVisible, from, to);
      emit('reorder', nextOrder);
    }
    settlingKey.value = null;
    dragIndex.value = -1;
    targetIndex.value = -1;
    dragDeltaY.value = 0;
    settleDeltaY.value = 0;
    itemRects = [];
    nextTick(() => {
      suppressTransition.value = false;
    });
  };

  if (typeof window !== 'undefined') {
    settleTimer = window.setTimeout(commit, SETTLE_MS);
  } else {
    commit();
  }
}

function cancelDragImmediate(): void {
  clearPendingPress();
  stopAutoScroll();
  clearActiveListeners();
  if (settleTimer) {
    window.clearTimeout(settleTimer);
    settleTimer = 0;
  }
  releaseScrollLock(DRAG_LOCK_ID);
  draggingKey.value = null;
  settlingKey.value = null;
  dragIndex.value = -1;
  targetIndex.value = -1;
  dragDeltaY.value = 0;
  settleDeltaY.value = 0;
  itemRects = [];
}

function onItemTouchStart(key: HomeEntryKey, index: number, event: TouchEvent): void {
  lastTouchTime = Date.now();
  if (visibleOrderKeys.value.length < 2) return;
  if (draggingKey.value !== null || settlingKey.value !== null) return;
  if (!event.touches || event.touches.length !== 1) return;

  const touch = event.touches[0];
  clearPendingPress();
  pendingKey = key;
  pendingIndex = index;
  pressStartX = touch.clientX;
  pressStartY = touch.clientY;

  if (typeof document !== 'undefined') {
    const onPendingMove = (ev: TouchEvent) => {
      if (pendingKey === null) return;
      if (!ev.touches || ev.touches.length !== 1) {
        clearPendingPress();
        return;
      }
      const p = ev.touches[0];
      const dx = p.clientX - pressStartX;
      const dy = p.clientY - pressStartY;
      // 未到长按阈值前的竖滑/横滑：立即取消长按计时器，100% 放行给页面滚动与 index.vue 横滑切 Tab
      if (Math.hypot(dx, dy) > PRESS_MOVE_SLOP) {
        clearPendingPress();
      }
    };
    const onPendingEnd = () => clearPendingPress();
    document.addEventListener('touchmove', onPendingMove, { passive: true });
    document.addEventListener('touchend', onPendingEnd, { passive: true });
    document.addEventListener('touchcancel', onPendingEnd, { passive: true });
    pendingListenersOff = () => {
      document.removeEventListener('touchmove', onPendingMove);
      document.removeEventListener('touchend', onPendingEnd);
      document.removeEventListener('touchcancel', onPendingEnd);
    };
  }

  pressTimer = window.setTimeout(() => {
    pressTimer = 0;
    const activeKey = pendingKey;
    const activeIdx = pendingIndex;
    const startY = pressStartY;
    clearPendingPress();
    if (activeKey === null || activeIdx < 0) return;
    startActiveDrag(activeKey, activeIdx, startY, false);
  }, LONG_PRESS_MS);
}

function onHandleTouchStart(key: HomeEntryKey, index: number, event: TouchEvent): void {
  lastTouchTime = Date.now();
  if (!sortMode.value || visibleOrderKeys.value.length < 2) return;
  if (draggingKey.value !== null || settlingKey.value !== null) return;
  if (!event.touches || event.touches.length !== 1) return;
  if (event.cancelable) event.preventDefault();
  clearPendingPress();
  startActiveDrag(key, index, event.touches[0].clientY, false);
}

function onHandleMouseDown(key: HomeEntryKey, index: number, event: MouseEvent): void {
  if (Date.now() - lastTouchTime < 600) return;
  if (!sortMode.value || visibleOrderKeys.value.length < 2) return;
  if (draggingKey.value !== null || settlingKey.value !== null) return;
  clearPendingPress();
  startActiveDrag(key, index, event.clientY, true);
}

function itemMotionStyle(key: HomeEntryKey, index: number): Record<string, string> | undefined {
  if (draggingKey.value === key) {
    return {
      transform: `translate3d(0, ${dragDeltaY.value.toFixed(1)}px, 0) scale(1.03)`
    };
  }
  if (settlingKey.value === key) {
    return {
      transform: `translate3d(0, ${settleDeltaY.value.toFixed(1)}px, 0) scale(1)`
    };
  }
  if ((draggingKey.value !== null || settlingKey.value !== null) && dragIndex.value >= 0) {
    const shift = computeSiblingShiftY(index, dragIndex.value, targetIndex.value, dragSpan.value);
    if (shift !== 0) {
      return {
        transform: `translate3d(0, ${shift.toFixed(1)}px, 0)`
      };
    }
    return { transform: 'translate3d(0, 0, 0)' };
  }
  return undefined;
}

onBeforeUnmount(() => {
  cancelDragImmediate();
});

onUnmounted(() => {
  cancelDragImmediate();
});

function tempCardStyle(temp: MemoryTempInfo): Record<string, string> | undefined {
  if (temp.level === 'unlearned') return undefined;
  return {
    '--temp-color': temp.color,
    '--temp-border': temp.borderColor,
    '--temp-bg': temp.bgColor,
    borderColor: temp.borderColor,
    backgroundImage: `linear-gradient(145deg, ${temp.bgColor}, transparent 68%)`
  };
}

function tempBadgeStyle(temp: MemoryTempInfo): Record<string, string> | undefined {
  if (temp.level === 'unlearned') return undefined;
  return {
    color: temp.color,
    backgroundColor: temp.bgColor,
    borderColor: temp.borderColor
  };
}
</script>

<style scoped>
.section-head { display: flex; align-items: center; justify-content: space-between; gap: 16rpx; margin: 38rpx 0 20rpx; }
.section-head .section-title { margin: 0; }
.section-head-actions { display: inline-flex; align-items: center; gap: 10rpx; flex: 0 0 auto; }

.sort-toggle-pill {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  gap: 6rpx;
  margin: 0;
  padding: 10rpx 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 21rpx;
  font-weight: 700;
  line-height: 1.25;
  transition: transform 120ms ease, opacity 160ms ease;
}
.sort-toggle-pill::after { border: 0; }
.sort-toggle-pill:active { transform: scale(.95); }
.sort-toggle-pill.is-active {
  border-color: rgba(var(--accent-rgb), 0.48);
  background: linear-gradient(135deg, rgba(var(--accent-rgb), 0.22), rgba(var(--accent-2-rgb), 0.16));
  color: var(--accent-ink);
}
.sort-toggle-icon { font-size: 20rpx; line-height: 1; }
.sort-toggle-text { line-height: 1.25; }

.sort-mode-tip {
  margin: -6rpx 0 14rpx;
  padding: 10rpx 18rpx;
  border-radius: 18rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.24);
  background: rgba(var(--accent-rgb), 0.09);
}
.sort-mode-tip-text {
  color: var(--accent-ink);
  font-size: 20rpx;
  font-weight: 640;
  line-height: 1.4;
}

.report-pill {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
  margin: 0;
  padding: 10rpx 20rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.34);
  background: linear-gradient(135deg, rgba(var(--accent-rgb), 0.16), rgba(var(--accent-2-rgb), 0.12));
  color: var(--accent-ink);
  font-size: 22rpx;
  font-weight: 720;
  line-height: 1.25;
  box-shadow: 0 6rpx 16rpx -8rpx var(--glow), inset 0 1rpx 0 var(--glass-sheen);
  transition: transform 120ms ease;
}
.report-pill::after { border: 0; }
.report-pill:active { transform: scale(.95); }
.report-pill-text { line-height: 1.25; }

.today-sort-list {
  display: flex;
  flex-direction: column;
  gap: 16rpx;
  position: relative;
}
.today-sort-item {
  position: relative;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  transform-origin: center center;
}
.today-sort-item.is-dragging {
  z-index: 30;
  will-change: transform;
  transition: none;
}
.today-sort-item.is-settling {
  z-index: 30;
  will-change: transform;
  transition: transform 180ms cubic-bezier(0.22, 1, 0.36, 1);
}
.today-sort-item.is-shifting {
  will-change: transform;
  transition: transform 200ms cubic-bezier(0.22, 1, 0.36, 1);
}
.today-sort-list.has-reordered .fade-up {
  animation: none;
}

.today-drag-handle {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 56rpx;
  height: 64rpx;
  margin-left: 10rpx;
  margin-right: -8rpx;
  border-radius: 16rpx;
  background: rgba(var(--accent-rgb), 0.10);
  border: 1rpx solid rgba(var(--accent-rgb), 0.22);
  touch-action: none;
  cursor: grab;
}
.today-drag-handle:active {
  cursor: grabbing;
}
.today-drag-dots {
  display: grid;
  grid-template-columns: repeat(2, 7rpx);
  gap: 6rpx 7rpx;
}
.today-drag-dot {
  width: 7rpx;
  height: 7rpx;
  border-radius: 50%;
  background: var(--accent-ink);
  opacity: 0.78;
}

.today-favorites-wrap {
  margin-top: 16rpx;
}

.entry { width: 100%; min-height: 128rpx; display: flex; align-items: center; margin: 0; padding: 22rpx 26rpx; text-align: left; transition: transform 120ms ease; }
.entry::after { border: 0; }
.entry:active { transform: scale(.98); }
.entry-icon { width: 76rpx; height: 76rpx; display: flex; align-items: center; justify-content: center; flex: 0 0 auto; border-radius: 22rpx; color: var(--accent-contrast); background: var(--accent-gradient); box-shadow: 6rpx 8rpx 16rpx var(--glow); }
.entry-copy { flex: 1; min-width: 0; margin-left: 22rpx; }
.entry-title-row { display: flex; align-items: center; flex-wrap: wrap; gap: 10rpx; }
.entry-title { font-size: 30rpx; font-weight: 720; }
.entry.has-temp { border-color: var(--temp-border, var(--line)); }
.entry-temp-pill {
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  border: 1rpx solid transparent;
  font-size: 18rpx;
  font-weight: 720;
  line-height: 1.3;
  font-variant-numeric: tabular-nums;
}
.entry-description { margin-top: 8rpx; color: var(--text-secondary); font-size: 22rpx; }
.entry-badge { min-width: 43rpx; height: 43rpx; line-height: 43rpx; padding: 0 10rpx; border-radius: 22rpx; background: var(--surface-strong); color: var(--accent-ink); text-align: center; font-size: 22rpx; font-weight: 750; }
.entry-arrow { margin-left: 16rpx; color: var(--text-secondary); font-size: 43rpx; }

.radio-entry {
  width: 100%;
  min-height: 118rpx;
  display: flex;
  align-items: center;
  margin: 0;
  padding: 20rpx 26rpx;
  text-align: left;
  border-color: rgba(var(--accent-rgb), .32);
  background:
    radial-gradient(110% 140% at 0% 0%, rgba(var(--accent-rgb), .18), transparent 58%),
    linear-gradient(135deg, rgba(var(--accent-2-rgb), .12), var(--surface) 64%);
  transition: transform 120ms ease;
}
.radio-entry::after { border: 0; }
.radio-entry:active { transform: scale(.98); }
.radio-entry-icon {
  width: 72rpx;
  height: 72rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  border-radius: 22rpx;
  color: var(--accent-contrast);
  background: linear-gradient(145deg, var(--accent-3), var(--accent));
  box-shadow: 6rpx 8rpx 16rpx var(--glow);
}
.radio-entry-copy { flex: 1; min-width: 0; margin-left: 22rpx; }
.radio-entry-head { display: flex; align-items: center; gap: 10rpx; min-width: 0; }
.radio-entry-title {
  min-width: 0;
  font-size: 29rpx;
  font-weight: 740;
  color: var(--text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.radio-entry-tag {
  flex: 0 0 auto;
  padding: 3rpx 11rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), .34);
  background: rgba(var(--accent-rgb), .14);
  color: var(--accent-ink);
  font-size: 18rpx;
  font-weight: 740;
  line-height: 1.25;
}
.radio-entry-desc { margin-top: 7rpx; color: var(--text-secondary); font-size: 21rpx; line-height: 1.35; }
.radio-entry-arrow { color: var(--accent-ink); }

.today-sort-item:nth-child(1) .glass-card { --fade-delay: 240ms; }
.today-sort-item:nth-child(2) .glass-card { --fade-delay: 270ms; }
.today-sort-item:nth-child(3) .glass-card { --fade-delay: 300ms; }
.today-sort-item:nth-child(4) .glass-card { --fade-delay: 330ms; }
.today-sort-item:nth-child(5) .glass-card { --fade-delay: 360ms; }
.today-sort-item:nth-child(6) .glass-card { --fade-delay: 385ms; }
.today-sort-item:nth-child(7) .glass-card { --fade-delay: 405ms; }
.today-sort-item:nth-child(8) .glass-card { --fade-delay: 420ms; }
.today-sort-item:nth-child(9) .glass-card { --fade-delay: 430ms; }
.today-sort-item:nth-child(10) .glass-card { --fade-delay: 440ms; }
.today-sort-item:nth-child(11) .glass-card { --fade-delay: 450ms; }
.today-sort-item:nth-child(12) .glass-card { --fade-delay: 460ms; }
.today-favorites-wrap .favorites-entry { --fade-delay: 470ms; }
</style>

<style>
.words-panel .radio-entry { box-sizing: border-box; }
.words-panel .today-sort-list.is-dragging-list .glass-card:active,
.words-panel .today-sort-list.is-sort-mode .glass-card:active {
  transform: none;
}
.words-panel .today-sort-item.is-dragging > .glass-card {
  box-shadow:
    0 24rpx 52rpx -12rpx rgba(15, 23, 42, 0.30),
    0 10rpx 24rpx -8rpx rgba(var(--accent-rgb), 0.30),
    inset 0 1rpx 0 var(--glass-sheen);
  border-color: rgba(var(--accent-rgb), 0.56);
}
html[data-theme="dark"] .words-panel .today-sort-item.is-dragging > .glass-card,
html.has-photo.photo-dark .words-panel .today-sort-item.is-dragging > .glass-card {
  box-shadow:
    0 26rpx 56rpx -10rpx rgba(0, 0, 0, 0.58),
    0 10rpx 26rpx -8rpx rgba(var(--accent-rgb), 0.42),
    inset 0 1rpx 0 var(--glass-sheen);
  border-color: rgba(var(--accent-rgb), 0.68);
}
html[data-theme="dark"] .words-panel .sort-toggle-pill,
html.has-photo.photo-dark .words-panel .sort-toggle-pill {
  background: rgba(255, 255, 255, 0.08);
  border-color: rgba(255, 255, 255, 0.16);
  color: var(--text-secondary);
}
html[data-theme="dark"] .words-panel .sort-toggle-pill.is-active,
html.has-photo.photo-dark .words-panel .sort-toggle-pill.is-active {
  border-color: rgba(var(--accent-rgb), 0.56);
  background: rgba(var(--accent-rgb), 0.24);
  color: var(--accent-ink);
}
html[data-theme="dark"] .words-panel .today-drag-handle,
html.has-photo.photo-dark .words-panel .today-drag-handle {
  background: rgba(var(--accent-rgb), 0.18);
  border-color: rgba(var(--accent-rgb), 0.34);
}
html.glass-off .words-panel .sort-toggle-pill {
  background: var(--surface-strong);
}
html.glass-off .words-panel .sort-mode-tip {
  background: var(--surface-strong);
  border-color: rgba(var(--accent-rgb), 0.34);
}

.words-panel .starmap-entry,
.words-panel .emergency-entry,
.words-panel .exam-entry,
.words-panel .favorites-entry {
  box-sizing: border-box;
  width: 100%;
  min-height: 118rpx;
  display: flex;
  align-items: center;
  margin: 0;
  padding: 20rpx 26rpx;
  text-align: left;
  transition: transform 120ms ease;
}
.words-panel .starmap-entry::after,
.words-panel .emergency-entry::after,
.words-panel .exam-entry::after,
.words-panel .favorites-entry::after { border: 0; }
.words-panel .starmap-entry:active,
.words-panel .emergency-entry:active,
.words-panel .exam-entry:active,
.words-panel .favorites-entry:active { transform: scale(.98); }
.words-panel .starmap-entry {
  border-color: rgba(126, 168, 255, .36);
  background:
    radial-gradient(110% 140% at 0% 0%, rgba(96, 140, 255, .20), transparent 58%),
    radial-gradient(90% 120% at 100% 100%, rgba(192, 132, 252, .16), transparent 62%),
    linear-gradient(135deg, rgba(16, 28, 60, .20), var(--surface) 66%);
}
.words-panel .emergency-entry {
  border-color: rgba(235, 112, 92, .34);
  background:
    radial-gradient(110% 140% at 0% 0%, rgba(240, 118, 92, .18), transparent 58%),
    linear-gradient(135deg, rgba(245, 164, 78, .12), var(--surface) 66%);
}
.words-panel .exam-entry {
  border-color: rgba(67, 182, 141, .34);
  background:
    radial-gradient(110% 140% at 0% 0%, rgba(67, 182, 141, .18), transparent 58%),
    radial-gradient(90% 120% at 100% 100%, rgba(var(--accent-rgb), .12), transparent 62%),
    linear-gradient(135deg, rgba(67, 182, 141, .08), var(--surface) 66%);
}
.words-panel .favorites-entry.is-compact {
  min-height: 76rpx;
  padding: 12rpx 22rpx;
  gap: 12rpx;
  border-radius: 20rpx;
  border-color: rgba(245, 158, 11, .28);
  background: linear-gradient(135deg, rgba(245, 158, 11, .10), var(--surface) 72%);
}
.words-panel .favorites-entry.is-compact .favorites-entry-icon {
  width: 44rpx;
  height: 44rpx;
  border-radius: 13rpx;
  box-shadow: 0 4rpx 10rpx rgba(245, 158, 11, .22);
}
.words-panel .favorites-entry.is-compact .favorites-entry-title {
  flex: 1;
  font-size: 24rpx;
  font-weight: 700;
}
.words-panel .favorites-entry-meta {
  flex: 0 0 auto;
  color: var(--text-secondary);
  font-size: 20rpx;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.words-panel .favorites-entry.is-compact .favorites-entry-arrow {
  margin-left: 4rpx;
  font-size: 32rpx;
}
.words-panel .starmap-entry-icon,
.words-panel .emergency-entry-icon,
.words-panel .exam-entry-icon,
.words-panel .favorites-entry-icon {
  width: 72rpx;
  height: 72rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  border-radius: 22rpx;
  color: #FFFFFF;
}
.words-panel .starmap-entry-icon {
  background: linear-gradient(145deg, #5B8CFF, #A855F7);
  box-shadow: 6rpx 8rpx 18rpx rgba(96, 140, 255, .34);
}
.words-panel .emergency-entry-icon {
  background: linear-gradient(145deg, #F06272, #EA9248);
  box-shadow: 6rpx 8rpx 18rpx rgba(236, 108, 104, .30);
}
.words-panel .exam-entry-icon {
  background: linear-gradient(145deg, #2FA37C, #4C9FD6);
  box-shadow: 6rpx 8rpx 18rpx rgba(47, 163, 124, .30);
}
.words-panel .favorites-entry-icon {
  background: linear-gradient(145deg, #F59E0B, #A855F7);
  box-shadow: 6rpx 8rpx 18rpx rgba(245, 158, 11, .30);
}
.words-panel .starmap-entry-copy,
.words-panel .emergency-entry-copy,
.words-panel .exam-entry-copy,
.words-panel .favorites-entry-copy {
  flex: 1;
  min-width: 0;
  margin-left: 22rpx;
}
.words-panel .starmap-entry-head,
.words-panel .emergency-entry-head,
.words-panel .exam-entry-head,
.words-panel .favorites-entry-head {
  display: flex;
  align-items: center;
  gap: 10rpx;
  min-width: 0;
}
.words-panel .starmap-entry-title,
.words-panel .emergency-entry-title,
.words-panel .exam-entry-title,
.words-panel .favorites-entry-title {
  min-width: 0;
  font-size: 29rpx;
  font-weight: 740;
  color: var(--text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.words-panel .starmap-entry-tag,
.words-panel .emergency-entry-tag,
.words-panel .exam-entry-tag,
.words-panel .favorites-entry-tag {
  flex: 0 0 auto;
  padding: 3rpx 11rpx;
  border-radius: 999rpx;
  font-size: 18rpx;
  font-weight: 740;
  line-height: 1.25;
}
.words-panel .starmap-entry-tag {
  border: 1rpx solid rgba(126, 168, 255, .42);
  background: rgba(96, 140, 255, .16);
  color: #4B74E6;
  font-variant-numeric: tabular-nums;
}
.words-panel .emergency-entry-tag {
  border: 1rpx solid rgba(235, 112, 92, .40);
  background: rgba(235, 112, 92, .14);
  color: #D14E5A;
}
.words-panel .exam-entry-tag {
  border: 1rpx solid rgba(47, 163, 124, .38);
  background: rgba(47, 163, 124, .14);
  color: #248462;
}
.words-panel .favorites-entry-tag {
  border: 1rpx solid rgba(245, 158, 11, .40);
  background: rgba(245, 158, 11, .14);
  color: #B45309;
}
.words-panel .exam-entry-badge,
.words-panel .favorites-entry-badge {
  flex: 0 0 auto;
  min-width: 40rpx;
  height: 40rpx;
  line-height: 40rpx;
  padding: 0 10rpx;
  border-radius: 999rpx;
  text-align: center;
  font-size: 20rpx;
  font-weight: 750;
  font-variant-numeric: tabular-nums;
}
.words-panel .exam-entry-badge { background: rgba(220, 113, 135, .16); color: #c84b66; }
.words-panel .exam-entry-badge.is-unread {
  display: inline-flex;
  align-items: center;
  gap: 6rpx;
  padding: 0 14rpx;
  background: linear-gradient(135deg, #f43f5e, #e11d48);
  color: #ffffff;
  font-size: 18rpx;
  font-weight: 800;
  letter-spacing: 0.6rpx;
  box-shadow: 0 6rpx 16rpx -4rpx rgba(225, 29, 72, .52);
}
.words-panel .exam-unread-dot { width: 10rpx; height: 10rpx; border-radius: 50%; background: #ffffff; flex: 0 0 auto; }
.words-panel .favorites-entry-badge { background: rgba(245, 158, 11, .16); color: #b45309; }
.words-panel .starmap-entry-desc,
.words-panel .emergency-entry-desc,
.words-panel .exam-entry-desc,
.words-panel .favorites-entry-desc { margin-top: 7rpx; color: var(--text-secondary); font-size: 21rpx; line-height: 1.35; }
.words-panel .starmap-entry-track { height: 7rpx; margin-top: 10rpx; border-radius: 999rpx; background: rgba(126, 168, 255, .18); overflow: hidden; }
.words-panel .starmap-entry-fill { width: 100%; height: 100%; border-radius: inherit; background: linear-gradient(90deg, #60A5FA, #C084FC, #FF9EC2); transform-origin: left center; transition: transform 420ms ease; }
.words-panel .starmap-entry-arrow { color: #5B8CFF; }
.words-panel .emergency-entry-arrow { color: #E25E66; }
.words-panel .exam-entry-arrow { color: #2FA37C; }
.words-panel .favorites-entry-arrow { color: #D97706; }

html[data-theme="dark"] .words-panel .starmap-entry,
html.has-photo.photo-dark .words-panel .starmap-entry {
  border-color: rgba(126, 168, 255, .34);
  background:
    radial-gradient(110% 140% at 0% 0%, rgba(96, 140, 255, .24), transparent 58%),
    radial-gradient(90% 120% at 100% 100%, rgba(192, 132, 252, .18), transparent 62%),
    linear-gradient(135deg, rgba(16, 28, 60, .46), var(--surface) 66%);
}
html[data-theme="dark"] .words-panel .exam-entry,
html.has-photo.photo-dark .words-panel .exam-entry {
  border-color: rgba(94, 214, 170, .34);
  background:
    radial-gradient(110% 140% at 0% 0%, rgba(67, 182, 141, .22), transparent 58%),
    radial-gradient(90% 120% at 100% 100%, rgba(var(--accent-rgb), .16), transparent 62%),
    linear-gradient(135deg, rgba(14, 42, 36, .42), var(--surface) 66%);
}
html[data-theme="dark"] .words-panel .favorites-entry,
html.has-photo.photo-dark .words-panel .favorites-entry {
  border-color: rgba(251, 191, 36, .34);
  background:
    radial-gradient(110% 140% at 0% 0%, rgba(245, 158, 11, .22), transparent 58%),
    radial-gradient(90% 120% at 100% 100%, rgba(168, 85, 247, .16), transparent 62%),
    linear-gradient(135deg, rgba(46, 28, 12, .44), var(--surface) 66%);
}
html[data-theme="dark"] .words-panel .starmap-entry-tag,
html.has-photo.photo-dark .words-panel .starmap-entry-tag { color: #A9D4FF; background: rgba(96, 140, 255, .22); }
html[data-theme="dark"] .words-panel .emergency-entry-tag,
html.has-photo.photo-dark .words-panel .emergency-entry-tag { color: #FFA69E; background: rgba(240, 118, 92, .20); }
html[data-theme="dark"] .words-panel .exam-entry-tag,
html.has-photo.photo-dark .words-panel .exam-entry-tag { color: #8EE8C6; background: rgba(67, 182, 141, .22); border-color: rgba(110, 224, 182, .42); }
html[data-theme="dark"] .words-panel .favorites-entry-tag,
html.has-photo.photo-dark .words-panel .favorites-entry-tag { color: #FCD34D; background: rgba(245, 158, 11, .22); border-color: rgba(251, 191, 36, .42); }
html[data-theme="dark"] .words-panel .exam-entry-badge,
html.has-photo.photo-dark .words-panel .exam-entry-badge { color: #FFADBD; background: rgba(220, 113, 135, .24); }
html[data-theme="dark"] .words-panel .exam-entry-badge.is-unread,
html.has-photo.photo-dark .words-panel .exam-entry-badge.is-unread { color: #ffffff; background: linear-gradient(135deg, #fb7185, #e11d48); }
html[data-theme="dark"] .words-panel .favorites-entry-badge,
html.has-photo.photo-dark .words-panel .favorites-entry-badge { color: #FDE68A; background: rgba(245, 158, 11, .24); }
html[data-theme="dark"] .words-panel .starmap-entry-arrow,
html.has-photo.photo-dark .words-panel .starmap-entry-arrow { color: #9CC5FF; }
html[data-theme="dark"] .words-panel .emergency-entry-arrow,
html.has-photo.photo-dark .words-panel .emergency-entry-arrow { color: #FF9C90; }
html[data-theme="dark"] .words-panel .exam-entry-arrow,
html.has-photo.photo-dark .words-panel .exam-entry-arrow { color: #7EE3BD; }
html[data-theme="dark"] .words-panel .favorites-entry-arrow,
html.has-photo.photo-dark .words-panel .favorites-entry-arrow { color: #FCD34D; }

html.glass-off .words-panel .radio-entry { background: var(--surface-strong); border-color: rgba(var(--accent-rgb), .36); }
html.glass-off .words-panel .starmap-entry { background: var(--surface-strong); border-color: rgba(126, 168, 255, .42); }
html.glass-off .words-panel .emergency-entry { background: var(--surface-strong); border-color: rgba(235, 112, 92, .40); }
html.glass-off .words-panel .exam-entry { background: var(--surface-strong); border-color: rgba(67, 182, 141, .40); }
html.glass-off .words-panel .favorites-entry { background: var(--surface-strong); border-color: rgba(245, 158, 11, .42); }

/* ── 首页「今日学习」4 张老功能卡片：彩色透明玻璃体系 ── */
.words-panel .entry.glass-card.action-review {
  border-color: rgba(14, 165, 233, .38);
  background:
    radial-gradient(110% 140% at 0% 0%, rgba(56, 189, 248, .22), transparent 58%),
    radial-gradient(90% 120% at 100% 100%, rgba(37, 99, 235, .14), transparent 62%),
    linear-gradient(135deg, rgba(14, 165, 233, .12), var(--surface) 66%);
  box-shadow: 10rpx 14rpx 34rpx var(--shadow-dark), 0 8rpx 22rpx -12rpx rgba(14, 165, 233, .30), inset 0 1rpx 0 var(--glass-sheen);
}
.words-panel .entry.action-review .entry-icon { color: #FFFFFF; background: linear-gradient(145deg, #38BDF8, #2563EB); box-shadow: 6rpx 8rpx 18rpx rgba(14, 165, 233, .34); }
.words-panel .entry.action-review .entry-badge { border: 1rpx solid rgba(14, 165, 233, .34); background: rgba(14, 165, 233, .15); color: #0369A1; }
.words-panel .entry.action-review .entry-arrow { color: #0284C7; }

.words-panel .entry.glass-card.action-words {
  border-color: rgba(6, 182, 212, .38);
  background:
    radial-gradient(110% 140% at 0% 0%, rgba(45, 212, 191, .20), transparent 58%),
    radial-gradient(90% 120% at 100% 100%, rgba(6, 182, 212, .14), transparent 62%),
    linear-gradient(135deg, rgba(6, 182, 212, .11), var(--surface) 66%);
  box-shadow: 10rpx 14rpx 34rpx var(--shadow-dark), 0 8rpx 22rpx -12rpx rgba(6, 182, 212, .28), inset 0 1rpx 0 var(--glass-sheen);
}
.words-panel .entry.action-words .entry-icon { color: #FFFFFF; background: linear-gradient(145deg, #2DD4BF, #06B6D4); box-shadow: 6rpx 8rpx 18rpx rgba(6, 182, 212, .32); }
.words-panel .entry.action-words .entry-arrow { color: #0891B2; }

.words-panel .entry.glass-card.action-mistakes {
  border-color: rgba(249, 115, 22, .38);
  background:
    radial-gradient(110% 140% at 0% 0%, rgba(249, 115, 22, .20), transparent 58%),
    radial-gradient(90% 120% at 100% 100%, rgba(234, 88, 12, .14), transparent 62%),
    linear-gradient(135deg, rgba(249, 115, 22, .11), var(--surface) 66%);
  box-shadow: 10rpx 14rpx 34rpx var(--shadow-dark), 0 8rpx 22rpx -12rpx rgba(249, 115, 22, .30), inset 0 1rpx 0 var(--glass-sheen);
}
.words-panel .entry.action-mistakes .entry-icon { color: #FFFFFF; background: linear-gradient(145deg, #FB923C, #EA580C); box-shadow: 6rpx 8rpx 18rpx rgba(249, 115, 22, .34); }
.words-panel .entry.action-mistakes .entry-badge { border: 1rpx solid rgba(249, 115, 22, .34); background: rgba(249, 115, 22, .15); color: #C2410C; }
.words-panel .entry.action-mistakes .entry-arrow { color: #EA580C; }

.words-panel .entry.glass-card.action-quiz {
  border-color: rgba(245, 158, 11, .38);
  background:
    radial-gradient(110% 140% at 0% 0%, rgba(251, 191, 36, .22), transparent 58%),
    radial-gradient(90% 120% at 100% 100%, rgba(217, 119, 6, .14), transparent 62%),
    linear-gradient(135deg, rgba(245, 158, 11, .11), var(--surface) 66%);
  box-shadow: 10rpx 14rpx 34rpx var(--shadow-dark), 0 8rpx 22rpx -12rpx rgba(245, 158, 11, .28), inset 0 1rpx 0 var(--glass-sheen);
}
.words-panel .entry.action-quiz .entry-icon { color: #FFFFFF; background: linear-gradient(145deg, #FBBF24, #D97706); box-shadow: 6rpx 8rpx 18rpx rgba(245, 158, 11, .34); }
.words-panel .entry.action-quiz .entry-arrow { color: #D97706; }

html[data-theme="dark"] .words-panel .entry.glass-card.action-review,
html.has-photo.photo-dark .words-panel .entry.glass-card.action-review {
  border-color: rgba(56, 189, 248, .38);
  background: radial-gradient(110% 140% at 0% 0%, rgba(56, 189, 248, .24), transparent 58%), radial-gradient(90% 120% at 100% 100%, rgba(37, 99, 235, .18), transparent 62%), linear-gradient(135deg, rgba(12, 42, 74, .46), var(--surface) 66%);
  box-shadow: 10rpx 14rpx 34rpx var(--shadow-dark), 0 8rpx 24rpx -12rpx rgba(56, 189, 248, .26), inset 0 1rpx 0 var(--glass-sheen);
}
html[data-theme="dark"] .words-panel .entry.glass-card.action-words,
html.has-photo.photo-dark .words-panel .entry.glass-card.action-words {
  border-color: rgba(45, 212, 191, .38);
  background: radial-gradient(110% 140% at 0% 0%, rgba(45, 212, 191, .22), transparent 58%), radial-gradient(90% 120% at 100% 100%, rgba(6, 182, 212, .18), transparent 62%), linear-gradient(135deg, rgba(10, 46, 54, .46), var(--surface) 66%);
  box-shadow: 10rpx 14rpx 34rpx var(--shadow-dark), 0 8rpx 24rpx -12rpx rgba(45, 212, 191, .24), inset 0 1rpx 0 var(--glass-sheen);
}
html[data-theme="dark"] .words-panel .entry.glass-card.action-mistakes,
html.has-photo.photo-dark .words-panel .entry.glass-card.action-mistakes {
  border-color: rgba(251, 146, 60, .38);
  background: radial-gradient(110% 140% at 0% 0%, rgba(249, 115, 22, .24), transparent 58%), radial-gradient(90% 120% at 100% 100%, rgba(234, 88, 12, .18), transparent 62%), linear-gradient(135deg, rgba(58, 24, 10, .46), var(--surface) 66%);
  box-shadow: 10rpx 14rpx 34rpx var(--shadow-dark), 0 8rpx 24rpx -12rpx rgba(251, 146, 60, .26), inset 0 1rpx 0 var(--glass-sheen);
}
html[data-theme="dark"] .words-panel .entry.glass-card.action-quiz,
html.has-photo.photo-dark .words-panel .entry.glass-card.action-quiz {
  border-color: rgba(251, 191, 36, .38);
  background: radial-gradient(110% 140% at 0% 0%, rgba(245, 158, 11, .24), transparent 58%), radial-gradient(90% 120% at 100% 100%, rgba(217, 119, 6, .18), transparent 62%), linear-gradient(135deg, rgba(52, 34, 8, .46), var(--surface) 66%);
  box-shadow: 10rpx 14rpx 34rpx var(--shadow-dark), 0 8rpx 24rpx -12rpx rgba(251, 191, 36, .24), inset 0 1rpx 0 var(--glass-sheen);
}
html[data-theme="dark"] .words-panel .entry.action-review .entry-badge,
html.has-photo.photo-dark .words-panel .entry.action-review .entry-badge { color: #7DD3FC; background: rgba(14, 165, 233, .24); border-color: rgba(56, 189, 248, .44); }
html[data-theme="dark"] .words-panel .entry.action-mistakes .entry-badge,
html.has-photo.photo-dark .words-panel .entry.action-mistakes .entry-badge { color: #FDBA74; background: rgba(249, 115, 22, .24); border-color: rgba(251, 146, 60, .44); }
html[data-theme="dark"] .words-panel .entry.action-review .entry-arrow,
html.has-photo.photo-dark .words-panel .entry.action-review .entry-arrow { color: #7DD3FC; }
html[data-theme="dark"] .words-panel .entry.action-words .entry-arrow,
html.has-photo.photo-dark .words-panel .entry.action-words .entry-arrow { color: #5EEAD4; }
html[data-theme="dark"] .words-panel .entry.action-mistakes .entry-arrow,
html.has-photo.photo-dark .words-panel .entry.action-mistakes .entry-arrow { color: #FDBA74; }
html[data-theme="dark"] .words-panel .entry.action-quiz .entry-arrow,
html.has-photo.photo-dark .words-panel .entry.action-quiz .entry-arrow { color: #FCD34D; }

html.glass-liquid .words-panel .entry.glass-card.action-review {
  border-color: rgba(56, 189, 248, .54);
  background: linear-gradient(135deg, rgba(255, 255, 255, .28), rgba(255, 255, 255, .04) 46%, rgba(56, 189, 248, .12)), radial-gradient(110% 140% at 0% 0%, rgba(56, 189, 248, .22), transparent 60%), linear-gradient(135deg, rgba(14, 165, 233, .12), var(--surface) 68%);
  box-shadow: 10rpx 14rpx 34rpx var(--shadow-dark), 0 8rpx 24rpx -12rpx rgba(14, 165, 233, .28), inset 0 1rpx 0 var(--glass-sheen), inset 0 -1rpx 0 rgba(56, 189, 248, .24);
}
html.glass-liquid .words-panel .entry.glass-card.action-words {
  border-color: rgba(45, 212, 191, .54);
  background: linear-gradient(135deg, rgba(255, 255, 255, .28), rgba(255, 255, 255, .04) 46%, rgba(45, 212, 191, .12)), radial-gradient(110% 140% at 0% 0%, rgba(45, 212, 191, .20), transparent 60%), linear-gradient(135deg, rgba(6, 182, 212, .11), var(--surface) 68%);
  box-shadow: 10rpx 14rpx 34rpx var(--shadow-dark), 0 8rpx 24rpx -12rpx rgba(6, 182, 212, .26), inset 0 1rpx 0 var(--glass-sheen), inset 0 -1rpx 0 rgba(45, 212, 191, .24);
}
html.glass-liquid .words-panel .entry.glass-card.action-mistakes {
  border-color: rgba(251, 146, 60, .54);
  background: linear-gradient(135deg, rgba(255, 255, 255, .28), rgba(255, 255, 255, .04) 46%, rgba(249, 115, 22, .12)), radial-gradient(110% 140% at 0% 0%, rgba(249, 115, 22, .20), transparent 60%), linear-gradient(135deg, rgba(249, 115, 22, .11), var(--surface) 68%);
  box-shadow: 10rpx 14rpx 34rpx var(--shadow-dark), 0 8rpx 24rpx -12rpx rgba(249, 115, 22, .28), inset 0 1rpx 0 var(--glass-sheen), inset 0 -1rpx 0 rgba(251, 146, 60, .24);
}
html.glass-liquid .words-panel .entry.glass-card.action-quiz {
  border-color: rgba(251, 191, 36, .56);
  background: linear-gradient(135deg, rgba(255, 255, 255, .28), rgba(255, 255, 255, .04) 46%, rgba(245, 158, 11, .12)), radial-gradient(110% 140% at 0% 0%, rgba(251, 191, 36, .22), transparent 60%), linear-gradient(135deg, rgba(245, 158, 11, .11), var(--surface) 68%);
  box-shadow: 10rpx 14rpx 34rpx var(--shadow-dark), 0 8rpx 24rpx -12rpx rgba(245, 158, 11, .28), inset 0 1rpx 0 var(--glass-sheen), inset 0 -1rpx 0 rgba(251, 191, 36, .24);
}
html.glass-liquid[data-theme="dark"] .words-panel .entry.glass-card.action-review,
html.glass-liquid.has-photo.photo-dark .words-panel .entry.glass-card.action-review {
  border-color: rgba(125, 211, 252, .44);
  background: linear-gradient(135deg, rgba(255, 255, 255, .14), rgba(255, 255, 255, .02) 46%, rgba(56, 189, 248, .10)), radial-gradient(110% 140% at 0% 0%, rgba(56, 189, 248, .22), transparent 60%), linear-gradient(135deg, rgba(12, 42, 74, .34), var(--surface) 68%);
}
html.glass-liquid[data-theme="dark"] .words-panel .entry.glass-card.action-words,
html.glass-liquid.has-photo.photo-dark .words-panel .entry.glass-card.action-words {
  border-color: rgba(94, 234, 212, .44);
  background: linear-gradient(135deg, rgba(255, 255, 255, .14), rgba(255, 255, 255, .02) 46%, rgba(45, 212, 191, .10)), radial-gradient(110% 140% at 0% 0%, rgba(45, 212, 191, .20), transparent 60%), linear-gradient(135deg, rgba(10, 46, 54, .34), var(--surface) 68%);
}
html.glass-liquid[data-theme="dark"] .words-panel .entry.glass-card.action-mistakes,
html.glass-liquid.has-photo.photo-dark .words-panel .entry.glass-card.action-mistakes {
  border-color: rgba(253, 186, 116, .44);
  background: linear-gradient(135deg, rgba(255, 255, 255, .14), rgba(255, 255, 255, .02) 46%, rgba(249, 115, 22, .10)), radial-gradient(110% 140% at 0% 0%, rgba(249, 115, 22, .22), transparent 60%), linear-gradient(135deg, rgba(58, 24, 10, .34), var(--surface) 68%);
}
html.glass-liquid[data-theme="dark"] .words-panel .entry.glass-card.action-quiz,
html.glass-liquid.has-photo.photo-dark .words-panel .entry.glass-card.action-quiz {
  border-color: rgba(252, 211, 77, .44);
  background: linear-gradient(135deg, rgba(255, 255, 255, .14), rgba(255, 255, 255, .02) 46%, rgba(245, 158, 11, .10)), radial-gradient(110% 140% at 0% 0%, rgba(245, 158, 11, .22), transparent 60%), linear-gradient(135deg, rgba(52, 34, 8, .34), var(--surface) 68%);
}

html.glass-off .words-panel .entry.glass-card.action-review,
html.glass-off[data-theme="dark"] .words-panel .entry.glass-card.action-review,
html.glass-off.has-photo.photo-dark .words-panel .entry.glass-card.action-review { background-color: var(--surface-strong); background-image: linear-gradient(135deg, rgba(14, 165, 233, .12), transparent 62%); border-color: rgba(14, 165, 233, .44); }
html.glass-off .words-panel .entry.glass-card.action-words,
html.glass-off[data-theme="dark"] .words-panel .entry.glass-card.action-words,
html.glass-off.has-photo.photo-dark .words-panel .entry.glass-card.action-words { background-color: var(--surface-strong); background-image: linear-gradient(135deg, rgba(6, 182, 212, .12), transparent 62%); border-color: rgba(6, 182, 212, .44); }
html.glass-off .words-panel .entry.glass-card.action-mistakes,
html.glass-off[data-theme="dark"] .words-panel .entry.glass-card.action-mistakes,
html.glass-off.has-photo.photo-dark .words-panel .entry.glass-card.action-mistakes { background-color: var(--surface-strong); background-image: linear-gradient(135deg, rgba(249, 115, 22, .12), transparent 62%); border-color: rgba(249, 115, 22, .44); }
html.glass-off .words-panel .entry.glass-card.action-quiz,
html.glass-off[data-theme="dark"] .words-panel .entry.glass-card.action-quiz,
html.glass-off.has-photo.photo-dark .words-panel .entry.glass-card.action-quiz { background-color: var(--surface-strong); background-image: linear-gradient(135deg, rgba(245, 158, 11, .12), transparent 62%); border-color: rgba(245, 158, 11, .44); }

/* ── 扩展生词库 & 熟词僻义攻坚卡片 ── */
.words-panel .custom-lexicon-banner {
  box-sizing: border-box;
  display: flex; align-items: center; gap: 20rpx; width: 100%; padding: 22rpx 24rpx; border-radius: 30rpx;
  border-color: rgba(99, 102, 241, .34);
  background-image: linear-gradient(135deg, rgba(99, 102, 241, .14), rgba(139, 92, 246, .06) 68%, transparent);
  transition: transform 140ms ease; cursor: pointer;
}
.words-panel .custom-lexicon-banner:active { transform: scale(.985); }
.words-panel .custom-banner-icon { flex: 0 0 auto; width: 72rpx; height: 72rpx; display: flex; align-items: center; justify-content: center; border-radius: 22rpx; background: linear-gradient(145deg, #6366f1, #8b5cf6); color: #ffffff; box-shadow: 6rpx 8rpx 18rpx rgba(99, 102, 241, .30); }
.words-panel .custom-banner-copy { flex: 1; min-width: 0; }
.words-panel .custom-banner-title { display: flex; align-items: center; flex-wrap: wrap; gap: 10rpx; font-size: 29rpx; font-weight: 740; color: var(--text); }
.words-panel .custom-banner-total { padding: 2rpx 12rpx; border-radius: 999rpx; background: rgba(99, 102, 241, .16); color: #4f46e5; font-size: 19rpx; font-weight: 760; }
.words-panel .custom-banner-sub { display: flex; align-items: center; flex-wrap: wrap; gap: 8rpx; margin-top: 8rpx; }
.words-panel .custom-tier-chip { padding: 2rpx 10rpx; border-radius: 999rpx; border: 1rpx solid transparent; font-size: 18rpx; font-weight: 720; font-variant-numeric: tabular-nums; }
.words-panel .custom-tier-chip.is-tier-extended { background: rgba(99, 102, 241, .14); border-color: rgba(99, 102, 241, .34); color: #4f46e5; }
.words-panel .custom-tier-chip.is-tier-beyond { background: rgba(217, 119, 6, .14); border-color: rgba(217, 119, 6, .36); color: #b45309; }
.words-panel .custom-banner-note { color: var(--text-secondary); font-size: 18rpx; }
.words-panel .custom-banner-actions { flex: 0 0 auto; display: flex; align-items: center; gap: 10rpx; }
.words-panel .custom-banner-study { margin: 0; padding: 8rpx 16rpx; border-radius: 999rpx; border: 0; background: linear-gradient(135deg, #6366f1, #8b5cf6); color: #ffffff; font-size: 19rpx; font-weight: 740; line-height: 1.3; }
.words-panel .custom-banner-study::after { border: 0; }
.words-panel .custom-banner-arrow { color: #6366f1; }

.words-panel .rare-banner {
  box-sizing: border-box;
  display: flex; align-items: center; gap: 20rpx; width: 100%; margin: 0; padding: 22rpx 24rpx; border-radius: 30rpx;
  border-color: rgba(217, 119, 6, .34);
  background-image: linear-gradient(135deg, rgba(245, 158, 11, .15), rgba(234, 88, 12, .06) 68%, transparent);
  text-align: left; transition: transform 140ms ease;
}
.words-panel .rare-banner::after { border: 0; }
.words-panel .rare-banner:active { transform: scale(.985); }
.words-panel .rare-banner-icon { flex: 0 0 auto; width: 72rpx; height: 72rpx; display: flex; align-items: center; justify-content: center; border-radius: 22rpx; background: linear-gradient(145deg, #f59e0b, #ea580c); color: #ffffff; box-shadow: 6rpx 8rpx 18rpx rgba(245, 158, 11, .30); }
.words-panel .rare-banner-copy { flex: 1; min-width: 0; }
.words-panel .rare-banner-title { display: flex; align-items: center; flex-wrap: wrap; gap: 10rpx; font-size: 29rpx; font-weight: 740; color: var(--text); }
.words-panel .rare-banner-badge { padding: 3rpx 12rpx; border-radius: 999rpx; background: rgba(217, 119, 6, .16); color: #b45309; font-size: 18rpx; font-weight: 740; }
.words-panel .rare-banner-sub { margin-top: 6rpx; color: var(--text-secondary); font-size: 22rpx; line-height: 1.4; }
.words-panel .rare-banner-arrow { color: #d97706; }

html[data-theme="dark"] .words-panel .custom-banner-total,
html.has-photo.photo-dark .words-panel .custom-banner-total,
html[data-theme="dark"] .words-panel .custom-tier-chip.is-tier-extended,
html.has-photo.photo-dark .words-panel .custom-tier-chip.is-tier-extended { color: #c7d2fe; background: rgba(99, 102, 241, .26); border-color: rgba(129, 140, 248, .44); }
html[data-theme="dark"] .words-panel .custom-tier-chip.is-tier-beyond,
html.has-photo.photo-dark .words-panel .custom-tier-chip.is-tier-beyond,
html[data-theme="dark"] .words-panel .rare-banner-badge,
html.has-photo.photo-dark .words-panel .rare-banner-badge { color: #fde68a; background: rgba(245, 158, 11, .24); border-color: rgba(251, 191, 36, .42); }
html[data-theme="dark"] .words-panel .custom-banner-arrow,
html.has-photo.photo-dark .words-panel .custom-banner-arrow { color: #a5b4fc; }
html[data-theme="dark"] .words-panel .rare-banner-arrow,
html.has-photo.photo-dark .words-panel .rare-banner-arrow { color: #fcd34d; }
html.glass-off .words-panel .custom-lexicon-banner,
html.glass-off[data-theme="dark"] .words-panel .custom-lexicon-banner,
html.glass-off.has-photo.photo-dark .words-panel .custom-lexicon-banner { background-color: var(--surface-strong); background-image: linear-gradient(135deg, rgba(99, 102, 241, .14), transparent 64%); }
html.glass-off .words-panel .rare-banner,
html.glass-off[data-theme="dark"] .words-panel .rare-banner,
html.glass-off.has-photo.photo-dark .words-panel .rare-banner { background-color: var(--surface-strong); background-image: linear-gradient(135deg, rgba(245, 158, 11, .14), transparent 64%); }

/* ── 魔性串词小剧场入口卡 ── */
.words-panel .story-entry {
  box-sizing: border-box;
  width: 100%; min-height: 118rpx; display: flex; align-items: center; margin: 0; padding: 20rpx 26rpx; text-align: left;
  border-color: rgba(168, 85, 247, .34);
  background-image: linear-gradient(135deg, rgba(168, 85, 247, .15), rgba(236, 72, 153, .06) 68%, transparent);
  transition: transform 140ms ease;
}
.words-panel .story-entry::after { border: 0; }
.words-panel .story-entry:active { transform: scale(.985); }
.words-panel .story-entry-icon { flex: 0 0 auto; width: 72rpx; height: 72rpx; display: flex; align-items: center; justify-content: center; border-radius: 22rpx; background: linear-gradient(145deg, #8b5cf6, #ec4899); color: #ffffff; box-shadow: 6rpx 8rpx 18rpx rgba(168, 85, 247, .30); }
.words-panel .story-entry-copy { flex: 1; min-width: 0; margin-left: 22rpx; }
.words-panel .story-entry-head { display: flex; align-items: center; gap: 10rpx; min-width: 0; }
.words-panel .story-entry-title { min-width: 0; font-size: 29rpx; font-weight: 740; color: var(--text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.words-panel .story-entry-tag { flex: 0 0 auto; padding: 3rpx 12rpx; border-radius: 999rpx; background: rgba(168, 85, 247, .16); color: #7c3aed; font-size: 18rpx; font-weight: 740; }
.words-panel .story-entry-desc { margin-top: 6rpx; color: var(--text-secondary); font-size: 22rpx; line-height: 1.4; }
.words-panel .story-entry-arrow { color: #8b5cf6; }
html[data-theme="dark"] .words-panel .story-entry-tag,
html.has-photo.photo-dark .words-panel .story-entry-tag { color: #e9d5ff; background: rgba(168, 85, 247, .26); }
html[data-theme="dark"] .words-panel .story-entry-arrow,
html.has-photo.photo-dark .words-panel .story-entry-arrow { color: #c4b5fd; }
html.glass-off .words-panel .story-entry,
html.glass-off[data-theme="dark"] .words-panel .story-entry,
html.glass-off.has-photo.photo-dark .words-panel .story-entry { background-color: var(--surface-strong); background-image: linear-gradient(135deg, rgba(168, 85, 247, .14), transparent 64%); }

html.is-wide .words-panel .home-block { min-width: 0; }
html.is-wide .words-panel .today-sort-list { gap: 14rpx; }
html.is-wide .words-panel .today-favorites-wrap { margin-top: 14rpx; }
html.is-wide .words-panel .entry { min-height: 118rpx; }
html.is-wide .words-panel .section-head { margin-top: 26rpx; }
html.is-wide .words-panel .section-head .section-title { margin-top: 0; }
html.is-wide .words-panel .radio-entry { min-height: 112rpx; }
html.is-wide .words-panel .starmap-entry,
html.is-wide .words-panel .emergency-entry,
html.is-wide .words-panel .exam-entry,
html.is-wide .words-panel .favorites-entry { min-height: 108rpx; padding: 18rpx 24rpx; }

html.is-tablet.is-landscape .words-panel .section-head { margin-top: 22rpx; }
html.is-tablet.is-landscape .words-panel .section-head .section-title { margin-top: 0; }
html.is-tablet.is-landscape .words-panel .today-sort-list { gap: 12rpx; }
html.is-tablet.is-landscape .words-panel .today-favorites-wrap { margin-top: 12rpx; }
html.is-tablet.is-landscape .words-panel .entry { min-height: 104rpx; }
html.is-tablet.is-landscape .words-panel .radio-entry { min-height: 100rpx; padding: 16rpx 24rpx; }
html.is-tablet.is-landscape .words-panel .starmap-entry,
html.is-tablet.is-landscape .words-panel .emergency-entry,
html.is-tablet.is-landscape .words-panel .exam-entry { min-height: 98rpx; padding: 15rpx 22rpx; }
html.is-tablet.is-landscape .words-panel .favorites-entry.is-compact { min-height: 70rpx; padding: 10rpx 20rpx; }
html.is-tablet.is-landscape .words-panel .starmap-entry-icon,
html.is-tablet.is-landscape .words-panel .emergency-entry-icon,
html.is-tablet.is-landscape .words-panel .exam-entry-icon { width: 64rpx; height: 64rpx; border-radius: 20rpx; }
</style>
