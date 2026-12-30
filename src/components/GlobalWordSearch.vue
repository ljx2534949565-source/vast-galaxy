<template>
  <view class="gws-root" :class="{ 'is-compact': compact, 'is-open': showPanel }" @click.stop>
    <!-- 玻璃搜索条 -->
    <view class="gws-bar glass-card" :class="{ 'is-focused': isFocused, 'is-has-query': hasQuery }">
      <view class="gws-search-icon" aria-hidden="true">
        <svg
          :width="compact ? 15 : 17"
          :height="compact ? 15 : 17"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.8-3.8" />
        </svg>
      </view>

      <input
        v-model="query"
        class="gws-input"
        type="text"
        confirm-type="search"
        :placeholder="placeholder"
        :aria-label="placeholder"
        @focus="onFocus"
        @blur="onBlur"
      />

      <text v-if="hasQuery" class="gws-count-pill serif">
        {{ results.length > 0 ? `${results.length} 词` : '0' }}
      </text>

      <button
        v-if="hasQuery && panelCollapsed"
        class="gws-toggle-btn"
        aria-label="展开搜索结果"
        @click.stop="expand"
      >
        <text>展开</text>
      </button>

      <button
        v-if="hasQuery"
        class="gws-clear-btn"
        aria-label="清空搜索"
        @click.stop="clear"
      >
        <AppIcon name="close" :size="compact ? 13 : 14" />
      </button>
    </view>

    <!-- 实时匹配结果面板 -->
    <view v-if="showPanel" class="gws-panel glass-card">
      <view class="gws-panel-head">
        <text class="gws-panel-title">
          {{ results.length > 0 ? `匹配 ${results.length} 个单词` : '未找到匹配单词' }}
        </text>
        <view class="gws-panel-head-acts">
          <text v-if="results.length > 0" class="gws-panel-tip">点击快捷操作即刻生效</text>
          <button class="gws-collapse-btn" aria-label="收起搜索结果" @click.stop="collapse">
            <text>收起</text>
          </button>
        </view>
      </view>

      <view v-if="results.length > 0" class="gws-list">
        <view
          v-for="row in resultRows"
          :key="row.word.id"
          class="gws-row"
          :class="[`is-temp-${row.temp.level}`, { 'is-known': row.known, 'has-rare': !!row.rare }]"
          @click.stop
        >
          <view class="gws-row-main">
            <view class="gws-word-line">
              <text class="gws-word serif">{{ row.word.word }}</text>
              <text v-if="row.word.phonetic" class="gws-phonetic serif">{{ row.word.phonetic }}</text>
              <text
                class="gws-loc-badge"
                :class="wordTierClass(row.word)"
              >{{ formatLoc(row.word) }}</text>
              <text
                class="gws-temp-badge"
                :class="`is-${row.temp.level}`"
                :style="{
                  color: row.tempMeta.color,
                  background: row.tempMeta.bg,
                  borderColor: row.tempMeta.border
                }"
              >
                {{ row.temp.icon }} {{ row.temp.label }}
              </text>
              <text v-if="row.rare" class="gws-rare-badge">僻义</text>
            </view>

            <view class="gws-meaning">
              <text v-if="row.word.pos" class="gws-pos">{{ row.word.pos }}</text>
              <text class="gws-meaning-text">{{ row.word.meaning }}</text>
            </view>

            <view v-if="row.rare" class="gws-rare-line">
              <text class="gws-rare-tag">常考</text>
              <text class="gws-rare-tip">{{ row.rare.highlight }} · {{ row.rare.tip }}</text>
            </view>
          </view>

          <view class="gws-actions" @click.stop>
            <button
              class="gws-act-btn is-sound"
              :class="{ 'is-speaking': speakingId === row.word.id }"
              :aria-label="`朗读 ${row.word.word}`"
              @click.stop="speakWord(row.word)"
            >
              <AppIcon name="volume" :size="15" />
            </button>

            <button
              class="gws-act-btn is-fav"
              :class="{ on: row.favorite }"
              :aria-label="row.favorite ? `取消收藏 ${row.word.word}` : `收藏 ${row.word.word}`"
              :aria-pressed="row.favorite"
              @click.stop="toggleFav(row.word)"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                :fill="row.favorite ? 'currentColor' : 'none'"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
              </svg>
            </button>

            <button
              class="gws-act-btn is-known"
              :class="{ on: row.known }"
              :aria-label="row.known ? `取消 ${row.word.word} 已会标记` : `将 ${row.word.word} 标为已会`"
              :aria-pressed="row.known"
              @click.stop="toggleKnown(row.word)"
            >
              <AppIcon name="check" :size="13" />
              <text v-if="row.known" class="gws-known-label">已会</text>
            </button>

            <button
              class="gws-act-btn is-ai"
              :class="{ 'has-note': row.hasAiNote }"
              :aria-label="`AI 助记 ${row.word.word}`"
              @click.stop="openAiHelper(row.word)"
            >
              <AppIcon name="sparkles" :size="14" />
            </button>

            <button
              class="gws-act-btn is-jump"
              :aria-label="isCustomWord(row.word) ? `查看扩展词 ${row.word.word}` : `跳到 ${row.word.word} 所在课`"
              @click.stop="jumpToLesson(row.word)"
            >
              <svg
                width="13"
                height="13"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.1"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="M7 17 17 7" />
                <path d="M8 7h9v9" />
              </svg>
              <text class="gws-jump-text">{{ isCustomWord(row.word) ? '查看扩展词' : '跳到该课' }}</text>
            </button>
          </view>
        </view>
      </view>

      <view v-else class="gws-empty">
        <text class="gws-empty-title">没有匹配「{{ trimmedQuery }}」的词条</text>
        <text class="gws-empty-sub">试试输入英文前缀、字母片段或简短中文释义</text>
      </view>
    </view>

    <!-- 内部直接挂载 AI 助记弹窗，方便任意页面一键生成/回看 -->
    <WordAiHelperModal
      :open="aiModalOpen"
      :word="aiModalWord"
      @close="closeAiHelper"
    />
  </view>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import WordAiHelperModal from '@/components/WordAiHelperModal.vue';
import { useTTS } from '@/composables/useTTS';
import { getRareMeaning, type RareMeaningInfo } from '@/data/rareMeanings';
import { useProgressStore } from '@/stores/progress';
import {
  computeWordTemperature,
  MEMORY_TEMP_META,
  type MemoryTempInfo,
  type MemoryTempLevel
} from '@/utils/memoryTemp';
import type { WordItem } from '@/utils/quiz';
import { formatWordLocation, getAllCoreWords, isCustomWord } from '@/utils/wordLookup';
import { searchWords } from '@/utils/wordSearch';
import { useBackOverlay } from '@/utils/backNav';

interface SearchRowView {
  word: WordItem;
  temp: MemoryTempInfo;
  tempMeta: (typeof MEMORY_TEMP_META)[MemoryTempLevel];
  rare: RareMeaningInfo | null;
  favorite: boolean;
  known: boolean;
  hasAiNote: boolean;
}

const props = withDefaults(
  defineProps<{
    placeholder?: string;
    compact?: boolean;
    maxResults?: number;
  }>(),
  {
    placeholder: '搜索 2192 词（英文 / 中文释义）…',
    compact: false,
    maxResults: 30
  }
);

const emit = defineEmits<{
  (e: 'jump', word: WordItem): void;
  (e: 'ai-open', word: WordItem): void;
}>();

const progress = useProgressStore();
if (!progress.loaded) progress.init();
const tts = useTTS();

const allWords = computed<WordItem[]>(() => [...getAllCoreWords(), ...progress.customWords]);

const query = ref('');
const isFocused = ref(false);
const panelCollapsed = ref(false);
const speakingId = ref<number | null>(null);
const aiModalOpen = ref(false);
const aiModalWord = ref<WordItem | null>(null);

const trimmedQuery = computed(() => query.value.trim());
const hasQuery = computed(() => trimmedQuery.value.length > 0);
const showPanel = computed(() => hasQuery.value && !panelCollapsed.value);

const overlayId = `global-word-search-${Math.random().toString(36).slice(2, 8)}`;
useBackOverlay(showPanel, () => collapse(), {
  id: overlayId,
  priority: 210,
  scope: 'page'
});

const results = computed<WordItem[]>(() => {
  if (!hasQuery.value) return [];
  return searchWords(allWords.value, trimmedQuery.value, props.maxResults);
});

const resultRows = computed<SearchRowView[]>(() => {
  const now = Date.now();
  return results.value.map((word) => {
    const key = String(word.id);
    const temp = computeWordTemperature(word.id, progress.progress[key], {
      wrongCount: progress.wrongCountOf(word.id),
      now
    });
    return {
      word,
      temp,
      tempMeta: MEMORY_TEMP_META[temp.level],
      rare: getRareMeaning(word.word),
      favorite: progress.isWordFavorite(word.id),
      known: progress.isWordKnown(word.id),
      hasAiNote: !!progress.getWordAiNote(word.id)
    };
  });
});

watch(trimmedQuery, (val) => {
  if (val) {
    panelCollapsed.value = false;
  }
});

function formatLoc(word: WordItem): string {
  return formatWordLocation(word);
}

function wordTierClass(word: WordItem): string {
  if (!isCustomWord(word)) return '';
  return word.tier === 'beyond' ? 'is-tier-beyond' : 'is-tier-extended';
}

function onFocus() {
  isFocused.value = true;
  if (hasQuery.value) {
    panelCollapsed.value = false;
  }
}

function onBlur() {
  isFocused.value = false;
}

function clear() {
  query.value = '';
  panelCollapsed.value = false;
}

function collapse() {
  panelCollapsed.value = true;
}

function expand() {
  if (hasQuery.value) {
    panelCollapsed.value = false;
  }
}

function speakWord(word: WordItem) {
  speakingId.value = word.id;
  tts
    .speak(word.word, { lang: 'en' })
    .catch(() => undefined)
    .finally(() => {
      if (speakingId.value === word.id) {
        speakingId.value = null;
      }
    });
}

function toggleFav(word: WordItem) {
  const next = progress.toggleWordFavorite(word.id);
  uni.showToast({
    title: next ? '已加入收藏夹' : '已取消收藏',
    icon: 'none',
    duration: 1100
  });
}

function toggleKnown(word: WordItem) {
  const next = progress.toggleWordKnown(word.id);
  uni.showToast({
    title: next ? '已标为已会，不再重复推送' : '已恢复为待学习',
    icon: 'none',
    duration: 1200
  });
}

function openAiHelper(word: WordItem) {
  aiModalWord.value = word;
  aiModalOpen.value = true;
  emit('ai-open', word);
}

function closeAiHelper() {
  aiModalOpen.value = false;
}

function jumpToLesson(word: WordItem) {
  emit('jump', word);
  if (isCustomWord(word)) {
    uni.navigateTo({
      url: `/pages/words/words?tab=custom&word=${encodeURIComponent(word.word)}`
    });
    return;
  }
  const unit = word.unit || Math.ceil((word.lesson || 1) / 4);
  const lesson = word.lesson || 1;
  uni.navigateTo({
    url: `/pages/words/words?unit=${unit}&lesson=${lesson}&word=${encodeURIComponent(word.word)}`
  });
}

defineExpose({ clear, collapse, expand });
</script>

<style scoped>
.gws-root {
  position: relative;
  width: 100%;
  z-index: 20;
}
.gws-root.is-open {
  z-index: 80;
}

.gws-bar {
  display: flex;
  align-items: center;
  gap: 12rpx;
  padding: 14rpx 18rpx;
  border-radius: 24rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  transition: transform 140ms ease, opacity 140ms ease;
}
.gws-root.is-compact .gws-bar {
  padding: 10rpx 16rpx;
  border-radius: 22rpx;
  gap: 10rpx;
}
.gws-bar.is-focused {
  border-color: rgba(var(--accent-rgb), 0.45);
  box-shadow: 0 12rpx 28rpx -16rpx var(--glow), inset 0 1rpx 0 var(--glass-sheen);
}

.gws-search-icon {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-secondary);
}
.gws-bar.is-focused .gws-search-icon {
  color: var(--accent-ink);
}

.gws-input {
  flex: 1;
  min-width: 0;
  height: 46rpx;
  line-height: 46rpx;
  color: var(--text);
  font-size: 25rpx;
  background: transparent;
}
.gws-root.is-compact .gws-input {
  height: 42rpx;
  line-height: 42rpx;
  font-size: 23rpx;
}

.gws-count-pill {
  flex: 0 0 auto;
  padding: 2rpx 12rpx;
  border-radius: 999rpx;
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
  font-size: 19rpx;
  font-weight: 720;
  font-variant-numeric: tabular-nums;
}

.gws-toggle-btn {
  flex: 0 0 auto;
  margin: 0;
  padding: 4rpx 12rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 19rpx;
  font-weight: 660;
  line-height: 1.3;
  transition: transform 120ms ease;
}
.gws-toggle-btn::after { border: 0; }
.gws-toggle-btn:active { transform: scale(0.94); }

.gws-clear-btn {
  flex: 0 0 auto;
  width: 40rpx;
  height: 40rpx;
  margin: 0;
  padding: 0;
  border-radius: 50%;
  border: 0;
  background: rgba(120, 138, 165, 0.18);
  color: var(--text-secondary);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 120ms ease;
}
.gws-clear-btn::after { border: 0; }
.gws-clear-btn:active { transform: scale(0.9); }

/* 展开结果面板 */
.gws-panel {
  margin-top: 12rpx;
  padding: 16rpx;
  border-radius: 26rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-strong);
  box-shadow: 0 24rpx 50rpx -26rpx var(--shadow-dark), inset 0 1rpx 0 var(--glass-sheen);
  animation: gws-panel-in 180ms cubic-bezier(0.22, 1, 0.32, 1) both;
  will-change: transform, opacity;
}

@keyframes gws-panel-in {
  from {
    opacity: 0;
    transform: translate3d(0, -10rpx, 0) scale(0.985);
  }
  to {
    opacity: 1;
    transform: translate3d(0, 0, 0) scale(1);
  }
}

.gws-panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
  padding: 2rpx 6rpx 12rpx;
  border-bottom: 1rpx solid var(--sheet-line);
}
.gws-panel-title {
  color: var(--text);
  font-size: 22rpx;
  font-weight: 740;
}
.gws-panel-head-acts {
  display: flex;
  align-items: center;
  gap: 12rpx;
}
.gws-panel-tip {
  color: var(--text-secondary);
  font-size: 19rpx;
}
.gws-collapse-btn {
  margin: 0;
  padding: 4rpx 14rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 19rpx;
  font-weight: 660;
  line-height: 1.3;
  transition: transform 120ms ease;
}
.gws-collapse-btn::after { border: 0; }
.gws-collapse-btn:active { transform: scale(0.94); }

.gws-list {
  display: flex;
  flex-direction: column;
  gap: 10rpx;
  max-height: 58vh;
  overflow-y: auto;
  overscroll-behavior-y: contain;
  -webkit-overflow-scrolling: touch;
  padding-top: 12rpx;
}

.gws-row {
  content-visibility: auto;
  contain-intrinsic-size: auto 150rpx;
  display: flex;
  flex-direction: column;
  gap: 10rpx;
  padding: 16rpx 18rpx;
  border-radius: 20rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
}
.gws-row.is-temp-burning {
  border-color: rgba(249, 115, 22, 0.34);
  background: linear-gradient(135deg, rgba(249, 115, 22, 0.08), var(--surface-soft) 58%);
}
.gws-row.is-temp-frozen {
  border-color: rgba(96, 165, 250, 0.38);
  background: linear-gradient(135deg, rgba(96, 165, 250, 0.10), var(--surface-soft) 58%);
}
.gws-row.is-known {
  border-color: rgba(22, 136, 95, 0.28);
}

.gws-row-main {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6rpx;
}

.gws-word-line {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6rpx 10rpx;
}
.gws-word {
  color: var(--text);
  font-size: 31rpx;
  font-weight: 760;
  line-height: 1.2;
  word-break: break-word;
}
.gws-phonetic {
  color: var(--text-secondary);
  font-size: 20rpx;
}
.gws-loc-badge {
  padding: 1rpx 10rpx;
  border-radius: 999rpx;
  border: 1rpx solid transparent;
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-ink);
  font-size: 18rpx;
  font-weight: 720;
  font-variant-numeric: tabular-nums;
}
.gws-loc-badge.is-tier-extended {
  background: rgba(99, 102, 241, 0.14);
  border-color: rgba(99, 102, 241, 0.34);
  color: #4f46e5;
}
.gws-loc-badge.is-tier-beyond {
  background: rgba(217, 119, 6, 0.14);
  border-color: rgba(217, 119, 6, 0.36);
  color: #b45309;
}
.gws-temp-badge {
  padding: 1rpx 10rpx;
  border-radius: 999rpx;
  border: 1rpx solid transparent;
  font-size: 18rpx;
  font-weight: 680;
  line-height: 1.35;
}
.gws-rare-badge {
  padding: 1rpx 9rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(217, 142, 20, 0.36);
  background: rgba(245, 179, 54, 0.15);
  color: #9e5d06;
  font-size: 17rpx;
  font-weight: 720;
}

.gws-meaning {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 6rpx;
  color: var(--text);
  font-size: 23rpx;
  line-height: 1.45;
}
.gws-pos {
  padding: 0 7rpx;
  border-radius: 6rpx;
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-ink);
  font-size: 18rpx;
  font-weight: 700;
}
.gws-meaning-text {
  color: var(--text);
  word-break: break-word;
}

.gws-rare-line {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 6rpx;
  padding: 6rpx 10rpx;
  border-radius: 12rpx;
  border: 1rpx solid rgba(217, 142, 20, 0.24);
  background: rgba(245, 179, 54, 0.08);
}
.gws-rare-tag {
  padding: 0 6rpx;
  border-radius: 5rpx;
  background: rgba(217, 142, 20, 0.18);
  color: #9e5d06;
  font-size: 17rpx;
  font-weight: 740;
}
.gws-rare-tip {
  flex: 1;
  min-width: 0;
  color: var(--text-secondary);
  font-size: 19rpx;
  line-height: 1.4;
}

.gws-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8rpx;
  padding-top: 2rpx;
}
.gws-act-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5rpx;
  height: 48rpx;
  min-width: 48rpx;
  margin: 0;
  padding: 0 12rpx;
  border-radius: 14rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text-secondary);
  font-size: 19rpx;
  font-weight: 680;
  line-height: 1;
  transition: transform 120ms ease, opacity 120ms ease;
  -webkit-tap-highlight-color: transparent;
}
.gws-act-btn::after { border: 0; }
.gws-act-btn:active { transform: scale(0.92); }

.gws-act-btn.is-sound {
  color: var(--accent-ink);
}
.gws-act-btn.is-sound.is-speaking {
  background: var(--accent-gradient);
  border-color: transparent;
  color: var(--accent-contrast);
}

.gws-act-btn.is-fav.on {
  border-color: rgba(245, 158, 11, 0.48);
  background: rgba(245, 158, 11, 0.16);
  color: #d97706;
}

.gws-act-btn.is-known.on {
  border-color: rgba(22, 136, 95, 0.42);
  background: rgba(22, 136, 95, 0.14);
  color: var(--success);
}
.gws-known-label {
  font-size: 18rpx;
  font-weight: 720;
}

.gws-act-btn.is-ai {
  color: var(--accent-ink);
}
.gws-act-btn.is-ai.has-note {
  border-color: rgba(var(--accent-rgb), 0.44);
  background: rgba(var(--accent-rgb), 0.16);
  color: var(--accent-ink);
}

.gws-act-btn.is-jump {
  margin-left: auto;
  border-color: rgba(var(--accent-rgb), 0.28);
  background: rgba(var(--accent-rgb), 0.10);
  color: var(--accent-ink);
  padding: 0 14rpx;
}
.gws-jump-text {
  font-size: 18rpx;
  font-weight: 720;
}

.gws-empty {
  padding: 36rpx 20rpx;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8rpx;
  text-align: center;
}
.gws-empty-title {
  color: var(--text);
  font-size: 24rpx;
  font-weight: 700;
}
.gws-empty-sub {
  color: var(--text-secondary);
  font-size: 20rpx;
}

@media (prefers-reduced-motion: reduce) {
  .gws-panel,
  .gws-bar,
  .gws-act-btn,
  .gws-toggle-btn,
  .gws-collapse-btn,
  .gws-clear-btn {
    animation: none;
    transition: none;
  }
}
</style>

<style>
html[data-theme="dark"] .gws-root .gws-panel,
html.has-photo.photo-dark .gws-root .gws-panel {
  background: rgba(24, 34, 50, 0.90);
}
html[data-theme="dark"] .gws-root .gws-rare-badge,
html.has-photo.photo-dark .gws-root .gws-rare-badge,
html[data-theme="dark"] .gws-root .gws-rare-tag,
html.has-photo.photo-dark .gws-root .gws-rare-tag {
  background: rgba(245, 189, 86, 0.22);
  border-color: rgba(245, 189, 86, 0.42);
  color: #fcd88f;
}
html[data-theme="dark"] .gws-root .gws-rare-line,
html.has-photo.photo-dark .gws-root .gws-rare-line {
  background: rgba(245, 189, 86, 0.12);
  border-color: rgba(245, 189, 86, 0.30);
}
html[data-theme="dark"] .gws-root .gws-act-btn.is-fav.on,
html.has-photo.photo-dark .gws-root .gws-act-btn.is-fav.on {
  color: #fbbf24;
  border-color: rgba(251, 191, 36, 0.48);
  background: rgba(251, 191, 36, 0.18);
}
html[data-theme="dark"] .gws-root .gws-act-btn.is-known.on,
html.has-photo.photo-dark .gws-root .gws-act-btn.is-known.on {
  color: #5ce0a8;
  border-color: rgba(92, 224, 168, 0.42);
  background: rgba(92, 224, 168, 0.15);
}
html[data-theme="dark"] .gws-root .gws-loc-badge.is-tier-extended,
html.has-photo.photo-dark .gws-root .gws-loc-badge.is-tier-extended {
  background: rgba(99, 102, 241, 0.24);
  border-color: rgba(129, 140, 248, 0.46);
  color: #a5b4fc;
}
html[data-theme="dark"] .gws-root .gws-loc-badge.is-tier-beyond,
html.has-photo.photo-dark .gws-root .gws-loc-badge.is-tier-beyond {
  background: rgba(217, 119, 6, 0.24);
  border-color: rgba(251, 191, 36, 0.46);
  color: #fcd34d;
}
html.glass-liquid .gws-root .gws-bar,
html.glass-liquid .gws-root .gws-panel {
  border-color: var(--glass-edge);
}
html.glass-off .gws-root .gws-bar,
html.glass-off .gws-root .gws-panel {
  background: var(--dialog-fill);
  border-color: var(--line);
}
html.is-wide .gws-root .gws-list {
  max-height: 52vh;
}
</style>
