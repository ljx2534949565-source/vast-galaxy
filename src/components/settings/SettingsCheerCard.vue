<template>
  <view class="setting-block settings-cheer-block">
    <view class="section-label">学习应援</view>
    <view class="card glass-card fade-up">
      <view class="card-head">
        <view class="card-title-wrap">
          <view class="card-title">学习应援彩蛋</view>
          <view class="card-copy">连击、破纪录、击破宿敌或连续打卡时，弹出壁纸人物专属口吻鼓励气泡</view>
        </view>
        <view
          class="toggle"
          :class="{ on: settings.cheerEnabled }"
          role="switch"
          :aria-checked="settings.cheerEnabled"
          aria-label="学习应援彩蛋开关"
          @click="toggleCheerEnabled"
        >
          <view class="toggle-knob" />
        </view>
      </view>

      <view class="cheer-status-row">
        <text class="cheer-status-text">{{ statusText }}</text>
        <button
          v-if="settings.cheerEnabled && !settings.wallpaperCheer"
          class="cheer-go-link"
          @click="emit('go-wallpaper')"
        >去外观页定制</button>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useSettingsStore } from '@/stores/settings';
import { playTapFeedback } from '@/utils/feedback';

const emit = defineEmits<{
  'go-wallpaper': [];
}>();

const settings = useSettingsStore();

const statusText = computed(() => {
  if (!settings.cheerEnabled) {
    return '已关闭学习应援气泡；开启后将在学习与打卡时轮播壁纸专属词库。';
  }
  if (settings.wallpaperCheer && settings.wallpaperCheer.lines.length > 0) {
    return `已启用「${settings.wallpaperCheer.personaName}」专属词库（${settings.wallpaperCheer.lines.length} 条），0 耗费本地轮播；可在「外观 → 自定义背景」下方管理。`;
  }
  if (settings.cachedWallpaperCheerCount > 0) {
    return `当前壁纸尚未生成专属词库（本机已为其他 ${settings.cachedWallpaperCheerCount} 张历史壁纸保留独立词库，切回自动跟随）；可前往「外观 → 自定义背景」为当前壁纸定制。`;
  }
  return '尚未生成壁纸专属应援词，生成前将保持安静不打扰；可前往「外观 → 自定义背景」下方 1 次识图定制。';
});

function toggleCheerEnabled() {
  settings.setCheerEnabled(!settings.cheerEnabled);
  if (settings.haptic) void playTapFeedback();
}
</script>

<style scoped>
.setting-block { min-width: 0; }
.section-label { margin: 30rpx 0 14rpx 8rpx; color: var(--text-secondary); font-size: 21rpx; font-weight: 700; letter-spacing: 3rpx; }
.card { padding: 26rpx; }
.card-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 20rpx; }
.card-title-wrap { flex: 1; min-width: 0; }
.card-title { font-size: 30rpx; font-weight: 700; color: var(--text); }
.card-copy { margin-top: 8rpx; color: var(--text-secondary); font-size: 22rpx; line-height: 1.5; }
.toggle { position: relative; flex: 0 0 auto; width: 92rpx; height: 54rpx; margin-top: 4rpx; border-radius: 999rpx; background: rgba(126, 143, 167, .34); box-shadow: inset 0 2rpx 6rpx var(--shadow-dark); transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), background 200ms ease, box-shadow 200ms ease; }
.toggle:active { transform: scale(.94); }
.toggle.on { background: linear-gradient(135deg, var(--accent), var(--accent-2)); }
.toggle-knob { position: absolute; top: 5rpx; left: 5rpx; width: 44rpx; height: 44rpx; border-radius: 50%; background: #fff; box-shadow: 0 2rpx 8rpx rgba(12, 18, 30, .22); transition: transform 200ms cubic-bezier(.32, .72, .24, 1); }
.toggle.on .toggle-knob { transform: translateX(38rpx); }

.cheer-status-row {
  margin-top: 16rpx;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
}
.cheer-status-text {
  flex: 1;
  min-width: 0;
  color: var(--text-secondary);
  font-size: 21rpx;
  line-height: 1.55;
}
.cheer-go-link {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin: 0;
  padding: 8rpx 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.36);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-ink);
  font-size: 20rpx;
  font-weight: 700;
  line-height: 1.2;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.cheer-go-link::after { border: 0; }
.cheer-go-link:active { transform: scale(.95); }

@media (prefers-reduced-motion: reduce) {
  .cheer-go-link {
    transition: none;
  }
}
</style>

<style>
html.is-wide .settings-cheer-block { break-inside: avoid; page-break-inside: avoid; }
html.glass-off .settings-cheer-block .cheer-go-link {
  background: var(--surface-soft);
}
</style>
