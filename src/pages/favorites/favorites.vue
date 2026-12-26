<template>
  <view class="page favorites-page">
    <view class="page-content">
      <!-- 顶栏：返回 + 标题 + 刷收藏词 -->
      <view class="top-bar fav-top-bar">
        <button class="icon-button" aria-label="返回" @click="goBack">
          <AppIcon name="back" :size="25" />
        </button>
        <view class="fav-heading">
          <view class="top-title">收藏夹 &amp; AI 助记本</view>
          <view class="top-subtitle">{{ headerSubtitle }}</view>
        </view>
        <button
          class="fav-study-btn"
          :class="{ 'is-empty': favoriteEntries.length === 0 }"
          aria-label="刷收藏词"
          @click="startFavoriteStudy"
        >
          <text class="fav-study-btn-text">刷收藏词</text>
        </button>
      </view>

      <!-- 全局查词快捷入口 -->
      <view class="fav-search-wrap">
        <GlobalWordSearch
          compact
          placeholder="搜词并快速收藏 / 生成 AI 助记…"
        />
      </view>

      <!-- 两档主切换胶囊 -->
      <view class="fav-tabs" role="tablist" aria-label="收藏夹频道切换">
        <button
          class="fav-tab"
          :class="{ on: activeTab === 'favorites' }"
          role="tab"
          :aria-selected="activeTab === 'favorites'"
          @click="activeTab = 'favorites'"
        >
          <text class="fav-tab-label">⭐ 收藏单词</text>
          <text class="fav-tab-count serif">{{ favoriteEntries.length }}</text>
        </button>
        <button
          class="fav-tab"
          :class="{ on: activeTab === 'ai_notes' }"
          role="tab"
          :aria-selected="activeTab === 'ai_notes'"
          @click="activeTab = 'ai_notes'"
        >
          <text class="fav-tab-label">✨ AI 助记本</text>
          <text class="fav-tab-count serif">{{ aiNoteEntries.length }}</text>
        </button>
      </view>

      <!-- 当前频道列表 -->
      <view v-if="activeEntries.length > 0" class="fav-list">
        <view
          v-for="item in activeEntries"
          :key="`${activeTab}-${item.word.id}`"
          class="fav-card glass-card"
          :class="[`is-temp-${item.temp.level}`, { 'is-known': item.known }]"
        >
          <!-- 顶部冰火温度装饰细边（纯静态 CSS） -->
          <view v-if="item.temp.level === 'burning' || item.temp.level === 'frozen'" class="fav-temp-rail" aria-hidden="true" />

          <!-- 词头行 -->
          <view class="fav-card-head">
            <view class="fav-word-meta">
              <view class="fav-word-line">
                <text class="fav-word serif">{{ item.word.word }}</text>
                <text v-if="item.word.phonetic" class="fav-phonetic serif">{{ item.word.phonetic }}</text>
                <text v-if="item.known" class="fav-known-pill">已会</text>
              </view>
              <view class="fav-badges">
                <text class="fav-loc-badge">{{ formatLoc(item.word) }}</text>
                <text
                  class="fav-temp-badge"
                  :style="{
                    color: item.tempMeta.color,
                    background: item.tempMeta.bg,
                    borderColor: item.tempMeta.border
                  }"
                >
                  {{ item.temp.icon }} {{ item.temp.shortText }}
                </text>
                <text v-if="item.rare" class="fav-rare-pill">熟词僻义</text>
              </view>
            </view>

            <view class="fav-head-acts">
              <button
                class="fav-icon-btn is-sound"
                :class="{ 'is-speaking': speakingId === item.word.id }"
                :aria-label="`朗读 ${item.word.word}`"
                @click.stop="speakWord(item.word)"
              >
                <AppIcon name="volume" :size="18" />
              </button>
              <button
                class="fav-icon-btn is-star"
                :class="{ on: item.favorite }"
                :aria-label="item.favorite ? `取消收藏 ${item.word.word}` : `收藏 ${item.word.word}`"
                :aria-pressed="item.favorite"
                @click.stop="toggleFav(item.word)"
              >
                <svg
                  width="17"
                  height="17"
                  viewBox="0 0 24 24"
                  :fill="item.favorite ? 'currentColor' : 'none'"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                </svg>
              </button>
            </view>
          </view>

          <!-- 释义 -->
          <view class="fav-meaning">
            <text v-if="item.word.pos" class="fav-pos">{{ item.word.pos }}</text>
            <text class="fav-meaning-text">{{ item.word.meaning }}</text>
          </view>

          <!-- 熟词僻义提示 -->
          <view v-if="item.rare" class="fav-rare-strip">
            <text class="fav-rare-tag">高频僻义</text>
            <text class="fav-rare-text">
              熟义「{{ item.rare.common }}」→ 考研「{{ item.rare.highlight }}」· {{ item.rare.tip }}
            </text>
          </view>

          <!-- 用户手写笔记 -->
          <view v-if="item.userNote" class="fav-user-note">
            <text class="fav-user-note-tag">我的笔记</text>
            <text class="fav-user-note-text">{{ item.userNote }}</text>
          </view>

          <!-- AI 助记内联展区 -->
          <view v-if="item.aiNote" class="fav-ai-box">
            <view class="fav-ai-head">
              <view class="fav-ai-meta">
                <text class="fav-ai-tag">✨ AI 助记</text>
                <text class="fav-ai-source">
                  {{ item.aiNote.source === 'cloud' ? '云端生成' : '本地生成' }} · {{ formatTime(item.aiNote.updatedAt) }}
                </text>
              </view>
              <button
                v-if="item.isLongNote"
                class="fav-ai-expand-btn"
                @click.stop="toggleExpand(item.word.id)"
              >
                <text>{{ isExpanded(item.word.id) ? '收起' : '展开全文' }}</text>
              </button>
            </view>

            <view class="fav-ai-lines" :class="{ 'is-clamped': item.isLongNote && !isExpanded(item.word.id) }">
              <view
                v-for="(line, lIdx) in item.parsedNote"
                :key="lIdx"
                class="fav-ai-line"
                :class="{ 'is-heading': line.isHeading, 'is-empty': line.isEmpty }"
              >
                <template v-for="(seg, sIdx) in line.segments" :key="sIdx">
                  <text v-if="seg.bold" class="fav-seg-bold">{{ seg.text }}</text>
                  <text v-else class="fav-seg-text">{{ seg.text }}</text>
                </template>
              </view>
            </view>

            <view class="fav-ai-acts">
              <button class="fav-mini-btn is-regen" @click.stop="openAiHelper(item.word, true)">
                <AppIcon name="reset" :size="12" />
                <text>重新生成</text>
              </button>
              <button class="fav-mini-btn is-del" @click.stop="confirmDeleteAiNote(item.word)">
                <AppIcon name="trash" :size="12" />
                <text>删除助记</text>
              </button>
            </view>
          </view>

          <!-- 暂无助记时提供轻按钮 -->
          <view v-else class="fav-no-ai">
            <text class="fav-no-ai-hint">暂无 AI 助记，生成后将永久保存在此</text>
            <button class="fav-gen-btn" @click.stop="openAiHelper(item.word, false)">
              <AppIcon name="sparkles" :size="13" />
              <text>生成 AI 助记</text>
            </button>
          </view>

          <!-- 底栏动作：直达该课 + 已会切换 -->
          <view class="fav-footer">
            <button
              class="fav-known-toggle"
              :class="{ on: item.known }"
              @click.stop="toggleKnown(item.word)"
            >
              <AppIcon name="check" :size="13" />
              <text>{{ item.known ? '已标记会背' : '标为已会' }}</text>
            </button>
            <button class="fav-jump-btn" @click.stop="jumpToWord(item.word)">
              <text>直达该课</text>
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
            </button>
          </view>
        </view>
      </view>

      <!-- 空状态 -->
      <view v-else class="fav-empty glass-card">
        <view class="fav-empty-icon">
          <AppIcon :name="activeTab === 'favorites' ? 'book' : 'sparkles'" :size="38" />
        </view>
        <view class="fav-empty-title">
          {{ activeTab === 'favorites' ? '还没有收藏单词' : '还没有保存的 AI 助记' }}
        </view>
        <view class="fav-empty-copy">
          {{ activeTab === 'favorites'
            ? '用上方全局搜索条即可秒搜全库单词并点亮收藏星标，也可以在学习页和 AI 助记弹窗顶栏一键收藏。'
            : '在任意单词点开「AI 助记」，生成完成后都会自动永久保存在这里，哪怕未标星也不怕关闭丢失。' }}
        </view>
        <view class="fav-empty-acts">
          <button class="primary-button fav-empty-btn" @click="goWords">去「看单词」逛逛</button>
        </view>
      </view>
    </view>

    <WordAiHelperModal
      :open="aiModalOpen"
      :word="aiModalWord"
      :regenerate-on-open="aiRegenerate"
      @close="closeAiHelper"
    />
  </view>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { onLoad, onShow, onUnload } from '@dcloudio/uni-app';
import AppIcon from '@/components/AppIcon.vue';
import GlobalWordSearch from '@/components/GlobalWordSearch.vue';
import WordAiHelperModal from '@/components/WordAiHelperModal.vue';
import { useTTS } from '@/composables/useTTS';
import { getRareMeaning, type RareMeaningInfo } from '@/data/rareMeanings';
import { useAiContextStore } from '@/stores/aiContext';
import { useProgressStore } from '@/stores/progress';
import {
  computeWordTemperature,
  MEMORY_TEMP_META,
  type MemoryTempInfo,
  type MemoryTempLevel
} from '@/utils/memoryTemp';
import type { WordItem } from '@/utils/quiz';
import type { WordAiNoteItem } from '@/utils/storage';

type FavoritesTab = 'favorites' | 'ai_notes';

interface TextSegment {
  text: string;
  bold: boolean;
}

interface ParsedLine {
  isHeading: boolean;
  isEmpty: boolean;
  segments: TextSegment[];
}

interface FavoriteCardEntry {
  word: WordItem;
  favorite: boolean;
  known: boolean;
  temp: MemoryTempInfo;
  tempMeta: (typeof MEMORY_TEMP_META)[MemoryTempLevel];
  rare: RareMeaningInfo | null;
  userNote: string;
  aiNote: WordAiNoteItem | null;
  parsedNote: ParsedLine[];
  isLongNote: boolean;
}

const LONG_NOTE_CHARS = 160;
const LONG_NOTE_LINES = 5;

const progress = useProgressStore();
const aiContext = useAiContextStore();
const tts = useTTS();
if (!progress.loaded) progress.init();

const activeTab = ref<FavoritesTab>('favorites');
const expandedIds = ref<Set<number>>(new Set());
const speakingId = ref<number | null>(null);
const aiModalOpen = ref(false);
const aiModalWord = ref<WordItem | null>(null);
const aiRegenerate = ref(false);

function parseAiNoteLines(raw: string): ParsedLine[] {
  const text = String(raw || '');
  if (!text) return [];
  const lines = text.split(/\r?\n/);
  const result: ParsedLine[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      if (result.length > 0 && !result[result.length - 1].isEmpty) {
        result.push({ isHeading: false, isEmpty: true, segments: [] });
      }
      continue;
    }
    const isHeading = /^(?:#{1,3}\s+|[①②③]\s*)/.test(trimmed);
    const cleaned = trimmed.replace(/^#{1,3}\s+/, '');
    const parts = cleaned.split(/\*\*([^*]+)\*\*/g);
    const segments: TextSegment[] = [];
    for (let i = 0; i < parts.length; i += 1) {
      const seg = parts[i];
      if (!seg) continue;
      segments.push({ text: seg, bold: i % 2 === 1 });
    }
    if (segments.length === 0) {
      segments.push({ text: cleaned, bold: false });
    }
    result.push({ isHeading, isEmpty: false, segments });
  }
  while (result.length > 0 && result[result.length - 1].isEmpty) {
    result.pop();
  }
  return result;
}

function buildEntry(word: WordItem, now: number, presetAiNote?: WordAiNoteItem | null): FavoriteCardEntry {
  const key = String(word.id);
  const temp = computeWordTemperature(word.id, progress.progress[key], {
    wrongCount: progress.wrongCountOf(word.id),
    now
  });
  const aiNote = presetAiNote !== undefined ? presetAiNote : progress.getWordAiNote(word.id);
  const parsedNote = aiNote ? parseAiNoteLines(aiNote.content) : [];
  const isLongNote = aiNote
    ? aiNote.content.length > LONG_NOTE_CHARS || parsedNote.length > LONG_NOTE_LINES
    : false;
  return {
    word,
    favorite: progress.isWordFavorite(word.id),
    known: progress.isWordKnown(word.id),
    temp,
    tempMeta: MEMORY_TEMP_META[temp.level],
    rare: getRareMeaning(word.word),
    userNote: progress.getWordNote(word.id),
    aiNote,
    parsedNote,
    isLongNote
  };
}

const favoriteEntries = computed<FavoriteCardEntry[]>(() => {
  const now = Date.now();
  return progress.favoriteWords.map((word) => buildEntry(word, now));
});

const aiNoteEntries = computed<FavoriteCardEntry[]>(() => {
  const now = Date.now();
  return progress.aiNoteWords.map(({ word, note }) => buildEntry(word, now, note));
});

const activeEntries = computed<FavoriteCardEntry[]>(() =>
  activeTab.value === 'favorites' ? favoriteEntries.value : aiNoteEntries.value
);

const headerSubtitle = computed(() =>
  `收藏 ${favoriteEntries.value.length} 词 · 助记 ${aiNoteEntries.value.length} 篇`
);

function formatLoc(word: WordItem): string {
  const unit = word.unit || Math.ceil((word.lesson || 1) / 4);
  const lesson = word.lesson || 1;
  return `U${unit} · L${lesson}`;
}

function formatTime(ts: number): string {
  if (!ts || !Number.isFinite(ts)) return '已保存';
  const d = new Date(ts);
  const month = d.getMonth() + 1;
  const day = d.getDate();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${month}/${day} ${hh}:${mm}`;
}

function isExpanded(wordId: number): boolean {
  return expandedIds.value.has(wordId);
}

function toggleExpand(wordId: number) {
  const next = new Set(expandedIds.value);
  if (next.has(wordId)) {
    next.delete(wordId);
  } else {
    next.add(wordId);
  }
  expandedIds.value = next;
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
    title: next ? '已收藏单词' : '已取消收藏',
    icon: 'none',
    duration: 1100
  });
}

function toggleKnown(word: WordItem) {
  const next = progress.toggleWordKnown(word.id);
  uni.showToast({
    title: next ? '已标记为会背' : '已恢复待学习',
    icon: 'none',
    duration: 1100
  });
}

function openAiHelper(word: WordItem, regenerate: boolean) {
  aiModalWord.value = word;
  aiRegenerate.value = regenerate;
  aiModalOpen.value = true;
}

function closeAiHelper() {
  aiModalOpen.value = false;
  aiRegenerate.value = false;
}

function confirmDeleteAiNote(word: WordItem) {
  uni.showModal({
    title: `删除「${word.word}」的 AI 助记？`,
    content: '删除后不影响收藏状态与背诵进度，之后可随时重新生成。',
    success: (res) => {
      if (res.confirm) {
        progress.deleteWordAiNote(word.id);
        uni.showToast({ title: '已删除助记', icon: 'none', duration: 1100 });
      }
    }
  });
}

function startFavoriteStudy() {
  if (progress.favoriteWords.length === 0) {
    uni.showToast({
      title: '请先收藏单词再开始专练',
      icon: 'none',
      duration: 1500
    });
    return;
  }
  uni.navigateTo({
    url: '/pages/study/study?mode=favorites'
  });
}

function jumpToWord(word: WordItem) {
  const unit = word.unit || Math.ceil((word.lesson || 1) / 4);
  const lesson = word.lesson || 1;
  uni.navigateTo({
    url: `/pages/words/words?unit=${unit}&lesson=${lesson}&word=${encodeURIComponent(word.word)}`
  });
}

function goWords() {
  uni.navigateTo({
    url: '/pages/words/words'
  });
}

function goBack() {
  const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];
  if (pages.length > 1) {
    uni.navigateBack({ delta: 1 });
  } else {
    uni.reLaunch({ url: '/pages/index/index' });
  }
}

function syncAiContext() {
  const label = activeTab.value === 'favorites'
    ? `正在浏览：收藏夹（${favoriteEntries.value.length} 词）`
    : `正在浏览：AI 助记本（${aiNoteEntries.value.length} 条）`;
  aiContext.setContext({
    page: 'other',
    label,
    word: null,
    extraHint: `收藏 ${favoriteEntries.value.length} 词 · AI 助记 ${aiNoteEntries.value.length} 条`
  });
}

watch(
  [activeTab, () => favoriteEntries.value.length, () => aiNoteEntries.value.length],
  () => syncAiContext()
);

onLoad((options) => {
  if (options?.tab === 'ai_notes') {
    activeTab.value = 'ai_notes';
  } else if (options?.tab === 'favorites') {
    activeTab.value = 'favorites';
  }
});

onMounted(() => {
  syncAiContext();
});

onShow(() => {
  if (!progress.loaded) progress.init();
  syncAiContext();
});

onBeforeUnmount(() => {
  aiContext.clearContext('other');
});

onUnload(() => {
  aiContext.clearContext('other');
});
</script>

<style scoped>
.favorites-page {
  min-height: 100vh;
}

.fav-top-bar {
  display: flex;
  align-items: center;
  gap: 16rpx;
}

.fav-heading {
  flex: 1;
  min-width: 0;
}

.fav-study-btn {
  flex: 0 0 auto;
  height: 62rpx;
  margin: 0;
  padding: 0 22rpx;
  border-radius: 999rpx;
  border: 0;
  background: var(--accent-gradient);
  color: var(--accent-contrast);
  box-shadow: 4rpx 8rpx 20rpx var(--glow), inset 0 1rpx 0 rgba(255, 255, 255, 0.28);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 120ms ease, opacity 120ms ease;
  -webkit-tap-highlight-color: transparent;
}
.fav-study-btn::after { border: 0; }
.fav-study-btn:active { transform: scale(0.95); }
.fav-study-btn.is-empty {
  opacity: 0.55;
  box-shadow: none;
}
.fav-study-btn-text {
  font-size: 22rpx;
  font-weight: 740;
  line-height: 1;
}

.fav-search-wrap {
  margin-bottom: 18rpx;
}

/* 两档主切换胶囊 */
.fav-tabs {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8rpx;
  margin-bottom: 22rpx;
  padding: 6rpx;
  border-radius: 26rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
}
.fav-tab {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10rpx;
  height: 70rpx;
  margin: 0;
  padding: 0 14rpx;
  border-radius: 21rpx;
  border: 1rpx solid transparent;
  background: transparent;
  color: var(--text-secondary);
  transition: transform 120ms ease, opacity 120ms ease;
  -webkit-tap-highlight-color: transparent;
}
.fav-tab::after { border: 0; }
.fav-tab:active { transform: scale(0.97); }
.fav-tab.on {
  background: var(--surface-strong);
  border-color: rgba(var(--accent-rgb), 0.26);
  color: var(--text);
  box-shadow: 0 8rpx 20rpx -12rpx var(--shadow-dark), inset 0 1rpx 0 var(--glass-sheen);
}
.fav-tab-label {
  font-size: 24rpx;
  font-weight: 720;
}
.fav-tab-count {
  padding: 2rpx 12rpx;
  border-radius: 999rpx;
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-ink);
  font-size: 20rpx;
  font-weight: 740;
  font-variant-numeric: tabular-nums;
}
.fav-tab.on .fav-tab-count {
  background: var(--accent-gradient);
  color: var(--accent-contrast);
}

/* 卡片列表 */
.fav-list {
  display: flex;
  flex-direction: column;
  gap: 16rpx;
  padding-bottom: 120rpx;
}

.fav-card {
  content-visibility: auto;
  contain-intrinsic-size: auto 320rpx;
  position: relative;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  gap: 14rpx;
  padding: 22rpx 22rpx 18rpx;
  border-radius: 26rpx;
  border: 1rpx solid var(--line);
}
.fav-card.is-temp-burning {
  border-color: rgba(249, 115, 22, 0.36);
  box-shadow: 0 14rpx 34rpx -22rpx rgba(249, 115, 22, 0.45), inset 0 1rpx 0 var(--glass-sheen);
}
.fav-card.is-temp-frozen {
  border-color: rgba(96, 165, 250, 0.42);
  box-shadow: 0 14rpx 34rpx -22rpx rgba(96, 165, 250, 0.48), inset 0 1rpx 0 var(--glass-sheen);
}
.fav-card.is-known {
  border-color: rgba(22, 136, 95, 0.30);
}

.fav-temp-rail {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 6rpx;
  pointer-events: none;
}
.fav-card.is-temp-burning .fav-temp-rail {
  background: linear-gradient(90deg, rgba(249, 115, 22, 0.92), rgba(251, 191, 36, 0.85), rgba(249, 115, 22, 0.25));
}
.fav-card.is-temp-frozen .fav-temp-rail {
  background: linear-gradient(90deg, rgba(96, 165, 250, 0.92), rgba(165, 243, 252, 0.85), rgba(96, 165, 250, 0.28));
}

.fav-card-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12rpx;
}
.fav-word-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 8rpx;
}
.fav-word-line {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 8rpx 12rpx;
}
.fav-word {
  color: var(--text);
  font-size: 38rpx;
  font-weight: 780;
  line-height: 1.15;
  word-break: break-word;
}
.fav-phonetic {
  color: var(--text-secondary);
  font-size: 22rpx;
}
.fav-known-pill {
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  background: rgba(22, 136, 95, 0.14);
  border: 1rpx solid rgba(22, 136, 95, 0.32);
  color: var(--success);
  font-size: 18rpx;
  font-weight: 720;
}

.fav-badges {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8rpx;
}
.fav-loc-badge {
  padding: 2rpx 12rpx;
  border-radius: 999rpx;
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-ink);
  font-size: 19rpx;
  font-weight: 720;
  font-variant-numeric: tabular-nums;
}
.fav-temp-badge {
  padding: 2rpx 12rpx;
  border-radius: 999rpx;
  border: 1rpx solid transparent;
  font-size: 19rpx;
  font-weight: 680;
  line-height: 1.35;
}
.fav-rare-pill {
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(217, 142, 20, 0.36);
  background: rgba(245, 179, 54, 0.14);
  color: #9e5d06;
  font-size: 18rpx;
  font-weight: 720;
}

.fav-head-acts {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 8rpx;
}
.fav-icon-btn {
  width: 56rpx;
  height: 56rpx;
  margin: 0;
  padding: 0;
  border-radius: 17rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 120ms ease;
  -webkit-tap-highlight-color: transparent;
}
.fav-icon-btn::after { border: 0; }
.fav-icon-btn:active { transform: scale(0.9); }
.fav-icon-btn.is-sound {
  color: var(--accent-ink);
}
.fav-icon-btn.is-sound.is-speaking {
  background: var(--accent-gradient);
  border-color: transparent;
  color: var(--accent-contrast);
}
.fav-icon-btn.is-star.on {
  border-color: rgba(245, 158, 11, 0.48);
  background: rgba(245, 158, 11, 0.16);
  color: #d97706;
}

.fav-meaning {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 8rpx;
  font-size: 25rpx;
  line-height: 1.5;
}
.fav-pos {
  padding: 1rpx 8rpx;
  border-radius: 7rpx;
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
  font-size: 19rpx;
  font-weight: 700;
}
.fav-meaning-text {
  color: var(--text);
  word-break: break-word;
}

.fav-rare-strip {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 8rpx;
  padding: 10rpx 14rpx;
  border-radius: 15rpx;
  border: 1rpx solid rgba(183, 120, 34, 0.28);
  background: rgba(245, 179, 54, 0.10);
}
.fav-rare-tag {
  padding: 1rpx 8rpx;
  border-radius: 7rpx;
  background: rgba(183, 120, 34, 0.18);
  color: #9e5d06;
  font-size: 18rpx;
  font-weight: 740;
}
.fav-rare-text {
  flex: 1;
  min-width: 0;
  color: var(--text);
  font-size: 21rpx;
  line-height: 1.45;
}

.fav-user-note {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 8rpx;
  padding: 10rpx 14rpx;
  border-radius: 15rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.22);
  background: rgba(var(--accent-rgb), 0.08);
}
.fav-user-note-tag {
  padding: 1rpx 8rpx;
  border-radius: 6rpx;
  background: rgba(var(--accent-rgb), 0.16);
  color: var(--accent-ink);
  font-size: 18rpx;
  font-weight: 720;
}
.fav-user-note-text {
  flex: 1;
  min-width: 0;
  color: var(--text);
  font-size: 22rpx;
  line-height: 1.5;
  word-break: break-word;
}

/* AI 助记内联展区 */
.fav-ai-box {
  padding: 16rpx;
  border-radius: 20rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  display: flex;
  flex-direction: column;
  gap: 10rpx;
}
.fav-ai-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10rpx;
}
.fav-ai-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8rpx;
}
.fav-ai-tag {
  padding: 2rpx 12rpx;
  border-radius: 999rpx;
  background: rgba(var(--accent-rgb), 0.15);
  color: var(--accent-ink);
  font-size: 19rpx;
  font-weight: 720;
}
.fav-ai-source {
  color: var(--text-secondary);
  font-size: 18rpx;
}
.fav-ai-expand-btn {
  flex: 0 0 auto;
  margin: 0;
  padding: 4rpx 12rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--accent-ink);
  font-size: 19rpx;
  font-weight: 680;
  line-height: 1.3;
}
.fav-ai-expand-btn::after { border: 0; }

.fav-ai-lines {
  display: flex;
  flex-direction: column;
  gap: 6rpx;
}
.fav-ai-lines.is-clamped {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 4;
  overflow: hidden;
}
.fav-ai-line {
  color: var(--text);
  font-size: 23rpx;
  line-height: 1.65;
  word-break: break-word;
}
.fav-ai-line.is-empty {
  height: 8rpx;
}
.fav-seg-bold {
  font-weight: 740;
  color: var(--accent-ink);
}
.fav-seg-text {
  color: var(--text);
}

.fav-ai-acts {
  display: flex;
  align-items: center;
  gap: 10rpx;
  padding-top: 6rpx;
  border-top: 1rpx dashed var(--sheet-line);
}
.fav-mini-btn {
  display: inline-flex;
  align-items: center;
  gap: 6rpx;
  margin: 0;
  padding: 6rpx 14rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  font-size: 19rpx;
  font-weight: 680;
  line-height: 1.25;
  transition: transform 120ms ease;
}
.fav-mini-btn::after { border: 0; }
.fav-mini-btn:active { transform: scale(0.95); }
.fav-mini-btn.is-regen {
  color: var(--accent-ink);
}
.fav-mini-btn.is-del {
  color: var(--danger);
  border-color: rgba(215, 76, 100, 0.28);
  background: rgba(215, 76, 100, 0.08);
}

.fav-no-ai {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
  padding: 12rpx 14rpx;
  border-radius: 16rpx;
  border: 1rpx dashed var(--line);
  background: var(--surface-soft);
}
.fav-no-ai-hint {
  flex: 1;
  min-width: 0;
  color: var(--text-secondary);
  font-size: 20rpx;
}
.fav-gen-btn {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  gap: 6rpx;
  margin: 0;
  padding: 8rpx 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.34);
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
  font-size: 20rpx;
  font-weight: 720;
  line-height: 1.25;
  transition: transform 120ms ease;
}
.fav-gen-btn::after { border: 0; }
.fav-gen-btn:active { transform: scale(0.94); }

.fav-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
  padding-top: 6rpx;
  border-top: 1rpx solid var(--sheet-line);
}
.fav-known-toggle {
  display: inline-flex;
  align-items: center;
  gap: 6rpx;
  margin: 0;
  padding: 8rpx 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 20rpx;
  font-weight: 680;
  line-height: 1.25;
  transition: transform 120ms ease;
}
.fav-known-toggle::after { border: 0; }
.fav-known-toggle:active { transform: scale(0.95); }
.fav-known-toggle.on {
  border-color: rgba(22, 136, 95, 0.40);
  background: rgba(22, 136, 95, 0.14);
  color: var(--success);
}

.fav-jump-btn {
  display: inline-flex;
  align-items: center;
  gap: 6rpx;
  margin: 0;
  padding: 8rpx 18rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.28);
  background: rgba(var(--accent-rgb), 0.10);
  color: var(--accent-ink);
  font-size: 20rpx;
  font-weight: 720;
  line-height: 1.25;
  transition: transform 120ms ease;
}
.fav-jump-btn::after { border: 0; }
.fav-jump-btn:active { transform: scale(0.95); }

/* 空状态 */
.fav-empty {
  margin-top: 32rpx;
  padding: 56rpx 36rpx;
  border-radius: 30rpx;
  border: 1rpx solid var(--line);
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 16rpx;
}
.fav-empty-icon {
  width: 88rpx;
  height: 88rpx;
  border-radius: 28rpx;
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
  display: flex;
  align-items: center;
  justify-content: center;
}
.fav-empty-title {
  color: var(--text);
  font-size: 30rpx;
  font-weight: 760;
}
.fav-empty-copy {
  color: var(--text-secondary);
  font-size: 23rpx;
  line-height: 1.6;
  max-width: 520rpx;
}
.fav-empty-acts {
  margin-top: 10rpx;
}
.fav-empty-btn {
  min-width: 280rpx;
}

@media (prefers-reduced-motion: reduce) {
  .fav-study-btn,
  .fav-tab,
  .fav-icon-btn,
  .fav-mini-btn,
  .fav-gen-btn,
  .fav-known-toggle,
  .fav-jump-btn {
    transition: none;
  }
}
</style>

<style>
html[data-theme="dark"] .favorites-page .fav-rare-strip,
html.has-photo.photo-dark .favorites-page .fav-rare-strip {
  border-color: rgba(245, 189, 86, 0.36);
  background: rgba(245, 189, 86, 0.14);
}
html[data-theme="dark"] .favorites-page .fav-rare-tag,
html.has-photo.photo-dark .favorites-page .fav-rare-tag,
html[data-theme="dark"] .favorites-page .fav-rare-pill,
html.has-photo.photo-dark .favorites-page .fav-rare-pill {
  background: rgba(245, 189, 86, 0.22);
  border-color: rgba(245, 189, 86, 0.42);
  color: #fcd88f;
}
html[data-theme="dark"] .favorites-page .fav-icon-btn.is-star.on,
html.has-photo.photo-dark .favorites-page .fav-icon-btn.is-star.on {
  color: #fbbf24;
  border-color: rgba(251, 191, 36, 0.50);
  background: rgba(251, 191, 36, 0.18);
}
html[data-theme="dark"] .favorites-page .fav-known-toggle.on,
html.has-photo.photo-dark .favorites-page .fav-known-toggle.on,
html[data-theme="dark"] .favorites-page .fav-known-pill,
html.has-photo.photo-dark .favorites-page .fav-known-pill {
  color: #5ce0a8;
  border-color: rgba(92, 224, 168, 0.42);
  background: rgba(92, 224, 168, 0.15);
}
html[data-theme="dark"] .favorites-page .fav-mini-btn.is-del,
html.has-photo.photo-dark .favorites-page .fav-mini-btn.is-del {
  color: #ff8ea1;
  border-color: rgba(255, 130, 149, 0.36);
  background: rgba(255, 130, 149, 0.14);
}
html.glass-liquid .favorites-page .fav-card,
html.glass-liquid .favorites-page .fav-tabs {
  border-color: var(--glass-edge);
}
html.glass-off .favorites-page .fav-card,
html.glass-off .favorites-page .fav-empty {
  background: var(--dialog-fill);
  border-color: var(--line);
}
html.is-wide .favorites-page .fav-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18rpx;
  align-items: start;
}
</style>
