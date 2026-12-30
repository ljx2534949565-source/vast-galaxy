<template>
  <view v-if="open">
    <view class="daily-report-mask" @click="close">
    <view
      class="daily-report-card glass-card"
      role="dialog"
      aria-modal="true"
      aria-label="今日战报"
      @click.stop
    >
      <view class="dr-glow-bar" aria-hidden="true" />

      <view class="dr-head">
        <view class="dr-title-wrap">
          <view class="dr-title-row">
            <text class="dr-title">今日战报</text>
            <text class="dr-date">{{ report.dateLabel }}</text>
          </view>
          <text class="dr-subtitle">每日复盘 · 把失误转化为分数</text>
        </view>
        <button class="dr-close-btn" aria-label="关闭今日战报" @click="close">
          <AppIcon name="close" :size="18" />
        </button>
      </view>

      <view class="dr-badges">
        <view class="dr-badge is-streak">
          <AppIcon name="sparkles" :size="13" />
          <text class="dr-badge-text">连续打卡 {{ report.currentStreak }} 天</text>
        </view>
        <view class="dr-badge is-countdown">
          <AppIcon name="clock" :size="13" />
          <text class="dr-badge-text">距考研 {{ daysLeft }} 天</text>
        </view>
      </view>

      <view class="dr-scroll">
        <view class="dr-kpi-grid">
          <view class="dr-kpi">
            <text class="dr-kpi-value serif">{{ report.studied }}</text>
            <text class="dr-kpi-label">今日刷词</text>
          </view>
          <view class="dr-kpi">
            <text class="dr-kpi-value serif">{{ accuracyText }}</text>
            <text class="dr-kpi-label">正确率</text>
          </view>
          <view class="dr-kpi">
            <text class="dr-kpi-value serif">{{ report.maxCombo }}</text>
            <text class="dr-kpi-label">最高连击</text>
          </view>
          <view class="dr-kpi">
            <text class="dr-kpi-value serif">{{ report.nemesisCleared }}</text>
            <text class="dr-kpi-label">击破宿敌</text>
          </view>
        </view>

        <view class="dr-summary">
          <text class="dr-summary-text">{{ report.summary }}</text>
        </view>

        <view class="dr-section">
          <view class="dr-section-head">
            <text class="dr-section-title">今日最坑 Top 3</text>
            <text v-if="report.worstWords.length > 0" class="dr-section-sub">点小喇叭当场巩固</text>
          </view>

          <view v-if="report.worstWords.length > 0" class="dr-worst-list">
            <view
              v-for="entry in worstRows"
              :key="entry.item.word.id"
              class="dr-worst-row"
            >
              <view class="dr-worst-main">
                <view class="dr-worst-word-line">
                  <text class="dr-worst-word serif">{{ entry.item.word.word }}</text>
                  <text class="dr-worst-count">错 {{ entry.item.wrongCount }} 次</text>
                </view>
                <view class="dr-worst-meta">
                  <text v-if="entry.posLabel" class="dr-worst-pos">{{ entry.posLabel }}</text>
                  <text class="dr-worst-meaning">{{ entry.meaningText }}</text>
                </view>
              </view>
              <button
                class="dr-speak-btn"
                :class="{ 'is-speaking': speakingWord === entry.item.word.word }"
                :aria-label="`朗读 ${entry.item.word.word}`"
                @click.stop="playWord(entry.item.word.word)"
              >
                <AppIcon name="volume" :size="16" />
              </button>
            </view>
          </view>

          <view v-else class="dr-empty-worst">
            <view class="dr-empty-icon">
              <AppIcon name="check" :size="16" />
            </view>
            <text class="dr-empty-text">今日零翻车，状态拉满！</text>
          </view>
        </view>

        <button
          v-if="hasWrongWords"
          class="dr-story-entry"
          @click="openStoryTheater"
        >
          <view class="dr-story-icon">
            <AppIcon name="sparkles" :size="16" />
          </view>
          <view class="dr-story-copy">
            <text class="dr-story-title">用错词编小剧场</text>
            <text class="dr-story-sub">把今日翻车词串成魔性短剧，边笑边记</text>
          </view>
          <text class="dr-story-cta">去编剧</text>
        </button>
      </view>

      <view class="dr-actions">
        <button class="dr-btn is-secondary" @click="copyReport">
          <AppIcon v-if="copied" name="check" :size="16" />
          <svg
            v-else
            class="dr-copy-icon"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <rect x="9" y="9" width="11" height="11" rx="2.5" />
            <path d="M5 15H4.5A2.5 2.5 0 0 1 2 12.5v-8A2.5 2.5 0 0 1 4.5 2h8A2.5 2.5 0 0 1 15 4.5V5" />
          </svg>
          <text class="dr-btn-text">{{ copied ? '已复制战报' : '复制战报' }}</text>
        </button>
        <button class="dr-btn is-primary" @click="close">
          <text class="dr-btn-text">继续加油</text>
        </button>
      </view>
    </view>
  </view>

    <StoryTheaterModal
      :open="showStory"
      :initial-words="todayWrongWordItems"
      @close="showStory = false"
    />
  </view>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import StoryTheaterModal from '@/components/StoryTheaterModal.vue';
import { useTTS } from '@/composables/useTTS';
import { formatDailyReportText, type DailyReport } from '@/utils/heatmap';
import type { WordItem } from '@/utils/quiz';
import { useBackOverlay } from '@/utils/backNav';
import { useScrollLock } from '@/utils/scrollLock';

const props = defineProps<{
  open: boolean;
  report: DailyReport;
  daysLeft: number;
}>();

const emit = defineEmits<{
  (e: 'close'): void;
}>();

const { speak, stop } = useTTS();
const speakingWord = ref('');
const copied = ref(false);
const showStory = ref(false);
let copiedTimer: ReturnType<typeof setTimeout> | null = null;

const hasWrongWords = computed(() =>
  props.report.wrong > 0 || props.report.worstWords.length > 0
);

const todayWrongWordItems = computed<WordItem[]>(() =>
  props.report.worstWords.map((entry) => entry.word)
);

const accuracyText = computed(() =>
  props.report.accuracy === null ? '—' : `${props.report.accuracy}%`
);

const worstRows = computed(() =>
  props.report.worstWords.slice(0, 3).map((item) => {
    const rawPos = (item.word.pos || '').trim();
    const rawMeaning = (item.word.meaning || '').trim();
    const alreadyPrefixed =
      rawPos.length > 0 && rawMeaning.toLowerCase().startsWith(rawPos.toLowerCase());
    return {
      item,
      posLabel: rawPos && !alreadyPrefixed ? rawPos : '',
      meaningText: rawMeaning
    };
  })
);

function clearCopiedTimer() {
  if (copiedTimer !== null) {
    clearTimeout(copiedTimer);
    copiedTimer = null;
  }
}

function stopSpeakingIfNeeded() {
  if (speakingWord.value) {
    speakingWord.value = '';
    stop();
  }
}

function close() {
  stopSpeakingIfNeeded();
  showStory.value = false;
  copied.value = false;
  clearCopiedTimer();
  emit('close');
}

const overlayId = `daily-report-modal-${Math.random().toString(36).slice(2, 8)}`;
useBackOverlay(() => props.open, () => close(), {
  id: overlayId,
  priority: 330,
  scope: 'page'
});
useScrollLock(() => props.open, overlayId);

function openStoryTheater() {
  stopSpeakingIfNeeded();
  showStory.value = true;
}

function playWord(word: string) {
  speakingWord.value = word;
  speak(word)
    .catch(() => undefined)
    .finally(() => {
      if (speakingWord.value === word) speakingWord.value = '';
    });
}

function copyReport() {
  const text = formatDailyReportText(props.report, props.daysLeft);
  uni.setClipboardData({
    data: text,
    success: () => {
      copied.value = true;
      clearCopiedTimer();
      copiedTimer = setTimeout(() => {
        copiedTimer = null;
        copied.value = false;
      }, 1800);
      uni.showToast({ title: '战报已复制', icon: 'success' });
    }
  });
}

watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) {
      stopSpeakingIfNeeded();
      showStory.value = false;
      copied.value = false;
      clearCopiedTimer();
    }
  }
);

onBeforeUnmount(() => {
  clearCopiedTimer();
  stopSpeakingIfNeeded();
});
</script>

<style scoped>
/* 层级高于 SessionMistakeOrb 浮层(320) 与 CheerBanner(310)，严格低于 ConfirmDialog(999) */
.daily-report-mask {
  position: fixed;
  inset: 0;
  z-index: 330;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: calc(36rpx + max(var(--inset-top, 0px), env(safe-area-inset-top, 0px)))
    28rpx
    calc(42rpx + max(var(--inset-bottom, 0px), env(safe-area-inset-bottom, 0px)));
  background: var(--dialog-mask);
  -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-sat));
  backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-sat));
  animation: dr-mask-in 180ms ease both;
  will-change: opacity;
}

@keyframes dr-mask-in {
  from { opacity: 0; }
  to { opacity: 1; }
}

.daily-report-card {
  position: relative;
  width: 100%;
  max-width: 650rpx;
  max-height: 82vh;
  display: flex;
  flex-direction: column;
  padding: 34rpx 28rpx 26rpx;
  border-radius: 32rpx;
  border: 1rpx solid var(--line);
  overflow: hidden;
  background:
    linear-gradient(158deg, var(--surface-strong), var(--surface) 74%) padding-box,
    linear-gradient(140deg, var(--glass-sheen), rgba(255, 255, 255, 0.06) 46%, var(--glass-refract)) border-box;
  -webkit-backdrop-filter: blur(var(--glass-blur-strong)) saturate(var(--glass-sat)) brightness(var(--glass-bright));
  backdrop-filter: blur(var(--glass-blur-strong)) saturate(var(--glass-sat)) brightness(var(--glass-bright));
  box-shadow: 0 32rpx 68rpx -28rpx var(--shadow-dark), inset 0 2rpx 0 var(--glass-sheen);
  animation: dr-card-in 240ms cubic-bezier(0.22, 1, 0.32, 1) both;
  will-change: transform, opacity;
}

@keyframes dr-card-in {
  from {
    opacity: 0;
    transform: translate3d(0, 24rpx, 0) scale(0.95);
  }
  to {
    opacity: 1;
    transform: translate3d(0, 0, 0) scale(1);
  }
}

/* 顶部主题色微光装饰带 */
.dr-glow-bar {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 8rpx;
  background: var(--accent-track);
  opacity: 0.92;
  pointer-events: none;
}

.dr-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16rpx;
}

.dr-title-wrap {
  flex: 1;
  min-width: 0;
}

.dr-title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12rpx;
}

.dr-title {
  color: var(--text);
  font-size: 36rpx;
  font-weight: 780;
  letter-spacing: 0.6rpx;
  line-height: 1.25;
}

.dr-date {
  padding: 4rpx 14rpx;
  border-radius: 999rpx;
  background: rgba(var(--accent-rgb), 0.14);
  border: 1rpx solid rgba(var(--accent-rgb), 0.24);
  color: var(--accent-ink);
  font-size: 21rpx;
  font-weight: 720;
  line-height: 1.3;
  font-variant-numeric: tabular-nums;
}

.dr-subtitle {
  display: block;
  margin-top: 6rpx;
  color: var(--text-secondary);
  font-size: 22rpx;
  line-height: 1.35;
}

.dr-close-btn {
  flex: 0 0 auto;
  width: 60rpx;
  height: 60rpx;
  margin: 0;
  padding: 0;
  border-radius: 18rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 120ms ease;
  -webkit-tap-highlight-color: transparent;
}
.dr-close-btn:active {
  transform: scale(0.93);
}

.dr-badges {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12rpx;
  margin-top: 20rpx;
}

.dr-badge {
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
  padding: 8rpx 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
}
.dr-badge.is-streak {
  color: var(--accent-ink);
  background: rgba(var(--accent-rgb), 0.12);
  border-color: rgba(var(--accent-rgb), 0.26);
}
.dr-badge.is-countdown {
  color: var(--warning);
  background: rgba(183, 120, 34, 0.12);
  border-color: rgba(183, 120, 34, 0.28);
}

.dr-badge-text {
  font-size: 22rpx;
  font-weight: 700;
  line-height: 1.25;
  font-variant-numeric: tabular-nums;
}

.dr-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior-y: contain;
  -webkit-overflow-scrolling: touch;
  margin-top: 22rpx;
  display: flex;
  flex-direction: column;
  gap: 18rpx;
}

.dr-kpi-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12rpx;
}

.dr-kpi {
  padding: 20rpx 16rpx 16rpx;
  border-radius: 22rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6rpx;
}

.dr-kpi-value {
  color: var(--text);
  font-size: 42rpx;
  font-weight: 700;
  line-height: 1.15;
  font-variant-numeric: tabular-nums;
}

.dr-kpi-label {
  color: var(--text-secondary);
  font-size: 21rpx;
  font-weight: 600;
  line-height: 1.3;
}

.dr-summary {
  padding: 16rpx 20rpx;
  border-radius: 20rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.22);
  background: linear-gradient(135deg, rgba(var(--accent-rgb), 0.12), rgba(var(--accent-2-rgb), 0.08));
}

.dr-summary-text {
  display: block;
  color: var(--text);
  font-size: 24rpx;
  line-height: 1.55;
  font-weight: 560;
}

.dr-section {
  display: flex;
  flex-direction: column;
  gap: 12rpx;
}

.dr-section-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12rpx;
  padding: 0 4rpx;
}

.dr-section-title {
  color: var(--text);
  font-size: 26rpx;
  font-weight: 750;
  line-height: 1.3;
}

.dr-section-sub {
  color: var(--text-secondary);
  font-size: 20rpx;
  line-height: 1.3;
}

.dr-worst-list {
  display: flex;
  flex-direction: column;
  gap: 10rpx;
}

.dr-worst-row {
  display: flex;
  align-items: center;
  gap: 14rpx;
  padding: 14rpx 14rpx 14rpx 18rpx;
  border-radius: 20rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
}

.dr-worst-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 5rpx;
}

.dr-worst-word-line {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8rpx 12rpx;
}

.dr-worst-word {
  color: var(--text);
  font-size: 30rpx;
  font-weight: 700;
  line-height: 1.25;
  overflow-wrap: anywhere;
}

.dr-worst-count {
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  background: rgba(215, 76, 100, 0.14);
  border: 1rpx solid rgba(215, 76, 100, 0.30);
  color: var(--danger);
  font-size: 19rpx;
  font-weight: 740;
  line-height: 1.35;
  font-variant-numeric: tabular-nums;
}

.dr-worst-meta {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 6rpx;
}

.dr-worst-pos {
  flex: 0 0 auto;
  padding: 0 7rpx;
  border-radius: 7rpx;
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-ink);
  font-size: 18rpx;
  font-weight: 700;
  line-height: 1.35;
}

.dr-worst-meaning {
  color: var(--text-secondary);
  font-size: 22rpx;
  line-height: 1.4;
  word-break: break-word;
}

.dr-speak-btn {
  flex: 0 0 auto;
  width: 58rpx;
  height: 58rpx;
  margin: 0;
  padding: 0;
  border-radius: 17rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--accent-ink);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 120ms ease, opacity 120ms ease;
  -webkit-tap-highlight-color: transparent;
}
.dr-speak-btn:active {
  transform: scale(0.92);
}
.dr-speak-btn.is-speaking {
  color: var(--accent-contrast);
  background: var(--accent-gradient);
  border-color: transparent;
}

.dr-empty-worst {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12rpx;
  padding: 24rpx 18rpx;
  border-radius: 20rpx;
  border: 1rpx solid rgba(22, 136, 95, 0.28);
  background: rgba(22, 136, 95, 0.08);
}

.dr-empty-icon {
  width: 38rpx;
  height: 38rpx;
  border-radius: 50%;
  background: rgba(22, 136, 95, 0.16);
  color: var(--success);
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
}

.dr-empty-text {
  color: var(--success);
  font-size: 24rpx;
  font-weight: 680;
  line-height: 1.35;
}

.dr-story-entry {
  display: flex;
  align-items: center;
  gap: 14rpx;
  width: 100%;
  margin: 0;
  padding: 16rpx 18rpx;
  border-radius: 20rpx;
  border: 1rpx solid rgba(139, 92, 246, 0.34);
  background: rgba(139, 92, 246, 0.10);
  text-align: left;
  color: inherit;
  transition: transform 120ms ease, opacity 140ms ease;
  -webkit-tap-highlight-color: transparent;
}
.dr-story-entry::after {
  border: 0;
}
.dr-story-entry:active {
  transform: scale(0.98);
}
.dr-story-icon {
  flex: 0 0 auto;
  width: 48rpx;
  height: 48rpx;
  border-radius: 15rpx;
  background: rgba(139, 92, 246, 0.18);
  color: #6d28d9;
  display: flex;
  align-items: center;
  justify-content: center;
}
.dr-story-copy {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3rpx;
}
.dr-story-title {
  color: var(--text);
  font-size: 24rpx;
  font-weight: 740;
  line-height: 1.3;
}
.dr-story-sub {
  color: var(--text-secondary);
  font-size: 20rpx;
  line-height: 1.35;
}
.dr-story-cta {
  flex: 0 0 auto;
  padding: 6rpx 16rpx;
  border-radius: 999rpx;
  background: linear-gradient(135deg, #7c3aed, #a855f7);
  color: #ffffff;
  font-size: 20rpx;
  font-weight: 720;
  line-height: 1.3;
}

.dr-actions {
  display: flex;
  align-items: stretch;
  gap: 14rpx;
  margin-top: 24rpx;
}

.dr-btn {
  flex: 1;
  min-height: 84rpx;
  margin: 0;
  padding: 0 20rpx;
  border-radius: 22rpx;
  border: 1rpx solid transparent;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10rpx;
  transition: transform 120ms ease, opacity 120ms ease;
  -webkit-tap-highlight-color: transparent;
}
.dr-btn::after {
  border: 0;
}
.dr-btn:active {
  transform: scale(0.97);
}
.dr-btn.is-secondary {
  background: var(--surface-soft);
  border-color: var(--line);
  color: var(--text);
}
.dr-btn.is-primary {
  background: var(--accent-gradient);
  color: var(--accent-contrast);
  box-shadow: 6rpx 10rpx 22rpx var(--glow), inset 0 1rpx 0 rgba(255, 255, 255, 0.30);
}

.dr-copy-icon {
  display: block;
  flex: 0 0 auto;
}

.dr-btn-text {
  font-size: 26rpx;
  font-weight: 720;
  line-height: 1.3;
}

@media (prefers-reduced-motion: reduce) {
  .daily-report-mask,
  .daily-report-card,
  .dr-close-btn,
  .dr-speak-btn,
  .dr-btn {
    animation: none;
    transition: none;
  }
}
</style>

<style>
html.is-wide .daily-report-card {
  max-width: 780rpx;
}
html.is-wide .dr-kpi-grid {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}
html[data-theme="dark"] .dr-badge.is-countdown,
html.has-photo.photo-dark .dr-badge.is-countdown {
  background: rgba(239, 189, 107, 0.16);
  border-color: rgba(239, 189, 107, 0.36);
}
html[data-theme="dark"] .dr-worst-count,
html.has-photo.photo-dark .dr-worst-count {
  background: rgba(255, 130, 149, 0.20);
  border-color: rgba(255, 130, 149, 0.42);
}
html[data-theme="dark"] .dr-empty-worst,
html.has-photo.photo-dark .dr-empty-worst {
  background: rgba(101, 216, 173, 0.12);
  border-color: rgba(101, 216, 173, 0.36);
}
html[data-theme="dark"] .dr-empty-icon,
html.has-photo.photo-dark .dr-empty-icon {
  background: rgba(101, 216, 173, 0.20);
}
html[data-theme="dark"] .dr-story-entry,
html.has-photo.photo-dark .dr-story-entry {
  border-color: rgba(167, 139, 250, 0.40);
  background: rgba(139, 92, 246, 0.18);
}
html[data-theme="dark"] .dr-story-icon,
html.has-photo.photo-dark .dr-story-icon {
  background: rgba(167, 139, 250, 0.24);
  color: #ddd6fe;
}
html.glass-liquid .daily-report-card {
  border-color: var(--glass-edge);
}
html.glass-off .daily-report-card {
  background: var(--dialog-fill);
  border-color: var(--line);
}
</style>
