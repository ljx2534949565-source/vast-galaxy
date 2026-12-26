<template>
  <view class="page emergency-page">
    <view class="page-content">
      <!-- 顶栏 -->
      <view class="top-bar">
        <button class="icon-button" aria-label="返回" @click="goBack">
          <AppIcon name="back" :size="25" />
        </button>
        <view class="em-heading">
          <view class="top-title">考前保命急救包</view>
          <view class="top-subtitle">多维紧迫度直击薄弱词</view>
        </view>
        <view class="em-total-pill serif">{{ kit.items.length }}</view>
      </view>

      <!-- 总览玻璃卡 -->
      <view class="em-hero glass-card fade-up">
        <view class="em-hero-head">
          <view class="em-hero-badge">
            <AppIcon name="target" :size="16" />
            <text>多维紧迫度清单</text>
          </view>
          <view class="em-hero-count">
            <text class="em-hero-num serif">{{ kit.items.length }}</text>
            <text class="em-hero-unit">词已筛出</text>
          </view>
        </view>

        <!-- 冷启动友好提示 -->
        <view v-if="kit.coldStart" class="em-cold-tip">
          <AppIcon name="sparkles" :size="15" />
          <text class="em-cold-text">暂无错词积累 · 已按高频熟词僻义为你生成考前急救单</text>
        </view>

        <!-- 4 维原因分布统计胶囊 -->
        <view class="em-breakdown-grid">
          <view class="em-stat-pill is-nemesis">
            <text class="em-stat-num serif">{{ kit.breakdown.nemesisCount }}</text>
            <text class="em-stat-label">宿敌 / 高频错词</text>
          </view>
          <view class="em-stat-pill is-overdue">
            <text class="em-stat-num serif">{{ kit.breakdown.overdueCount }}</text>
            <text class="em-stat-label">逾期易忘</text>
          </view>
          <view class="em-stat-pill is-rare">
            <text class="em-stat-num serif">{{ kit.breakdown.rareCount }}</text>
            <text class="em-stat-label">熟词僻义</text>
          </view>
          <view class="em-stat-pill is-confusable">
            <text class="em-stat-num serif">{{ kit.breakdown.confusableCount }}</text>
            <text class="em-stat-label">易混双胞胎</text>
          </view>
        </view>

        <!-- 档位切换胶囊：50 / 100 / 200 / 300 词 -->
        <view class="em-limit-row">
          <text class="em-limit-title">急救档位</text>
          <view class="em-limit-pills" role="group" aria-label="急救包词数档位">
            <button
              v-for="opt in limitOptions"
              :key="opt"
              class="em-limit-pill"
              :class="{ on: limit === opt }"
              :aria-pressed="limit === opt"
              @click="selectLimit(opt)"
            >
              <text class="em-limit-pill-text">{{ opt }} 词</text>
            </button>
          </view>
        </view>

        <!-- 三连一键开冲入口 -->
        <view class="em-launch-grid">
          <button class="em-launch-btn is-study" @click="goStudy">
            <AppIcon name="book" :size="19" />
            <text class="em-launch-label">立即刷题攻坚</text>
          </button>
          <button class="em-launch-btn is-quiz" @click="goQuiz">
            <AppIcon name="quiz" :size="19" />
            <text class="em-launch-label">限时保命测验</text>
          </button>
          <button class="em-launch-btn is-radio" @click="goRadio">
            <AppIcon name="music" :size="19" />
            <text class="em-launch-label">躺平磨耳朵</text>
          </button>
        </view>
      </view>

      <!-- 急救词预览列表 -->
      <view class="em-list-head">
        <text class="em-list-title">保命清单预览</text>
        <text class="em-list-sub">按紧迫度降序 · {{ kit.items.length }} 词</text>
      </view>

      <view v-if="kit.items.length > 0" class="em-word-list">
        <view
          v-for="(item, index) in kit.items"
          :key="item.word.id"
          class="em-word-card glass-card"
        >
          <view class="em-card-top">
            <view class="em-rank-badge serif">{{ index + 1 }}</view>
            <view class="em-word-main">
              <view class="em-word-line">
                <text class="em-word serif">{{ item.word.word }}</text>
                <text v-if="item.word.phonetic" class="em-phonetic serif">{{ item.word.phonetic }}</text>
                <text
                  v-if="wrongBadgeOf(item.wrongCount)"
                  class="em-wrong-pill"
                  :class="`is-${wrongBadgeOf(item.wrongCount)?.level}`"
                >{{ wrongBadgeOf(item.wrongCount)?.label }}</text>
                <text v-if="item.overdueDays > 0" class="em-overdue-pill">
                  逾期 {{ item.overdueDays }} 天
                </text>
              </view>
              <view class="em-meaning-line">
                <text v-if="posLabelOf(item.word)" class="em-pos">{{ posLabelOf(item.word) }}</text>
                <text class="em-meaning">{{ item.word.meaning }}</text>
              </view>
            </view>

            <view class="em-card-actions">
              <button
                class="em-icon-btn"
                :class="{ 'is-speaking': speakingWord === item.word.word }"
                :aria-label="`朗读 ${item.word.word}`"
                @click.stop="playWord(item.word.word)"
              >
                <AppIcon name="volume" :size="19" />
              </button>
              <button
                class="em-ai-btn"
                :aria-label="`AI 助记 ${item.word.word}`"
                @click.stop="openAiHelper(item.word)"
              >
                <AppIcon name="sparkles" :size="14" />
                <text class="em-ai-btn-text">AI 助记</text>
              </button>
            </view>
          </view>

          <!-- 命中原因标签 -->
          <view v-if="item.reasons.length > 0" class="em-reason-row">
            <text
              v-for="r in item.reasons"
              :key="r"
              class="em-reason-tag"
              :class="`is-${reasonToneOf(r)}`"
            >{{ reasonLabelOf(r) }}</text>
          </view>

          <!-- 熟词僻义高亮提示 -->
          <view v-if="rareInfoOf(item.word.word)" class="em-rare-hint">
            <text class="em-rare-tag">僻义</text>
            <text class="em-rare-text">
              {{ rareInfoOf(item.word.word)?.common }} → {{ rareInfoOf(item.word.word)?.highlight }} · {{ rareInfoOf(item.word.word)?.tip }}
            </text>
          </view>
        </view>
      </view>

      <view v-else class="em-empty glass-card">
        <AppIcon name="sparkles" :size="36" />
        <text class="em-empty-title">暂无可筛出的急救词</text>
        <text class="em-empty-sub">返回首页开始背词后，这里会自动为你生成考前急救清单。</text>
      </view>
    </view>

    <!-- 轻量一键问 AI 助记弹窗 -->
    <WordAiHelperModal
      :open="aiModalOpen"
      :word="aiTargetWord"
      @close="closeAiModal"
    />
  </view>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { onLoad, onShow, onUnload } from '@dcloudio/uni-app';
import AppIcon from '@/components/AppIcon.vue';
import WordAiHelperModal from '@/components/WordAiHelperModal.vue';
import { useTTS } from '@/composables/useTTS';
import { getRareMeaning } from '@/data/rareMeanings';
import words from '@/data/wordsData';
import { useAiContextStore } from '@/stores/aiContext';
import { useProgressStore } from '@/stores/progress';
import {
  buildEmergencyKit,
  EMERGENCY_LIMITS,
  EMERGENCY_REASON_META,
  type EmergencyLimit,
  type EmergencyReason,
  type EmergencyWordItem
} from '@/utils/emergencyKit';
import type { WordItem } from '@/utils/quiz';
import { getStubbornBadge } from '@/utils/wrongStats';

const store = useProgressStore();
const aiContext = useAiContextStore();
const { speak, stop } = useTTS();

if (!store.loaded) store.init();

const limitOptions = EMERGENCY_LIMITS;
const limit = ref<EmergencyLimit>(100);
const speakingWord = ref('');
const aiModalOpen = ref(false);
const aiTargetWord = ref<WordItem | null>(null);

onLoad((query) => {
  const raw = Number(query?.limit);
  if ((EMERGENCY_LIMITS as readonly number[]).includes(raw)) {
    limit.value = raw as EmergencyLimit;
  }
});

onMounted(() => {
  syncAiContext();
});

onShow(() => {
  store.reload();
  syncAiContext();
});

onUnload(() => {
  aiContext.clearContext('other');
});

onBeforeUnmount(() => {
  stop();
  aiContext.clearContext('other');
});

const kit = computed<{
  limit: EmergencyLimit;
  items: EmergencyWordItem[];
  words: WordItem[];
  breakdown: {
    nemesisCount: number;
    mistakeCount: number;
    overdueCount: number;
    rareCount: number;
    confusableCount: number;
    unlearnedCount: number;
    totalPool: number;
  };
  coldStart: boolean;
}>(() =>
  buildEmergencyKit({
    words: words as WordItem[],
    progress: store.progress,
    mistakes: store.mistakes,
    wrongCounts: store.wrongCounts,
    confusables: store.confusables,
    limit: limit.value
  })
);

function syncAiContext() {
  const b = kit.value.breakdown;
  aiContext.setContext({
    page: 'other',
    label: '考前保命急救包',
    word: null,
    extraHint: `当前档位 ${limit.value} 词，已筛出 ${kit.value.items.length} 词（宿敌/高频错词 ${b.nemesisCount}、逾期易忘 ${b.overdueCount}、熟词僻义 ${b.rareCount}、易混双胞胎 ${b.confusableCount}${kit.value.coldStart ? '，冷启动模式' : ''}）。`
  });
}

watch(
  [limit, () => kit.value.items.length, () => kit.value.breakdown.nemesisCount],
  syncAiContext
);

function selectLimit(next: EmergencyLimit) {
  limit.value = next;
}

function goStudy() {
  uni.navigateTo({ url: `/pages/study/study?mode=emergency&limit=${limit.value}` });
}

function goQuiz() {
  uni.navigateTo({ url: `/pages/quiz/quiz?mode=emergency&limit=${limit.value}` });
}

function goRadio() {
  uni.navigateTo({ url: `/pages/radio/radio?source=emergency&limit=${limit.value}` });
}

function goBack() {
  uni.navigateBack({ delta: 1, fail: () => uni.reLaunch({ url: '/pages/index/index' }) });
}

function posLabelOf(word: WordItem): string {
  const rawPos = (word.pos || '').trim();
  const rawMeaning = (word.meaning || '').trim();
  if (!rawPos) return '';
  return rawMeaning.toLowerCase().startsWith(rawPos.toLowerCase()) ? '' : rawPos;
}

function wrongBadgeOf(wrongCount: number) {
  if (wrongCount <= 0) return null;
  const badge = getStubbornBadge(wrongCount);
  return badge.level === 'none' ? null : badge;
}

function reasonLabelOf(reason: EmergencyReason): string {
  const meta = EMERGENCY_REASON_META[reason];
  return meta?.shortLabel || meta?.label || reason;
}

function reasonToneOf(reason: EmergencyReason): string {
  const meta = EMERGENCY_REASON_META[reason];
  return meta?.tone || reason;
}

function rareInfoOf(wordText: string) {
  return getRareMeaning(wordText);
}

function playWord(wordText: string) {
  speakingWord.value = wordText;
  speak(wordText, { lang: 'en', silent: false })
    .catch(() => undefined)
    .finally(() => {
      if (speakingWord.value === wordText) speakingWord.value = '';
    });
}

function openAiHelper(word: WordItem) {
  aiTargetWord.value = word;
  aiModalOpen.value = true;
}

function closeAiModal() {
  aiModalOpen.value = false;
}
</script>

<style scoped>
.em-heading {
  flex: 1;
  min-width: 0;
  margin-left: 22rpx;
}

.em-total-pill {
  min-width: 68rpx;
  height: 54rpx;
  padding: 0 18rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(215, 76, 100, 0.28);
  background: rgba(215, 76, 100, 0.12);
  color: var(--danger);
  font-size: 28rpx;
  font-weight: 760;
  display: flex;
  align-items: center;
  justify-content: center;
}

.em-hero {
  margin-top: 20rpx;
  padding: 26rpx 24rpx 24rpx;
  border-radius: 30rpx;
  border: 1rpx solid rgba(215, 76, 100, 0.24);
  background-image: linear-gradient(135deg, rgba(215, 76, 100, 0.10), rgba(234, 152, 54, 0.08) 58%, transparent);
  display: flex;
  flex-direction: column;
  gap: 18rpx;
}

.em-hero-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16rpx;
}

.em-hero-badge {
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
  padding: 7rpx 16rpx;
  border-radius: 999rpx;
  background: rgba(215, 76, 100, 0.14);
  color: var(--danger);
  font-size: 22rpx;
  font-weight: 740;
}

.em-hero-count {
  display: flex;
  align-items: baseline;
  gap: 6rpx;
}

.em-hero-num {
  color: var(--text);
  font-size: 46rpx;
  font-weight: 800;
  line-height: 1;
}

.em-hero-unit {
  color: var(--text-secondary);
  font-size: 22rpx;
  font-weight: 640;
}

.em-cold-tip {
  display: flex;
  align-items: center;
  gap: 10rpx;
  padding: 13rpx 18rpx;
  border-radius: 18rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.28);
  background: rgba(var(--accent-rgb), 0.10);
  color: var(--accent-ink);
}
.em-cold-text {
  flex: 1;
  min-width: 0;
  font-size: 22rpx;
  font-weight: 640;
  line-height: 1.4;
}

.em-breakdown-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12rpx;
}

.em-stat-pill {
  padding: 14rpx 16rpx;
  border-radius: 20rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  display: flex;
  flex-direction: column;
  gap: 4rpx;
}

.em-stat-num {
  font-size: 32rpx;
  font-weight: 780;
  line-height: 1.1;
  color: var(--text);
}
.em-stat-label {
  font-size: 20rpx;
  color: var(--text-secondary);
  font-weight: 620;
}
.em-stat-pill.is-nemesis .em-stat-num { color: var(--danger); }
.em-stat-pill.is-overdue .em-stat-num { color: #c2410c; }
.em-stat-pill.is-rare .em-stat-num { color: #9e5d06; }
.em-stat-pill.is-confusable .em-stat-num { color: var(--accent-ink); }

.em-limit-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
  flex-wrap: wrap;
}

.em-limit-title {
  color: var(--text-secondary);
  font-size: 22rpx;
  font-weight: 680;
}

.em-limit-pills {
  display: flex;
  gap: 8rpx;
  flex-wrap: wrap;
}

.em-limit-pill {
  margin: 0;
  padding: 8rpx 20rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  line-height: 1.25;
  transition: transform 120ms ease, opacity 120ms ease;
}
.em-limit-pill::after { border: 0; }
.em-limit-pill:active { transform: scale(0.95); }
.em-limit-pill.on {
  background: var(--accent-gradient);
  border-color: transparent;
  color: var(--accent-contrast);
  box-shadow: 0 8rpx 18rpx -8rpx var(--glow);
}
.em-limit-pill-text {
  font-size: 22rpx;
  font-weight: 720;
  white-space: nowrap;
}

.em-launch-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12rpx;
}

.em-launch-btn {
  margin: 0;
  min-height: 92rpx;
  padding: 14rpx 10rpx;
  border-radius: 22rpx;
  border: 1rpx solid transparent;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6rpx;
  transition: transform 120ms ease, opacity 120ms ease;
}
.em-launch-btn::after { border: 0; }
.em-launch-btn:active { transform: scale(0.96); }
.em-launch-btn.is-study {
  background: var(--accent-gradient);
  color: var(--accent-contrast);
  box-shadow: 6rpx 10rpx 22rpx var(--glow), inset 0 1rpx 0 rgba(255, 255, 255, 0.28);
}
.em-launch-btn.is-quiz {
  background: rgba(215, 76, 100, 0.14);
  border-color: rgba(215, 76, 100, 0.34);
  color: var(--danger);
}
.em-launch-btn.is-radio {
  background: rgba(var(--accent-3-rgb), 0.16);
  border-color: rgba(var(--accent-3-rgb), 0.38);
  color: var(--text);
}
.em-launch-label {
  font-size: 21rpx;
  font-weight: 740;
  white-space: nowrap;
}

.em-list-head {
  margin: 28rpx 4rpx 14rpx;
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12rpx;
}
.em-list-title {
  color: var(--text);
  font-size: 28rpx;
  font-weight: 760;
}
.em-list-sub {
  color: var(--text-secondary);
  font-size: 22rpx;
}

.em-word-list {
  display: flex;
  flex-direction: column;
  gap: 14rpx;
}

.em-word-card {
  content-visibility: auto;
  contain-intrinsic-size: auto 136rpx;
  padding: 20rpx 20rpx 18rpx;
  border-radius: 24rpx;
  display: flex;
  flex-direction: column;
  gap: 12rpx;
}

.em-card-top {
  display: flex;
  align-items: flex-start;
  gap: 14rpx;
}

.em-rank-badge {
  flex: 0 0 auto;
  min-width: 44rpx;
  height: 44rpx;
  padding: 0 8rpx;
  border-radius: 14rpx;
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-ink);
  font-size: 21rpx;
  font-weight: 760;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-top: 2rpx;
}

.em-word-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6rpx;
}

.em-word-line {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6rpx 10rpx;
}

.em-word {
  color: var(--text);
  font-size: 32rpx;
  font-weight: 760;
  line-height: 1.2;
  word-break: break-word;
}

.em-phonetic {
  color: var(--text-secondary);
  font-size: 21rpx;
}

.em-wrong-pill {
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  font-size: 18rpx;
  font-weight: 720;
  border: 1rpx solid rgba(215, 76, 100, 0.30);
  background: rgba(215, 76, 100, 0.12);
  color: var(--danger);
}
.em-wrong-pill.is-watch {
  border-color: rgba(183, 120, 34, 0.32);
  background: rgba(183, 120, 34, 0.12);
  color: var(--warning);
}
.em-wrong-pill.is-habitual {
  border-color: rgba(234, 88, 12, 0.38);
  background: rgba(234, 88, 12, 0.12);
  color: #c2410c;
}
.em-wrong-pill.is-nemesis {
  border-color: rgba(215, 76, 100, 0.46);
  background: rgba(215, 76, 100, 0.18);
  color: var(--danger);
}

.em-overdue-pill {
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(234, 88, 12, 0.32);
  background: rgba(234, 88, 12, 0.10);
  color: #c2410c;
  font-size: 18rpx;
  font-weight: 700;
}

.em-meaning-line {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 8rpx;
}

.em-pos {
  padding: 0 8rpx;
  border-radius: 7rpx;
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-ink);
  font-size: 19rpx;
  font-weight: 700;
}

.em-meaning {
  color: var(--text);
  font-size: 24rpx;
  line-height: 1.45;
  word-break: break-word;
}

.em-card-actions {
  flex: 0 0 auto;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8rpx;
}

.em-icon-btn {
  width: 56rpx;
  height: 56rpx;
  margin: 0;
  padding: 0;
  border-radius: 16rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--accent-ink);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 120ms ease, opacity 120ms ease;
}
.em-icon-btn::after { border: 0; }
.em-icon-btn:active { transform: scale(0.92); }
.em-icon-btn.is-speaking {
  background: var(--accent-gradient);
  border-color: transparent;
  color: var(--accent-contrast);
}

.em-ai-btn {
  display: inline-flex;
  align-items: center;
  gap: 5rpx;
  margin: 0;
  padding: 7rpx 14rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.30);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-ink);
  line-height: 1.2;
  transition: transform 120ms ease, opacity 120ms ease;
}
.em-ai-btn::after { border: 0; }
.em-ai-btn:active { transform: scale(0.94); }
.em-ai-btn-text {
  font-size: 19rpx;
  font-weight: 720;
  white-space: nowrap;
}

.em-reason-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8rpx;
  padding-left: 58rpx;
}

.em-reason-tag {
  padding: 3rpx 12rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 19rpx;
  font-weight: 700;
}
.em-reason-tag.is-danger {
  border-color: rgba(215, 76, 100, 0.30);
  background: rgba(215, 76, 100, 0.11);
  color: var(--danger);
}
.em-reason-tag.is-warn {
  border-color: rgba(234, 88, 12, 0.32);
  background: rgba(234, 88, 12, 0.11);
  color: #c2410c;
}
.em-reason-tag.is-amber {
  border-color: rgba(217, 142, 20, 0.34);
  background: rgba(245, 179, 54, 0.13);
  color: #9e5d06;
}
.em-reason-tag.is-purple {
  border-color: rgba(139, 92, 246, 0.32);
  background: rgba(139, 92, 246, 0.11);
  color: #6d28d9;
}
.em-reason-tag.is-cyan {
  border-color: rgba(var(--accent-3-rgb), 0.40);
  background: rgba(var(--accent-3-rgb), 0.14);
  color: #0e7490;
}
.em-reason-tag.is-muted {
  border-color: var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
}

.em-rare-hint {
  margin-left: 58rpx;
  padding: 10rpx 14rpx;
  border-radius: 14rpx;
  border: 1rpx solid rgba(183, 120, 34, 0.26);
  background: rgba(245, 179, 54, 0.10);
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 8rpx;
}
.em-rare-tag {
  padding: 1rpx 8rpx;
  border-radius: 7rpx;
  background: rgba(183, 120, 34, 0.18);
  color: #9e5d06;
  font-size: 18rpx;
  font-weight: 740;
}
.em-rare-text {
  flex: 1;
  min-width: 0;
  color: var(--text);
  font-size: 20rpx;
  line-height: 1.42;
}

.em-empty {
  margin-top: 24rpx;
  padding: 60rpx 28rpx;
  border-radius: 28rpx;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12rpx;
  text-align: center;
  color: var(--text-secondary);
}
.em-empty-title {
  color: var(--text);
  font-size: 28rpx;
  font-weight: 740;
}
.em-empty-sub {
  color: var(--text-secondary);
  font-size: 23rpx;
  line-height: 1.5;
}

@media (prefers-reduced-motion: reduce) {
  .em-limit-pill,
  .em-launch-btn,
  .em-icon-btn,
  .em-ai-btn {
    transition: none;
  }
}
</style>

<style>
html[data-theme="dark"] .emergency-page .em-hero,
html.has-photo.photo-dark .emergency-page .em-hero {
  border-color: rgba(255, 130, 149, 0.30);
  background-image: linear-gradient(135deg, rgba(255, 110, 136, 0.15), rgba(245, 152, 66, 0.10) 58%, transparent);
}
html[data-theme="dark"] .emergency-page .em-hero-badge,
html.has-photo.photo-dark .emergency-page .em-hero-badge {
  background: rgba(255, 118, 142, 0.22);
  color: #ffb2bf;
}
html[data-theme="dark"] .emergency-page .em-stat-pill.is-overdue .em-stat-num,
html.has-photo.photo-dark .emergency-page .em-stat-pill.is-overdue .em-stat-num {
  color: #ffb36b;
}
html[data-theme="dark"] .emergency-page .em-stat-pill.is-rare .em-stat-num,
html.has-photo.photo-dark .emergency-page .em-stat-pill.is-rare .em-stat-num {
  color: #fcd380;
}
html[data-theme="dark"] .emergency-page .em-overdue-pill,
html.has-photo.photo-dark .emergency-page .em-overdue-pill,
html[data-theme="dark"] .emergency-page .em-wrong-pill.is-habitual,
html.has-photo.photo-dark .emergency-page .em-wrong-pill.is-habitual,
html[data-theme="dark"] .emergency-page .em-reason-tag.is-warn,
html.has-photo.photo-dark .emergency-page .em-reason-tag.is-warn {
  border-color: rgba(251, 146, 60, 0.42);
  background: rgba(251, 146, 60, 0.20);
  color: #ffc890;
}
html[data-theme="dark"] .emergency-page .em-rare-hint,
html.has-photo.photo-dark .emergency-page .em-rare-hint {
  border-color: rgba(245, 189, 86, 0.32);
  background: rgba(245, 189, 86, 0.14);
}
html[data-theme="dark"] .emergency-page .em-rare-tag,
html.has-photo.photo-dark .emergency-page .em-rare-tag,
html[data-theme="dark"] .emergency-page .em-reason-tag.is-amber,
html.has-photo.photo-dark .emergency-page .em-reason-tag.is-amber {
  border-color: rgba(245, 189, 86, 0.40);
  background: rgba(245, 189, 86, 0.20);
  color: #fcd88f;
}
html[data-theme="dark"] .emergency-page .em-reason-tag.is-purple,
html.has-photo.photo-dark .emergency-page .em-reason-tag.is-purple {
  border-color: rgba(167, 139, 250, 0.42);
  background: rgba(139, 92, 246, 0.22);
  color: #ddd6fe;
}
html[data-theme="dark"] .emergency-page .em-reason-tag.is-cyan,
html.has-photo.photo-dark .emergency-page .em-reason-tag.is-cyan {
  border-color: rgba(119, 214, 223, 0.38);
  background: rgba(119, 214, 223, 0.18);
  color: #c5f2f7;
}
html[data-theme="dark"] .emergency-page .em-wrong-pill.is-nemesis,
html.has-photo.photo-dark .emergency-page .em-wrong-pill.is-nemesis,
html[data-theme="dark"] .emergency-page .em-reason-tag.is-danger,
html.has-photo.photo-dark .emergency-page .em-reason-tag.is-danger {
  border-color: rgba(255, 112, 136, 0.44);
  background: rgba(255, 112, 136, 0.20);
  color: #ffb0be;
}
html[data-theme="dark"] .emergency-page .em-launch-btn.is-quiz,
html.has-photo.photo-dark .emergency-page .em-launch-btn.is-quiz {
  background: rgba(255, 118, 142, 0.20);
  border-color: rgba(255, 130, 149, 0.40);
  color: #ffb2bf;
}
html[data-theme="dark"] .emergency-page .em-launch-btn.is-radio,
html.has-photo.photo-dark .emergency-page .em-launch-btn.is-radio {
  background: rgba(119, 214, 223, 0.16);
  border-color: rgba(119, 214, 223, 0.36);
  color: #c5f2f7;
}
html.glass-off .emergency-page .em-hero,
html.glass-off .emergency-page .em-word-card {
  background-color: var(--surface);
  background-image: none;
}
html.is-wide .emergency-page .em-breakdown-grid {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}
html.is-wide .emergency-page .em-word-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16rpx;
  align-items: start;
}
html.is-wide .emergency-page .em-word-card {
  min-width: 0;
}
</style>
