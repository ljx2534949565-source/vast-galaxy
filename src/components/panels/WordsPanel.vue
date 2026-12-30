<template>
  <view class="words-panel">
    <view class="page-content">
      <view class="top-bar">
        <view>
          <view class="brand serif">Vast<span>·</span>Galaxy</view>
          <view class="top-subtitle">{{ dateLabel }}<text v-if="!lab.ai.network"> · 离线专注模式</text></view>
        </view>
        <view class="top-actions">
          <button class="icon-button" aria-label="设置" @click="openSettings">
            <AppIcon name="gear" :size="24" />
          </button>
        </view>
      </view>

      <view class="home-search">
        <GlobalWordSearch compact placeholder="全局查 2192 词 · 收藏 / 已会 / AI 助记…" />
      </view>

      <view class="hero glass-card fade-up home-hero">
        <view class="eyebrow">YOUR QUIET MOMENT</view>
        <view class="hero-title">{{ tagline }}</view>
        <view class="hero-bottom">
          <text>{{ store.mastered }} / {{ store.total }} 已掌握</text>
          <text>{{ store.masteredPercent }}%</text>
        </view>
        <view class="progress-track"><view class="progress-fill" :style="{ width: `${store.masteredPercent}%` }" /></view>
      </view>

      <view class="countdown glass-card home-count fade-up">
        <text class="countdown-text">距离考研还有</text>
        <text class="countdown-number serif">{{ daysLeft }}</text>
        <text class="countdown-text">天</text>
      </view>

      <view class="stats-grid home-stats">
        <view v-for="item in statCards" :key="item.label" class="stat-card glass-card fade-up">
          <view class="stat-value serif">{{ item.value }}</view>
          <view class="stat-label">{{ item.label }}</view>
          <view class="stat-dot" :style="{ background: item.color }" />
        </view>
      </view>

      <view class="home-block home-block-today">
      <view class="section-head">
        <view class="section-title">今日学习</view>
        <button class="report-pill" aria-label="查看今日战报" @click="openReport">
          <AppIcon name="sparkles" :size="15" />
          <text class="report-pill-text">今日战报</text>
        </button>
      </view>
      <view v-if="entries.length > 0" class="entry-list">
        <button
          v-for="entry in entries"
          :key="entry.key"
          class="entry glass-card fade-up"
          :class="[
            `action-${entry.key}`,
            entry.key === 'new' && nextLessonTemp && nextLessonTemp.level !== 'unlearned'
              ? ['has-temp', `is-temp-${nextLessonTemp.level}`]
              : ''
          ]"
          :style="entry.key === 'new' && nextLessonTemp ? tempCardStyle(nextLessonTemp) : undefined"
          @click="openEntry(entry.key)"
        >
          <view class="entry-icon" :class="entry.key"><AppIcon :name="entry.icon" :size="26" /></view>
          <view class="entry-copy">
            <view class="entry-title-row">
              <text class="entry-title">{{ entry.title }}</text>
              <text
                v-if="entry.key === 'new' && nextLessonTemp && nextLessonTemp.level !== 'unlearned'"
                class="entry-temp-pill"
                :class="`is-${nextLessonTemp.level}`"
                :style="tempBadgeStyle(nextLessonTemp)"
              >{{ nextLessonTemp.icon }} {{ nextLessonTemp.score }}° {{ nextLessonTemp.label }}</text>
            </view>
            <view class="entry-description">{{ entry.description }}</view>
          </view>
          <view v-if="entry.badge !== undefined" class="entry-badge">{{ entry.badge }}</view>
          <text class="entry-arrow">›</text>
        </button>
      </view>
      <!-- 扩展生词库 & 熟词僻义攻坚：主界面一键直达 -->
      <view v-if="homeVis.customLexicon || homeVis.rareMeanings" class="lexicon-special-stack">
        <view v-if="homeVis.customLexicon" class="custom-lexicon-banner glass-card fade-up" role="button" @click="openCustomWords">
          <view class="custom-banner-icon"><AppIcon name="book" :size="24" /></view>
          <view class="custom-banner-copy">
            <view class="custom-banner-title">
              <text>扩展生词库</text>
              <text class="custom-banner-total serif">{{ store.customWordsCount }} 词</text>
            </view>
            <view class="custom-banner-sub">
              <text class="custom-tier-chip is-tier-extended">扩展词 {{ store.extendedWordsCount }}</text>
              <text class="custom-tier-chip is-tier-beyond">超纲词 {{ store.beyondWordsCount }}</text>
              <text class="custom-banner-note">独立存放 · 不占 2192 进度</text>
            </view>
          </view>
          <view class="custom-banner-actions">
            <button
              v-if="store.customWordsCount > 0"
              class="custom-banner-study"
              aria-label="刷扩展生词"
              @click.stop="startCustomPractice"
            >刷词</button>
            <text class="entry-arrow custom-banner-arrow">›</text>
          </view>
        </view>
        <button v-if="homeVis.rareMeanings" class="rare-banner glass-card fade-up" @click="openRarePractice">
          <view class="rare-banner-icon"><AppIcon name="sparkles" :size="24" /></view>
          <view class="rare-banner-copy">
            <view class="rare-banner-title">
              <text>熟词僻义攻坚</text>
              <text class="rare-banner-badge">{{ rareCount }} 词 · 真题高频</text>
            </view>
            <view class="rare-banner-sub">集中攻克阅读里最容易“认识却译错”的熟词生义与避坑提示</view>
          </view>
          <text class="entry-arrow rare-banner-arrow">›</text>
        </button>
      </view>
      <button v-if="homeVis.radio" class="radio-entry glass-card fade-up" aria-label="打开听词电台，躺平磨耳朵" @click="openRadio">
        <view class="radio-entry-icon">
          <AppIcon name="music" :size="24" />
        </view>
        <view class="radio-entry-copy">
          <view class="radio-entry-head">
            <text class="radio-entry-title">听词电台 · 躺平磨耳朵</text>
            <text class="radio-entry-tag">电台</text>
          </view>
          <view class="radio-entry-desc">自动朗读回想 · 闪避 BGM · 暗夜屏保</view>
        </view>
        <text class="entry-arrow radio-entry-arrow">›</text>
      </button>
      <view class="galaxy-hub">
        <button v-if="homeVis.starmap" class="starmap-entry glass-card fade-up" :aria-label="`打开浩瀚星河星图，已点亮 ${starSummary.litCount} 共 ${starSummary.totalCount} 颗星`" @click="openStarMap">
          <view class="starmap-entry-icon">
            <AppIcon name="sparkles" :size="24" />
          </view>
          <view class="starmap-entry-copy">
            <view class="starmap-entry-head">
              <text class="starmap-entry-title">浩瀚星河星图</text>
              <text class="starmap-entry-tag">{{ starSummary.overallPercent }}%</text>
            </view>
            <view class="starmap-entry-desc">已点亮 {{ starSummary.litCount }}/{{ starSummary.totalCount }} 颗星 · 超新星 {{ starSummary.supernovaCount }} 颗</view>
            <view class="starmap-entry-track" aria-hidden="true">
              <view class="starmap-entry-fill" :style="{ transform: `scaleX(${starProgressRatio})` }" />
            </view>
          </view>
          <text class="entry-arrow starmap-entry-arrow">›</text>
        </button>
        <button v-if="homeVis.emergency" class="emergency-entry glass-card fade-up" aria-label="打开考前保命急救包" @click="openEmergency">
          <view class="emergency-entry-icon">
            <AppIcon name="target" :size="24" />
          </view>
          <view class="emergency-entry-copy">
            <view class="emergency-entry-head">
              <text class="emergency-entry-title">考前保命急救包</text>
              <text class="emergency-entry-tag">急救</text>
            </view>
            <view class="emergency-entry-desc">多维紧迫度直击薄弱词 · 刷题/测验/电台</view>
          </view>
          <text class="entry-arrow emergency-entry-arrow">›</text>
        </button>
        <button v-if="homeVis.exam" class="exam-entry glass-card fade-up" aria-label="打开英语二真题工坊" @click="openExam">
          <view class="exam-entry-icon">
            <AppIcon name="book" :size="24" />
          </view>
          <view class="exam-entry-copy">
            <view class="exam-entry-head">
              <text class="exam-entry-title">英语二真题工坊</text>
              <text class="exam-entry-tag">
                {{ exam.generating ? '出题中…' : exam.grading ? '精批中…' : exam.totalUnreadCount > 0 ? (exam.unreadGradedCount > 0 ? '精批就绪' : '新题就绪') : '真题' }}
              </text>
            </view>
            <view class="exam-entry-desc">
              {{ exam.generating
                ? (exam.generatingStatus || 'AI 正在后台命制真题，切页不中断…')
                : exam.grading
                  ? (exam.gradingStatus || 'AI 正在后台精批写译，切页不中断…')
                  : `阅读 / 新题型 / 完形 / 翻译 / 写作 · 已刷 ${exam.totalSubmittedCount} 篇 · 错题 ${exam.wrongQuestions.length} 道` }}
            </view>
          </view>
          <view v-if="exam.totalUnreadCount > 0" class="exam-entry-badge is-unread">
            <text class="exam-unread-dot" aria-hidden="true" />
            <text>NEW</text>
          </view>
          <view v-else-if="exam.wrongQuestions.length > 0" class="exam-entry-badge">{{ exam.wrongQuestions.length }}</view>
          <text class="entry-arrow exam-entry-arrow">›</text>
        </button>
        <button v-if="homeVis.storyTheater" class="story-entry glass-card fade-up" aria-label="打开魔性串词小剧场" @click="openStoryTheater">
          <view class="story-entry-icon">
            <AppIcon name="sparkles" :size="24" />
          </view>
          <view class="story-entry-copy">
            <view class="story-entry-head">
              <text class="story-entry-title">魔性串词小剧场</text>
              <text class="story-entry-tag">
                {{ aiRuntime.storyRunning ? '创作中…' : storyWrongCount > 0 ? `可串 ${storyWrongCount} 错词` : '随机串记' }}
              </text>
            </view>
            <view class="story-entry-desc">把易错词编成上头短剧，点词查义点读</view>
          </view>
          <text class="entry-arrow story-entry-arrow">›</text>
        </button>
        <button
          class="favorites-entry is-compact glass-card fade-up"
          :aria-label="`打开收藏夹与 AI 助记本，${favoriteCount} 词收藏，${aiNoteCount} 条助记`"
          @click="openFavorites"
        >
          <view class="favorites-entry-icon" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
            </svg>
          </view>
          <text class="favorites-entry-title">收藏夹 &amp; AI 助记</text>
          <text class="favorites-entry-meta">⭐ {{ favoriteCount }} · ✨ {{ aiNoteCount }}</text>
          <text class="entry-arrow favorites-entry-arrow">›</text>
        </button>
      </view>
      </view>

      <view class="home-block home-block-heatmap">
        <StudyHeatmap :daily-log="store.dailyLog" :today-key="todayKey" />
      </view>

      <view class="home-block home-block-board">
      <view class="section-title">背诵进度</view>
      <view class="lesson-board glass-card fade-up" :class="`theme-${mode}`">
        <view :key="mode" class="board-deco" aria-hidden="true">
          <view class="deco-orb" />
          <view class="deco-ring" />
          <view class="deco-lines" />
          <view class="deco-stars" />
          <view class="deco-bar" />
          <text class="deco-word">{{ decoWord }}</text>
        </view>
        <view class="board-inner">
        <view class="board-head">
          <view class="board-copy-wrap">
            <view v-if="decoKicker" class="board-kicker">{{ decoKicker }}</view>
            <view class="board-title">{{ boardTitle }}</view>
            <view class="board-copy">{{ boardCopy }}</view>
          </view>
          <view v-if="bestValue !== null" class="board-best">
            <view class="best-line">
              <text class="best-value">{{ bestValue }}</text>
              <text class="best-unit">s/题</text>
            </view>
            <text class="best-label">最快一项</text>
          </view>
        </view>

        <view v-if="frozenLessonCount > 0 || burningLessonCount > 0" class="temp-summary-row">
          <button
            v-if="frozenLessonCount > 0"
            class="temp-summary-pill is-frozen"
            :aria-label="`有 ${frozenLessonCount} 课已冰封待解冻，点击立即解冻最冷课程`"
            @click="openScope(topFrozenLesson!.def.key)"
          >
            <text>🧊 {{ frozenLessonCount }} 课已结冰待解冻</text>
            <text class="temp-summary-cta">去解冻 ›</text>
          </button>
          <view v-if="burningLessonCount > 0" class="temp-summary-pill is-burning">
            <text>🔥 {{ burningLessonCount }} 课炽热</text>
          </view>
        </view>

        <button
          v-if="continueLessonCard"
          class="continue-temp-card has-temp"
          :class="`is-temp-${continueLessonCard.temp.level}`"
          :style="tempCardStyle(continueLessonCard.temp)"
          :aria-label="`继续学习 ${continueLessonCard.title}，${continueLessonCard.subtitle}`"
          @click="openScope(continueLessonCard.key)"
        >
          <view class="continue-temp-copy">
            <view class="continue-temp-head">
              <text class="continue-temp-kicker">{{ continueLessonCard.kicker }}</text>
              <text
                class="continue-temp-badge"
                :class="`is-${continueLessonCard.temp.level}`"
                :style="tempBadgeStyle(continueLessonCard.temp)"
              >{{ continueLessonCard.temp.icon }} {{ continueLessonCard.temp.score }}° · {{ continueLessonCard.badgeText }}</text>
            </view>
            <view class="continue-temp-title">{{ continueLessonCard.title }}</view>
            <view class="continue-temp-sub">{{ continueLessonCard.subtitle }}</view>
          </view>
          <text class="continue-temp-arrow">›</text>
        </button>

        <view class="mode-switch">
          <button
            v-for="item in SCOPE_MODES"
            :key="item.key"
            class="mode-chip"
            :class="{ active: mode === item.key }"
            @click="pickMode(item.key)"
          >{{ item.label }}</button>
        </view>

        <view class="board-grid" :class="`grid-${mode}`">
          <button
            v-for="cell in boardCells"
            :key="cell.key"
            class="board-cell"
            :class="{
              'is-done': cell.done,
              'is-inherited': cell.inherited,
              'is-recommend': cell.recommend,
              'is-active': !cell.done && !cell.inherited && !cell.recommend && cell.left < cell.total,
              'has-temp': !!cell.temp && cell.temp.level !== 'unlearned',
              'is-temp-burning': cell.temp?.level === 'burning',
              'is-temp-frozen': cell.temp?.level === 'frozen'
            }"
            :style="cell.temp ? tempCellStyle(cell.temp) : undefined"
            :aria-label="cellAriaLabel(cell)"
            @click="openScope(cell.key)"
          >
            <text
              v-if="cell.temp && cell.temp.level !== 'unlearned'"
              class="temp-badge"
              :class="`is-${cell.temp.level}`"
              :style="{ color: cell.temp.color }"
              aria-hidden="true"
            >{{ cell.temp.score }}°</text>
            <text class="cell-no">{{ cell.label }}</text>
            <text v-if="cell.best" class="cell-meta">{{ formatBest(cell.best) }}s</text>
            <text v-else-if="cell.temp?.level === 'frozen'" class="cell-meta is-frozen-meta">{{ frozenCellText(cell.temp) }}</text>
            <text v-else-if="mode === 'astra'" class="cell-meta">{{ cell.total }} 词</text>
            <!-- 学完但没留下成绩（比如重置过用时）时别再显示 73/73，那看着像没学 -->
            <text v-else-if="cell.done" class="cell-meta">完成</text>
            <!-- 先做大了 Unit、这批词被带会：绿框显示完成，但不显示分数、不写推荐 -->
            <text v-else-if="cell.inherited" class="cell-meta">完成</text>
            <!-- 词都学过了，但这一块自己还没按整块走过：推荐，而不冒充完成 -->
            <text v-else-if="cell.recommend" class="cell-meta">推荐学习</text>
            <text v-else-if="cell.left < cell.total" class="cell-meta">{{ cell.total - cell.left }}/{{ cell.total }}</text>
            <text v-else-if="mode === 'epic'" class="cell-meta">Unit {{ (cell.id - 1) * EPIC_UNITS + 1 }}–{{ cell.id * EPIC_UNITS }} · {{ cell.total }} 词</text>
            <!-- 拿到称号的块右上角点一颗小圆点：颜色就是那一档的代表色 -->
            <view v-if="cell.rank" class="rank-dot" :style="{ background: cell.rank.dot }" :aria-label="`称号：${cell.rank.title}`" />
          </button>
        </view>
        <view v-if="hasRanks" class="rank-legend">
          <view class="rank-legend-dot" />
          <text>小圆点是这个 {{ noun }} 拿到的称号，颜色对应档位；没学过的块不显示</text>
        </view>
        </view>
      </view>
      </view>

      <view class="home-block home-block-backup">
      <view class="section-title">数据保险箱</view>
      <view class="backup-card glass-card fade-up">
        <view class="backup-copy">
          <view class="backup-title">进度只属于你</view>
          <view class="top-subtitle">本地 JSON 备份，无需登录或联网</view>
        </view>
        <view class="backup-actions">
          <button class="secondary-button" @click="openExport"><AppIcon name="download" :size="20" />导出</button>
          <button class="secondary-button" @click="openImport"><AppIcon name="upload" :size="20" />导入</button>
        </view>
      </view>
      </view>
      <view class="footer-note fade-up">v{{ version }} · SM-2 本地记忆算法 · {{ store.total }} 考研核心词 · 数据留在本机</view>
    </view>

    <view v-if="showBackup" class="modal-mask" @click="showBackup = false">
      <view class="backup-modal glass-card" @click.stop>
        <view class="modal-head">
          <view class="top-title">{{ backupMode === 'export' ? '导出备份' : '导入备份' }}</view>
          <button class="icon-button" @click="showBackup = false"><AppIcon name="close" :size="21" /></button>
        </view>
        <view class="modal-tip">{{ backupMode === 'export' ? '已生成 JSON。可复制保存；H5 同时下载文件。' : '粘贴完整 JSON 后导入，现有学习数据将被替换。' }}</view>
        <textarea v-model="backupText" class="backup-textarea" :readonly="backupMode === 'export'" placeholder="粘贴 Vast Galaxy JSON 备份" maxlength="-1" />
        <button v-if="backupMode === 'export'" class="primary-button" @click="copyBackup">复制 JSON</button>
        <button v-else class="primary-button" :disabled="!backupText.trim()" @click="confirmImport">确认导入</button>
      </view>
    </view>
    <DailyReportModal :open="showReport" :report="dailyReport" :days-left="daysLeft" @close="showReport = false" />
    <CheerBanner :message="cheerMessage" />
  </view>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { onShow } from '@dcloudio/uni-app';
import AppIcon from '@/components/AppIcon.vue';
import GlobalWordSearch from '@/components/GlobalWordSearch.vue';
import StudyHeatmap from '@/components/StudyHeatmap.vue';
import DailyReportModal from '@/components/DailyReportModal.vue';
import CheerBanner from '@/components/CheerBanner.vue';
import { useProgressStore } from '@/stores/progress';
import { useSettingsStore } from '@/stores/settings';
import { useLabStore } from '@/stores/lab';
import { useExamStore } from '@/stores/exam';
import { useAiRuntimeStore } from '@/stores/aiRuntime';
import { downloadBackup, importBackup, normalizeHomeEntryVisibility } from '@/utils/storage';
import { ASTRA_ROUND, CHUNK_SIZE, EPIC_UNITS, SCOPE_MODES, bestOf, doneCount, scopeKey, scopesOf, type ScopeCell, type ScopeMode } from '@/utils/scopes';
import { computeLessonTemperature, computeUnitTemperature, type MemoryTempInfo } from '@/utils/memoryTemp';
import { buildDailyReport, computeStreak } from '@/utils/heatmap';
import { buildStarMap } from '@/utils/starMap';
import { getRareMeaningWords } from '@/data/rareMeanings';
import { getWordById } from '@/utils/wordLookup';
import { pickCheerMessage, type CheerMessage } from '@/utils/cheer';
import { playTapFeedback } from '@/utils/feedback';
import { APP_VERSION } from '@/config/app';
import { useBackOverlay } from '@/utils/backNav';
import { useScrollLock } from '@/utils/scrollLock';

const store = useProgressStore();
const settings = useSettingsStore();
const lab = useLabStore();
const exam = useExamStore();
const aiRuntime = useAiRuntimeStore();
lab.init();
const rareCount = getRareMeaningWords().length;
const homeVis = computed(() => normalizeHomeEntryVisibility(settings.homeEntries));
const storyWrongCount = computed(() => {
  const ids = new Set<string>();
  const todayWrong = store.dailyLog[todayKey.value]?.wrongWords;
  if (todayWrong && typeof todayWrong === 'object') {
    for (const [id, count] of Object.entries(todayWrong)) {
      if (Number(count) > 0 && id) ids.add(String(id));
    }
  }
  for (const item of store.mistakes) {
    if (item && item.wordId != null) ids.add(String(item.wordId));
  }
  for (const [id, count] of Object.entries(store.wrongCounts)) {
    if (Number(count) > 0 && id) ids.add(String(id));
  }
  return ids.size;
});
const version = APP_VERSION;
const showBackup = ref(false);
useBackOverlay(showBackup, () => { showBackup.value = false; }, {
  id: 'words-panel-backup-modal',
  priority: 350,
  scope: 'page'
});
useScrollLock(showBackup, 'words-panel-backup-modal');
const showReport = ref(false);
const cheerMessage = ref<CheerMessage | null>(null);
const backupMode = ref<'export' | 'import'>('export');
const backupText = ref('');
/** 同一个卡片上切换背诵粒度，每个粒度的成绩各存各的 */
const MODE_KEY = 'ky_v1_scope_mode';
const CHEER_STREAK_DAY_KEY = 'ky_v1_cheer_streak_day';
const mode = ref<ScopeMode>(readMode());
function readMode(): ScopeMode {
  try {
    const saved = String(uni.getStorageSync(MODE_KEY) || '');
    return SCOPE_MODES.some((item) => item.key === saved) ? (saved as ScopeMode) : 'lesson';
  } catch {
    return 'lesson';
  }
}
function pickMode(next: ScopeMode) {
  mode.value = next;
  try {
    uni.setStorageSync(MODE_KEY, next);
  } catch {
    // 存不了就只在本次生效，不影响主流程
  }
}
const tempTick = ref(Date.now());
const board = computed(() => store.boardOf(mode.value));
const lessonTempMap = computed<Record<string, MemoryTempInfo>>(() => {
  const now = tempTick.value;
  const map: Record<string, MemoryTempInfo> = {};
  for (const def of scopesOf('lesson')) {
    map[def.key] = computeLessonTemperature(def.words, store.progress, {
      lessonTimeAt: store.scopeTimes[def.key]?.at,
      wrongCounts: store.wrongCounts,
      now
    });
  }
  return map;
});
const unitTempMap = computed<Record<string, MemoryTempInfo>>(() => {
  const now = tempTick.value;
  const map: Record<string, MemoryTempInfo> = {};
  for (const def of scopesOf('unit')) {
    map[def.key] = computeUnitTemperature(def.words, store.progress, {
      lessonTimeAt: store.scopeTimes[def.key]?.at,
      wrongCounts: store.wrongCounts,
      now
    });
  }
  return map;
});
function cellTempOf(key: string): MemoryTempInfo | null {
  if (mode.value === 'lesson') return lessonTempMap.value[key] || null;
  if (mode.value === 'unit') return unitTempMap.value[key] || null;
  return null;
}
const boardCells = computed<Array<ScopeCell & { temp: MemoryTempInfo | null }>>(() =>
  board.value.map((cell) => ({ ...cell, temp: cellTempOf(cell.key) }))
);
const frozenLessonList = computed(() =>
  scopesOf('lesson')
    .map((def) => ({ def, temp: lessonTempMap.value[def.key] }))
    .filter((item): item is { def: ReturnType<typeof scopesOf>[number]; temp: MemoryTempInfo } => !!item.temp && item.temp.level === 'frozen')
    .sort((a, b) => (b.temp.daysSince ?? 0) - (a.temp.daysSince ?? 0))
);
const frozenLessonCount = computed(() => frozenLessonList.value.length);
const topFrozenLesson = computed(() => frozenLessonList.value[0] || null);
const burningLessonCount = computed(() =>
  Object.values(lessonTempMap.value).filter((t) => t.level === 'burning').length
);
const nextLessonTemp = computed<MemoryTempInfo | null>(() => {
  const key = scopeKey('lesson', store.nextLessonPoint.lesson);
  return lessonTempMap.value[key] || null;
});
const continueLessonCard = computed(() => {
  const frozen = topFrozenLesson.value;
  const nextPt = store.nextLessonPoint;
  const nextKey = scopeKey('lesson', nextPt.lesson);
  const nextTemp = lessonTempMap.value[nextKey] || null;

  if (frozen && (!nextTemp || nextTemp.level !== 'burning')) {
    const days = frozen.temp.daysSince ?? 14;
    return {
      key: frozen.def.key,
      kicker: '待解冻课程',
      title: `继续学习 · ${frozen.def.name}`,
      subtitle: days > 0 ? `🧊 冰封 ${days} 天 · 立即解冻唤醒记忆` : '🧊 急需解冻 · 立即回顾巩固',
      badgeText: days > 0 ? `🧊 冰封 ${days} 天` : '🧊 待解冻',
      temp: frozen.temp
    };
  }
  if (nextTemp && (nextTemp.level === 'burning' || nextTemp.level === 'frozen' || nextTemp.level === 'warm' || nextTemp.level === 'cool')) {
    const unitLabel = `Unit ${nextPt.unit} · Lesson ${nextPt.lesson}`;
    const subtitle = nextTemp.level === 'frozen'
      ? `🧊 冰封 ${nextTemp.daysSince ?? 14} 天 · 立即解冻`
      : nextTemp.level === 'burning'
        ? `${nextTemp.shortText} · 趁热巩固效果翻倍`
        : `${nextTemp.shortText} · 接续今日进度`;
    return {
      key: nextKey,
      kicker: '继续学习',
      title: unitLabel,
      subtitle,
      badgeText: nextTemp.shortText,
      temp: nextTemp
    };
  }
  return null;
});
const favoriteCount = computed(() => store.favoriteWordIds.length);
const aiNoteCount = computed(() => store.allAiNoteWordIds.length);
function frozenCellText(temp: MemoryTempInfo): string {
  return temp.daysSince && temp.daysSince > 0 ? `冰封${temp.daysSince}天` : '待解冻';
}
function tempCardStyle(temp: MemoryTempInfo): Record<string, string> | undefined {
  if (temp.level === 'unlearned') return undefined;
  return {
    '--temp-color': temp.color,
    '--temp-border': temp.borderColor,
    '--temp-bg': temp.bgColor,
    borderColor: temp.borderColor,
    backgroundImage: `linear-gradient(145deg, ${temp.bgColor}, transparent 68%)`
  };
}
function tempCellStyle(temp: MemoryTempInfo): Record<string, string> | undefined {
  if (temp.level === 'unlearned') return undefined;
  return {
    '--temp-color': temp.color,
    '--temp-border': temp.borderColor,
    '--temp-bg': temp.bgColor,
    borderColor: temp.borderColor,
    backgroundImage: `linear-gradient(160deg, ${temp.bgColor}, transparent 74%)`
  };
}
function tempBadgeStyle(temp: MemoryTempInfo): Record<string, string> | undefined {
  if (temp.level === 'unlearned') return undefined;
  return {
    color: temp.color,
    backgroundColor: temp.bgColor,
    borderColor: temp.borderColor
  };
}
function cellAriaLabel(cell: ScopeCell & { temp: MemoryTempInfo | null }): string {
  const base = `${cell.label}`;
  if (cell.temp?.level === 'frozen') {
    const days = cell.temp.daysSince && cell.temp.daysSince > 0 ? `冰封 ${cell.temp.daysSince} 天` : '急需解冻';
    return `${base}，记忆温度 ${cell.temp.score} 度，${days}，点击立即解冻`;
  }
  if (cell.temp && cell.temp.level !== 'unlearned') {
    return `${base}，记忆温度 ${cell.temp.score} 度，${cell.temp.label}`;
  }
  return base;
}
const hasRanks = computed(() => board.value.some((cell) => !!cell.rank));
const noun = computed(() => SCOPE_MODES.find((item) => item.key === mode.value)?.label ?? 'Lesson');
/**
 * 首页那句大标题按天轮换：一天换一句，同一个句子不会连着看腻。
 * 用日期算索引而不是随机——同一天里反复进出首页，标题不会一直跳。
 */
const TAGLINES = [
  '让每一次回顾，都恰到好处。',
  '背过的词，终会在考场上回来找你。',
  '一天一点，词汇量自己会长大。',
  '不追速度，只追「确实记住了」。',
  '今天多背的十分钟，是十二月的一份底气。',
  '把陌生的词，一个个变成熟人。',
  '反复见面，才算真的认识。',
  '慢一点也没关系，别停下就行。'
];
const tagline = computed(() => {
  const day = Math.floor(parseDay(todayKey.value).getTime() / 86400000);
  return TAGLINES[Math.abs(day) % TAGLINES.length];
});
/** 卡片背景的巨字水印：epic / astra 用它撑出压迫感，其余模式留空 */
const DECO_WORD: Record<ScopeMode, string> = { lesson: '', unit: '', chunk: '', epic: 'EPIC', astra: 'ASTRA' };
const DECO_KICKER: Record<ScopeMode, string> = { lesson: '', unit: '', chunk: '', epic: 'EPIC TRIAL', astra: 'DEEP SPACE' };
const decoWord = computed(() => DECO_WORD[mode.value]);
const decoKicker = computed(() => DECO_KICKER[mode.value]);
const bestValue = computed(() => bestOf(board.value));
const boardTitle = computed(() => {
  if (mode.value === 'astra') {
    const cell = board.value[0];
    return cell ? `全词总挑战 · 已学 ${cell.total - cell.left} / ${cell.total} 词` : '全词总挑战';
  }
  const noun = SCOPE_MODES.find((item) => item.key === mode.value)?.noun ?? '';
  return `已学完 ${doneCount(board.value)} / ${scopesOf(mode.value).length} ${noun}`;
});
const boardCopy = computed(() => {
  switch (mode.value) {
    case 'unit':
      return '每 4 课为一个 Unit。绿色＝按整个 Unit 走过一轮（不是把 4 课学完就算）；4 课都学完的 Unit 会标「推荐学习」';
    case 'chunk': {
      const chunks = scopesOf('chunk');
      const last = chunks[chunks.length - 1];
      const lastStart = last ? (last.id - 1) * CHUNK_SIZE + 1 : 1;
      const lastEnd = last ? lastStart + last.words.length - 1 : store.total;
      const firstEnd = Math.min(CHUNK_SIZE, store.total);
      const tail = last && last.id > 1 ? `，C${last.id} = 第 ${lastStart}–${lastEnd} 词` : '';
      return `按词库顺序每 ${CHUNK_SIZE} 词分为一组：C1 = 第 1–${firstEnd} 词${tail}；成绩与按课完全独立`;
    }
    case 'epic':
      return '按 Unit 前后对半分：E1 = Unit 1–5（第 1–20 课），E2 = Unit 6–10（第 21–40 课）；适合二轮快速过词';
    case 'astra':
      return `全部 ${store.total} 词随机乱序，每轮抽 ${ASTRA_ROUND} 题；走完一轮记一次成绩，可以反复刷`;
    default:
      return '1–40 对应 Unit 1–10 各 4 课；绿框＝这一课走过一轮、或所属 Unit 先做完带会了它（不计分）；紫色＝学过一部分；4 课都学完但 Unit 没走过会标「推荐学习」';
  }
});

/** 老存档/导入的成绩可能带一长串小数：统一收成两位，去掉末尾的 0 */
function formatBest(value: number): string {
  return String(Number(value.toFixed(2)));
}
function dayKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
function parseDay(value: string) {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, (month || 1) - 1, day || 1);
}

const todayKey = ref(dayKey(new Date()));
const dateLabel = computed(() =>
  new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' }).format(parseDay(todayKey.value))
);

/** 初试首日固定为 12 月倒数第二个周六（2027 考研即 2026-12-19，与教育部公布一致） */
function examDayOf(year: number) {
  const saturdays: number[] = [];
  for (let day = 1; day <= 31; day++) {
    const date = new Date(year, 11, day);
    if (date.getMonth() !== 11) break;
    if (date.getDay() === 6) saturdays.push(day);
  }
  return new Date(year, 11, saturdays[saturdays.length - 2] ?? 19);
}

/** 今年初试已过就自动顺延到下一届，无需手动设置 */
const daysLeft = computed(() => {
  const today = parseDay(todayKey.value);
  let target = examDayOf(today.getFullYear());
  if (today.getTime() > target.getTime()) target = examDayOf(today.getFullYear() + 1);
  return Math.round((target.getTime() - today.getTime()) / 86400000);
});

const dailyReport = computed(() => buildDailyReport(store.dailyLog, todayKey.value, getWordById));
const starSummary = computed(() => buildStarMap({ lessonBoard: store.lessonBoard, allWords: [] }).summary);
const starProgressRatio = computed(() =>
  starSummary.value.totalCount > 0
    ? Math.max(0, Math.min(1, starSummary.value.litCount / starSummary.value.totalCount))
    : 0
);

function maybeShowStreakCheer() {
  if (!settings.cheerEnabled) return;
  const streak = computeStreak(store.dailyLog, todayKey.value).currentStreak;
  if (streak < 3) return;
  try {
    if (String(uni.getStorageSync(CHEER_STREAK_DAY_KEY) || '') === todayKey.value) return;
  } catch {
    return;
  }
  const msg = pickCheerMessage(
    { kind: 'streak', streak },
    {
      cheerEnabled: settings.cheerEnabled,
      cheerStyle: settings.cheerStyle,
      cheerCustom: settings.cheerCustom
    }
  );
  if (!msg) return;
  cheerMessage.value = msg;
  try {
    uni.setStorageSync(CHEER_STREAK_DAY_KEY, todayKey.value);
  } catch {
    // 写入失败不影响本次展示
  }
}

onMounted(() => {
  todayKey.value = dayKey(new Date());
  tempTick.value = Date.now();
  if (!store.loaded) store.init();
  if (!exam.loaded) exam.init();
  maybeShowStreakCheer();
});

onShow(() => {
  todayKey.value = dayKey(new Date());
  tempTick.value = Date.now();
  if (!store.loaded) store.init();
  else store.reload();
  if (!exam.loaded) exam.init();
  maybeShowStreakCheer();
});

const statCards = computed(() => [
  { label: '总词汇', value: Number(store.total) || 0, color: 'var(--accent)' },
  { label: '已掌握', value: Number(store.mastered) || 0, color: '#43b68d' },
  { label: '学习中', value: Number(store.learning) || 0, color: '#d69c4c' },
  { label: '待复习', value: Number(store.dueCount) || 0, color: '#5b9fd6' },
  { label: '错题本', value: Number(store.mistakes.length) || 0, color: '#dc7187' }
]);
const entries = computed(() => {
  const nextTemp = nextLessonTemp.value;
  let newDesc = store.finishedLessons >= 40
    ? '40 Lessons 已全部学完'
    : `Lesson ${store.finishedLessons}/40 · 下一课 U${store.nextLessonPoint.unit} L${store.nextLessonPoint.lesson}`;
  if (nextTemp?.level === 'frozen') {
    const days = nextTemp.daysSince && nextTemp.daysSince > 0 ? `冰封 ${nextTemp.daysSince} 天` : '急需解冻';
    newDesc += ` · 🧊 ${days} · 立即解冻`;
  }
  const vis = homeVis.value;
  return [
    { key: 'review', title: '今日复习', description: '按记忆曲线，巩固到期词汇', icon: 'review', badge: store.dueCount },
    { key: 'new', title: '学新词', description: newDesc, icon: 'book' },
    { key: 'words', title: '看单词', description: '逐词过一遍词义和发音，先看懂再去做题', icon: 'list' },
    { key: 'mistakes', title: '错题本', description: '集中攻克失误 · 悬赏通缉顽固宿敌', icon: 'target', badge: store.mistakes.length },
    { key: 'quiz', title: '快速测验', description: '10 / 20 / 30 题自由挑战', icon: 'quiz' }
  ].filter((item) => vis[item.key as 'review' | 'new' | 'words' | 'mistakes' | 'quiz']);
});

function openReport() {
  void playTapFeedback();
  showReport.value = true;
}
function openRadio() {
  void playTapFeedback();
  uni.navigateTo({ url: '/pages/radio/radio' });
}
function openStarMap() {
  void playTapFeedback();
  uni.navigateTo({ url: '/pages/starmap/starmap' });
}
function openEmergency() {
  void playTapFeedback();
  uni.navigateTo({ url: '/pages/emergency/emergency' });
}
function openExam() {
  void playTapFeedback();
  uni.navigateTo({ url: '/pages/exam/exam' });
}
function openFavorites() {
  void playTapFeedback();
  uni.navigateTo({ url: '/pages/favorites/favorites' });
}
function openCustomWords() {
  void playTapFeedback();
  uni.navigateTo({ url: '/pages/words/words?tab=custom' });
}
function startCustomPractice() {
  void playTapFeedback();
  uni.navigateTo({ url: '/pages/study/study?mode=custom' });
}
function openRarePractice() {
  void playTapFeedback();
  uni.navigateTo({ url: '/pages/study/study?mode=rare' });
}
function openStoryTheater() {
  void playTapFeedback();
  aiRuntime.openStoryModal();
}
function openSettings() {
  uni.navigateTo({ url: '/pages/settings/settings' });
}
function openScope(key: string) {
  uni.navigateTo({ url: `/pages/study/study?mode=new&scope=${encodeURIComponent(key)}` });
}
function openEntry(key: string) {
  const routes: Record<string, string> = {
    review: '/pages/study/study?mode=review',
    new: '/pages/study/study?mode=new',
    words: '/pages/words/words',
    mistakes: '/pages/mistakes/mistakes',
    quiz: '/pages/quiz/quiz'
  };
  uni.navigateTo({ url: routes[key] });
}
function openExport() {
  backupText.value = downloadBackup();
  backupMode.value = 'export';
  showBackup.value = true;
}
function openImport() {
  backupText.value = '';
  backupMode.value = 'import';
  showBackup.value = true;
}
function copyBackup() {
  uni.setClipboardData({ data: backupText.value, success: () => uni.showToast({ title: '备份已复制', icon: 'success' }) });
}
function confirmImport() {
  try {
    const result = importBackup(backupText.value);
    store.reload();
    settings.restore();
    showBackup.value = false;
    uni.showToast({ title: `已恢复 ${result.progressCount} 条进度`, icon: 'none' });
  } catch (error) {
    uni.showModal({ title: '导入失败', content: (error as Error).message, showCancel: false });
  }
}
</script>


<style scoped>
.brand { font-size: 45rpx; font-weight: 700; letter-spacing: -1rpx; }
.brand span { color: var(--accent-ink); }
.top-actions { display: flex; align-items: center; gap: 12rpx; margin-left: auto; }
.page-content .top-bar .icon-button {
  width: 66rpx;
  height: 66rpx;
  margin: 0;
  border-radius: 50%;
  border-color: transparent;
  background: var(--surface-soft);
  box-shadow: none;
  color: var(--text-secondary);
}
.page-content .top-bar .icon-button::before { display: none; }
.home-search { position: relative; z-index: 40; margin-top: 16rpx; }
.hero { padding: 36rpx; margin-top: 16rpx; }
.eyebrow { color: var(--accent-ink); font-size: 18rpx; font-weight: 800; letter-spacing: 4rpx; }
.hero-title { margin-top: 20rpx; font-size: 48rpx; line-height: 1.35; font-weight: 750; letter-spacing: .5rpx; text-wrap: balance; }
.hero-bottom { display: flex; justify-content: space-between; margin-top: 34rpx; color: var(--text-secondary); font-size: 24rpx; }
.progress-track { height: 13rpx; margin-top: 16rpx; border-radius: 20rpx; background: var(--surface-soft); overflow: hidden; box-shadow: inset 2rpx 2rpx 5rpx var(--shadow-dark); }
.progress-fill { height: 100%; min-width: 0; border-radius: inherit; background: var(--accent-track); transition: width 420ms ease; }
.countdown { display: flex; align-items: center; justify-content: center; gap: 14rpx; margin-top: 28rpx; padding: 30rpx 24rpx; }
.countdown-text { color: var(--text-secondary); font-size: 33rpx; font-weight: 650; letter-spacing: 1rpx; }
.countdown-number { font-variant-numeric: tabular-nums; font-size: 62rpx; font-weight: 700; line-height: 1; letter-spacing: -1rpx; background: linear-gradient(135deg, var(--accent), var(--accent-2)); -webkit-background-clip: text; background-clip: text; color: transparent; }
.stats-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 12rpx; margin-top: 24rpx; }
.stat-card { position: relative; min-width: 0; padding: 24rpx 8rpx 20rpx; text-align: center; }
.stat-value { font-size: 37rpx; font-weight: 700; }
.stat-label { margin-top: 8rpx; color: var(--text-secondary); font-size: 20rpx; white-space: nowrap; }
.stat-dot { width: 8rpx; height: 8rpx; margin: 14rpx auto 0; border-radius: 50%; }
.section-head { display: flex; align-items: center; justify-content: space-between; gap: 16rpx; margin: 38rpx 0 20rpx; }
.section-head .section-title { margin: 0; }
.report-pill {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
  margin: 0;
  padding: 10rpx 20rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.34);
  background: linear-gradient(135deg, rgba(var(--accent-rgb), 0.16), rgba(var(--accent-2-rgb), 0.12));
  color: var(--accent-ink);
  font-size: 22rpx;
  font-weight: 720;
  line-height: 1.25;
  box-shadow: 0 6rpx 16rpx -8rpx var(--glow), inset 0 1rpx 0 var(--glass-sheen);
  transition: transform 120ms ease;
}
.report-pill::after { border: 0; }
.report-pill:active { transform: scale(.95); }
.report-pill-text { line-height: 1.25; }
.entry-list { display: flex; flex-direction: column; gap: 18rpx; }
.entry { width: 100%; min-height: 128rpx; display: flex; align-items: center; padding: 22rpx 26rpx; text-align: left; transition: transform 120ms ease; }
.entry:active { transform: scale(.98); }
.entry-icon { width: 76rpx; height: 76rpx; display: flex; align-items: center; justify-content: center; flex: 0 0 auto; border-radius: 22rpx; color: var(--accent-contrast); background: var(--accent-gradient); box-shadow: 6rpx 8rpx 16rpx var(--glow); }
/* 学新词保留主题色图标与连续线性记忆温度；其余 4 张功能卡在非 scoped 样式中采用独立彩色透明玻璃体系 */
.entry-copy { flex: 1; min-width: 0; margin-left: 22rpx; }
.entry-title-row { display: flex; align-items: center; flex-wrap: wrap; gap: 10rpx; }
.entry-title { font-size: 30rpx; font-weight: 720; }
.entry.has-temp {
  border-color: var(--temp-border, var(--line));
}
.entry-temp-pill {
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  border: 1rpx solid transparent;
  font-size: 18rpx;
  font-weight: 720;
  line-height: 1.3;
  font-variant-numeric: tabular-nums;
}
.entry-description { margin-top: 8rpx; color: var(--text-secondary); font-size: 22rpx; }
.entry-badge { min-width: 43rpx; height: 43rpx; line-height: 43rpx; padding: 0 10rpx; border-radius: 22rpx; background: var(--surface-strong); color: var(--accent-ink); text-align: center; font-size: 22rpx; font-weight: 750; }
.entry-arrow { margin-left: 16rpx; color: var(--text-secondary); font-size: 43rpx; }
.radio-entry {
  width: 100%;
  min-height: 118rpx;
  display: flex;
  align-items: center;
  margin: 18rpx 0 0;
  padding: 20rpx 26rpx;
  text-align: left;
  border-color: rgba(var(--accent-rgb), .32);
  background:
    radial-gradient(110% 140% at 0% 0%, rgba(var(--accent-rgb), .18), transparent 58%),
    linear-gradient(135deg, rgba(var(--accent-2-rgb), .12), var(--surface) 64%);
  --fade-delay: 410ms;
  transition: transform 120ms ease;
}
.radio-entry::after { border: 0; }
.radio-entry:active { transform: scale(.98); }
.radio-entry-icon {
  width: 72rpx;
  height: 72rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  border-radius: 22rpx;
  color: var(--accent-contrast);
  background: linear-gradient(145deg, var(--accent-3), var(--accent));
  box-shadow: 6rpx 8rpx 16rpx var(--glow);
}
.radio-entry-copy { flex: 1; min-width: 0; margin-left: 22rpx; }
.radio-entry-head { display: flex; align-items: center; gap: 10rpx; min-width: 0; }
.radio-entry-title {
  min-width: 0;
  font-size: 29rpx;
  font-weight: 740;
  color: var(--text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.radio-entry-tag {
  flex: 0 0 auto;
  padding: 3rpx 11rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), .34);
  background: rgba(var(--accent-rgb), .14);
  color: var(--accent-ink);
  font-size: 18rpx;
  font-weight: 740;
  line-height: 1.25;
}
.radio-entry-desc { margin-top: 7rpx; color: var(--text-secondary); font-size: 21rpx; line-height: 1.35; }
.radio-entry-arrow { color: var(--accent-ink); }
.lesson-board {
  position: relative;
  overflow: hidden;
  padding: 26rpx;
  /* 五套主题只改这一组变量，结构样式共用；换主题时不用重写格子样式 */
  --bd-title: var(--text);
  --bd-copy: var(--text-secondary);
  --bd-line: var(--line);
  --bd-best: var(--success);
  --bd-kicker: var(--accent);
  --bd-chip-bg: var(--surface-soft);
  --bd-chip-fg: var(--text-secondary);
  --bd-chip-active-bg: var(--surface-strong);
  --bd-chip-active-fg: var(--accent);
  --bd-cell-bg: var(--surface-soft);
  --bd-cell-border: var(--line);
  --bd-cell-fg: var(--text-secondary);
  --bd-live-bg: var(--surface);
  --bd-live-border: rgba(var(--accent-rgb), .34);
  --bd-live-fg: var(--accent);
  --bd-done-bg: rgba(67, 182, 141, .16);
  --bd-done-border: rgba(67, 182, 141, .55);
  --bd-done-fg: var(--success);
}
.board-inner { position: relative; z-index: 1; }
.board-deco { position: absolute; inset: 0; z-index: 0; overflow: hidden; border-radius: inherit; pointer-events: none; animation: deco-in 420ms ease both; }
.deco-orb, .deco-ring, .deco-lines, .deco-stars, .deco-bar, .deco-word { position: absolute; opacity: 0; }
.deco-orb { width: 440rpx; height: 440rpx; border-radius: 50%; filter: blur(46rpx); }
.deco-ring { width: 460rpx; height: 460rpx; border-radius: 50%; border: 1rpx solid transparent; }
.deco-lines { inset: 0; }
.deco-stars { inset: 0; }
.deco-bar { left: 0; right: 0; top: 0; height: 6rpx; }
.deco-word { right: -14rpx; bottom: -34rpx; font-size: 176rpx; font-weight: 800; line-height: .8; letter-spacing: 10rpx; white-space: nowrap; }

.board-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16rpx; }
.board-copy-wrap { flex: 1; min-width: 0; }
.board-kicker { margin-bottom: 10rpx; color: var(--bd-kicker); font-size: 17rpx; font-weight: 800; letter-spacing: 7rpx; }
.board-title { color: var(--bd-title); font-size: 27rpx; font-weight: 720; }
.board-copy { margin-top: 8rpx; color: var(--bd-copy); font-size: 20rpx; line-height: 1.55; }
.board-best { flex: 0 0 auto; display: flex; flex-direction: column; align-items: flex-end; gap: 6rpx; }
.best-line { display: flex; align-items: baseline; gap: 4rpx; }
.best-value { font-size: 42rpx; font-weight: 750; color: var(--bd-best); font-variant-numeric: tabular-nums; line-height: 1; }
.best-unit { color: var(--bd-copy); font-size: 18rpx; }
.best-label { color: var(--bd-copy); font-size: 17rpx; white-space: nowrap; }
.temp-summary-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10rpx;
  margin-top: 18rpx;
}
.temp-summary-pill {
  display: inline-flex;
  align-items: center;
  gap: 10rpx;
  margin: 0;
  padding: 7rpx 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid transparent;
  font-size: 20rpx;
  font-weight: 700;
  line-height: 1.3;
  transition: transform 120ms ease;
}
.temp-summary-pill::after { border: 0; }
button.temp-summary-pill:active { transform: scale(.96); }
.temp-summary-pill.is-frozen {
  color: #1d4ed8;
  background: linear-gradient(135deg, rgba(186, 230, 253, 0.42), rgba(96, 165, 250, 0.18));
  border-color: rgba(56, 189, 248, 0.46);
}
.temp-summary-pill.is-burning {
  color: #c2410c;
  background: linear-gradient(135deg, rgba(254, 215, 170, 0.42), rgba(249, 115, 22, 0.16));
  border-color: rgba(249, 115, 22, 0.42);
}
.temp-summary-cta { font-weight: 780; opacity: .92; }

.continue-temp-card {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14rpx;
  margin: 16rpx 0 0;
  padding: 18rpx 22rpx;
  border-radius: 22rpx;
  border: 1rpx solid var(--bd-live-border);
  background: var(--bd-live-bg);
  text-align: left;
  transition: transform 120ms ease;
}
.continue-temp-card::after { border: 0; }
.continue-temp-card:active { transform: scale(.985); }
.continue-temp-card.is-temp-burning {
  border-color: rgba(249, 115, 22, 0.56);
  background:
    radial-gradient(96% 120% at 0% 0%, rgba(251, 146, 60, 0.24), transparent 58%),
    linear-gradient(135deg, rgba(244, 63, 94, 0.12), rgba(255, 247, 237, 0.52) 68%);
  box-shadow: inset 0 1rpx 0 rgba(255, 237, 213, 0.72), 0 8rpx 22rpx -14rpx rgba(249, 115, 22, 0.52);
}
.continue-temp-card.is-temp-frozen {
  border-color: rgba(56, 189, 248, 0.58);
  background:
    radial-gradient(110% 110% at 50% 0%, rgba(186, 230, 253, 0.44), transparent 62%),
    linear-gradient(155deg, rgba(125, 211, 252, 0.22), rgba(59, 130, 246, 0.12));
  box-shadow: inset 0 1rpx 0 rgba(240, 249, 255, 0.85), 0 8rpx 22rpx -14rpx rgba(56, 189, 248, 0.48);
}
.continue-temp-copy { flex: 1; min-width: 0; }
.continue-temp-head { display: flex; align-items: center; gap: 10rpx; flex-wrap: wrap; }
.continue-temp-kicker { color: var(--bd-copy); font-size: 18rpx; font-weight: 760; letter-spacing: 1rpx; }
.continue-temp-badge {
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  border: 1rpx solid transparent;
  font-size: 18rpx;
  font-weight: 720;
  line-height: 1.3;
}
.continue-temp-badge.is-burning {
  color: #c2410c;
  background: rgba(249, 115, 22, 0.16);
  border-color: rgba(249, 115, 22, 0.36);
}
.continue-temp-badge.is-frozen {
  color: #1d4ed8;
  background: rgba(96, 165, 250, 0.18);
  border-color: rgba(96, 165, 250, 0.42);
}
.continue-temp-badge.is-warm {
  color: #a16207;
  background: rgba(234, 179, 8, 0.14);
  border-color: rgba(234, 179, 8, 0.34);
}
.continue-temp-badge.is-cool {
  color: #0369a1;
  background: rgba(56, 189, 248, 0.14);
  border-color: rgba(56, 189, 248, 0.34);
}
.continue-temp-title { margin-top: 6rpx; color: var(--bd-title); font-size: 26rpx; font-weight: 750; line-height: 1.3; }
.continue-temp-sub { margin-top: 4rpx; color: var(--bd-copy); font-size: 20rpx; line-height: 1.4; }
.continue-temp-arrow { flex: 0 0 auto; color: var(--bd-title); font-size: 38rpx; opacity: .72; }

.mode-switch { display: flex; gap: 8rpx; margin-top: 22rpx; padding: 6rpx; border-radius: 18rpx; background: var(--bd-chip-bg); }
.mode-chip { flex: 1; min-width: 0; height: 56rpx; line-height: 56rpx; margin: 0; padding: 0; border: none; border-radius: 13rpx; background: transparent; color: var(--bd-chip-fg); font-size: 21rpx; font-weight: 650; }
.mode-chip::after { border: none; }
.mode-chip.active { background: var(--bd-chip-active-bg); color: var(--bd-chip-active-fg); font-weight: 780; box-shadow: 0 4rpx 14rpx rgba(0, 0, 0, .14); }
.board-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 12rpx; margin-top: 24rpx; }
.grid-unit { grid-template-columns: repeat(5, 1fr); }
.grid-chunk { grid-template-columns: repeat(3, 1fr); }
/* Epic 只有前后两块，格子给宽也给自己高一点，别让两个小方块孤零零挂在左侧 */
.grid-epic { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.grid-astra { grid-template-columns: 1fr; }
.grid-chunk .board-cell { height: 110rpx; }
.grid-epic .board-cell { height: 150rpx; }
.grid-epic .cell-no { font-size: 30rpx; letter-spacing: 1rpx; }
.grid-epic .cell-meta { font-size: 20rpx; }
.grid-astra .board-cell { flex-direction: row; gap: 16rpx; height: 118rpx; }
.grid-astra .cell-no { font-size: 28rpx; letter-spacing: 1rpx; }
.grid-astra .cell-meta { margin-top: 0; font-size: 21rpx; }
.board-cell { display: flex; flex-direction: column; align-items: center; justify-content: center; height: 96rpx; margin: 0; padding: 0; border-radius: 18rpx; border: 1rpx solid var(--bd-cell-border); background: var(--bd-cell-bg); color: var(--bd-cell-fg); transition: transform 120ms ease; }
.board-cell:active { transform: scale(.95); }
.board-cell { position: relative; overflow: hidden; }
.cell-no { font-size: 24rpx; font-weight: 700; line-height: 1.15; }
/* 称号圆点：12rpx 太小看不见、太大抢格子，配一圈浅描边更像"徽章" */
.rank-dot { position: absolute; top: 9rpx; right: 9rpx; width: 13rpx; height: 13rpx; border-radius: 50%; box-shadow: 0 0 0 2rpx rgba(255, 255, 255, .55), 0 2rpx 6rpx rgba(10, 16, 30, .28); }
.temp-badge {
  position: absolute;
  top: 5rpx;
  left: 7rpx;
  font-size: 15rpx;
  font-weight: 760;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  pointer-events: none;
}
.grid-astra .rank-dot { top: 14rpx; right: 16rpx; width: 15rpx; height: 15rpx; }
.rank-legend { display: flex; align-items: flex-start; gap: 10rpx; margin-top: 16rpx; color: var(--bd-copy); font-size: 18rpx; line-height: 1.5; }
.rank-legend-dot { flex: 0 0 auto; width: 12rpx; height: 12rpx; margin-top: 5rpx; border-radius: 50%; background: linear-gradient(135deg, var(--accent), var(--accent-2)); box-shadow: 0 0 0 2rpx rgba(255, 255, 255, .5); }
.cell-meta { margin-top: 3rpx; font-size: 17rpx; font-variant-numeric: tabular-nums; opacity: .82; }
.cell-meta.is-frozen-meta { font-weight: 700; opacity: .96; }
.board-cell.is-active { border-color: var(--bd-live-border); background: var(--bd-live-bg); color: var(--bd-live-fg); }
.board-cell.is-done { border-color: var(--bd-done-border); background: var(--bd-done-bg); color: var(--bd-done-fg); }
.board-cell.is-done .cell-meta { opacity: 1; font-weight: 650; }
/* 先做完 Unit 带会的 Lesson：绿色实线边框显示完成，但不填充背景、不显示分数。
   和真正自己整块走过的 is-done 区分开——那里有一点淡绿底。 */
.board-cell.is-inherited { border-color: var(--bd-done-border); background: transparent; color: var(--bd-done-fg); }
.board-cell.is-inherited .cell-meta { opacity: .9; font-weight: 650; }
/* 推荐学习：词已学过、但这块还没按整块走过。虚线边框和「完成」的实线绿区分开 */
.board-cell.is-recommend { border-color: var(--bd-live-border); border-style: dashed; background: var(--bd-live-bg); color: var(--bd-live-fg); }
.board-cell.is-recommend .cell-meta { opacity: 1; font-weight: 700; }
/* ── 连续线性记忆温度视觉（纯静态 CSS 变量，零 blur 动效） ── */
.board-cell.has-temp {
  border-color: var(--temp-border, var(--bd-cell-border));
  box-shadow: inset 0 2rpx 0 var(--temp-border, transparent);
}
.board-cell.has-temp .cell-no {
  color: var(--text);
}
.board-cell.is-temp-burning {
  color: var(--temp-color, #FF6B4A);
}
.board-cell.is-temp-frozen {
  color: var(--temp-color, #93C5FD);
}

/* ── Lesson：默认一档，只铺一层极淡的冷紫，点回来时有落定感 ── */
.theme-lesson {
  border-color: rgba(104, 112, 220, .26);
  background:
    radial-gradient(110% 92% at 100% -18%, rgba(126, 138, 236, .18), transparent 62%),
    linear-gradient(155deg, rgba(118, 128, 226, .10), rgba(255, 255, 255, 0) 62%);
}

/* ── Unit：秩序感，冷色细网格 ── */
.theme-unit {
  border-color: rgba(96, 160, 220, .34);
  background:
    radial-gradient(120% 90% at 100% -12%, rgba(96, 170, 220, .32), transparent 62%),
    linear-gradient(155deg, rgba(110, 160, 225, .20), rgba(110, 215, 205, .10) 58%, rgba(255, 255, 255, 0));
}
.theme-unit .deco-orb { top: -190rpx; right: -120rpx; background: rgba(86, 158, 214, .55); opacity: .5; }
.theme-unit .deco-lines { background-image: repeating-linear-gradient(90deg, rgba(70, 140, 200, .20) 0 1rpx, transparent 1rpx 10%); opacity: .75; }

/* ── Chunk：铜金分段，竖向切线暗示 500 词一刀 ── */
.theme-chunk {
  border-color: rgba(198, 148, 54, .38);
  background:
    radial-gradient(120% 110% at 0% 0%, rgba(224, 146, 42, .46), transparent 60%),
    radial-gradient(100% 90% at 102% 108%, rgba(246, 186, 92, .34), transparent 64%),
    linear-gradient(150deg, rgba(226, 168, 82, .34), rgba(226, 168, 82, .22));
}
.theme-chunk .deco-orb { bottom: -210rpx; left: -150rpx; background: rgba(214, 156, 76, .55); opacity: .45; }
.theme-chunk .deco-lines { background-image: repeating-linear-gradient(90deg, rgba(176, 118, 40, .18) 0 1rpx, transparent 1rpx 20%); opacity: .8; }

/* ── Epic：暗红熔炉，压上来的一层 ── */
.theme-epic {
  border-color: rgba(255, 110, 80, .34);
  background:
    radial-gradient(82% 64% at 50% -18%, rgba(255, 80, 52, .40), transparent 66%),
    radial-gradient(72% 70% at 108% 108%, rgba(140, 18, 42, .58), transparent 72%),
    linear-gradient(160deg, #1A0810 0%, #23090F 46%, #0A0407 100%);
  box-shadow: 0 22rpx 50rpx rgba(28, 2, 6, .55), inset 0 0 80rpx rgba(255, 66, 40, .12);
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
  --bd-title: #FFE2D9;
  --bd-copy: rgba(255, 209, 198, .64);
  --bd-line: rgba(255, 120, 90, .22);
  --bd-best: #FFA184;
  --bd-kicker: #FF8C68;
  --bd-chip-bg: rgba(255, 255, 255, .06);
  --bd-chip-fg: rgba(255, 214, 203, .62);
  --bd-chip-active-bg: rgba(255, 96, 62, .26);
  --bd-chip-active-fg: #FFD2C2;
  --bd-cell-bg: rgba(255, 255, 255, .045);
  --bd-cell-border: rgba(255, 120, 90, .20);
  --bd-cell-fg: rgba(255, 214, 203, .64);
  --bd-live-bg: rgba(255, 86, 56, .16);
  --bd-live-border: rgba(255, 110, 80, .48);
  --bd-live-fg: #FF9C7C;
  --bd-done-bg: rgba(255, 92, 50, .22);
  --bd-done-border: rgba(255, 132, 92, .58);
  --bd-done-fg: #FFC9B7;
}
.theme-epic .deco-orb { top: -230rpx; left: -80rpx; background: rgba(255, 78, 48, .60); opacity: .5; animation: epic-breathe 7s ease-in-out infinite; }
.theme-epic .deco-ring { top: 40rpx; right: -170rpx; border-color: rgba(255, 120, 90, .16); box-shadow: inset 0 0 60rpx rgba(255, 80, 50, .10); opacity: 1; }
.theme-epic .deco-bar { background: repeating-linear-gradient(135deg, rgba(255, 122, 76, .85) 0 14rpx, rgba(255, 122, 76, 0) 14rpx 28rpx); opacity: .45; }
.theme-epic .deco-word { color: rgba(255, 120, 90, .085); opacity: 1; animation: epic-breathe 9s ease-in-out infinite; }
.theme-epic .board-cell { box-shadow: inset 0 0 24rpx rgba(255, 70, 40, .10); }

/* ── Astra：深空，星场 + 缓慢自转的轨道环 ── */
.theme-astra {
  border-color: rgba(126, 168, 255, .34);
  background:
    radial-gradient(62% 52% at 16% 8%, rgba(96, 140, 255, .34), transparent 66%),
    radial-gradient(56% 56% at 86% 24%, rgba(168, 96, 255, .32), transparent 66%),
    radial-gradient(74% 64% at 50% 114%, rgba(38, 172, 200, .26), transparent 72%),
    linear-gradient(165deg, #05070F 0%, #0A1030 46%, #04050F 100%);
  box-shadow: 0 22rpx 52rpx rgba(2, 6, 20, .58), inset 0 0 80rpx rgba(86, 140, 255, .14);
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
  --bd-title: #EAF2FF;
  --bd-copy: rgba(206, 224, 255, .66);
  --bd-line: rgba(130, 170, 255, .22);
  --bd-best: #8FD0FF;
  --bd-kicker: #8CC2FF;
  --bd-chip-bg: rgba(255, 255, 255, .05);
  --bd-chip-fg: rgba(200, 220, 255, .62);
  --bd-chip-active-bg: rgba(110, 160, 255, .22);
  --bd-chip-active-fg: #CFE4FF;
  --bd-cell-bg: rgba(255, 255, 255, .045);
  --bd-cell-border: rgba(130, 170, 255, .22);
  --bd-cell-fg: rgba(200, 220, 255, .68);
  --bd-live-bg: rgba(90, 150, 255, .18);
  --bd-live-border: rgba(126, 186, 255, .52);
  --bd-live-fg: #A9D4FF;
  --bd-done-bg: rgba(70, 140, 255, .22);
  --bd-done-border: rgba(120, 190, 255, .55);
  --bd-done-fg: #B7E0FF;
}
.theme-astra .deco-stars {
  opacity: .9;
  background-image:
    radial-gradient(2.2rpx 2.2rpx at 12% 24%, rgba(255, 255, 255, .95), transparent 62%),
    radial-gradient(1.8rpx 1.8rpx at 62% 68%, rgba(206, 228, 255, .85), transparent 62%),
    radial-gradient(1.6rpx 1.6rpx at 84% 18%, rgba(255, 255, 255, .8), transparent 62%),
    radial-gradient(2rpx 2rpx at 34% 82%, rgba(190, 220, 255, .75), transparent 62%),
    radial-gradient(1.4rpx 1.4rpx at 48% 38%, rgba(255, 255, 255, .7), transparent 62%);
  background-size: 180rpx 180rpx, 240rpx 240rpx, 300rpx 300rpx, 210rpx 210rpx, 150rpx 150rpx;
  animation: twinkle 6.5s ease-in-out infinite;
}
.theme-astra .deco-orb { bottom: -240rpx; left: -120rpx; background: rgba(52, 150, 255, .55); opacity: .45; animation: epic-breathe 9s ease-in-out infinite; }
.theme-astra .deco-ring { width: 620rpx; height: 620rpx; top: -150rpx; right: -230rpx; border-color: rgba(120, 180, 255, .18); border-top-color: rgba(160, 214, 255, .55); opacity: 1; animation: astra-spin 28s linear infinite; }
.theme-astra .deco-word { bottom: -56rpx; color: rgba(130, 180, 255, .075); text-shadow: 0 0 40rpx rgba(90, 150, 255, .30); opacity: 1; }
.theme-astra .board-cell { height: 148rpx; border-radius: 22rpx; box-shadow: inset 0 0 30rpx rgba(90, 150, 255, .10); }
.theme-astra .cell-no { font-size: 34rpx; font-weight: 800; letter-spacing: 10rpx; text-shadow: 0 0 20rpx rgba(120, 180, 255, .45); }
.theme-astra .cell-meta { font-size: 20rpx; letter-spacing: 1rpx; }

@keyframes deco-in { from { opacity: 0; } to { opacity: 1; } }
@keyframes epic-breathe { 0%, 100% { opacity: .35; } 50% { opacity: .78; } }
@keyframes astra-spin { to { transform: rotate(360deg); } }
@keyframes twinkle { 0%, 100% { opacity: .55; } 50% { opacity: 1; } }
.backup-card { padding: 26rpx; }
.backup-title { margin-bottom: 7rpx; font-weight: 700; }
.backup-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 16rpx; margin-top: 22rpx; }
.footer-note { padding: 36rpx 0 10rpx; text-align: center; color: var(--text-secondary); font-size: 20rpx; }
.modal-mask { position: fixed; z-index: 350; inset: 0; display: flex; align-items: center; padding: 30rpx; background: rgba(4, 10, 18, .58); -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px); }
.backup-modal { width: 100%; max-width: 700px; max-height: 84vh; margin: auto; padding: 28rpx; background: var(--surface-strong); }
.modal-head { display: flex; align-items: center; justify-content: space-between; }
.modal-tip { margin: 24rpx 0 16rpx; color: var(--text-secondary); font-size: 23rpx; line-height: 1.6; }
.backup-textarea { width: 100%; height: 330rpx; margin-bottom: 20rpx; padding: 20rpx; border: 1rpx solid var(--line); border-radius: 18rpx; background: var(--surface-soft); color: var(--text); font-size: 21rpx; }
@media (max-width: 360px) {
  .stats-grid { grid-template-columns: repeat(3, 1fr); }
  .stat-card { padding: 18rpx 6rpx; }
  .hero-title { font-size: 42rpx; }
}

/* ── 平板：首页从「一条长列表」改成仪表盘，横向把空间用起来 ── */
.home-block { min-width: 0; }
.home-block-heatmap { margin-top: 28rpx; }
/* 进页面时按顺序浮上来：hero 先到，越往下越晚一点，节奏别拖太长。
   淡入必须挂在玻璃卡片自己身上——挂在外面那层 view 上，动画会把外层变成
   「被变换的容器」，里面的 backdrop-filter 就采样不到壁纸，卡片会突然变成一块平板。 */
.home-count { --fade-delay: 60ms; }
.home-stats .stat-card:nth-child(1) { --fade-delay: 110ms; }
.home-stats .stat-card:nth-child(2) { --fade-delay: 140ms; }
.home-stats .stat-card:nth-child(3) { --fade-delay: 170ms; }
.home-stats .stat-card:nth-child(4) { --fade-delay: 200ms; }
.home-stats .stat-card:nth-child(5) { --fade-delay: 230ms; }
.entry-list .entry:nth-child(1) { --fade-delay: 240ms; }
.entry-list .entry:nth-child(2) { --fade-delay: 280ms; }
.entry-list .entry:nth-child(3) { --fade-delay: 320ms; }
.entry-list .entry:nth-child(4) { --fade-delay: 360ms; }
.entry-list .entry:nth-child(5) { --fade-delay: 400ms; }
.lexicon-special-stack .custom-lexicon-banner { --fade-delay: 405ms; }
.lexicon-special-stack .rare-banner { --fade-delay: 410ms; }
.galaxy-hub .starmap-entry { --fade-delay: 415ms; }
.galaxy-hub .emergency-entry { --fade-delay: 420ms; }
.galaxy-hub .exam-entry { --fade-delay: 425ms; }
.galaxy-hub .story-entry { --fade-delay: 430ms; }
.galaxy-hub .favorites-entry { --fade-delay: 435ms; }
/* --fade-delay 沿 CSS 变量继承到 StudyHeatmap 根部的 .heatmap-card.glass-card.fade-up，不在外层挂 .fade-up 以免阻断毛玻璃采样 */
.home-block-heatmap { --fade-delay: 420ms; }
.home-block-board .lesson-board { --fade-delay: 460ms; }
.home-block-backup .backup-card { --fade-delay: 500ms; }
.footer-note { --fade-delay: 530ms; }
html.is-wide .page-content {
  display: grid;
  grid-template-columns: minmax(0, .92fr) minmax(0, 1.08fr);
  grid-template-areas:
    "top    top"
    "hero   hero"
    "count  stats"
    "heat   heat"
    "today  board"
    "backup board"
    "foot   foot";
  column-gap: 28rpx;
  align-items: start;
}
html.is-wide .top-bar { grid-area: top; }
html.is-wide .home-hero { grid-area: hero; }
html.is-wide .home-count { grid-area: count; }
html.is-wide .home-stats { grid-area: stats; }
html.is-wide .home-block-heatmap { grid-area: heat; margin-top: 24rpx; }
html.is-wide .home-block-today { grid-area: today; }
html.is-wide .home-block-board { grid-area: board; }
html.is-wide .home-block-backup { grid-area: backup; }
html.is-wide .footer-note { grid-area: foot; }
html.is-wide .hero { padding: 44rpx 44rpx 38rpx; }
html.is-wide .hero-title { font-size: 54rpx; }
html.is-wide .countdown { margin-top: 24rpx; }
html.is-wide .stats-grid { margin-top: 24rpx; }
/* 宽屏整行热力图：用合适方格尺寸并居中收拢矩阵，避免 14 列在宽卡里被 space-between 拉散 */
html.is-wide .home-block-heatmap :deep(.heatmap-card) {
  --hm-cell: 26px;
  --hm-gap: 9px;
}
html.is-wide .home-block-heatmap :deep(.hm-body) {
  width: fit-content;
  max-width: 100%;
  margin-left: auto;
  margin-right: auto;
}
html.is-wide .home-block-heatmap :deep(.hm-weeks) {
  justify-content: flex-start;
  min-width: 0;
}
html.is-wide .entry-list { gap: 16rpx; }
html.is-wide .entry { min-height: 118rpx; }
html.is-wide .section-title { margin-top: 26rpx; }
html.is-wide .section-head { margin-top: 26rpx; }
html.is-wide .section-head .section-title { margin-top: 0; }
/* 40 格在平板上不该固定 5 列：宽度够就自动多排几列，格子不会被拉成条 */
html.is-wide .grid-lesson,
html.is-wide .grid-unit { grid-template-columns: repeat(auto-fill, minmax(56px, 1fr)); }
html.is-wide .board-cell { height: 104rpx; }
html.is-wide .board-grid { gap: 14rpx; }
html.is-wide .home-block-backup { margin-top: 26rpx; }

/* ── 平板横屏：可用的高度只有 800 上下，hero 再吃两行标题就看不到进度了 ── */
html.is-tablet.is-landscape .page-content {
  grid-template-areas:
    "top    top"
    "hero   hero"
    "count  stats"
    "today  board"
    "backup board"
    "heat   heat"
    "foot   foot";
}
html.is-tablet.is-landscape .home-block-heatmap { margin-top: 26rpx; }
html.is-tablet.is-landscape .home-block-heatmap :deep(.heatmap-card) {
  --hm-cell: 24px;
  --hm-gap: 10px;
}
html.is-tablet.is-landscape .hero { padding: 34rpx 42rpx 30rpx; }
html.is-tablet.is-landscape .hero-title { margin-top: 12rpx; font-size: 46rpx; line-height: 1.28; }
html.is-tablet.is-landscape .hero-title br { display: none; }
html.is-tablet.is-landscape .hero-bottom { margin-top: 20rpx; }
html.is-tablet.is-landscape .progress-track { margin-top: 12rpx; }
html.is-tablet.is-landscape .countdown { padding-top: 20rpx; padding-bottom: 20rpx; }
html.is-tablet.is-landscape .stat-card { padding: 18rpx 10rpx; }
html.is-tablet.is-landscape .section-title { margin-top: 22rpx; }
html.is-tablet.is-landscape .section-head { margin-top: 22rpx; }
html.is-tablet.is-landscape .section-head .section-title { margin-top: 0; }
html.is-tablet.is-landscape .entry { min-height: 104rpx; }
/* 横屏时右栏够宽，进度格再密一点，40 格尽量一屏看完 */
html.is-tablet.is-landscape .board-grid { gap: 10rpx; margin-top: 18rpx; }
html.is-tablet.is-landscape .board-cell { height: 88rpx; }
html.is-tablet.is-landscape .board-copy { display: none; }
</style>

<style>
.words-panel .radio-entry { box-sizing: border-box; }
.words-panel .galaxy-hub {
  display: flex;
  flex-direction: column;
  gap: 16rpx;
  margin-top: 16rpx;
}
.words-panel .starmap-entry,
.words-panel .emergency-entry,
.words-panel .exam-entry,
.words-panel .favorites-entry {
  box-sizing: border-box;
  width: 100%;
  min-height: 118rpx;
  display: flex;
  align-items: center;
  margin: 0;
  padding: 20rpx 26rpx;
  text-align: left;
  transition: transform 120ms ease;
}
.words-panel .starmap-entry::after,
.words-panel .emergency-entry::after,
.words-panel .exam-entry::after,
.words-panel .favorites-entry::after { border: 0; }
.words-panel .starmap-entry:active,
.words-panel .emergency-entry:active,
.words-panel .exam-entry:active,
.words-panel .favorites-entry:active { transform: scale(.98); }
.words-panel .starmap-entry {
  --fade-delay: 420ms;
  border-color: rgba(126, 168, 255, .36);
  background:
    radial-gradient(110% 140% at 0% 0%, rgba(96, 140, 255, .20), transparent 58%),
    radial-gradient(90% 120% at 100% 100%, rgba(192, 132, 252, .16), transparent 62%),
    linear-gradient(135deg, rgba(16, 28, 60, .20), var(--surface) 66%);
}
.words-panel .emergency-entry {
  --fade-delay: 435ms;
  border-color: rgba(235, 112, 92, .34);
  background:
    radial-gradient(110% 140% at 0% 0%, rgba(240, 118, 92, .18), transparent 58%),
    linear-gradient(135deg, rgba(245, 164, 78, .12), var(--surface) 66%);
}
.words-panel .exam-entry {
  --fade-delay: 450ms;
  border-color: rgba(67, 182, 141, .34);
  background:
    radial-gradient(110% 140% at 0% 0%, rgba(67, 182, 141, .18), transparent 58%),
    radial-gradient(90% 120% at 100% 100%, rgba(var(--accent-rgb), .12), transparent 62%),
    linear-gradient(135deg, rgba(67, 182, 141, .08), var(--surface) 66%);
}
.words-panel .favorites-entry.is-compact {
  --fade-delay: 465ms;
  min-height: 76rpx;
  padding: 12rpx 22rpx;
  gap: 12rpx;
  border-radius: 20rpx;
  border-color: rgba(245, 158, 11, .28);
  background: linear-gradient(135deg, rgba(245, 158, 11, .10), var(--surface) 72%);
}
.words-panel .favorites-entry.is-compact .favorites-entry-icon {
  width: 44rpx;
  height: 44rpx;
  border-radius: 13rpx;
  box-shadow: 0 4rpx 10rpx rgba(245, 158, 11, .22);
}
.words-panel .favorites-entry.is-compact .favorites-entry-title {
  flex: 1;
  font-size: 24rpx;
  font-weight: 700;
}
.words-panel .favorites-entry-meta {
  flex: 0 0 auto;
  color: var(--text-secondary);
  font-size: 20rpx;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.words-panel .favorites-entry.is-compact .favorites-entry-arrow {
  margin-left: 4rpx;
  font-size: 32rpx;
}
.words-panel .starmap-entry-icon,
.words-panel .emergency-entry-icon,
.words-panel .exam-entry-icon,
.words-panel .favorites-entry-icon {
  width: 72rpx;
  height: 72rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  border-radius: 22rpx;
  color: #FFFFFF;
}
.words-panel .starmap-entry-icon {
  background: linear-gradient(145deg, #5B8CFF, #A855F7);
  box-shadow: 6rpx 8rpx 18rpx rgba(96, 140, 255, .34);
}
.words-panel .emergency-entry-icon {
  background: linear-gradient(145deg, #F06272, #EA9248);
  box-shadow: 6rpx 8rpx 18rpx rgba(236, 108, 104, .30);
}
.words-panel .exam-entry-icon {
  background: linear-gradient(145deg, #2FA37C, #4C9FD6);
  box-shadow: 6rpx 8rpx 18rpx rgba(47, 163, 124, .30);
}
.words-panel .favorites-entry-icon {
  background: linear-gradient(145deg, #F59E0B, #A855F7);
  box-shadow: 6rpx 8rpx 18rpx rgba(245, 158, 11, .30);
}
.words-panel .starmap-entry-copy,
.words-panel .emergency-entry-copy,
.words-panel .exam-entry-copy,
.words-panel .favorites-entry-copy {
  flex: 1;
  min-width: 0;
  margin-left: 22rpx;
}
.words-panel .starmap-entry-head,
.words-panel .emergency-entry-head,
.words-panel .exam-entry-head,
.words-panel .favorites-entry-head {
  display: flex;
  align-items: center;
  gap: 10rpx;
  min-width: 0;
}
.words-panel .starmap-entry-title,
.words-panel .emergency-entry-title,
.words-panel .exam-entry-title,
.words-panel .favorites-entry-title {
  min-width: 0;
  font-size: 29rpx;
  font-weight: 740;
  color: var(--text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.words-panel .starmap-entry-tag,
.words-panel .emergency-entry-tag,
.words-panel .exam-entry-tag,
.words-panel .favorites-entry-tag {
  flex: 0 0 auto;
  padding: 3rpx 11rpx;
  border-radius: 999rpx;
  font-size: 18rpx;
  font-weight: 740;
  line-height: 1.25;
}
.words-panel .starmap-entry-tag {
  border: 1rpx solid rgba(126, 168, 255, .42);
  background: rgba(96, 140, 255, .16);
  color: #4B74E6;
  font-variant-numeric: tabular-nums;
}
.words-panel .emergency-entry-tag {
  border: 1rpx solid rgba(235, 112, 92, .40);
  background: rgba(235, 112, 92, .14);
  color: #D14E5A;
}
.words-panel .exam-entry-tag {
  border: 1rpx solid rgba(47, 163, 124, .38);
  background: rgba(47, 163, 124, .14);
  color: #248462;
}
.words-panel .favorites-entry-tag {
  border: 1rpx solid rgba(245, 158, 11, .40);
  background: rgba(245, 158, 11, .14);
  color: #B45309;
}
.words-panel .exam-entry-badge,
.words-panel .favorites-entry-badge {
  flex: 0 0 auto;
  min-width: 40rpx;
  height: 40rpx;
  line-height: 40rpx;
  padding: 0 10rpx;
  border-radius: 999rpx;
  text-align: center;
  font-size: 20rpx;
  font-weight: 750;
  font-variant-numeric: tabular-nums;
}
.words-panel .exam-entry-badge {
  background: rgba(220, 113, 135, .16);
  color: #c84b66;
}
.words-panel .exam-entry-badge.is-unread {
  display: inline-flex;
  align-items: center;
  gap: 6rpx;
  padding: 0 14rpx;
  background: linear-gradient(135deg, #f43f5e, #e11d48);
  color: #ffffff;
  font-size: 18rpx;
  font-weight: 800;
  letter-spacing: 0.6rpx;
  box-shadow: 0 6rpx 16rpx -4rpx rgba(225, 29, 72, .52);
}
.words-panel .exam-unread-dot {
  width: 10rpx;
  height: 10rpx;
  border-radius: 50%;
  background: #ffffff;
  flex: 0 0 auto;
}
.words-panel .favorites-entry-badge {
  background: rgba(245, 158, 11, .16);
  color: #b45309;
}
.words-panel .starmap-entry-desc,
.words-panel .emergency-entry-desc,
.words-panel .exam-entry-desc,
.words-panel .favorites-entry-desc {
  margin-top: 7rpx;
  color: var(--text-secondary);
  font-size: 21rpx;
  line-height: 1.35;
}
.words-panel .starmap-entry-track {
  height: 7rpx;
  margin-top: 10rpx;
  border-radius: 999rpx;
  background: rgba(126, 168, 255, .18);
  overflow: hidden;
}
.words-panel .starmap-entry-fill {
  width: 100%;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, #60A5FA, #C084FC, #FF9EC2);
  transform-origin: left center;
  transition: transform 420ms ease;
}
.words-panel .starmap-entry-arrow { color: #5B8CFF; }
.words-panel .emergency-entry-arrow { color: #E25E66; }
.words-panel .exam-entry-arrow { color: #2FA37C; }
.words-panel .favorites-entry-arrow { color: #D97706; }

html[data-theme="dark"] .words-panel .starmap-entry,
html.has-photo.photo-dark .words-panel .starmap-entry {
  border-color: rgba(126, 168, 255, .34);
  background:
    radial-gradient(110% 140% at 0% 0%, rgba(96, 140, 255, .24), transparent 58%),
    radial-gradient(90% 120% at 100% 100%, rgba(192, 132, 252, .18), transparent 62%),
    linear-gradient(135deg, rgba(16, 28, 60, .46), var(--surface) 66%);
}
html[data-theme="dark"] .words-panel .exam-entry,
html.has-photo.photo-dark .words-panel .exam-entry {
  border-color: rgba(94, 214, 170, .34);
  background:
    radial-gradient(110% 140% at 0% 0%, rgba(67, 182, 141, .22), transparent 58%),
    radial-gradient(90% 120% at 100% 100%, rgba(var(--accent-rgb), .16), transparent 62%),
    linear-gradient(135deg, rgba(14, 42, 36, .42), var(--surface) 66%);
}
html[data-theme="dark"] .words-panel .favorites-entry,
html.has-photo.photo-dark .words-panel .favorites-entry {
  border-color: rgba(251, 191, 36, .34);
  background:
    radial-gradient(110% 140% at 0% 0%, rgba(245, 158, 11, .22), transparent 58%),
    radial-gradient(90% 120% at 100% 100%, rgba(168, 85, 247, .16), transparent 62%),
    linear-gradient(135deg, rgba(46, 28, 12, .44), var(--surface) 66%);
}
html[data-theme="dark"] .words-panel .starmap-entry-tag,
html.has-photo.photo-dark .words-panel .starmap-entry-tag {
  color: #A9D4FF;
  background: rgba(96, 140, 255, .22);
}
html[data-theme="dark"] .words-panel .emergency-entry-tag,
html.has-photo.photo-dark .words-panel .emergency-entry-tag {
  color: #FFA69E;
  background: rgba(240, 118, 92, .20);
}
html[data-theme="dark"] .words-panel .exam-entry-tag,
html.has-photo.photo-dark .words-panel .exam-entry-tag {
  color: #8EE8C6;
  background: rgba(67, 182, 141, .22);
  border-color: rgba(110, 224, 182, .42);
}
html[data-theme="dark"] .words-panel .favorites-entry-tag,
html.has-photo.photo-dark .words-panel .favorites-entry-tag {
  color: #FCD34D;
  background: rgba(245, 158, 11, .22);
  border-color: rgba(251, 191, 36, .42);
}
html[data-theme="dark"] .words-panel .exam-entry-badge,
html.has-photo.photo-dark .words-panel .exam-entry-badge {
  color: #FFADBD;
  background: rgba(220, 113, 135, .24);
}
html[data-theme="dark"] .words-panel .exam-entry-badge.is-unread,
html.has-photo.photo-dark .words-panel .exam-entry-badge.is-unread {
  color: #ffffff;
  background: linear-gradient(135deg, #fb7185, #e11d48);
}
html[data-theme="dark"] .words-panel .favorites-entry-badge,
html.has-photo.photo-dark .words-panel .favorites-entry-badge {
  color: #FDE68A;
  background: rgba(245, 158, 11, .24);
}
html[data-theme="dark"] .words-panel .starmap-entry-arrow,
html.has-photo.photo-dark .words-panel .starmap-entry-arrow { color: #9CC5FF; }
html[data-theme="dark"] .words-panel .emergency-entry-arrow,
html.has-photo.photo-dark .words-panel .emergency-entry-arrow { color: #FF9C90; }
html[data-theme="dark"] .words-panel .exam-entry-arrow,
html.has-photo.photo-dark .words-panel .exam-entry-arrow { color: #7EE3BD; }
html[data-theme="dark"] .words-panel .favorites-entry-arrow,
html.has-photo.photo-dark .words-panel .favorites-entry-arrow { color: #FCD34D; }

/* ── 深色模式 & 深色壁纸：汇总胶囊可读性覆盖（卡片/格子采用连续内联变量色） ── */
html[data-theme="dark"] .words-panel .temp-summary-pill.is-burning,
html.has-photo.photo-dark .words-panel .temp-summary-pill.is-burning {
  color: #FDBA74;
  background: rgba(255, 107, 74, 0.22);
  border-color: rgba(255, 107, 74, 0.44);
}
html[data-theme="dark"] .words-panel .temp-summary-pill.is-frozen,
html.has-photo.photo-dark .words-panel .temp-summary-pill.is-frozen {
  color: #BAE6FD;
  background: rgba(147, 197, 253, 0.22);
  border-color: rgba(147, 197, 253, 0.46);
}

/* ── 宽屏/平板网格接入顶部全局搜索条 ── */
html.is-wide .words-panel .page-content {
  grid-template-areas:
    "top    top"
    "search search"
    "hero   hero"
    "count  stats"
    "heat   heat"
    "today  board"
    "backup board"
    "foot   foot";
}
html.is-wide .words-panel .home-search { grid-area: search; margin-top: 14rpx; }
html.is-tablet.is-landscape .words-panel .page-content {
  grid-template-areas:
    "top    top"
    "search search"
    "hero   hero"
    "count  stats"
    "today  board"
    "backup board"
    "heat   heat"
    "foot   foot";
}

html.is-wide .words-panel .radio-entry { margin-top: 16rpx; min-height: 112rpx; }
html.is-wide .words-panel .galaxy-hub { gap: 14rpx; margin-top: 14rpx; }
html.is-wide .words-panel .starmap-entry,
html.is-wide .words-panel .emergency-entry,
html.is-wide .words-panel .exam-entry,
html.is-wide .words-panel .favorites-entry { min-height: 108rpx; padding: 18rpx 24rpx; }

html.is-tablet.is-landscape .words-panel .radio-entry {
  margin-top: 14rpx;
  min-height: 100rpx;
  padding: 16rpx 24rpx;
}
html.is-tablet.is-landscape .words-panel .galaxy-hub {
  gap: 12rpx;
  margin-top: 12rpx;
}
html.is-tablet.is-landscape .words-panel .starmap-entry,
html.is-tablet.is-landscape .words-panel .emergency-entry,
html.is-tablet.is-landscape .words-panel .exam-entry {
  min-height: 98rpx;
  padding: 15rpx 22rpx;
}
html.is-tablet.is-landscape .words-panel .favorites-entry.is-compact {
  min-height: 70rpx;
  padding: 10rpx 20rpx;
}
html.is-tablet.is-landscape .words-panel .starmap-entry-icon,
html.is-tablet.is-landscape .words-panel .emergency-entry-icon,
html.is-tablet.is-landscape .words-panel .exam-entry-icon {
  width: 64rpx;
  height: 64rpx;
  border-radius: 20rpx;
}

html.glass-off .words-panel .radio-entry {
  background: var(--surface-strong);
  border-color: rgba(var(--accent-rgb), .36);
}
html.glass-off .words-panel .starmap-entry {
  background: var(--surface-strong);
  border-color: rgba(126, 168, 255, .42);
}
html.glass-off .words-panel .emergency-entry {
  background: var(--surface-strong);
  border-color: rgba(235, 112, 92, .40);
}
html.glass-off .words-panel .exam-entry {
  background: var(--surface-strong);
  border-color: rgba(67, 182, 141, .40);
}
html.glass-off .words-panel .favorites-entry {
  background: var(--surface-strong);
  border-color: rgba(245, 158, 11, .42);
}

/* ── 首页「今日学习」4 张老功能卡片：彩色透明玻璃体系（学新词保留记忆温度特效）──
   延续下方新功能卡片的静态 CSS 渐变/发光描边/同色图标规范，零 blur 动效。 */

/* 1. 今日复习：清透天青 / 蔚蓝玻璃 (#0EA5E9 / #38BDF8 / #2563EB) */
.words-panel .entry.glass-card.action-review {
  border-color: rgba(14, 165, 233, .38);
  background:
    radial-gradient(110% 140% at 0% 0%, rgba(56, 189, 248, .22), transparent 58%),
    radial-gradient(90% 120% at 100% 100%, rgba(37, 99, 235, .14), transparent 62%),
    linear-gradient(135deg, rgba(14, 165, 233, .12), var(--surface) 66%);
  box-shadow:
    10rpx 14rpx 34rpx var(--shadow-dark),
    0 8rpx 22rpx -12rpx rgba(14, 165, 233, .30),
    inset 0 1rpx 0 var(--glass-sheen);
}
.words-panel .entry.action-review .entry-icon {
  color: #FFFFFF;
  background: linear-gradient(145deg, #38BDF8, #2563EB);
  box-shadow: 6rpx 8rpx 18rpx rgba(14, 165, 233, .34);
}
.words-panel .entry.action-review .entry-badge {
  border: 1rpx solid rgba(14, 165, 233, .34);
  background: rgba(14, 165, 233, .15);
  color: #0369A1;
}
.words-panel .entry.action-review .entry-arrow {
  color: #0284C7;
}

/* 2. 看单词：柔和冰蓝青 / 薄荷青玻璃 (#06B6D4 / #2DD4BF) */
.words-panel .entry.glass-card.action-words {
  border-color: rgba(6, 182, 212, .38);
  background:
    radial-gradient(110% 140% at 0% 0%, rgba(45, 212, 191, .20), transparent 58%),
    radial-gradient(90% 120% at 100% 100%, rgba(6, 182, 212, .14), transparent 62%),
    linear-gradient(135deg, rgba(6, 182, 212, .11), var(--surface) 66%);
  box-shadow:
    10rpx 14rpx 34rpx var(--shadow-dark),
    0 8rpx 22rpx -12rpx rgba(6, 182, 212, .28),
    inset 0 1rpx 0 var(--glass-sheen);
}
.words-panel .entry.action-words .entry-icon {
  color: #FFFFFF;
  background: linear-gradient(145deg, #2DD4BF, #06B6D4);
  box-shadow: 6rpx 8rpx 18rpx rgba(6, 182, 212, .32);
}
.words-panel .entry.action-words .entry-arrow {
  color: #0891B2;
}

/* 3. 错题本：炽橙 / 琥珀赤橙玻璃 (#F97316 / #EA580C) */
.words-panel .entry.glass-card.action-mistakes {
  border-color: rgba(249, 115, 22, .38);
  background:
    radial-gradient(110% 140% at 0% 0%, rgba(249, 115, 22, .20), transparent 58%),
    radial-gradient(90% 120% at 100% 100%, rgba(234, 88, 12, .14), transparent 62%),
    linear-gradient(135deg, rgba(249, 115, 22, .11), var(--surface) 66%);
  box-shadow:
    10rpx 14rpx 34rpx var(--shadow-dark),
    0 8rpx 22rpx -12rpx rgba(249, 115, 22, .30),
    inset 0 1rpx 0 var(--glass-sheen);
}
.words-panel .entry.action-mistakes .entry-icon {
  color: #FFFFFF;
  background: linear-gradient(145deg, #FB923C, #EA580C);
  box-shadow: 6rpx 8rpx 18rpx rgba(249, 115, 22, .34);
}
.words-panel .entry.action-mistakes .entry-badge {
  border: 1rpx solid rgba(249, 115, 22, .34);
  background: rgba(249, 115, 22, .15);
  color: #C2410C;
}
.words-panel .entry.action-mistakes .entry-arrow {
  color: #EA580C;
}

/* 4. 快速测验：流金 / 琥珀暖金玻璃 (#F59E0B / #D97706) */
.words-panel .entry.glass-card.action-quiz {
  border-color: rgba(245, 158, 11, .38);
  background:
    radial-gradient(110% 140% at 0% 0%, rgba(251, 191, 36, .22), transparent 58%),
    radial-gradient(90% 120% at 100% 100%, rgba(217, 119, 6, .14), transparent 62%),
    linear-gradient(135deg, rgba(245, 158, 11, .11), var(--surface) 66%);
  box-shadow:
    10rpx 14rpx 34rpx var(--shadow-dark),
    0 8rpx 22rpx -12rpx rgba(245, 158, 11, .28),
    inset 0 1rpx 0 var(--glass-sheen);
}
.words-panel .entry.action-quiz .entry-icon {
  color: #FFFFFF;
  background: linear-gradient(145deg, #FBBF24, #D97706);
  box-shadow: 6rpx 8rpx 18rpx rgba(245, 158, 11, .34);
}
.words-panel .entry.action-quiz .entry-arrow {
  color: #D97706;
}

/* ── 深色主题 & 深色壁纸适配 ── */
html[data-theme="dark"] .words-panel .entry.glass-card.action-review,
html.has-photo.photo-dark .words-panel .entry.glass-card.action-review {
  border-color: rgba(56, 189, 248, .38);
  background:
    radial-gradient(110% 140% at 0% 0%, rgba(56, 189, 248, .24), transparent 58%),
    radial-gradient(90% 120% at 100% 100%, rgba(37, 99, 235, .18), transparent 62%),
    linear-gradient(135deg, rgba(12, 42, 74, .46), var(--surface) 66%);
  box-shadow:
    10rpx 14rpx 34rpx var(--shadow-dark),
    0 8rpx 24rpx -12rpx rgba(56, 189, 248, .26),
    inset 0 1rpx 0 var(--glass-sheen);
}
html[data-theme="dark"] .words-panel .entry.glass-card.action-words,
html.has-photo.photo-dark .words-panel .entry.glass-card.action-words {
  border-color: rgba(45, 212, 191, .38);
  background:
    radial-gradient(110% 140% at 0% 0%, rgba(45, 212, 191, .22), transparent 58%),
    radial-gradient(90% 120% at 100% 100%, rgba(6, 182, 212, .18), transparent 62%),
    linear-gradient(135deg, rgba(10, 46, 54, .46), var(--surface) 66%);
  box-shadow:
    10rpx 14rpx 34rpx var(--shadow-dark),
    0 8rpx 24rpx -12rpx rgba(45, 212, 191, .24),
    inset 0 1rpx 0 var(--glass-sheen);
}
html[data-theme="dark"] .words-panel .entry.glass-card.action-mistakes,
html.has-photo.photo-dark .words-panel .entry.glass-card.action-mistakes {
  border-color: rgba(251, 146, 60, .38);
  background:
    radial-gradient(110% 140% at 0% 0%, rgba(249, 115, 22, .24), transparent 58%),
    radial-gradient(90% 120% at 100% 100%, rgba(234, 88, 12, .18), transparent 62%),
    linear-gradient(135deg, rgba(58, 24, 10, .46), var(--surface) 66%);
  box-shadow:
    10rpx 14rpx 34rpx var(--shadow-dark),
    0 8rpx 24rpx -12rpx rgba(251, 146, 60, .26),
    inset 0 1rpx 0 var(--glass-sheen);
}
html[data-theme="dark"] .words-panel .entry.glass-card.action-quiz,
html.has-photo.photo-dark .words-panel .entry.glass-card.action-quiz {
  border-color: rgba(251, 191, 36, .38);
  background:
    radial-gradient(110% 140% at 0% 0%, rgba(245, 158, 11, .24), transparent 58%),
    radial-gradient(90% 120% at 100% 100%, rgba(217, 119, 6, .18), transparent 62%),
    linear-gradient(135deg, rgba(52, 34, 8, .46), var(--surface) 66%);
  box-shadow:
    10rpx 14rpx 34rpx var(--shadow-dark),
    0 8rpx 24rpx -12rpx rgba(251, 191, 36, .24),
    inset 0 1rpx 0 var(--glass-sheen);
}

html[data-theme="dark"] .words-panel .entry.action-review .entry-badge,
html.has-photo.photo-dark .words-panel .entry.action-review .entry-badge {
  color: #7DD3FC;
  background: rgba(14, 165, 233, .24);
  border-color: rgba(56, 189, 248, .44);
}
html[data-theme="dark"] .words-panel .entry.action-mistakes .entry-badge,
html.has-photo.photo-dark .words-panel .entry.action-mistakes .entry-badge {
  color: #FDBA74;
  background: rgba(249, 115, 22, .24);
  border-color: rgba(251, 146, 60, .44);
}
html[data-theme="dark"] .words-panel .entry.action-review .entry-arrow,
html.has-photo.photo-dark .words-panel .entry.action-review .entry-arrow { color: #7DD3FC; }
html[data-theme="dark"] .words-panel .entry.action-words .entry-arrow,
html.has-photo.photo-dark .words-panel .entry.action-words .entry-arrow { color: #5EEAD4; }
html[data-theme="dark"] .words-panel .entry.action-mistakes .entry-arrow,
html.has-photo.photo-dark .words-panel .entry.action-mistakes .entry-arrow { color: #FDBA74; }
html[data-theme="dark"] .words-panel .entry.action-quiz .entry-arrow,
html.has-photo.photo-dark .words-panel .entry.action-quiz .entry-arrow { color: #FCD34D; }

/* ── 液态玻璃适配（保留彩色通透层 + 斜向镜面高光，避免被全局白高光洗淡）── */
html.glass-liquid .words-panel .entry.glass-card.action-review {
  border-color: rgba(56, 189, 248, .54);
  background:
    linear-gradient(135deg, rgba(255, 255, 255, .28), rgba(255, 255, 255, .04) 46%, rgba(56, 189, 248, .12)),
    radial-gradient(110% 140% at 0% 0%, rgba(56, 189, 248, .22), transparent 60%),
    linear-gradient(135deg, rgba(14, 165, 233, .12), var(--surface) 68%);
  box-shadow:
    10rpx 14rpx 34rpx var(--shadow-dark),
    0 8rpx 24rpx -12rpx rgba(14, 165, 233, .28),
    inset 0 1rpx 0 var(--glass-sheen),
    inset 0 -1rpx 0 rgba(56, 189, 248, .24);
}
html.glass-liquid .words-panel .entry.glass-card.action-words {
  border-color: rgba(45, 212, 191, .54);
  background:
    linear-gradient(135deg, rgba(255, 255, 255, .28), rgba(255, 255, 255, .04) 46%, rgba(45, 212, 191, .12)),
    radial-gradient(110% 140% at 0% 0%, rgba(45, 212, 191, .20), transparent 60%),
    linear-gradient(135deg, rgba(6, 182, 212, .11), var(--surface) 68%);
  box-shadow:
    10rpx 14rpx 34rpx var(--shadow-dark),
    0 8rpx 24rpx -12rpx rgba(6, 182, 212, .26),
    inset 0 1rpx 0 var(--glass-sheen),
    inset 0 -1rpx 0 rgba(45, 212, 191, .24);
}
html.glass-liquid .words-panel .entry.glass-card.action-mistakes {
  border-color: rgba(251, 146, 60, .54);
  background:
    linear-gradient(135deg, rgba(255, 255, 255, .28), rgba(255, 255, 255, .04) 46%, rgba(249, 115, 22, .12)),
    radial-gradient(110% 140% at 0% 0%, rgba(249, 115, 22, .20), transparent 60%),
    linear-gradient(135deg, rgba(249, 115, 22, .11), var(--surface) 68%);
  box-shadow:
    10rpx 14rpx 34rpx var(--shadow-dark),
    0 8rpx 24rpx -12rpx rgba(249, 115, 22, .28),
    inset 0 1rpx 0 var(--glass-sheen),
    inset 0 -1rpx 0 rgba(251, 146, 60, .24);
}
html.glass-liquid .words-panel .entry.glass-card.action-quiz {
  border-color: rgba(251, 191, 36, .56);
  background:
    linear-gradient(135deg, rgba(255, 255, 255, .28), rgba(255, 255, 255, .04) 46%, rgba(245, 158, 11, .12)),
    radial-gradient(110% 140% at 0% 0%, rgba(251, 191, 36, .22), transparent 60%),
    linear-gradient(135deg, rgba(245, 158, 11, .11), var(--surface) 68%);
  box-shadow:
    10rpx 14rpx 34rpx var(--shadow-dark),
    0 8rpx 24rpx -12rpx rgba(245, 158, 11, .28),
    inset 0 1rpx 0 var(--glass-sheen),
    inset 0 -1rpx 0 rgba(251, 191, 36, .24);
}

html.glass-liquid[data-theme="dark"] .words-panel .entry.glass-card.action-review,
html.glass-liquid.has-photo.photo-dark .words-panel .entry.glass-card.action-review {
  border-color: rgba(125, 211, 252, .44);
  background:
    linear-gradient(135deg, rgba(255, 255, 255, .14), rgba(255, 255, 255, .02) 46%, rgba(56, 189, 248, .10)),
    radial-gradient(110% 140% at 0% 0%, rgba(56, 189, 248, .22), transparent 60%),
    linear-gradient(135deg, rgba(12, 42, 74, .34), var(--surface) 68%);
}
html.glass-liquid[data-theme="dark"] .words-panel .entry.glass-card.action-words,
html.glass-liquid.has-photo.photo-dark .words-panel .entry.glass-card.action-words {
  border-color: rgba(94, 234, 212, .44);
  background:
    linear-gradient(135deg, rgba(255, 255, 255, .14), rgba(255, 255, 255, .02) 46%, rgba(45, 212, 191, .10)),
    radial-gradient(110% 140% at 0% 0%, rgba(45, 212, 191, .20), transparent 60%),
    linear-gradient(135deg, rgba(10, 46, 54, .34), var(--surface) 68%);
}
html.glass-liquid[data-theme="dark"] .words-panel .entry.glass-card.action-mistakes,
html.glass-liquid.has-photo.photo-dark .words-panel .entry.glass-card.action-mistakes {
  border-color: rgba(253, 186, 116, .44);
  background:
    linear-gradient(135deg, rgba(255, 255, 255, .14), rgba(255, 255, 255, .02) 46%, rgba(249, 115, 22, .10)),
    radial-gradient(110% 140% at 0% 0%, rgba(249, 115, 22, .22), transparent 60%),
    linear-gradient(135deg, rgba(58, 24, 10, .34), var(--surface) 68%);
}
html.glass-liquid[data-theme="dark"] .words-panel .entry.glass-card.action-quiz,
html.glass-liquid.has-photo.photo-dark .words-panel .entry.glass-card.action-quiz {
  border-color: rgba(252, 211, 77, .44);
  background:
    linear-gradient(135deg, rgba(255, 255, 255, .14), rgba(255, 255, 255, .02) 46%, rgba(245, 158, 11, .10)),
    radial-gradient(110% 140% at 0% 0%, rgba(245, 158, 11, .22), transparent 60%),
    linear-gradient(135deg, rgba(52, 34, 8, .34), var(--surface) 68%);
}

/* ── 关闭玻璃实色底适配（全主题保持 100% 不透明高对比 + 同色系描边与微光）── */
html.glass-off .words-panel .entry.glass-card.action-review,
html.glass-off[data-theme="dark"] .words-panel .entry.glass-card.action-review,
html.glass-off.has-photo.photo-dark .words-panel .entry.glass-card.action-review {
  background-color: var(--surface-strong);
  background-image: linear-gradient(135deg, rgba(14, 165, 233, .12), transparent 62%);
  border-color: rgba(14, 165, 233, .44);
}
html.glass-off .words-panel .entry.glass-card.action-words,
html.glass-off[data-theme="dark"] .words-panel .entry.glass-card.action-words,
html.glass-off.has-photo.photo-dark .words-panel .entry.glass-card.action-words {
  background-color: var(--surface-strong);
  background-image: linear-gradient(135deg, rgba(6, 182, 212, .12), transparent 62%);
  border-color: rgba(6, 182, 212, .44);
}
html.glass-off .words-panel .entry.glass-card.action-mistakes,
html.glass-off[data-theme="dark"] .words-panel .entry.glass-card.action-mistakes,
html.glass-off.has-photo.photo-dark .words-panel .entry.glass-card.action-mistakes {
  background-color: var(--surface-strong);
  background-image: linear-gradient(135deg, rgba(249, 115, 22, .12), transparent 62%);
  border-color: rgba(249, 115, 22, .44);
}
html.glass-off .words-panel .entry.glass-card.action-quiz,
html.glass-off[data-theme="dark"] .words-panel .entry.glass-card.action-quiz,
html.glass-off.has-photo.photo-dark .words-panel .entry.glass-card.action-quiz {
  background-color: var(--surface-strong);
  background-image: linear-gradient(135deg, rgba(245, 158, 11, .12), transparent 62%);
  border-color: rgba(245, 158, 11, .44);
}

/* ── 主界面直达：扩展生词库 & 熟词僻义攻坚卡片 ── */
.words-panel .lexicon-special-stack {
  display: flex;
  flex-direction: column;
  gap: 16rpx;
  margin-top: 18rpx;
}
.words-panel .custom-lexicon-banner {
  display: flex;
  align-items: center;
  gap: 20rpx;
  width: 100%;
  padding: 22rpx 24rpx;
  border-radius: 30rpx;
  border-color: rgba(99, 102, 241, .34);
  background-image: linear-gradient(135deg, rgba(99, 102, 241, .14), rgba(139, 92, 246, .06) 68%, transparent);
  transition: transform 140ms ease;
  cursor: pointer;
}
.words-panel .custom-lexicon-banner:active { transform: scale(.985); }
.words-panel .custom-banner-icon {
  flex: 0 0 auto;
  width: 72rpx;
  height: 72rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 22rpx;
  background: linear-gradient(145deg, #6366f1, #8b5cf6);
  color: #ffffff;
  box-shadow: 6rpx 8rpx 18rpx rgba(99, 102, 241, .30);
}
.words-panel .custom-banner-copy { flex: 1; min-width: 0; }
.words-panel .custom-banner-title {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10rpx;
  font-size: 29rpx;
  font-weight: 740;
  color: var(--text);
}
.words-panel .custom-banner-total {
  padding: 2rpx 12rpx;
  border-radius: 999rpx;
  background: rgba(99, 102, 241, .16);
  color: #4f46e5;
  font-size: 19rpx;
  font-weight: 760;
}
.words-panel .custom-banner-sub {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8rpx;
  margin-top: 8rpx;
}
.words-panel .custom-tier-chip {
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  border: 1rpx solid transparent;
  font-size: 18rpx;
  font-weight: 720;
  font-variant-numeric: tabular-nums;
}
.words-panel .custom-tier-chip.is-tier-extended {
  background: rgba(99, 102, 241, .14);
  border-color: rgba(99, 102, 241, .34);
  color: #4f46e5;
}
.words-panel .custom-tier-chip.is-tier-beyond {
  background: rgba(217, 119, 6, .14);
  border-color: rgba(217, 119, 6, .36);
  color: #b45309;
}
.words-panel .custom-banner-note {
  color: var(--text-secondary);
  font-size: 18rpx;
}
.words-panel .custom-banner-actions {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 10rpx;
}
.words-panel .custom-banner-study {
  margin: 0;
  padding: 8rpx 16rpx;
  border-radius: 999rpx;
  border: 0;
  background: linear-gradient(135deg, #6366f1, #8b5cf6);
  color: #ffffff;
  font-size: 19rpx;
  font-weight: 740;
  line-height: 1.3;
}
.words-panel .custom-banner-study::after { border: 0; }
.words-panel .custom-banner-arrow { color: #6366f1; }

.words-panel .rare-banner {
  display: flex;
  align-items: center;
  gap: 20rpx;
  width: 100%;
  margin: 0;
  padding: 22rpx 24rpx;
  border-radius: 30rpx;
  border-color: rgba(217, 119, 6, .34);
  background-image: linear-gradient(135deg, rgba(245, 158, 11, .15), rgba(234, 88, 12, .06) 68%, transparent);
  text-align: left;
  transition: transform 140ms ease;
}
.words-panel .rare-banner::after { border: 0; }
.words-panel .rare-banner:active { transform: scale(.985); }
.words-panel .rare-banner-icon {
  flex: 0 0 auto;
  width: 72rpx;
  height: 72rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 22rpx;
  background: linear-gradient(145deg, #f59e0b, #ea580c);
  color: #ffffff;
  box-shadow: 6rpx 8rpx 18rpx rgba(245, 158, 11, .30);
}
.words-panel .rare-banner-copy { flex: 1; min-width: 0; }
.words-panel .rare-banner-title {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10rpx;
  font-size: 29rpx;
  font-weight: 740;
  color: var(--text);
}
.words-panel .rare-banner-badge {
  padding: 3rpx 12rpx;
  border-radius: 999rpx;
  background: rgba(217, 119, 6, .16);
  color: #b45309;
  font-size: 18rpx;
  font-weight: 740;
}
.words-panel .rare-banner-sub {
  margin-top: 6rpx;
  color: var(--text-secondary);
  font-size: 22rpx;
  line-height: 1.4;
}
.words-panel .rare-banner-arrow { color: #d97706; }

html[data-theme="dark"] .words-panel .custom-banner-total,
html.has-photo.photo-dark .words-panel .custom-banner-total,
html[data-theme="dark"] .words-panel .custom-tier-chip.is-tier-extended,
html.has-photo.photo-dark .words-panel .custom-tier-chip.is-tier-extended {
  color: #c7d2fe;
  background: rgba(99, 102, 241, .26);
  border-color: rgba(129, 140, 248, .44);
}
html[data-theme="dark"] .words-panel .custom-tier-chip.is-tier-beyond,
html.has-photo.photo-dark .words-panel .custom-tier-chip.is-tier-beyond,
html[data-theme="dark"] .words-panel .rare-banner-badge,
html.has-photo.photo-dark .words-panel .rare-banner-badge {
  color: #fde68a;
  background: rgba(245, 158, 11, .24);
  border-color: rgba(251, 191, 36, .42);
}
html[data-theme="dark"] .words-panel .custom-banner-arrow,
html.has-photo.photo-dark .words-panel .custom-banner-arrow { color: #a5b4fc; }
html[data-theme="dark"] .words-panel .rare-banner-arrow,
html.has-photo.photo-dark .words-panel .rare-banner-arrow { color: #fcd34d; }
html.glass-off .words-panel .custom-lexicon-banner,
html.glass-off[data-theme="dark"] .words-panel .custom-lexicon-banner,
html.glass-off.has-photo.photo-dark .words-panel .custom-lexicon-banner {
  background-color: var(--surface-strong);
  background-image: linear-gradient(135deg, rgba(99, 102, 241, .14), transparent 64%);
}
html.glass-off .words-panel .rare-banner,
html.glass-off[data-theme="dark"] .words-panel .rare-banner,
html.glass-off.has-photo.photo-dark .words-panel .rare-banner {
  background-color: var(--surface-strong);
  background-image: linear-gradient(135deg, rgba(245, 158, 11, .14), transparent 64%);
}

/* ── 主界面直达：魔性串词小剧场入口卡 ── */
.words-panel .story-entry {
  width: 100%;
  min-height: 118rpx;
  display: flex;
  align-items: center;
  margin: 0;
  padding: 20rpx 26rpx;
  text-align: left;
  border-color: rgba(168, 85, 247, .34);
  background-image: linear-gradient(135deg, rgba(168, 85, 247, .15), rgba(236, 72, 153, .06) 68%, transparent);
  transition: transform 140ms ease;
}
.words-panel .story-entry::after { border: 0; }
.words-panel .story-entry:active { transform: scale(.985); }
.words-panel .story-entry-icon {
  flex: 0 0 auto;
  width: 72rpx;
  height: 72rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 22rpx;
  background: linear-gradient(145deg, #8b5cf6, #ec4899);
  color: #ffffff;
  box-shadow: 6rpx 8rpx 18rpx rgba(168, 85, 247, .30);
}
.words-panel .story-entry-copy { flex: 1; min-width: 0; margin-left: 22rpx; }
.words-panel .story-entry-head { display: flex; align-items: center; gap: 10rpx; min-width: 0; }
.words-panel .story-entry-title {
  min-width: 0;
  font-size: 29rpx;
  font-weight: 740;
  color: var(--text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.words-panel .story-entry-tag {
  flex: 0 0 auto;
  padding: 3rpx 12rpx;
  border-radius: 999rpx;
  background: rgba(168, 85, 247, .16);
  color: #7c3aed;
  font-size: 18rpx;
  font-weight: 740;
}
.words-panel .story-entry-desc {
  margin-top: 6rpx;
  color: var(--text-secondary);
  font-size: 22rpx;
  line-height: 1.4;
}
.words-panel .story-entry-arrow { color: #8b5cf6; }
html[data-theme="dark"] .words-panel .story-entry-tag,
html.has-photo.photo-dark .words-panel .story-entry-tag {
  color: #e9d5ff;
  background: rgba(168, 85, 247, .26);
}
html[data-theme="dark"] .words-panel .story-entry-arrow,
html.has-photo.photo-dark .words-panel .story-entry-arrow { color: #c4b5fd; }
html.glass-off .words-panel .story-entry,
html.glass-off[data-theme="dark"] .words-panel .story-entry,
html.glass-off.has-photo.photo-dark .words-panel .story-entry {
  background-color: var(--surface-strong);
  background-image: linear-gradient(135deg, rgba(168, 85, 247, .14), transparent 64%);
}
</style>
