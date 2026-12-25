<template>
  <view class="page mistakes-page">
    <view class="page-content">
      <view class="top-bar">
        <button class="icon-button" aria-label="返回" @click="goBack"><AppIcon name="back" :size="25" /></button>
        <view class="mistake-heading">
          <view class="top-title">{{ activeTab === 'mistakes' ? '错题本' : '易混词对' }}</view>
          <view class="top-subtitle">
            {{ activeTab === 'mistakes' ? `${items.length} 个词等待攻克` : `${confusableList.length} 组易混词对` }}
          </view>
        </view>
        <view class="mistake-total serif" :class="{ 'is-confusable': activeTab === 'confusables' }">
          {{ activeTab === 'mistakes' ? items.length : confusableList.length }}
        </view>
      </view>

      <!-- 顶部视图切换胶囊 -->
      <view class="mistakes-tabs" role="tablist" aria-label="错题与易混词切换">
        <button
          class="mistakes-tab"
          :class="{ on: activeTab === 'mistakes' }"
          role="tab"
          :aria-selected="activeTab === 'mistakes'"
          @click="activeTab = 'mistakes'"
        >
          <text>错题本</text>
          <text class="tab-count serif">{{ items.length }}</text>
        </button>
        <button
          class="mistakes-tab"
          :class="{ on: activeTab === 'confusables' }"
          role="tab"
          :aria-selected="activeTab === 'confusables'"
          @click="activeTab = 'confusables'"
        >
          <text>易混词对</text>
          <text class="tab-count serif">{{ confusableList.length }}</text>
        </button>
      </view>

      <!-- 错题本视图 -->
      <view v-if="activeTab === 'mistakes'" class="tab-view">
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

        <!-- 轻量直达入口：熟词僻义攻坚 -->
        <button class="rare-entry glass-card fade-up" @click="startRare">
          <view class="rare-entry-icon"><AppIcon name="sparkles" :size="20" /></view>
          <view class="rare-entry-copy">
            <view class="rare-entry-title">
              <text>熟词僻义攻坚</text>
              <text class="rare-entry-count serif">{{ rareCount }} 词</text>
            </view>
            <view class="rare-entry-sub">专练真题高频“熟词生义”，避免望文生义丢分</view>
          </view>
          <text class="rare-entry-cta">去攻坚</text>
        </button>

        <!-- 轻量直达工具条：错题磨耳朵 + 魔性串词小剧场 -->
        <view class="mistake-tools fade-up" :class="{ 'is-single': !canOpenStoryTheater }">
          <button class="mistake-tool-btn is-radio" @click="openRadioMistakes">
            <AppIcon name="music" :size="18" />
            <text class="mistake-tool-text">错题磨耳朵</text>
          </button>
          <button
            v-if="canOpenStoryTheater"
            class="mistake-tool-btn is-story"
            @click="showStoryTheater = true"
          >
            <AppIcon name="sparkles" :size="18" />
            <text class="mistake-tool-text">用错词编小剧场</text>
          </button>
        </view>

        <view v-if="items.length" class="mistakes-content">
          <view class="practice-card glass-card">
            <view>
              <view class="practice-title">把薄弱点变成得分点</view>
              <view class="top-subtitle">答“认识”后自动移出错题本</view>
            </view>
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
                  <view class="word-line">
                    <text class="word serif">{{ item.word.word }}</text>
                    <text v-if="item.rare" class="rare-badge">僻义</text>
                  </view>
                  <view class="phonetic serif">{{ item.word.phonetic }} · {{ item.word.pos }}</view>
                </view>
                <button class="icon-button sound" aria-label="播放发音" @click="speak(item.word.word).catch(() => undefined)">
                  <AppIcon name="volume" :size="23" />
                </button>
              </view>
              <view class="meaning">{{ item.word.meaning }}</view>
              <view v-if="item.rare" class="mistake-rare-hint">
                <text class="rare-hint-tag">考研常考</text>
                <text class="rare-hint-text">{{ item.rare.highlight }}</text>
              </view>
              <view class="card-footer">
                <view class="mistake-meta">
                  <text v-if="item.badge.level !== 'none'" class="stubborn-badge" :class="`is-${item.badge.level}`">{{ item.badge.label }}</text>
                  <text>Unit {{ item.word.unit }}</text>
                  <text>{{ sourceLabel(item.record.sources) }}</text>
                </view>
                <view class="card-footer-actions">
                  <button
                    class="mistake-ai-btn"
                    :aria-label="`AI 助记 ${item.word.word}`"
                    @click.stop="openAiHelper(item.word)"
                  >
                    <AppIcon name="sparkles" :size="13" />
                    <text class="mistake-ai-text">AI 助记</text>
                  </button>
                  <button class="remove-button" aria-label="移出错题本" @click="confirmRemove(item.word.id)">
                    <AppIcon name="trash" :size="20" />
                  </button>
                </view>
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
          <view class="empty-actions">
            <button class="primary-button" @click="goBack">返回首页</button>
          </view>
        </view>
      </view>

      <!-- 易混词对视图 -->
      <view v-else class="tab-view">
        <template v-if="confusableList.length">
          <view class="confusable-hero glass-card fade-up">
            <view class="hero-copy-wrap">
              <view class="hero-badge">
                <AppIcon name="review" :size="18" />
                <text>成对辨析专练</text>
              </view>
              <view class="hero-copy">
                自动标出差异字符，把容易看串的形近双胞胎放在一起对比辨析，一次彻底分清。
              </view>
            </view>
            <view class="hero-stats">
              <view class="hero-stat is-twin">
                <text class="stat-num serif">{{ visualTwinCount }}</text>
                <text class="stat-label">形近双胞胎</text>
              </view>
              <view class="hero-stat is-total">
                <text class="stat-num serif">{{ confusableList.length }}</text>
                <text class="stat-label">易混总对数</text>
              </view>
            </view>
            <button class="primary-button hero-button" @click="startConfusables">成对辨析专练</button>
          </view>

          <view class="confusable-list">
            <view v-for="pair in confusableList" :key="pair.key" class="confusable-card glass-card">
              <view class="confusable-head">
                <view class="confusable-tags">
                  <text class="twin-badge" :class="pair.visualTwin ? 'is-twin' : 'is-record'">
                    {{ pair.visualTwin ? '形近双胞胎' : '易混记录' }}
                  </text>
                  <text class="confuse-count">混淆 {{ pair.count }} 次</text>
                </view>
                <button
                  class="remove-button"
                  aria-label="删除易混词对"
                  @click="confirmRemovePair(pair.key)"
                >
                  <AppIcon name="trash" :size="18" />
                </button>
              </view>

              <view class="pair-grid">
                <view class="pair-side">
                  <view class="pair-word-row">
                    <view class="diff-word serif">
                      <text
                        v-for="(seg, idx) in pair.diff.targetSegments"
                        :key="`a-${idx}`"
                        :class="seg.same ? 'diff-same' : 'diff-diff'"
                      >{{ seg.text }}</text>
                    </view>
                    <button
                      class="pair-sound"
                      :aria-label="`播放 ${pair.wordA.word} 发音`"
                      @click.stop="speak(pair.wordA.word).catch(() => undefined)"
                    >
                      <AppIcon name="volume" :size="18" />
                    </button>
                  </view>
                  <view class="pair-meaning">
                    <text v-if="pair.wordA.pos" class="pair-pos">{{ pair.wordA.pos }}</text>
                    <text>{{ pair.wordA.meaning }}</text>
                  </view>
                </view>

                <view class="pair-divider" aria-hidden="true">
                  <text class="pair-vs serif">VS</text>
                </view>

                <view class="pair-side">
                  <view class="pair-word-row">
                    <view class="diff-word serif">
                      <text
                        v-for="(seg, idx) in pair.diff.otherSegments"
                        :key="`b-${idx}`"
                        :class="seg.same ? 'diff-same' : 'diff-diff'"
                      >{{ seg.text }}</text>
                    </view>
                    <button
                      class="pair-sound"
                      :aria-label="`播放 ${pair.wordB.word} 发音`"
                      @click.stop="speak(pair.wordB.word).catch(() => undefined)"
                    >
                      <AppIcon name="volume" :size="18" />
                    </button>
                  </view>
                  <view class="pair-meaning">
                    <text v-if="pair.wordB.pos" class="pair-pos">{{ pair.wordB.pos }}</text>
                    <text>{{ pair.wordB.meaning }}</text>
                  </view>
                </view>
              </view>
            </view>
          </view>
        </template>

        <view v-else class="empty glass-card fade-up">
          <view class="empty-icon"><AppIcon name="review" :size="44" /></view>
          <view class="empty-title">暂无易混词对</view>
          <view class="empty-copy">
            刷题或测验选错时会自动记录易混词对，并识别拼写相近的形近双胞胎。去多练几轮，再来这里集中辨析吧。
          </view>
          <view class="empty-actions">
            <button class="primary-button" @click="goBack">返回首页刷词</button>
            <button class="ghost-button" @click="startRare">熟词僻义攻坚（{{ rareCount }} 词）</button>
          </view>
        </view>
      </view>
    </view>

    <StoryTheaterModal
      :open="showStoryTheater"
      @close="showStoryTheater = false"
    />

    <WordAiHelperModal
      :open="aiHelperOpen"
      :word="aiWord"
      @close="aiHelperOpen = false"
    />
  </view>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { onLoad, onShow } from '@dcloudio/uni-app';
import AppIcon from '@/components/AppIcon.vue';
import StoryTheaterModal from '@/components/StoryTheaterModal.vue';
import WordAiHelperModal from '@/components/WordAiHelperModal.vue';
import { getRareMeaning, getRareMeaningWords, type RareMeaningInfo } from '@/data/rareMeanings';
import { useProgressStore } from '@/stores/progress';
import { useTTS } from '@/composables/useTTS';
import { diffWordChars, type ConfusablePairRecord, type WordDiffSegment } from '@/utils/confusables';
import type { WordItem } from '@/utils/quiz';
import type { MistakeItem, MistakeSource } from '@/utils/storage';
import { getWordById } from '@/utils/wordLookup';
import { getStubbornBadge, summarizeWanted, type StubbornBadge } from '@/utils/wrongStats';

interface MistakeEntry {
  record: MistakeItem;
  word: WordItem;
  totalWrong: number;
  badge: StubbornBadge;
  rare: RareMeaningInfo | null;
}

interface ConfusableEntry extends ConfusablePairRecord {
  wordA: WordItem;
  wordB: WordItem;
  diff: {
    targetSegments: WordDiffSegment[];
    otherSegments: WordDiffSegment[];
  };
}

const store = useProgressStore();
const { speak } = useTTS();
if (!store.loaded) store.init();
onShow(() => store.reload());

const activeTab = ref<'mistakes' | 'confusables'>('mistakes');
const sortMode = ref<'recent' | 'stubborn'>('recent');
const showStoryTheater = ref(false);
const aiHelperOpen = ref(false);
const aiWord = ref<WordItem | null>(null);
const rareCount = getRareMeaningWords().length;

onLoad((query) => {
  if (query?.tab === 'confusables') {
    activeTab.value = 'confusables';
  }
});

const wantedSummary = computed(() => summarizeWanted(store.wrongCounts));
const nemesisPoolCount = computed(() => store.nemesisPool.length);
const canOpenStoryTheater = computed(() => items.value.length > 0 || wantedSummary.value.totalWrongWords > 0);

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
      badge: getStubbornBadge(totalWrong),
      rare: getRareMeaning(word.word)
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

const confusableList = computed<ConfusableEntry[]>(() => (
  store.confusableWords.map((item) => ({
    ...item,
    diff: diffWordChars(item.wordA.word, item.wordB.word)
  }))
));

const visualTwinCount = computed(() => (
  confusableList.value.reduce((count, pair) => count + (pair.visualTwin ? 1 : 0), 0)
));

const sourceNames: Record<MistakeSource, string> = { study: '学习', quiz: '测验', spelling: '拼写' };
function sourceLabel(sources: MistakeSource[]) { return sources.map((source) => sourceNames[source]).join(' / '); }
function startPractice() { uni.navigateTo({ url: '/pages/study/study?mode=mistakes' }); }
function startNemesis() { uni.navigateTo({ url: '/pages/study/study?mode=nemesis' }); }
function startConfusables() { uni.navigateTo({ url: '/pages/study/study?mode=confusables' }); }
function startRare() { uni.navigateTo({ url: '/pages/study/study?mode=rare' }); }
function openRadioMistakes() { uni.navigateTo({ url: '/pages/radio/radio?source=mistakes' }); }

function openAiHelper(word: WordItem) {
  aiWord.value = word;
  aiHelperOpen.value = true;
}

function confirmRemove(wordId: number) {
  uni.showModal({
    title: '移出错题本？',
    content: '学习进度与历史错次记录不会受到影响。',
    success: (result) => { if (result.confirm) store.removeMistake(wordId); }
  });
}

function confirmRemovePair(key: string) {
  uni.showModal({
    title: '删除这组易混词对？',
    content: '删除后不影响单词本的背诵进度与历史错次记录。',
    success: (result) => { if (result.confirm) store.removeConfusablePair(key); }
  });
}

function goBack() { uni.navigateBack({ delta: 1, fail: () => uni.reLaunch({ url: '/pages/index/index' }) }); }
</script>

<style scoped>
.mistake-heading { flex: 1; margin-left: 22rpx; }
.mistake-total { color: var(--danger); font-size: 37rpx; }
.mistake-total.is-confusable { color: var(--accent-ink); }

/* 顶部视图切换胶囊 */
.mistakes-tabs {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10rpx;
  margin-bottom: 22rpx;
  padding: 8rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
}
.mistakes-tab {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 10rpx;
  height: 64rpx;
  margin: 0;
  padding: 0 20rpx;
  border-radius: 999rpx;
  border: 0;
  background: transparent;
  color: var(--text-secondary);
  font-size: 23rpx;
  font-weight: 680;
  line-height: 64rpx;
  transition: background 180ms ease, color 180ms ease, box-shadow 180ms ease, transform 120ms ease;
}
.mistakes-tab::after { border: 0; }
.mistakes-tab:active { transform: scale(.97); }
.mistakes-tab.on {
  background: var(--accent-gradient);
  color: var(--accent-contrast);
  box-shadow: 4rpx 6rpx 16rpx var(--glow);
}
.tab-count {
  min-width: 34rpx;
  padding: 0 10rpx;
  border-radius: 999rpx;
  background: rgba(127, 127, 150, .16);
  color: inherit;
  font-size: 19rpx;
  font-weight: 700;
  line-height: 32rpx;
  text-align: center;
}
.mistakes-tab.on .tab-count {
  background: rgba(18, 22, 34, .22);
}

/* 悬赏通缉榜卡片 */
.wanted-card {
  margin-bottom: 20rpx;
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

/* 熟词僻义轻量直达条 */
.rare-entry {
  display: flex;
  align-items: center;
  gap: 16rpx;
  width: 100%;
  margin: 0 0 20rpx;
  padding: 20rpx 24rpx;
  text-align: left;
  border-color: rgba(217, 142, 20, .30);
  background-image: linear-gradient(135deg, rgba(245, 179, 54, .12), rgba(217, 119, 6, .04) 68%, transparent);
  color: inherit;
  transition: transform 120ms ease, border-color 160ms ease;
}
.rare-entry::after { border: 0; }
.rare-entry:active { transform: scale(.985); }
.rare-entry-icon {
  flex: 0 0 auto;
  width: 56rpx;
  height: 56rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 18rpx;
  background: rgba(217, 142, 20, .18);
  color: #a96306;
}
.rare-entry-copy { flex: 1; min-width: 0; }
.rare-entry-title { display: flex; align-items: center; gap: 10rpx; font-size: 25rpx; font-weight: 720; line-height: 1.3; }
.rare-entry-count {
  padding: 2rpx 12rpx;
  border-radius: 999rpx;
  background: rgba(217, 142, 20, .16);
  color: #9e5d06;
  font-size: 18rpx;
  font-weight: 700;
}
.rare-entry-sub { margin-top: 4rpx; color: var(--text-secondary); font-size: 20rpx; line-height: 1.4; }
.rare-entry-cta {
  flex: 0 0 auto;
  padding: 8rpx 18rpx;
  border-radius: 999rpx;
  background: linear-gradient(135deg, #d98816, #e8a730);
  color: #ffffff;
  font-size: 20rpx;
  font-weight: 700;
  line-height: 1.35;
}

/* 错题磨耳朵 & 魔性串词小剧场工具条 */
.mistake-tools {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14rpx;
  margin-bottom: 20rpx;
}
.mistake-tools.is-single {
  grid-template-columns: minmax(0, 1fr);
}
.mistake-tool-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10rpx;
  height: 76rpx;
  margin: 0;
  padding: 0 20rpx;
  border-radius: 22rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text);
  font-size: 23rpx;
  font-weight: 700;
  line-height: 1.2;
  transition: transform 120ms ease, opacity 160ms ease;
}
.mistake-tool-btn::after { border: 0; }
.mistake-tool-btn:active { transform: scale(.97); }
.mistake-tool-btn.is-radio {
  border-color: rgba(var(--accent-rgb), .32);
  background: rgba(var(--accent-rgb), .12);
  color: var(--accent-ink);
}
.mistake-tool-btn.is-story {
  border-color: rgba(139, 92, 246, .34);
  background: rgba(139, 92, 246, .12);
  color: #6d28d9;
}
.mistake-tool-text {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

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
.word-line { display: flex; align-items: center; flex-wrap: wrap; gap: 10rpx 14rpx; }
.word { font-size: 46rpx; font-weight: 700; overflow-wrap: anywhere; }
.rare-badge {
  display: inline-flex;
  align-items: center;
  padding: 3rpx 12rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(217, 142, 20, .38);
  background: rgba(245, 179, 54, .18);
  color: #9b5b04;
  font-size: 18rpx;
  font-weight: 740;
  line-height: 1.35;
}
.phonetic { margin-top: 10rpx; color: var(--text-secondary); font-size: 24rpx; }
.sound { width: 68rpx; height: 68rpx; color: var(--accent-ink); }
.meaning { margin-top: 24rpx; font-size: 30rpx; line-height: 1.5; }
.mistake-rare-hint {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 8rpx;
  margin-top: 12rpx;
  padding: 8rpx 14rpx;
  border-radius: 14rpx;
  background: rgba(245, 179, 54, .10);
  border: 1rpx solid rgba(217, 142, 20, .20);
  font-size: 21rpx;
  line-height: 1.45;
}
.rare-hint-tag { color: #a16207; font-weight: 720; }
.rare-hint-text { color: var(--text-secondary); }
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

.card-footer-actions {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  gap: 10rpx;
}
.mistake-ai-btn {
  display: inline-flex;
  align-items: center;
  gap: 5rpx;
  height: 52rpx;
  margin: 0;
  padding: 0 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), .28);
  background: rgba(var(--accent-rgb), .10);
  color: var(--accent-ink);
  line-height: 52rpx;
  transition: transform 120ms ease, opacity 140ms ease;
}
.mistake-ai-btn::after { border: 0; }
.mistake-ai-btn:active { transform: scale(.94); }
.mistake-ai-text {
  font-size: 19rpx;
  font-weight: 700;
  white-space: nowrap;
}

.remove-button {
  flex: 0 0 auto;
  width: 58rpx;
  height: 58rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  margin: 0;
  padding: 0;
  border-radius: 18rpx;
  border: 0;
  background: var(--surface-soft);
  color: var(--text-secondary);
}
.remove-button::after { border: 0; }
.remove-button:active { transform: scale(.94); }

/* 易混词对顶部卡片 */
.confusable-hero {
  margin-bottom: 22rpx;
  padding: 28rpx;
  border-color: rgba(91, 134, 229, .26);
  background-image: linear-gradient(135deg, rgba(91, 134, 229, .10), rgba(139, 92, 246, .06) 60%, transparent);
}
.hero-badge {
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
  padding: 7rpx 16rpx;
  border-radius: 999rpx;
  background: rgba(91, 134, 229, .14);
  color: var(--accent-ink);
  font-size: 21rpx;
  font-weight: 760;
}
.hero-copy { margin-top: 14rpx; color: var(--text-secondary); font-size: 22rpx; line-height: 1.55; }
.hero-stats {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12rpx;
  margin-top: 20rpx;
}
.hero-stat {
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
.hero-stat.is-twin .stat-num { color: #c05621; }
.hero-stat.is-total .stat-num { color: var(--accent-ink); }
.hero-button { width: 100%; margin-top: 20rpx; }

/* 易混词对卡片列表 */
.confusable-list { display: flex; flex-direction: column; gap: 20rpx; }
.confusable-card {
  padding: 24rpx;
  content-visibility: auto;
  contain-intrinsic-size: auto 260rpx;
}
.confusable-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14rpx;
  padding-bottom: 18rpx;
  border-bottom: 1rpx solid var(--line);
}
.confusable-tags { display: flex; flex-wrap: wrap; align-items: center; gap: 10rpx 14rpx; }
.twin-badge {
  display: inline-flex;
  align-items: center;
  padding: 4rpx 14rpx;
  border-radius: 999rpx;
  font-size: 19rpx;
  font-weight: 740;
  line-height: 1.35;
  border: 1rpx solid transparent;
}
.twin-badge.is-twin {
  background: rgba(235, 118, 30, .16);
  border-color: rgba(235, 118, 30, .36);
  color: #b45309;
}
.twin-badge.is-record {
  background: rgba(127, 127, 150, .14);
  border-color: var(--line);
  color: var(--text-secondary);
}
.confuse-count { color: var(--text-secondary); font-size: 20rpx; font-weight: 650; }

.pair-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: stretch;
  gap: 14rpx;
  margin-top: 18rpx;
}
.pair-side {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 10rpx;
  padding: 16rpx;
  border-radius: 18rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
}
.pair-word-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8rpx;
}
.diff-word {
  flex: 1;
  min-width: 0;
  font-size: 32rpx;
  font-weight: 720;
  line-height: 1.28;
  overflow-wrap: anywhere;
}
.diff-same { opacity: .88; }
.diff-diff {
  padding: 0 3rpx;
  border-radius: 6rpx;
  background: rgba(235, 118, 30, .20);
  color: #b84208;
  font-weight: 800;
  text-decoration: underline;
  text-decoration-thickness: 3rpx;
  text-underline-offset: 4rpx;
}
.pair-sound {
  flex: 0 0 auto;
  width: 48rpx;
  height: 48rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  margin: 0;
  padding: 0;
  border-radius: 14rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--accent-ink);
}
.pair-sound::after { border: 0; }
.pair-sound:active { transform: scale(.93); }
.pair-meaning {
  color: var(--text-secondary);
  font-size: 21rpx;
  line-height: 1.48;
  word-break: break-word;
}
.pair-pos { margin-right: 6rpx; color: var(--accent-ink); font-size: 19rpx; font-weight: 700; }
.pair-divider {
  display: flex;
  align-items: center;
  justify-content: center;
}
.pair-vs {
  padding: 6rpx 8rpx;
  border-radius: 999rpx;
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 17rpx;
  font-weight: 750;
  letter-spacing: .8rpx;
  opacity: .78;
}

.empty { margin-top: 12vh; padding: 48rpx 34rpx; text-align: center; }
.empty.has-wanted { margin-top: 28rpx; }
.empty-icon { width: 106rpx; height: 106rpx; display: flex; align-items: center; justify-content: center; margin: 0 auto 24rpx; border-radius: 34rpx; background: var(--surface-soft); color: var(--accent-ink); }
.empty-title { font-size: 38rpx; font-weight: 750; }
.empty-copy { margin: 20rpx 0 30rpx; color: var(--text-secondary); font-size: 24rpx; line-height: 1.6; }
.empty-actions { display: flex; flex-direction: column; gap: 14rpx; align-items: center; }
.empty-actions .primary-button,
.empty-actions .ghost-button { width: 100%; max-width: 420rpx; }
.ghost-button {
  height: 82rpx;
  margin: 0;
  padding: 0 28rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(217, 142, 20, .36);
  background: rgba(245, 179, 54, .12);
  color: #9e5d06;
  font-size: 24rpx;
  font-weight: 680;
  line-height: 82rpx;
}
.ghost-button::after { border: 0; }
.ghost-button:active { transform: scale(.97); }
</style>

<style>
/* 全局主题 / 壁纸 / 玻璃关闭 / 平板覆盖：必须放在非 scoped 块，并用 .mistakes-page 限定作用域 */
html[data-theme="dark"] .mistakes-page .wanted-card,
html.has-photo.photo-dark .mistakes-page .wanted-card {
  border-color: rgba(255, 130, 149, .30);
  background-image: linear-gradient(135deg, rgba(255, 110, 136, .16), rgba(245, 152, 66, .10) 58%, transparent);
}
html[data-theme="dark"] .mistakes-page .wanted-badge,
html.has-photo.photo-dark .mistakes-page .wanted-badge {
  background: rgba(255, 118, 142, .22);
  color: #ffb2bf;
}
html[data-theme="dark"] .mistakes-page .wanted-stat.is-nemesis .stat-num,
html.has-photo.photo-dark .mistakes-page .wanted-stat.is-nemesis .stat-num { color: #ff8ea1; }
html[data-theme="dark"] .mistakes-page .wanted-stat.is-habitual .stat-num,
html.has-photo.photo-dark .mistakes-page .wanted-stat.is-habitual .stat-num { color: #ffb36b; }
html[data-theme="dark"] .mistakes-page .stubborn-badge.is-watch,
html.has-photo.photo-dark .mistakes-page .stubborn-badge.is-watch {
  background: rgba(239, 189, 107, .20);
  border-color: rgba(239, 189, 107, .34);
  color: #f6cf8a;
}
html[data-theme="dark"] .mistakes-page .stubborn-badge.is-habitual,
html.has-photo.photo-dark .mistakes-page .stubborn-badge.is-habitual {
  background: rgba(251, 146, 60, .24);
  border-color: rgba(251, 146, 60, .42);
  color: #ffc085;
}
html[data-theme="dark"] .mistakes-page .stubborn-badge.is-nemesis,
html.has-photo.photo-dark .mistakes-page .stubborn-badge.is-nemesis {
  background: rgba(255, 112, 136, .26);
  border-color: rgba(255, 112, 136, .46);
  color: #ffb0be;
}

html[data-theme="dark"] .mistakes-page .rare-entry,
html.has-photo.photo-dark .mistakes-page .rare-entry {
  border-color: rgba(245, 189, 86, .34);
  background-image: linear-gradient(135deg, rgba(245, 189, 86, .16), rgba(217, 119, 6, .08) 68%, transparent);
}
html[data-theme="dark"] .mistakes-page .rare-entry-icon,
html.has-photo.photo-dark .mistakes-page .rare-entry-icon {
  background: rgba(245, 189, 86, .22);
  color: #fcd380;
}
html[data-theme="dark"] .mistakes-page .rare-entry-count,
html.has-photo.photo-dark .mistakes-page .rare-entry-count,
html[data-theme="dark"] .mistakes-page .rare-badge,
html.has-photo.photo-dark .mistakes-page .rare-badge {
  background: rgba(245, 189, 86, .22);
  border-color: rgba(245, 189, 86, .38);
  color: #fcd88f;
}
html[data-theme="dark"] .mistakes-page .rare-entry-cta,
html.has-photo.photo-dark .mistakes-page .rare-entry-cta {
  background: linear-gradient(135deg, #f2b441, #e8972c);
  color: #1c1917;
}
html[data-theme="dark"] .mistakes-page .mistake-rare-hint,
html.has-photo.photo-dark .mistakes-page .mistake-rare-hint {
  background: rgba(245, 189, 86, .12);
  border-color: rgba(245, 189, 86, .26);
}
html[data-theme="dark"] .mistakes-page .rare-hint-tag,
html.has-photo.photo-dark .mistakes-page .rare-hint-tag {
  color: #fcd380;
}
html[data-theme="dark"] .mistakes-page .ghost-button,
html.has-photo.photo-dark .mistakes-page .ghost-button {
  border-color: rgba(245, 189, 86, .36);
  background: rgba(245, 189, 86, .14);
  color: #fcd88f;
}
html[data-theme="dark"] .mistakes-page .mistake-tool-btn.is-story,
html.has-photo.photo-dark .mistakes-page .mistake-tool-btn.is-story {
  border-color: rgba(167, 139, 250, .40);
  background: rgba(139, 92, 246, .20);
  color: #ddd6fe;
}
html[data-theme="dark"] .mistakes-page .mistake-ai-btn,
html.has-photo.photo-dark .mistakes-page .mistake-ai-btn {
  border-color: rgba(var(--accent-rgb), .38);
  background: rgba(var(--accent-rgb), .18);
  color: var(--accent-ink);
}

html[data-theme="dark"] .mistakes-page .confusable-hero,
html.has-photo.photo-dark .mistakes-page .confusable-hero {
  border-color: rgba(130, 166, 255, .32);
  background-image: linear-gradient(135deg, rgba(96, 140, 245, .16), rgba(160, 118, 250, .10) 60%, transparent);
}
html[data-theme="dark"] .mistakes-page .hero-stat.is-twin .stat-num,
html.has-photo.photo-dark .mistakes-page .hero-stat.is-twin .stat-num {
  color: #ffb878;
}
html[data-theme="dark"] .mistakes-page .twin-badge.is-twin,
html.has-photo.photo-dark .mistakes-page .twin-badge.is-twin {
  background: rgba(251, 146, 60, .24);
  border-color: rgba(251, 146, 60, .42);
  color: #ffc890;
}
html[data-theme="dark"] .mistakes-page .diff-diff,
html.has-photo.photo-dark .mistakes-page .diff-diff {
  background: rgba(251, 146, 60, .26);
  color: #ffd09a;
}

/* 关闭玻璃质感：保留实底卡片可读性 */
html.glass-off .mistakes-page .wanted-card,
html.glass-off .mistakes-page .rare-entry,
html.glass-off .mistakes-page .confusable-hero {
  background-color: var(--surface);
  background-image: none;
}

/* 平板布局 */
html.is-wide .mistakes-page .mistakes-tabs { max-width: 460px; }
html.is-wide .mistakes-page .mistake-list,
html.is-wide .mistakes-page .confusable-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 20rpx;
  align-items: start;
}
html.is-wide .mistakes-page .mistake-card,
html.is-wide .mistakes-page .confusable-card { min-width: 0; }
html.is-wide .mistakes-page .practice-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24rpx;
}
html.is-wide .mistakes-page .practice-button {
  width: auto;
  min-width: 220rpx;
  margin-top: 0;
  padding-left: 32rpx;
  padding-right: 32rpx;
}
html.is-wide .mistakes-page .wanted-card {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  grid-template-areas:
    "head stats"
    "copy stats"
    "btn btn";
  align-items: center;
  gap: 12rpx 28rpx;
}
html.is-wide .mistakes-page .wanted-head { grid-area: head; }
html.is-wide .mistakes-page .wanted-copy { grid-area: copy; margin-top: 0; }
html.is-wide .mistakes-page .wanted-stats { grid-area: stats; min-width: 340px; margin-top: 0; }
html.is-wide .mistakes-page .wanted-button { grid-area: btn; width: auto; justify-self: end; min-width: 220rpx; margin-top: 6rpx; }
html.is-wide .mistakes-page .confusable-hero {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  grid-template-areas:
    "copy stats"
    "btn btn";
  align-items: center;
  gap: 14rpx 28rpx;
}
html.is-wide .mistakes-page .hero-copy-wrap { grid-area: copy; }
html.is-wide .mistakes-page .hero-stats { grid-area: stats; min-width: 260px; margin-top: 0; }
html.is-wide .mistakes-page .hero-button { grid-area: btn; width: auto; justify-self: end; min-width: 220rpx; margin-top: 4rpx; }
</style>
