<template>
  <view class="setting-block settings-home-vis-block">
    <view class="section-label">主界面精简</view>
    <view class="card glass-card fade-up">
      <view class="card-head">
        <view class="card-title-wrap">
          <view class="card-title">主界面功能条目显示</view>
          <view class="card-copy">自由开关首页「今日学习」各入口，精简高频常用项</view>
        </view>
        <view class="home-vis-meta">
          <text class="home-vis-badge">{{ homeVisibleCount }}/{{ HOME_ENTRY_META.length }}</text>
          <view class="home-vis-actions">
            <button
              v-if="homeVisibleCount < HOME_ENTRY_META.length"
              class="home-vis-reset"
              @click="resetHomeEntries"
            >恢复全显</button>
            <button
              class="home-vis-reset"
              :class="{ 'is-muted': isDefaultOrder }"
              @click="resetHomeOrder"
            >恢复默认顺序</button>
          </view>
        </view>
      </view>
      <view class="home-vis-list">
        <view
          v-for="item in HOME_ENTRY_META"
          :key="item.key"
          class="home-vis-item"
          role="switch"
          :aria-checked="settings.homeEntries[item.key]"
          :aria-label="`首页显示${item.label}`"
          @click="toggleHomeEntry(item.key)"
        >
          <view class="home-vis-copy">
            <text class="home-vis-name">{{ item.label }}</text>
            <text class="home-vis-sub">{{ item.desc }}</text>
          </view>
          <view class="toggle toggle-sm" :class="{ on: settings.homeEntries[item.key] }"><view class="toggle-knob" /></view>
        </view>
      </view>
      <view class="hint">隐藏仅影响主界面卡片展示，不会删除对应学习数据；在首页长按卡片或点击「排序」可自由拖拽调整顺序，并随备份同步。</view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useSettingsStore } from '@/stores/settings';
import { playTapFeedback } from '@/utils/feedback';
import { HOME_ENTRY_META, isDefaultHomeEntryOrder, type HomeEntryKey } from '@/utils/storage';

const settings = useSettingsStore();

const homeVisibleCount = computed(() =>
  HOME_ENTRY_META.filter((item) => settings.homeEntries[item.key] !== false).length
);

const isDefaultOrder = computed(() => isDefaultHomeEntryOrder(settings.homeEntryOrder));

function toggleHomeEntry(key: HomeEntryKey) {
  settings.setHomeEntryVisible(key, settings.homeEntries[key] === false);
  if (settings.haptic) void playTapFeedback();
}

function resetHomeEntries() {
  settings.resetHomeEntryVisibility();
  if (settings.haptic) void playTapFeedback();
  uni.showToast({ title: '已恢复主界面全部条目', icon: 'none', duration: 1200 });
}

function resetHomeOrder() {
  if (isDefaultOrder.value) {
    if (settings.haptic) void playTapFeedback();
    uni.showToast({ title: '当前已是默认顺序', icon: 'none', duration: 1200 });
    return;
  }
  settings.resetHomeEntryOrder();
  if (settings.haptic) void playTapFeedback();
  uni.showToast({ title: '已恢复主界面默认顺序', icon: 'none', duration: 1200 });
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
.home-vis-meta { flex: 0 0 auto; display: flex; flex-direction: column; align-items: flex-end; gap: 8rpx; }
.home-vis-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8rpx; }
.home-vis-badge {
  padding: 6rpx 16rpx;
  border-radius: 999rpx;
  background: var(--surface-soft);
  border: 1rpx solid var(--line);
  color: var(--accent-ink);
  font-size: 20rpx;
  font-weight: 740;
  white-space: nowrap;
}
.home-vis-reset {
  margin: 0;
  padding: 5rpx 14rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), .34);
  background: rgba(var(--accent-rgb), .12);
  color: var(--accent-ink);
  font-size: 18rpx;
  font-weight: 700;
  line-height: 1.3;
  transition: transform 120ms ease, opacity 160ms ease;
}
.home-vis-reset::after { border: 0; }
.home-vis-reset:active { transform: scale(.96); }
.home-vis-reset.is-muted {
  border-color: var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  opacity: 0.78;
}
.home-vis-list { margin-top: 16rpx; display: flex; flex-direction: column; gap: 10rpx; }
.home-vis-item { display: flex; align-items: center; gap: 14rpx; padding: 10rpx 2rpx; }
.home-vis-copy { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4rpx; }
.home-vis-name { color: var(--text); font-size: 24rpx; font-weight: 700; line-height: 1.35; }
.home-vis-sub { color: var(--text-secondary); font-size: 19rpx; line-height: 1.45; }
.toggle { position: relative; flex: 0 0 auto; width: 92rpx; height: 54rpx; border-radius: 999rpx; background: rgba(126, 143, 167, .34); box-shadow: inset 0 2rpx 6rpx var(--shadow-dark); transition: background 200ms ease, box-shadow 200ms ease; }
.toggle.on { background: linear-gradient(135deg, var(--accent), var(--accent-2)); }
.toggle-knob { position: absolute; top: 5rpx; left: 5rpx; width: 44rpx; height: 44rpx; border-radius: 50%; background: #fff; box-shadow: 0 2rpx 8rpx rgba(12, 18, 30, .22); transition: transform 200ms cubic-bezier(.32, .72, .24, 1); }
.toggle-sm { width: 78rpx; height: 46rpx; }
.toggle-sm .toggle-knob { top: 4rpx; left: 4rpx; width: 38rpx; height: 38rpx; }
.toggle-sm.on .toggle-knob { transform: translateX(32rpx); }
.hint { margin-top: 18rpx; color: var(--text-secondary); font-size: 21rpx; line-height: 1.6; }
</style>

<style>
html.is-wide .settings-home-vis-block { break-inside: avoid; page-break-inside: avoid; }
html[data-theme="dark"] .settings-home-vis-block .home-vis-reset.is-muted,
html.has-photo.photo-dark .settings-home-vis-block .home-vis-reset.is-muted {
  background: rgba(255, 255, 255, 0.08);
  border-color: rgba(255, 255, 255, 0.16);
}
html.glass-off .settings-home-vis-block .home-vis-reset.is-muted {
  background: var(--surface-strong);
}
</style>
