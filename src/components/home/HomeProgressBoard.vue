<template>
  <view class="home-block home-block-board">
    <view class="section-title">背诵进度</view>
    <view class="lesson-board glass-card fade-up" :class="`theme-${mode}`">
      <view :key="mode" class="board-deco" aria-hidden="true">
        <view class="deco-orb" />
        <view class="deco-ring" />
        <view class="deco-lines" />
        <view class="deco-stars" />
        <view class="deco-bar" />
        <text class="deco-word">{{ decoWord }}</text>
      </view>
      <view class="board-inner">
        <view class="board-head">
          <view class="board-copy-wrap">
            <view v-if="decoKicker" class="board-kicker">{{ decoKicker }}</view>
            <view class="board-title">{{ boardTitle }}</view>
            <view class="board-copy">{{ boardCopy }}</view>
          </view>
          <view v-if="bestValue !== null" class="board-best">
            <view class="best-line">
              <text class="best-value">{{ bestValue }}</text>
              <text class="best-unit">s/题</text>
            </view>
            <text class="best-label">最快一项</text>
          </view>
        </view>

        <view v-if="frozenLessonCount > 0 || burningLessonCount > 0" class="temp-summary-row">
          <button
            v-if="frozenLessonCount > 0 && topFrozenLessonKey"
            class="temp-summary-pill is-frozen"
            :aria-label="`有 ${frozenLessonCount} 课已冰封待解冻，点击立即解冻最冷课程`"
            @click="emit('open-scope', topFrozenLessonKey)"
          >
            <text>🧊 {{ frozenLessonCount }} 课已结冰待解冻</text>
            <text class="temp-summary-cta">去解冻 ›</text>
          </button>
          <view v-if="burningLessonCount > 0" class="temp-summary-pill is-burning">
            <text>🔥 {{ burningLessonCount }} 课炽热</text>
          </view>
        </view>

        <button
          v-if="continueLessonCard"
          class="continue-temp-card has-temp"
          :class="`is-temp-${continueLessonCard.temp.level}`"
          :style="tempCardStyle(continueLessonCard.temp)"
          :aria-label="`继续学习 ${continueLessonCard.title}，${continueLessonCard.subtitle}`"
          @click="emit('open-scope', continueLessonCard.key)"
        >
          <view class="continue-temp-copy">
            <view class="continue-temp-head">
              <text class="continue-temp-kicker">{{ continueLessonCard.kicker }}</text>
              <text
                class="continue-temp-badge"
                :class="`is-${continueLessonCard.temp.level}`"
                :style="tempBadgeStyle(continueLessonCard.temp)"
              >{{ continueLessonCard.temp.icon }} {{ continueLessonCard.temp.score }}° · {{ continueLessonCard.badgeText }}</text>
            </view>
            <view class="continue-temp-title">{{ continueLessonCard.title }}</view>
            <view class="continue-temp-sub">{{ continueLessonCard.subtitle }}</view>
          </view>
          <text class="continue-temp-arrow">›</text>
        </button>

        <view class="mode-switch">
          <button
            v-for="item in SCOPE_MODES"
            :key="item.key"
            class="mode-chip"
            :class="{ active: mode === item.key }"
            @click="emit('pick-mode', item.key)"
          >{{ item.label }}</button>
        </view>

        <view class="board-grid" :class="`grid-${mode}`">
          <button
            v-for="cell in boardCells"
            :key="cell.key"
            class="board-cell"
            :class="{
              'is-done': cell.done,
              'is-inherited': cell.inherited,
              'is-recommend': cell.recommend,
              'is-active': !cell.done && !cell.inherited && !cell.recommend && cell.left < cell.total,
              'has-temp': !!cell.temp && cell.temp.level !== 'unlearned',
              'is-temp-burning': cell.temp?.level === 'burning',
              'is-temp-frozen': cell.temp?.level === 'frozen'
            }"
            :style="cell.temp ? tempCellStyle(cell.temp) : undefined"
            :aria-label="cellAriaLabel(cell)"
            @click="emit('open-scope', cell.key)"
          >
            <text
              v-if="cell.temp && cell.temp.level !== 'unlearned'"
              class="temp-badge"
              :class="`is-${cell.temp.level}`"
              :style="{ color: cell.temp.color }"
              aria-hidden="true"
            >{{ cell.temp.score }}°</text>
            <text class="cell-no">{{ cell.label }}</text>
            <text v-if="cell.best" class="cell-meta">{{ formatBest(cell.best) }}s</text>
            <text v-else-if="cell.temp?.level === 'frozen'" class="cell-meta is-frozen-meta">{{ frozenCellText(cell.temp) }}</text>
            <text v-else-if="mode === 'astra'" class="cell-meta">{{ cell.total }} 词</text>
            <text v-else-if="cell.done" class="cell-meta">完成</text>
            <text v-else-if="cell.inherited" class="cell-meta">完成</text>
            <text v-else-if="cell.recommend" class="cell-meta">推荐学习</text>
            <text v-else-if="cell.left < cell.total" class="cell-meta">{{ cell.total - cell.left }}/{{ cell.total }}</text>
            <text v-else-if="mode === 'epic'" class="cell-meta">Unit {{ (cell.id - 1) * EPIC_UNITS + 1 }}–{{ cell.id * EPIC_UNITS }} · {{ cell.total }} 词</text>
            <view v-if="cell.rank" class="rank-dot" :style="{ background: cell.rank.dot }" :aria-label="`称号：${cell.rank.title}`" />
          </button>
        </view>
        <view v-if="hasRanks" class="rank-legend">
          <view class="rank-legend-dot" />
          <text>小圆点是这个 {{ noun }} 拿到的称号，颜色对应档位；没学过的块不显示</text>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type { MemoryTempInfo } from '@/utils/memoryTemp';
import {
  ASTRA_ROUND,
  CHUNK_SIZE,
  EPIC_UNITS,
  SCOPE_MODES,
  bestOf,
  doneCount,
  scopesOf,
  type ScopeCell,
  type ScopeMode
} from '@/utils/scopes';

export interface ContinueLessonCardInfo {
  key: string;
  kicker: string;
  title: string;
  subtitle: string;
  badgeText: string;
  temp: MemoryTempInfo;
}

const props = defineProps<{
  mode: ScopeMode;
  totalWords: number;
  board: ScopeCell[];
  boardCells: Array<ScopeCell & { temp: MemoryTempInfo | null }>;
  frozenLessonCount: number;
  topFrozenLessonKey: string;
  burningLessonCount: number;
  continueLessonCard: ContinueLessonCardInfo | null;
}>();

const emit = defineEmits<{
  'pick-mode': [mode: ScopeMode];
  'open-scope': [key: string];
}>();

const DECO_WORD: Record<ScopeMode, string> = { lesson: '', unit: '', chunk: '', epic: 'EPIC', astra: 'ASTRA' };
const DECO_KICKER: Record<ScopeMode, string> = { lesson: '', unit: '', chunk: '', epic: 'EPIC TRIAL', astra: 'DEEP SPACE' };

const decoWord = computed(() => DECO_WORD[props.mode]);
const decoKicker = computed(() => DECO_KICKER[props.mode]);
const bestValue = computed(() => bestOf(props.board));
const hasRanks = computed(() => props.board.some((cell) => !!cell.rank));
const noun = computed(() => SCOPE_MODES.find((item) => item.key === props.mode)?.label ?? 'Lesson');

const boardTitle = computed(() => {
  if (props.mode === 'astra') {
    const cell = props.board[0];
    return cell ? `全词总挑战 · 已学 ${cell.total - cell.left} / ${cell.total} 词` : '全词总挑战';
  }
  const n = SCOPE_MODES.find((item) => item.key === props.mode)?.noun ?? '';
  return `已学完 ${doneCount(props.board)} / ${scopesOf(props.mode).length} ${n}`;
});

const boardCopy = computed(() => {
  switch (props.mode) {
    case 'unit':
      return '每 4 课为一个 Unit。绿色＝按整个 Unit 走过一轮（不是把 4 课学完就算）；4 课都学完的 Unit 会标「推荐学习」';
    case 'chunk': {
      const chunks = scopesOf('chunk');
      const last = chunks[chunks.length - 1];
      const lastStart = last ? (last.id - 1) * CHUNK_SIZE + 1 : 1;
      const lastEnd = last ? lastStart + last.words.length - 1 : props.totalWords;
      const firstEnd = Math.min(CHUNK_SIZE, props.totalWords);
      const tail = last && last.id > 1 ? `，C${last.id} = 第 ${lastStart}–${lastEnd} 词` : '';
      return `按词库顺序每 ${CHUNK_SIZE} 词分为一组：C1 = 第 1–${firstEnd} 词${tail}；成绩与按课完全独立`;
    }
    case 'epic':
      return '按 Unit 前后对半分：E1 = Unit 1–5（第 1–20 课），E2 = Unit 6–10（第 21–40 课）；适合二轮快速过词';
    case 'astra':
      return `全部 ${props.totalWords} 词随机乱序，每轮抽 ${ASTRA_ROUND} 题；走完一轮记一次成绩，可以反复刷`;
    default:
      return '1–40 对应 Unit 1–10 各 4 课；绿框＝这一课走过一轮、或所属 Unit 先做完带会了它（不计分）；紫色＝学过一部分；4 课都学完但 Unit 没走过会标「推荐学习」';
  }
});

function formatBest(value: number): string {
  return String(Number(value.toFixed(2)));
}

function frozenCellText(temp: MemoryTempInfo): string {
  return temp.daysSince && temp.daysSince > 0 ? `冰封${temp.daysSince}天` : '待解冻';
}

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

function tempCellStyle(temp: MemoryTempInfo): Record<string, string> | undefined {
  if (temp.level === 'unlearned') return undefined;
  return {
    '--temp-color': temp.color,
    '--temp-border': temp.borderColor,
    '--temp-bg': temp.bgColor,
    borderColor: temp.borderColor,
    backgroundImage: `linear-gradient(160deg, ${temp.bgColor}, transparent 74%)`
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

function cellAriaLabel(cell: ScopeCell & { temp: MemoryTempInfo | null }): string {
  const base = `${cell.label}`;
  if (cell.temp?.level === 'frozen') {
    const days = cell.temp.daysSince && cell.temp.daysSince > 0 ? `冰封 ${cell.temp.daysSince} 天` : '急需解冻';
    return `${base}，记忆温度 ${cell.temp.score} 度，${days}，点击立即解冻`;
  }
  if (cell.temp && cell.temp.level !== 'unlearned') {
    return `${base}，记忆温度 ${cell.temp.score} 度，${cell.temp.label}`;
  }
  return base;
}
</script>

<style scoped>
.lesson-board {
  --fade-delay: 460ms;
  position: relative;
  overflow: hidden;
  padding: 26rpx;
  --bd-title: var(--text);
  --bd-copy: var(--text-secondary);
  --bd-line: var(--line);
  --bd-best: var(--success);
  --bd-kicker: var(--accent);
  --bd-chip-bg: var(--surface-soft);
  --bd-chip-fg: var(--text-secondary);
  --bd-chip-active-bg: var(--surface-strong);
  --bd-chip-active-fg: var(--accent);
  --bd-cell-bg: var(--surface-soft);
  --bd-cell-border: var(--line);
  --bd-cell-fg: var(--text-secondary);
  --bd-live-bg: var(--surface);
  --bd-live-border: rgba(var(--accent-rgb), .34);
  --bd-live-fg: var(--accent);
  --bd-done-bg: rgba(67, 182, 141, .16);
  --bd-done-border: rgba(67, 182, 141, .55);
  --bd-done-fg: var(--success);
}
.board-inner { position: relative; z-index: 1; }
.board-deco { position: absolute; inset: 0; z-index: 0; overflow: hidden; border-radius: inherit; pointer-events: none; animation: deco-in 420ms ease both; }
.deco-orb, .deco-ring, .deco-lines, .deco-stars, .deco-bar, .deco-word { position: absolute; opacity: 0; }
.deco-orb { width: 440rpx; height: 440rpx; border-radius: 50%; filter: blur(46rpx); }
.deco-ring { width: 460rpx; height: 460rpx; border-radius: 50%; border: 1rpx solid transparent; }
.deco-lines { inset: 0; }
.deco-stars { inset: 0; }
.deco-bar { left: 0; right: 0; top: 0; height: 6rpx; }
.deco-word { right: -14rpx; bottom: -34rpx; font-size: 176rpx; font-weight: 800; line-height: .8; letter-spacing: 10rpx; white-space: nowrap; }

.board-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16rpx; }
.board-copy-wrap { flex: 1; min-width: 0; }
.board-kicker { margin-bottom: 10rpx; color: var(--bd-kicker); font-size: 17rpx; font-weight: 800; letter-spacing: 7rpx; }
.board-title { color: var(--bd-title); font-size: 27rpx; font-weight: 720; }
.board-copy { margin-top: 8rpx; color: var(--bd-copy); font-size: 20rpx; line-height: 1.55; }
.board-best { flex: 0 0 auto; display: flex; flex-direction: column; align-items: flex-end; gap: 6rpx; }
.best-line { display: flex; align-items: baseline; gap: 4rpx; }
.best-value { font-size: 42rpx; font-weight: 750; color: var(--bd-best); font-variant-numeric: tabular-nums; line-height: 1; }
.best-unit { color: var(--bd-copy); font-size: 18rpx; }
.best-label { color: var(--bd-copy); font-size: 17rpx; white-space: nowrap; }

.temp-summary-row { display: flex; flex-wrap: wrap; align-items: center; gap: 10rpx; margin-top: 18rpx; }
.temp-summary-pill { display: inline-flex; align-items: center; gap: 10rpx; margin: 0; padding: 7rpx 16rpx; border-radius: 999rpx; border: 1rpx solid transparent; font-size: 20rpx; font-weight: 700; line-height: 1.3; transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1); }
.temp-summary-pill::after { border: 0; }
button.temp-summary-pill:active { transform: scale(.95); }
.temp-summary-pill.is-frozen { color: #1d4ed8; background: linear-gradient(135deg, rgba(186, 230, 253, 0.42), rgba(96, 165, 250, 0.18)); border-color: rgba(56, 189, 248, 0.46); }
.temp-summary-pill.is-burning { color: #c2410c; background: linear-gradient(135deg, rgba(254, 215, 170, 0.42), rgba(249, 115, 22, 0.16)); border-color: rgba(249, 115, 22, 0.42); }
.temp-summary-cta { font-weight: 780; opacity: .92; }

.continue-temp-card { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 14rpx; margin: 16rpx 0 0; padding: 18rpx 22rpx; border-radius: 22rpx; border: 1rpx solid var(--bd-live-border); background: var(--bd-live-bg); text-align: left; transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1); }
.continue-temp-card::after { border: 0; }
.continue-temp-card:active { transform: scale(.985); }
.continue-temp-card.is-temp-burning { border-color: rgba(249, 115, 22, 0.56); background: radial-gradient(96% 120% at 0% 0%, rgba(251, 146, 60, 0.24), transparent 58%), linear-gradient(135deg, rgba(244, 63, 94, 0.12), rgba(255, 247, 237, 0.52) 68%); box-shadow: inset 0 1rpx 0 rgba(255, 237, 213, 0.72), 0 8rpx 22rpx -14rpx rgba(249, 115, 22, 0.52); }
.continue-temp-card.is-temp-frozen { border-color: rgba(56, 189, 248, 0.58); background: radial-gradient(110% 110% at 50% 0%, rgba(186, 230, 253, 0.44), transparent 62%), linear-gradient(155deg, rgba(125, 211, 252, 0.22), rgba(59, 130, 246, 0.12)); box-shadow: inset 0 1rpx 0 rgba(240, 249, 255, 0.85), 0 8rpx 22rpx -14rpx rgba(56, 189, 248, 0.48); }
.continue-temp-copy { flex: 1; min-width: 0; }
.continue-temp-head { display: flex; align-items: center; gap: 10rpx; flex-wrap: wrap; }
.continue-temp-kicker { color: var(--bd-copy); font-size: 18rpx; font-weight: 760; letter-spacing: 1rpx; }
.continue-temp-badge { padding: 2rpx 10rpx; border-radius: 999rpx; border: 1rpx solid transparent; font-size: 18rpx; font-weight: 720; line-height: 1.3; }
.continue-temp-badge.is-burning { color: #c2410c; background: rgba(249, 115, 22, 0.16); border-color: rgba(249, 115, 22, 0.36); }
.continue-temp-badge.is-frozen { color: #1d4ed8; background: rgba(96, 165, 250, 0.18); border-color: rgba(96, 165, 250, 0.42); }
.continue-temp-badge.is-warm { color: #a16207; background: rgba(234, 179, 8, 0.14); border-color: rgba(234, 179, 8, 0.34); }
.continue-temp-badge.is-cool { color: #0369a1; background: rgba(56, 189, 248, 0.14); border-color: rgba(56, 189, 248, 0.34); }
.continue-temp-title { margin-top: 6rpx; color: var(--bd-title); font-size: 26rpx; font-weight: 750; line-height: 1.3; }
.continue-temp-sub { margin-top: 4rpx; color: var(--bd-copy); font-size: 20rpx; line-height: 1.4; }
.continue-temp-arrow { flex: 0 0 auto; color: var(--bd-title); font-size: 38rpx; opacity: .72; }

.mode-switch { display: flex; gap: 8rpx; margin-top: 22rpx; padding: 6rpx; border-radius: 18rpx; background: var(--bd-chip-bg); }
.mode-chip { flex: 1; min-width: 0; height: 56rpx; line-height: 56rpx; margin: 0; padding: 0; border: none; border-radius: 13rpx; background: transparent; color: var(--bd-chip-fg); font-size: 21rpx; font-weight: 650; transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1); }
.mode-chip::after { border: none; }
.mode-chip:active { transform: scale(.95); }
.mode-chip.active { background: var(--bd-chip-active-bg); color: var(--bd-chip-active-fg); font-weight: 780; box-shadow: 0 4rpx 14rpx rgba(0, 0, 0, .14); }
.board-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 12rpx; margin-top: 24rpx; }
.grid-unit { grid-template-columns: repeat(5, 1fr); }
.grid-chunk { grid-template-columns: repeat(3, 1fr); }
.grid-epic { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.grid-astra { grid-template-columns: 1fr; }
.grid-chunk .board-cell { height: 110rpx; }
.grid-epic .board-cell { height: 150rpx; }
.grid-epic .cell-no { font-size: 30rpx; letter-spacing: 1rpx; }
.grid-epic .cell-meta { font-size: 20rpx; }
.grid-astra .board-cell { flex-direction: row; gap: 16rpx; height: 118rpx; }
.grid-astra .cell-no { font-size: 28rpx; letter-spacing: 1rpx; }
.grid-astra .cell-meta { margin-top: 0; font-size: 21rpx; }
.board-cell { position: relative; overflow: hidden; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 96rpx; margin: 0; padding: 0; border-radius: 18rpx; border: 1rpx solid var(--bd-cell-border); background: var(--bd-cell-bg); color: var(--bd-cell-fg); transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1); }
.board-cell:active { transform: scale(.95); }
.cell-no { font-size: 24rpx; font-weight: 700; line-height: 1.15; }
.rank-dot { position: absolute; top: 9rpx; right: 9rpx; width: 13rpx; height: 13rpx; border-radius: 50%; box-shadow: 0 0 0 2rpx rgba(255, 255, 255, .55), 0 2rpx 6rpx rgba(10, 16, 30, .28); }
.temp-badge { position: absolute; top: 5rpx; left: 7rpx; font-size: 15rpx; font-weight: 760; line-height: 1; font-variant-numeric: tabular-nums; pointer-events: none; }
.grid-astra .rank-dot { top: 14rpx; right: 16rpx; width: 15rpx; height: 15rpx; }
.rank-legend { display: flex; align-items: flex-start; gap: 10rpx; margin-top: 16rpx; color: var(--bd-copy); font-size: 18rpx; line-height: 1.5; }
.rank-legend-dot { flex: 0 0 auto; width: 12rpx; height: 12rpx; margin-top: 5rpx; border-radius: 50%; background: linear-gradient(135deg, var(--accent), var(--accent-2)); box-shadow: 0 0 0 2rpx rgba(255, 255, 255, .5); }
.cell-meta { margin-top: 3rpx; font-size: 17rpx; font-variant-numeric: tabular-nums; opacity: .82; }
.cell-meta.is-frozen-meta { font-weight: 700; opacity: .96; }
.board-cell.is-active { border-color: var(--bd-live-border); background: var(--bd-live-bg); color: var(--bd-live-fg); }
.board-cell.is-done { border-color: var(--bd-done-border); background: var(--bd-done-bg); color: var(--bd-done-fg); }
.board-cell.is-done .cell-meta { opacity: 1; font-weight: 650; }
.board-cell.is-inherited { border-color: var(--bd-done-border); background: transparent; color: var(--bd-done-fg); }
.board-cell.is-inherited .cell-meta { opacity: .9; font-weight: 650; }
.board-cell.is-recommend { border-color: var(--bd-live-border); border-style: dashed; background: var(--bd-live-bg); color: var(--bd-live-fg); }
.board-cell.is-recommend .cell-meta { opacity: 1; font-weight: 700; }
.board-cell.has-temp { border-color: var(--temp-border, var(--bd-cell-border)); box-shadow: inset 0 2rpx 0 var(--temp-border, transparent); }
.board-cell.has-temp .cell-no { color: var(--text); }
.board-cell.is-temp-burning { color: var(--temp-color, #FF6B4A); }
.board-cell.is-temp-frozen { color: var(--temp-color, #93C5FD); }

.theme-lesson { border-color: rgba(104, 112, 220, .26); background: radial-gradient(110% 92% at 100% -18%, rgba(126, 138, 236, .18), transparent 62%), linear-gradient(155deg, rgba(118, 128, 226, .10), rgba(255, 255, 255, 0) 62%); }
.theme-unit { border-color: rgba(96, 160, 220, .34); background: radial-gradient(120% 90% at 100% -12%, rgba(96, 170, 220, .32), transparent 62%), linear-gradient(155deg, rgba(110, 160, 225, .20), rgba(110, 215, 205, .10) 58%, rgba(255, 255, 255, 0)); }
.theme-unit .deco-orb { top: -190rpx; right: -120rpx; background: rgba(86, 158, 214, .55); opacity: .5; }
.theme-unit .deco-lines { background-image: repeating-linear-gradient(90deg, rgba(70, 140, 200, .20) 0 1rpx, transparent 1rpx 10%); opacity: .75; }
.theme-chunk { border-color: rgba(198, 148, 54, .38); background: radial-gradient(120% 110% at 0% 0%, rgba(224, 146, 42, .46), transparent 60%), radial-gradient(100% 90% at 102% 108%, rgba(246, 186, 92, .34), transparent 64%), linear-gradient(150deg, rgba(226, 168, 82, .34), rgba(226, 168, 82, .22)); }
.theme-chunk .deco-orb { bottom: -210rpx; left: -150rpx; background: rgba(214, 156, 76, .55); opacity: .45; }
.theme-chunk .deco-lines { background-image: repeating-linear-gradient(90deg, rgba(176, 118, 40, .18) 0 1rpx, transparent 1rpx 20%); opacity: .8; }
.theme-epic {
  border-color: rgba(255, 110, 80, .34);
  background: radial-gradient(82% 64% at 50% -18%, rgba(255, 80, 52, .40), transparent 66%), radial-gradient(72% 70% at 108% 108%, rgba(140, 18, 42, .58), transparent 72%), linear-gradient(160deg, #1A0810 0%, #23090F 46%, #0A0407 100%);
  box-shadow: 0 22rpx 50rpx rgba(28, 2, 6, .55), inset 0 0 80rpx rgba(255, 66, 40, .12);
  -webkit-backdrop-filter: none; backdrop-filter: none;
  --bd-title: #FFE2D9; --bd-copy: rgba(255, 209, 198, .64); --bd-line: rgba(255, 120, 90, .22); --bd-best: #FFA184; --bd-kicker: #FF8C68;
  --bd-chip-bg: rgba(255, 255, 255, .06); --bd-chip-fg: rgba(255, 214, 203, .62); --bd-chip-active-bg: rgba(255, 96, 62, .26); --bd-chip-active-fg: #FFD2C2;
  --bd-cell-bg: rgba(255, 255, 255, .045); --bd-cell-border: rgba(255, 120, 90, .20); --bd-cell-fg: rgba(255, 214, 203, .64);
  --bd-live-bg: rgba(255, 86, 56, .16); --bd-live-border: rgba(255, 110, 80, .48); --bd-live-fg: #FF9C7C;
  --bd-done-bg: rgba(255, 92, 50, .22); --bd-done-border: rgba(255, 132, 92, .58); --bd-done-fg: #FFC9B7;
}
.theme-epic .deco-orb { top: -230rpx; left: -80rpx; background: rgba(255, 78, 48, .60); opacity: .5; animation: epic-breathe 7s ease-in-out infinite; }
.theme-epic .deco-ring { top: 40rpx; right: -170rpx; border-color: rgba(255, 120, 90, .16); box-shadow: inset 0 0 60rpx rgba(255, 80, 50, .10); opacity: 1; }
.theme-epic .deco-bar { background: repeating-linear-gradient(135deg, rgba(255, 122, 76, .85) 0 14rpx, rgba(255, 122, 76, 0) 14rpx 28rpx); opacity: .45; }
.theme-epic .deco-word { color: rgba(255, 120, 90, .085); opacity: 1; animation: epic-breathe 9s ease-in-out infinite; }
.theme-epic .board-cell { box-shadow: inset 0 0 24rpx rgba(255, 70, 40, .10); }

.theme-astra {
  border-color: rgba(126, 168, 255, .34);
  background: radial-gradient(62% 52% at 16% 8%, rgba(96, 140, 255, .34), transparent 66%), radial-gradient(56% 56% at 86% 24%, rgba(168, 96, 255, .32), transparent 66%), radial-gradient(74% 64% at 50% 114%, rgba(38, 172, 200, .26), transparent 72%), linear-gradient(165deg, #05070F 0%, #0A1030 46%, #04050F 100%);
  box-shadow: 0 22rpx 52rpx rgba(2, 6, 20, .58), inset 0 0 80rpx rgba(86, 140, 255, .14);
  -webkit-backdrop-filter: none; backdrop-filter: none;
  --bd-title: #EAF2FF; --bd-copy: rgba(206, 224, 255, .66); --bd-line: rgba(130, 170, 255, .22); --bd-best: #8FD0FF; --bd-kicker: #8CC2FF;
  --bd-chip-bg: rgba(255, 255, 255, .05); --bd-chip-fg: rgba(200, 220, 255, .62); --bd-chip-active-bg: rgba(110, 160, 255, .22); --bd-chip-active-fg: #CFE4FF;
  --bd-cell-bg: rgba(255, 255, 255, .045); --bd-cell-border: rgba(130, 170, 255, .22); --bd-cell-fg: rgba(200, 220, 255, .68);
  --bd-live-bg: rgba(90, 150, 255, .18); --bd-live-border: rgba(126, 186, 255, .52); --bd-live-fg: #A9D4FF;
  --bd-done-bg: rgba(70, 140, 255, .22); --bd-done-border: rgba(120, 190, 255, .55); --bd-done-fg: #B7E0FF;
}
.theme-astra .deco-stars {
  opacity: .9;
  background-image:
    radial-gradient(2.2rpx 2.2rpx at 12% 24%, rgba(255, 255, 255, .95), transparent 62%),
    radial-gradient(1.8rpx 1.8rpx at 62% 68%, rgba(206, 228, 255, .85), transparent 62%),
    radial-gradient(1.6rpx 1.6rpx at 84% 18%, rgba(255, 255, 255, .8), transparent 62%),
    radial-gradient(2rpx 2rpx at 34% 82%, rgba(190, 220, 255, .75), transparent 62%),
    radial-gradient(1.4rpx 1.4rpx at 48% 38%, rgba(255, 255, 255, .7), transparent 62%);
  background-size: 180rpx 180rpx, 240rpx 240rpx, 300rpx 300rpx, 210rpx 210rpx, 150rpx 150rpx;
  animation: twinkle 6.5s ease-in-out infinite;
}
.theme-astra .deco-orb { bottom: -240rpx; left: -120rpx; background: rgba(52, 150, 255, .55); opacity: .45; animation: epic-breathe 9s ease-in-out infinite; }
.theme-astra .deco-ring { width: 620rpx; height: 620rpx; top: -150rpx; right: -230rpx; border-color: rgba(120, 180, 255, .18); border-top-color: rgba(160, 214, 255, .55); opacity: 1; animation: astra-spin 28s linear infinite; }
.theme-astra .deco-word { bottom: -56rpx; color: rgba(130, 180, 255, .075); text-shadow: 0 0 40rpx rgba(90, 150, 255, .30); opacity: 1; }
.theme-astra .board-cell { height: 148rpx; border-radius: 22rpx; box-shadow: inset 0 0 30rpx rgba(90, 150, 255, .10); }
.theme-astra .cell-no { font-size: 34rpx; font-weight: 800; letter-spacing: 10rpx; text-shadow: 0 0 20rpx rgba(120, 180, 255, .45); }
.theme-astra .cell-meta { font-size: 20rpx; letter-spacing: 1rpx; }

@keyframes deco-in { from { opacity: 0; } to { opacity: 1; } }
@keyframes epic-breathe { 0%, 100% { opacity: .35; } 50% { opacity: .78; } }
@keyframes astra-spin { to { transform: rotate(360deg); } }
@keyframes twinkle { 0%, 100% { opacity: .55; } 50% { opacity: 1; } }
</style>

<style>
html[data-theme="dark"] .words-panel .temp-summary-pill.is-burning,
html.has-photo.photo-dark .words-panel .temp-summary-pill.is-burning {
  color: #FDBA74;
  background: rgba(255, 107, 74, 0.22);
  border-color: rgba(255, 107, 74, 0.44);
}
html[data-theme="dark"] .words-panel .temp-summary-pill.is-frozen,
html.has-photo.photo-dark .words-panel .temp-summary-pill.is-frozen {
  color: #BAE6FD;
  background: rgba(147, 197, 253, 0.22);
  border-color: rgba(147, 197, 253, 0.46);
}
html.is-wide .words-panel .section-title { margin-top: 26rpx; }
html.is-wide .words-panel .grid-lesson,
html.is-wide .words-panel .grid-unit { grid-template-columns: repeat(auto-fill, minmax(56px, 1fr)); }
html.is-wide .words-panel .board-cell { height: 104rpx; }
html.is-wide .words-panel .board-grid { gap: 14rpx; }
html.is-tablet.is-landscape .words-panel .section-title { margin-top: 22rpx; }
html.is-tablet.is-landscape .words-panel .board-grid { gap: 10rpx; margin-top: 18rpx; }
html.is-tablet.is-landscape .words-panel .board-cell { height: 88rpx; }
html.is-tablet.is-landscape .words-panel .board-copy { display: none; }
</style>
