<template>
  <view class="exam-top-region">
    <!-- 顶部导航 -->
    <view class="top-bar exam-topbar">
      <BackButton :size="24" extra-class="exam-back-btn" @click="emit('go-back')" />
      <view class="exam-heading">
        <view class="top-title exam-title-line">
          <text>英语二真题工坊</text>
        </view>
        <view class="top-subtitle exam-subtitle">{{ headerSubtitle }}</view>
      </view>
      <view class="exam-head-actions">
        <button
          class="exam-head-btn is-lore"
          aria-label="管理角色设定卡"
          @click="emit('open-lore', '')"
        >
          <AppIcon name="book" :size="15" />
          <text class="exam-head-btn-text">设定卡</text>
          <text class="exam-head-badge">{{ loreCardsCount }}</text>
        </button>
        <button
          class="exam-head-btn is-ghost"
          aria-label="打开 Prompt 与导入 JSON"
          @click="emit('open-import')"
        >
          <AppIcon name="upload" :size="15" />
          <text class="exam-head-btn-text">导入</text>
        </button>
        <button
          class="exam-head-btn is-primary"
          :disabled="generating"
          :aria-label="`生成新${activePluginLabel}`"
          @click="emit('generate')"
        >
          <AppIcon name="sparkles" :size="15" />
          <text class="exam-head-btn-text">{{ generating ? '出题中' : `新${activePluginShortLabel}` }}</text>
        </button>
      </view>
    </view>

    <!-- 题型频道条（插件化扩展位） -->
    <scroll-view scroll-x class="exam-channel-scroll" :show-scrollbar="false">
      <view class="exam-channel-row">
        <button
          v-for="plugin in examPlugins"
          :key="plugin.id"
          class="exam-channel-chip"
          :class="{
            on: activePluginId === plugin.id && plugin.available,
            'is-locked': !plugin.available
          }"
          :aria-pressed="activePluginId === plugin.id && plugin.available"
          @click="emit('select-plugin', plugin)"
        >
          <text class="exam-channel-label">{{ plugin.shortLabel }}</text>
          <text
            class="exam-channel-badge"
            :class="plugin.available ? 'is-live' : 'is-soon'"
          >{{ plugin.available ? (plugin.practiceScoreLabel || `${plugin.totalScore}分`) : plugin.badge }}</text>
        </button>
      </view>
    </scroll-view>
    <text v-if="activePlugin.paperScoreNote" class="exam-channel-note">
      {{ activePlugin.label }} · {{ activePlugin.paperScoreNote }}
    </text>

    <!-- 4 个子视图切换胶囊 -->
    <view class="exam-tabs" role="tablist" aria-label="工坊视图切换">
      <button
        v-for="tab in viewTabs"
        :key="tab.id"
        class="exam-tab-pill"
        :class="{ on: activeTab === tab.id }"
        role="tab"
        :aria-selected="activeTab === tab.id"
        @click="emit('switch-tab', tab.id)"
      >
        <text class="exam-tab-label">{{ tab.label }}</text>
        <text v-if="tab.count > 0" class="exam-tab-count">{{ tab.count }}</text>
      </button>
    </view>

    <!-- 后台新题/精批就绪轻量条（显式路由进入收藏/错题时不抢焦，由用户按需点击切换） -->
    <view
      v-if="!generating && !grading && totalUnreadCount > 0 && backgroundSummaryText"
      class="exam-ready-banner glass-card"
      role="status"
    >
      <button class="exam-ready-main" @click="emit('open-pending-ready')">
        <view class="exam-ready-dot" aria-hidden="true" />
        <text class="exam-ready-text">{{ backgroundSummaryText }}</text>
      </button>
      <button
        class="exam-lore-toast-close"
        aria-label="忽略后台就绪提示"
        @click="emit('dismiss-pending-ready')"
      >
        <AppIcon name="close" :size="13" />
      </button>
    </view>

    <!-- 联网自动收录设定卡提示条（仅当卡片已在角色设定卡列表中真实可见时展示） -->
    <view
      v-if="visibleRecentWebLoreCards.length > 0"
      class="exam-lore-toast-banner glass-card"
      role="status"
    >
      <button
        class="exam-lore-toast-main"
        @click="emit('open-lore', visibleRecentWebLoreCards[0].id)"
      >
        <text class="exam-lore-toast-text">
          🌐 已联网收录设定卡「{{ visibleRecentWebLoreCards.map((c) => c.keyword).join('、') }}」· 点此查看
        </text>
      </button>
      <button
        class="exam-lore-toast-close"
        aria-label="关闭设定卡提示"
        @click="emit('dismiss-web-lore')"
      >
        <AppIcon name="close" :size="13" />
      </button>
    </view>

    <!-- 生成中状态条 / 错误提示条 -->
    <view v-if="generating" class="exam-gen-banner glass-card" role="status">
      <view class="exam-gen-top">
        <view class="exam-gen-dot" aria-hidden="true" />
        <text class="exam-gen-title">{{ genStatusText }}</text>
        <button
          v-if="activeGenChannel === 'cloud'"
          class="exam-gen-cancel"
          @click="emit('cancel-generate')"
        >取消</button>
      </view>
      <text v-if="streamCharCount > 0" class="exam-gen-meta">
        已接收 {{ streamCharCount }} 字符 · 完成后自动校验 JSON 并渲染交互正文
      </text>
    </view>

    <view v-else-if="genError" class="exam-error-banner glass-card" role="alert">
      <view class="exam-error-main">
        <text class="exam-error-title">{{ canContinueGenerate ? '输出因长度上限被截断' : '本次命题未完成' }}</text>
        <text class="exam-error-desc">{{ genError }}</text>
      </view>
      <view class="exam-error-actions">
        <button
          v-if="canContinueGenerate"
          class="exam-mini-btn is-primary"
          :disabled="generating"
          @click="emit('continue-generate')"
        >
          <AppIcon name="sparkles" :size="13" />
          <text>一键续写补全</text>
        </button>
        <button
          v-if="canRetryGenerate"
          class="exam-mini-btn"
          :class="{ 'is-primary': !canContinueGenerate }"
          :disabled="generating"
          @click="emit('retry-generate')"
        >
          <AppIcon name="reset" :size="13" />
          <text>一键重试命题</text>
        </button>
        <button class="exam-mini-btn is-accent" @click="emit('open-import')">
          <text>手动导入 JSON</text>
        </button>
        <button class="exam-mini-btn" @click="emit('dismiss-gen-error')">
          <text>收起</text>
        </button>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import AppIcon from '@/components/AppIcon.vue';
import BackButton from '@/components/ui/BackButton.vue';
import type { ExamTypeId, ExamTypePlugin, LoreCard } from '@/utils/examStudio';

export type ExamViewTab = 'practice' | 'wrong' | 'fav_q' | 'archive';

defineProps<{
  headerSubtitle: string;
  loreCardsCount: number;
  generating: boolean;
  grading: boolean;
  activePluginId: ExamTypeId;
  activePlugin: ExamTypePlugin;
  activePluginLabel: string;
  activePluginShortLabel: string;
  examPlugins: readonly ExamTypePlugin[];
  activeTab: ExamViewTab;
  viewTabs: Array<{ id: ExamViewTab; label: string; count: number }>;
  totalUnreadCount: number;
  backgroundSummaryText: string;
  visibleRecentWebLoreCards: LoreCard[];
  activeGenChannel: string;
  genStatusText: string;
  streamCharCount: number;
  genError: string;
  canContinueGenerate: boolean;
  canRetryGenerate: boolean;
}>();

const emit = defineEmits<{
  'go-back': [];
  'open-lore': [highlightId: string];
  'open-import': [];
  'generate': [];
  'select-plugin': [plugin: ExamTypePlugin];
  'switch-tab': [tab: ExamViewTab];
  'open-pending-ready': [];
  'dismiss-pending-ready': [];
  'dismiss-web-lore': [];
  'cancel-generate': [];
  'continue-generate': [];
  'retry-generate': [];
  'dismiss-gen-error': [];
}>();
</script>

<style scoped>
.exam-top-region {
  flex: 0 0 auto;
}

.exam-topbar {
  gap: 12rpx;
  margin-bottom: 18rpx;
  flex-wrap: wrap;
}

.exam-back-btn {
  flex: 0 0 auto;
}

.exam-heading {
  flex: 1;
  min-width: 180rpx;
}

.exam-title-line {
  font-size: 34rpx;
  font-weight: 780;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.exam-subtitle {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.exam-head-actions {
  display: flex;
  align-items: center;
  gap: 8rpx;
  flex: 0 0 auto;
}

.exam-head-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5rpx;
  height: 64rpx;
  margin: 0;
  padding: 0 15rpx;
  border-radius: 20rpx;
  border: 1rpx solid var(--line);
  font-size: 22rpx;
  font-weight: 700;
  line-height: 1;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.14s ease;
}
.exam-head-btn::after { border: 0; }
.exam-head-btn:active { transform: scale(0.95); }
.exam-head-btn[disabled] { opacity: 0.5; }
.exam-head-btn.is-ghost {
  background: var(--surface);
  color: var(--text);
}
.exam-head-btn.is-lore {
  background: rgba(var(--accent-rgb), 0.12);
  border-color: rgba(var(--accent-rgb), 0.34);
  color: var(--accent-ink);
}
.exam-head-badge {
  min-width: 28rpx;
  padding: 2rpx 8rpx;
  border-radius: 999rpx;
  background: rgba(var(--accent-rgb), 0.20);
  color: var(--accent-ink);
  font-size: 18rpx;
  font-weight: 780;
  font-variant-numeric: tabular-nums;
  text-align: center;
}
.exam-head-btn.is-primary {
  background: var(--accent-gradient);
  border-color: transparent;
  color: var(--accent-contrast);
  box-shadow: 4rpx 8rpx 18rpx var(--glow);
}
.exam-head-btn-text {
  white-space: nowrap;
}

.exam-ready-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10rpx;
  padding: 12rpx 16rpx;
  margin-bottom: 14rpx;
  border-color: rgba(22, 136, 95, 0.36);
  background: rgba(22, 136, 95, 0.10);
}
.exam-ready-main {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 10rpx;
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
  text-align: left;
}
.exam-ready-main::after { border: 0; }
.exam-ready-dot {
  width: 14rpx;
  height: 14rpx;
  border-radius: 50%;
  background: #ef4444;
  flex: 0 0 auto;
}
.exam-ready-text {
  font-size: 22rpx;
  font-weight: 720;
  line-height: 1.4;
  color: var(--success);
}

.exam-lore-toast-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10rpx;
  padding: 12rpx 16rpx;
  margin-bottom: 14rpx;
  border-color: rgba(var(--accent-rgb), 0.38);
  background: rgba(var(--accent-rgb), 0.10);
}
.exam-lore-toast-main {
  flex: 1;
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
  text-align: left;
}
.exam-lore-toast-main::after { border: 0; }
.exam-lore-toast-text {
  font-size: 22rpx;
  font-weight: 700;
  line-height: 1.4;
  color: var(--accent-ink);
}
.exam-lore-toast-close {
  flex: 0 0 auto;
  width: 44rpx;
  height: 44rpx;
  margin: 0;
  padding: 0;
  border-radius: 12rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text-secondary);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.exam-lore-toast-close::after { border: 0; }
.exam-lore-toast-close:active { transform: scale(0.94); }

.exam-channel-scroll {
  width: 100%;
  white-space: nowrap;
  margin-bottom: 6rpx;
}
.exam-channel-note {
  display: block;
  margin: 0 4rpx 14rpx;
  color: var(--text-secondary);
  font-size: 21rpx;
  line-height: 1.38;
}
.exam-channel-row {
  display: inline-flex;
  align-items: center;
  gap: 10rpx;
  padding: 4rpx 2rpx;
}
.exam-channel-chip {
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
  margin: 0;
  padding: 10rpx 18rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text-secondary);
  font-size: 23rpx;
  font-weight: 680;
  line-height: 1.2;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.14s ease;
}
.exam-channel-chip::after { border: 0; }
.exam-channel-chip:active { transform: scale(0.95); }
.exam-channel-chip.on {
  background: var(--accent-gradient-soft);
  border-color: rgba(var(--accent-rgb), 0.42);
  color: var(--accent-ink);
}
.exam-channel-chip.is-locked {
  opacity: 0.72;
}
.exam-channel-badge {
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  font-size: 18rpx;
  font-weight: 720;
}
.exam-channel-badge.is-live {
  background: rgba(var(--accent-rgb), 0.16);
  color: var(--accent-ink);
}
.exam-channel-badge.is-soon {
  background: var(--surface-soft);
  color: var(--text-secondary);
}

.exam-tabs {
  display: flex;
  align-items: center;
  gap: 10rpx;
  margin-bottom: 18rpx;
  flex-wrap: wrap;
}
.exam-tab-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6rpx;
  margin: 0;
  padding: 11rpx 20rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 23rpx;
  font-weight: 680;
  line-height: 1.2;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.14s ease;
}
.exam-tab-pill::after { border: 0; }
.exam-tab-pill:active { transform: scale(0.95); }
.exam-tab-pill.on {
  background: var(--accent-gradient);
  border-color: transparent;
  color: var(--accent-contrast);
  box-shadow: 4rpx 8rpx 16rpx var(--glow);
}
.exam-tab-count {
  min-width: 30rpx;
  padding: 1rpx 8rpx;
  border-radius: 999rpx;
  background: rgba(255, 255, 255, 0.24);
  font-size: 19rpx;
  font-weight: 740;
  font-variant-numeric: tabular-nums;
  text-align: center;
}
.exam-tab-pill:not(.on) .exam-tab-count {
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
}

.exam-gen-banner {
  padding: 18rpx 22rpx;
  margin-bottom: 18rpx;
  border-color: rgba(var(--accent-rgb), 0.34);
  display: flex;
  flex-direction: column;
  gap: 8rpx;
}
.exam-gen-top {
  display: flex;
  align-items: center;
  gap: 12rpx;
}
.exam-gen-dot {
  width: 14rpx;
  height: 14rpx;
  border-radius: 999rpx;
  background: var(--accent);
  animation: exam-pulse 1.1s ease-in-out infinite;
  will-change: transform, opacity;
}
@keyframes exam-pulse {
  0%, 100% { opacity: 0.45; transform: scale(0.85); }
  50% { opacity: 1; transform: scale(1.18); }
}
.exam-gen-title {
  flex: 1;
  min-width: 0;
  font-size: 25rpx;
  font-weight: 720;
  color: var(--text);
}
.exam-gen-cancel {
  margin: 0;
  padding: 6rpx 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 21rpx;
  font-weight: 660;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.exam-gen-cancel::after { border: 0; }
.exam-gen-cancel:active { transform: scale(0.95); }
.exam-gen-meta {
  font-size: 21rpx;
  color: var(--text-secondary);
}

.exam-error-banner {
  padding: 18rpx 22rpx;
  margin-bottom: 18rpx;
  border-color: rgba(215, 76, 100, 0.38);
  display: flex;
  flex-direction: column;
  gap: 12rpx;
}
.exam-error-main {
  display: flex;
  flex-direction: column;
  gap: 4rpx;
}
.exam-error-title {
  font-size: 25rpx;
  font-weight: 740;
  color: var(--danger);
}
.exam-error-desc {
  font-size: 22rpx;
  line-height: 1.5;
  color: var(--text-secondary);
  word-break: break-word;
}
.exam-error-actions {
  display: flex;
  align-items: center;
  gap: 10rpx;
  flex-wrap: wrap;
}

.exam-mini-btn {
  display: inline-flex;
  align-items: center;
  gap: 6rpx;
  margin: 0;
  padding: 8rpx 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text);
  font-size: 20rpx;
  font-weight: 680;
  line-height: 1.25;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.exam-mini-btn::after { border: 0; }
.exam-mini-btn:active { transform: scale(0.95); }
.exam-mini-btn.is-accent {
  border-color: rgba(var(--accent-rgb), 0.34);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-ink);
}
.exam-mini-btn.is-primary {
  border-color: transparent;
  background: var(--accent-gradient);
  color: var(--accent-contrast);
}
.exam-mini-btn[disabled] {
  opacity: 0.5;
}

@media (prefers-reduced-motion: reduce) {
  .exam-gen-dot,
  .exam-head-btn,
  .exam-channel-chip,
  .exam-tab-pill,
  .exam-mini-btn {
    animation: none;
    transition: none;
  }
}
</style>
