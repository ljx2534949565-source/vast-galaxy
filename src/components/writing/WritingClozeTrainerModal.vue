<template>
  <GlassModal
    :open="open"
    :title="completed ? '今日写作默写已完成' : '写作挖空默写 · SM-2 闪卡'"
    aria-label="写作挖空默写训练"
    max-width="720rpx"
    wide-max-width="880rpx"
    max-height="88vh"
    :glow-bar="true"
    overlay-id="writing-cloze-trainer-modal"
    @close="emit('close')"
  >
    <!-- 完成总结态 -->
    <view v-if="completed" class="wct-done">
      <view class="wct-done-icon"><AppIcon name="sparkles" :size="36" /></view>
      <view class="wct-done-title">本轮 {{ sessionRatedCount }} 条高分语料已练完！</view>
      <view class="wct-done-sub">
        SM-2 遗忘曲线已自动排好下次默写节奏，把考场高频表达练成下笔即出的肌肉记忆。
      </view>
      <view class="wct-done-stats">
        <view class="wct-stat is-known">
          <text class="wct-stat-num serif">{{ stats.known }}</text>
          <text class="wct-stat-lbl">熟练</text>
        </view>
        <view class="wct-stat is-fuzzy">
          <text class="wct-stat-num serif">{{ stats.fuzzy }}</text>
          <text class="wct-stat-lbl">模糊</text>
        </view>
        <view class="wct-stat is-forgot">
          <text class="wct-stat-num serif">{{ stats.forgot }}</text>
          <text class="wct-stat-lbl">忘了</text>
        </view>
      </view>
      <button class="primary-button wct-done-btn" @click="emit('close')">返回写作语料库</button>
    </view>

    <!-- 默写训练主舞台 -->
    <view v-else-if="currentTarget" class="wct-body">
      <!-- 顶部进度与模式切换 -->
      <view class="wct-top">
        <view class="wct-meta">
          <text class="wct-prog serif">{{ currentIndex + 1 }} / {{ queue.length }}</text>
          <text class="wct-tag">{{ currentTarget.title }}</text>
          <text v-if="currentTarget.mustRecite" class="wct-star">★ 必背</text>
        </view>

        <view class="wct-mode-seg" role="tablist">
          <button
            class="wct-mode-btn"
            :class="{ 'is-on': trainerMode === 'tap' }"
            @click="trainerMode = 'tap'"
          >点击回想</button>
          <button
            class="wct-mode-btn"
            :class="{ 'is-on': trainerMode === 'type' }"
            @click="trainerMode = 'type'"
          >打字默写</button>
        </view>
      </view>

      <!-- 中文提示栏 -->
      <view v-if="currentTarget.chineseHint" class="wct-hint-card">
        <view class="wct-hint-head">
          <text class="wct-hint-lbl">{{ currentTarget.subtitle || '中文思路提示' }}</text>
          <button class="wct-hint-toggle" @click="showChinese = !showChinese">
            {{ showChinese ? '隐藏中文' : '显示中文' }}
          </button>
        </view>
        <text v-if="showChinese" class="wct-hint-text">{{ currentTarget.chineseHint }}</text>
      </view>

      <!-- 正文挖空展示区（零 v-html） -->
      <view class="wct-stage">
        <view class="wct-stage-head">
          <text class="wct-stage-tip">
            {{ clozeData.usedManualMarkers ? '自定义 [[挖空]] 重点' : '智能高亮核心句型挖空' }}（共 {{ clozeData.blanks.length }} 处）
          </text>
          <button class="wct-reveal-all" @click="toggleRevealAll">
            {{ allRevealed ? '全部隐藏' : '一键全显' }}
          </button>
        </view>

        <view class="wct-passage serif">
          <template v-for="(seg, idx) in clozeData.segments" :key="idx">
            <text v-if="seg.type === 'text'" class="wct-text">{{ seg.text }}</text>
            <text v-else-if="seg.type === 'slot'" class="wct-slot">{{ formatSlotBadge(seg.text) }}</text>
            <button
              v-else
              class="wct-blank"
              :class="{
                'is-revealed': isBlankRevealed(seg.blankIndex ?? 0),
                'is-matched': typingChecked && typingResultMap[seg.blankIndex ?? 0]?.matched,
                'is-almost': typingChecked && typingResultMap[seg.blankIndex ?? 0]?.almost,
                'is-missed': typingChecked && !typingResultMap[seg.blankIndex ?? 0]?.matched && !typingResultMap[seg.blankIndex ?? 0]?.almost
              }"
              @click="toggleSingleBlank(seg.blankIndex ?? 0)"
            >
              {{ isBlankRevealed(seg.blankIndex ?? 0)
                ? seg.text
                : (trainerMode === 'type' && (typedInputs[seg.blankIndex ?? 0] || '').trim()
                  ? `#${(seg.blankIndex ?? 0) + 1} ${typedInputs[seg.blankIndex ?? 0]}`
                  : `#${(seg.blankIndex ?? 0) + 1} 点击揭晓`) }}
            </button>
          </template>
        </view>
      </view>

      <!-- 打字默写输入核对区 -->
      <view v-if="trainerMode === 'type' && clozeData.blanks.length > 0" class="wct-type-box">
        <view
          v-for="(expected, bIdx) in clozeData.blanks"
          :key="`inp-${bIdx}`"
          class="wct-type-row"
        >
          <text class="wct-type-num">#{{ bIdx + 1 }}</text>
          <input
            v-model="typedInputs[bIdx]"
            class="wct-type-input serif"
            placeholder="输入对应的英文高分表达…"
            @confirm="checkTypingAnswers"
          />
          <text
            v-if="typingChecked"
            class="wct-type-badge"
            :class="typingResultMap[bIdx]?.matched ? 'is-ok' : typingResultMap[bIdx]?.almost ? 'is-almost' : 'is-err'"
          >
            {{ typingResultMap[bIdx]?.matched ? '✓ 精准' : typingResultMap[bIdx]?.almost ? '~ 接近' : '✕ 待巩固' }}
          </text>
        </view>

        <view class="wct-type-actions">
          <button class="secondary-button wct-type-btn" @click="clearTyping">清空输入</button>
          <button class="primary-button wct-type-btn" @click="checkTypingAnswers">核对默写答案</button>
        </view>
      </view>

      <!-- SM-2 掌握度评分条 -->
      <view class="wct-grade-bar">
        <view class="wct-grade-prompt">回想完成后评分，由 SM-2 遗忘曲线自动安排下次默写：</view>
        <view class="wct-grade-btns">
          <button class="wct-grade-btn is-forgot" @click="rateCurrent('forgot')">
            <text class="wct-g-title">忘了</text>
            <text class="wct-g-sub">1 天后重默</text>
          </button>
          <button class="wct-grade-btn is-fuzzy" @click="rateCurrent('fuzzy')">
            <text class="wct-g-title">模糊</text>
            <text class="wct-g-sub">短期巩固</text>
          </button>
          <button class="wct-grade-btn is-known" @click="rateCurrent('known')">
            <text class="wct-g-title">熟练</text>
            <text class="wct-g-sub">拉长间隔</text>
          </button>
        </view>
      </view>
    </view>
  </GlassModal>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import GlassModal from '@/components/ui/GlassModal.vue';
import { useSettingsStore } from '@/stores/settings';
import { useWritingVaultStore } from '@/stores/writingVault';
import { playTapFeedback } from '@/utils/feedback';
import type { Grade } from '@/utils/sm2';
import {
  checkClozeTypingMatch,
  parseWritingClozeSegments,
  type WritingRecallTarget
} from '@/utils/writingVault';

const props = withDefaults(defineProps<{
  open: boolean;
  queue: WritingRecallTarget[];
  startIndex?: number;
}>(), {
  startIndex: 0
});

const emit = defineEmits<{
  close: [];
}>();

const vault = useWritingVaultStore();
const settings = useSettingsStore();

const currentIndex = ref(0);
const completed = ref(false);
const trainerMode = ref<'tap' | 'type'>('tap');
const showChinese = ref(true);
const revealedSet = ref<Set<number>>(new Set());
const typedInputs = reactive<Record<number, string>>({});
const typingChecked = ref(false);
const typingResultMap = reactive<Record<number, { matched: boolean; almost: boolean }>>({});
const sessionRatedCount = ref(0);
const stats = reactive({ forgot: 0, fuzzy: 0, known: 0 });

const currentTarget = computed<WritingRecallTarget | null>(() =>
  props.queue[currentIndex.value] ?? null
);

const clozeData = computed(() =>
  parseWritingClozeSegments(currentTarget.value?.text ?? '', 6)
);

const allRevealed = computed(() =>
  clozeData.value.blanks.length > 0 && revealedSet.value.size >= clozeData.value.blanks.length
);

function resetCardState() {
  revealedSet.value = new Set();
  typingChecked.value = false;
  for (const k of Object.keys(typedInputs)) delete typedInputs[Number(k)];
  for (const k of Object.keys(typingResultMap)) delete typingResultMap[Number(k)];
}

watch(
  () => props.open,
  (val) => {
    if (val) {
      currentIndex.value = Math.max(0, Math.min(props.queue.length - 1, props.startIndex));
      completed.value = props.queue.length === 0;
      sessionRatedCount.value = 0;
      stats.forgot = 0;
      stats.fuzzy = 0;
      stats.known = 0;
      resetCardState();
    }
  }
);

function formatSlotBadge(name: string): string {
  return `{{${name}}}`;
}

function isBlankRevealed(index: number): boolean {
  return revealedSet.value.has(index);
}

function toggleSingleBlank(index: number) {
  if (settings.haptic) void playTapFeedback();
  const next = new Set(revealedSet.value);
  if (next.has(index)) next.delete(index);
  else next.add(index);
  revealedSet.value = next;
}

function toggleRevealAll() {
  if (settings.haptic) void playTapFeedback();
  if (allRevealed.value) {
    revealedSet.value = new Set();
  } else {
    revealedSet.value = new Set(clozeData.value.blanks.map((_, idx) => idx));
  }
}

function clearTyping() {
  typingChecked.value = false;
  for (const k of Object.keys(typedInputs)) delete typedInputs[Number(k)];
  for (const k of Object.keys(typingResultMap)) delete typingResultMap[Number(k)];
}

function checkTypingAnswers() {
  if (settings.haptic) void playTapFeedback();
  const blanks = clozeData.value.blanks;
  const revealed = new Set<number>();
  blanks.forEach((expected, idx) => {
    typingResultMap[idx] = checkClozeTypingMatch(typedInputs[idx] || '', expected);
    revealed.add(idx);
  });
  revealedSet.value = revealed;
  typingChecked.value = true;
}

function rateCurrent(grade: Grade) {
  const cur = currentTarget.value;
  if (!cur) return;
  if (settings.haptic) void playTapFeedback();

  const updated = vault.gradeTarget(cur.id, cur.kind, grade);
  stats[grade] += 1;
  sessionRatedCount.value += 1;

  uni.showToast({
    title: grade === 'forgot'
      ? '已记入明天重默'
      : `已记录 · ${updated.interval} 天后再默写`,
    icon: 'none',
    duration: 1100
  });

  if (currentIndex.value + 1 >= props.queue.length) {
    completed.value = true;
  } else {
    currentIndex.value += 1;
    resetCardState();
  }
}
</script>

<style scoped>
.wct-body {
  margin-top: 16rpx;
  display: flex;
  flex-direction: column;
  gap: 16rpx;
}

.wct-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
  flex-wrap: wrap;
}
.wct-meta { display: flex; align-items: center; gap: 8rpx; flex-wrap: wrap; }
.wct-prog {
  padding: 4rpx 12rpx;
  border-radius: 999rpx;
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
  font-size: 20rpx;
  font-weight: 760;
}
.wct-tag {
  padding: 4rpx 12rpx;
  border-radius: 999rpx;
  background: var(--surface-soft);
  border: 1rpx solid var(--line);
  font-size: 20rpx;
  font-weight: 700;
  color: var(--text);
}
.wct-star {
  padding: 4rpx 10rpx;
  border-radius: 999rpx;
  background: rgba(245, 158, 11, 0.16);
  color: #b45309;
  font-size: 18rpx;
  font-weight: 740;
}

.wct-mode-seg {
  display: inline-flex;
  padding: 4rpx;
  border-radius: 999rpx;
  background: var(--surface-soft);
  border: 1rpx solid var(--line);
}
.wct-mode-btn {
  margin: 0;
  padding: 0 18rpx;
  height: 50rpx;
  line-height: 50rpx;
  border-radius: 999rpx;
  border: 0;
  background: transparent;
  color: var(--text-secondary);
  font-size: 20rpx;
  font-weight: 720;
}
.wct-mode-btn::after { border: 0; }
.wct-mode-btn.is-on {
  background: var(--accent-gradient);
  color: var(--accent-contrast);
}

.wct-hint-card {
  padding: 14rpx 18rpx;
  border-radius: 18rpx;
  background: var(--surface-soft);
  border: 1rpx solid var(--line);
  display: flex;
  flex-direction: column;
  gap: 6rpx;
}
.wct-hint-head { display: flex; align-items: center; justify-content: space-between; gap: 10rpx; }
.wct-hint-lbl { font-size: 20rpx; font-weight: 740; color: var(--accent-ink); }
.wct-hint-toggle {
  margin: 0;
  padding: 4rpx 12rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text-secondary);
  font-size: 18rpx;
  font-weight: 700;
}
.wct-hint-toggle::after { border: 0; }
.wct-hint-text { font-size: 22rpx; line-height: 1.55; color: var(--text-secondary); }

.wct-stage {
  padding: 20rpx;
  border-radius: 22rpx;
  background: var(--surface-soft);
  border: 1rpx solid var(--line);
  display: flex;
  flex-direction: column;
  gap: 12rpx;
  max-height: 36vh;
  overflow-y: auto;
}
.wct-stage-head { display: flex; align-items: center; justify-content: space-between; gap: 10rpx; }
.wct-stage-tip { font-size: 19rpx; color: var(--text-secondary); font-weight: 660; }
.wct-reveal-all {
  margin: 0;
  padding: 5rpx 14rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.36);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-ink);
  font-size: 19rpx;
  font-weight: 720;
}
.wct-reveal-all::after { border: 0; }

.wct-passage {
  font-size: 26rpx;
  line-height: 1.9;
  color: var(--text);
  white-space: pre-wrap;
}
.wct-slot {
  display: inline;
  padding: 2rpx 10rpx;
  margin: 0 3rpx;
  border-radius: 10rpx;
  background: rgba(14, 165, 233, 0.15);
  color: #0284c7;
  font-family: sans-serif;
  font-size: 21rpx;
  font-weight: 700;
}
.wct-blank {
  display: inline-flex;
  align-items: center;
  margin: 2rpx 5rpx;
  padding: 2rpx 14rpx;
  border-radius: 12rpx;
  border: 2rpx dashed rgba(var(--accent-rgb), 0.54);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-ink);
  font-size: 23rpx;
  font-weight: 740;
  line-height: 1.45;
  vertical-align: baseline;
}
.wct-blank::after { border: 0; }
.wct-blank.is-revealed {
  border-style: solid;
  border-color: rgba(16, 185, 129, 0.52);
  background: rgba(16, 185, 129, 0.16);
  color: #047857;
}
.wct-blank.is-matched {
  border-style: solid;
  border-color: #10b981;
  background: rgba(16, 185, 129, 0.22);
  color: #047857;
}
.wct-blank.is-almost {
  border-style: solid;
  border-color: #f59e0b;
  background: rgba(245, 158, 11, 0.20);
  color: #b45309;
}
.wct-blank.is-missed {
  border-style: solid;
  border-color: #ef4444;
  background: rgba(239, 68, 68, 0.16);
  color: #dc2626;
}

/* 打字默写区 */
.wct-type-box {
  display: flex;
  flex-direction: column;
  gap: 10rpx;
  padding: 16rpx;
  border-radius: 18rpx;
  background: var(--surface-soft);
  border: 1rpx solid var(--line);
}
.wct-type-row { display: flex; align-items: center; gap: 10rpx; }
.wct-type-num {
  width: 48rpx;
  flex: 0 0 auto;
  font-size: 20rpx;
  font-weight: 760;
  color: var(--accent-ink);
}
.wct-type-input {
  flex: 1;
  min-width: 0;
  height: 62rpx;
  padding: 0 14rpx;
  border-radius: 12rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text);
  font-size: 22rpx;
}
.wct-type-badge {
  flex: 0 0 auto;
  padding: 4rpx 10rpx;
  border-radius: 999rpx;
  font-size: 18rpx;
  font-weight: 740;
}
.wct-type-badge.is-ok { background: rgba(16, 185, 129, 0.16); color: #047857; }
.wct-type-badge.is-almost { background: rgba(245, 158, 11, 0.16); color: #b45309; }
.wct-type-badge.is-err { background: rgba(239, 68, 68, 0.16); color: #dc2626; }

.wct-type-actions { display: grid; grid-template-columns: 0.8fr 1.4fr; gap: 10rpx; margin-top: 4rpx; }
.wct-type-btn { margin: 0; min-height: 68rpx; font-size: 22rpx; }

/* SM-2 底部评分条 */
.wct-grade-bar { display: flex; flex-direction: column; gap: 10rpx; padding-top: 4rpx; }
.wct-grade-prompt { font-size: 20rpx; color: var(--text-secondary); text-align: center; }
.wct-grade-btns { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12rpx; }
.wct-grade-btn {
  margin: 0;
  padding: 14rpx 8rpx;
  border-radius: 18rpx;
  border: 1rpx solid var(--line);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4rpx;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.wct-grade-btn::after { border: 0; }
.wct-grade-btn:active { transform: scale(0.95); }
.wct-grade-btn.is-forgot { background: rgba(239, 68, 68, 0.14); border-color: rgba(239, 68, 68, 0.36); color: #dc2626; }
.wct-grade-btn.is-fuzzy { background: rgba(245, 158, 11, 0.14); border-color: rgba(245, 158, 11, 0.38); color: #b45309; }
.wct-grade-btn.is-known { background: rgba(16, 185, 129, 0.16); border-color: rgba(16, 185, 129, 0.42); color: #047857; }
.wct-g-title { font-size: 26rpx; font-weight: 760; }
.wct-g-sub { font-size: 18rpx; opacity: .86; }

/* 完成卡片 */
.wct-done {
  margin-top: 20rpx;
  padding: 20rpx 12rpx;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 16rpx;
}
.wct-done-icon {
  width: 88rpx;
  height: 88rpx;
  border-radius: 26rpx;
  background: var(--accent-gradient);
  color: var(--accent-contrast);
  display: flex;
  align-items: center;
  justify-content: center;
}
.wct-done-title { font-size: 32rpx; font-weight: 760; color: var(--text); }
.wct-done-sub { font-size: 22rpx; line-height: 1.55; color: var(--text-secondary); }
.wct-done-stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12rpx; width: 100%; }
.wct-stat {
  padding: 16rpx 10rpx;
  border-radius: 18rpx;
  background: var(--surface-soft);
  border: 1rpx solid var(--line);
  display: flex;
  flex-direction: column;
  gap: 4rpx;
}
.wct-stat-num { font-size: 36rpx; font-weight: 780; }
.wct-stat.is-known .wct-stat-num { color: var(--success); }
.wct-stat.is-fuzzy .wct-stat-num { color: var(--warning); }
.wct-stat.is-forgot .wct-stat-num { color: var(--danger); }
.wct-stat-lbl { font-size: 20rpx; color: var(--text-secondary); }
.wct-done-btn { width: 100%; margin: 6rpx 0 0; min-height: 80rpx; font-size: 24rpx; }
</style>

<style>
html[data-theme="dark"] .wct-blank.is-revealed,
html.has-photo.photo-dark .wct-blank.is-revealed,
html[data-theme="dark"] .wct-blank.is-matched,
html.has-photo.photo-dark .wct-blank.is-matched,
html[data-theme="dark"] .wct-grade-btn.is-known,
html.has-photo.photo-dark .wct-grade-btn.is-known,
html[data-theme="dark"] .wct-type-badge.is-ok,
html.has-photo.photo-dark .wct-type-badge.is-ok { color: #6ee7b7; }

html[data-theme="dark"] .wct-blank.is-almost,
html.has-photo.photo-dark .wct-blank.is-almost,
html[data-theme="dark"] .wct-grade-btn.is-fuzzy,
html.has-photo.photo-dark .wct-grade-btn.is-fuzzy,
html[data-theme="dark"] .wct-star,
html.has-photo.photo-dark .wct-star,
html[data-theme="dark"] .wct-type-badge.is-almost,
html.has-photo.photo-dark .wct-type-badge.is-almost { color: #fde68a; }

html[data-theme="dark"] .wct-blank.is-missed,
html.has-photo.photo-dark .wct-blank.is-missed,
html[data-theme="dark"] .wct-grade-btn.is-forgot,
html.has-photo.photo-dark .wct-grade-btn.is-forgot,
html[data-theme="dark"] .wct-type-badge.is-err,
html.has-photo.photo-dark .wct-type-badge.is-err { color: #fda4af; }

html[data-theme="dark"] .wct-slot,
html.has-photo.photo-dark .wct-slot { color: #7dd3fc; background: rgba(14, 165, 233, 0.24); }
</style>
