<template>
  <view class="setting-block settings-accent-block">
    <view class="section-label">主题色</view>
    <view class="card glass-card fade-up">
      <view class="card-head">
        <view>
          <view class="card-title">控件主色调</view>
          <view class="card-copy">支持壁纸自动取色与 12 色水彩笔，按钮、开关和滑轨整套渐变一起换</view>
        </view>
        <view class="accent-current">{{ accentLabel }}</view>
      </view>

      <!-- 来自壁纸（自动取色）专属色块：纯前端离线取色、浅/暗双模式自动校准 -->
      <button
        class="accent-wallpaper-option"
        :class="{ active: settings.accent === 'wallpaper', 'is-idle': !settings.background }"
        :aria-pressed="settings.accent === 'wallpaper'"
        aria-label="使用来自壁纸自动取色主题"
        @click="pickAccent('wallpaper')"
      >
        <view
          class="accent-wallpaper-swatch"
          :style="{ background: wallpaperSwatchGradient }"
        >
          <view class="accent-swatch-glint" />
          <view class="accent-wallpaper-icon" :style="{ color: wallpaperPreviewPalette.contrast }">
            <AppIcon name="sparkles" :size="16" />
          </view>
        </view>
        <view class="accent-wallpaper-copy">
          <view class="accent-wallpaper-title-row">
            <text class="accent-wallpaper-title">来自壁纸</text>
            <text class="accent-wallpaper-badge">自动取色</text>
          </view>
          <text class="accent-wallpaper-sub">{{ wallpaperAccentHint }}</text>
        </view>
      </button>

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
      <view class="hint">选好后立即生效并记住。选中「来自壁纸」后，导入新壁纸、切换历史壁纸或切换深浅色模式时都会全离线自动换色；不改壁纸本身，也不改答对的绿色和答错的红色。</view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, onMounted, watch } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import { useSettingsStore } from '@/stores/settings';
import {
  ACCENT_THEME_DEFAULT,
  ACCENT_THEMES,
  WALLPAPER_ACCENT_THEME,
  accentThemePalette,
  type AccentThemeName
} from '@/utils/accentTheme';
import { playTapFeedback } from '@/utils/feedback';

const settings = useSettingsStore();

onMounted(() => {
  if (settings.background && !settings.currentWallpaperAccent) {
    void settings.ensureCurrentWallpaperAccent();
  }
});

watch(
  () => settings.background,
  (bg) => {
    if (bg && !settings.currentWallpaperAccent) {
      void settings.ensureCurrentWallpaperAccent();
    }
  }
);

const accentLabel = computed(() => {
  if (settings.accent === WALLPAPER_ACCENT_THEME) return '来自壁纸';
  return ACCENT_THEMES.find((item) => item.name === settings.accent)?.label ?? '星云紫';
});

const wallpaperPreviewPalette = computed(() => {
  const theme = settings.activeWallpaperAccentTheme;
  if (settings.background && theme) {
    return theme[settings.resolved];
  }
  return accentThemePalette(ACCENT_THEME_DEFAULT, settings.resolved);
});

const wallpaperSwatchGradient = computed(() => {
  const p = wallpaperPreviewPalette.value;
  return `linear-gradient(135deg, ${p.accent}, ${p.accent2} 58%, ${p.accent3})`;
});

const wallpaperAccentHint = computed(() => {
  if (!settings.background) {
    return '启用自定义壁纸后自动取色';
  }
  const record = settings.currentWallpaperAccent;
  if (!record) {
    return '正在离线采样当前壁纸主色…';
  }
  if (record.fallback) {
    return '当前壁纸偏灰白，已柔和回退默认星云紫';
  }
  return `已离线提取主色 ${record.seedHex} · 自动适配深浅对比度`;
});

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
.card-copy { margin-top: 8rpx; color: var(--text-secondary); font-size: 22rpx; line-height: 1.45; }
.accent-current { flex: 0 0 auto; padding: 9rpx 16rpx; border-radius: 999rpx; background: var(--accent-gradient-soft); color: var(--accent-ink); font-size: 20rpx; font-weight: 750; }

.accent-wallpaper-option {
  position: relative;
  display: flex;
  width: 100%;
  margin: 22rpx 0 0;
  padding: 14rpx 16rpx;
  align-items: center;
  gap: 16rpx;
  border: 1rpx solid var(--line);
  border-radius: 20rpx;
  background: var(--surface-soft);
  color: var(--text);
  text-align: left;
  line-height: 1.25;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), border-color 180ms ease, box-shadow 180ms ease, background 180ms ease;
}
.accent-wallpaper-option::after { border: 0; }
.accent-wallpaper-option:active { transform: scale(.96); }
.accent-wallpaper-option.active {
  border-color: var(--accent-ink);
  background: var(--accent-gradient-soft);
  box-shadow: 0 0 0 3rpx var(--glow);
}
.accent-wallpaper-option.active::after {
  content: '';
  position: absolute;
  left: auto;
  right: 14rpx;
  top: 14rpx;
  width: 11rpx;
  height: 11rpx;
  border-radius: 50%;
  background: var(--accent);
  box-shadow: 0 0 0 3rpx rgba(255, 255, 255, .72);
  transform: none;
  transform-origin: center;
}
.accent-wallpaper-option.is-idle .accent-wallpaper-swatch {
  opacity: 0.72;
}
.accent-wallpaper-swatch {
  position: relative;
  flex: 0 0 auto;
  width: 112rpx;
  height: 68rpx;
  overflow: hidden;
  border-radius: 14rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: inset 0 1rpx 0 rgba(255, 255, 255, .48), 0 5rpx 12rpx var(--shadow-dark);
}
.accent-wallpaper-icon {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: center;
}
.accent-wallpaper-copy {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6rpx;
  padding-right: 18rpx;
}
.accent-wallpaper-title-row {
  display: flex;
  align-items: center;
  gap: 10rpx;
  flex-wrap: wrap;
}
.accent-wallpaper-title {
  color: var(--text);
  font-size: 24rpx;
  font-weight: 740;
}
.accent-wallpaper-badge {
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.34);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-ink);
  font-size: 18rpx;
  font-weight: 700;
}
.accent-wallpaper-sub {
  color: var(--text-secondary);
  font-size: 20rpx;
  line-height: 1.4;
}

.accent-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14rpx; margin-top: 16rpx; }
.accent-option { position: relative; display: flex; min-width: 0; margin: 0; padding: 10rpx 10rpx 13rpx; flex-direction: column; align-items: center; gap: 10rpx; border: 1rpx solid var(--line); border-radius: 18rpx; background: var(--surface-soft); color: var(--text-secondary); line-height: 1.2; transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), border-color 180ms ease, box-shadow 180ms ease, background 180ms ease; }
.accent-option::after { border: 0; }
.accent-option:active { transform: scale(.95); }
.accent-option.active { border-color: var(--accent-ink); background: var(--accent-gradient-soft); color: var(--text); box-shadow: 0 0 0 3rpx var(--glow); }
.accent-option.active::after { content: ''; position: absolute; left: auto; right: 10rpx; top: 10rpx; width: 11rpx; height: 11rpx; border-radius: 50%; background: var(--accent); box-shadow: 0 0 0 3rpx rgba(255, 255, 255, .72); transform: none; transform-origin: center; }
.accent-swatch { position: relative; width: 100%; height: 48rpx; overflow: hidden; border-radius: 12rpx; box-shadow: inset 0 1rpx 0 rgba(255, 255, 255, .48), 0 5rpx 12rpx var(--shadow-dark); }
.accent-swatch-glint { position: absolute; inset: 0; background: linear-gradient(120deg, rgba(255, 255, 255, .38), transparent 44%, rgba(255, 255, 255, .10)); }
.accent-option-label { font-size: 21rpx; font-weight: 700; white-space: nowrap; }
.hint { margin-top: 18rpx; color: var(--text-secondary); font-size: 21rpx; line-height: 1.6; }

@media (prefers-reduced-motion: reduce) {
  .accent-wallpaper-option,
  .accent-option {
    transition: none;
  }
}
</style>

<style>
html.is-wide .settings-accent-block { break-inside: avoid; page-break-inside: avoid; }
html[data-theme="dark"] .settings-accent-block .accent-wallpaper-badge,
html.has-photo.photo-dark .settings-accent-block .accent-wallpaper-badge {
  background: rgba(var(--accent-rgb), 0.22);
  border-color: rgba(var(--accent-rgb), 0.42);
  color: var(--accent-ink);
}
html.glass-off .settings-accent-block .accent-wallpaper-option {
  background: var(--surface);
}
html.glass-off .settings-accent-block .accent-wallpaper-option.active {
  background: var(--accent-gradient-soft);
}
</style>
