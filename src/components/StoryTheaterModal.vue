<template>
  <view v-if="open" class="story-theater-mask" @click="close">
    <view
      class="story-theater-card glass-card"
      role="dialog"
      aria-modal="true"
      aria-label="魔性串词小剧场"
      @click.stop
    >
      <view class="st-glow-bar" aria-hidden="true" />

      <!-- 顶栏：标题 + 创作/往期切换 + 最小化 + 关闭 -->
      <view class="st-head">
        <view class="st-title-wrap">
          <view class="st-title-row">
            <text class="st-title">魔性串词小剧场</text>
          </view>
          <text class="st-subtitle">把易错词串成上头短剧 · 点词查义点读</text>
        </view>
        <view class="st-head-actions">
          <view class="st-mode-tabs" role="tablist" aria-label="小剧场视图切换">
            <button
              class="st-mode-tab"
              :class="{ on: activeTab === 'create' }"
              role="tab"
              :aria-selected="activeTab === 'create'"
              @click="switchTab('create')"
            >
              <text class="st-mode-tab-text">创作</text>
            </button>
            <button
              class="st-mode-tab"
              :class="{ on: activeTab === 'history' }"
              role="tab"
              :aria-selected="activeTab === 'history'"
              @click="switchTab('history')"
            >
              <text class="st-mode-tab-text">往期({{ history.length }})</text>
            </button>
          </view>
          <button
            class="st-min-btn"
            aria-label="最小化到悬浮球后台运行"
            @click="minimizeToOrb"
          >
            <text class="st-min-line" aria-hidden="true" />
          </button>
          <button class="st-close-btn" aria-label="关闭小剧场" @click="close">
            <AppIcon name="close" :size="18" />
          </button>
        </view>
      </view>

      <!-- 主滚动内容区 -->
      <view class="st-scroll">
        <!-- ═══ 创作视图 ═══ -->
        <template v-if="activeTab === 'create'">
          <!-- 4 套画风胶囊 -->
          <view class="st-section">
            <view class="st-section-head">
              <text class="st-section-label">剧本画风</text>
              <text v-if="currentStyleDesc" class="st-section-hint">{{ currentStyleDesc }}</text>
            </view>
            <view class="st-style-row">
              <button
                v-for="opt in styleOptions"
                :key="opt.value"
                class="st-style-pill"
                :class="{ on: selectedStyle === opt.value }"
                :aria-pressed="selectedStyle === opt.value"
                @click="selectStyle(opt.value)"
              >
                <text class="st-style-pill-text">{{ opt.label }}</text>
              </button>
            </view>
          </view>

          <!-- 入选目标词胶囊条 -->
          <view class="st-section">
            <view class="st-section-head">
              <text class="st-section-label">本场主角词（{{ activeWords.length }}）</text>
              <button
                class="st-swap-btn"
                :disabled="generating"
                @click="refreshWords"
              >
                <AppIcon name="shuffle" :size="13" />
                <text class="st-swap-text">换一批词</text>
              </button>
            </view>
            <view v-if="activeWords.length > 0" class="st-words-bar">
              <button
                v-for="item in activeWords"
                :key="item.id"
                class="st-target-chip"
                :class="{ 'is-selected': isWordSelected(item.id) }"
                @click="toggleWordDetail(item)"
              >
                <text class="st-target-word serif">{{ item.word }}</text>
                <text
                  v-if="wordWrongCount(item.id) > 0"
                  class="st-target-badge"
                >{{ wordWrongCount(item.id) }}</text>
              </button>
            </view>
            <view v-else class="st-empty-words">
              <text class="st-empty-words-text">词库暂无可用词，请先学习或刷新词库。</text>
            </view>
          </view>

          <!-- 通道状态 / 切换 -->
          <view v-if="hasAnyEngine" class="st-engine-bar">
            <view class="st-engine-info">
              <AppIcon :name="activeEngine === 'cloud' ? 'cloud' : 'cpu'" :size="14" />
              <text class="st-engine-text">
                {{ activeEngine === 'cloud' ? '云端流式通道已就绪' : '本地离线模型已就绪' }}
              </text>
            </view>
            <view v-if="canSwitchEngine" class="st-engine-toggle" role="group" aria-label="推理通道切换">
              <button
                class="st-engine-pill"
                :class="{ on: activeEngine === 'cloud' }"
                :disabled="generating"
                @click="setEngine('cloud')"
              >云端</button>
              <button
                class="st-engine-pill"
                :class="{ on: activeEngine === 'local' }"
                :disabled="generating"
                @click="setEngine('local')"
              >本地</button>
            </view>
          </view>

          <!-- 无模型兜底引导卡 -->
          <view v-if="!hasAnyEngine" class="st-fallback-card">
            <view class="st-fallback-head">
              <view class="st-fallback-icon">
                <AppIcon name="sparkles" :size="18" />
              </view>
              <view class="st-fallback-meta">
                <text class="st-fallback-title">还没开启 AI 引擎？也能直接玩！</text>
                <text class="st-fallback-desc">
                  可在「AI 助教」开启联网配置云端模型，或加载离线 GGUF 本地模型实现应用内实时生成。
                </text>
              </view>
            </view>
            <button
              class="st-copy-prompt-btn"
              :disabled="activeWords.length === 0"
              @click="copyExternalPrompt"
            >
              <AppIcon v-if="promptCopied" name="check" :size="16" />
              <svg
                v-else
                class="st-svg-icon"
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
              <text class="st-copy-prompt-text">
                {{ promptCopied ? '已复制 Prompt，快去粘贴提问！' : '一键复制 Prompt 拿去外面问' }}
              </text>
            </button>
          </view>

          <!-- 错误提示 -->
          <view v-if="errorMsg" class="st-error-bar" role="alert">
            <text class="st-error-text">{{ errorMsg }}</text>
            <button
              class="st-error-copy"
              @click="copyExternalPrompt"
            >复制 Prompt</button>
          </view>

          <!-- 交互故事展示区（纯 segment 遍历渲染，零富文本注入） -->
          <view v-if="storyContent || generating" class="st-story-box">
            <view class="st-story-head">
              <text class="st-story-badge">{{ selectedStyleLabel }}</text>
              <text v-if="generating" class="st-streaming-tag">创作中…</text>
              <view v-else-if="storyContent" class="st-story-head-actions">
                <button
                  class="st-story-mini-btn"
                  :class="{ 'is-fav': isCurrentStoryFavorited }"
                  :aria-label="isCurrentStoryFavorited ? '取消收藏这篇短剧' : '收藏这篇短剧'"
                  @click="toggleFavoriteCurrent"
                >
                  <text>{{ isCurrentStoryFavorited ? '★ 已收藏' : '☆ 收藏' }}</text>
                </button>
                <button
                  class="st-story-mini-btn"
                  :class="{ 'is-active': readingStoryKey === 'current' }"
                  :aria-label="readingStoryKey === 'current' ? '停止朗读故事全文' : '朗读故事全文'"
                  @click="toggleReadStory(storyContent, 'current')"
                >
                  <AppIcon name="volume" :size="13" />
                  <text>{{ readingStoryKey === 'current' ? '停止朗读' : '朗读全文' }}</text>
                </button>
                <button
                  class="st-story-mini-btn"
                  @click="copyText(storyContent, '故事已复制')"
                >复制全文</button>
              </view>
            </view>

            <view v-if="generating && !storyContent" class="st-thinking">
              <text class="st-thinking-text">正在构思魔性剧情</text>
              <view class="st-dot" />
              <view class="st-dot st-dot-2" />
              <view class="st-dot st-dot-3" />
            </view>

            <view v-else class="st-story-body">
              <template v-for="(seg, sIdx) in storySegments" :key="sIdx">
                <button
                  v-if="seg.word"
                  class="st-inline-word"
                  :class="{ 'is-active': isWordSelected(seg.word.id) }"
                  @click="toggleWordDetail(seg.word)"
                >{{ seg.text }}</button>
                <text v-else class="st-inline-text">{{ seg.text }}</text>
              </template>
              <text v-if="generating" class="st-cursor" aria-hidden="true">▍</text>
            </view>
          </view>

          <!-- 点击高亮词后并发展开的多张词义卡（可独立滚动、不挤掉前一个） -->
          <view v-if="selectedWords.length > 0" class="st-detail-panel">
            <view v-if="selectedWords.length > 1" class="st-detail-bar">
              <text class="st-detail-bar-text">已展开 {{ selectedWords.length }} 个词卡</text>
              <button
                class="st-detail-clear-btn"
                @click="clearSelectedWords"
              >全部收起</button>
            </view>
            <view class="st-detail-stack">
              <view
                v-for="item in selectedWords"
                :key="item.id"
                class="st-detail-card"
              >
                <view class="st-detail-head">
                  <view class="st-detail-title-wrap">
                    <view class="st-detail-word-line">
                      <text class="st-detail-word serif">{{ item.word }}</text>
                      <text v-if="item.phonetic" class="st-detail-phonetic">{{ item.phonetic }}</text>
                      <text
                        v-if="wrongBadgeFor(item.id)"
                        class="st-wrong-pill"
                        :class="`is-${wrongBadgeFor(item.id)!.level}`"
                      >{{ wrongBadgeFor(item.id)!.label }}</text>
                    </view>
                    <view class="st-detail-meaning-line">
                      <text v-if="posLabelFor(item)" class="st-detail-pos">{{ posLabelFor(item) }}</text>
                      <text class="st-detail-meaning">{{ item.meaning }}</text>
                    </view>
                  </view>
                  <view class="st-detail-btns">
                    <button
                      class="st-speak-btn"
                      :class="{ 'is-speaking': speakingWord === item.word }"
                      :aria-label="`朗读 ${item.word}`"
                      @click.stop="playWord(item.word)"
                    >
                      <AppIcon name="volume" :size="16" />
                    </button>
                    <button
                      class="st-detail-close"
                      :aria-label="`收起 ${item.word} 词义卡`"
                      @click.stop="removeSelectedWord(item.id)"
                    >
                      <AppIcon name="close" :size="14" />
                    </button>
                  </view>
                </view>

                <view v-if="rareInfoFor(item.word)" class="st-rare-note">
                  <text class="st-rare-badge">僻义提醒</text>
                  <text class="st-rare-text">
                    熟义：{{ rareInfoFor(item.word)!.common }} → 高频：{{ rareInfoFor(item.word)!.highlight }}。{{ rareInfoFor(item.word)!.tip }}
                  </text>
                </view>
              </view>
            </view>
          </view>
        </template>

        <!-- ═══ 往期小剧场视图 ═══ -->
        <template v-else>
          <view v-if="history.length === 0" class="st-history-empty">
            <view class="st-history-empty-icon">
              <AppIcon name="book" :size="24" />
            </view>
            <text class="st-history-empty-title">还没有往期小剧场</text>
            <text class="st-history-empty-sub">去「创作」生成第一篇魔性短剧，自动收藏在此</text>
            <button class="st-go-create-btn" @click="switchTab('create')">
              <text class="st-go-create-text">去创作</text>
            </button>
          </view>

          <view v-else class="st-history-list">
            <view
              v-for="record in history"
              :key="record.id"
              class="st-history-card"
              :class="{ 'is-expanded': expandedHistoryId === record.id }"
            >
              <view class="st-history-head" @click="toggleHistoryExpand(record.id)">
                <view class="st-history-meta">
                  <view class="st-history-tags">
                    <text class="st-history-style">{{ styleLabelOf(record.style) }}</text>
                    <text class="st-history-count">{{ recordWordCount(record) }} 词</text>
                    <text class="st-history-date">{{ formatHistoryTime(record.createdAt) }}</text>
                  </view>
                  <text v-if="expandedHistoryId !== record.id" class="st-history-preview">
                    {{ previewText(record.content) }}
                  </text>
                </view>
                <button
                  class="st-history-del"
                  aria-label="删除这篇小剧场"
                  @click.stop="removeHistory(record.id)"
                >
                  <AppIcon name="trash" :size="15" />
                </button>
              </view>

              <view v-if="expandedHistoryId === record.id" class="st-history-body">
                <view class="st-story-body">
                  <template v-for="(seg, sIdx) in segmentsForRecord(record)" :key="sIdx">
                    <button
                      v-if="seg.word"
                      class="st-inline-word"
                      :class="{ 'is-active': isWordSelected(seg.word.id) }"
                      @click.stop="toggleWordDetail(seg.word)"
                    >{{ seg.text }}</button>
                    <text v-else class="st-inline-text">{{ seg.text }}</text>
                  </template>
                </view>

                <view class="st-history-actions">
                  <button
                    class="st-story-mini-btn"
                    :class="{ 'is-fav': isRecordFavorited(record) }"
                    :aria-label="isRecordFavorited(record) ? '取消收藏这篇短剧' : '收藏这篇短剧'"
                    @click.stop="toggleFavoriteRecord(record)"
                  >
                    <text>{{ isRecordFavorited(record) ? '★ 已收藏' : '☆ 收藏' }}</text>
                  </button>
                  <button
                    class="st-story-mini-btn"
                    :class="{ 'is-active': readingStoryKey === record.id }"
                    :aria-label="readingStoryKey === record.id ? '停止朗读故事全文' : '朗读故事全文'"
                    @click.stop="toggleReadStory(record.content, record.id)"
                  >
                    <AppIcon name="volume" :size="13" />
                    <text>{{ readingStoryKey === record.id ? '停止朗读' : '朗读全文' }}</text>
                  </button>
                  <button
                    class="st-story-mini-btn"
                    @click.stop="copyText(record.content, '故事已复制')"
                  >复制全文</button>
                </view>
              </view>
            </view>

            <!-- 往期视图同样支持多词并发查义卡 -->
            <view v-if="selectedWords.length > 0" class="st-detail-panel">
              <view v-if="selectedWords.length > 1" class="st-detail-bar">
                <text class="st-detail-bar-text">已展开 {{ selectedWords.length }} 个词卡</text>
                <button
                  class="st-detail-clear-btn"
                  @click="clearSelectedWords"
                >全部收起</button>
              </view>
              <view class="st-detail-stack">
                <view
                  v-for="item in selectedWords"
                  :key="item.id"
                  class="st-detail-card"
                >
                  <view class="st-detail-head">
                    <view class="st-detail-title-wrap">
                      <view class="st-detail-word-line">
                        <text class="st-detail-word serif">{{ item.word }}</text>
                        <text v-if="item.phonetic" class="st-detail-phonetic">{{ item.phonetic }}</text>
                        <text
                          v-if="wrongBadgeFor(item.id)"
                          class="st-wrong-pill"
                          :class="`is-${wrongBadgeFor(item.id)!.level}`"
                        >{{ wrongBadgeFor(item.id)!.label }}</text>
                      </view>
                      <view class="st-detail-meaning-line">
                        <text v-if="posLabelFor(item)" class="st-detail-pos">{{ posLabelFor(item) }}</text>
                        <text class="st-detail-meaning">{{ item.meaning }}</text>
                      </view>
                    </view>
                    <view class="st-detail-btns">
                      <button
                        class="st-speak-btn"
                        :class="{ 'is-speaking': speakingWord === item.word }"
                        :aria-label="`朗读 ${item.word}`"
                        @click.stop="playWord(item.word)"
                      >
                        <AppIcon name="volume" :size="16" />
                      </button>
                      <button
                        class="st-detail-close"
                        :aria-label="`收起 ${item.word} 词义卡`"
                        @click.stop="removeSelectedWord(item.id)"
                      >
                        <AppIcon name="close" :size="14" />
                      </button>
                    </view>
                  </view>

                  <view v-if="rareInfoFor(item.word)" class="st-rare-note">
                    <text class="st-rare-badge">僻义提醒</text>
                    <text class="st-rare-text">
                      熟义：{{ rareInfoFor(item.word)!.common }} → 高频：{{ rareInfoFor(item.word)!.highlight }}。{{ rareInfoFor(item.word)!.tip }}
                    </text>
                  </view>
                </view>
              </view>
            </view>
          </view>
        </template>
      </view>

      <!-- 底部主操作区 -->
      <view v-if="activeTab === 'create' && hasAnyEngine" class="st-actions">
        <button
          v-if="generating"
          class="st-btn is-danger"
          @click="stopGeneration"
        >
          <text class="st-btn-text">停止生成</text>
        </button>
        <template v-else>
          <button
            class="st-btn is-secondary"
            :disabled="activeWords.length === 0"
            @click="copyExternalPrompt"
          >
            <text class="st-btn-text">{{ promptCopied ? '已复制' : '复制 Prompt' }}</text>
          </button>
          <button
            class="st-btn is-primary"
            :disabled="activeWords.length === 0"
            @click="generateStory"
          >
            <AppIcon name="sparkles" :size="16" />
            <text class="st-btn-text">{{ storyContent ? '再来一篇' : '开始生成' }}</text>
          </button>
        </template>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import { useTTS } from '@/composables/useTTS';
import { getRareMeaning } from '@/data/rareMeanings';
import words from '@/data/wordsData';
import { useAiRuntimeStore } from '@/stores/aiRuntime';
import { useLabStore } from '@/stores/lab';
import { useProgressStore } from '@/stores/progress';
import type { WordItem } from '@/utils/quiz';
import {
  buildStoryPrompt,
  parseStorySegments,
  STORY_STYLE_OPTIONS,
  type StoryRecord,
  type StoryStyle
} from '@/utils/storyTheater';
import { getWordById } from '@/utils/wordLookup';
import { getStubbornBadge } from '@/utils/wrongStats';
import { useBackOverlay } from '@/utils/backNav';
import { useScrollLock } from '@/utils/scrollLock';

const props = defineProps<{
  open: boolean;
  initialWords?: WordItem[];
}>();

const emit = defineEmits<{
  (e: 'close'): void;
}>();

const store = useProgressStore();
const lab = useLabStore();
const aiRuntime = useAiRuntimeStore();
const { speak, stop } = useTTS();

const styleOptions = STORY_STYLE_OPTIONS;
const activeTab = ref<'create' | 'history'>('create');
const selectedWords = ref<WordItem[]>([]);
const promptCopied = ref(false);
const speakingWord = ref('');
const readingStoryKey = ref('');
const expandedHistoryId = ref('');

let ttsToken = 0;
let copiedTimer: ReturnType<typeof setTimeout> | null = null;

const selectedStyle = computed(() => aiRuntime.storyStyle);
const activeWords = computed(() => aiRuntime.storyWordPool);
const storyContent = computed(() => aiRuntime.storyStreamText || aiRuntime.storyCurrent?.content || '');
const generating = computed(() => aiRuntime.storyRunning);
const errorMsg = computed(() => aiRuntime.storyError);
const history = computed(() => aiRuntime.storyHistory);

const hasCloud = computed(() => lab.cloudReady && lab.ai.network === true);
const hasLocal = computed(() => lab.localLoaded);
const hasAnyEngine = computed(() => hasCloud.value || hasLocal.value);
const canSwitchEngine = computed(() => hasCloud.value && hasLocal.value);

const activeEngine = computed<'cloud' | 'local'>(() => aiRuntime.activeStoryEngine);

const currentStyleObj = computed(() =>
  styleOptions.find((item) => item.value === selectedStyle.value) ?? styleOptions[0]
);
const selectedStyleLabel = computed(() => currentStyleObj.value?.label ?? '魔性剧场');
const currentStyleDesc = computed(() => currentStyleObj.value?.desc ?? '');

const currentStoryRecord = computed<StoryRecord | null>(() => {
  const content = storyContent.value.trim();
  if (!content) return null;
  if (aiRuntime.storyCurrent && aiRuntime.storyCurrent.content.trim() === content) {
    return aiRuntime.storyCurrent;
  }
  return {
    id: aiRuntime.storyCurrent?.id || `story_cur_${selectedStyle.value}_${content.length}`,
    createdAt: aiRuntime.storyCurrent?.createdAt || Date.now(),
    style: selectedStyle.value,
    wordIds: activeWords.value.map((w) => w.id),
    words: activeWords.value.map((w) => w.word),
    content
  };
});

const isCurrentStoryFavorited = computed(() => {
  const rec = currentStoryRecord.value;
  if (!rec) return false;
  return store.isStoryFavorite(rec.id) || store.isStoryFavorite(rec.content);
});

const storySegments = computed(() =>
  parseStorySegments(storyContent.value, activeWords.value)
);

function isRecordFavorited(record: StoryRecord): boolean {
  return store.isStoryFavorite(record.id) || store.isStoryFavorite(record.content);
}

function toggleFavoriteCurrent() {
  const rec = currentStoryRecord.value;
  if (!rec) return;
  const added = store.toggleFavoriteStory(rec);
  uni.showToast({ title: added ? '已收藏到小剧场收藏' : '已取消收藏', icon: 'none', duration: 1200 });
}

function toggleFavoriteRecord(record: StoryRecord) {
  const added = store.toggleFavoriteStory(record);
  uni.showToast({ title: added ? '已收藏到小剧场收藏' : '已取消收藏', icon: 'none', duration: 1200 });
}

function isWordSelected(id: number): boolean {
  return selectedWords.value.some((item) => item.id === id);
}

function wrongBadgeFor(id: number) {
  const badge = getStubbornBadge(store.wrongCountOf(id));
  return badge.level === 'none' ? null : badge;
}

function rareInfoFor(word: string) {
  return getRareMeaning(word);
}

function posLabelFor(item: WordItem): string {
  const rawPos = (item.pos || '').trim();
  const rawMeaning = (item.meaning || '').trim();
  if (!rawPos) return '';
  return rawMeaning.toLowerCase().startsWith(rawPos.toLowerCase()) ? '' : rawPos;
}

function removeSelectedWord(id: number) {
  selectedWords.value = selectedWords.value.filter((item) => item.id !== id);
}

function clearSelectedWords() {
  selectedWords.value = [];
}

function stripMarkdownForSpeech(raw: string): string {
  return String(raw || '')
    .replace(/\*\*/g, '')
    .replace(/\*/g, '')
    .replace(/`+/g, '')
    .replace(/^#+\s*/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function wordWrongCount(id: number): number {
  return store.wrongCountOf(id);
}

function clearCopiedTimer() {
  if (copiedTimer !== null) {
    clearTimeout(copiedTimer);
    copiedTimer = null;
  }
}

function loadHistory() {
  aiRuntime.reloadStoryHistory();
}

function refreshWords() {
  if (!store.loaded) store.init();
  stopAllTts();
  clearSelectedWords();
  const seedWords = props.initialWords && props.initialWords.length > 0
    ? props.initialWords
    : undefined;
  aiRuntime.refreshStoryWords(seedWords);
}

function selectStyle(style: StoryStyle) {
  aiRuntime.setStoryStyle(style);
}

function setEngine(engine: 'cloud' | 'local') {
  if (generating.value) return;
  aiRuntime.setStoryPreferredEngine(engine);
  aiRuntime.storyError = '';
}

function switchTab(tab: 'create' | 'history') {
  if (activeTab.value !== tab) {
    stopAllTts();
    clearSelectedWords();
  }
  activeTab.value = tab;
  if (tab === 'history') loadHistory();
}

function toggleWordDetail(word: WordItem) {
  const idx = selectedWords.value.findIndex((item) => item.id === word.id);
  if (idx >= 0) {
    selectedWords.value.splice(idx, 1);
  } else {
    selectedWords.value.push(word);
  }
}

function stopAllTts() {
  ttsToken += 1;
  speakingWord.value = '';
  readingStoryKey.value = '';
  stop();
}

function playWord(word: string) {
  const clean = String(word || '').trim();
  if (!clean) return;
  const token = ++ttsToken;
  readingStoryKey.value = '';
  speakingWord.value = clean;
  void speak(clean, { lang: 'en', silent: false })
    .catch(() => undefined)
    .finally(() => {
      if (token === ttsToken && speakingWord.value === clean) {
        speakingWord.value = '';
      }
    });
}

function toggleReadStory(rawText: string, key: string) {
  if (readingStoryKey.value === key) {
    stopAllTts();
    return;
  }
  const cleanText = stripMarkdownForSpeech(rawText);
  if (!cleanText) return;
  const token = ++ttsToken;
  speakingWord.value = '';
  readingStoryKey.value = key;
  void speak(cleanText, { lang: 'zh', awaitEnd: true, silent: false })
    .catch(() => undefined)
    .finally(() => {
      if (token === ttsToken && readingStoryKey.value === key) {
        readingStoryKey.value = '';
      }
    });
}

function copyText(text: string, toastTitle: string, isPrompt = false) {
  if (!text) return;
  uni.setClipboardData({
    data: text,
    success: () => {
      if (isPrompt) {
        promptCopied.value = true;
        clearCopiedTimer();
        copiedTimer = setTimeout(() => {
          copiedTimer = null;
          promptCopied.value = false;
        }, 2000);
      }
      uni.showToast({ title: toastTitle, icon: 'success' });
    }
  });
}

function copyExternalPrompt() {
  if (activeWords.value.length === 0) return;
  const prompt = buildStoryPrompt(activeWords.value, selectedStyle.value);
  copyText(prompt.combinedPrompt, 'Prompt 已复制', true);
}

function stopGeneration() {
  aiRuntime.stopStoryGeneration();
}

/** 最小化到悬浮球，后台继续生成绝不中断 */
function minimizeToOrb() {
  stopAllTts();
  clearCopiedTimer();
  promptCopied.value = false;
  aiRuntime.minimizeStoryToOrb();
  emit('close');
}

/** 关闭弹窗，若正在生成中自动保留后台运行 */
function close() {
  stopAllTts();
  clearCopiedTimer();
  promptCopied.value = false;
  aiRuntime.closeStoryModal();
  emit('close');
}

const overlayId = `story-theater-modal-${Math.random().toString(36).slice(2, 8)}`;
useBackOverlay(() => props.open, () => close(), {
  id: overlayId,
  priority: 335,
  scope: 'global'
});
useScrollLock(() => props.open, overlayId);

async function generateStory() {
  if (generating.value || activeWords.value.length === 0 || !hasAnyEngine.value) return;
  stopAllTts();
  clearSelectedWords();
  await aiRuntime.generateStory([...activeWords.value], selectedStyle.value, {
    engine: activeEngine.value
  });
}

function styleLabelOf(style: StoryStyle): string {
  return styleOptions.find((item) => item.value === style)?.label ?? '魔性剧场';
}

function resolveRecordWords(record: StoryRecord): WordItem[] {
  const result: WordItem[] = [];
  const seen = new Set<number>();
  if (Array.isArray(record.wordIds)) {
    for (const id of record.wordIds) {
      const found = getWordById(id);
      if (found && !seen.has(found.id)) {
        seen.add(found.id);
        result.push(found);
      }
    }
  }
  if (result.length === 0 && Array.isArray(record.words)) {
    const byText = new Map<string, WordItem>();
    for (const w of words as WordItem[]) {
      byText.set(w.word.toLowerCase(), w);
    }
    for (const raw of record.words) {
      const found = byText.get(String(raw).toLowerCase());
      if (found && !seen.has(found.id)) {
        seen.add(found.id);
        result.push(found);
      }
    }
  }
  return result;
}

function recordWordCount(record: StoryRecord): number {
  if (Array.isArray(record.wordIds) && record.wordIds.length > 0) return record.wordIds.length;
  if (Array.isArray(record.words) && record.words.length > 0) return record.words.length;
  return 0;
}

function segmentsForRecord(record: StoryRecord) {
  return parseStorySegments(record.content, resolveRecordWords(record));
}

function toggleHistoryExpand(id: string) {
  stopAllTts();
  clearSelectedWords();
  expandedHistoryId.value = expandedHistoryId.value === id ? '' : id;
}

function removeHistory(id: string) {
  if (readingStoryKey.value === id) stopAllTts();
  aiRuntime.deleteStory(id);
  if (expandedHistoryId.value === id) {
    clearSelectedWords();
    expandedHistoryId.value = '';
  }
  uni.showToast({ title: '已删除', icon: 'none' });
}

function previewText(content: string): string {
  const flat = String(content || '').replace(/\s+/g, ' ').trim();
  return flat.length > 56 ? `${flat.slice(0, 56)}…` : flat;
}

function formatHistoryTime(ts: number): string {
  if (!Number.isFinite(ts) || ts <= 0) return '';
  const d = new Date(ts);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${mm}-${dd} ${hh}:${mi}`;
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      if (!store.loaded) store.init();
      lab.init();
      aiRuntime.initFromLab();
      aiRuntime.markStoryRead();
      aiRuntime.storyOpen = true;
      aiRuntime.storyMinimized = false;
      activeTab.value = 'create';
      clearSelectedWords();
      promptCopied.value = false;
      loadHistory();
      if (aiRuntime.storyWordPool.length === 0 || (props.initialWords && props.initialWords.length > 0)) {
        refreshWords();
      }
    } else {
      // 仅停止朗读，绝不中断后台小剧场生成
      stopAllTts();
      clearCopiedTimer();
      promptCopied.value = false;
    }
  },
  { immediate: true }
);

onBeforeUnmount(() => {
  clearCopiedTimer();
  stopAllTts();
});
</script>

<style scoped>
/* z-index: 335，高于 DailyReportModal(330)，严格低于 ConfirmDialog(999) */
.story-theater-mask {
  position: fixed;
  inset: 0;
  z-index: 335;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: calc(30rpx + max(var(--inset-top, 0px), env(safe-area-inset-top, 0px)))
    24rpx
    calc(36rpx + max(var(--inset-bottom, 0px), env(safe-area-inset-bottom, 0px)));
  background: var(--dialog-mask);
  -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-sat));
  backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-sat));
  animation: st-mask-in 180ms ease both;
  will-change: opacity;
}

@keyframes st-mask-in {
  from { opacity: 0; }
  to { opacity: 1; }
}

.story-theater-card {
  position: relative;
  width: 100%;
  max-width: 680rpx;
  max-height: 86vh;
  display: flex;
  flex-direction: column;
  padding: 30rpx 24rpx 24rpx;
  border-radius: 32rpx;
  border: 1rpx solid var(--line);
  overflow: hidden;
  background:
    linear-gradient(158deg, var(--surface-strong), var(--surface) 74%) padding-box,
    linear-gradient(140deg, var(--glass-sheen), rgba(255, 255, 255, 0.06) 46%, var(--glass-refract)) border-box;
  -webkit-backdrop-filter: blur(var(--glass-blur-strong)) saturate(var(--glass-sat)) brightness(var(--glass-bright));
  backdrop-filter: blur(var(--glass-blur-strong)) saturate(var(--glass-sat)) brightness(var(--glass-bright));
  box-shadow: 0 32rpx 68rpx -28rpx var(--shadow-dark), inset 0 2rpx 0 var(--glass-sheen);
  animation: st-card-in 240ms cubic-bezier(0.22, 1, 0.32, 1) both;
  will-change: transform, opacity;
}

@keyframes st-card-in {
  from {
    opacity: 0;
    transform: translate3d(0, 26rpx, 0) scale(0.95);
  }
  to {
    opacity: 1;
    transform: translate3d(0, 0, 0) scale(1);
  }
}

.st-glow-bar {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 8rpx;
  background: var(--accent-track);
  opacity: 0.92;
  pointer-events: none;
}

.st-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12rpx;
}

.st-title-wrap {
  flex: 1;
  min-width: 0;
}

.st-title {
  color: var(--text);
  font-size: 34rpx;
  font-weight: 780;
  letter-spacing: 0.4rpx;
  line-height: 1.25;
}

.st-subtitle {
  display: block;
  margin-top: 6rpx;
  color: var(--text-secondary);
  font-size: 21rpx;
  line-height: 1.35;
}

.st-head-actions {
  display: flex;
  align-items: center;
  gap: 10rpx;
  flex: 0 0 auto;
}

.st-mode-tabs {
  display: flex;
  padding: 4rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  gap: 2rpx;
}

.st-mode-tab {
  margin: 0;
  padding: 7rpx 16rpx;
  border: 0;
  border-radius: 999rpx;
  background: transparent;
  color: var(--text-secondary);
  line-height: 1.25;
  transition: transform 120ms ease, opacity 120ms ease;
}
.st-mode-tab::after { border: 0; }
.st-mode-tab:active { transform: scale(0.95); }
.st-mode-tab.on {
  background: var(--accent-gradient);
  color: var(--accent-contrast);
}
.st-mode-tab-text {
  font-size: 21rpx;
  font-weight: 700;
  white-space: nowrap;
}

.st-min-btn {
  flex: 0 0 auto;
  width: 56rpx;
  height: 56rpx;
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
.st-min-btn::after { border: 0; }
.st-min-btn:active { transform: scale(0.92); }
.st-min-line {
  width: 20rpx;
  height: 3rpx;
  border-radius: 999rpx;
  background: currentColor;
  display: block;
}

.st-close-btn {
  flex: 0 0 auto;
  width: 56rpx;
  height: 56rpx;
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
.st-close-btn:active { transform: scale(0.92); }

.st-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior-y: contain;
  -webkit-overflow-scrolling: touch;
  margin-top: 20rpx;
  display: flex;
  flex-direction: column;
  gap: 16rpx;
  padding-bottom: 6rpx;
}

.st-section {
  display: flex;
  flex-direction: column;
  gap: 10rpx;
}

.st-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
  padding: 0 4rpx;
}

.st-section-label {
  color: var(--text);
  font-size: 23rpx;
  font-weight: 720;
}

.st-section-hint {
  color: var(--text-secondary);
  font-size: 20rpx;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.st-style-row {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10rpx;
}

.st-style-pill {
  margin: 0;
  padding: 13rpx 6rpx;
  border-radius: 18rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 120ms ease, opacity 120ms ease;
}
.st-style-pill::after { border: 0; }
.st-style-pill:active { transform: scale(0.95); }
.st-style-pill.on {
  background: rgba(var(--accent-rgb), 0.16);
  border-color: rgba(var(--accent-rgb), 0.45);
  color: var(--accent-ink);
}
.st-style-pill-text {
  font-size: 22rpx;
  font-weight: 700;
  white-space: nowrap;
}

.st-swap-btn {
  display: inline-flex;
  align-items: center;
  gap: 6rpx;
  margin: 0;
  padding: 6rpx 14rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--accent-ink);
  transition: transform 120ms ease, opacity 120ms ease;
}
.st-swap-btn::after { border: 0; }
.st-swap-btn:active { transform: scale(0.95); }
.st-swap-btn[disabled] { opacity: 0.48; }
.st-swap-text {
  font-size: 20rpx;
  font-weight: 680;
}

.st-words-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 10rpx;
}

.st-target-chip {
  display: inline-flex;
  align-items: center;
  gap: 6rpx;
  margin: 0;
  padding: 8rpx 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.24);
  background: rgba(var(--accent-rgb), 0.09);
  color: var(--text);
  transition: transform 120ms ease, opacity 120ms ease;
}
.st-target-chip::after { border: 0; }
.st-target-chip:active { transform: scale(0.94); }
.st-target-chip.is-selected {
  background: var(--accent-gradient);
  border-color: transparent;
  color: var(--accent-contrast);
}
.st-target-word {
  font-size: 24rpx;
  font-weight: 680;
}
.st-target-badge {
  min-width: 28rpx;
  padding: 0 6rpx;
  border-radius: 999rpx;
  background: rgba(215, 76, 100, 0.16);
  color: var(--danger);
  font-size: 18rpx;
  font-weight: 760;
  text-align: center;
  line-height: 28rpx;
}
.st-target-chip.is-selected .st-target-badge {
  background: rgba(255, 255, 255, 0.26);
  color: inherit;
}

.st-empty-words {
  padding: 20rpx;
  border-radius: 18rpx;
  border: 1rpx dashed var(--line);
  background: var(--surface-soft);
  text-align: center;
}
.st-empty-words-text {
  color: var(--text-secondary);
  font-size: 22rpx;
}

.st-engine-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
  padding: 12rpx 16rpx;
  border-radius: 18rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
}
.st-engine-info {
  display: flex;
  align-items: center;
  gap: 8rpx;
  color: var(--success);
}
.st-engine-text {
  font-size: 21rpx;
  font-weight: 650;
}
.st-engine-toggle {
  display: flex;
  gap: 4rpx;
  padding: 3rpx;
  border-radius: 999rpx;
  background: var(--surface);
  border: 1rpx solid var(--line);
}
.st-engine-pill {
  margin: 0;
  padding: 4rpx 14rpx;
  border: 0;
  border-radius: 999rpx;
  background: transparent;
  color: var(--text-secondary);
  font-size: 20rpx;
  font-weight: 680;
  line-height: 1.3;
}
.st-engine-pill::after { border: 0; }
.st-engine-pill.on {
  background: var(--accent-gradient);
  color: var(--accent-contrast);
}

.st-fallback-card {
  display: flex;
  flex-direction: column;
  gap: 16rpx;
  padding: 20rpx;
  border-radius: 22rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.30);
  background: linear-gradient(135deg, rgba(var(--accent-rgb), 0.12), rgba(var(--accent-2-rgb), 0.08));
}
.st-fallback-head {
  display: flex;
  align-items: flex-start;
  gap: 14rpx;
}
.st-fallback-icon {
  flex: 0 0 auto;
  width: 52rpx;
  height: 52rpx;
  border-radius: 16rpx;
  background: rgba(var(--accent-rgb), 0.16);
  color: var(--accent-ink);
  display: flex;
  align-items: center;
  justify-content: center;
}
.st-fallback-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6rpx;
}
.st-fallback-title {
  color: var(--text);
  font-size: 25rpx;
  font-weight: 740;
}
.st-fallback-desc {
  color: var(--text-secondary);
  font-size: 22rpx;
  line-height: 1.5;
}
.st-copy-prompt-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10rpx;
  min-height: 82rpx;
  margin: 0;
  padding: 0 22rpx;
  border: 0;
  border-radius: 20rpx;
  background: var(--accent-gradient);
  color: var(--accent-contrast);
  box-shadow: 6rpx 10rpx 22rpx var(--glow), inset 0 1rpx 0 rgba(255, 255, 255, 0.30);
  transition: transform 120ms ease, opacity 120ms ease;
}
.st-copy-prompt-btn::after { border: 0; }
.st-copy-prompt-btn:active { transform: scale(0.97); }
.st-copy-prompt-btn[disabled] { opacity: 0.45; }
.st-copy-prompt-text {
  font-size: 25rpx;
  font-weight: 740;
}
.st-svg-icon {
  display: block;
  flex: 0 0 auto;
}

.st-error-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
  padding: 14rpx 18rpx;
  border-radius: 18rpx;
  border: 1rpx solid rgba(215, 76, 100, 0.34);
  background: rgba(215, 76, 100, 0.10);
}
.st-error-text {
  flex: 1;
  min-width: 0;
  color: var(--danger);
  font-size: 22rpx;
  line-height: 1.45;
}
.st-error-copy {
  flex: 0 0 auto;
  margin: 0;
  padding: 8rpx 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(215, 76, 100, 0.38);
  background: var(--surface);
  color: var(--danger);
  font-size: 20rpx;
  font-weight: 700;
}
.st-error-copy::after { border: 0; }

.st-story-box {
  padding: 20rpx;
  border-radius: 22rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  display: flex;
  flex-direction: column;
  gap: 14rpx;
}
.st-story-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
}
.st-story-badge {
  padding: 4rpx 14rpx;
  border-radius: 999rpx;
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
  font-size: 20rpx;
  font-weight: 720;
}
.st-streaming-tag {
  color: var(--accent-ink);
  font-size: 20rpx;
  font-weight: 660;
  animation: st-pulse 1.1s ease-in-out infinite;
}
.st-story-head-actions {
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
  flex-wrap: wrap;
}
.st-story-mini-btn {
  display: inline-flex;
  align-items: center;
  gap: 6rpx;
  margin: 0;
  padding: 6rpx 14rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text-secondary);
  font-size: 20rpx;
  font-weight: 650;
  line-height: 1.25;
}
.st-story-mini-btn.is-fav {
  border-color: rgba(245, 166, 35, 0.55);
  background: rgba(245, 166, 35, 0.14);
  color: #b77505;
}
.st-story-mini-btn::after { border: 0; }
.st-story-mini-btn:active { transform: scale(0.95); }
.st-story-mini-btn.is-active {
  background: var(--accent-gradient);
  border-color: transparent;
  color: var(--accent-contrast);
}

.st-thinking {
  display: flex;
  align-items: center;
  gap: 8rpx;
  padding: 12rpx 0;
}
.st-thinking-text {
  color: var(--text-secondary);
  font-size: 24rpx;
}
.st-dot {
  width: 10rpx;
  height: 10rpx;
  border-radius: 50%;
  background: var(--accent-ink);
  opacity: 0.35;
  animation: st-dot-blink 1.2s ease-in-out infinite;
}
.st-dot-2 { animation-delay: 0.2s; }
.st-dot-3 { animation-delay: 0.4s; }

@keyframes st-dot-blink {
  0%, 100% { opacity: 0.25; transform: scale(0.85); }
  50% { opacity: 1; transform: scale(1.1); }
}

.st-story-body {
  color: var(--text);
  font-size: 26rpx;
  line-height: 1.85;
  word-break: break-word;
  white-space: pre-wrap;
}
.st-inline-text {
  color: var(--text);
  font-size: 26rpx;
  line-height: 1.85;
}
.st-inline-word {
  display: inline-flex;
  align-items: center;
  margin: 0 4rpx;
  padding: 1rpx 12rpx;
  border-radius: 12rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.34);
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
  font-size: 25rpx;
  font-weight: 740;
  line-height: 1.5;
  vertical-align: baseline;
  transition: background 110ms ease, color 110ms ease, border-color 110ms ease;
}
.st-inline-word::after { border: 0; }
.st-inline-word:active { transform: scale(0.94); }
.st-inline-word.is-active {
  background: var(--accent-gradient);
  border-color: rgba(var(--accent-rgb), 0.72);
  color: var(--accent-contrast);
  box-shadow: inset 0 0 0 1rpx rgba(255, 255, 255, 0.24);
}

.st-cursor {
  display: inline-block;
  margin-left: 4rpx;
  color: var(--accent-ink);
  animation: st-pulse 0.85s ease-in-out infinite;
}

@keyframes st-pulse {
  0%, 100% { opacity: 0.28; }
  50% { opacity: 1; }
}

.st-detail-panel {
  display: flex;
  flex-direction: column;
  gap: 10rpx;
}
.st-detail-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 4rpx;
}
.st-detail-bar-text {
  color: var(--text-secondary);
  font-size: 20rpx;
  font-weight: 660;
}
.st-detail-clear-btn {
  margin: 0;
  padding: 4rpx 14rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--accent-ink);
  font-size: 20rpx;
  font-weight: 680;
  line-height: 1.3;
}
.st-detail-clear-btn::after { border: 0; }
.st-detail-clear-btn:active { transform: scale(0.95); }
.st-detail-stack {
  display: flex;
  flex-direction: column;
  gap: 10rpx;
  max-height: 38vh;
  overflow-y: auto;
  overscroll-behavior-y: contain;
  -webkit-overflow-scrolling: touch;
}
.st-detail-card {
  padding: 18rpx;
  border-radius: 20rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.28);
  background: var(--surface);
  display: flex;
  flex-direction: column;
  gap: 12rpx;
  animation: st-detail-in 180ms cubic-bezier(0.22, 1, 0.32, 1) both;
}

@keyframes st-detail-in {
  from { opacity: 0; transform: translate3d(0, 10rpx, 0); }
  to { opacity: 1; transform: translate3d(0, 0, 0); }
}

.st-detail-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12rpx;
}
.st-detail-title-wrap {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6rpx;
}
.st-detail-word-line {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8rpx 10rpx;
}
.st-detail-word {
  color: var(--text);
  font-size: 32rpx;
  font-weight: 760;
  line-height: 1.2;
}
.st-detail-phonetic {
  color: var(--text-secondary);
  font-size: 21rpx;
}
.st-wrong-pill {
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  font-size: 18rpx;
  font-weight: 720;
  border: 1rpx solid rgba(215, 76, 100, 0.30);
  background: rgba(215, 76, 100, 0.12);
  color: var(--danger);
}
.st-wrong-pill.is-habitual {
  border-color: rgba(234, 88, 12, 0.38);
  background: rgba(234, 88, 12, 0.12);
  color: #c2410c;
}
.st-wrong-pill.is-nemesis {
  border-color: rgba(215, 76, 100, 0.48);
  background: rgba(215, 76, 100, 0.18);
  color: var(--danger);
}

.st-detail-meaning-line {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 8rpx;
}
.st-detail-pos {
  padding: 0 8rpx;
  border-radius: 7rpx;
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
  font-size: 19rpx;
  font-weight: 700;
}
.st-detail-meaning {
  color: var(--text);
  font-size: 24rpx;
  line-height: 1.45;
}

.st-detail-btns {
  display: flex;
  align-items: center;
  gap: 8rpx;
  flex: 0 0 auto;
}
.st-speak-btn {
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
.st-speak-btn::after { border: 0; }
.st-speak-btn:active { transform: scale(0.92); }
.st-speak-btn.is-speaking {
  background: var(--accent-gradient);
  border-color: transparent;
  color: var(--accent-contrast);
}
.st-detail-close {
  width: 44rpx;
  height: 44rpx;
  margin: 0;
  padding: 0;
  border-radius: 14rpx;
  border: 1rpx solid var(--line);
  background: transparent;
  color: var(--text-secondary);
  display: flex;
  align-items: center;
  justify-content: center;
}
.st-detail-close::after { border: 0; }

.st-rare-note {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 8rpx;
  padding: 10rpx 14rpx;
  border-radius: 14rpx;
  border: 1rpx solid rgba(183, 120, 34, 0.30);
  background: rgba(183, 120, 34, 0.10);
}
.st-rare-badge {
  padding: 1rpx 8rpx;
  border-radius: 7rpx;
  background: rgba(183, 120, 34, 0.20);
  color: var(--warning);
  font-size: 18rpx;
  font-weight: 760;
}
.st-rare-text {
  flex: 1;
  min-width: 0;
  color: var(--text);
  font-size: 21rpx;
  line-height: 1.45;
}

.st-history-empty {
  padding: 46rpx 24rpx;
  border-radius: 22rpx;
  border: 1rpx dashed var(--line);
  background: var(--surface-soft);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10rpx;
  text-align: center;
}
.st-history-empty-icon {
  width: 68rpx;
  height: 68rpx;
  border-radius: 22rpx;
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-ink);
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 6rpx;
}
.st-history-empty-title {
  color: var(--text);
  font-size: 27rpx;
  font-weight: 740;
}
.st-history-empty-sub {
  color: var(--text-secondary);
  font-size: 22rpx;
}
.st-go-create-btn {
  margin: 14rpx 0 0;
  padding: 12rpx 34rpx;
  border: 0;
  border-radius: 999rpx;
  background: var(--accent-gradient);
  color: var(--accent-contrast);
}
.st-go-create-btn::after { border: 0; }
.st-go-create-text {
  font-size: 24rpx;
  font-weight: 720;
}

.st-history-list {
  display: flex;
  flex-direction: column;
  gap: 12rpx;
}
.st-history-card {
  border-radius: 20rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  padding: 16rpx 18rpx;
  display: flex;
  flex-direction: column;
  gap: 12rpx;
}
.st-history-card.is-expanded {
  border-color: rgba(var(--accent-rgb), 0.34);
}
.st-history-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12rpx;
}
.st-history-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 8rpx;
}
.st-history-tags {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8rpx;
}
.st-history-style {
  padding: 2rpx 12rpx;
  border-radius: 999rpx;
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
  font-size: 20rpx;
  font-weight: 720;
}
.st-history-count {
  color: var(--text-secondary);
  font-size: 20rpx;
  font-weight: 650;
}
.st-history-date {
  color: var(--text-secondary);
  font-size: 20rpx;
  font-variant-numeric: tabular-nums;
}
.st-history-preview {
  color: var(--text-secondary);
  font-size: 23rpx;
  line-height: 1.5;
  word-break: break-word;
}
.st-history-del {
  flex: 0 0 auto;
  width: 50rpx;
  height: 50rpx;
  margin: 0;
  padding: 0;
  border-radius: 14rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text-secondary);
  display: flex;
  align-items: center;
  justify-content: center;
}
.st-history-del::after { border: 0; }
.st-history-del:active { transform: scale(0.92); color: var(--danger); }

.st-history-body {
  border-top: 1rpx solid var(--line);
  padding-top: 12rpx;
  display: flex;
  flex-direction: column;
  gap: 10rpx;
}
.st-history-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8rpx;
  flex-wrap: wrap;
}

.st-actions {
  display: flex;
  align-items: stretch;
  gap: 12rpx;
  margin-top: 18rpx;
}
.st-btn {
  flex: 1;
  min-height: 84rpx;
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
.st-btn::after { border: 0; }
.st-btn:active { transform: scale(0.97); }
.st-btn[disabled] { opacity: 0.45; }
.st-btn.is-secondary {
  flex: 0 0 auto;
  min-width: 190rpx;
  background: var(--surface-soft);
  border-color: var(--line);
  color: var(--text);
}
.st-btn.is-primary {
  background: var(--accent-gradient);
  color: var(--accent-contrast);
  box-shadow: 6rpx 10rpx 22rpx var(--glow), inset 0 1rpx 0 rgba(255, 255, 255, 0.30);
}
.st-btn.is-danger {
  background: rgba(215, 76, 100, 0.14);
  border-color: rgba(215, 76, 100, 0.40);
  color: var(--danger);
}
.st-btn-text {
  font-size: 26rpx;
  font-weight: 730;
}

@media (prefers-reduced-motion: reduce) {
  .story-theater-mask,
  .story-theater-card,
  .st-detail-card,
  .st-streaming-tag,
  .st-cursor,
  .st-dot,
  .st-btn,
  .st-close-btn,
  .st-speak-btn,
  .st-inline-word,
  .st-style-pill,
  .st-target-chip,
  .st-mode-tab {
    animation: none;
    transition: none;
  }
}
</style>

<style>
html.is-wide .story-theater-card {
  max-width: 820rpx;
}
html[data-theme="dark"] .st-rare-note,
html.has-photo.photo-dark .st-rare-note {
  border-color: rgba(245, 158, 11, 0.42);
  background: rgba(120, 53, 15, 0.38);
}
html[data-theme="dark"] .st-rare-badge,
html.has-photo.photo-dark .st-rare-badge {
  background: rgba(245, 158, 11, 0.24);
  color: #fde68a;
}
html[data-theme="dark"] .st-wrong-pill.is-habitual,
html.has-photo.photo-dark .st-wrong-pill.is-habitual {
  color: #fd9b59;
  background: rgba(249, 115, 22, 0.22);
  border-color: rgba(249, 115, 22, 0.46);
}
html[data-theme="dark"] .st-wrong-pill.is-nemesis,
html.has-photo.photo-dark .st-wrong-pill.is-nemesis {
  color: #ff8ea1;
  background: rgba(239, 83, 111, 0.24);
  border-color: rgba(255, 112, 136, 0.50);
}
html[data-theme="dark"] .st-error-bar,
html.has-photo.photo-dark .st-error-bar {
  background: rgba(255, 130, 149, 0.14);
  border-color: rgba(255, 130, 149, 0.36);
}
html.glass-liquid .story-theater-card {
  border-color: var(--glass-edge);
}
html.glass-off .story-theater-card {
  background: var(--dialog-fill);
  border-color: var(--line);
}
html[data-theme="dark"] .story-theater-card .st-story-mini-btn.is-fav,
html.has-photo.photo-dark .story-theater-card .st-story-mini-btn.is-fav {
  border-color: rgba(245, 189, 86, 0.55);
  background: rgba(245, 189, 86, 0.20);
  color: #fcd88f;
}
</style>
