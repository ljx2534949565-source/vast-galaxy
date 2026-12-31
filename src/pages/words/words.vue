<template>
  <view class="page words-page">
    <view class="page-content">
      <view class="top-bar">
        <BackButton :size="25" @click="goBack" />
        <view class="words-heading">
          <view class="top-title">看单词</view>
          <view class="top-subtitle">{{ headerSubtitle }}</view>
        </view>
        <view class="words-top-actions">
          <button
            class="fav-link-button"
            aria-label="打开收藏夹与 AI 助记本"
            @click="openFavoritesPage"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
            </svg>
            <text>收藏夹</text>
          </button>
          <button
            class="radio-link-button"
            aria-label="打开听词电台磨耳朵"
            @click="openRadio"
          >
            <AppIcon name="music" :size="15" />
            <text>磨耳朵</text>
          </button>
          <button
            v-if="!isSearching && learnTab === 'unlearned' && view === 'list'"
            class="shuffle-button"
            :class="{ on: shuffled }"
            :aria-label="shuffled ? '切回按顺序排列' : '随机打乱顺序'"
            @click="toggleShuffle"
          >
            <AppIcon name="shuffle" :size="15" />
            <text>{{ shuffled ? '随机中' : '乱序' }}</text>
          </button>
        </view>
      </view>

      <!-- 顶部主切换胶囊：未学会（默认） / 已学会 -->
      <view v-if="!isSearching" class="learn-tabs" role="tablist" aria-label="学习状态切换">
        <button
          class="learn-tab"
          :class="{ on: learnTab === 'unlearned' }"
          role="tab"
          :aria-selected="learnTab === 'unlearned'"
          @click="setLearnTab('unlearned')"
        >
          <text class="learn-tab-label">未学会</text>
          <text class="learn-tab-count serif">{{ unlearnedCount }}</text>
        </button>
        <button
          class="learn-tab is-known"
          :class="{ on: learnTab === 'known' }"
          role="tab"
          :aria-selected="learnTab === 'known'"
          @click="setLearnTab('known')"
        >
          <text class="learn-tab-label">已学会</text>
          <text class="learn-tab-count serif">{{ knownCount }}</text>
        </button>
      </view>

      <!-- 跨单元全局搜索框（支持英文前缀/子串或中文释义） -->
      <view class="search-bar glass-card">
        <view class="search-icon" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.8-3.8" />
          </svg>
        </view>
        <input
          v-model="searchQuery"
          class="search-input"
          type="text"
          confirm-type="search"
          :placeholder="`搜索英文或中文释义（全库 ${allSearchableWords.length} 词）`"
          aria-label="跨单元全局搜索单词"
        />
        <button
          v-if="searchQuery"
          class="search-clear"
          aria-label="清空搜索"
          @click="clearSearch"
        >
          <AppIcon name="close" :size="14" />
        </button>
      </view>

      <!-- 全局搜索结果视图 -->
      <view v-if="isSearching" class="word-browser search-browser">
        <view class="search-status glass-card">
          <view class="search-status-copy">
            <text class="search-status-title">全库匹配 {{ searchResults.length }} 词</text>
            <text class="search-status-sub">
              {{ maskMode !== 'none' ? '轻点词行临时揭晓，再点恢复遮挡' : `跨全部 ${allSearchableWords.length} 词实时匹配 · 按相关度排序` }}
            </text>
          </view>
          <button class="search-exit-btn" @click="clearSearch">返回词表</button>
        </view>

        <view class="words-controls search-controls">
          <view class="mask-pills" role="group" aria-label="遮挡自测模式">
            <button
              v-for="opt in MASK_MODE_OPTIONS"
              :key="opt.value"
              class="control-pill mask-pill"
              :class="{ on: maskMode === opt.value }"
              :aria-pressed="maskMode === opt.value"
              @click="setMaskMode(opt.value)"
            >
              {{ opt.label }}
            </button>
          </view>
        </view>

        <view class="word-sheet">
          <WordRowItem
            v-for="(row, index) in searchRows"
            :key="row.word.id"
            :row="row"
            :index="index"
            :mask-mode="maskMode"
            :is-revealed="isRowRevealed(row.word.id)"
            :is-expanded="expandedRareId === row.word.id"
            :show-loc-badge="true"
            :show-known-tag="true"
            :show-rare="true"
            :show-note-feature="true"
            :show-note-add-button="true"
            tier-switch-mode="short"
            unmark-label="↺ 移回"
            :is-favorite="store.isWordFavorite(row.word.id)"
            :favorite-note="favoriteNoteOf(row.word.id)"
            :is-editing-note="editingNoteWordId === row.word.id"
            :note-draft="noteDraft"
            @row-tap="onRowTap"
            @rare-tap="onRareLineTap"
            @toggle-favorite="toggleFavorite"
            @play-word="playWord"
            @mark-known="markKnown"
            @unmark-known="unmarkKnown"
            @toggle-custom-tier="toggleCustomTier"
            @open-ai="openAiHelper"
            @open-note="openNoteEditor"
            @save-note="saveNote"
            @cancel-note="cancelNoteEditor"
            @update:note-draft="(v) => (noteDraft = v)"
          />
          <view v-if="!searchRows.length" class="row-empty">全库未找到与「{{ trimmedQuery }}」匹配的单词</view>
        </view>
        <view class="footer-note">清空搜索框即可无缝回到原 Unit / Lesson 视图</view>
      </view>

      <!-- 已学会单词专属视图 -->
      <KnownWordsView
        v-else-if="learnTab === 'known'"
        :known-count="knownCount"
        :known-custom-count="knownCustomCount"
        :known-query="knownQuery"
        :known-unit-filter="knownUnitFilter"
        :units="units"
        :known-rows="knownRows"
        :expanded-rare-id="expandedRareId"
        :highlighted-word-id="highlightedWordId"
        :known-count-by-unit="knownCountByUnit"
        :is-favorite="store.isWordFavorite"
        @update:known-query="(v) => (knownQuery = v)"
        @update:known-unit-filter="(v) => (knownUnitFilter = v)"
        @open-favorites="openFavoritesPage"
        @go-unlearned="setLearnTab('unlearned')"
        @toggle-rare="toggleRareDetail"
        @toggle-favorite="toggleFavorite"
        @play-word="playWord"
        @unmark-known="unmarkKnown"
        @open-ai="openAiHelper"
      />

      <!-- 从首页进入先选范围；只保留 Lesson 粒度，一次查看一课 -->
      <WordScopePicker
        v-else-if="view === 'scope'"
        :units="units"
        :lesson="lesson"
        :pool-count="pool.length"
        :lesson-status="store.lessonStatus"
        @select-lesson="selectLesson"
        @open-words="openWords"
      />

      <!-- 扩展生词库专属视图（支持全部/扩展词/超纲词筛选与一键手动切换分类） -->
      <CustomWordsView
        v-else-if="view === 'custom'"
        :custom-words-count="store.customWordsCount"
        :extended-words-count="store.extendedWordsCount"
        :beyond-words-count="store.beyondWordsCount"
        :custom-tier-filter="customTierFilter"
        :mask-mode="maskMode"
        :custom-rows="customRows"
        :highlighted-word-id="highlightedWordId"
        :editing-note-word-id="editingNoteWordId"
        :note-draft="noteDraft"
        :is-row-revealed="isRowRevealed"
        :is-favorite="store.isWordFavorite"
        :favorite-note-of="favoriteNoteOf"
        @update:custom-tier-filter="(v) => (customTierFilter = v)"
        @update:note-draft="(v) => (noteDraft = v)"
        @set-mask-mode="setMaskMode"
        @start-practice="startCustomPractice"
        @open-radio="openCustomRadio"
        @back-to-scope="backToScope"
        @row-tap="onRowTap"
        @toggle-favorite="toggleFavorite"
        @play-word="playWord"
        @mark-known="markKnown"
        @unmark-known="unmarkKnown"
        @toggle-custom-tier="toggleCustomTier"
        @delete-custom="confirmDeleteCustomWord"
        @open-ai="openAiHelper"
        @open-note="openNoteEditor"
        @save-note="saveNote"
        @cancel-note="cancelNoteEditor"
      />

      <!-- 单课 / 收藏词表浏览视图 -->
      <view v-else class="word-browser">
        <scroll-view scroll-x class="unit-scroll" :show-scrollbar="false">
          <view class="unit-list">
            <button v-for="unit in units" :key="unit" class="unit-chip" :class="{ active: unit === activeUnit }" @click="selectUnit(unit)">Unit {{ unit }}</button>
          </view>
        </scroll-view>

        <scroll-view scroll-x class="unit-scroll lesson-scroll" :show-scrollbar="false">
          <view class="unit-list">
            <button
              v-for="item in lessons"
              :key="item"
              class="unit-chip lesson-chip"
              :class="{ active: item === lesson, done: !!store.scopeTimes[`lesson:${item}`] }"
              @click="selectLesson(item)"
            >
              Lesson {{ item }}
              <text class="chip-left">{{ store.lessonStatus(item).left }}</text>
            </button>
          </view>
        </scroll-view>

        <view class="words-summary glass-card fade-up">
          <view class="summary-copy-wrap">
            <view class="summary-title">{{ onlyFavorite ? '收藏单词 · 跨课汇总' : '先看一遍，再去做题' }}</view>
            <view class="summary-copy">
              {{ onlyFavorite
                ? `当前共收藏 ${displayRows.length} 个词（${sortLabel}）；点星标取消收藏，点笔记可编辑助记。`
                : `未学会 ${displayRows.length} / 本课共 ${pool.length} 词（已会 ${lessonKnownCount} 词 · ${sortLabel}${filterSuffix}）；点「✓ 已会」可收拢熟词。`
              }}
            </view>
          </view>
          <view class="summary-side">
            <view class="summary-order" :class="{ on: sortMode !== 'order' }">{{ sortShortLabel }}</view>
            <button class="summary-rare-link" @click="startRarePractice">僻义攻坚 {{ rareCount }} 词</button>
          </view>
        </view>

        <view class="words-controls">
          <view class="sort-pills">
            <button
              class="control-pill"
              :class="{ on: sortMode === 'order' }"
              :aria-pressed="sortMode === 'order'"
              @click="setSortMode('order')"
            >
              顺序
            </button>
            <button
              class="control-pill"
              :class="{ on: sortMode === 'shuffle' }"
              :aria-pressed="sortMode === 'shuffle'"
              @click="setSortMode('shuffle')"
            >
              乱序
            </button>
            <button
              class="control-pill"
              :class="{ on: sortMode === 'wrong' }"
              :aria-pressed="sortMode === 'wrong'"
              @click="setSortMode('wrong')"
            >
              按错次
            </button>
          </view>
          <view class="filter-pills">
            <button
              class="control-pill filter-pill is-wrong"
              :class="{ on: onlyWrong }"
              :aria-pressed="onlyWrong"
              @click="toggleOnlyWrong"
            >
              只看曾错词
            </button>
            <button
              class="control-pill filter-pill is-rare"
              :class="{ on: onlyRare }"
              :aria-pressed="onlyRare"
              @click="toggleOnlyRare"
            >
              只看僻义词
            </button>
            <button
              class="control-pill filter-pill is-fav"
              :class="{ on: onlyFavorite }"
              :aria-pressed="onlyFavorite"
              @click="toggleOnlyFavorite"
            >
              <text>收藏单词</text>
              <text class="fav-pill-count serif">{{ favoriteCount }}</text>
            </button>
          </view>
          <view class="mask-pills" role="group" aria-label="遮挡自测模式">
            <button
              v-for="opt in MASK_MODE_OPTIONS"
              :key="opt.value"
              class="control-pill mask-pill"
              :class="{ on: maskMode === opt.value }"
              :aria-pressed="maskMode === opt.value"
              @click="setMaskMode(opt.value)"
            >
              {{ opt.label }}
            </button>
          </view>
        </view>

        <view class="word-sheet fade-up">
          <WordRowItem
            v-for="(row, index) in displayRows"
            :key="row.word.id"
            :row="row"
            :index="index"
            :row-id="`word-row-${row.word.id}`"
            :mask-mode="maskMode"
            :is-revealed="isRowRevealed(row.word.id)"
            :is-expanded="expandedRareId === row.word.id"
            :is-highlighted="highlightedWordId === row.word.id"
            :show-loc-badge="onlyFavorite || isCustomWord(row.word)"
            :show-known-tag="onlyFavorite"
            :show-rare="true"
            :show-note-feature="true"
            :show-note-add-button="true"
            unmark-label="↺ 移回"
            :is-favorite="store.isWordFavorite(row.word.id)"
            :favorite-note="favoriteNoteOf(row.word.id)"
            :is-editing-note="editingNoteWordId === row.word.id"
            :note-draft="noteDraft"
            @row-tap="onRowTap"
            @rare-tap="onRareLineTap"
            @toggle-favorite="toggleFavorite"
            @play-word="playWord"
            @mark-known="markKnown"
            @unmark-known="unmarkKnown"
            @open-ai="openAiHelper"
            @open-note="openNoteEditor"
            @save-note="saveNote"
            @cancel-note="cancelNoteEditor"
            @update:note-draft="(v) => (noteDraft = v)"
          />
          <view v-if="!displayRows.length" class="row-empty">{{ emptyText }}</view>
        </view>

        <view class="footer-note fade-up">支持按顺序 / 乱序 / 错次浏览；退出再进来会恢复默认顺序</view>
      </view>
    </view>

    <WordAiHelperModal
      :open="aiHelperOpen"
      :word="aiWord"
      @close="aiHelperOpen = false"
    />
  </view>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { onLoad, onShow, onUnload } from '@dcloudio/uni-app';
import AppIcon from '@/components/AppIcon.vue';
import BackButton from '@/components/ui/BackButton.vue';
import WordAiHelperModal from '@/components/WordAiHelperModal.vue';
import CustomWordsView from '@/components/words/CustomWordsView.vue';
import KnownWordsView from '@/components/words/KnownWordsView.vue';
import WordRowItem from '@/components/words/WordRowItem.vue';
import WordScopePicker from '@/components/words/WordScopePicker.vue';
import type { WordRowView, WordsLearnTab, WordsSortMode } from '@/components/words/types';
import { getRareMeaning, getRareMeaningWords, hasRareMeaning } from '@/data/rareMeanings';
import wordsData from '@/data/wordsData';
import { useAiContextStore } from '@/stores/aiContext';
import { useLabStore } from '@/stores/lab';
import { useProgressStore } from '@/stores/progress';
import { useSettingsStore } from '@/stores/settings';
import { useTTS } from '@/composables/useTTS';
import { applyBgmMood } from '@/utils/musicPlayer';
import { computeWordTemperature, MEMORY_TEMP_META } from '@/utils/memoryTemp';
import { shuffle, type CustomWordTier, type WordItem } from '@/utils/quiz';
import { LESSONS_PER_UNIT, UNIT_COUNT } from '@/utils/scopes';
import {
  customWordTierLabel,
  findAnyWordByText,
  getAllCoreWords,
  getAllWords,
  getWordById,
  isCustomWord
} from '@/utils/wordLookup';
import { MASK_MODE_OPTIONS, searchWords, type MaskMode } from '@/utils/wordSearch';
import { getStubbornBadge, sortByWrongCount } from '@/utils/wrongStats';
import { useBackOverlay } from '@/utils/backNav';

const store = useProgressStore();
const settings = useSettingsStore();
const lab = useLabStore();
const aiContext = useAiContextStore();
const { speak, stop } = useTTS();
let bgmReqSeq = 0;
let skipNextShowBgm = false;
function triggerWordsBgm() {
  const seq = ++bgmReqSeq;
  lab.init();
  void applyBgmMood('chill', {
    enabled: settings.bgmAutoSwitch,
    chillIds: settings.bgmChillIds,
    hypeIds: settings.bgmHypeIds,
    availableTracks: lab.music.tracks
  }).then((res) => {
    if (seq !== bgmReqSeq || !res.switched) return;
    uni.showToast({
      title: '已切换至舒缓歌单',
      icon: 'none',
      duration: 1500
    });
  });
}
// 直接从 H5 深链进入时，应用启动初始化可能还没执行到这里
if (!store.loaded) store.init();
onShow(() => {
  store.reload();
  syncAiContext();
  if (skipNextShowBgm) {
    skipNextShowBgm = false;
    return;
  }
  triggerWordsBgm();
});

const units = Array.from({ length: UNIT_COUNT }, (_, index) => index + 1);
const totalWordCount = wordsData.length;
const rareCount = getRareMeaningWords().length;
const learnTab = ref<WordsLearnTab>('unlearned');
const knownUnitFilter = ref<'all' | 'custom' | number>('all');
const knownQuery = ref('');
const view = ref<'scope' | 'list' | 'custom'>('scope');
const customTierFilter = ref<'all' | CustomWordTier>('all');
const lesson = ref(1);
const sortMode = ref<WordsSortMode>('order');
const onlyWrong = ref(false);
const onlyRare = ref(false);
const onlyFavorite = ref(false);
const expandedRareId = ref<number | null>(null);
const editingNoteWordId = ref<number | null>(null);
const noteDraft = ref('');
const highlightedWordId = ref<number | null>(null);
let highlightTimer: ReturnType<typeof setTimeout> | null = null;
const searchQuery = ref('');
const maskMode = ref<MaskMode>('none');
const revealedIds = ref<Set<number>>(new Set());
const aiHelperOpen = ref(false);
const aiWord = ref<WordItem | null>(null);
const shuffled = computed(() => sortMode.value === 'shuffle');
/** 乱序只在按下按钮时算一次，滚动、点喇叭都不会把顺序打乱 */
const shuffledPool = ref<WordItem[]>([]);
const favoriteCount = computed(() => store.favoriteWordIds.length);
const knownCount = computed(() => store.knownWordIds.length);
const unlearnedCount = computed(() => Math.max(0, totalWordCount - store.coreKnownCount));
const allSearchableWords = computed<WordItem[]>(() => {
  void store.customWords;
  const dynamic = getAllWords();
  return dynamic.length > 0 ? dynamic : [...getAllCoreWords(), ...store.customWords];
});

function buildWordRow(word: WordItem, now: number): WordRowView {
  const temp = computeWordTemperature(word.id, store.progress[String(word.id)], {
    wrongCount: store.wrongCountOf(word.id),
    now
  });
  return {
    word,
    badge: getStubbornBadge(store.wrongCountOf(word.id)),
    rare: getRareMeaning(word.word),
    temp,
    tempMeta: MEMORY_TEMP_META[temp.level],
    hasAiNote: !!store.getWordAiNote(word.id),
    isKnown: store.isWordKnown(word.id)
  };
}

const trimmedQuery = computed(() => searchQuery.value.trim());
const isSearching = computed(() => trimmedQuery.value.length > 0);
const searchResults = computed<WordItem[]>(() => (
  isSearching.value ? searchWords(allSearchableWords.value, trimmedQuery.value) : []
));
const searchRows = computed<WordRowView[]>(() => {
  const now = Date.now();
  return searchResults.value.map((word) => buildWordRow(word, now));
});

const customFilteredWords = computed<WordItem[]>(() => {
  if (customTierFilter.value === 'extended') return store.extendedWords;
  if (customTierFilter.value === 'beyond') return store.beyondWords;
  return store.customWords;
});

const customRows = computed<WordRowView[]>(() => {
  const now = Date.now();
  return customFilteredWords.value.map((word) => buildWordRow(word, now));
});

const knownCustomCount = computed(() =>
  store.knownWordsList.filter((word) => isCustomWord(word)).length
);

const knownUnitCounts = computed(() => {
  const counts: Record<number, number> = {};
  for (const word of store.knownWordsList) {
    if (isCustomWord(word)) continue;
    const unit = word.unit || Math.ceil((word.lesson || 1) / LESSONS_PER_UNIT);
    counts[unit] = (counts[unit] || 0) + 1;
  }
  return counts;
});
function knownCountByUnit(unit: number): number {
  return knownUnitCounts.value[unit] || 0;
}

const knownFilteredWords = computed<WordItem[]>(() => {
  const base = knownUnitFilter.value === 'all'
    ? store.knownWordsList
    : knownUnitFilter.value === 'custom'
      ? store.knownWordsList.filter((word) => isCustomWord(word))
      : store.knownWordsList.filter((word) => {
        if (isCustomWord(word)) return false;
        const unit = word.unit || Math.ceil((word.lesson || 1) / LESSONS_PER_UNIT);
        return unit === knownUnitFilter.value;
      });
  const q = knownQuery.value.trim();
  if (!q) return base;
  return searchWords(base, q, 200);
});

const knownRows = computed<WordRowView[]>(() => {
  const now = Date.now();
  return knownFilteredWords.value.map((word) => buildWordRow(word, now));
});

const activeUnit = computed(() => Math.ceil(lesson.value / LESSONS_PER_UNIT));
const lessons = computed(() => lessonsOf(activeUnit.value));
const pool = computed(() => wordsData.filter((word) => word.lesson === lesson.value));
const unlearnedPool = computed(() => pool.value.filter((word) => !store.isWordKnown(word.id)));
const lessonKnownCount = computed(() => pool.value.length - unlearnedPool.value.length);
const headerSubtitle = computed(() => {
  if (isSearching.value) return `全库搜索 · 匹配 ${searchResults.value.length} 词`;
  if (learnTab.value === 'known') return `已学会 · ${knownCount.value} 词`;
  if (view.value === 'custom') return `扩展生词库 · ${store.customWordsCount} 词`;
  if (onlyFavorite.value && view.value === 'list') return `收藏单词 · ${favoriteCount.value} 词`;
  return view.value === 'scope'
    ? `未学会 ${unlearnedCount.value} · 已学会 ${knownCount.value}`
    : `Lesson ${lesson.value} · 待看 ${unlearnedPool.value.length}/${pool.value.length} 词`;
});
const mistakeIdSet = computed(() => new Set(store.mistakes.map((item) => item.wordId)));
const sortLabel = computed(() => {
  if (sortMode.value === 'shuffle') return '随机顺序';
  if (sortMode.value === 'wrong') return '按错次降序';
  return '词库顺序';
});
const sortShortLabel = computed(() => {
  if (sortMode.value === 'shuffle') return '乱序';
  if (sortMode.value === 'wrong') return '按错次';
  return '顺序';
});
const filterSuffix = computed(() => {
  if (onlyFavorite.value) return ' · 仅收藏';
  if (onlyRare.value) return ' · 仅僻义词';
  if (onlyWrong.value) return ' · 仅曾错词';
  return '';
});
const emptyText = computed(() => {
  if (onlyFavorite.value) return '还没有收藏任何单词，点右侧星标即可收藏';
  if (pool.value.length > 0 && unlearnedPool.value.length === 0) {
    return '这一课的词已全部标为「已学会」🎉，可在顶部「已学会」查看或移回';
  }
  if (onlyRare.value) return '这一课的未学会词里没有熟词僻义';
  if (onlyWrong.value) return '这一课的未学会词里没有出错记录';
  return '这一课还没有词。';
});

const list = computed(() => {
  if (onlyFavorite.value) {
    const favPool = store.favoriteWords;
    if (sortMode.value === 'shuffle') return shuffledPool.value.filter((word) => store.isWordFavorite(word.id));
    if (sortMode.value === 'wrong') return sortByWrongCount(favPool, store.wrongCounts, mistakeIdSet.value);
    return favPool;
  }
  let base: WordItem[];
  if (sortMode.value === 'shuffle') {
    base = shuffledPool.value.filter((word) => !store.isWordKnown(word.id));
  } else if (sortMode.value === 'wrong') {
    base = sortByWrongCount(unlearnedPool.value, store.wrongCounts, mistakeIdSet.value);
  } else {
    base = unlearnedPool.value;
  }
  if (onlyWrong.value) return base.filter((word) => store.wrongCountOf(word.id) >= 1);
  if (onlyRare.value) return base.filter((word) => hasRareMeaning(word.word));
  return base;
});

const displayRows = computed<WordRowView[]>(() => {
  const now = Date.now();
  return list.value.map((word) => buildWordRow(word, now));
});

function clearRevealed() {
  if (revealedIds.value.size > 0) {
    revealedIds.value = new Set();
  }
}

watch(searchQuery, () => {
  clearRevealed();
  expandedRareId.value = null;
  cancelNoteEditor();
});

function syncAiContext() {
  const hlWord = highlightedWordId.value
    ? (getWordById(highlightedWordId.value) ?? null)
    : null;
  if (isSearching.value) {
    aiContext.setContext({
      page: 'words',
      label: `看单词 · 搜索「${trimmedQuery.value}」`,
      word: hlWord
        ? { id: hlWord.id, word: hlWord.word, phonetic: hlWord.phonetic, meaning: hlWord.meaning, unit: hlWord.unit, lesson: hlWord.lesson }
        : null,
      extraHint: `全库匹配 ${searchResults.value.length} 词`
    });
    return;
  }
  if (learnTab.value === 'known') {
    aiContext.setContext({
      page: 'words',
      label: hlWord ? `已学会 · ${hlWord.word}` : `看单词 · 已学会（${knownCount.value} 词）`,
      word: hlWord
        ? { id: hlWord.id, word: hlWord.word, phonetic: hlWord.phonetic, meaning: hlWord.meaning, unit: hlWord.unit, lesson: hlWord.lesson }
        : null,
      extraHint: `已学会 ${knownCount.value} 词 · 未学会 ${unlearnedCount.value} 词`
    });
    return;
  }
  if (view.value === 'custom') {
    aiContext.setContext({
      page: 'words',
      label: hlWord ? `扩展生词库 · ${hlWord.word}` : `看单词 · 扩展生词库（${store.customWordsCount} 词）`,
      word: hlWord
        ? { id: hlWord.id, word: hlWord.word, phonetic: hlWord.phonetic, meaning: hlWord.meaning, unit: 0, lesson: 0 }
        : null,
      extraHint: `扩展词 ${store.extendedWordsCount} · 超纲词 ${store.beyondWordsCount}`
    });
    return;
  }
  if (onlyFavorite.value && view.value === 'list') {
    aiContext.setContext({
      page: 'words',
      label: hlWord ? `收藏单词 · ${hlWord.word}` : `看单词 · 收藏（${favoriteCount.value} 词）`,
      word: hlWord
        ? { id: hlWord.id, word: hlWord.word, phonetic: hlWord.phonetic, meaning: hlWord.meaning, unit: hlWord.unit, lesson: hlWord.lesson }
        : null
    });
    return;
  }
  if (view.value === 'list') {
    aiContext.setContext({
      page: 'words',
      label: hlWord
        ? `U${activeUnit.value}·L${lesson.value} · ${hlWord.word}`
        : `看单词 · U${activeUnit.value}·L${lesson.value}`,
      word: hlWord
        ? { id: hlWord.id, word: hlWord.word, phonetic: hlWord.phonetic, meaning: hlWord.meaning, unit: hlWord.unit, lesson: hlWord.lesson }
        : null,
      extraHint: `当前课次共 ${pool.value.length} 词（未学会 ${unlearnedPool.value.length} 词）`
    });
    return;
  }
  aiContext.setContext({
    page: 'words',
    label: `看单词 · 选课（U${activeUnit.value}·L${lesson.value}）`,
    word: null
  });
}

watch([learnTab, view, lesson, searchQuery, onlyFavorite, highlightedWordId, favoriteCount, knownCount], () => {
  syncAiContext();
});

function setLearnTab(next: WordsLearnTab) {
  if (learnTab.value === next) return;
  learnTab.value = next;
  expandedRareId.value = null;
  cancelNoteEditor();
  clearRevealed();
}

function markKnown(word: WordItem) {
  store.markWordKnown(word.id);
  if (editingNoteWordId.value === word.id) {
    cancelNoteEditor();
  }
  uni.showToast({
    title: '已标为已学会，答错会自动拉回',
    icon: 'none',
    duration: 1500
  });
}

function unmarkKnown(word: WordItem) {
  const removed = store.unmarkWordKnown(word.id);
  if (removed) {
    uni.showToast({
      title: '已移回未学会',
      icon: 'none',
      duration: 1200
    });
  }
}

function openFavoritesPage() {
  uni.navigateTo({ url: '/pages/favorites/favorites' });
}

function clearSearch() {
  searchQuery.value = '';
  clearRevealed();
  expandedRareId.value = null;
}

function setMaskMode(next: MaskMode) {
  if (maskMode.value === next) return;
  maskMode.value = next;
  clearRevealed();
}

function isRowRevealed(wordId: number) {
  return revealedIds.value.has(wordId);
}

function toggleReveal(wordId: number) {
  const next = new Set(revealedIds.value);
  if (next.has(wordId)) {
    next.delete(wordId);
  } else {
    next.add(wordId);
  }
  revealedIds.value = next;
}

function toggleCustomTier(word: WordItem) {
  if (!isCustomWord(word)) return;
  const nextTier: CustomWordTier = word.tier === 'beyond' ? 'extended' : 'beyond';
  if (store.setCustomWordTier(word.id, nextTier)) {
    uni.showToast({
      title: `已切换为「${customWordTierLabel(nextTier)}」`,
      icon: 'none',
      duration: 1200
    });
  }
}

function confirmDeleteCustomWord(word: WordItem) {
  if (!isCustomWord(word)) return;
  uni.showModal({
    title: `删除扩展词「${word.word}」？`,
    content: '将从扩展生词库移除该词条（2192 核心词库不受任何影响）。',
    success: (res) => {
      if (res.confirm && store.removeCustomWord(word.id)) {
        uni.showToast({ title: '已删除扩展词', icon: 'none', duration: 1200 });
      }
    }
  });
}

function startCustomPractice(tier: 'all' | CustomWordTier = 'all') {
  const suffix = tier === 'extended' || tier === 'beyond' ? `&tier=${tier}` : '';
  uni.navigateTo({ url: `/pages/study/study?mode=custom${suffix}` });
}

function openCustomRadio() {
  uni.navigateTo({ url: '/pages/radio/radio?source=custom' });
}

function onRowTap(row: WordRowView) {
  if (maskMode.value !== 'none') {
    toggleReveal(row.word.id);
    return;
  }
  if (row.rare) {
    toggleRareDetail(row.word.id);
  }
}

function onRareLineTap(wordId: number) {
  if (maskMode.value === 'zh' && !revealedIds.value.has(wordId)) {
    toggleReveal(wordId);
    return;
  }
  toggleRareDetail(wordId);
}

function favoriteNoteOf(wordId: number) {
  return store.getWordNote(wordId);
}

function toggleFavorite(word: WordItem) {
  const next = store.toggleWordFavorite(word.id);
  if (!next && editingNoteWordId.value === word.id) {
    cancelNoteEditor();
  }
  uni.showToast({
    title: next ? '已收藏' : '已取消收藏',
    icon: 'none',
    duration: 1100
  });
}

function openNoteEditor(word: WordItem) {
  editingNoteWordId.value = word.id;
  noteDraft.value = store.getWordNote(word.id);
}

function saveNote(word: WordItem) {
  store.setWordNote(word.id, noteDraft.value);
  cancelNoteEditor();
  uni.showToast({ title: '笔记已保存', icon: 'none', duration: 1100 });
}

function cancelNoteEditor() {
  editingNoteWordId.value = null;
  noteDraft.value = '';
}

function openAiHelper(word: WordItem) {
  aiWord.value = word;
  aiHelperOpen.value = true;
}

function lessonsOf(unit: number) {
  return Array.from({ length: LESSONS_PER_UNIT }, (_, offset) => (unit - 1) * LESSONS_PER_UNIT + offset + 1);
}

function selectUnit(unit: number) {
  clearRevealed();
  selectLesson((unit - 1) * LESSONS_PER_UNIT + 1);
}

function selectLesson(next: number) {
  lesson.value = next;
  onlyFavorite.value = false;
  expandedRareId.value = null;
  cancelNoteEditor();
  clearRevealed();
  if (sortMode.value === 'shuffle') shuffledPool.value = shuffle(pool.value);
}

function setSortMode(next: WordsSortMode) {
  if (next === 'shuffle') {
    shuffledPool.value = shuffle(onlyFavorite.value ? store.favoriteWords : pool.value);
  } else {
    shuffledPool.value = [];
  }
  sortMode.value = next;
}

function toggleOnlyWrong() {
  onlyWrong.value = !onlyWrong.value;
  if (onlyWrong.value) {
    onlyRare.value = false;
    onlyFavorite.value = false;
  }
  expandedRareId.value = null;
  cancelNoteEditor();
}

function toggleOnlyRare() {
  onlyRare.value = !onlyRare.value;
  if (onlyRare.value) {
    onlyWrong.value = false;
    onlyFavorite.value = false;
  }
  expandedRareId.value = null;
  cancelNoteEditor();
}

function toggleOnlyFavorite() {
  onlyFavorite.value = !onlyFavorite.value;
  if (onlyFavorite.value) {
    onlyWrong.value = false;
    onlyRare.value = false;
    if (sortMode.value === 'shuffle') shuffledPool.value = shuffle(store.favoriteWords);
  } else if (sortMode.value === 'shuffle') {
    shuffledPool.value = shuffle(pool.value);
  }
  expandedRareId.value = null;
  cancelNoteEditor();
}

function toggleRareDetail(wordId: number) {
  expandedRareId.value = expandedRareId.value === wordId ? null : wordId;
}

function resetBrowseState() {
  sortMode.value = 'order';
  onlyWrong.value = false;
  onlyRare.value = false;
  onlyFavorite.value = false;
  expandedRareId.value = null;
  cancelNoteEditor();
  shuffledPool.value = [];
  clearRevealed();
}

function openWords() {
  // 每次从范围卡进入词表都恢复词库顺序；乱序与筛选只属于当前这次浏览
  resetBrowseState();
  view.value = 'list';
}

function backToScope() {
  stop();
  resetBrowseState();
  view.value = 'scope';
}

function toggleShuffle() {
  if (sortMode.value === 'shuffle') {
    setSortMode('order');
    return;
  }
  setSortMode('shuffle');
}

function playWord(word: string) {
  speak(word).catch(() => undefined);
}

function startRarePractice() {
  uni.navigateTo({ url: '/pages/study/study?mode=rare' });
}

function openRadio() {
  if (view.value === 'custom' && store.customWordsCount > 0) {
    uni.navigateTo({ url: '/pages/radio/radio?source=custom' });
    return;
  }
  if (onlyRare.value) {
    uni.navigateTo({ url: '/pages/radio/radio?source=rare' });
    return;
  }
  uni.navigateTo({ url: `/pages/radio/radio?source=lesson&lesson=${lesson.value}` });
}

function goBack() {
  if (isSearching.value) {
    clearSearch();
    return;
  }
  if (learnTab.value === 'known') {
    setLearnTab('unlearned');
    return;
  }
  if (view.value === 'list' || view.value === 'custom') {
    backToScope();
    return;
  }
  uni.navigateBack();
}

const hasSubView = computed(() =>
  isSearching.value || learnTab.value === 'known' || view.value === 'list' || view.value === 'custom'
);

useBackOverlay(
  hasSubView,
  () => {
    if (isSearching.value) {
      clearSearch();
      return;
    }
    if (learnTab.value === 'known') {
      setLearnTab('unlearned');
      return;
    }
    if (view.value === 'list' || view.value === 'custom') {
      backToScope();
    }
  },
  { id: 'words-page-subview', priority: 120, scope: 'page' }
);

function decodeQueryParam(raw: unknown): string {
  if (raw === undefined || raw === null) return '';
  const text = String(raw).trim();
  if (!text) return '';
  try {
    return decodeURIComponent(text).trim();
  } catch {
    return text;
  }
}

function resolveTargetLesson(rawUnit: string, rawLesson: string, matchedWord: WordItem | null): { lesson: number; hasExplicitScope: boolean } {
  const totalLessons = UNIT_COUNT * LESSONS_PER_UNIT;
  const unitNum = Number(rawUnit);
  const hasValidUnit = Number.isInteger(unitNum) && unitNum >= 1 && unitNum <= UNIT_COUNT;
  const lessonNum = Number(rawLesson);
  const hasRawLesson = Number.isInteger(lessonNum) && lessonNum >= 1;

  if (matchedWord && matchedWord.lesson && matchedWord.lesson >= 1 && matchedWord.lesson <= totalLessons) {
    return { lesson: matchedWord.lesson, hasExplicitScope: true };
  }

  if (hasValidUnit && hasRawLesson) {
    // 同时兼容单元内编号 1–4 与全局编号 1–40
    if (lessonNum <= LESSONS_PER_UNIT) {
      const unitStart = (unitNum - 1) * LESSONS_PER_UNIT + 1;
      return { lesson: unitStart + lessonNum - 1, hasExplicitScope: true };
    }
    if (lessonNum <= totalLessons) {
      return { lesson: lessonNum, hasExplicitScope: true };
    }
    return { lesson: (unitNum - 1) * LESSONS_PER_UNIT + 1, hasExplicitScope: true };
  }

  if (hasRawLesson && lessonNum <= totalLessons) {
    return { lesson: lessonNum, hasExplicitScope: true };
  }

  if (hasValidUnit) {
    return { lesson: (unitNum - 1) * LESSONS_PER_UNIT + 1, hasExplicitScope: true };
  }

  return { lesson: store.nextLessonToStudy() || 1, hasExplicitScope: false };
}

function triggerHighlightAndScroll(wordId: number) {
  if (highlightTimer) {
    clearTimeout(highlightTimer);
    highlightTimer = null;
  }
  highlightedWordId.value = wordId;
  nextTick(() => {
    setTimeout(() => {
      if (typeof document !== 'undefined') {
        const el = document.getElementById(`word-row-${wordId}`);
        if (el && typeof el.scrollIntoView === 'function') {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      } else {
        uni.pageScrollTo({
          selector: `#word-row-${wordId}`,
          duration: 280
        });
      }
    }, 120);
  });
  highlightTimer = setTimeout(() => {
    highlightTimer = null;
    if (highlightedWordId.value === wordId) {
      highlightedWordId.value = null;
    }
  }, 2800);
}

onLoad((query) => {
  const rawTab = decodeQueryParam(query?.tab);
  const rawUnit = decodeQueryParam(query?.unit);
  const rawLesson = decodeQueryParam(query?.lesson);
  const rawWord = decodeQueryParam(query?.word);
  const matchedWord = rawWord ? (findAnyWordByText(rawWord) ?? null) : null;

  searchQuery.value = '';
  knownQuery.value = '';
  knownUnitFilter.value = 'all';
  customTierFilter.value = 'all';
  resetBrowseState();

  if (rawTab === 'custom' || (matchedWord && isCustomWord(matchedWord))) {
    lesson.value = store.nextLessonToStudy() || 1;
    learnTab.value = 'unlearned';
    view.value = 'custom';
    if (matchedWord) {
      triggerHighlightAndScroll(matchedWord.id);
    }
  } else {
    const target = resolveTargetLesson(rawUnit, rawLesson, matchedWord);
    lesson.value = target.lesson;
    // 若目标定位词已在「已学会」中，自动切到「已学会」视图定位高亮，避免找不到词
    if (matchedWord && store.isWordKnown(matchedWord.id)) {
      learnTab.value = 'known';
      view.value = 'list';
      triggerHighlightAndScroll(matchedWord.id);
    } else {
      learnTab.value = 'unlearned';
      // 首页不带 unit/lesson/word 参数，因此一定先出现范围卡；显式深链直接打开对应一课
      view.value = target.hasExplicitScope ? 'list' : 'scope';
      if (matchedWord) {
        triggerHighlightAndScroll(matchedWord.id);
      }
    }
  }
  syncAiContext();
  skipNextShowBgm = true;
  triggerWordsBgm();
});

onUnload(() => {
  if (highlightTimer) {
    clearTimeout(highlightTimer);
    highlightTimer = null;
  }
  aiContext.clearContext('words');
  stop();
});
</script>

<style scoped>
.words-heading { flex: 1; min-width: 0; margin-left: 22rpx; }
.words-heading .top-title { font-size: 30rpx; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

/* 跨单元全局搜索栏（轻量玻璃） */
.search-bar {
  display: flex;
  align-items: center;
  gap: 12rpx;
  margin-bottom: 18rpx;
  padding: 0 18rpx 0 22rpx;
  height: 76rpx;
  border-radius: 22rpx;
}
.search-icon {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-secondary);
  opacity: .78;
}
.search-input {
  flex: 1;
  min-width: 0;
  height: 100%;
  background: transparent;
  color: var(--text);
  font-size: 24rpx;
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

.search-status {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16rpx;
  margin-bottom: 16rpx;
  padding: 20rpx 24rpx;
}
.search-status-copy {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4rpx;
}
.search-status-title {
  color: var(--text);
  font-size: 26rpx;
  font-weight: 740;
}
.search-status-sub {
  color: var(--text-secondary);
  font-size: 20rpx;
  line-height: 1.4;
}
.search-exit-btn {
  flex: 0 0 auto;
  height: 52rpx;
  margin: 0;
  padding: 0 18rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), .32);
  background: rgba(var(--accent-rgb), .12);
  color: var(--accent-ink);
  font-size: 20rpx;
  font-weight: 700;
  line-height: 52rpx;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.14s ease;
}
.search-exit-btn::after { border: 0; }
.search-exit-btn:active { transform: scale(.95); }
.search-controls { justify-content: flex-start; }

/* 顶栏右侧操作区：收藏夹 + 听词电台 + 乱序 */
.words-top-actions {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 8rpx;
}
.fav-link-button {
  display: flex; flex: 0 0 auto; align-items: center; justify-content: center; gap: 5rpx;
  height: 54rpx; margin: 0; padding: 0 13rpx; border-radius: 17rpx;
  border: 1rpx solid rgba(234, 179, 8, .40); background: rgba(250, 204, 21, .16);
  color: #a16207; font-size: 19rpx; font-weight: 700; line-height: 54rpx;
  white-space: nowrap;
  transition: opacity 0.14s ease, transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.fav-link-button::after { border: 0; }
.fav-link-button:active { transform: scale(.95); }
.radio-link-button {
  display: flex; flex: 0 0 auto; align-items: center; justify-content: center; gap: 5rpx;
  height: 54rpx; margin: 0; padding: 0 13rpx; border-radius: 17rpx;
  border: 1rpx solid rgba(var(--accent-rgb), .32); background: rgba(var(--accent-rgb), .12);
  color: var(--accent-ink); font-size: 19rpx; font-weight: 660; line-height: 54rpx;
  white-space: nowrap;
  transition: opacity 0.14s ease, transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.radio-link-button::after { border: 0; }
.radio-link-button:active { transform: scale(.95); }

/* 右上角那颗乱序按钮 */
.shuffle-button {
  display: flex; flex: 0 0 auto; align-items: center; justify-content: center; gap: 5rpx;
  height: 54rpx; margin: 0; padding: 0 13rpx; border-radius: 17rpx;
  border: 1rpx solid var(--line); background: var(--surface-soft);
  color: var(--text-secondary); font-size: 19rpx; line-height: 54rpx;
  white-space: nowrap;
  transition: background 180ms ease, color 180ms ease, transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.shuffle-button::after { border: 0; }
.shuffle-button:active { transform: scale(.95); }
.shuffle-button.on {
  background: linear-gradient(135deg, var(--accent), var(--accent-2));
  border-color: transparent; color: var(--accent-contrast); box-shadow: 5rpx 7rpx 18rpx var(--glow);
}

/* 顶部主切换胶囊：未学会 / 已学会 */
.learn-tabs {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8rpx;
  margin-bottom: 18rpx;
  padding: 6rpx;
  border-radius: 24rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
}
.learn-tab {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 10rpx;
  height: 66rpx;
  margin: 0;
  padding: 0 16rpx;
  border-radius: 19rpx;
  border: 0;
  background: transparent;
  color: var(--text-secondary);
  font-size: 24rpx;
  font-weight: 700;
  line-height: 1.2;
  transition: opacity 0.14s ease, transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.learn-tab::after { border: 0; }
.learn-tab:active { transform: scale(.96); }
.learn-tab.on {
  background: var(--accent-gradient);
  color: var(--accent-contrast);
  box-shadow: 4rpx 6rpx 16rpx var(--glow);
}
.learn-tab.is-known.on {
  background: linear-gradient(135deg, #16885f, #10b981);
  color: #ffffff;
  box-shadow: 4rpx 6rpx 16rpx rgba(16, 185, 129, .28);
}
.learn-tab-count {
  min-width: 36rpx;
  padding: 0 10rpx;
  border-radius: 999rpx;
  background: rgba(127, 127, 150, .18);
  color: inherit;
  font-size: 19rpx;
  font-weight: 720;
  line-height: 30rpx;
  text-align: center;
  font-variant-numeric: tabular-nums;
}
.learn-tab.on .learn-tab-count {
  background: rgba(18, 22, 34, .22);
}

.unit-scroll { width: 100%; margin-bottom: 20rpx; white-space: nowrap; }
.unit-list { display: inline-flex; gap: 14rpx; padding: 3rpx 3rpx 12rpx; }
.unit-chip { min-width: 126rpx; height: 62rpx; line-height: 62rpx; padding: 0 18rpx; border-radius: 20rpx; background: var(--surface); color: var(--text-secondary); font-size: 23rpx; border: 1rpx solid var(--line); transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1); }
.unit-chip::after { border: 0; }
.unit-chip:active { transform: scale(.95); }
.unit-chip.active { background: linear-gradient(135deg, var(--accent), var(--accent-2)); color: var(--accent-contrast); box-shadow: 5rpx 7rpx 18rpx var(--glow); }
.lesson-scroll { margin-top: -10rpx; }
.lesson-scroll .unit-list { gap: 10rpx; }
.lesson-chip { display: inline-flex; align-items: center; justify-content: center; gap: 6rpx; min-width: 156rpx; height: 56rpx; line-height: 56rpx; padding: 0 10rpx; font-size: 21rpx; }
.lesson-chip.done:not(.active) { opacity: .58; }
.chip-left { min-width: 30rpx; padding: 0 6rpx; border-radius: 12rpx; background: rgba(127, 127, 150, .18); color: inherit; font-size: 18rpx; line-height: 30rpx; text-align: center; }
.lesson-chip.active .chip-left { background: rgba(18, 22, 34, .28); }

.words-summary { display: flex; align-items: center; gap: 18rpx; margin-bottom: 20rpx; padding: 24rpx 26rpx; }
.summary-copy-wrap { flex: 1; min-width: 0; }
.summary-title { font-size: 26rpx; font-weight: 720; }
.summary-copy { margin-top: 6rpx; color: var(--text-secondary); font-size: 21rpx; line-height: 1.5; }
.summary-side { flex: 0 0 auto; display: flex; flex-direction: column; align-items: flex-end; gap: 10rpx; }
.summary-order { padding: 8rpx 16rpx; border-radius: 14rpx; background: var(--surface-soft); color: var(--text-secondary); font-size: 20rpx; font-weight: 700; }
.summary-order.on { background: linear-gradient(135deg, var(--accent), var(--accent-2)); color: var(--accent-contrast); }
.summary-rare-link {
  margin: 0;
  padding: 6rpx 14rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(217, 142, 20, .34);
  background: rgba(245, 179, 54, .14);
  color: #9e5d06;
  font-size: 18rpx;
  font-weight: 700;
  line-height: 1.35;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.summary-rare-link::after { border: 0; }
.summary-rare-link:active { transform: scale(.95); }

.words-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
  margin-bottom: 18rpx;
}
.sort-pills,
.filter-pills,
.mask-pills { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 10rpx; }
.mask-pill.on {
  border-color: transparent;
  background: linear-gradient(135deg, #4f6ef7, #7c5ce6);
  color: #ffffff;
  box-shadow: 4rpx 6rpx 16rpx rgba(79, 110, 247, .24);
}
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
.filter-pill.is-wrong.on {
  background: linear-gradient(135deg, #d74c64, #e5853b);
  color: #ffffff;
  box-shadow: 4rpx 6rpx 16rpx rgba(215, 76, 100, .24);
}
.filter-pill.is-rare.on {
  background: linear-gradient(135deg, #d98816, #e8a730);
  color: #ffffff;
  box-shadow: 4rpx 6rpx 16rpx rgba(217, 136, 22, .26);
}
.filter-pill.is-fav {
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
}
.filter-pill.is-fav.on {
  background: linear-gradient(135deg, #eab308, #f59e0b);
  color: #1f1600;
  box-shadow: 4rpx 6rpx 16rpx rgba(234, 179, 8, .28);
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
.filter-pill.is-fav.on .fav-pill-count {
  background: rgba(31, 22, 0, .16);
}

.footer-note { margin-top: 24rpx; color: var(--text-secondary); font-size: 20rpx; text-align: center; }
</style>

<style>
/* 词表共享底板（供主视图 / 已学会 / 扩展生词库复用）与全局主题覆盖 */
.words-page .word-sheet {
  border: 1rpx solid var(--line);
  border-radius: 24rpx;
  background-color: var(--surface-strong);
  background-image: linear-gradient(var(--sheet-wash), var(--sheet-wash));
  box-shadow: 10rpx 14rpx 34rpx var(--shadow-dark), inset 0 1rpx 0 var(--line);
  overflow: hidden;
}
.words-page .row-empty {
  padding: 40rpx;
  color: var(--text-secondary);
  font-size: 23rpx;
  text-align: center;
}

html[data-theme="dark"] .words-page .filter-pill.is-wrong.on,
html.has-photo.photo-dark .words-page .filter-pill.is-wrong.on {
  background: linear-gradient(135deg, #e05d74, #ee944d);
  color: #111827;
}
html[data-theme="dark"] .words-page .filter-pill.is-rare.on,
html.has-photo.photo-dark .words-page .filter-pill.is-rare.on {
  background: linear-gradient(135deg, #f2b441, #e8972c);
  color: #1c1917;
}
html[data-theme="dark"] .words-page .filter-pill.is-fav.on,
html.has-photo.photo-dark .words-page .filter-pill.is-fav.on {
  background: linear-gradient(135deg, #facc15, #f59e0b);
  color: #1c1917;
}
html[data-theme="dark"] .words-page .mask-pill.on,
html.has-photo.photo-dark .words-page .mask-pill.on {
  background: linear-gradient(135deg, #748ffc, #9775fa);
  color: #111827;
}
html[data-theme="dark"] .words-page .fav-link-button,
html.has-photo.photo-dark .words-page .fav-link-button {
  border-color: rgba(250, 204, 21, .44);
  background: rgba(250, 204, 21, .18);
  color: #fde047;
}
html[data-theme="dark"] .words-page .learn-tab.is-known.on,
html.has-photo.photo-dark .words-page .learn-tab.is-known.on {
  background: linear-gradient(135deg, #10b981, #059669);
  color: #052e1e;
}
html[data-theme="dark"] .words-page .summary-rare-link,
html.has-photo.photo-dark .words-page .summary-rare-link {
  background: rgba(245, 189, 86, .22);
  border-color: rgba(245, 189, 86, .38);
  color: #fcd88f;
}

html.glass-off .words-page .word-sheet,
html.glass-off .words-page .search-bar,
html.glass-off .words-page .search-status {
  background-color: var(--surface);
  background-image: none;
}

html.is-wide .words-page .words-heading { margin-left: 28rpx; }
html.is-wide .words-page .words-heading .top-title { font-size: 38rpx; }
html.is-wide .words-page .learn-tabs,
html.is-wide .words-page .search-bar,
html.is-wide .words-page .search-status,
html.is-wide .words-page .words-controls,
html.is-wide .words-page .word-sheet { max-width: 1080px; }
html.is-wide .words-page .word-sheet {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
html.is-wide .words-page .row-empty { grid-column: 1 / -1; }
</style>
