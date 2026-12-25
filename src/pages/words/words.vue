<template>
  <view class="page words-page">
    <view class="page-content">
      <view class="top-bar">
        <button class="icon-button" aria-label="返回" @click="goBack"><AppIcon name="back" :size="25" /></button>
        <view class="words-heading">
          <view class="top-title">看单词</view>
          <view class="top-subtitle">{{ view === 'scope' ? '先选一课，再逐词查看' : `Lesson ${lesson} · ${pool.length} 词 · 只看不考` }}</view>
        </view>
        <view class="words-top-actions">
          <button
            class="radio-link-button"
            aria-label="打开听词电台磨耳朵"
            @click="openRadio"
          >
            <AppIcon name="music" :size="17" />
            <text>磨耳朵</text>
          </button>
          <button
            v-if="view === 'list'"
            class="shuffle-button"
            :class="{ on: shuffled }"
            :aria-label="shuffled ? '切回按顺序排列' : '随机打乱顺序'"
            @click="toggleShuffle"
          >
            <AppIcon name="shuffle" :size="19" />
            <text>{{ shuffled ? '随机中' : '乱序' }}</text>
          </button>
        </view>
      </view>

      <!-- 从首页进入先选范围；只保留 Lesson 粒度，一次查看一课 -->
      <template v-if="view === 'scope'">
        <view class="scope-card glass-card fade-up">
          <view class="scope-head">
            <view>
              <view class="scope-title">选择要看的课文</view>
              <view class="scope-copy">选择一课查看词义和发音，不写进背诵进度。</view>
            </view>
          </view>

          <view class="scope-actions">
            <text class="scope-picked">当前 Lesson {{ lesson }} · {{ pool.length }} 词</text>
          </view>

          <view class="scope-grid">
            <view v-for="unit in units" :key="unit" class="scope-row">
              <text class="scope-unit">U{{ unit }}</text>
              <view class="scope-lessons">
                <button
                  v-for="item in lessonsOf(unit)"
                  :key="item"
                  class="scope-chip"
                  :class="{ on: item === lesson, done: store.lessonStatus(item).left === 0 }"
                  :aria-pressed="item === lesson"
                  @click="selectLesson(item)"
                >
                  <text class="chip-name">L{{ item }}</text>
                  <text class="chip-sub">{{ store.lessonStatus(item).total }} 词</text>
                </button>
              </view>
            </view>
          </view>

          <button class="primary-button scope-next" @click="openWords">开始看单词 · {{ pool.length }} 词</button>
          <view class="hint">每次从首页进入都会先选范围；看单词不记录成绩，也不改动掌握状态。</view>
        </view>

        <!-- 熟词僻义攻坚直达入口 -->
        <button class="rare-banner glass-card fade-up" @click="startRarePractice">
          <view class="rare-banner-icon"><AppIcon name="sparkles" :size="24" /></view>
          <view class="rare-banner-copy">
            <view class="rare-banner-title">
              <text>熟词僻义攻坚（{{ rareCount }} 词）</text>
              <text class="rare-banner-badge">真题高频</text>
            </view>
            <view class="rare-banner-sub">集中攻克阅读里最容易“认识却译错”的熟词生义与避坑提示。</view>
          </view>
          <text class="rare-banner-cta">去攻坚</text>
        </button>
      </template>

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
            <view class="summary-title">先看一遍，再去做题</view>
            <view class="summary-copy">
              当前展示 {{ displayRows.length }} / {{ pool.length }} 个词（{{ sortLabel }}{{ filterSuffix }}）；点右侧小喇叭听发音，点僻义词可展开避坑提示。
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
          </view>
        </view>

        <view class="word-sheet fade-up">
          <view
            v-for="(row, index) in displayRows"
            :key="row.word.id"
            class="word-row"
            :class="{ 'has-rare': !!row.rare, 'is-expanded': row.rare && expandedRareId === row.word.id }"
            @click="row.rare && toggleRareDetail(row.word.id)"
          >
            <text class="row-no serif">{{ index + 1 }}</text>
            <view class="row-copy">
              <view class="row-head">
                <text class="row-word serif">{{ row.word.word }}</text>
                <text v-if="row.rare" class="row-rare-badge">僻义</text>
                <text v-if="row.word.phonetic" class="row-phonetic serif">{{ row.word.phonetic }}</text>
                <text
                  v-if="row.badge.level !== 'none'"
                  class="row-wrong-badge"
                  :class="`is-${row.badge.level}`"
                >
                  {{ row.badge.label }}
                </text>
              </view>
              <view class="row-meaning">
                <text v-if="row.word.pos" class="row-pos">{{ row.word.pos }}</text>{{ row.word.meaning }}
              </view>
              <view v-if="row.rare" class="row-rare-box">
                <view class="row-rare-line">
                  <text class="row-rare-label">考研常考：</text>
                  <text class="row-rare-highlight">{{ row.rare.highlight }}</text>
                  <text class="row-rare-toggle">{{ expandedRareId === row.word.id ? '收起' : '避坑' }}</text>
                </view>
                <view v-if="expandedRareId === row.word.id" class="row-rare-detail">
                  熟义：{{ row.rare.common }} → 考研常考：{{ row.rare.highlight }} · {{ row.rare.tip }}
                </view>
              </view>
            </view>
            <button class="row-sound" aria-label="播放发音" @click.stop="playWord(row.word.word)">
              <AppIcon name="volume" :size="20" />
            </button>
          </view>
          <view v-if="!displayRows.length" class="row-empty">{{ emptyText }}</view>
        </view>

        <view class="footer-note fade-up">支持按顺序 / 乱序 / 错次浏览；退出再进来会恢复默认顺序</view>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { onBackPress, onLoad, onShow, onUnload } from '@dcloudio/uni-app';
import AppIcon from '@/components/AppIcon.vue';
import { getRareMeaning, getRareMeaningWords, hasRareMeaning, type RareMeaningInfo } from '@/data/rareMeanings';
import wordsData from '@/data/wordsData';
import { useLabStore } from '@/stores/lab';
import { useProgressStore } from '@/stores/progress';
import { useSettingsStore } from '@/stores/settings';
import { useTTS } from '@/composables/useTTS';
import { applyBgmMood } from '@/utils/musicPlayer';
import { shuffle, type WordItem } from '@/utils/quiz';
import { LESSONS_PER_UNIT, UNIT_COUNT } from '@/utils/scopes';
import { getStubbornBadge, sortByWrongCount, type StubbornBadge } from '@/utils/wrongStats';

const store = useProgressStore();
const settings = useSettingsStore();
const lab = useLabStore();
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
  if (skipNextShowBgm) {
    skipNextShowBgm = false;
    return;
  }
  triggerWordsBgm();
});

type SortMode = 'order' | 'shuffle' | 'wrong';

interface WordRowView {
  word: WordItem;
  badge: StubbornBadge;
  rare: RareMeaningInfo | null;
}

const units = Array.from({ length: UNIT_COUNT }, (_, index) => index + 1);
const rareCount = getRareMeaningWords().length;
const view = ref<'scope' | 'list'>('scope');
const lesson = ref(1);
const sortMode = ref<SortMode>('order');
const onlyWrong = ref(false);
const onlyRare = ref(false);
const expandedRareId = ref<number | null>(null);
const shuffled = computed(() => sortMode.value === 'shuffle');
/** 乱序只在按下按钮时算一次，滚动、点喇叭都不会把顺序打乱 */
const shuffledPool = ref<WordItem[]>([]);

const activeUnit = computed(() => Math.ceil(lesson.value / LESSONS_PER_UNIT));
const lessons = computed(() => lessonsOf(activeUnit.value));
const pool = computed(() => wordsData.filter((word) => word.lesson === lesson.value));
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
  if (onlyRare.value) return ' · 仅僻义词';
  if (onlyWrong.value) return ' · 仅曾错词';
  return '';
});
const emptyText = computed(() => {
  if (onlyRare.value) return '这一课还没有收录熟词僻义';
  if (onlyWrong.value) return '这一课还没有出错记录';
  return '这一课还没有词。';
});

const list = computed(() => {
  let base: WordItem[];
  if (sortMode.value === 'shuffle') {
    base = shuffledPool.value;
  } else if (sortMode.value === 'wrong') {
    base = sortByWrongCount(pool.value, store.wrongCounts, mistakeIdSet.value);
  } else {
    base = pool.value;
  }
  if (onlyWrong.value) return base.filter((word) => store.wrongCountOf(word.id) >= 1);
  if (onlyRare.value) return base.filter((word) => hasRareMeaning(word.word));
  return base;
});

const displayRows = computed<WordRowView[]>(() => (
  list.value.map((word) => ({
    word,
    badge: getStubbornBadge(store.wrongCountOf(word.id)),
    rare: getRareMeaning(word.word)
  }))
));

function lessonsOf(unit: number) {
  return Array.from({ length: LESSONS_PER_UNIT }, (_, offset) => (unit - 1) * LESSONS_PER_UNIT + offset + 1);
}

function selectUnit(unit: number) {
  selectLesson((unit - 1) * LESSONS_PER_UNIT + 1);
}

function selectLesson(next: number) {
  lesson.value = next;
  expandedRareId.value = null;
  if (sortMode.value === 'shuffle') shuffledPool.value = shuffle(pool.value);
}

function setSortMode(next: SortMode) {
  if (next === 'shuffle') {
    shuffledPool.value = shuffle(pool.value);
  } else {
    shuffledPool.value = [];
  }
  sortMode.value = next;
}

function toggleOnlyWrong() {
  onlyWrong.value = !onlyWrong.value;
  if (onlyWrong.value) onlyRare.value = false;
  expandedRareId.value = null;
}

function toggleOnlyRare() {
  onlyRare.value = !onlyRare.value;
  if (onlyRare.value) onlyWrong.value = false;
  expandedRareId.value = null;
}

function toggleRareDetail(wordId: number) {
  expandedRareId.value = expandedRareId.value === wordId ? null : wordId;
}

function resetBrowseState() {
  sortMode.value = 'order';
  onlyWrong.value = false;
  onlyRare.value = false;
  expandedRareId.value = null;
  shuffledPool.value = [];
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
  if (onlyRare.value) {
    uni.navigateTo({ url: '/pages/radio/radio?source=rare' });
    return;
  }
  uni.navigateTo({ url: `/pages/radio/radio?source=lesson&lesson=${lesson.value}` });
}

function goBack() {
  if (view.value === 'list') {
    backToScope();
    return;
  }
  uni.navigateBack();
}

onLoad((query) => {
  const wanted = Number(query?.lesson);
  const hasLesson = Number.isFinite(wanted) && wanted >= 1 && wanted <= UNIT_COUNT * LESSONS_PER_UNIT;
  const fallback = store.nextLessonToStudy();
  lesson.value = hasLesson ? wanted : fallback || 1;
  // 首页不带 lesson 参数，因此一定先出现范围卡；显式深链仍可直接打开指定一课
  view.value = hasLesson ? 'list' : 'scope';
  resetBrowseState();
  skipNextShowBgm = true;
  triggerWordsBgm();
});

onBackPress(() => {
  if (view.value !== 'list') return false;
  backToScope();
  return true;
});

onUnload(() => stop());
</script>

<style scoped>
.words-heading { flex: 1; min-width: 0; margin-left: 22rpx; }
.words-heading .top-title { font-size: 30rpx; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

/* 范围选择：与快速测验同一套排版，但这里是单选，一课对应一张词表 */
.scope-card { padding: 28rpx 24rpx 24rpx; }
.scope-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16rpx; }
.scope-title { font-size: 33rpx; font-weight: 750; }
.scope-copy { margin-top: 8rpx; color: var(--text-secondary); font-size: 21rpx; line-height: 1.55; }
.scope-actions { display: flex; align-items: center; margin-top: 22rpx; }
.scope-picked { margin-left: auto; color: var(--accent-ink); font-size: 20rpx; font-weight: 650; }
.scope-grid { display: flex; flex-direction: column; gap: 12rpx; margin-top: 18rpx; }
.scope-row { display: flex; align-items: center; gap: 10rpx; }
.scope-unit { flex: 0 0 46rpx; color: var(--text-secondary); font-size: 19rpx; font-weight: 750; letter-spacing: .5rpx; }
.scope-lessons { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10rpx; flex: 1; min-width: 0; }
.scope-chip { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2rpx; height: 76rpx; margin: 0; padding: 0; border-radius: 16rpx; border: 1rpx solid var(--line); background: var(--surface-soft); color: var(--text-secondary); transition: transform 120ms ease, border-color 160ms ease, background 160ms ease; }
.scope-chip:active { transform: scale(.95); }
.scope-chip::after { border: 0; }
.scope-chip.on { border-color: var(--accent-ink); background: var(--accent-gradient-soft); color: var(--accent-ink); box-shadow: 0 0 0 2rpx var(--glow); }
.scope-chip.done:not(.on) { opacity: .55; }
.chip-name { font-size: 22rpx; font-weight: 750; }
.chip-sub { font-size: 15rpx; font-variant-numeric: tabular-nums; opacity: .78; }
.scope-next { width: 100%; margin-top: 24rpx; }
.hint { margin-top: 16rpx; color: var(--text-secondary); font-size: 20rpx; line-height: 1.6; }

/* 熟词僻义攻坚入口卡 */
.rare-banner {
  display: flex;
  align-items: center;
  gap: 18rpx;
  width: 100%;
  margin: 20rpx 0 0;
  padding: 24rpx;
  text-align: left;
  border-color: rgba(217, 142, 20, .34);
  background-image: linear-gradient(135deg, rgba(245, 179, 54, .14), rgba(217, 119, 6, .05) 68%, transparent);
  color: inherit;
  transition: transform 120ms ease, border-color 160ms ease;
}
.rare-banner::after { border: 0; }
.rare-banner:active { transform: scale(.985); }
.rare-banner-icon {
  flex: 0 0 auto;
  width: 64rpx;
  height: 64rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 20rpx;
  background: rgba(217, 142, 20, .18);
  color: #a96306;
}
.rare-banner-copy { flex: 1; min-width: 0; }
.rare-banner-title { display: flex; flex-wrap: wrap; align-items: center; gap: 10rpx; font-size: 27rpx; font-weight: 740; line-height: 1.3; }
.rare-banner-badge {
  padding: 2rpx 12rpx;
  border-radius: 999rpx;
  background: rgba(217, 142, 20, .18);
  color: #9b5b04;
  font-size: 18rpx;
  font-weight: 720;
}
.rare-banner-sub { margin-top: 6rpx; color: var(--text-secondary); font-size: 20rpx; line-height: 1.45; }
.rare-banner-cta {
  flex: 0 0 auto;
  padding: 10rpx 20rpx;
  border-radius: 999rpx;
  background: linear-gradient(135deg, #d98816, #e8a730);
  color: #ffffff;
  font-size: 21rpx;
  font-weight: 720;
  line-height: 1.35;
}

/* 顶栏右侧操作区：听词电台 + 乱序 */
.words-top-actions {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 10rpx;
}
.radio-link-button {
  display: flex; flex: 0 0 auto; align-items: center; justify-content: center; gap: 6rpx;
  height: 56rpx; margin: 0; padding: 0 16rpx; border-radius: 18rpx;
  border: 1rpx solid rgba(var(--accent-rgb), .32); background: rgba(var(--accent-rgb), .12);
  color: var(--accent-ink); font-size: 21rpx; font-weight: 660; line-height: 56rpx;
  white-space: nowrap;
  transition: opacity 150ms ease, transform 120ms ease;
}
.radio-link-button::after { border: 0; }
.radio-link-button:active { transform: scale(.96); }

/* 右上角那颗乱序按钮 */
.shuffle-button {
  display: flex; flex: 0 0 auto; align-items: center; justify-content: center; gap: 6rpx;
  height: 56rpx; margin: 0; padding: 0 16rpx; border-radius: 18rpx;
  border: 1rpx solid var(--line); background: var(--surface-soft);
  color: var(--text-secondary); font-size: 21rpx; line-height: 56rpx;
  white-space: nowrap;
  transition: background 180ms ease, color 180ms ease, transform 120ms ease;
}
.shuffle-button::after { border: 0; }
.shuffle-button:active { transform: scale(.96); }
.shuffle-button.on {
  background: linear-gradient(135deg, var(--accent), var(--accent-2));
  border-color: transparent; color: var(--accent-contrast); box-shadow: 5rpx 7rpx 18rpx var(--glow);
}

.unit-scroll { width: 100%; margin-bottom: 20rpx; white-space: nowrap; }
.unit-list { display: inline-flex; gap: 14rpx; padding: 3rpx 3rpx 12rpx; }
.unit-chip { min-width: 126rpx; height: 62rpx; line-height: 62rpx; padding: 0 18rpx; border-radius: 20rpx; background: var(--surface); color: var(--text-secondary); font-size: 23rpx; border: 1rpx solid var(--line); }
.unit-chip::after { border: 0; }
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
}
.summary-rare-link::after { border: 0; }
.summary-rare-link:active { transform: scale(.96); }

.words-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
  margin-bottom: 18rpx;
}
.sort-pills,
.filter-pills { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 10rpx; }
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
  transition: background 160ms ease, color 160ms ease, border-color 160ms ease, transform 120ms ease;
}
.control-pill::after { border: 0; }
.control-pill:active { transform: scale(.96); }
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

/* 整张词表放在一块底板上，不做毛玻璃 */
.word-sheet {
  border: 1rpx solid var(--line);
  border-radius: 24rpx;
  background-color: var(--surface-strong);
  background-image: linear-gradient(var(--sheet-wash), var(--sheet-wash));
  box-shadow: 10rpx 14rpx 34rpx var(--shadow-dark), inset 0 1rpx 0 var(--line);
  overflow: hidden;
}
.word-row {
  display: flex;
  align-items: center;
  gap: 18rpx;
  padding: 20rpx 24rpx;
  border-top: 1rpx solid var(--sheet-line);
  content-visibility: auto;
  contain-intrinsic-size: auto 128rpx;
}
.word-row:first-child { border-top: 0; }
.word-row.has-rare { cursor: pointer; }
.word-row.has-rare:active { background: rgba(245, 179, 54, .06); }
.row-no { flex: 0 0 48rpx; color: var(--text-secondary); font-size: 20rpx; opacity: .7; text-align: right; }
.row-copy { flex: 1; min-width: 0; }
.row-head { display: flex; align-items: baseline; gap: 10rpx 12rpx; flex-wrap: wrap; }
.row-word { font-size: 34rpx; font-weight: 640; }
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
.row-meaning { margin-top: 6rpx; color: var(--text-secondary); font-size: 23rpx; line-height: 1.45; word-break: break-word; }
.row-pos { margin-right: 6rpx; color: var(--accent-ink); font-size: 20rpx; font-weight: 700; }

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

.row-sound { flex: 0 0 auto; display: flex; align-items: center; justify-content: center; width: 60rpx; height: 60rpx; margin: 0; padding: 0; border-radius: 18rpx; border: 1rpx solid var(--line); background: var(--surface-soft); color: var(--text-secondary); }
.row-sound::after { border: 0; }
.row-sound:active { transform: scale(.94); }
.row-empty { padding: 40rpx; color: var(--text-secondary); font-size: 23rpx; text-align: center; }

.footer-note { margin-top: 24rpx; color: var(--text-secondary); font-size: 20rpx; text-align: center; }
</style>

<style>
/* 全局主题 / 壁纸 / 玻璃关闭 / 平板覆盖：必须放在非 scoped 块，并用 .words-page 限定作用域 */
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

html[data-theme="dark"] .words-page .rare-banner,
html.has-photo.photo-dark .words-page .rare-banner {
  border-color: rgba(245, 189, 86, .34);
  background-image: linear-gradient(135deg, rgba(245, 189, 86, .16), rgba(217, 119, 6, .08) 68%, transparent);
}
html[data-theme="dark"] .words-page .rare-banner-icon,
html.has-photo.photo-dark .words-page .rare-banner-icon {
  background: rgba(245, 189, 86, .22);
  color: #fcd380;
}
html[data-theme="dark"] .words-page .rare-banner-badge,
html.has-photo.photo-dark .words-page .rare-banner-badge,
html[data-theme="dark"] .words-page .summary-rare-link,
html.has-photo.photo-dark .words-page .summary-rare-link,
html[data-theme="dark"] .words-page .row-rare-badge,
html.has-photo.photo-dark .words-page .row-rare-badge,
html[data-theme="dark"] .words-page .row-rare-toggle,
html.has-photo.photo-dark .words-page .row-rare-toggle {
  background: rgba(245, 189, 86, .22);
  border-color: rgba(245, 189, 86, .38);
  color: #fcd88f;
}
html[data-theme="dark"] .words-page .rare-banner-cta,
html.has-photo.photo-dark .words-page .rare-banner-cta {
  background: linear-gradient(135deg, #f2b441, #e8972c);
  color: #1c1917;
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

html.glass-off .words-page .word-sheet,
html.glass-off .words-page .rare-banner {
  background-color: var(--surface);
  background-image: none;
}

html.is-wide .words-page .words-heading { margin-left: 28rpx; }
html.is-wide .words-page .words-heading .top-title { font-size: 38rpx; }
html.is-wide .words-page .scope-card,
html.is-wide .words-page .rare-banner,
html.is-wide .words-page .words-controls,
html.is-wide .words-page .word-sheet { max-width: 1080px; }
html.is-wide .words-page .scope-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14rpx 28rpx;
}
html.is-wide .words-page .scope-row { min-width: 0; }
html.is-wide .words-page .word-sheet {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
html.is-wide .words-page .word-row { min-width: 0; padding: 18rpx 26rpx; }
html.is-wide .words-page .word-row:nth-child(-n+2) { border-top: 0; }
html.is-wide .words-page .word-row:nth-child(even) { border-left: 1rpx solid var(--sheet-line); }
html.is-wide .words-page .row-empty { grid-column: 1 / -1; }
html.is-wide .words-page .row-word { font-size: 36rpx; }
html.is-wide .words-page .row-meaning { font-size: 24rpx; }
</style>
