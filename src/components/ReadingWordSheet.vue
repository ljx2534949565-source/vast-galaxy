<template>
  <view v-if="visible" class="reading-word-sheet-mask" @click="close">
    <view
      class="reading-word-sheet"
      role="dialog"
      aria-modal="true"
      :aria-label="displayWord ? `查词：${displayWord}` : '阅读查词'"
      @click.stop
    >
      <view class="rws-handle" aria-hidden="true" />

      <!-- 顶栏：单词 + 音标 + 发音 + 关闭 -->
      <view class="rws-head">
        <view class="rws-head-main">
          <view class="rws-word-row">
            <text class="rws-word serif">{{ displayWord }}</text>
            <text v-if="resolvedWordItem?.phonetic" class="rws-phonetic serif">{{ resolvedWordItem.phonetic }}</text>
            <text v-if="!resolvedWordItem" class="rws-ext-badge">词库外拓展词</text>
          </view>
          <view v-if="resolvedWordItem" class="rws-meaning-row">
            <text v-if="posLabel" class="rws-pos">{{ posLabel }}</text>
            <text class="rws-meaning">{{ resolvedWordItem.meaning }}</text>
          </view>
          <text v-else class="rws-ext-sub">
            未收录在词库中，可一键交给 AI 悬浮球结合语境精讲或加入扩展词库。
          </text>
        </view>

        <view class="rws-head-actions">
          <button
            class="rws-icon-btn rws-speak-btn"
            :class="{ 'is-speaking': speaking }"
            :aria-label="`朗读 ${displayWord}`"
            @click.stop="playWord"
          >
            <AppIcon name="volume" :size="18" />
          </button>
          <button
            class="rws-icon-btn rws-close-btn"
            aria-label="关闭查词面板"
            @click="close"
          >
            <AppIcon name="close" :size="17" />
          </button>
        </view>
      </view>

      <!-- 主滚动内容 -->
      <view class="rws-scroll">
        <template v-if="resolvedWordItem">
          <!-- 词库精准定位（核心词 U·L / 自定义词 扩展词·超纲词）+ 错次 + 熟词僻义 -->
          <view class="rws-loc-card">
            <view class="rws-loc-top">
              <view class="rws-loc-badges">
                <text class="rws-loc-pill">{{ locationLabel }}</text>
                <text
                  v-if="wrongBadge"
                  class="rws-wrong-pill"
                  :class="`is-${wrongBadge.level}`"
                >{{ wrongBadge.label }}</text>
                <text v-if="rareInfo" class="rws-rare-pill">熟词僻义</text>
              </view>
              <button v-if="!isCustom" class="rws-jump-btn" @click="jumpToLesson">
                <text class="rws-jump-text">直达该课</text>
                <svg
                  class="rws-svg"
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2.2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <path d="M5 12h14M13 6l6 6-6 6" />
                </svg>
              </button>
            </view>

            <view v-if="rareInfo" class="rws-rare-strip">
              <text class="rws-rare-tag">高频僻义</text>
              <text class="rws-rare-text">
                熟义「{{ rareInfo.common }}」→ 考研「{{ rareInfo.highlight }}」· {{ rareInfo.tip }}
              </text>
            </view>
          </view>

          <!-- 收藏 + 简短助记笔记 -->
          <view class="rws-fav-card">
            <view class="rws-fav-head">
              <button
                class="rws-fav-toggle"
                :class="{ 'is-fav': isFavorited }"
                :aria-pressed="isFavorited"
                @click="onToggleFavorite"
              >
                <svg
                  class="rws-svg"
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  :fill="isFavorited ? 'currentColor' : 'none'"
                  stroke="currentColor"
                  stroke-width="1.9"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                </svg>
                <text class="rws-fav-label">{{ isFavorited ? '已收藏单词' : '收藏单词' }}</text>
              </button>

              <button
                class="rws-note-toggle"
                @click="noteExpanded = !noteExpanded"
              >
                <AppIcon name="pen" :size="13" />
                <text>{{ noteExpanded ? '收起笔记' : (savedNote ? '编辑笔记' : '添加笔记') }}</text>
              </button>
            </view>

            <text v-if="!noteExpanded && savedNote" class="rws-note-preview">
              {{ savedNote }}
            </text>

            <view v-if="noteExpanded" class="rws-note-editor">
              <textarea
                v-model="noteDraft"
                class="rws-note-input"
                maxlength="160"
                :auto-height="true"
                placeholder="记一句联想、词根或真题语境义（最多 160 字）"
                aria-label="单词助记笔记"
              />
              <view class="rws-note-foot">
                <text class="rws-note-count">{{ noteDraft.length }}/160</text>
                <button class="rws-note-save" @click="saveNote">
                  <AppIcon name="check" :size="13" />
                  <text>保存笔记</text>
                </button>
              </view>
            </view>
          </view>
        </template>

        <!-- 词库外拓展词引导卡 -->
        <view v-else class="rws-ext-card">
          <view class="rws-ext-icon">
            <AppIcon name="sparkles" :size="18" />
          </view>
          <view class="rws-ext-copy">
            <text class="rws-ext-title">想弄懂「{{ displayWord }}」在本文的意思？</text>
            <text class="rws-ext-desc">
              可能是衍生词、专有名词或熟词变形。点下方「问 AI 悬浮球」，自动带入该词和当前文章背景为你拆解。
            </text>
          </view>
        </view>
      </view>

      <!-- 底部操作栏 -->
      <view class="rws-actions">
        <button
          v-if="resolvedWordItem"
          class="rws-btn is-secondary"
          :class="{ 'is-recorded': alreadyMistake }"
          @click="onAddMistake"
        >
          <AppIcon :name="alreadyMistake ? 'check' : 'target'" :size="15" />
          <text class="rws-btn-text">{{ alreadyMistake ? '已在错题本' : '加入错题本' }}</text>
        </button>

        <button class="rws-btn is-primary" @click="askAiOrb">
          <AppIcon name="sparkles" :size="15" />
          <text class="rws-btn-text">问 AI 悬浮球</text>
        </button>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import { useTTS } from '@/composables/useTTS';
import { getRareMeaning } from '@/data/rareMeanings';
import { useAiContextStore } from '@/stores/aiContext';
import { useProgressStore } from '@/stores/progress';
import { useBackOverlay } from '@/utils/backNav';
import { lookupLexiconWord } from '@/utils/examPlugins/readingPartA';
import type { WordItem } from '@/utils/quiz';
import { useScrollLock } from '@/utils/scrollLock';
import { formatWordLocation, isCustomWord } from '@/utils/wordLookup';
import { getStubbornBadge } from '@/utils/wrongStats';

const props = defineProps<{
  visible: boolean;
  surfaceWord: string;
  wordItem: WordItem | null;
}>();

const emit = defineEmits<{
  (e: 'close'): void;
}>();

const progress = useProgressStore();
const aiContext = useAiContextStore();
const { speak, stop } = useTTS();

const speaking = ref(false);
const noteExpanded = ref(false);
const noteDraft = ref('');

const resolvedWordItem = computed<WordItem | null>(() => {
  // 依赖 progress.customWords.length 确保新增/删改扩展词时响应式更新
  void progress.customWords.length;
  return props.wordItem ?? lookupLexiconWord(props.surfaceWord);
});

const isCustom = computed(() => isCustomWord(resolvedWordItem.value));

const displayWord = computed(() => (resolvedWordItem.value?.word || props.surfaceWord || '').trim());

const posLabel = computed(() => {
  const item = resolvedWordItem.value;
  if (!item) return '';
  const rawPos = (item.pos || '').trim();
  const rawMeaning = (item.meaning || '').trim();
  if (!rawPos) return '';
  return rawMeaning.toLowerCase().startsWith(rawPos.toLowerCase()) ? '' : rawPos;
});

const lessonNumber = computed(() => {
  const item = resolvedWordItem.value;
  if (!item || isCustom.value) return 0;
  if (typeof item.lesson === 'number' && item.lesson >= 1) {
    return item.lesson;
  }
  const unit = item.unit >= 1 ? item.unit : 1;
  return (unit - 1) * 4 + 1;
});

const unitNumber = computed(() => {
  const item = resolvedWordItem.value;
  if (!item || isCustom.value) return 0;
  if (item.unit >= 1) return item.unit;
  return Math.ceil(lessonNumber.value / 4);
});

const locationLabel = computed(() => {
  const item = resolvedWordItem.value;
  if (!item) return '';
  return formatWordLocation(item);
});

const rareInfo = computed(() =>
  resolvedWordItem.value ? getRareMeaning(resolvedWordItem.value.word) : getRareMeaning(props.surfaceWord)
);

const wrongBadge = computed(() => {
  if (!resolvedWordItem.value) return null;
  const badge = getStubbornBadge(progress.wrongCountOf(resolvedWordItem.value.id));
  return badge.level === 'none' ? null : badge;
});

const isFavorited = computed(() =>
  resolvedWordItem.value ? progress.isWordFavorite(resolvedWordItem.value.id) : false
);

const savedNote = computed(() =>
  resolvedWordItem.value ? (progress.getWordNote(resolvedWordItem.value.id) || '').trim() : ''
);

const alreadyMistake = computed(() =>
  resolvedWordItem.value ? progress.mistakes.some((item) => item.wordId === resolvedWordItem.value!.id) : false
);

function syncNoteState() {
  if (!resolvedWordItem.value) {
    noteDraft.value = '';
    noteExpanded.value = false;
    return;
  }
  const note = progress.getWordNote(resolvedWordItem.value.id) || '';
  noteDraft.value = note;
  noteExpanded.value = false;
}

function close() {
  if (speaking.value) {
    speaking.value = false;
    stop();
  }
  emit('close');
}

useBackOverlay(() => props.visible, close, {
  id: 'reading-word-sheet',
  priority: 380,
  scope: 'page'
});
useScrollLock(() => props.visible, 'reading-word-sheet');

function playWord() {
  const target = displayWord.value;
  if (!target) return;
  speaking.value = true;
  speak(target, { lang: 'en', silent: false })
    .catch(() => undefined)
    .finally(() => {
      speaking.value = false;
    });
}

function jumpToLesson() {
  const item = resolvedWordItem.value;
  if (!item || isCustom.value) return;
  const u = unitNumber.value;
  const l = lessonNumber.value;
  const w = encodeURIComponent(item.word);
  close();
  uni.navigateTo({
    url: `/pages/words/words?unit=${u}&lesson=${l}&word=${w}`
  });
}

function onToggleFavorite() {
  if (!resolvedWordItem.value) return;
  const nowFav = progress.toggleWordFavorite(resolvedWordItem.value.id, noteDraft.value.trim() || undefined);
  uni.showToast({
    title: nowFav ? '已收藏单词' : '已取消收藏',
    icon: 'none'
  });
}

function saveNote() {
  if (!resolvedWordItem.value) return;
  const trimmed = noteDraft.value.trim();
  progress.setWordNote(resolvedWordItem.value.id, trimmed);
  noteExpanded.value = false;
  uni.showToast({
    title: trimmed ? '笔记已保存' : '已清空笔记',
    icon: 'success'
  });
}

function onAddMistake() {
  if (!resolvedWordItem.value) return;
  if (alreadyMistake.value) {
    uni.showToast({ title: '已在词汇错题本中', icon: 'none' });
    return;
  }
  progress.recordMistake(resolvedWordItem.value.id, 'study');
  uni.showToast({ title: '已加入词汇错题本', icon: 'success' });
}

function askAiOrb() {
  const target = displayWord.value;
  const item = resolvedWordItem.value;
  let prompt = '';
  if (item) {
    const rareHint = rareInfo.value
      ? `（注意熟词僻义：熟义「${rareInfo.value.common}」，考研高频「${rareInfo.value.highlight}」）`
      : '';
    const kindLabel = isCustom.value ? `扩展生词（${formatWordLocation(item)}）` : '核心词';
    prompt = `请结合当前阅读语境讲解${kindLabel}「${item.word}」${item.phonetic ? ` ${item.phonetic}` : ''}（词库释义：${item.meaning}）${rareHint}，给出准确义项、常见搭配和一条速记技巧。`;
  } else {
    prompt = `请结合当前阅读语境讲解词库外拓展词「${target}」：给出词形还原/词根、语境释义、发音提示和 1 句考研风格例句。`;
  }
  close();
  aiContext.openOrbWithPrompt(prompt);
}

watch(
  () => [props.visible, resolvedWordItem.value?.id, props.surfaceWord] as const,
  ([isVisible]) => {
    if (isVisible) {
      if (!progress.loaded) progress.init();
      syncNoteState();
    } else if (speaking.value) {
      speaking.value = false;
      stop();
    }
  },
  { immediate: true }
);

onBeforeUnmount(() => {
  if (speaking.value) {
    speaking.value = false;
    stop();
  }
});
</script>

<style scoped>
/* z-index: 380，低于 AiAgentOrb 半屏抽屉(420) 与 ConfirmDialog(999) */
.reading-word-sheet-mask {
  position: fixed;
  inset: 0;
  z-index: 380;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  /* 透明轻量遮罩、零背景模糊：点词查义时保持上方英文原文与语境 100% 清晰可见 */
  background: rgba(8, 16, 30, 0.12);
  overscroll-behavior: contain;
  touch-action: none;
  animation: rws-mask-in 170ms ease both;
  will-change: opacity;
}

@keyframes rws-mask-in {
  from { opacity: 0; }
  to { opacity: 1; }
}

.reading-word-sheet {
  width: 100%;
  max-width: 720rpx;
  max-height: 78vh;
  display: flex;
  flex-direction: column;
  padding: 14rpx 26rpx calc(26rpx + max(var(--inset-bottom, 0px), env(safe-area-inset-bottom, 0px)));
  border-radius: 34rpx 34rpx 0 0;
  /* 100% 不透明纯净暖白实底：彻底隔绝底层英文阅读正文透字叠影，同时不影响全局玻璃设置 */
  background: #fcfdff;
  border: 1rpx solid rgba(15, 23, 42, 0.08);
  border-bottom: 0;
  box-shadow: 0 -18rpx 48rpx -16rpx rgba(15, 23, 42, 0.22);
  animation: rws-sheet-in 230ms cubic-bezier(0.22, 1, 0.32, 1) both;
  will-change: transform, opacity;
}

@keyframes rws-sheet-in {
  from {
    opacity: 0.72;
    transform: translate3d(0, 100%, 0);
  }
  to {
    opacity: 1;
    transform: translate3d(0, 0, 0);
  }
}

.rws-handle {
  align-self: center;
  width: 72rpx;
  height: 8rpx;
  border-radius: 999rpx;
  background: var(--line);
  margin-bottom: 18rpx;
  flex: 0 0 auto;
}

.rws-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14rpx;
  padding-bottom: 16rpx;
  border-bottom: 1rpx solid var(--line);
}

.rws-head-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 8rpx;
}

.rws-word-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8rpx 12rpx;
}

.rws-word {
  color: var(--text);
  font-size: 42rpx;
  font-weight: 780;
  line-height: 1.15;
  overflow-wrap: anywhere;
}

.rws-phonetic {
  color: var(--text-secondary);
  font-size: 23rpx;
}

.rws-ext-badge {
  padding: 3rpx 12rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.32);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-ink);
  font-size: 19rpx;
  font-weight: 700;
}

.rws-meaning-row {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 8rpx;
}

.rws-pos {
  padding: 1rpx 9rpx;
  border-radius: 8rpx;
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
  font-size: 20rpx;
  font-weight: 720;
}

.rws-meaning {
  color: var(--text);
  font-size: 26rpx;
  line-height: 1.45;
}

.rws-ext-sub {
  color: var(--text-secondary);
  font-size: 22rpx;
  line-height: 1.48;
}

.rws-head-actions {
  display: flex;
  align-items: center;
  gap: 10rpx;
  flex: 0 0 auto;
}

.rws-icon-btn {
  width: 60rpx;
  height: 60rpx;
  margin: 0;
  padding: 0;
  border-radius: 18rpx;
  border: 1rpx solid rgba(15, 23, 42, 0.10);
  background: #f2f5fa;
  color: var(--text-secondary);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 120ms ease, opacity 120ms ease;
  -webkit-tap-highlight-color: transparent;
}
.rws-icon-btn::after { border: 0; }
.rws-icon-btn:active { transform: scale(0.92); }
.rws-speak-btn {
  color: var(--accent-ink);
}
.rws-speak-btn.is-speaking {
  background: var(--accent-gradient);
  border-color: transparent;
  color: var(--accent-contrast);
}

.rws-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior-y: contain;
  touch-action: pan-y;
  -webkit-overflow-scrolling: touch;
  padding: 18rpx 0 8rpx;
  display: flex;
  flex-direction: column;
  gap: 14rpx;
}

.rws-loc-card {
  padding: 18rpx;
  border-radius: 22rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.24);
  background: #f3f6fb;
  display: flex;
  flex-direction: column;
  gap: 12rpx;
}

.rws-loc-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
  flex-wrap: wrap;
}

.rws-loc-badges {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8rpx;
}

.rws-loc-pill {
  padding: 5rpx 14rpx;
  border-radius: 999rpx;
  background: rgba(var(--accent-rgb), 0.16);
  color: var(--accent-ink);
  font-size: 21rpx;
  font-weight: 760;
  letter-spacing: 0.3rpx;
}

.rws-wrong-pill {
  padding: 4rpx 12rpx;
  border-radius: 999rpx;
  font-size: 19rpx;
  font-weight: 720;
  border: 1rpx solid rgba(215, 76, 100, 0.30);
  background: rgba(215, 76, 100, 0.12);
  color: var(--danger);
}
.rws-wrong-pill.is-watch {
  border-color: rgba(183, 120, 34, 0.32);
  background: rgba(183, 120, 34, 0.12);
  color: var(--warning);
}
.rws-wrong-pill.is-habitual {
  border-color: rgba(234, 88, 12, 0.38);
  background: rgba(234, 88, 12, 0.12);
  color: #c2410c;
}
.rws-wrong-pill.is-nemesis {
  border-color: rgba(215, 76, 100, 0.46);
  background: rgba(215, 76, 100, 0.18);
  color: var(--danger);
}

.rws-rare-pill {
  padding: 4rpx 12rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(217, 142, 20, 0.34);
  background: rgba(245, 179, 54, 0.14);
  color: #9e5d06;
  font-size: 19rpx;
  font-weight: 720;
}

.rws-jump-btn {
  display: inline-flex;
  align-items: center;
  gap: 6rpx;
  margin: 0;
  padding: 8rpx 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.34);
  background: var(--surface);
  color: var(--accent-ink);
  font-size: 21rpx;
  font-weight: 720;
  line-height: 1.2;
  transition: transform 120ms ease;
}
.rws-jump-btn::after { border: 0; }
.rws-jump-btn:active { transform: scale(0.95); }
.rws-svg { display: block; flex: 0 0 auto; }

.rws-rare-strip {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 8rpx;
  padding: 10rpx 14rpx;
  border-radius: 14rpx;
  border: 1rpx solid rgba(183, 120, 34, 0.28);
  background: rgba(245, 179, 54, 0.10);
}
.rws-rare-tag {
  padding: 1rpx 8rpx;
  border-radius: 7rpx;
  background: rgba(183, 120, 34, 0.18);
  color: #9e5d06;
  font-size: 18rpx;
  font-weight: 740;
}
.rws-rare-text {
  flex: 1;
  min-width: 0;
  color: var(--text);
  font-size: 22rpx;
  line-height: 1.45;
}

.rws-fav-card {
  padding: 16rpx 18rpx;
  border-radius: 22rpx;
  border: 1rpx solid rgba(15, 23, 42, 0.08);
  background: #f3f6fb;
  display: flex;
  flex-direction: column;
  gap: 12rpx;
}

.rws-fav-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
}

.rws-fav-toggle {
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
  margin: 0;
  padding: 8rpx 18rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text);
  font-size: 22rpx;
  font-weight: 700;
  line-height: 1.25;
  transition: transform 120ms ease;
}
.rws-fav-toggle::after { border: 0; }
.rws-fav-toggle:active { transform: scale(0.95); }
.rws-fav-toggle.is-fav {
  border-color: rgba(217, 142, 20, 0.44);
  background: rgba(245, 179, 54, 0.16);
  color: #a86406;
}

.rws-note-toggle {
  display: inline-flex;
  align-items: center;
  gap: 6rpx;
  margin: 0;
  padding: 8rpx 14rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: transparent;
  color: var(--text-secondary);
  font-size: 21rpx;
  font-weight: 660;
  line-height: 1.25;
}
.rws-note-toggle::after { border: 0; }
.rws-note-toggle:active { transform: scale(0.95); }

.rws-note-preview {
  padding: 10rpx 14rpx;
  border-radius: 14rpx;
  background: var(--surface);
  color: var(--text-secondary);
  font-size: 22rpx;
  line-height: 1.5;
  word-break: break-word;
}

.rws-note-editor {
  display: flex;
  flex-direction: column;
  gap: 10rpx;
}

.rws-note-input {
  width: 100%;
  min-height: 92rpx;
  padding: 14rpx 16rpx;
  box-sizing: border-box;
  border-radius: 16rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text);
  font-size: 24rpx;
  line-height: 1.5;
}

.rws-note-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10rpx;
}

.rws-note-count {
  color: var(--text-secondary);
  font-size: 20rpx;
  font-variant-numeric: tabular-nums;
}

.rws-note-save {
  display: inline-flex;
  align-items: center;
  gap: 6rpx;
  margin: 0;
  padding: 8rpx 18rpx;
  border-radius: 999rpx;
  border: 0;
  background: var(--accent-gradient);
  color: var(--accent-contrast);
  font-size: 21rpx;
  font-weight: 720;
  line-height: 1.25;
}
.rws-note-save::after { border: 0; }
.rws-note-save:active { transform: scale(0.95); }

.rws-ext-card {
  display: flex;
  align-items: flex-start;
  gap: 14rpx;
  padding: 20rpx;
  border-radius: 22rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.24);
  background: #f3f6fc;
}
.rws-ext-icon {
  flex: 0 0 auto;
  width: 48rpx;
  height: 48rpx;
  border-radius: 14rpx;
  background: rgba(var(--accent-rgb), 0.16);
  color: var(--accent-ink);
  display: flex;
  align-items: center;
  justify-content: center;
}
.rws-ext-copy {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6rpx;
}
.rws-ext-title {
  color: var(--text);
  font-size: 25rpx;
  font-weight: 740;
}
.rws-ext-desc {
  color: var(--text-secondary);
  font-size: 22rpx;
  line-height: 1.5;
}

.rws-actions {
  display: flex;
  align-items: stretch;
  gap: 12rpx;
  padding-top: 16rpx;
}

.rws-btn {
  flex: 1;
  min-height: 82rpx;
  margin: 0;
  padding: 0 20rpx;
  border-radius: 22rpx;
  border: 1rpx solid transparent;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8rpx;
  transition: transform 120ms ease, opacity 120ms ease;
}
.rws-btn::after { border: 0; }
.rws-btn:active { transform: scale(0.97); }
.rws-btn.is-secondary {
  background: #f2f5fa;
  border-color: rgba(15, 23, 42, 0.10);
  color: var(--text);
}
.rws-btn.is-secondary.is-recorded {
  border-color: rgba(22, 136, 95, 0.34);
  background: rgba(22, 136, 95, 0.10);
  color: var(--success);
}
.rws-btn.is-primary {
  background: var(--accent-gradient);
  color: var(--accent-contrast);
  box-shadow: 6rpx 10rpx 22rpx var(--glow), inset 0 1rpx 0 rgba(255, 255, 255, 0.28);
}
.rws-btn-text {
  font-size: 25rpx;
  font-weight: 730;
}

@media (prefers-reduced-motion: reduce) {
  .reading-word-sheet-mask,
  .reading-word-sheet,
  .rws-icon-btn,
  .rws-jump-btn,
  .rws-fav-toggle,
  .rws-note-toggle,
  .rws-note-save,
  .rws-btn {
    animation: none;
    transition: none;
  }
}
</style>

<style>
html.is-wide .reading-word-sheet-mask {
  align-items: center;
  padding: 36rpx;
}
html.is-wide .reading-word-sheet-mask .reading-word-sheet {
  max-width: 720rpx;
  border-radius: 30rpx;
  border-bottom: 1rpx solid var(--line);
  padding-bottom: 26rpx;
}
html.is-wide .reading-word-sheet-mask .rws-handle {
  display: none;
}
html[data-theme="dark"] .reading-word-sheet-mask .rws-rare-strip,
html.has-photo.photo-dark .reading-word-sheet-mask .rws-rare-strip {
  border-color: rgba(245, 189, 86, 0.36);
  background: rgba(245, 189, 86, 0.14);
}
html[data-theme="dark"] .reading-word-sheet-mask .rws-rare-tag,
html.has-photo.photo-dark .reading-word-sheet-mask .rws-rare-tag,
html[data-theme="dark"] .reading-word-sheet-mask .rws-rare-pill,
html.has-photo.photo-dark .reading-word-sheet-mask .rws-rare-pill {
  background: rgba(245, 189, 86, 0.22);
  border-color: rgba(245, 189, 86, 0.40);
  color: #fcd88f;
}
html[data-theme="dark"] .reading-word-sheet-mask .rws-fav-toggle.is-fav,
html.has-photo.photo-dark .reading-word-sheet-mask .rws-fav-toggle.is-fav {
  border-color: rgba(245, 189, 86, 0.48);
  background: rgba(245, 189, 86, 0.20);
  color: #fcd88f;
}
html[data-theme="dark"] .reading-word-sheet-mask .rws-wrong-pill.is-habitual,
html.has-photo.photo-dark .reading-word-sheet-mask .rws-wrong-pill.is-habitual {
  color: #fd9b59;
  background: rgba(249, 115, 22, 0.22);
  border-color: rgba(249, 115, 22, 0.46);
}
html[data-theme="dark"] .reading-word-sheet-mask .rws-wrong-pill.is-nemesis,
html.has-photo.photo-dark .reading-word-sheet-mask .rws-wrong-pill.is-nemesis {
  color: #ff8ea1;
  background: rgba(239, 83, 111, 0.24);
  border-color: rgba(255, 112, 136, 0.50);
}
html[data-theme="dark"] .reading-word-sheet-mask .reading-word-sheet,
html.has-photo.photo-dark .reading-word-sheet-mask .reading-word-sheet {
  background: #17202e;
  border-color: rgba(176, 200, 230, 0.18);
  box-shadow: 0 -22rpx 56rpx -18rpx rgba(0, 0, 0, 0.56);
}
html[data-theme="dark"] .reading-word-sheet-mask .rws-head,
html.has-photo.photo-dark .reading-word-sheet-mask .rws-head {
  border-bottom-color: rgba(176, 200, 230, 0.14);
}
html[data-theme="dark"] .reading-word-sheet-mask .rws-handle,
html.has-photo.photo-dark .reading-word-sheet-mask .rws-handle {
  background: rgba(176, 200, 230, 0.26);
}
html[data-theme="dark"] .reading-word-sheet-mask .rws-icon-btn,
html.has-photo.photo-dark .reading-word-sheet-mask .rws-icon-btn,
html[data-theme="dark"] .reading-word-sheet-mask .rws-loc-card,
html.has-photo.photo-dark .reading-word-sheet-mask .rws-loc-card,
html[data-theme="dark"] .reading-word-sheet-mask .rws-fav-card,
html.has-photo.photo-dark .reading-word-sheet-mask .rws-fav-card,
html[data-theme="dark"] .reading-word-sheet-mask .rws-ext-card,
html.has-photo.photo-dark .reading-word-sheet-mask .rws-ext-card,
html[data-theme="dark"] .reading-word-sheet-mask .rws-btn.is-secondary,
html.has-photo.photo-dark .reading-word-sheet-mask .rws-btn.is-secondary {
  background: #1f2b3d;
  border-color: rgba(176, 200, 230, 0.16);
}
html[data-theme="dark"] .reading-word-sheet-mask .rws-jump-btn,
html.has-photo.photo-dark .reading-word-sheet-mask .rws-jump-btn,
html[data-theme="dark"] .reading-word-sheet-mask .rws-fav-toggle,
html.has-photo.photo-dark .reading-word-sheet-mask .rws-fav-toggle,
html[data-theme="dark"] .reading-word-sheet-mask .rws-note-preview,
html.has-photo.photo-dark .reading-word-sheet-mask .rws-note-preview,
html[data-theme="dark"] .reading-word-sheet-mask .rws-note-input,
html.has-photo.photo-dark .reading-word-sheet-mask .rws-note-input {
  background: #253449;
  border-color: rgba(176, 200, 230, 0.20);
}
html.glass-off .reading-word-sheet-mask .reading-word-sheet {
  border-color: var(--line);
}
</style>
