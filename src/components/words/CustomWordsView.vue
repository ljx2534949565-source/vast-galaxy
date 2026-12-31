<template>
  <view class="word-browser custom-browser">
    <view class="custom-summary glass-card fade-up">
      <view class="summary-copy-wrap">
        <view class="summary-title">扩展生词库 · {{ customWordsCount }} 词</view>
        <view class="summary-copy">
          扩展词 {{ extendedWordsCount }} · 超纲词 {{ beyondWordsCount }} · 独立于 2192 核心词库，可随时切换分类或专练。
        </view>
      </view>
      <view v-if="customWordsCount > 0" class="custom-summary-acts">
        <button class="custom-action-btn is-primary" @click="emit('start-practice', customTierFilter)">
          <AppIcon name="book" :size="14" />
          <text>刷{{ customTierFilter === 'extended' ? '扩展词' : customTierFilter === 'beyond' ? '超纲词' : '扩展生词' }}</text>
        </button>
        <button class="custom-action-btn is-radio" @click="emit('open-radio')">
          <AppIcon name="music" :size="14" />
          <text>电台磨耳朵</text>
        </button>
      </view>
    </view>

    <view class="words-controls custom-controls">
      <view class="custom-tier-pills" role="group" aria-label="扩展词分类筛选">
        <button
          class="control-pill custom-filter-pill"
          :class="{ on: customTierFilter === 'all' }"
          :aria-pressed="customTierFilter === 'all'"
          @click="emit('update:customTierFilter', 'all')"
        >
          <text>全部</text>
          <text class="fav-pill-count serif">{{ customWordsCount }}</text>
        </button>
        <button
          class="control-pill custom-filter-pill is-tier-extended"
          :class="{ on: customTierFilter === 'extended' }"
          :aria-pressed="customTierFilter === 'extended'"
          @click="emit('update:customTierFilter', 'extended')"
        >
          <text>扩展词</text>
          <text class="fav-pill-count serif">{{ extendedWordsCount }}</text>
        </button>
        <button
          class="control-pill custom-filter-pill is-tier-beyond"
          :class="{ on: customTierFilter === 'beyond' }"
          :aria-pressed="customTierFilter === 'beyond'"
          @click="emit('update:customTierFilter', 'beyond')"
        >
          <text>超纲词</text>
          <text class="fav-pill-count serif">{{ beyondWordsCount }}</text>
        </button>
      </view>
      <view class="mask-pills" role="group" aria-label="遮挡自测模式">
        <button
          v-for="opt in MASK_MODE_OPTIONS"
          :key="opt.value"
          class="control-pill mask-pill"
          :class="{ on: maskMode === opt.value }"
          :aria-pressed="maskMode === opt.value"
          @click="emit('set-mask-mode', opt.value)"
        >
          {{ opt.label }}
        </button>
      </view>
    </view>

    <view v-if="customRows.length" class="word-sheet fade-up">
      <WordRowItem
        v-for="(row, index) in customRows"
        :key="`custom-${row.word.id}`"
        :row="row"
        :index="index"
        :row-id="`word-row-${row.word.id}`"
        :mask-mode="maskMode"
        :is-revealed="isRowRevealed(row.word.id)"
        :is-highlighted="highlightedWordId === row.word.id"
        :show-loc-badge="true"
        :show-known-tag="true"
        :show-rare="false"
        :show-custom-meta="true"
        :show-note-feature="true"
        :show-note-add-button="true"
        :show-delete-custom="true"
        tier-switch-mode="long"
        unmark-label="↺ 移回"
        :is-favorite="isFavorite(row.word.id)"
        :favorite-note="favoriteNoteOf(row.word.id)"
        :is-editing-note="editingNoteWordId === row.word.id"
        :note-draft="noteDraft"
        @row-tap="(r) => emit('row-tap', r)"
        @toggle-favorite="(w) => emit('toggle-favorite', w)"
        @play-word="(w) => emit('play-word', w)"
        @mark-known="(w) => emit('mark-known', w)"
        @unmark-known="(w) => emit('unmark-known', w)"
        @toggle-custom-tier="(w) => emit('toggle-custom-tier', w)"
        @delete-custom="(w) => emit('delete-custom', w)"
        @open-ai="(w) => emit('open-ai', w)"
        @open-note="(w) => emit('open-note', w)"
        @save-note="(w) => emit('save-note', w)"
        @cancel-note="emit('cancel-note')"
        @update:note-draft="(v) => emit('update:noteDraft', v)"
      />
    </view>
    <view v-else class="known-empty glass-card fade-up">
      <view class="known-empty-title">
        {{ customWordsCount > 0 ? `暂无「${customTierFilter === 'beyond' ? '超纲词' : '扩展词'}」` : '还没有扩展生词' }}
      </view>
      <view class="known-empty-copy">
        {{ customWordsCount > 0
          ? '可切换上方筛选胶囊查看全部扩展生词，或点击任意词条上的切换按钮调整分类。'
          : '在 AI 助教查词或拍照扫词时，遇到不在 2192 核心词库中的生词可一键收录于此，独立巩固且零污染核心进度。' }}
      </view>
      <button
        v-if="customWordsCount > 0 && customTierFilter !== 'all'"
        class="primary-button known-empty-btn"
        @click="emit('update:customTierFilter', 'all')"
      >查看全部扩展生词</button>
      <button v-else class="primary-button known-empty-btn" @click="emit('back-to-scope')">返回选课视图</button>
    </view>
  </view>
</template>

<script setup lang="ts">
import AppIcon from '@/components/AppIcon.vue';
import type { CustomWordTier, WordItem } from '@/utils/quiz';
import { MASK_MODE_OPTIONS, type MaskMode } from '@/utils/wordSearch';
import WordRowItem from './WordRowItem.vue';
import type { WordRowView } from './types';

defineProps<{
  customWordsCount: number;
  extendedWordsCount: number;
  beyondWordsCount: number;
  customTierFilter: 'all' | CustomWordTier;
  maskMode: MaskMode;
  customRows: WordRowView[];
  highlightedWordId: number | null;
  editingNoteWordId: number | null;
  noteDraft: string;
  isRowRevealed: (wordId: number) => boolean;
  isFavorite: (wordId: number) => boolean;
  favoriteNoteOf: (wordId: number) => string;
}>();

const emit = defineEmits<{
  'update:customTierFilter': [value: 'all' | CustomWordTier];
  'update:noteDraft': [value: string];
  'set-mask-mode': [mode: MaskMode];
  'start-practice': [tier: 'all' | CustomWordTier];
  'open-radio': [];
  'back-to-scope': [];
  'row-tap': [row: WordRowView];
  'toggle-favorite': [word: WordItem];
  'play-word': [word: string];
  'mark-known': [word: WordItem];
  'unmark-known': [word: WordItem];
  'toggle-custom-tier': [word: WordItem];
  'delete-custom': [word: WordItem];
  'open-ai': [word: WordItem];
  'open-note': [word: WordItem];
  'save-note': [word: WordItem];
  'cancel-note': [];
}>();
</script>

<style scoped>
.custom-summary {
  display: flex;
  flex-direction: column;
  gap: 14rpx;
  margin-bottom: 16rpx;
  padding: 22rpx 24rpx;
  border-color: rgba(99, 102, 241, .28);
  background-image: linear-gradient(135deg, rgba(99, 102, 241, .12), transparent 68%);
}
.summary-copy-wrap { flex: 1; min-width: 0; }
.summary-title { font-size: 26rpx; font-weight: 720; }
.summary-copy { margin-top: 6rpx; color: var(--text-secondary); font-size: 21rpx; line-height: 1.5; }
.custom-summary-acts {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10rpx;
}
.custom-action-btn {
  display: inline-flex;
  align-items: center;
  gap: 6rpx;
  height: 56rpx;
  margin: 0;
  padding: 0 20rpx;
  border-radius: 999rpx;
  border: 1rpx solid transparent;
  font-size: 20rpx;
  font-weight: 720;
  line-height: 1;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.custom-action-btn::after { border: 0; }
.custom-action-btn:active { transform: scale(.95); }
.custom-action-btn.is-primary {
  background: linear-gradient(135deg, #6366f1, #8b5cf6);
  color: #ffffff;
  box-shadow: 0 8rpx 18rpx -8rpx rgba(99, 102, 241, .52);
}
.custom-action-btn.is-radio {
  border-color: rgba(var(--accent-rgb), .32);
  background: rgba(var(--accent-rgb), .12);
  color: var(--accent-ink);
}
.words-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
  margin-bottom: 18rpx;
}
.custom-tier-pills {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8rpx;
}
.mask-pills { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 10rpx; }
.control-pill {
  height: 54rpx;
  margin: 0;
  padding: 0 20rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 21rpx;
  font-weight: 650;
  line-height: 54rpx;
  transition: background 160ms ease, color 160ms ease, border-color 160ms ease, transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.control-pill::after { border: 0; }
.control-pill:active { transform: scale(.95); }
.control-pill.on {
  border-color: transparent;
  background: var(--accent-gradient);
  color: var(--accent-contrast);
  box-shadow: 4rpx 6rpx 16rpx var(--glow);
}
.mask-pill.on {
  border-color: transparent;
  background: linear-gradient(135deg, #4f6ef7, #7c5ce6);
  color: #ffffff;
  box-shadow: 4rpx 6rpx 16rpx rgba(79, 110, 247, .24);
}
.custom-filter-pill {
  display: inline-flex;
  align-items: center;
  gap: 6rpx;
}
.custom-filter-pill.is-tier-extended.on {
  background: linear-gradient(135deg, #6366f1, #818cf8);
  border-color: transparent;
  color: #ffffff;
}
.custom-filter-pill.is-tier-beyond.on {
  background: linear-gradient(135deg, #d97706, #f59e0b);
  border-color: transparent;
  color: #ffffff;
}
.fav-pill-count {
  min-width: 28rpx;
  padding: 0 8rpx;
  border-radius: 999rpx;
  background: rgba(127, 127, 150, .18);
  color: inherit;
  font-size: 18rpx;
  font-weight: 700;
  line-height: 28rpx;
  text-align: center;
}
.known-empty {
  padding: 52rpx 32rpx;
  text-align: center;
}
.known-empty-title {
  color: var(--text);
  font-size: 30rpx;
  font-weight: 740;
}
.known-empty-copy {
  margin: 14rpx 0 26rpx;
  color: var(--text-secondary);
  font-size: 22rpx;
  line-height: 1.6;
}
.known-empty-btn {
  min-width: 240rpx;
}
.word-sheet {
  border: 1rpx solid var(--line);
  border-radius: 24rpx;
  background-color: var(--surface-strong);
  background-image: linear-gradient(var(--sheet-wash), var(--sheet-wash));
  box-shadow: 10rpx 14rpx 34rpx var(--shadow-dark), inset 0 1rpx 0 var(--line);
  overflow: hidden;
}
</style>

<style>
html[data-theme="dark"] .words-page .mask-pill.on,
html.has-photo.photo-dark .words-page .mask-pill.on {
  background: linear-gradient(135deg, #748ffc, #9775fa);
  color: #111827;
}
html[data-theme="dark"] .words-page .custom-summary,
html.has-photo.photo-dark .words-page .custom-summary {
  border-color: rgba(129, 140, 248, .36);
  background-image: linear-gradient(135deg, rgba(99, 102, 241, .20), rgba(217, 119, 6, .08) 72%, transparent);
}
html.glass-off .words-page .word-sheet,
html.glass-off .words-page .custom-summary {
  background-color: var(--surface);
  background-image: none;
}
html.is-wide .words-page .custom-summary,
html.is-wide .words-page .words-controls,
html.is-wide .words-page .word-sheet { max-width: 1080px; }
html.is-wide .words-page .word-sheet {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
</style>
