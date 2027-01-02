<template>
  <view class="lib-section">
    <!-- SM-2 回炉复习总览卡 -->
    <view class="lib-sm2-card glass-card">
      <view class="lib-sm2-top">
        <view class="lib-sm2-copy">
          <view class="lib-sm2-title">SM-2 难句遗忘曲线回炉</view>
          <view class="lib-sm2-sub">与背词同款间隔调度 · 优先推送到期与易错硬骨头</view>
        </view>
        <button
          class="lib-review-btn"
          :class="{ 'is-idle': syntax.dueCount === 0 }"
          @click="handleStartReview"
        >
          <text>{{ syntax.dueCount > 0 ? `今日回炉 ${syntax.dueCount} 句` : '今日已清零' }}</text>
        </button>
      </view>

      <view class="lib-stats-row">
        <view class="lib-stat">
          <text class="lib-stat-val serif is-due">{{ syntax.dueCount }}</text>
          <text class="lib-stat-label">待复习</text>
        </view>
        <view class="lib-stat">
          <text class="lib-stat-val serif is-new">{{ syntax.newCount }}</text>
          <text class="lib-stat-label">新句</text>
        </view>
        <view class="lib-stat">
          <text class="lib-stat-val serif is-mastered">{{ syntax.masteredCount }}</text>
          <text class="lib-stat-label">已掌握</text>
        </view>
        <view class="lib-stat">
          <text class="lib-stat-val serif is-custom">{{ syntax.customCount }}</text>
          <text class="lib-stat-label">我的拆句</text>
        </view>
      </view>
    </view>

    <!-- 多维筛选条：状态 / 语法考点 / 难度 -->
    <view class="lib-filters glass-card">
      <view class="lib-filter-row" data-horizontal-scroll>
        <button
          v-for="opt in STATUS_OPTIONS"
          :key="opt.id"
          class="lib-pill"
          :class="{ on: statusFilter === opt.id }"
          @click="pickStatus(opt.id)"
        >
          <text>{{ opt.label }}</text>
        </button>
      </view>

      <view class="lib-filter-row" data-horizontal-scroll>
        <button
          class="lib-pill is-tag"
          :class="{ on: tagFilter === 'all' }"
          @click="pickTag('all')"
        >全部考点</button>
        <button
          v-for="t in SYNTAX_TAG_META"
          :key="t.id"
          class="lib-pill is-tag"
          :class="{ on: tagFilter === t.id }"
          @click="pickTag(t.id)"
        >{{ t.short }}</button>
      </view>

      <view class="lib-filter-row" data-horizontal-scroll>
        <button
          v-for="d in DIFF_OPTIONS"
          :key="d.id"
          class="lib-pill is-diff"
          :class="{ on: diffFilter === d.id }"
          @click="pickDiff(d.id)"
        >{{ d.label }}</button>
      </view>
    </view>

    <!-- 难句列表 -->
    <view v-if="filteredSentences.length > 0" class="lib-list">
      <view
        v-for="item in filteredSentences"
        :key="item.id"
        class="lib-item glass-card"
        role="button"
        @click="openSentence(item.id)"
      >
        <view class="lib-item-head">
          <view class="lib-item-badges">
            <text class="lib-topic-chip" :class="{ 'is-custom': item.source === 'custom' }">{{ item.topicLabel }}</text>
            <text class="lib-diff-chip" :class="`is-d${item.difficulty}`">{{ '★'.repeat(item.difficulty) }}</text>
            <text class="lib-status-chip" :class="`is-${syntax.statusOf(item.id)}`">{{ formatStatus(item.id) }}</text>
          </view>
          <button
            v-if="item.source === 'custom'"
            class="lib-del-btn"
            aria-label="删除自定义长难句"
            @click.stop="confirmDelete(item)"
          >
            <AppIcon name="trash" :size="14" />
          </button>
        </view>

        <view class="lib-item-en serif">{{ item.sentence }}</view>
        <view class="lib-item-zh">{{ item.idiomaticZh }}</view>

        <view class="lib-item-foot">
          <view class="lib-item-tags">
            <text v-for="(tag, tIdx) in item.tagLabels.slice(0, 3)" :key="tIdx" class="lib-mini-tag"># {{ tag }}</text>
          </view>
          <text class="lib-enter-hint">去拆解 ›</text>
        </view>
      </view>
    </view>

    <view v-else class="lib-empty glass-card">
      <view class="lib-empty-title">当前筛选条件下暂无难句</view>
      <view class="lib-empty-sub">可以重置筛选，或者去「随手拆句」粘贴真题长难句存入题库。</view>
      <button class="secondary-button lib-reset-btn" @click="resetFilters">重置筛选</button>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import { useSettingsStore } from '@/stores/settings';
import { useSyntaxStore } from '@/stores/syntax';
import { playTapFeedback } from '@/utils/feedback';
import { SYNTAX_TAG_META, type SyntaxGrammarTag, type SyntaxSentence } from '@/utils/syntaxLab';

const props = defineProps<{
  initialTag?: SyntaxGrammarTag | 'all';
}>();

const syntax = useSyntaxStore();
const settings = useSettingsStore();

type StatusFilter = 'all' | 'due' | 'new' | 'mastered' | 'custom';
type DiffFilter = 0 | 1 | 2 | 3;

const STATUS_OPTIONS: ReadonlyArray<{ id: StatusFilter; label: string }> = [
  { id: 'all', label: '全部状态' },
  { id: 'due', label: '待复习' },
  { id: 'new', label: '新句' },
  { id: 'mastered', label: '已掌握' },
  { id: 'custom', label: '我的自定义' }
];

const DIFF_OPTIONS: ReadonlyArray<{ id: DiffFilter; label: string }> = [
  { id: 0, label: '全部难度' },
  { id: 1, label: '★ 基础' },
  { id: 2, label: '★★ 标准' },
  { id: 3, label: '★★★ 硬骨头' }
];

const statusFilter = ref<StatusFilter>('all');
const tagFilter = ref<SyntaxGrammarTag | 'all'>(props.initialTag || 'all');
const diffFilter = ref<DiffFilter>(0);

watch(() => props.initialTag, (next) => {
  if (next) tagFilter.value = next;
});

const filteredSentences = computed<SyntaxSentence[]>(() => {
  return syntax.allSentences.filter((item) => {
    const st = syntax.statusOf(item.id);
    if (statusFilter.value === 'due' && st !== 'due') return false;
    if (statusFilter.value === 'new' && st !== 'new') return false;
    if (statusFilter.value === 'mastered' && st !== 'mastered') return false;
    if (statusFilter.value === 'custom' && item.source !== 'custom') return false;
    if (tagFilter.value !== 'all' && !item.tags.includes(tagFilter.value)) return false;
    if (diffFilter.value !== 0 && item.difficulty !== diffFilter.value) return false;
    return true;
  });
});

function pickStatus(id: StatusFilter) {
  statusFilter.value = id;
  if (settings.haptic) void playTapFeedback();
}
function pickTag(id: SyntaxGrammarTag | 'all') {
  tagFilter.value = id;
  if (settings.haptic) void playTapFeedback();
}
function pickDiff(id: DiffFilter) {
  diffFilter.value = id;
  if (settings.haptic) void playTapFeedback();
}
function resetFilters() {
  statusFilter.value = 'all';
  tagFilter.value = 'all';
  diffFilter.value = 0;
  if (settings.haptic) void playTapFeedback();
}

function formatStatus(sentenceId: string): string {
  const st = syntax.statusOf(sentenceId);
  const card = syntax.cardOf(sentenceId);
  if (st === 'due') return '待回炉';
  if (st === 'mastered') return card && card.interval > 0 ? `已掌握 · ${card.interval}天` : '已掌握';
  if (st === 'learning') return '巩固中';
  return '新句';
}

function openSentence(id: string) {
  if (settings.haptic) void playTapFeedback();
  syntax.openSentenceInWorkshop(id);
}

function handleStartReview() {
  if (settings.haptic) void playTapFeedback();
  if (!syntax.startReviewRound()) {
    uni.showToast({ title: '今日暂无到期难句，去拆一句新句吧', icon: 'none', duration: 1500 });
  }
}

function confirmDelete(item: SyntaxSentence) {
  if (settings.haptic) void playTapFeedback();
  uni.showModal({
    title: '删除自定义难句',
    content: '删除后会同时移除它的 SM-2 复习记录，确认删除？',
    success: (res) => {
      if (res.confirm) {
        syntax.deleteCustomSentence(item.id);
        uni.showToast({ title: '已删除', icon: 'none', duration: 1200 });
      }
    }
  });
}
</script>

<style scoped>
.lib-section { display: flex; flex-direction: column; gap: 16rpx; }

.lib-sm2-card { padding: 24rpx; display: flex; flex-direction: column; gap: 18rpx; }
.lib-sm2-top { display: flex; align-items: center; justify-content: space-between; gap: 14rpx; }
.lib-sm2-copy { flex: 1; min-width: 0; }
.lib-sm2-title { font-size: 29rpx; font-weight: 760; color: var(--text); }
.lib-sm2-sub { margin-top: 6rpx; font-size: 21rpx; color: var(--text-secondary); line-height: 1.4; }
.lib-review-btn {
  flex: 0 0 auto;
  margin: 0;
  padding: 12rpx 22rpx;
  border-radius: 999rpx;
  border: 0;
  background: var(--accent-gradient);
  color: var(--accent-contrast);
  font-size: 22rpx;
  font-weight: 750;
  box-shadow: 0 8rpx 18rpx -6rpx var(--glow);
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.lib-review-btn::after { border: 0; }
.lib-review-btn:active { transform: scale(.95); }
.lib-review-btn.is-idle {
  background: var(--surface-soft);
  color: var(--text-secondary);
  border: 1rpx solid var(--line);
  box-shadow: none;
}

.lib-stats-row { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10rpx; }
.lib-stat {
  padding: 14rpx 8rpx;
  border-radius: 16rpx;
  background: var(--surface-soft);
  border: 1rpx solid var(--line);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4rpx;
}
.lib-stat-val { font-size: 32rpx; font-weight: 760; font-variant-numeric: tabular-nums; }
.lib-stat-val.is-due { color: #e11d48; }
.lib-stat-val.is-new { color: var(--accent-ink); }
.lib-stat-val.is-mastered { color: #059669; }
.lib-stat-val.is-custom { color: #d97706; }
.lib-stat-label { font-size: 19rpx; color: var(--text-secondary); }

.lib-filters { padding: 16rpx 18rpx; display: flex; flex-direction: column; gap: 12rpx; }
.lib-filter-row { display: flex; align-items: center; gap: 10rpx; overflow-x: auto; padding-bottom: 2rpx; }
.lib-pill {
  flex: 0 0 auto;
  margin: 0;
  padding: 8rpx 18rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 20rpx;
  font-weight: 680;
  white-space: nowrap;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.lib-pill::after { border: 0; }
.lib-pill:active { transform: scale(.94); }
.lib-pill.on {
  border-color: rgba(var(--accent-rgb), 0.42);
  background: rgba(var(--accent-rgb), 0.18);
  color: var(--accent-ink);
  font-weight: 740;
}

.lib-list { display: flex; flex-direction: column; gap: 14rpx; }
.lib-item {
  padding: 20rpx 22rpx;
  display: flex;
  flex-direction: column;
  gap: 10rpx;
  cursor: pointer;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.lib-item:active { transform: scale(.985); }
.lib-item-head { display: flex; align-items: center; justify-content: space-between; gap: 10rpx; }
.lib-item-badges { display: flex; align-items: center; flex-wrap: wrap; gap: 8rpx; }
.lib-topic-chip,
.lib-diff-chip,
.lib-status-chip {
  padding: 3rpx 11rpx;
  border-radius: 999rpx;
  font-size: 18rpx;
  font-weight: 720;
}
.lib-topic-chip { background: rgba(var(--accent-rgb), 0.14); color: var(--accent-ink); }
.lib-topic-chip.is-custom { background: rgba(245, 158, 11, 0.16); color: #b45309; }
.lib-diff-chip.is-d1 { background: rgba(16, 185, 129, 0.14); color: #047857; }
.lib-diff-chip.is-d2 { background: rgba(245, 158, 11, 0.15); color: #b45309; }
.lib-diff-chip.is-d3 { background: rgba(239, 68, 68, 0.14); color: #b91c1c; }
.lib-status-chip.is-new { background: var(--surface-soft); color: var(--text-secondary); border: 1rpx solid var(--line); }
.lib-status-chip.is-due { background: rgba(244, 63, 94, 0.16); color: #e11d48; }
.lib-status-chip.is-learning { background: rgba(245, 158, 11, 0.16); color: #b45309; }
.lib-status-chip.is-mastered { background: rgba(16, 185, 129, 0.16); color: #047857; }

.lib-del-btn {
  margin: 0;
  width: 48rpx;
  height: 48rpx;
  padding: 0;
  border-radius: 14rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--danger);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.lib-del-btn::after { border: 0; }
.lib-del-btn:active { transform: scale(.92); }

.lib-item-en { font-size: 25rpx; line-height: 1.55; color: var(--text); font-weight: 600; }
.lib-item-zh { font-size: 22rpx; line-height: 1.5; color: var(--text-secondary); }
.lib-item-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
  padding-top: 8rpx;
  border-top: 1rpx solid var(--line);
}
.lib-item-tags { display: flex; flex-wrap: wrap; gap: 8rpx; min-width: 0; }
.lib-mini-tag { font-size: 18rpx; color: var(--text-secondary); }
.lib-enter-hint { flex: 0 0 auto; font-size: 21rpx; font-weight: 740; color: var(--accent-ink); }

.lib-empty { padding: 40rpx 26rpx; text-align: center; display: flex; flex-direction: column; align-items: center; gap: 12rpx; }
.lib-empty-title { font-size: 27rpx; font-weight: 740; color: var(--text); }
.lib-empty-sub { font-size: 22rpx; color: var(--text-secondary); line-height: 1.5; }
.lib-reset-btn { margin-top: 8rpx; min-height: 74rpx; padding: 0 30rpx; font-size: 22rpx; }
</style>

<style>
html[data-theme="dark"] .syntax-panel .lib-stat-val.is-due,
html.has-photo.photo-dark .syntax-panel .lib-stat-val.is-due,
html[data-theme="dark"] .syntax-panel .lib-status-chip.is-due,
html.has-photo.photo-dark .syntax-panel .lib-status-chip.is-due,
html[data-theme="dark"] .syntax-panel .lib-diff-chip.is-d3,
html.has-photo.photo-dark .syntax-panel .lib-diff-chip.is-d3 { color: #fda4af; }

html[data-theme="dark"] .syntax-panel .lib-stat-val.is-mastered,
html.has-photo.photo-dark .syntax-panel .lib-stat-val.is-mastered,
html[data-theme="dark"] .syntax-panel .lib-status-chip.is-mastered,
html.has-photo.photo-dark .syntax-panel .lib-status-chip.is-mastered,
html[data-theme="dark"] .syntax-panel .lib-diff-chip.is-d1,
html.has-photo.photo-dark .syntax-panel .lib-diff-chip.is-d1 { color: #6ee7b7; }

html[data-theme="dark"] .syntax-panel .lib-stat-val.is-custom,
html.has-photo.photo-dark .syntax-panel .lib-stat-val.is-custom,
html[data-theme="dark"] .syntax-panel .lib-topic-chip.is-custom,
html.has-photo.photo-dark .syntax-panel .lib-topic-chip.is-custom,
html[data-theme="dark"] .syntax-panel .lib-diff-chip.is-d2,
html.has-photo.photo-dark .syntax-panel .lib-diff-chip.is-d2,
html[data-theme="dark"] .syntax-panel .lib-status-chip.is-learning,
html.has-photo.photo-dark .syntax-panel .lib-status-chip.is-learning { color: #fcd34d; }

html.glass-off .syntax-panel .lib-sm2-card,
html.glass-off .syntax-panel .lib-filters,
html.glass-off .syntax-panel .lib-item,
html.glass-off .syntax-panel .lib-empty { background: var(--surface-strong); }
</style>
