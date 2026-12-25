<template>
  <view class="page">
    <view class="page-content">
      <view class="top-bar">
        <button class="icon-button" aria-label="返回" @click="goBack"><AppIcon name="back" :size="25" /></button>
        <view class="mistake-heading"><view class="top-title">错题本</view><view class="top-subtitle">{{ items.length }} 个词等待攻克</view></view>
        <view class="mistake-total serif">{{ items.length }}</view>
      </view>

      <!-- 悬赏通缉榜独立于活跃错题本：只要历史永久账本有错词就展示 -->
      <view v-if="wantedSummary.totalWrongWords > 0" class="wanted-card glass-card fade-up">
        <view class="wanted-head">
          <view class="wanted-badge">
            <AppIcon name="target" :size="18" />
            <text>悬赏通缉榜 · 清剿宿敌</text>
          </view>
          <text class="wanted-cap serif">Top {{ nemesisPoolCount }}</text>
        </view>
        <view class="wanted-copy">
          永久记录所有曾错词，移出错题本或重置课程都不会清零。本次将抽出最顽固的 {{ nemesisPoolCount }} 词集中清剿（上限 30 词）。
        </view>
        <view class="wanted-stats">
          <view class="wanted-stat is-nemesis">
            <text class="stat-num serif">{{ wantedSummary.nemesisCount }}</text>
            <text class="stat-label">宿敌 (≥5次)</text>
          </view>
          <view class="wanted-stat is-habitual">
            <text class="stat-num serif">{{ wantedSummary.habitualCount }}</text>
            <text class="stat-label">惯犯 (3-4次)</text>
          </view>
          <view class="wanted-stat is-pool">
            <text class="stat-num serif">{{ nemesisPoolCount }}</text>
            <text class="stat-label">本次清剿词</text>
          </view>
        </view>
        <button class="primary-button wanted-button" @click="startNemesis">清剿宿敌</button>
      </view>

      <view v-if="items.length" class="mistakes-content">
        <view class="practice-card glass-card">
          <view><view class="practice-title">把薄弱点变成得分点</view><view class="top-subtitle">答“认识”后自动移出错题本</view></view>
          <button class="primary-button practice-button" @click="startPractice">开始专练</button>
        </view>

        <view class="sort-bar">
          <text class="sort-label">排序</text>
          <view class="sort-pills">
            <button
              class="sort-pill"
              :class="{ on: sortMode === 'recent' }"
              :aria-pressed="sortMode === 'recent'"
              @click="sortMode = 'recent'"
            >
              最近出错
            </button>
            <button
              class="sort-pill"
              :class="{ on: sortMode === 'stubborn' }"
              :aria-pressed="sortMode === 'stubborn'"
              @click="sortMode = 'stubborn'"
            >
              按顽固度
            </button>
          </view>
        </view>

        <view class="mistake-list">
          <view v-for="item in items" :key="item.word.id" class="mistake-card glass-card">
            <view class="word-row">
              <view class="word-copy">
                <view class="word serif">{{ item.word.word }}</view>
                <view class="phonetic serif">{{ item.word.phonetic }} · {{ item.word.pos }}</view>
              </view>
              <button class="icon-button sound" aria-label="播放发音" @click="speak(item.word.word).catch(() => undefined)"><AppIcon name="volume" :size="23" /></button>
            </view>
            <view class="meaning">{{ item.word.meaning }}</view>
            <view class="card-footer">
              <view class="mistake-meta">
                <text v-if="item.badge.level !== 'none'" class="stubborn-badge" :class="`is-${item.badge.level}`">{{ item.badge.label }}</text>
                <text>Unit {{ item.word.unit }}</text>
                <text>{{ sourceLabel(item.record.sources) }}</text>
              </view>
              <button class="remove-button" aria-label="移出错题本" @click="confirmRemove(item.word.id)"><AppIcon name="trash" :size="20" /></button>
            </view>
          </view>
        </view>
      </view>

      <view v-else class="empty glass-card fade-up" :class="{ 'has-wanted': wantedSummary.totalWrongWords > 0 }">
        <view class="empty-icon"><AppIcon name="sparkles" :size="44" /></view>
        <view class="empty-title">{{ wantedSummary.totalWrongWords > 0 ? '当前错题已清空' : '这里没有负担' }}</view>
        <view class="empty-copy">
          {{ wantedSummary.totalWrongWords > 0
            ? '活跃错题本暂时没有待攻克词；你仍可从上方「悬赏通缉榜」随时清剿历史顽固词。'
            : '学习和测验中的错误会自动出现在这里。' }}
        </view>
        <button class="primary-button" @click="goBack">返回首页</button>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { onShow } from '@dcloudio/uni-app';
import AppIcon from '@/components/AppIcon.vue';
import { useProgressStore } from '@/stores/progress';
import { useTTS } from '@/composables/useTTS';
import type { WordItem } from '@/utils/quiz';
import type { MistakeItem, MistakeSource } from '@/utils/storage';
import { getWordById } from '@/utils/wordLookup';
import { getStubbornBadge, summarizeWanted, type StubbornBadge } from '@/utils/wrongStats';

interface MistakeEntry {
  record: MistakeItem;
  word: WordItem;
  totalWrong: number;
  badge: StubbornBadge;
}

const store = useProgressStore();
const { speak } = useTTS();
if (!store.loaded) store.init();
onShow(() => store.reload());

const sortMode = ref<'recent' | 'stubborn'>('recent');

const wantedSummary = computed(() => summarizeWanted(store.wrongCounts));
const nemesisPoolCount = computed(() => store.nemesisPool.length);

const items = computed<MistakeEntry[]>(() => {
  const entries: MistakeEntry[] = [];
  for (const record of store.mistakes) {
    const word = getWordById(record.wordId);
    if (!word) continue;
    const totalWrong = Math.max(store.wrongCountOf(word.id), record.wrongCount);
    entries.push({
      record,
      word,
      totalWrong,
      badge: getStubbornBadge(totalWrong)
    });
  }
  if (sortMode.value === 'stubborn') {
    return entries.sort((a, b) => (
      b.totalWrong - a.totalWrong
      || b.record.lastWrongAt - a.record.lastWrongAt
      || a.word.id - b.word.id
    ));
  }
  return entries.sort((a, b) => (
    b.record.lastWrongAt - a.record.lastWrongAt
    || b.totalWrong - a.totalWrong
    || a.word.id - b.word.id
  ));
});

const sourceNames: Record<MistakeSource, string> = { study: '学习', quiz: '测验', spelling: '拼写' };
function sourceLabel(sources: MistakeSource[]) { return sources.map((source) => sourceNames[source]).join(' / '); }
function startPractice() { uni.navigateTo({ url: '/pages/study/study?mode=mistakes' }); }
function startNemesis() { uni.navigateTo({ url: '/pages/study/study?mode=nemesis' }); }
function confirmRemove(wordId: number) {
  uni.showModal({
    title: '移出错题本？',
    content: '学习进度与历史错次记录不会受到影响。',
    success: (result) => { if (result.confirm) store.removeMistake(wordId); }
  });
}
function goBack() { uni.navigateBack({ delta: 1, fail: () => uni.reLaunch({ url: '/pages/index/index' }) }); }
</script>

<style scoped>
.mistake-heading { flex: 1; margin-left: 22rpx; }
.mistake-total { color: var(--danger); font-size: 37rpx; }

/* 悬赏通缉榜卡片 */
.wanted-card {
  margin-bottom: 22rpx;
  padding: 28rpx;
  border-color: rgba(215, 76, 100, .28);
  background-image: linear-gradient(135deg, rgba(215, 76, 100, .10), rgba(235, 134, 42, .06) 58%, transparent);
}
.wanted-head { display: flex; align-items: center; justify-content: space-between; gap: 16rpx; }
.wanted-badge {
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
  padding: 7rpx 16rpx;
  border-radius: 999rpx;
  background: rgba(215, 76, 100, .14);
  color: #be2f49;
  font-size: 21rpx;
  font-weight: 760;
}
.wanted-cap { color: var(--danger); font-size: 28rpx; font-weight: 700; }
.wanted-copy { margin-top: 14rpx; color: var(--text-secondary); font-size: 22rpx; line-height: 1.55; }
.wanted-stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12rpx;
  margin-top: 20rpx;
}
.wanted-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4rpx;
  padding: 14rpx 10rpx;
  border-radius: 18rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
}
.stat-num { font-size: 34rpx; font-weight: 750; font-variant-numeric: tabular-nums; line-height: 1.15; }
.stat-label { color: var(--text-secondary); font-size: 18rpx; font-weight: 600; }
.wanted-stat.is-nemesis .stat-num { color: #c72e49; }
.wanted-stat.is-habitual .stat-num { color: #c96214; }
.wanted-stat.is-pool .stat-num { color: var(--accent-ink); }
.wanted-button { width: 100%; margin-top: 20rpx; }

.practice-card { padding: 28rpx; }
.practice-title { margin-bottom: 8rpx; font-size: 29rpx; font-weight: 720; }
.practice-button { width: 100%; margin-top: 22rpx; }

/* 排序切换胶囊 */
.sort-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16rpx;
  margin-top: 24rpx;
}
.sort-label { color: var(--text-secondary); font-size: 21rpx; font-weight: 680; }
.sort-pills { display: inline-flex; align-items: center; gap: 10rpx; }
.sort-pill {
  height: 54rpx;
  margin: 0;
  padding: 0 22rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 21rpx;
  font-weight: 650;
  line-height: 54rpx;
  transition: background 160ms ease, color 160ms ease, border-color 160ms ease, transform 120ms ease;
}
.sort-pill::after { border: 0; }
.sort-pill:active { transform: scale(.96); }
.sort-pill.on {
  border-color: transparent;
  background: var(--accent-gradient);
  color: var(--accent-contrast);
  box-shadow: 4rpx 6rpx 16rpx var(--glow);
}

.mistake-list { display: flex; flex-direction: column; gap: 20rpx; margin-top: 18rpx; }
.mistake-card {
  padding: 28rpx;
  content-visibility: auto;
  contain-intrinsic-size: auto 240rpx;
}
.word-row { display: flex; align-items: center; justify-content: space-between; gap: 14rpx; }
.word-copy { flex: 1; min-width: 0; }
.word { font-size: 46rpx; font-weight: 700; overflow-wrap: anywhere; }
.phonetic { margin-top: 10rpx; color: var(--text-secondary); font-size: 24rpx; }
.sound { width: 68rpx; height: 68rpx; color: var(--accent-ink); }
.meaning { margin-top: 24rpx; font-size: 30rpx; line-height: 1.5; }
.card-footer { display: flex; align-items: center; justify-content: space-between; gap: 14rpx; margin-top: 24rpx; padding-top: 20rpx; border-top: 1rpx solid var(--line); }
.mistake-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 12rpx 16rpx; color: var(--text-secondary); font-size: 20rpx; }

/* 顽固度分级标签：watch 浅琥珀 / habitual 醒目橙 / nemesis 警示红 */
.stubborn-badge {
  display: inline-flex;
  align-items: center;
  padding: 4rpx 14rpx;
  border-radius: 999rpx;
  font-size: 19rpx;
  font-weight: 720;
  line-height: 1.35;
  border: 1rpx solid transparent;
}
.stubborn-badge.is-watch {
  background: rgba(217, 152, 42, .16);
  border-color: rgba(217, 152, 42, .30);
  color: #9e6508;
}
.stubborn-badge.is-habitual {
  background: rgba(235, 118, 30, .18);
  border-color: rgba(235, 118, 30, .36);
  color: #b84f07;
}
.stubborn-badge.is-nemesis {
  background: rgba(215, 76, 100, .18);
  border-color: rgba(215, 76, 100, .38);
  color: #b5243e;
}

.remove-button { flex: 0 0 auto; width: 58rpx; height: 58rpx; display: flex; align-items: center; justify-content: center; padding: 0; border-radius: 18rpx; background: var(--surface-soft); color: var(--text-secondary); }
.empty { margin-top: 16vh; padding: 48rpx 34rpx; text-align: center; }
.empty.has-wanted { margin-top: 28rpx; }
.empty-icon { width: 106rpx; height: 106rpx; display: flex; align-items: center; justify-content: center; margin: 0 auto 24rpx; border-radius: 34rpx; background: var(--surface-soft); color: var(--accent-ink); }
.empty-title { font-size: 38rpx; font-weight: 750; }
.empty-copy { margin: 20rpx 0 30rpx; color: var(--text-secondary); font-size: 24rpx; line-height: 1.6; }

/* 深色模式 / 深色壁纸：提升暖色与红色标签对比度 */
html[data-theme="dark"] .wanted-card,
html.has-photo.photo-dark .wanted-card {
  border-color: rgba(255, 130, 149, .30);
  background-image: linear-gradient(135deg, rgba(255, 110, 136, .16), rgba(245, 152, 66, .10) 58%, transparent);
}
html[data-theme="dark"] .wanted-badge,
html.has-photo.photo-dark .wanted-badge {
  background: rgba(255, 118, 142, .22);
  color: #ffb2bf;
}
html[data-theme="dark"] .wanted-stat.is-nemesis .stat-num,
html.has-photo.photo-dark .wanted-stat.is-nemesis .stat-num { color: #ff8ea1; }
html[data-theme="dark"] .wanted-stat.is-habitual .stat-num,
html.has-photo.photo-dark .wanted-stat.is-habitual .stat-num { color: #ffb36b; }
html[data-theme="dark"] .stubborn-badge.is-watch,
html.has-photo.photo-dark .stubborn-badge.is-watch {
  background: rgba(239, 189, 107, .20);
  border-color: rgba(239, 189, 107, .34);
  color: #f6cf8a;
}
html[data-theme="dark"] .stubborn-badge.is-habitual,
html.has-photo.photo-dark .stubborn-badge.is-habitual {
  background: rgba(251, 146, 60, .24);
  border-color: rgba(251, 146, 60, .42);
  color: #ffc085;
}
html[data-theme="dark"] .stubborn-badge.is-nemesis,
html.has-photo.photo-dark .stubborn-badge.is-nemesis {
  background: rgba(255, 112, 136, .26);
  border-color: rgba(255, 112, 136, .46);
  color: #ffb0be;
}

/* 关闭玻璃质感：保留实底卡片可读性 */
html.glass-off .wanted-card {
  background-color: var(--surface);
  background-image: none;
}

/* 平板：错题卡片双列，通缉榜与开始专练改成横条，减少一屏占用 */
html.is-wide .mistake-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 20rpx;
  align-items: start;
}
html.is-wide .mistake-card { min-width: 0; }
html.is-wide .practice-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24rpx;
}
html.is-wide .practice-button {
  width: auto;
  min-width: 220rpx;
  margin-top: 0;
  padding-left: 32rpx;
  padding-right: 32rpx;
}
html.is-wide .wanted-card {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  grid-template-areas:
    "head stats"
    "copy stats"
    "btn btn";
  align-items: center;
  gap: 12rpx 28rpx;
}
html.is-wide .wanted-head { grid-area: head; }
html.is-wide .wanted-copy { grid-area: copy; margin-top: 0; }
html.is-wide .wanted-stats { grid-area: stats; min-width: 340px; margin-top: 0; }
html.is-wide .wanted-button { grid-area: btn; width: auto; justify-self: end; min-width: 220rpx; margin-top: 6rpx; }
</style>
