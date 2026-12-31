<template>
  <view class="setting-block settings-glass-block">
    <view class="section-label">玻璃质感</view>
    <view class="card glass-card fade-up">
      <view class="dim-head">
        <view>
          <view class="card-title">雾化与玻璃</view>
          <view class="card-copy">壁纸的雾化程度、控件的玻璃质感，各走一个滑块</view>
        </view>
        <view class="glass-head-actions">
          <view class="dim-state">{{ settings.glassEffect ? dimState : '已关闭' }}</view>
          <view
            class="toggle"
            :class="{ on: settings.glassEffect }"
            role="switch"
            :aria-checked="settings.glassEffect"
            aria-label="玻璃质感总开关"
            @click="toggleGlassEffect"
          >
            <view class="toggle-knob" />
          </view>
        </view>
      </view>

      <view class="glass-body" :class="{ 'is-off': !settings.glassEffect }">
        <view v-if="settings.background" class="dim-row" :class="{ 'is-custom': settings.dimMode === 'custom' }">
          <button
            v-for="preset in dimPresets"
            :key="preset.value"
            class="dim-chip"
            :class="{ active: settings.dimMode === 'preset' && settings.bgDim === preset.value && settings.glass === preset.value }"
            @click="applyPreset(preset.value)"
          >
            <view class="dim-swatch" :style="{ background: preset.swatch }" />
            <text>{{ preset.label }}</text>
          </button>
        </view>

        <view v-if="settings.background" class="slider-block" :class="{ 'is-preset': settings.dimMode === 'preset' }">
          <view class="slider-head">
            <text class="slider-name">壁纸雾化</text>
            <text class="slider-value">{{ settings.bgDim }}</text>
          </view>
          <view class="dim-scale">
            <text class="dim-edge">清晰</text>
            <slider
              class="dim-slider"
              :value="settings.bgDim"
              :min="0"
              :max="100"
              :step="1"
              :active-color="sliderPalette.accent"
              background-color="rgba(126, 143, 167, .24)"
              block-color="#FFFFFF"
              :block-size="22"
              @changing="onFogPreview"
              @change="onFogCommit"
            />
            <text class="dim-edge">压暗</text>
          </view>
        </view>

        <view v-if="settings.background" class="slider-block" :class="{ 'is-preset': settings.dimMode === 'preset' }">
          <view class="slider-head">
            <text class="slider-name">控件玻璃</text>
            <text class="slider-value">{{ settings.glass }}</text>
          </view>
          <view class="dim-scale">
            <text class="dim-edge">裸玻璃</text>
            <slider
              class="dim-slider"
              :value="settings.glass"
              :min="0"
              :max="100"
              :step="1"
              :active-color="sliderPalette.accent2"
              background-color="rgba(126, 143, 167, .24)"
              block-color="#FFFFFF"
              :block-size="22"
              @changing="onGlassPreview"
              @change="onGlassCommit"
            />
            <text class="dim-edge">实底</text>
          </view>
        </view>

        <view class="glass-mode-row">
          <button
            class="glass-mode"
            :class="{ active: settings.glassMode === 'fog' }"
            :aria-pressed="settings.glassMode === 'fog'"
            @click="pickGlassMode('fog')"
          >
            <view class="glass-sample is-fog" />
            <view class="glass-mode-copy">
              <text class="glass-mode-name">雾玻璃</text>
              <text class="glass-mode-sub">厚 · 柔 · 磨砂</text>
            </view>
          </button>
          <button
            class="glass-mode"
            :class="{ active: settings.glassMode === 'liquid' }"
            :aria-pressed="settings.glassMode === 'liquid'"
            @click="pickGlassMode('liquid')"
          >
            <view class="glass-sample is-liquid" />
            <view class="glass-mode-copy">
              <text class="glass-mode-name">液态玻璃</text>
              <text class="glass-mode-sub">薄 · 亮 · 透</text>
            </view>
          </button>
        </view>

        <view class="hint">
          <template v-if="settings.background">
            三档是快捷方式：点一下两个滑块同时落到 25 / 50 / 75，之后仍可单独微调。
            手一碰任一滑块，三档就变灰；点回三档，滑块跟着回到预设值。
            两种玻璃都受「控件玻璃」滑块控制：往右更实，往左更透。
          </template>
          <template v-else>
            导入自定义背景后，还能分别调「壁纸雾化」和「控件玻璃」两根滑块；现在就可以先挑玻璃质感。
          </template>
          {{ settings.glassEffect
            ? '手机发烫、滑动发卡可以关掉上面的总开关：全局改用实色，不再实时模糊壁纸。'
            : '玻璃质感已关闭，全部改用实色底，滑动更省电流畅；打开总开关即可恢复磨砂效果。' }}
        </view>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useSettingsStore } from '@/stores/settings';
import { accentThemePalette } from '@/utils/accentTheme';
import { playTapFeedback } from '@/utils/feedback';
import { DIM_PRESETS } from '@/utils/storage';

const settings = useSettingsStore();

const PRESET_SWATCH: Record<number, string> = {
  25: 'linear-gradient(135deg, rgba(255,255,255,.16), rgba(20,26,38,.22))',
  50: 'linear-gradient(135deg, rgba(20,26,38,.42), rgba(20,26,38,.58))',
  75: 'linear-gradient(135deg, rgba(14,20,30,.68), rgba(14,20,30,.86))'
};
const dimPresets = DIM_PRESETS.map((item) => ({ ...item, swatch: PRESET_SWATCH[item.value] }));
const sliderPalette = computed(() => accentThemePalette(settings.accent, settings.resolved));

const dimState = computed(() => {
  if (settings.dimMode === 'preset') {
    const preset = DIM_PRESETS.find((item) => item.value === settings.bgDim && item.value === settings.glass);
    if (preset) return preset.label;
  }
  return '自定义';
});

function dimValue(event: { detail?: { value?: number | string } }): number | null {
  const value = Number(event?.detail?.value);
  return Number.isFinite(value) ? value : null;
}

function onFogPreview(event: { detail?: { value?: number | string } }) {
  const value = dimValue(event);
  if (value !== null) settings.setBgDim(value, false);
}

function onFogCommit(event: { detail?: { value?: number | string } }) {
  const value = dimValue(event);
  if (value !== null) settings.setBgDim(value, true);
}

function onGlassPreview(event: { detail?: { value?: number | string } }) {
  const value = dimValue(event);
  if (value !== null) settings.setGlass(value, false);
}

function onGlassCommit(event: { detail?: { value?: number | string } }) {
  const value = dimValue(event);
  if (value !== null) settings.setGlass(value, true);
}

function pickGlassMode(mode: 'fog' | 'liquid') {
  if (settings.glassMode === mode) return;
  settings.setGlassMode(mode);
  void playTapFeedback();
}

function toggleGlassEffect() {
  settings.setGlassEffect(!settings.glassEffect);
  if (settings.haptic) void playTapFeedback();
}

function applyPreset(value: number) {
  settings.setDimPreset(value);
  void playTapFeedback();
}
</script>

<style scoped>
.setting-block { min-width: 0; }
.section-label { margin: 30rpx 0 14rpx 8rpx; color: var(--text-secondary); font-size: 21rpx; font-weight: 700; letter-spacing: 3rpx; }
.card { padding: 26rpx; }
.card-title { font-size: 30rpx; font-weight: 700; color: var(--text); }
.card-copy { margin-top: 8rpx; color: var(--text-secondary); font-size: 22rpx; }
.dim-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 18rpx; }
.glass-head-actions { display: flex; flex: 0 0 auto; align-items: center; gap: 16rpx; }
.dim-state { flex: 0 0 auto; min-width: 86rpx; padding: 8rpx 18rpx; border-radius: 999rpx; background: var(--surface-soft); border: 1rpx solid var(--line); color: var(--accent-ink); text-align: center; font-size: 22rpx; font-weight: 750; letter-spacing: 1rpx; }
.toggle { position: relative; flex: 0 0 auto; width: 92rpx; height: 54rpx; margin-top: 4rpx; border-radius: 999rpx; background: rgba(126, 143, 167, .34); box-shadow: inset 0 2rpx 6rpx var(--shadow-dark); transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), background 200ms ease, box-shadow 200ms ease; }
.toggle:active { transform: scale(.94); }
.toggle.on { background: linear-gradient(135deg, var(--accent), var(--accent-2)); }
.toggle-knob { position: absolute; top: 5rpx; left: 5rpx; width: 44rpx; height: 44rpx; border-radius: 50%; background: #fff; box-shadow: 0 2rpx 8rpx rgba(12, 18, 30, .22); transition: transform 200ms cubic-bezier(.32, .72, .24, 1); }
.toggle.on .toggle-knob { transform: translateX(38rpx); }
.glass-body { transition: opacity 200ms ease; }
.glass-body.is-off { opacity: .4; pointer-events: none; }
.dim-row { display: flex; gap: 12rpx; margin-top: 24rpx; transition: opacity 220ms ease; }
.dim-row.is-custom { opacity: .42; filter: grayscale(.6); }
.dim-chip { display: flex; flex: 1; flex-direction: column; align-items: center; gap: 10rpx; height: auto; margin: 0; padding: 14rpx 10rpx 12rpx; border-radius: 18rpx; border: 1rpx solid var(--line); background: var(--surface-soft); color: var(--text-secondary); font-size: 21rpx; line-height: 1.2; transition: border-color 180ms ease, color 180ms ease, box-shadow 180ms ease, transform 0.14s cubic-bezier(0.22, 1, 0.36, 1); }
.dim-chip::after { border: 0; }
.dim-chip:active { transform: scale(.95); }
.dim-chip.active { border-color: var(--accent-ink); color: var(--text); box-shadow: 0 0 0 3rpx var(--glow); }
.dim-swatch { width: 100%; height: 38rpx; border-radius: 10rpx; box-shadow: inset 0 0 0 1rpx var(--line); }
.slider-block { margin-top: 20rpx; padding: 14rpx 4rpx 4rpx; border-radius: 18rpx; transition: opacity 220ms ease; }
.slider-block.is-preset { opacity: .56; filter: grayscale(.3); }
.slider-head { display: flex; align-items: baseline; justify-content: space-between; gap: 12rpx; padding: 0 6rpx; }
.slider-name { color: var(--text); font-size: 24rpx; font-weight: 700; }
.slider-value { color: var(--accent-ink); font-size: 22rpx; font-weight: 750; font-variant-numeric: tabular-nums; }
.dim-scale { display: flex; align-items: center; gap: 12rpx; margin-top: 10rpx; }
.dim-edge { flex: 0 0 auto; color: var(--text-secondary); font-size: 20rpx; white-space: nowrap; }
.dim-slider { flex: 1; min-width: 0; margin: 0 6rpx; }
:deep(.uni-slider) { margin: 0; padding: 16rpx 0; }
:deep(.uni-slider-handle-wrapper) { height: 14rpx !important; border-radius: 999rpx; background: rgba(126, 143, 167, .22) !important; box-shadow: inset 0 2rpx 5rpx rgba(16, 28, 44, .16); }
:deep(.uni-slider-track) { height: 14rpx !important; border-radius: 999rpx; background: var(--accent-track) !important; }
:deep(.uni-slider-handle) { border: 0 !important; background: transparent !important; box-shadow: none !important; }
:deep(.uni-slider-thumb) { box-shadow: 0 0 0 6rpx rgba(255, 255, 255, .55), 0 5rpx 14rpx rgba(40, 48, 83, .30) !important; }
.glass-mode-row { display: grid; grid-template-columns: 1fr 1fr; gap: 14rpx; margin-top: 24rpx; }
.glass-mode { display: flex; align-items: center; gap: 14rpx; margin: 0; padding: 12rpx 14rpx 12rpx 12rpx; border-radius: 18rpx; border: 1rpx solid var(--line); background: var(--surface-soft); text-align: left; transition: border-color 180ms ease, box-shadow 180ms ease, transform 0.14s cubic-bezier(0.22, 1, 0.36, 1); }
.glass-mode::after { border: 0; }
.glass-mode:active { transform: scale(.96); }
.glass-mode.active { border-color: var(--accent-ink); box-shadow: 0 0 0 3rpx var(--glow); }
.glass-sample { flex: 0 0 auto; width: 86rpx; height: 62rpx; border-radius: 12rpx; }
.glass-sample.is-fog {
  background: linear-gradient(135deg, rgba(255, 255, 255, .62), rgba(150, 172, 204, .46));
  border: 1rpx solid rgba(255, 255, 255, .52);
  box-shadow: inset 0 3rpx 12rpx rgba(255, 255, 255, .55), 0 4rpx 10rpx rgba(20, 30, 48, .16);
}
.glass-sample.is-liquid {
  background:
    linear-gradient(122deg, rgba(255, 255, 255, .82) 0%, rgba(255, 255, 255, .10) 34%, rgba(255, 255, 255, .04) 62%, rgba(255, 255, 255, .34) 100%),
    linear-gradient(135deg, rgba(126, 196, 255, .26), rgba(186, 140, 255, .18));
  border: 1rpx solid rgba(255, 255, 255, .92);
  box-shadow: inset 0 1rpx 0 rgba(255, 255, 255, .96), inset 0 -1rpx 0 rgba(255, 255, 255, .34), 0 4rpx 12rpx rgba(20, 30, 48, .14);
}
.glass-mode-copy { display: flex; flex-direction: column; gap: 4rpx; min-width: 0; }
.glass-mode-name { color: var(--text); font-size: 22rpx; font-weight: 750; white-space: nowrap; }
.glass-mode-sub { color: var(--text-secondary); font-size: 17rpx; letter-spacing: .5rpx; white-space: nowrap; }
.hint { margin-top: 18rpx; color: var(--text-secondary); font-size: 21rpx; line-height: 1.6; }
</style>

<style>
html[data-theme="dark"] .settings-glass-block .uni-slider-thumb {
  box-shadow: 0 0 0 6rpx rgba(236, 243, 255, .50), 0 5rpx 14rpx rgba(0, 0, 0, .46) !important;
}
html.is-wide .settings-glass-block { break-inside: avoid; page-break-inside: avoid; }
</style>
