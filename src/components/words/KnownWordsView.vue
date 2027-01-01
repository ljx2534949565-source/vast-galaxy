<template>
  <view class="word-browser known-browser">
    <view class="known-summary glass-card fade-up">
      <view class="summary-copy-wrap">
        <view class="summary-title">已学会单词 · {{ knownCount }} 词</view>
        <view class="summary-copy">
          {{ knownRows.length > 0
            ? `当前筛选展示 ${knownRows.length} 词；在学习/测验中若答错，会自动移回「未学会」。`
            : (knownCount > 0 ? '当前筛选下没有匹配的已学会词。' : '还没有标为已学会的单词；在「未学会」词卡点「✓ 已会」即可收拢于此。')
          }}
        </view>
      </view>
      <button
        class="known-fav-link"
        aria-label="打开收藏夹"
        @click="emit('open-favorites')"
      >
        <text>⭐ 收藏夹</text>
      </button>
    </view>

    <view v-if="knownCount > 0" class="known-filter-box">
      <view class="known-search-bar glass-card">
        <input
          :value="knownQuery"
          class="known-search-input"
          type="text"
          confirm-type="search"
          placeholder="在已学会词中筛选英文或释义…"
          aria-label="筛选已学会单词"
          @input="onQueryInput"
        />
        <button
          v-if="knownQuery"
          class="search-clear"
          aria-label="清空已学会筛选"
          @click="emit('update:knownQuery', '')"
        >
          <AppIcon name="close" :size="14" />
        </button>
      </view>

      <scroll-view scroll-x class="unit-scroll known-unit-scroll" :show-scrollbar="false">
        <view class="unit-list">
          <button
            class="unit-chip known-unit-chip"
            :class="{ active: knownUnitFilter === 'all' }"
            @click="emit('update:knownUnitFilter', 'all')"
          >
            全部 {{ knownCount }}
          </button>
          <button
            v-if="knownCustomCount > 0"
            class="unit-chip known-unit-chip"
            :class="{ active: knownUnitFilter === 'custom' }"
            @click="emit('update:knownUnitFilter', 'custom')"
          >
            扩展 {{ knownCustomCount }}
          </button>
          <button
            v-for="unit in units"
            :key="`known-u-${unit}`"
            class="unit-chip known-unit-chip"
            :class="{ active: knownUnitFilter === unit, empty: !knownCountByUnit(unit) }"
            @click="emit('update:knownUnitFilter', unit)"
          >
            U{{ unit }} {{ knownCountByUnit(unit) }}
          </button>
        </view>
      </scroll-view>
    </view>

    <view v-if="knownRows.length" class="word-sheet fade-up">
      <WordRowItem
        v-for="(row, index) in knownRows"
        :key="`known-${row.word.id}`"
        :row="row"
        :index="index"
        :row-id="`word-row-${row.word.id}`"
        mask-mode="none"
        :is-expanded="expandedRareId === row.word.id"
        :is-highlighted="highlightedWordId === row.word.id"
        :show-loc-badge="true"
        :show-known-tag="false"
        :show-rare="true"
        :show-custom-meta="true"
        :show-note-feature="false"
        :force-known-class="true"
        unmark-label="↺ 移回未学会"
        :is-favorite="isFavorite(row.word.id)"
        @row-tap="onKnownRowTap"
        @rare-tap="(id) => emit('toggle-rare', id)"
        @toggle-favorite="(w) => emit('toggle-favorite', w)"
        @play-word="(w) => emit('play-word', w)"
        @unmark-known="(w) => emit('unmark-known', w)"
        @open-ai="(w) => emit('open-ai', w)"
      />
    </view>
    <view v-else class="known-empty glass-card fade-up">
      <view class="known-empty-title">{{ knownCount > 0 ? '没有匹配的已学会单词' : '还没有标为已学会的单词' }}</view>
      <view class="known-empty-copy">
        {{ knownCount > 0 ? '可以清空筛选词或切换回「全部」Unit 查看。' : '浏览「未学会」词表时，点词条底栏「✓ 已会」即可把熟词移到这里，答错会自动拉回。' }}
      </view>
      <button class="primary-button known-empty-btn" @click="emit('go-unlearned')">去「未学会」看看</button>
    </view>
  </view>
</template>

<script setup lang="ts">
import AppIcon from '@/components/AppIcon.vue';
import type { WordItem } from '@/utils/quiz';
import WordRowItem from './WordRowItem.vue';
import type { WordRowView } from './types';

defineProps<{
  knownCount: number;
  knownCustomCount: number;
  knownQuery: string;
  knownUnitFilter: 'all' | 'custom' | number;
  units: number[];
  knownRows: WordRowView[];
  expandedRareId: number | null;
  highlightedWordId: number | null;
  knownCountByUnit: (unit: number) => number;
  isFavorite: (wordId: number) => boolean;
}>();

const emit = defineEmits<{
  'update:knownQuery': [value: string];
  'update:knownUnitFilter': [value: 'all' | 'custom' | number];
  'open-favorites': [];
  'go-unlearned': [];
  'toggle-rare': [wordId: number];
  'toggle-favorite': [word: WordItem];
  'play-word': [word: string];
  'unmark-known': [word: WordItem];
  'open-ai': [word: WordItem];
}>();

function onQueryInput(event: unknown) {
  const e = event as { detail?: { value?: string }; target?: { value?: string } } | null;
  emit('update:knownQuery', String(e?.detail?.value ?? e?.target?.value ?? ''));
}

function onKnownRowTap(row: WordRowView) {
  if (row.rare) {
    emit('toggle-rare', row.word.id);
  }
}
</script>

<style scoped>
.known-summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16rpx;
  margin-bottom: 18rpx;
  padding: 22rpx 24rpx;
  border-color: rgba(22, 136, 95, .28);
  background-image: linear-gradient(135deg, rgba(16, 185, 129, .10), transparent 65%);
}
.summary-copy-wrap { flex: 1; min-width: 0; }
.summary-title { font-size: 26rpx; font-weight: 720; }
.summary-copy { margin-top: 6rpx; color: var(--text-secondary); font-size: 21rpx; line-height: 1.5; }
.known-fav-link {
  flex: 0 0 auto;
  height: 54rpx;
  margin: 0;
  padding: 0 18rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(234, 179, 8, .38);
  background: rgba(250, 204, 21, .16);
  color: #a16207;
  font-size: 20rpx;
  font-weight: 700;
  line-height: 54rpx;
  white-space: nowrap;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.known-fav-link::after { border: 0; }
.known-fav-link:active { transform: scale(.95); }
.known-filter-box { margin-bottom: 14rpx; }
.known-search-bar {
  display: flex;
  align-items: center;
  gap: 10rpx;
  height: 68rpx;
  margin-bottom: 12rpx;
  padding: 0 14rpx 0 22rpx;
  border-radius: 20rpx;
}
.known-search-input {
  flex: 1;
  min-width: 0;
  height: 100%;
  background: transparent;
  color: var(--text);
  font-size: 23rpx;
  border: 0;
  outline: none;
}
.search-clear {
  flex: 0 0 auto;
  width: 44rpx;
  height: 44rpx;
  margin: 0;
  padding: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 999rpx;
  border: 0;
  background: var(--surface-soft);
  color: var(--text-secondary);
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.14s ease;
}
.search-clear::after { border: 0; }
.search-clear:active { transform: scale(.94); }
.unit-scroll { width: 100%; margin-bottom: 20rpx; white-space: nowrap; }
.unit-list { display: inline-flex; gap: 14rpx; padding: 3rpx 3rpx 12rpx; }
.unit-chip { min-width: 126rpx; height: 62rpx; line-height: 62rpx; padding: 0 18rpx; border-radius: 20rpx; background: var(--surface); color: var(--text-secondary); font-size: 23rpx; border: 1rpx solid var(--line); transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1); }
.unit-chip::after { border: 0; }
.unit-chip:active { transform: scale(.95); }
.unit-chip.active { background: linear-gradient(135deg, var(--accent), var(--accent-2)); color: var(--accent-contrast); box-shadow: 5rpx 7rpx 18rpx var(--glow); }
.known-unit-scroll { margin-bottom: 8rpx; }
.known-unit-chip {
  min-width: 104rpx;
  height: 52rpx;
  line-height: 52rpx;
  padding: 0 14rpx;
  font-size: 20rpx;
}
.known-unit-chip.empty:not(.active) { opacity: .45; }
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
html[data-theme="dark"] .words-page .known-fav-link,
html.has-photo.photo-dark .words-page .known-fav-link {
  border-color: rgba(250, 204, 21, .44);
  background: rgba(250, 204, 21, .18);
  color: #fde047;
}
html[data-theme="dark"] .words-page .known-summary,
html.has-photo.photo-dark .words-page .known-summary {
  border-color: rgba(52, 211, 153, .30);
  background-image: linear-gradient(135deg, rgba(16, 185, 129, .15), transparent 65%);
}
html.glass-off .words-page .word-sheet,
html.glass-off .words-page .known-summary,
html.glass-off .words-page .known-search-bar {
  background-color: var(--surface);
  background-image: none;
}
html.is-wide .words-page .known-summary,
html.is-wide .words-page .known-search-bar,
html.is-wide .words-page .word-sheet { max-width: 1080px; }
html.is-wide .words-page .word-sheet {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
</style>
