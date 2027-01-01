<template>
  <view
    :id="rowId || undefined"
    class="word-row"
    :class="[
      `is-temp-${row.temp.level}`,
      {
        'has-temp': row.temp.level !== 'unlearned',
        'has-rare': showRare && !!row.rare,
        'is-expanded': showRare && !!row.rare && isExpanded,
        'is-maskable': maskMode !== 'none',
        'is-revealed': isRevealed,
        'is-highlighted': isHighlighted,
        'is-known-row': forceKnownClass || row.isKnown
      }
    ]"
    :style="tempStyle"
    @click="emit('row-tap', row)"
  >
    <!-- 1. 顶行：左侧单词 + 音标 + 标签，右侧轻量图标操作（收藏星 / 发音 / 删除） -->
    <view class="row-top">
      <view class="row-top-main">
        <view class="row-head">
          <text class="row-no serif">{{ index + 1 }}</text>
          <view
            class="row-mask-wrap row-en-wrap"
            :class="{ 'is-masked': enMasked }"
          >
            <view class="row-mask-content row-en-content">
              <text class="row-word serif">{{ row.word.word }}</text>
              <text v-if="row.word.phonetic" class="row-phonetic serif">{{ row.word.phonetic }}</text>
            </view>
            <view v-if="maskMode === 'en'" class="mask-cover" aria-hidden="true">
              <text class="mask-cover-text">轻点揭晓</text>
            </view>
          </view>
          <text
            v-if="showLocBadge"
            class="row-loc-badge"
            :class="tierClass"
          >{{ locText }}</text>
          <text
            v-if="row.temp.level !== 'unlearned'"
            class="row-temp-badge"
            :class="`is-${row.temp.level}`"
            :style="{
              color: row.temp.color,
              background: row.temp.bgColor,
              borderColor: row.temp.borderColor
            }"
          >
            {{ row.temp.icon }} {{ row.temp.score }}° {{ row.temp.label }}
          </text>
          <text v-if="showRare && row.rare" class="row-rare-badge">僻义</text>
          <text
            v-if="row.badge.level !== 'none'"
            class="row-wrong-badge"
            :class="`is-${row.badge.level}`"
          >
            {{ row.badge.label }}
          </text>
          <text v-if="showKnownTag && row.isKnown" class="row-known-tag">已学会</text>
        </view>
      </view>
      <view class="row-top-actions">
        <button
          class="row-fav"
          :class="{ on: isFavorite }"
          :aria-label="isFavorite ? `取消收藏 ${row.word.word}` : `收藏 ${row.word.word}`"
          :aria-pressed="isFavorite"
          @click.stop="emit('toggle-favorite', row.word)"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" :fill="isFavorite ? 'currentColor' : 'none'" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
          </svg>
        </button>
        <button
          class="row-sound"
          :aria-label="`播放 ${row.word.word} 发音`"
          @click.stop="emit('play-word', row.word.word)"
        >
          <AppIcon name="volume" :size="19" />
        </button>
        <button
          v-if="showDeleteCustom"
          class="row-del-btn"
          :aria-label="`删除扩展词 ${row.word.word}`"
          @click.stop="emit('delete-custom', row.word)"
        >
          <AppIcon name="trash" :size="15" />
        </button>
      </view>
    </view>

    <!-- 2. 中段（100% 全宽）：中文释义、熟词僻义、例句、备注与笔记展示/编辑区 -->
    <view class="row-body">
      <view
        class="row-mask-wrap row-meaning-wrap"
        :class="{ 'is-masked': zhMasked }"
      >
        <view class="row-mask-content">
          <view class="row-meaning">
            <text v-if="row.word.pos" class="row-pos">{{ row.word.pos }}</text>{{ row.word.meaning }}
          </view>
          <view v-if="showRare && row.rare" class="row-rare-box">
            <view class="row-rare-line" @click.stop="emit('rare-tap', row.word.id)">
              <text class="row-rare-label">考研常考：</text>
              <text class="row-rare-highlight">{{ row.rare.highlight }}</text>
              <text class="row-rare-toggle">{{ isExpanded ? '收起' : '避坑' }}</text>
            </view>
            <view v-if="isExpanded" class="row-rare-detail">
              熟义：{{ row.rare.common }} → 考研常考：{{ row.rare.highlight }} · {{ row.rare.tip }}
            </view>
          </view>
          <view v-if="showCustomMeta && row.word.example" class="row-custom-example">
            <text class="row-custom-label">例句</text>
            <text class="row-custom-text">{{ row.word.example }}</text>
          </view>
          <view v-if="showCustomMeta && row.word.note" class="row-custom-note">
            <text class="row-custom-label is-note">备注</text>
            <text class="row-custom-text">{{ row.word.note }}</text>
          </view>
        </view>
        <view v-if="maskMode === 'zh'" class="mask-cover" aria-hidden="true">
          <text class="mask-cover-text">轻点揭晓</text>
        </view>
      </view>

      <!-- 3. 笔记展示块 / 100% 全宽多行笔记编辑器 -->
      <template v-if="showNoteFeature">
        <view v-if="isEditingNote" class="row-note-editor" @click.stop>
          <textarea
            :value="noteDraft"
            class="row-note-textarea"
            maxlength="200"
            auto-height
            :show-confirm-bar="false"
            confirm-type="done"
            placeholder="写一段助记笔记、词根拆分或易混对比（最多 200 字）"
            :aria-label="`${row.word.word} 助记笔记`"
            @input="onNoteInput"
            @confirm="emit('save-note', row.word)"
          />
          <view class="row-note-editor-foot">
            <text class="row-note-counter">{{ noteDraft.length }}/200</text>
            <view class="row-note-editor-acts">
              <button class="row-note-act is-cancel" @click.stop="emit('cancel-note')">取消</button>
              <button class="row-note-act is-save" @click.stop="emit('save-note', row.word)">保存</button>
            </view>
          </view>
        </view>
        <view
          v-else-if="favoriteNote"
          class="row-note-preview"
          @click.stop="emit('open-note', row.word)"
        >
          <text class="row-note-tag">笔记</text>
          <text class="row-note-text">{{ favoriteNote }}</text>
        </view>
        <button
          v-else-if="showNoteAddButton && isFavorite"
          class="row-note-add"
          @click.stop="emit('open-note', row.word)"
        >
          + 添加助记笔记
        </button>
      </template>
    </view>

    <!-- 4. 底行操作栏：切为超纲词/扩展词 · ✓ 已会 · ✨ AI 助记 统一收口 -->
    <view class="row-footer">
      <button
        v-if="tierSwitchMode !== 'none' && isCustom"
        class="row-tier-switch-btn"
        :aria-label="`将 ${row.word.word} 切换为${row.word.tier === 'beyond' ? '扩展词' : '超纲词'}`"
        @click.stop="emit('toggle-custom-tier', row.word)"
      >
        <text>{{ row.word.tier === 'beyond' ? '切为扩展词' : '切为超纲词' }}</text>
      </button>
      <button
        v-if="!row.isKnown && !forceKnownClass"
        class="row-known-btn is-mark"
        :aria-label="`将 ${row.word.word} 标为已学会`"
        @click.stop="emit('mark-known', row.word)"
      >
        <text>✓ 已会</text>
      </button>
      <button
        v-else
        class="row-known-btn is-unmark"
        :aria-label="`将 ${row.word.word} 移回未学会`"
        @click.stop="emit('unmark-known', row.word)"
      >
        <text>{{ unmarkLabel }}</text>
      </button>
      <button
        class="row-ai-btn"
        :class="{ 'has-note': row.hasAiNote }"
        :aria-label="`AI 助记 ${row.word.word}`"
        @click.stop="emit('open-ai', row.word)"
      >
        <AppIcon name="sparkles" :size="13" />
        <text class="row-ai-text">{{ row.hasAiNote ? '有助记' : 'AI 助记' }}</text>
      </button>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import type { WordItem } from '@/utils/quiz';
import { formatWordLocation, isCustomWord } from '@/utils/wordLookup';
import type { MaskMode } from '@/utils/wordSearch';
import { buildRowTempStyle, type WordRowView } from './types';

const props = withDefaults(
  defineProps<{
    row: WordRowView;
    index: number;
    rowId?: string;
    maskMode?: MaskMode;
    isRevealed?: boolean;
    isExpanded?: boolean;
    isHighlighted?: boolean;
    showLocBadge?: boolean;
    showKnownTag?: boolean;
    showRare?: boolean;
    showCustomMeta?: boolean;
    showNoteFeature?: boolean;
    showNoteAddButton?: boolean;
    showDeleteCustom?: boolean;
    tierSwitchMode?: 'none' | 'short' | 'long';
    unmarkLabel?: string;
    forceKnownClass?: boolean;
    isFavorite: boolean;
    favoriteNote?: string;
    isEditingNote?: boolean;
    noteDraft?: string;
  }>(),
  {
    rowId: '',
    maskMode: 'none',
    isRevealed: false,
    isExpanded: false,
    isHighlighted: false,
    showLocBadge: false,
    showKnownTag: false,
    showRare: true,
    showCustomMeta: false,
    showNoteFeature: false,
    showNoteAddButton: false,
    showDeleteCustom: false,
    tierSwitchMode: 'none',
    unmarkLabel: '↺ 移回',
    forceKnownClass: false,
    favoriteNote: '',
    isEditingNote: false,
    noteDraft: ''
  }
);

const emit = defineEmits<{
  'row-tap': [row: WordRowView];
  'rare-tap': [wordId: number];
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
  'update:noteDraft': [value: string];
}>();

const isCustom = computed(() => isCustomWord(props.row.word));
const locText = computed(() => formatWordLocation(props.row.word));
const tierClass = computed(() => {
  if (!isCustom.value) return '';
  return props.row.word.tier === 'beyond' ? 'is-tier-beyond' : 'is-tier-extended';
});
const tempStyle = computed(() => buildRowTempStyle(props.row.temp));
const enMasked = computed(() => props.maskMode === 'en' && !props.isRevealed);
const zhMasked = computed(() => props.maskMode === 'zh' && !props.isRevealed);

function onNoteInput(event: unknown) {
  const e = event as { detail?: { value?: string }; target?: { value?: string } } | null;
  const val = e?.detail?.value ?? e?.target?.value ?? '';
  emit('update:noteDraft', String(val));
}
</script>

<style scoped>
.word-row {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 12rpx;
  padding: 22rpx 24rpx 20rpx;
  border-top: 1rpx solid var(--sheet-line);
  content-visibility: auto;
  contain-intrinsic-size: auto 192rpx;
}
.word-row.has-temp {
  box-shadow: inset 0 4rpx 0 var(--temp-border, transparent), inset 0 12rpx 22rpx -14rpx var(--temp-glow, transparent);
  background-image: linear-gradient(180deg, var(--temp-bg, transparent), transparent 44%);
}
.row-temp-badge {
  display: inline-flex;
  align-items: center;
  align-self: center;
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  border: 1rpx solid transparent;
  font-size: 17rpx;
  font-weight: 700;
  line-height: 1.35;
  font-variant-numeric: tabular-nums;
}
.row-known-tag {
  display: inline-flex;
  align-items: center;
  align-self: center;
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(22, 136, 95, .36);
  background: rgba(16, 185, 129, .14);
  color: #157a55;
  font-size: 17rpx;
  font-weight: 720;
  line-height: 1.35;
}
.word-row > * {
  position: relative;
  z-index: 1;
}
.word-row.is-highlighted::before {
  content: '';
  position: absolute;
  inset: 4rpx 8rpx;
  border-radius: 16rpx;
  border: 2rpx solid rgba(var(--accent-rgb), .78);
  background: rgba(var(--accent-rgb), .12);
  pointer-events: none;
  z-index: 0;
  animation: word-row-pulse 2.6s ease-out forwards;
}
@keyframes word-row-pulse {
  0% { opacity: 0; transform: scale(0.985); }
  10% { opacity: 1; transform: scale(1); }
  24% { opacity: 0.45; transform: scale(1.004); }
  38% { opacity: 0.96; transform: scale(1); }
  56% { opacity: 0.52; transform: scale(1); }
  74% { opacity: 0.85; transform: scale(1); }
  100% { opacity: 0; transform: scale(1); }
}
.word-row:first-child { border-top: 0; }
.word-row.has-rare { cursor: pointer; }
.word-row.has-rare:active { background: rgba(245, 179, 54, .06); }
.word-row.is-maskable { cursor: pointer; }
.word-row.is-maskable:active { background: rgba(var(--accent-rgb), .05); }
.row-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14rpx;
  width: 100%;
}
.row-top-main {
  flex: 1;
  min-width: 0;
}
.row-top-actions {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
}
.row-no {
  flex: 0 0 auto;
  min-width: 34rpx;
  padding: 2rpx 8rpx;
  border-radius: 8rpx;
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 19rpx;
  font-weight: 700;
  line-height: 1.3;
  text-align: center;
  font-variant-numeric: tabular-nums;
  opacity: .84;
}
.row-head { display: flex; align-items: center; gap: 8rpx 10rpx; flex-wrap: wrap; }
.row-en-content { display: inline-flex; align-items: baseline; flex-wrap: wrap; gap: 6rpx 10rpx; }
.row-word { font-size: 35rpx; font-weight: 660; line-height: 1.24; word-break: break-word; }
.row-body {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 10rpx;
}
.row-loc-badge {
  display: inline-flex;
  align-items: center;
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), .26);
  background: rgba(var(--accent-rgb), .10);
  color: var(--accent-ink);
  font-size: 17rpx;
  font-weight: 700;
  line-height: 1.35;
  font-variant-numeric: tabular-nums;
}
.row-loc-badge.is-tier-extended {
  background: rgba(var(--accent-rgb), .14);
  border-color: rgba(var(--accent-rgb), .34);
  color: var(--accent-ink);
}
.row-loc-badge.is-tier-beyond {
  background: rgba(217, 119, 6, .14);
  border-color: rgba(217, 119, 6, .36);
  color: #b45309;
}

.row-mask-wrap {
  position: relative;
  display: inline-flex;
  max-width: 100%;
  min-width: 0;
}
.row-meaning-wrap {
  display: block;
  width: 100%;
}
.row-mask-content {
  opacity: 1;
  transition: opacity 150ms ease;
  will-change: opacity;
}
.row-mask-wrap.is-masked .row-mask-content {
  opacity: 0;
  pointer-events: none;
}
.row-en-wrap.is-masked {
  min-width: 176rpx;
  min-height: 46rpx;
}
.row-meaning-wrap.is-masked {
  min-height: 48rpx;
}
.mask-cover {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0 16rpx;
  border-radius: 12rpx;
  border: 1rpx dashed rgba(var(--accent-rgb), .38);
  background: var(--surface-soft);
  color: var(--accent-ink);
  opacity: 0;
  pointer-events: none;
  transition: opacity 150ms ease;
  will-change: opacity;
}
.row-mask-wrap.is-masked .mask-cover {
  opacity: 1;
}
.mask-cover-text {
  font-size: 19rpx;
  font-weight: 680;
  letter-spacing: 1rpx;
  white-space: nowrap;
}
.row-rare-badge {
  display: inline-flex;
  align-items: center;
  align-self: center;
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(217, 142, 20, .40);
  background: rgba(245, 179, 54, .18);
  color: #9b5b04;
  font-size: 17rpx;
  font-weight: 740;
  line-height: 1.35;
}
.row-phonetic { color: var(--text-secondary); font-size: 21rpx; }
.row-wrong-badge {
  display: inline-flex;
  align-items: center;
  padding: 2rpx 12rpx;
  border-radius: 999rpx;
  font-size: 18rpx;
  font-weight: 700;
  line-height: 1.4;
  border: 1rpx solid transparent;
  align-self: center;
}
.row-wrong-badge.is-watch {
  background: rgba(217, 152, 42, .16);
  border-color: rgba(217, 152, 42, .30);
  color: #9e6508;
}
.row-wrong-badge.is-habitual {
  background: rgba(235, 118, 30, .18);
  border-color: rgba(235, 118, 30, .36);
  color: #b84f07;
}
.row-wrong-badge.is-nemesis {
  background: rgba(215, 76, 100, .18);
  border-color: rgba(215, 76, 100, .38);
  color: #b5243e;
}
.row-meaning { color: var(--text-secondary); font-size: 25rpx; line-height: 1.56; word-break: break-word; }
.row-pos { margin-right: 8rpx; color: var(--accent-ink); font-size: 21rpx; font-weight: 720; }

.row-rare-box { margin-top: 8rpx; }
.row-rare-line {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4rpx 8rpx;
  padding: 4rpx 12rpx;
  border-radius: 12rpx;
  background: rgba(245, 179, 54, .11);
  border: 1rpx solid rgba(217, 142, 20, .22);
  font-size: 19rpx;
  line-height: 1.4;
}
.row-rare-label { color: #a16207; font-weight: 720; }
.row-rare-highlight { color: var(--text); font-weight: 620; }
.row-rare-toggle {
  margin-left: 4rpx;
  padding: 0 8rpx;
  border-radius: 999rpx;
  background: rgba(217, 142, 20, .16);
  color: #9e5d06;
  font-size: 17rpx;
  font-weight: 700;
}
.row-rare-detail {
  margin-top: 8rpx;
  padding: 10rpx 14rpx;
  border-radius: 12rpx;
  border-left: 4rpx solid #d98816;
  background: rgba(245, 179, 54, .10);
  color: var(--text-secondary);
  font-size: 20rpx;
  line-height: 1.5;
  word-break: break-word;
}

.row-custom-example,
.row-custom-note {
  display: flex;
  align-items: baseline;
  gap: 10rpx;
  width: 100%;
  margin-top: 10rpx;
  padding: 10rpx 14rpx;
  border-radius: 14rpx;
  background: var(--surface-soft);
  border: 1rpx solid var(--line);
  font-size: 21rpx;
  line-height: 1.55;
}
.row-custom-label {
  flex: 0 0 auto;
  padding: 2rpx 10rpx;
  border-radius: 8rpx;
  background: rgba(var(--accent-rgb), .14);
  color: var(--accent-ink);
  font-size: 18rpx;
  font-weight: 720;
}
.row-custom-label.is-note {
  background: rgba(217, 119, 6, .14);
  color: #b45309;
}
.row-custom-text {
  flex: 1;
  min-width: 0;
  color: var(--text-secondary);
  word-break: break-word;
}

.row-footer {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 10rpx;
  padding-top: 10rpx;
  border-top: 1rpx dashed var(--sheet-line);
}
.row-known-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 50rpx;
  margin: 0;
  padding: 0 18rpx;
  border-radius: 999rpx;
  font-size: 20rpx;
  font-weight: 720;
  line-height: 50rpx;
  white-space: nowrap;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.14s ease;
}
.row-known-btn::after { border: 0; }
.row-known-btn:active { transform: scale(.95); }
.row-known-btn.is-mark {
  border: 1rpx solid rgba(22, 136, 95, .38);
  background: rgba(16, 185, 129, .14);
  color: #157a55;
}
.row-known-btn.is-unmark {
  border: 1rpx solid rgba(100, 116, 139, .34);
  background: var(--surface-soft);
  color: var(--text-secondary);
}
.row-fav {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 56rpx;
  height: 56rpx;
  margin: 0;
  padding: 0;
  border-radius: 16rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.14s ease;
}
.row-fav::after { border: 0; }
.row-fav:active { transform: scale(.94); }
.row-fav.on {
  border-color: rgba(234, 179, 8, .48);
  background: rgba(250, 204, 21, .18);
  color: #b45309;
}
.row-note-preview {
  display: flex;
  align-items: flex-start;
  gap: 10rpx;
  width: 100%;
  padding: 10rpx 14rpx;
  border-radius: 14rpx;
  border: 1rpx solid rgba(234, 179, 8, .28);
  background: rgba(250, 204, 21, .09);
  cursor: pointer;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.row-note-preview:active { transform: scale(.985); }
.row-note-tag {
  flex: 0 0 auto;
  color: #a16207;
  font-size: 19rpx;
  font-weight: 740;
  line-height: 1.5;
}
.row-note-text {
  flex: 1;
  min-width: 0;
  color: var(--text-secondary);
  font-size: 21rpx;
  line-height: 1.55;
  white-space: pre-wrap;
  word-break: break-word;
}
.row-note-add {
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  height: 44rpx;
  margin: 0;
  padding: 0 16rpx;
  border-radius: 999rpx;
  border: 1rpx dashed var(--line);
  background: transparent;
  color: var(--text-secondary);
  font-size: 19rpx;
  line-height: 44rpx;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.row-note-add::after { border: 0; }
.row-note-add:active { transform: scale(.95); }
.row-note-editor {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 12rpx;
  padding: 14rpx;
  border-radius: 18rpx;
  border: 1rpx solid rgba(var(--accent-rgb), .36);
  background: var(--surface-soft);
}
.row-note-textarea {
  width: 100%;
  min-height: 112rpx;
  max-height: 320rpx;
  padding: 14rpx 16rpx;
  box-sizing: border-box;
  border-radius: 14rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text);
  font-size: 24rpx;
  line-height: 1.58;
}
.row-note-editor-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
}
.row-note-counter {
  color: var(--text-secondary);
  font-size: 19rpx;
  font-variant-numeric: tabular-nums;
  opacity: .78;
}
.row-note-editor-acts {
  display: inline-flex;
  align-items: center;
  gap: 10rpx;
}
.row-note-act {
  flex: 0 0 auto;
  height: 56rpx;
  margin: 0;
  padding: 0 24rpx;
  border-radius: 14rpx;
  border: 0;
  font-size: 21rpx;
  font-weight: 720;
  line-height: 56rpx;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.14s ease;
}
.row-note-act::after { border: 0; }
.row-note-act:active { transform: scale(.95); }
.row-note-act.is-save {
  background: var(--accent-gradient);
  color: var(--accent-contrast);
  box-shadow: 0 6rpx 16rpx -6rpx var(--glow);
}
.row-note-act.is-cancel {
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text-secondary);
}
.row-sound {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 56rpx;
  height: 56rpx;
  margin: 0;
  padding: 0;
  border-radius: 16rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.row-sound::after { border: 0; }
.row-sound:active { transform: scale(.94); }
.row-tier-switch-btn {
  display: inline-flex;
  align-items: center;
  height: 50rpx;
  margin: 0;
  padding: 0 18rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), .34);
  background: rgba(var(--accent-rgb), .10);
  color: var(--accent-ink);
  font-size: 20rpx;
  font-weight: 700;
  line-height: 50rpx;
  white-space: nowrap;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.row-tier-switch-btn::after { border: 0; }
.row-tier-switch-btn:active { transform: scale(.95); }
.row-del-btn {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 56rpx;
  height: 56rpx;
  margin: 0;
  padding: 0;
  border-radius: 16rpx;
  border: 1rpx solid rgba(215, 76, 100, .28);
  background: rgba(215, 76, 100, .08);
  color: var(--danger);
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.row-del-btn::after { border: 0; }
.row-del-btn:active { transform: scale(.94); }
.row-ai-btn {
  display: inline-flex;
  align-items: center;
  gap: 6rpx;
  height: 50rpx;
  margin: 0;
  padding: 0 18rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), .32);
  background: rgba(var(--accent-rgb), .12);
  color: var(--accent-ink);
  line-height: 50rpx;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.14s ease;
}
.row-ai-btn::after { border: 0; }
.row-ai-btn:active { transform: scale(.95); }
.row-ai-btn.has-note {
  border-color: rgba(var(--accent-rgb), .52);
  background: var(--accent-gradient-soft);
  color: var(--accent-ink);
}
.row-ai-text {
  font-size: 20rpx;
  font-weight: 700;
  white-space: nowrap;
}

@media (prefers-reduced-motion: reduce) {
  .row-known-btn,
  .row-fav,
  .row-note-preview,
  .row-note-add,
  .row-note-act,
  .row-sound,
  .row-tier-switch-btn,
  .row-del-btn,
  .row-ai-btn {
    transition: none;
  }
}
</style>

<style>
html[data-theme="dark"] .words-page .row-wrong-badge.is-watch,
html.has-photo.photo-dark .words-page .row-wrong-badge.is-watch {
  background: rgba(239, 189, 107, .20);
  border-color: rgba(239, 189, 107, .34);
  color: #f6cf8a;
}
html[data-theme="dark"] .words-page .row-wrong-badge.is-habitual,
html.has-photo.photo-dark .words-page .row-wrong-badge.is-habitual {
  background: rgba(251, 146, 60, .24);
  border-color: rgba(251, 146, 60, .42);
  color: #ffc085;
}
html[data-theme="dark"] .words-page .row-wrong-badge.is-nemesis,
html.has-photo.photo-dark .words-page .row-wrong-badge.is-nemesis {
  background: rgba(255, 112, 136, .26);
  border-color: rgba(255, 112, 136, .46);
  color: #ffb0be;
}
html[data-theme="dark"] .words-page .row-fav.on,
html.has-photo.photo-dark .words-page .row-fav.on {
  border-color: rgba(250, 204, 21, .48);
  background: rgba(250, 204, 21, .20);
  color: #fde047;
}
html[data-theme="dark"] .words-page .row-note-preview,
html.has-photo.photo-dark .words-page .row-note-preview {
  border-color: rgba(250, 204, 21, .30);
  background: rgba(250, 204, 21, .12);
}
html[data-theme="dark"] .words-page .row-note-tag,
html.has-photo.photo-dark .words-page .row-note-tag {
  color: #fde047;
}
html[data-theme="dark"] .words-page .word-row.is-highlighted::before,
html.has-photo.photo-dark .words-page .word-row.is-highlighted::before {
  border-color: rgba(var(--accent-rgb), .86);
  background: rgba(var(--accent-rgb), .18);
}
html[data-theme="dark"] .words-page .mask-cover,
html.has-photo.photo-dark .words-page .mask-cover {
  border-color: rgba(var(--accent-rgb), .46);
  background: rgba(30, 38, 56, .88);
  color: var(--accent-ink);
}
html[data-theme="dark"] .words-page .row-loc-badge,
html.has-photo.photo-dark .words-page .row-loc-badge,
html[data-theme="dark"] .words-page .row-ai-btn,
html.has-photo.photo-dark .words-page .row-ai-btn {
  border-color: rgba(var(--accent-rgb), .38);
  background: rgba(var(--accent-rgb), .18);
  color: var(--accent-ink);
}
html[data-theme="dark"] .words-page .row-loc-badge.is-tier-extended,
html.has-photo.photo-dark .words-page .row-loc-badge.is-tier-extended,
html[data-theme="dark"] .words-page .row-custom-label,
html.has-photo.photo-dark .words-page .row-custom-label,
html[data-theme="dark"] .words-page .row-tier-switch-btn,
html.has-photo.photo-dark .words-page .row-tier-switch-btn {
  background: rgba(var(--accent-rgb), .20);
  border-color: rgba(var(--accent-rgb), .42);
  color: var(--accent-ink);
}
html[data-theme="dark"] .words-page .row-loc-badge.is-tier-beyond,
html.has-photo.photo-dark .words-page .row-loc-badge.is-tier-beyond,
html[data-theme="dark"] .words-page .row-custom-label.is-note,
html.has-photo.photo-dark .words-page .row-custom-label.is-note {
  background: rgba(217, 119, 6, .24);
  border-color: rgba(251, 191, 36, .46);
  color: #fcd34d;
}
html[data-theme="dark"] .words-page .row-del-btn,
html.has-photo.photo-dark .words-page .row-del-btn {
  border-color: rgba(255, 130, 149, .36);
  background: rgba(255, 130, 149, .16);
  color: #ff8ea1;
}
html[data-theme="dark"] .words-page .row-ai-btn.has-note,
html.has-photo.photo-dark .words-page .row-ai-btn.has-note {
  border-color: rgba(var(--accent-rgb), .56);
  background: var(--accent-gradient-soft);
  color: var(--accent-ink);
}
html[data-theme="dark"] .words-page .row-known-btn.is-mark,
html.has-photo.photo-dark .words-page .row-known-btn.is-mark,
html[data-theme="dark"] .words-page .row-known-tag,
html.has-photo.photo-dark .words-page .row-known-tag {
  border-color: rgba(52, 211, 153, .42);
  background: rgba(16, 185, 129, .22);
  color: #6ee7b7;
}
html[data-theme="dark"] .words-page .row-rare-badge,
html.has-photo.photo-dark .words-page .row-rare-badge,
html[data-theme="dark"] .words-page .row-rare-toggle,
html.has-photo.photo-dark .words-page .row-rare-toggle {
  background: rgba(245, 189, 86, .22);
  border-color: rgba(245, 189, 86, .38);
  color: #fcd88f;
}
html[data-theme="dark"] .words-page .row-rare-line,
html.has-photo.photo-dark .words-page .row-rare-line,
html[data-theme="dark"] .words-page .row-rare-detail,
html.has-photo.photo-dark .words-page .row-rare-detail {
  background: rgba(245, 189, 86, .12);
  border-color: rgba(245, 189, 86, .28);
}
html[data-theme="dark"] .words-page .row-rare-label,
html.has-photo.photo-dark .words-page .row-rare-label {
  color: #fcd380;
}
html[data-theme="dark"] .words-page .row-note-editor,
html.has-photo.photo-dark .words-page .row-note-editor {
  border-color: rgba(var(--accent-rgb), .46);
  background: rgba(18, 28, 44, .56);
}
html[data-theme="dark"] .words-page .row-note-textarea,
html.has-photo.photo-dark .words-page .row-note-textarea {
  background: rgba(12, 20, 34, .72);
  border-color: rgba(180, 206, 238, .22);
}
html.glass-off .words-page .row-note-editor,
html.glass-off .words-page .row-custom-example,
html.glass-off .words-page .row-custom-note {
  background: var(--surface-soft);
  border-color: var(--line);
}
html.glass-off .words-page .row-note-textarea,
html.glass-off .words-page .row-note-act.is-cancel {
  background: var(--surface);
  border-color: var(--line);
}

html.is-wide .words-page .word-row {
  min-width: 0;
  padding: 22rpx 26rpx;
  justify-content: space-between;
}
html.is-wide .words-page .word-row:nth-child(-n+2) { border-top: 0; }
html.is-wide .words-page .word-row:nth-child(even) { border-left: 1rpx solid var(--sheet-line); }
html.is-wide .words-page .row-word { font-size: 36rpx; }
html.is-wide .words-page .row-meaning { font-size: 25rpx; }
</style>
