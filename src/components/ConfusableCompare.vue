<template>
  <view class="confusable-wrap">
    <view class="confusable-card glass-card" role="region" :aria-label="isTwin ? '形近双胞胎对比' : '易混抓现行对比'">
      <view class="confusable-head">
        <view class="confusable-badge" :class="{ 'is-twin': isTwin }">
          <view class="confusable-badge-dot" aria-hidden="true" />
          <text class="confusable-badge-text">{{ isTwin ? '形近双胞胎' : '易混抓现行' }}</text>
        </view>
        <text class="confusable-hint">对比拼写差异</text>
      </view>

      <view class="confusable-grid">
        <view class="confusable-col is-target">
          <view class="confusable-col-head">
            <text class="confusable-col-label is-target">正确答案</text>
            <button
              class="confusable-ai-chip"
              :class="{ 'has-note': targetHasNote }"
              :aria-label="`AI 助记 ${target.word}`"
              @click.stop="openAiNote(target)"
            >
              <AppIcon name="sparkles" :size="11" />
              <text>{{ targetHasNote ? '有助记' : '助记' }}</text>
            </button>
          </view>
          <view class="confusable-word-row">
            <view class="confusable-word serif"><text v-for="(seg, idx) in diff.targetSegments" :key="`t-${idx}`" class="confusable-seg" :class="seg.same ? 'is-same' : 'is-diff is-target'">{{ seg.text }}</text></view>
            <button
              class="confusable-speak-btn"
              :class="{ 'is-speaking': speakingSide === 'target' }"
              :aria-label="`朗读正确答案 ${target.word}`"
              @click.stop="play('target', target.word)"
            >
              <AppIcon name="volume" :size="14" />
            </button>
          </view>
          <view class="confusable-meta">
            <text v-if="targetMeta.posLabel" class="confusable-pos">{{ targetMeta.posLabel }}</text>
            <text class="confusable-meaning">{{ targetMeta.meaningText }}</text>
          </view>
        </view>

        <view class="confusable-col is-picked">
          <view class="confusable-col-head">
            <text class="confusable-col-label is-picked">你错选了</text>
            <button
              class="confusable-ai-chip"
              :class="{ 'has-note': pickedHasNote }"
              :aria-label="`AI 助记 ${picked.word}`"
              @click.stop="openAiNote(picked)"
            >
              <AppIcon name="sparkles" :size="11" />
              <text>{{ pickedHasNote ? '有助记' : '助记' }}</text>
            </button>
          </view>
          <view class="confusable-word-row">
            <view class="confusable-word serif"><text v-for="(seg, idx) in diff.otherSegments" :key="`p-${idx}`" class="confusable-seg" :class="seg.same ? 'is-same' : 'is-diff is-picked'">{{ seg.text }}</text></view>
            <button
              class="confusable-speak-btn"
              :class="{ 'is-speaking': speakingSide === 'picked' }"
              :aria-label="`朗读错选单词 ${picked.word}`"
              @click.stop="play('picked', picked.word)"
            >
              <AppIcon name="volume" :size="14" />
            </button>
          </view>
          <view class="confusable-meta">
            <text v-if="pickedMeta.posLabel" class="confusable-pos">{{ pickedMeta.posLabel }}</text>
            <text class="confusable-meaning">{{ pickedMeta.meaningText }}</text>
          </view>
        </view>
      </view>

      <view class="confusable-foot">
        <button
          class="confusable-pair-ai-btn"
          :aria-label="`AI 辨析 ${target.word} 和 ${picked.word}`"
          @click.stop="openPairCompare"
        >
          <AppIcon name="sparkles" :size="13" />
          <text>AI 辨析助记</text>
        </button>
      </view>
    </view>

    <WordAiHelperModal
      v-if="aiModalOpen"
      :open="aiModalOpen"
      :word="aiModalWord"
      @close="closeAiNote"
    />
  </view>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import WordAiHelperModal from '@/components/WordAiHelperModal.vue';
import { useTTS } from '@/composables/useTTS';
import { useAiRuntimeStore } from '@/stores/aiRuntime';
import { useProgressStore } from '@/stores/progress';
import { diffWordChars, isVisualTwin } from '@/utils/confusables';
import type { WordItem } from '@/utils/quiz';

const props = defineProps<{
  target: WordItem;
  picked: WordItem;
  visualTwin?: boolean;
}>();

const { speak, stop } = useTTS();
const progress = useProgressStore();
const aiRuntime = useAiRuntimeStore();
const speakingSide = ref<'target' | 'picked' | ''>('');
const aiModalOpen = ref(false);
const aiModalWord = ref<WordItem | null>(null);

const isTwin = computed(() => props.visualTwin ?? isVisualTwin(props.target.word, props.picked.word));
const diff = computed(() => diffWordChars(props.target.word, props.picked.word));
const targetHasNote = computed(() => !!progress.getWordAiNote(props.target.id));
const pickedHasNote = computed(() => !!progress.getWordAiNote(props.picked.id));

function formatWordMeta(item: WordItem): { posLabel: string; meaningText: string } {
  const rawPos = (item.pos || '').trim();
  const rawMeaning = (item.meaning || '').trim();
  const alreadyPrefixed =
    rawPos.length > 0 && rawMeaning.toLowerCase().startsWith(rawPos.toLowerCase());
  return {
    posLabel: rawPos && !alreadyPrefixed ? rawPos : '',
    meaningText: rawMeaning
  };
}

const targetMeta = computed(() => formatWordMeta(props.target));
const pickedMeta = computed(() => formatWordMeta(props.picked));

function play(side: 'target' | 'picked', word: string) {
  speakingSide.value = side;
  speak(word)
    .catch(() => undefined)
    .finally(() => {
      if (speakingSide.value === side) speakingSide.value = '';
    });
}

function openAiNote(word: WordItem) {
  aiModalWord.value = word;
  aiModalOpen.value = true;
}

function closeAiNote() {
  aiModalOpen.value = false;
}

function openPairCompare() {
  const prompt = `请用考研英语视角精炼对比辨析 \`${props.target.word}\`（${props.target.meaning}）和 \`${props.picked.word}\`（${props.picked.meaning}）的词根差异、核心释义、真题高频考点与防混淆口诀。`;
  aiRuntime.openOrb('chat', prompt);
}

onBeforeUnmount(() => {
  if (speakingSide.value) {
    speakingSide.value = '';
    stop();
  }
});
</script>

<style scoped>
.confusable-wrap {
  width: 100%;
}

.confusable-card {
  width: 100%;
  padding: 18rpx 18rpx 16rpx;
  border-radius: 22rpx;
  border: 1rpx solid var(--line);
  box-shadow:
    0 12rpx 28rpx -18rpx var(--shadow-dark),
    inset 0 1rpx 0 var(--glass-sheen);
  animation: confusable-in 210ms cubic-bezier(0.22, 1, 0.32, 1) backwards;
  will-change: transform, opacity;
}

@keyframes confusable-in {
  from {
    opacity: 0;
    transform: translate3d(0, 10rpx, 0) scale(0.985);
  }
  to {
    opacity: 1;
    transform: translate3d(0, 0, 0) scale(1);
  }
}

.confusable-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
  margin-bottom: 12rpx;
}

.confusable-badge {
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
  padding: 4rpx 14rpx;
  border-radius: 999rpx;
  background: rgba(var(--accent-rgb), 0.14);
  border: 1rpx solid rgba(var(--accent-rgb), 0.30);
}
.confusable-badge.is-twin {
  background: rgba(235, 118, 42, 0.14);
  border-color: rgba(220, 76, 62, 0.38);
}

.confusable-badge-dot {
  width: 10rpx;
  height: 10rpx;
  border-radius: 50%;
  background: var(--accent);
}
.confusable-badge.is-twin .confusable-badge-dot {
  background: #e24f4f;
}

.confusable-badge-text {
  font-size: 20rpx;
  font-weight: 760;
  line-height: 1.3;
  letter-spacing: 0.4rpx;
  color: var(--accent-ink);
}
.confusable-badge.is-twin .confusable-badge-text {
  color: #b8372e;
}

.confusable-hint {
  font-size: 20rpx;
  line-height: 1.3;
  color: var(--text-secondary);
}

.confusable-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12rpx;
  align-items: stretch;
}

.confusable-col {
  min-width: 0;
  padding: 14rpx 14rpx 12rpx;
  border-radius: 18rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  display: flex;
  flex-direction: column;
  gap: 8rpx;
}
.confusable-col.is-target {
  border-color: rgba(22, 136, 95, 0.38);
  background: rgba(22, 136, 95, 0.08);
  box-shadow: inset 0 1rpx 0 rgba(22, 136, 95, 0.14), 0 0 0 1rpx rgba(22, 136, 95, 0.08);
}
.confusable-col.is-picked {
  border-color: rgba(215, 76, 100, 0.38);
  background: rgba(215, 76, 100, 0.08);
  box-shadow: inset 0 1rpx 0 rgba(215, 76, 100, 0.14), 0 0 0 1rpx rgba(215, 76, 100, 0.08);
}

.confusable-col-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8rpx;
}

.confusable-col-label {
  font-size: 19rpx;
  font-weight: 740;
  line-height: 1.25;
  letter-spacing: 0.4rpx;
}
.confusable-col-label.is-target {
  color: var(--success);
}
.confusable-col-label.is-picked {
  color: var(--danger);
}

.confusable-ai-chip {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  gap: 4rpx;
  height: 36rpx;
  margin: 0;
  padding: 0 10rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.28);
  background: rgba(var(--accent-rgb), 0.10);
  color: var(--accent-ink);
  font-size: 17rpx;
  font-weight: 700;
  line-height: 1;
  white-space: nowrap;
  transition: transform 120ms ease;
  -webkit-tap-highlight-color: transparent;
}
.confusable-ai-chip::after { border: 0; }
.confusable-ai-chip:active { transform: scale(0.92); }
.confusable-ai-chip.has-note {
  border-color: rgba(139, 92, 246, 0.46);
  background: rgba(139, 92, 246, 0.18);
  color: #6d28d9;
}

.confusable-foot {
  display: flex;
  justify-content: flex-end;
  margin-top: 10rpx;
}

.confusable-pair-ai-btn {
  display: inline-flex;
  align-items: center;
  gap: 6rpx;
  height: 46rpx;
  margin: 0;
  padding: 0 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.30);
  background: rgba(var(--accent-rgb), 0.11);
  color: var(--accent-ink);
  font-size: 19rpx;
  font-weight: 720;
  line-height: 1;
  white-space: nowrap;
  transition: transform 120ms ease;
  -webkit-tap-highlight-color: transparent;
}
.confusable-pair-ai-btn::after { border: 0; }
.confusable-pair-ai-btn:active { transform: scale(0.94); }

.confusable-word-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8rpx;
  min-width: 0;
}

.confusable-word {
  flex: 1;
  min-width: 0;
  font-size: clamp(13px, 3.6vw, 15px);
  font-weight: 680;
  line-height: 1.32;
  color: var(--text);
  word-break: normal;
  overflow-wrap: normal;
  white-space: nowrap;
  overflow-x: auto;
  scrollbar-width: none;
}
.confusable-word::-webkit-scrollbar {
  display: none;
}

.confusable-seg.is-same {
  opacity: 0.88;
}
.confusable-seg.is-diff {
  font-weight: 850;
  text-decoration: underline;
  text-underline-offset: 4rpx;
  text-decoration-thickness: 3rpx;
  border-radius: 5rpx;
  padding: 0 2rpx;
}
.confusable-seg.is-diff.is-target {
  color: var(--success);
  background: rgba(22, 136, 95, 0.15);
  text-decoration-color: var(--success);
}
.confusable-seg.is-diff.is-picked {
  color: var(--danger);
  background: rgba(215, 76, 100, 0.15);
  text-decoration-color: var(--danger);
}

.confusable-speak-btn {
  flex: 0 0 auto;
  width: 44rpx;
  height: 44rpx;
  margin: 0;
  padding: 0;
  border-radius: 14rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text-secondary);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 120ms ease, opacity 120ms ease;
  -webkit-tap-highlight-color: transparent;
}
.confusable-speak-btn:active {
  transform: scale(0.92);
}
.confusable-speak-btn.is-speaking {
  color: var(--accent-contrast);
  background: var(--accent-gradient);
  border-color: transparent;
}

.confusable-meta {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 4rpx 6rpx;
  min-width: 0;
}

.confusable-pos {
  flex: 0 0 auto;
  font-size: 18rpx;
  font-weight: 700;
  line-height: 1.3;
  color: var(--text-secondary);
  padding: 0 6rpx;
  border-radius: 6rpx;
  background: rgba(var(--accent-rgb), 0.10);
}

.confusable-meaning {
  font-size: 21rpx;
  line-height: 1.4;
  color: var(--text-secondary);
  word-break: break-word;
  overflow-wrap: anywhere;
}

@media (prefers-reduced-motion: reduce) {
  .confusable-card,
  .confusable-speak-btn,
  .confusable-ai-chip,
  .confusable-pair-ai-btn {
    animation: none;
    transition: none;
  }
}
</style>

<style>
html[data-theme="dark"] .confusable-badge.is-twin,
html.has-photo.photo-dark .confusable-badge.is-twin {
  background: rgba(245, 130, 56, 0.22);
  border-color: rgba(255, 120, 110, 0.48);
}
html[data-theme="dark"] .confusable-badge.is-twin .confusable-badge-text,
html.has-photo.photo-dark .confusable-badge.is-twin .confusable-badge-text {
  color: #ffad8e;
}
html[data-theme="dark"] .confusable-badge.is-twin .confusable-badge-dot,
html.has-photo.photo-dark .confusable-badge.is-twin .confusable-badge-dot {
  background: #ff7c72;
}
html[data-theme="dark"] .confusable-col.is-target,
html.has-photo.photo-dark .confusable-col.is-target {
  border-color: rgba(101, 216, 173, 0.42);
  background: rgba(101, 216, 173, 0.10);
  box-shadow: inset 0 1rpx 0 rgba(101, 216, 173, 0.16), 0 0 0 1rpx rgba(101, 216, 173, 0.10);
}
html[data-theme="dark"] .confusable-col.is-picked,
html.has-photo.photo-dark .confusable-col.is-picked {
  border-color: rgba(255, 130, 149, 0.42);
  background: rgba(255, 130, 149, 0.10);
  box-shadow: inset 0 1rpx 0 rgba(255, 130, 149, 0.16), 0 0 0 1rpx rgba(255, 130, 149, 0.10);
}
html[data-theme="dark"] .confusable-seg.is-diff.is-target,
html.has-photo.photo-dark .confusable-seg.is-diff.is-target {
  background: rgba(101, 216, 173, 0.20);
}
html[data-theme="dark"] .confusable-seg.is-diff.is-picked,
html.has-photo.photo-dark .confusable-seg.is-diff.is-picked {
  background: rgba(255, 130, 149, 0.20);
}
html[data-theme="dark"] .confusable-ai-chip.has-note,
html.has-photo.photo-dark .confusable-ai-chip.has-note {
  border-color: rgba(167, 139, 250, 0.52);
  background: rgba(139, 92, 246, 0.26);
  color: #ddd6fe;
}
html[data-theme="dark"] .confusable-pair-ai-btn,
html.has-photo.photo-dark .confusable-pair-ai-btn {
  border-color: rgba(var(--accent-rgb), 0.40);
  background: rgba(var(--accent-rgb), 0.18);
}
html.glass-liquid .confusable-card {
  border-color: var(--glass-edge);
}
html.glass-off .confusable-card {
  background: var(--surface);
  border-color: var(--line);
}
html.glass-off .confusable-col.is-target {
  background: rgba(22, 136, 95, 0.08);
}
html.glass-off .confusable-col.is-picked {
  background: rgba(215, 76, 100, 0.08);
}
html.glass-off[data-theme="dark"] .confusable-col.is-target,
html.glass-off.has-photo.photo-dark .confusable-col.is-target {
  background: rgba(101, 216, 173, 0.12);
}
html.glass-off[data-theme="dark"] .confusable-col.is-picked,
html.glass-off.has-photo.photo-dark .confusable-col.is-picked {
  background: rgba(255, 130, 149, 0.12);
}
</style>
