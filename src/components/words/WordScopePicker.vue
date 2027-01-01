<template>
  <view class="scope-card glass-card fade-up">
    <view class="scope-head">
      <view>
        <view class="scope-title">选择要看的课文</view>
        <view class="scope-copy">选择一课查看词义和发音，不写进背诵进度。</view>
      </view>
    </view>

    <view class="scope-actions">
      <text class="scope-picked">当前 Lesson {{ lesson }} · {{ poolCount }} 词</text>
    </view>

    <view class="scope-grid">
      <view v-for="unit in units" :key="unit" class="scope-row">
        <text class="scope-unit">U{{ unit }}</text>
        <view class="scope-lessons">
          <button
            v-for="item in lessonsOf(unit)"
            :key="item"
            class="scope-chip"
            :class="{ on: item === lesson, done: lessonStatus(item).left === 0 }"
            :aria-pressed="item === lesson"
            @click="emit('select-lesson', item)"
          >
            <text class="chip-name">L{{ item }}</text>
            <text class="chip-sub">{{ lessonStatus(item).total }} 词</text>
          </button>
        </view>
      </view>
    </view>

    <button class="primary-button scope-next" @click="emit('open-words')">开始看单词 · {{ poolCount }} 词</button>
    <view class="hint">每次从首页进入都会先选范围；看单词不记录成绩，也不改动掌握状态。</view>
  </view>
</template>

<script setup lang="ts">
import { LESSONS_PER_UNIT } from '@/utils/scopes';

defineProps<{
  units: number[];
  lesson: number;
  poolCount: number;
  lessonStatus: (lessonNum: number) => { total: number; left: number };
}>();

const emit = defineEmits<{
  'select-lesson': [lessonNum: number];
  'open-words': [];
}>();

function lessonsOf(unit: number) {
  return Array.from({ length: LESSONS_PER_UNIT }, (_, offset) => (unit - 1) * LESSONS_PER_UNIT + offset + 1);
}
</script>

<style scoped>
.scope-card { padding: 28rpx 24rpx 24rpx; }
.scope-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16rpx; }
.scope-title { font-size: 33rpx; font-weight: 750; }
.scope-copy { margin-top: 8rpx; color: var(--text-secondary); font-size: 21rpx; line-height: 1.55; }
.scope-actions { display: flex; align-items: center; margin-top: 22rpx; }
.scope-picked { margin-left: auto; color: var(--accent-ink); font-size: 20rpx; font-weight: 650; }
.scope-grid { display: flex; flex-direction: column; gap: 12rpx; margin-top: 18rpx; }
.scope-row { display: flex; align-items: center; gap: 10rpx; }
.scope-unit { flex: 0 0 46rpx; color: var(--text-secondary); font-size: 19rpx; font-weight: 750; letter-spacing: .5rpx; }
.scope-lessons { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10rpx; flex: 1; min-width: 0; }
.scope-chip { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2rpx; height: 76rpx; margin: 0; padding: 0; border-radius: 16rpx; border: 1rpx solid var(--line); background: var(--surface-soft); color: var(--text-secondary); transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), border-color 160ms ease, background 160ms ease; }
.scope-chip:active { transform: scale(.95); }
.scope-chip::after { border: 0; }
.scope-chip.on { border-color: var(--accent-ink); background: var(--accent-gradient-soft); color: var(--accent-ink); box-shadow: 0 0 0 2rpx var(--glow); }
.scope-chip.done:not(.on) { opacity: .55; }
.chip-name { font-size: 22rpx; font-weight: 750; }
.chip-sub { font-size: 15rpx; font-variant-numeric: tabular-nums; opacity: .78; }
.scope-next { width: 100%; margin-top: 24rpx; }
.hint { margin-top: 16rpx; color: var(--text-secondary); font-size: 20rpx; line-height: 1.6; }
</style>

<style>
html.is-wide .words-page .scope-card { max-width: 1080px; }
html.is-wide .words-page .scope-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14rpx 28rpx;
}
html.is-wide .words-page .scope-row { min-width: 0; }
</style>
