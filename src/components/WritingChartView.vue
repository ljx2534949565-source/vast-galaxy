<template>
  <view class="writing-chart-view glass-card" role="region" :aria-label="chart.title">
    <view class="wcv-head">
      <view class="wcv-head-main">
        <text class="wcv-title">{{ chart.title }}</text>
        <text v-if="chart.subtitle" class="wcv-subtitle">{{ chart.subtitle }}</text>
      </view>
      <view class="wcv-badges">
        <text class="wcv-type-badge">{{ chartTypeLabel }}</text>
        <text v-if="chart.unit" class="wcv-unit-badge">单位：{{ chart.unit }}</text>
      </view>
    </view>

    <!-- 图例（柱状图 / 折线图多系列时显示） -->
    <view v-if="showTopLegend" class="wcv-legend">
      <view v-for="(s, sIdx) in chart.series" :key="s.name" class="wcv-legend-item">
        <view class="wcv-legend-dot" :style="{ backgroundColor: seriesColor(sIdx, s.color) }" />
        <text class="wcv-legend-name">{{ s.name }}</text>
      </view>
    </view>

    <!-- ① 柱状图（原生 SVG） -->
    <view v-if="chart.type === 'bar'" class="wcv-svg-wrap">
      <svg
        class="wcv-svg"
        :viewBox="`0 0 ${SVG_W} ${SVG_H}`"
        preserveAspectRatio="xMidYMid meet"
        role="img"
        :aria-label="`${chart.title} 柱状图`"
      >
        <!-- 水平网格与 Y 轴刻度 -->
        <g v-for="(tick, idx) in yTicks" :key="`y-${idx}`">
          <line
            :x1="PAD_L"
            :y1="tick.y"
            :x2="SVG_W - PAD_R"
            :y2="tick.y"
            class="wcv-grid-line"
            :stroke-dasharray="idx === 0 ? undefined : '4 4'"
          />
          <text
            :x="PAD_L - 8"
            :y="tick.y + 4"
            text-anchor="end"
            class="wcv-axis-text"
          >{{ tick.label }}</text>
        </g>

        <!-- 分组柱条 + 顶部数值 -->
        <g v-for="(bar, bIdx) in barRects" :key="`bar-${bIdx}`">
          <rect
            :x="bar.x"
            :y="bar.y"
            :width="bar.w"
            :height="bar.h"
            :rx="4"
            :fill="bar.color"
            class="wcv-bar-rect"
          />
          <text
            :x="bar.x + bar.w / 2"
            :y="Math.max(14, bar.y - 5)"
            text-anchor="middle"
            class="wcv-val-text"
          >{{ bar.valText }}</text>
        </g>

        <!-- X 轴类别 -->
        <text
          v-for="(cat, cIdx) in categoryCenters"
          :key="`xc-${cIdx}`"
          :x="cat.x"
          :y="SVG_H - 12"
          text-anchor="middle"
          class="wcv-cat-text"
        >{{ cat.label }}</text>
      </svg>
    </view>

    <!-- ② 折线图（原生 SVG） -->
    <view v-else-if="chart.type === 'line'" class="wcv-svg-wrap">
      <svg
        class="wcv-svg"
        :viewBox="`0 0 ${SVG_W} ${SVG_H}`"
        preserveAspectRatio="xMidYMid meet"
        role="img"
        :aria-label="`${chart.title} 折线图`"
      >
        <!-- 水平网格与 Y 轴刻度 -->
        <g v-for="(tick, idx) in yTicks" :key="`ly-${idx}`">
          <line
            :x1="PAD_L"
            :y1="tick.y"
            :x2="SVG_W - PAD_R"
            :y2="tick.y"
            class="wcv-grid-line"
            :stroke-dasharray="idx === 0 ? undefined : '4 4'"
          />
          <text
            :x="PAD_L - 8"
            :y="tick.y + 4"
            text-anchor="end"
            class="wcv-axis-text"
          >{{ tick.label }}</text>
        </g>

        <!-- 折线路径与数据点 -->
        <g v-for="(line, lIdx) in lineSeriesData" :key="`line-${lIdx}`">
          <polyline
            :points="line.pointsStr"
            fill="none"
            :stroke="line.color"
            stroke-width="2.6"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
          <g v-for="(pt, pIdx) in line.points" :key="`pt-${lIdx}-${pIdx}`">
            <circle
              :cx="pt.x"
              :cy="pt.y"
              r="4.2"
              :fill="line.color"
              class="wcv-point-dot"
            />
            <text
              :x="pt.x"
              :y="pt.labelY"
              text-anchor="middle"
              class="wcv-val-text"
            >{{ pt.valText }}</text>
          </g>
        </g>

        <!-- X 轴类别 -->
        <text
          v-for="(cat, cIdx) in lineCategoryCoords"
          :key="`lxc-${cIdx}`"
          :x="cat.x"
          :y="SVG_H - 12"
          text-anchor="middle"
          class="wcv-cat-text"
        >{{ cat.label }}</text>
      </svg>
    </view>

    <!-- ③ 饼图（原生 SVG 扇形 + 百分比图例） -->
    <view v-else-if="chart.type === 'pie'" class="wcv-pie-layout">
      <view class="wcv-pie-canvas">
        <svg
          class="wcv-pie-svg"
          viewBox="0 0 220 220"
          preserveAspectRatio="xMidYMid meet"
          role="img"
          :aria-label="`${chart.title} 饼图`"
        >
          <template v-if="pieSlices.length === 1">
            <circle cx="110" cy="110" r="88" :fill="pieSlices[0].color" />
          </template>
          <template v-else>
            <path
              v-for="(slice, sIdx) in pieSlices"
              :key="`pie-${sIdx}`"
              :d="slice.path"
              :fill="slice.color"
              class="wcv-pie-slice"
            />
          </template>
          <circle cx="110" cy="110" r="36" class="wcv-pie-hole" />
          <text x="110" y="106" text-anchor="middle" class="wcv-pie-center-num">{{ pieTotalText }}</text>
          <text x="110" y="123" text-anchor="middle" class="wcv-pie-center-sub">{{ chart.unit || '总计' }}</text>
        </svg>
      </view>

      <view class="wcv-pie-legend">
        <view v-for="(slice, sIdx) in pieSlices" :key="`pl-${sIdx}`" class="wcv-pie-row">
          <view class="wcv-legend-dot" :style="{ backgroundColor: slice.color }" />
          <text class="wcv-pie-label">{{ slice.label }}</text>
          <text class="wcv-pie-val">{{ slice.valText }}</text>
          <text class="wcv-pie-pct">{{ slice.pctText }}</text>
        </view>
      </view>
    </view>

    <!-- ④ 对比数据表（语义化纯结构渲染，零 v-html） -->
    <view v-else class="wcv-table-scroll" data-horizontal-scroll>
      <view class="wcv-table" role="table" :aria-label="`${chart.title} 数据表`">
        <view class="wcv-tr is-head" role="row">
          <view class="wcv-th is-first" role="columnheader">项目 / 类别</view>
          <view
            v-for="(s, sIdx) in chart.series"
            :key="`th-${sIdx}`"
            class="wcv-th"
            role="columnheader"
          >{{ s.name }}{{ chart.unit ? ` (${chart.unit})` : '' }}</view>
        </view>
        <view
          v-for="(cat, cIdx) in chart.categories"
          :key="`tr-${cIdx}`"
          class="wcv-tr"
          :class="{ 'is-zebra': cIdx % 2 === 1 }"
          role="row"
        >
          <view class="wcv-td is-first" role="cell">{{ cat }}</view>
          <view
            v-for="(s, sIdx) in chart.series"
            :key="`td-${cIdx}-${sIdx}`"
            class="wcv-td is-num"
            role="cell"
          >{{ formatNum(s.values[cIdx] ?? 0) }}</view>
        </view>
      </view>
    </view>

    <!-- 注释 -->
    <view v-if="chart.footnotes && chart.footnotes.length > 0" class="wcv-footnotes">
      <text v-for="(note, nIdx) in chart.footnotes" :key="`fn-${nIdx}`" class="wcv-footnote">
        ※ {{ note }}
      </text>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type { WritingChartSpec } from '@/utils/examStudio';

const props = defineProps<{
  chart: WritingChartSpec;
}>();

const SVG_W = 540;
const SVG_H = 264;
const PAD_L = 48;
const PAD_R = 18;
const PAD_T = 26;
const PAD_B = 38;
const PLOT_W = SVG_W - PAD_L - PAD_R;
const PLOT_H = SVG_H - PAD_T - PAD_B;

const PALETTE = [
  '#5b6ef5',
  '#16a37f',
  '#e58d2e',
  '#d74c64',
  '#8b5cf6',
  '#0ea5e9'
];

function seriesColor(index: number, custom?: string): string {
  if (custom && /^#[0-9a-fA-F]{3,8}$/.test(custom)) return custom;
  return PALETTE[index % PALETTE.length];
}

function formatNum(value: number): string {
  if (!Number.isFinite(value)) return '0';
  return Number.isInteger(value) ? String(value) : String(Math.round(value * 10) / 10);
}

function shortenLabel(label: string, maxLen = 10): string {
  const s = String(label ?? '').trim();
  return s.length > maxLen ? `${s.slice(0, maxLen - 1)}…` : s;
}

const chartTypeLabel = computed(() => {
  switch (props.chart.type) {
    case 'line': return '折线图';
    case 'pie': return '饼图';
    case 'table': return '数据表';
    default: return '柱状图';
  }
});

const showTopLegend = computed(() =>
  (props.chart.type === 'bar' || props.chart.type === 'line') && props.chart.series.length > 1
);

const maxVal = computed(() => {
  let peak = 0;
  for (const s of props.chart.series) {
    for (const v of s.values) {
      if (Number.isFinite(v) && v > peak) peak = v;
    }
  }
  if (peak <= 0) return 100;
  // 向上取整到漂亮刻度
  const mag = Math.pow(10, Math.floor(Math.log10(peak)));
  const norm = peak / mag;
  const nice = norm <= 1.2 ? 1.2 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : norm <= 8 ? 8 : 10;
  return Math.max(peak, nice * mag);
});

const yTicks = computed(() => {
  const steps = 4;
  const max = maxVal.value;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const val = (max / steps) * i;
    const y = PAD_T + PLOT_H - (PLOT_H * i) / steps;
    return {
      y,
      label: formatNum(val)
    };
  });
});

const categoryCenters = computed(() => {
  const count = Math.max(1, props.chart.categories.length);
  const groupW = PLOT_W / count;
  const maxChars = count >= 6 ? 7 : 10;
  return props.chart.categories.map((cat, idx) => ({
    x: PAD_L + groupW * idx + groupW / 2,
    label: shortenLabel(cat, maxChars)
  }));
});

const barRects = computed(() => {
  const cats = props.chart.categories;
  const series = props.chart.series;
  if (!cats.length || !series.length) return [];
  const groupW = PLOT_W / cats.length;
  const innerPad = Math.min(16, groupW * 0.18);
  const usableW = Math.max(14, groupW - innerPad * 2);
  const gap = series.length > 1 ? 4 : 0;
  const barW = Math.max(8, Math.min(44, (usableW - gap * (series.length - 1)) / series.length));
  const totalBarsW = barW * series.length + gap * (series.length - 1);
  const max = maxVal.value;
  const baseY = PAD_T + PLOT_H;

  const rects: Array<{
    x: number;
    y: number;
    w: number;
    h: number;
    color: string;
    valText: string;
  }> = [];

  cats.forEach((_, cIdx) => {
    const groupStart = PAD_L + groupW * cIdx + (groupW - totalBarsW) / 2;
    series.forEach((s, sIdx) => {
      const val = Math.max(0, Number(s.values[cIdx]) || 0);
      const h = max > 0 ? Math.max(2, (val / max) * PLOT_H) : 2;
      const y = baseY - h;
      const x = groupStart + sIdx * (barW + gap);
      rects.push({
        x,
        y,
        w: barW,
        h,
        color: seriesColor(sIdx, s.color),
        valText: formatNum(val)
      });
    });
  });

  return rects;
});

const lineCategoryCoords = computed(() => {
  const cats = props.chart.categories;
  const count = cats.length;
  if (!count) return [];
  const maxChars = count >= 6 ? 7 : 10;
  if (count === 1) {
    return [{ x: PAD_L + PLOT_W / 2, label: shortenLabel(cats[0], maxChars) }];
  }
  const innerPad = 24;
  const span = Math.max(20, PLOT_W - innerPad * 2);
  return cats.map((cat, idx) => ({
    x: PAD_L + innerPad + (span * idx) / (count - 1),
    label: shortenLabel(cat, maxChars)
  }));
});

const lineSeriesData = computed(() => {
  const coords = lineCategoryCoords.value;
  const max = maxVal.value;
  const baseY = PAD_T + PLOT_H;
  return props.chart.series.map((s, sIdx) => {
    const color = seriesColor(sIdx, s.color);
    const points = coords.map((coord, cIdx) => {
      const val = Math.max(0, Number(s.values[cIdx]) || 0);
      const y = baseY - (max > 0 ? (val / max) * PLOT_H : 0);
      const offsetDir = sIdx % 2 === 0 ? -10 : 15;
      const labelY = Math.max(14, Math.min(baseY - 4, y + offsetDir));
      return {
        x: coord.x,
        y,
        labelY,
        valText: formatNum(val)
      };
    });
    return {
      name: s.name,
      color,
      points,
      pointsStr: points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
    };
  });
});

const pieEntries = computed(() => {
  const primary = props.chart.series[0];
  if (!primary) return [];
  return props.chart.categories
    .map((label, idx) => ({
      label,
      value: Math.max(0, Number(primary.values[idx]) || 0),
      color: seriesColor(idx)
    }))
    .filter((entry) => entry.value > 0);
});

const pieTotal = computed(() => pieEntries.value.reduce((acc, item) => acc + item.value, 0));

const pieTotalText = computed(() => {
  const total = pieTotal.value;
  if (props.chart.unit === '%' && Math.abs(total - 100) <= 1.5) return '100%';
  return formatNum(total);
});

const pieSlices = computed(() => {
  const entries = pieEntries.value;
  const total = pieTotal.value;
  if (!entries.length || total <= 0) return [];
  const cx = 110;
  const cy = 110;
  const r = 88;
  let angle = -Math.PI / 2;

  return entries.map((entry) => {
    const ratio = entry.value / total;
    const sweep = ratio * Math.PI * 2;
    const startAngle = angle;
    const endAngle = angle + sweep;
    angle = endAngle;

    const x1 = cx + r * Math.cos(startAngle);
    const y1 = cy + r * Math.sin(startAngle);
    const x2 = cx + r * Math.cos(endAngle);
    const y2 = cy + r * Math.sin(endAngle);
    const largeArc = sweep > Math.PI ? 1 : 0;
    const path = `M ${cx} ${cy} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`;

    return {
      label: entry.label,
      color: entry.color,
      path,
      valText: props.chart.unit === '%' ? `${formatNum(entry.value)}%` : `${formatNum(entry.value)}${props.chart.unit || ''}`,
      pctText: `${Math.round(ratio * 1000) / 10}%`
    };
  });
});
</script>

<style scoped>
.writing-chart-view {
  padding: 20rpx 22rpx;
  border-radius: 24rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  display: flex;
  flex-direction: column;
  gap: 14rpx;
}

.wcv-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12rpx;
  flex-wrap: wrap;
}

.wcv-head-main {
  flex: 1;
  min-width: 240rpx;
  display: flex;
  flex-direction: column;
  gap: 4rpx;
}

.wcv-title {
  font-size: 27rpx;
  font-weight: 760;
  line-height: 1.35;
  color: var(--text);
}

.wcv-subtitle {
  font-size: 21rpx;
  line-height: 1.4;
  color: var(--text-secondary);
}

.wcv-badges {
  display: flex;
  align-items: center;
  gap: 8rpx;
  flex-wrap: wrap;
}

.wcv-type-badge,
.wcv-unit-badge {
  padding: 4rpx 12rpx;
  border-radius: 999rpx;
  font-size: 19rpx;
  font-weight: 700;
}

.wcv-type-badge {
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
}

.wcv-unit-badge {
  background: var(--surface-soft);
  border: 1rpx solid var(--line);
  color: var(--text-secondary);
}

.wcv-legend {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 14rpx;
}

.wcv-legend-item {
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
}

.wcv-legend-dot {
  width: 16rpx;
  height: 16rpx;
  border-radius: 999rpx;
  flex: 0 0 auto;
}

.wcv-legend-name {
  font-size: 21rpx;
  color: var(--text-secondary);
  font-weight: 640;
}

.wcv-svg-wrap {
  width: 100%;
  overflow: hidden;
  border-radius: 16rpx;
  background: var(--surface-soft);
  border: 1rpx solid var(--line);
  padding: 8rpx 4rpx 4rpx;
  box-sizing: border-box;
}

.wcv-svg {
  display: block;
  width: 100%;
  height: auto;
  min-height: 280rpx;
}

.wcv-grid-line {
  stroke: var(--line);
  stroke-width: 1;
}

.wcv-axis-text {
  fill: var(--text-secondary);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}

.wcv-cat-text {
  fill: var(--text);
  font-size: 11.5px;
  font-weight: 600;
}

.wcv-val-text {
  fill: var(--text);
  font-size: 10.5px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.wcv-bar-rect {
  opacity: 0.92;
}

.wcv-point-dot {
  stroke: var(--surface);
  stroke-width: 1.8;
}

/* 饼图布局 */
.wcv-pie-layout {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 18rpx;
  padding: 14rpx;
  border-radius: 16rpx;
  background: var(--surface-soft);
  border: 1rpx solid var(--line);
}

.wcv-pie-canvas {
  flex: 0 0 240rpx;
  width: 240rpx;
  margin: 0 auto;
}

.wcv-pie-svg {
  display: block;
  width: 100%;
  height: auto;
}

.wcv-pie-slice {
  stroke: var(--surface-soft);
  stroke-width: 1.6;
}

.wcv-pie-hole {
  fill: var(--surface);
}

.wcv-pie-center-num {
  fill: var(--text);
  font-size: 15px;
  font-weight: 760;
}

.wcv-pie-center-sub {
  fill: var(--text-secondary);
  font-size: 10px;
}

.wcv-pie-legend {
  flex: 1;
  min-width: 240rpx;
  display: flex;
  flex-direction: column;
  gap: 10rpx;
}

.wcv-pie-row {
  display: flex;
  align-items: center;
  gap: 10rpx;
  padding: 8rpx 12rpx;
  border-radius: 12rpx;
  background: var(--surface);
  border: 1rpx solid var(--line);
}

.wcv-pie-label {
  flex: 1;
  min-width: 0;
  font-size: 22rpx;
  font-weight: 640;
  color: var(--text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.wcv-pie-val {
  font-size: 22rpx;
  font-weight: 740;
  color: var(--text);
  font-variant-numeric: tabular-nums;
}

.wcv-pie-pct {
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
  font-size: 19rpx;
  font-weight: 720;
  font-variant-numeric: tabular-nums;
}

/* 对比表格 */
.wcv-table-scroll {
  width: 100%;
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
  border-radius: 16rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
}

.wcv-table {
  min-width: 100%;
  display: flex;
  flex-direction: column;
}

.wcv-tr {
  display: flex;
  align-items: stretch;
  border-bottom: 1rpx solid var(--line);
}
.wcv-tr:last-child {
  border-bottom: 0;
}
.wcv-tr.is-head {
  background: rgba(var(--accent-rgb), 0.12);
}
.wcv-tr.is-zebra {
  background: rgba(var(--accent-rgb), 0.04);
}

.wcv-th,
.wcv-td {
  flex: 1;
  min-width: 120rpx;
  padding: 13rpx 14rpx;
  font-size: 22rpx;
  line-height: 1.4;
  color: var(--text);
  border-right: 1rpx solid var(--line);
  box-sizing: border-box;
  word-break: break-word;
}
.wcv-th:last-child,
.wcv-td:last-child {
  border-right: 0;
}
.wcv-th {
  font-weight: 760;
  color: var(--accent-ink);
}
.wcv-th.is-first,
.wcv-td.is-first {
  flex: 1.25;
  min-width: 150rpx;
  font-weight: 700;
}
.wcv-td.is-num {
  text-align: right;
  font-variant-numeric: tabular-nums;
  font-weight: 660;
}

.wcv-footnotes {
  display: flex;
  flex-direction: column;
  gap: 4rpx;
}

.wcv-footnote {
  font-size: 20rpx;
  line-height: 1.45;
  color: var(--text-secondary);
}
</style>

<style>
html.glass-off .writing-chart-view {
  background: var(--surface);
  border-color: var(--line);
}
html[data-theme="dark"] .writing-chart-view .wcv-tr.is-head,
html.has-photo.photo-dark .writing-chart-view .wcv-tr.is-head {
  background: rgba(var(--accent-rgb), 0.22);
}
html[data-theme="dark"] .writing-chart-view .wcv-tr.is-zebra,
html.has-photo.photo-dark .writing-chart-view .wcv-tr.is-zebra {
  background: rgba(255, 255, 255, 0.03);
}
</style>
