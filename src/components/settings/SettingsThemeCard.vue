<template>
  <view class="setting-block settings-theme-block">
    <view class="section-label">主题</view>
    <view class="card glass-card fade-up">
      <view class="card-head">
        <view class="card-title-wrap">
          <view class="card-title">深色模式</view>
          <view class="card-copy">自动跟随系统，也可以固定在浅色或深色</view>
        </view>
        <view class="theme-chip">
          <AppIcon :name="settings.resolved === 'dark' ? 'moon' : 'sun'" :size="18" />
          <text>{{ settings.resolved === 'dark' ? '深色' : '浅色' }}</text>
        </view>
      </view>
      <view class="theme-row">
        <button
          v-for="option in THEME_OPTIONS"
          :key="option.value"
          class="theme-option"
          :class="{ active: settings.mode === option.value }"
          :aria-pressed="settings.mode === option.value"
          @click="pickTheme(option.value)"
        >
          <AppIcon :name="option.icon" :size="19" />
          <text class="theme-option-label">{{ option.label }}</text>
        </button>
      </view>
      <view class="hint">选「自动」时系统换成深色，App 立刻跟着换；选「浅色 / 深色」就固定住，不再随系统变。</view>
    </view>
  </view>
</template>

<script setup lang="ts">
import AppIcon from '@/components/AppIcon.vue';
import { useSettingsStore } from '@/stores/settings';
import { playTapFeedback } from '@/utils/feedback';
import type { ThemeMode } from '@/utils/storage';

const settings = useSettingsStore();

const THEME_OPTIONS: Array<{ value: ThemeMode; label: string; icon: string }> = [
  { value: 'system', label: '自动', icon: 'auto' },
  { value: 'light', label: '浅色', icon: 'sun' },
  { value: 'dark', label: '深色', icon: 'moon' }
];

function pickTheme(mode: ThemeMode) {
  if (settings.mode === mode) return;
  settings.setThemeMode(mode);
  void playTapFeedback();
}
</script>

<style scoped>
.setting-block { min-width: 0; }
.section-label { margin: 30rpx 0 14rpx 8rpx; color: var(--text-secondary); font-size: 21rpx; font-weight: 700; letter-spacing: 3rpx; }
.card { padding: 26rpx; }
.card-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 20rpx; }
.card-title-wrap { flex: 1; min-width: 0; }
.card-title { font-size: 30rpx; font-weight: 700; color: var(--text); }
.card-copy { margin-top: 8rpx; color: var(--text-secondary); font-size: 22rpx; }
.theme-chip { display: flex; flex: 0 0 auto; align-items: center; gap: 8rpx; padding: 10rpx 18rpx; border-radius: 999rpx; background: var(--surface-soft); border: 1rpx solid var(--line); color: var(--accent-ink); font-size: 21rpx; font-weight: 650; }
.theme-row { display: flex; gap: 12rpx; margin-top: 22rpx; }
.theme-option { display: flex; flex: 1; align-items: center; justify-content: center; gap: 10rpx; height: 78rpx; margin: 0; padding: 0 8rpx; border-radius: 18rpx; border: 1rpx solid var(--line); background: var(--surface-soft); color: var(--text-secondary); line-height: 1; font-size: 23rpx; font-weight: 650; transition: border-color 180ms ease, color 180ms ease, box-shadow 180ms ease, transform 0.14s cubic-bezier(0.22, 1, 0.36, 1); }
.theme-option::after { border: 0; }
.theme-option:active { transform: scale(.95); }
.theme-option.active { border-color: var(--accent-ink); color: var(--text); box-shadow: 0 0 0 3rpx var(--glow); }
.theme-option-label { font-size: 23rpx; }
.hint { margin-top: 18rpx; color: var(--text-secondary); font-size: 21rpx; line-height: 1.6; }
</style>

<style>
html.is-wide .settings-theme-block { break-inside: avoid; page-break-inside: avoid; }
</style>
