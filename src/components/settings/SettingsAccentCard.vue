<template>
  <view class="setting-block settings-accent-block">
    <view class="section-label">主题色</view>
    <view class="card glass-card fade-up">
      <view class="card-head">
        <view>
          <view class="card-title">控件主色调</view>
          <view class="card-copy">12 色水彩笔配色，按钮、开关和滑轨整套渐变一起换</view>
        </view>
        <view class="accent-current">{{ accentLabel }}</view>
      </view>
      <view class="accent-grid">
        <button
          v-for="option in ACCENT_THEMES"
          :key="option.name"
          class="accent-option"
          :class="{ active: settings.accent === option.name }"
          :aria-pressed="settings.accent === option.name"
          :aria-label="`使用${option.label}渐变主题`"
          @click="pickAccent(option.name)"
        >
          <view
            class="accent-swatch"
            :style="{ background: `linear-gradient(135deg, ${option.light.accent}, ${option.light.accent2} 58%, ${option.light.accent3})` }"
          >
            <view class="accent-swatch-glint" />
          </view>
          <text class="accent-option-label">{{ option.label }}</text>
        </button>
      </view>
      <view class="hint">选好后立即生效并记住。只换控件配色，不改壁纸、深浅色模式，也不改答对的绿色和答错的红色。</view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useSettingsStore } from '@/stores/settings';
import { ACCENT_THEMES, type AccentThemeName } from '@/utils/accentTheme';
import { playTapFeedback } from '@/utils/feedback';

const settings = useSettingsStore();
const accentLabel = computed(() => ACCENT_THEMES.find((item) => item.name === settings.accent)?.label ?? '星云紫');

function pickAccent(name: AccentThemeName) {
  if (settings.accent === name) return;
  settings.setAccentTheme(name);
  void playTapFeedback();
}
</script>

<style scoped>
.setting-block { min-width: 0; }
.section-label { margin: 30rpx 0 14rpx 8rpx; color: var(--text-secondary); font-size: 21rpx; font-weight: 700; letter-spacing: 3rpx; }
.card { padding: 26rpx; }
.card-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 20rpx; }
.card-title { font-size: 30rpx; font-weight: 700; color: var(--text); }
.card-copy { margin-top: 8rpx; color: var(--text-secondary); font-size: 22rpx; }
.accent-current { flex: 0 0 auto; padding: 9rpx 16rpx; border-radius: 999rpx; background: var(--accent-gradient-soft); color: var(--accent-ink); font-size: 20rpx; font-weight: 750; }
.accent-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14rpx; margin-top: 24rpx; }
.accent-option { position: relative; display: flex; min-width: 0; margin: 0; padding: 10rpx 10rpx 13rpx; flex-direction: column; align-items: center; gap: 10rpx; border: 1rpx solid var(--line); border-radius: 18rpx; background: var(--surface-soft); color: var(--text-secondary); line-height: 1.2; transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), border-color 180ms ease, box-shadow 180ms ease, background 180ms ease; }
.accent-option::after { border: 0; }
.accent-option:active { transform: scale(.95); }
.accent-option.active { border-color: var(--accent-ink); background: var(--accent-gradient-soft); color: var(--text); box-shadow: 0 0 0 3rpx var(--glow); }
.accent-option.active::after { content: ''; position: absolute; left: auto; right: 10rpx; top: 10rpx; width: 11rpx; height: 11rpx; border-radius: 50%; background: var(--accent); box-shadow: 0 0 0 3rpx rgba(255, 255, 255, .72); transform: none; transform-origin: center; }
.accent-swatch { position: relative; width: 100%; height: 48rpx; overflow: hidden; border-radius: 12rpx; box-shadow: inset 0 1rpx 0 rgba(255, 255, 255, .48), 0 5rpx 12rpx var(--shadow-dark); }
.accent-swatch-glint { position: absolute; inset: 0; background: linear-gradient(120deg, rgba(255, 255, 255, .38), transparent 44%, rgba(255, 255, 255, .10)); }
.accent-option-label { font-size: 21rpx; font-weight: 700; white-space: nowrap; }
.hint { margin-top: 18rpx; color: var(--text-secondary); font-size: 21rpx; line-height: 1.6; }
</style>

<style>
html.is-wide .settings-accent-block { break-inside: avoid; page-break-inside: avoid; }
</style>
