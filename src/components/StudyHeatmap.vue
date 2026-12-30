<template>
  <view class="heatmap-card glass-card fade-up">
    <!-- 顶部标题与状态徽标 -->
    <view class="hm-head">
      <view class="hm-title-group">
        <text class="hm-title">学习热力图</text>
        <text class="hm-sub">累计 {{ summary.totalActiveDays }} 天</text>
      </view>
      <view class="hm-badges">
        <view class="hm-pill is-streak">
          <text class="hm-pill-dot" aria-hidden="true" />
          <text>连续打卡 {{ summary.currentStreak }} 天</text>
        </view>
        <view v-if="trendBadge" class="hm-pill" :class="`is-${trendBadge.tone}`">
          <text>{{ trendBadge.text }}</text>
        </view>
      </view>
    </view>

    <!-- 14 周 × 7 天矩阵（左侧星期标固定，右侧可横向滑动） -->
    <view class="hm-body">
      <view class="hm-weekdays" aria-hidden="true">
        <view class="hm-month-spacer" />
        <view
          v-for="(label, rowIdx) in WEEKDAY_LABELS"
          :key="rowIdx"
          class="hm-weekday-label"
        >
          <text>{{ label }}</text>
        </view>
      </view>

      <view ref="scrollRef" class="hm-scroll" data-horizontal-scroll>
        <view class="hm-weeks">
          <view
            v-for="(week, weekIdx) in grid"
            :key="weekIdx"
            class="hm-week"
          >
            <view class="hm-month-cell">
              <text v-if="week.monthLabel" class="hm-month-text">{{ week.monthLabel }}</text>
            </view>
            <button
              v-for="cell in week.cells"
              :key="cell.date"
              class="hm-cell"
              :class="[
                `is-level-${cell.level}`,
                {
                  'is-future': cell.isFuture,
                  'is-today': cell.isToday,
                  'is-selected': !cell.isFuture && cell.date === selectedDate
                }
              ]"
              :disabled="cell.isFuture"
              :aria-label="cellAriaLabel(cell)"
              :aria-pressed="!cell.isFuture && cell.date === selectedDate"
              @click="selectCell(cell)"
            />
          </view>
        </view>
      </view>
    </view>

    <!-- 紧凑图例 -->
    <view class="hm-legend-row">
      <text class="hm-hint">
        <template v-if="summary.longestStreak > 0">最长连续 {{ summary.longestStreak }} 天</template>
        <template v-else>近 {{ WEEKS }} 周刷词记录</template>
      </text>
      <view class="hm-legend" aria-hidden="true">
        <text class="hm-legend-label">少</text>
        <view
          v-for="lvl in LEGEND_LEVELS"
          :key="lvl"
          class="hm-legend-swatch"
          :class="`is-level-${lvl}`"
        />
        <text class="hm-legend-label">多</text>
      </view>
    </view>

    <!-- 底部选中日明细条 -->
    <view class="hm-detail">
      <view v-if="selectedCell.isToday" class="hm-detail-tag">今日</view>
      <text class="hm-detail-text">{{ detailText }}</text>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import {
  buildHeatmapGrid,
  computeStreak,
  type DailyStudyLog,
  type HeatmapCell,
  type HeatmapLevel
} from '@/utils/heatmap';

const WEEKS = 14;
const WEEKDAY_LABELS = ['一', '', '三', '', '五', '', '日'] as const;
const LEGEND_LEVELS: readonly HeatmapLevel[] = [0, 1, 2, 3, 4];

const props = defineProps<{
  dailyLog: Record<string, DailyStudyLog>;
  todayKey: string;
}>();

const scrollRef = ref<HTMLElement | { $el?: HTMLElement } | null>(null);
const selectedDate = ref<string>(props.todayKey);

const grid = computed(() => buildHeatmapGrid(props.dailyLog, WEEKS, props.todayKey));
const summary = computed(() => computeStreak(props.dailyLog, props.todayKey));

const cellMap = computed(() => {
  const map = new Map<string, HeatmapCell>();
  for (const week of grid.value) {
    for (const cell of week.cells) {
      map.set(cell.date, cell);
    }
  }
  return map;
});

const selectedCell = computed<HeatmapCell>(() => {
  const found = cellMap.value.get(selectedDate.value);
  if (found) return found;
  const entry = props.dailyLog[selectedDate.value];
  const studied = entry ? Math.max(0, Number(entry.studied) || 0) : 0;
  const correct = entry ? Math.max(0, Number(entry.correct) || 0) : 0;
  const wrong = entry ? Math.max(0, Number(entry.wrong) || 0) : 0;
  const nemesisCleared = entry ? Math.max(0, Number(entry.nemesisCleared) || 0) : 0;
  return {
    date: selectedDate.value,
    studied,
    correct,
    wrong,
    nemesisCleared,
    accuracy: studied > 0 ? Math.round((correct / studied) * 100) : null,
    level: 0,
    isToday: selectedDate.value === props.todayKey,
    isFuture: false
  };
});

interface TrendBadge {
  tone: 'up' | 'down' | 'flat' | 'neutral';
  text: string;
}

const trendBadge = computed<TrendBadge | null>(() => {
  const trend = summary.value.recentAccuracyTrend;
  const absDelta = Math.abs(trend.delta);
  const hasRecent = typeof trend.recentAvg === 'number' && Number.isFinite(trend.recentAvg);
  if (trend.direction === 'up') {
    const text = hasRecent
      ? `近期 ${trend.recentAvg}% · 较前期 ↑${absDelta}%`
      : `较前期 ↑${absDelta}%`;
    return { tone: 'up', text };
  }
  if (trend.direction === 'down') {
    const text = hasRecent
      ? `近期 ${trend.recentAvg}% · 较前期 ↓${absDelta}% · 待巩固`
      : `较前期 ↓${absDelta}% · 待巩固`;
    return { tone: 'down', text };
  }
  if (trend.direction === 'flat') {
    const text = hasRecent ? `近期 ${trend.recentAvg}% · 保持稳定` : '近期保持稳定';
    return { tone: 'flat', text };
  }
  if (summary.value.todayStudied > 0) {
    return { tone: 'neutral', text: `今日 ${summary.value.todayStudied} 题` };
  }
  return null;
});

function formatMonthDay(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  const month = String(Number(parts[1]) || 0).padStart(2, '0');
  const day = String(Number(parts[2]) || 0).padStart(2, '0');
  return `${month}月${day}日`;
}

const detailText = computed(() => {
  const cell = selectedCell.value;
  const dateLabel = formatMonthDay(cell.date);
  if (cell.studied <= 0) {
    return `${dateLabel} · 暂无刷词记录`;
  }
  const accuracyText = cell.accuracy !== null ? `${cell.accuracy}%` : '--';
  return `${dateLabel} · 刷词 ${cell.studied} 题 · 正确率 ${accuracyText} · 错 ${cell.wrong} 题 · 击破顽固词 ${cell.nemesisCleared} 次`;
});

function cellAriaLabel(cell: HeatmapCell): string {
  const dateLabel = formatMonthDay(cell.date);
  if (cell.isFuture) return `${dateLabel} 未来日期`;
  if (cell.studied <= 0) return `${dateLabel} 暂无刷词记录`;
  const accuracyText = cell.accuracy !== null ? `${cell.accuracy}%` : '无';
  return `${dateLabel} 刷词 ${cell.studied} 题，正确率 ${accuracyText}，错 ${cell.wrong} 题`;
}

function selectCell(cell: HeatmapCell) {
  if (cell.isFuture) return;
  selectedDate.value = cell.date;
}

function resolveScrollEl(): HTMLElement | null {
  const raw = scrollRef.value;
  if (!raw) return null;
  if (typeof (raw as HTMLElement).scrollLeft === 'number') {
    return raw as HTMLElement;
  }
  const inner = (raw as { $el?: HTMLElement }).$el;
  return inner && typeof inner.scrollLeft === 'number' ? inner : null;
}

function scrollToLatest() {
  nextTick(() => {
    const node = resolveScrollEl();
    if (!node) return;
    node.scrollLeft = node.scrollWidth;
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        if (node.scrollWidth > node.clientWidth) {
          node.scrollLeft = node.scrollWidth;
        }
      });
    }
  });
}

watch(
  () => props.todayKey,
  (next) => {
    if (next) {
      selectedDate.value = next;
      scrollToLatest();
    }
  }
);

onMounted(() => {
  scrollToLatest();
});
</script>

<style scoped>
.heatmap-card {
  --hm-cell: 34rpx;
  --hm-gap: 8rpx;
  --hm-month-h: 28rpx;
  position: relative;
  min-width: 0;
  padding: 26rpx 26rpx 22rpx;
  overflow: hidden;
}

.hm-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx 16rpx;
}

.hm-title-group {
  display: flex;
  align-items: baseline;
  gap: 12rpx;
  min-width: 0;
}

.hm-title {
  color: var(--text);
  font-size: 27rpx;
  font-weight: 720;
  line-height: 1.2;
}

.hm-sub {
  color: var(--text-secondary);
  font-size: 20rpx;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.hm-badges {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8rpx;
  min-width: 0;
}

.hm-pill {
  display: inline-flex;
  align-items: center;
  gap: 7rpx;
  padding: 5rpx 13rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 19rpx;
  font-weight: 650;
  line-height: 1.3;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.hm-pill.is-streak {
  background: rgba(var(--accent-rgb), 0.14);
  border-color: rgba(var(--accent-rgb), 0.28);
  color: var(--accent-ink);
}

.hm-pill-dot {
  width: 8rpx;
  height: 8rpx;
  border-radius: 50%;
  background: var(--accent);
}

.hm-pill.is-up {
  background: rgba(67, 182, 141, 0.14);
  border-color: rgba(67, 182, 141, 0.32);
  color: var(--success);
}

.hm-pill.is-down {
  background: rgba(214, 156, 76, 0.16);
  border-color: rgba(214, 156, 76, 0.38);
  color: var(--warning);
}

.hm-pill.is-flat,
.hm-pill.is-neutral {
  background: var(--surface-soft);
  border-color: var(--line);
  color: var(--text-secondary);
}

.hm-body {
  display: flex;
  align-items: flex-start;
  gap: 10rpx;
  margin-top: 20rpx;
}

.hm-weekdays {
  flex: 0 0 auto;
  display: flex;
  flex-direction: column;
  gap: var(--hm-gap);
  width: 24rpx;
  padding-top: 4rpx;
  padding-bottom: 6rpx;
}

.hm-month-spacer {
  height: var(--hm-month-h);
}

.hm-weekday-label {
  height: var(--hm-cell);
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-secondary);
  font-size: 18rpx;
  line-height: 1;
  opacity: 0.85;
}

.hm-scroll {
  flex: 1;
  min-width: 0;
  overflow-x: auto;
  overflow-y: hidden;
  -webkit-overflow-scrolling: touch;
  overscroll-behavior-x: contain;
  touch-action: pan-x pan-y;
  scrollbar-width: none;
}

.hm-scroll::-webkit-scrollbar {
  display: none;
  width: 0;
  height: 0;
}

.hm-weeks {
  display: flex;
  flex-direction: row;
  justify-content: space-between;
  gap: var(--hm-gap);
  width: max-content;
  min-width: 100%;
  padding: 4rpx 6rpx 6rpx 4rpx;
}

.hm-week {
  flex: 0 0 auto;
  display: flex;
  flex-direction: column;
  gap: var(--hm-gap);
}

.hm-month-cell {
  position: relative;
  height: var(--hm-month-h);
  width: var(--hm-cell);
  overflow: visible;
}

.hm-month-text {
  position: absolute;
  left: 0;
  bottom: 4rpx;
  color: var(--text-secondary);
  font-size: 18rpx;
  line-height: 1;
  white-space: nowrap;
  pointer-events: none;
}

.hm-week:last-child .hm-month-text {
  left: auto;
  right: 0;
}

.hm-cell {
  position: relative;
  display: block;
  width: var(--hm-cell);
  height: var(--hm-cell);
  min-width: var(--hm-cell);
  min-height: var(--hm-cell);
  margin: 0;
  padding: 0;
  font-size: 0;
  line-height: 0;
  border-radius: 8rpx;
  border: 1rpx solid transparent;
  background: var(--surface-soft);
  transition: transform 120ms ease, box-shadow 140ms ease, border-color 140ms ease;
  -webkit-tap-highlight-color: transparent;
}

.hm-cell::after {
  border: none;
}

.hm-cell:active:not(:disabled) {
  transform: scale(0.88);
}

.hm-cell.is-level-0,
.hm-legend-swatch.is-level-0 {
  background: var(--surface-soft);
  border: 1rpx solid var(--line);
}

.hm-cell.is-level-1,
.hm-legend-swatch.is-level-1 {
  background: rgba(var(--accent-rgb), 0.22);
  border-color: transparent;
}

.hm-cell.is-level-2,
.hm-legend-swatch.is-level-2 {
  background: rgba(var(--accent-rgb), 0.45);
  border-color: transparent;
}

.hm-cell.is-level-3,
.hm-legend-swatch.is-level-3 {
  background: rgba(var(--accent-rgb), 0.72);
  border-color: transparent;
}

.hm-cell.is-level-4,
.hm-legend-swatch.is-level-4 {
  background: rgba(var(--accent-rgb), 0.96);
  border-color: transparent;
}

.hm-cell.is-future {
  opacity: 0.28;
  cursor: default;
  pointer-events: none;
}

.hm-cell.is-today {
  box-shadow: 0 0 0 2rpx rgba(var(--accent-rgb), 0.75);
}

.hm-cell.is-selected {
  z-index: 2;
  border-color: var(--text);
  box-shadow: 0 0 0 2rpx rgba(var(--accent-rgb), 0.78);
}

.hm-legend-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
  margin-top: 12rpx;
}

.hm-hint {
  color: var(--text-secondary);
  font-size: 18rpx;
  line-height: 1.3;
  font-variant-numeric: tabular-nums;
  opacity: 0.85;
}

.hm-legend {
  display: inline-flex;
  align-items: center;
  gap: 6rpx;
}

.hm-legend-label {
  color: var(--text-secondary);
  font-size: 18rpx;
  line-height: 1;
}

.hm-legend-swatch {
  width: 20rpx;
  height: 20rpx;
  border-radius: 5rpx;
  border: 1rpx solid transparent;
}

.hm-detail {
  display: flex;
  align-items: center;
  gap: 10rpx;
  margin-top: 16rpx;
  padding: 13rpx 18rpx;
  border-radius: 15rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
}

.hm-detail-tag {
  flex: 0 0 auto;
  padding: 3rpx 10rpx;
  border-radius: 8rpx;
  background: rgba(var(--accent-rgb), 0.16);
  color: var(--accent-ink);
  font-size: 18rpx;
  font-weight: 700;
  line-height: 1.3;
}

.hm-detail-text {
  flex: 1;
  min-width: 0;
  color: var(--text);
  font-size: 21rpx;
  line-height: 1.45;
  font-variant-numeric: tabular-nums;
}

@media (max-width: 360px) {
  .heatmap-card {
    --hm-cell: 32rpx;
    --hm-gap: 7rpx;
    padding: 22rpx 20rpx 18rpx;
  }

  .hm-head {
    flex-direction: column;
    align-items: flex-start;
    gap: 10rpx;
  }

  .hm-detail-text {
    font-size: 20rpx;
  }
}

html.is-wide .heatmap-card {
  --hm-cell: 20px;
  --hm-gap: 6px;
  --hm-month-h: 18px;
  padding: 28rpx 30rpx 24rpx;
}

html.is-wide .hm-cell {
  border-radius: 5px;
}

html.is-wide .hm-legend-swatch {
  width: 12px;
  height: 12px;
  border-radius: 3px;
}

html.is-wide .hm-weekdays {
  width: 18px;
}

html.is-wide .hm-weekday-label,
html.is-wide .hm-month-text,
html.is-wide .hm-legend-label {
  font-size: 11px;
}

html.is-tablet.is-landscape .heatmap-card {
  --hm-cell: 18px;
  --hm-gap: 5px;
  padding: 22rpx 26rpx 20rpx;
}
</style>
