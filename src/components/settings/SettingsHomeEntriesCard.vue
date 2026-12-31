<template>
  <view class="setting-block settings-home-vis-block">
    <view class="section-label">主界面精简</view>
    <view class="card glass-card fade-up">
      <view
        class="card-head home-vis-head-trigger"
        role="button"
        :aria-expanded="expanded"
        aria-label="展开或收起主界面功能条目显示"
        @click="toggleExpanded"
      >
        <view class="card-title-wrap">
          <view class="card-title">主界面功能条目显示</view>
          <view class="card-copy">自由开关首页「今日学习」各入口，精简高频常用项</view>
        </view>
        <view class="home-vis-head-right">
          <text class="home-vis-badge">{{ homeVisibleCount }}/{{ HOME_ENTRY_META.length }}</text>
          <view class="home-vis-chevron" :class="{ 'is-open': expanded }" aria-hidden="true">
            <svg
              class="home-vis-chevron-svg"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.1"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <path d="m6 9 6 6 6-6" />
            </svg>
          </view>
        </view>
      </view>

      <view v-if="expanded" class="home-vis-body">
        <view class="home-vis-toolbar">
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

        <view class="hint">隐藏仅影响主界面卡片展示，不会删除对应学习数据；在首页长按卡片可自由拖拽调整顺序，并随备份同步。</view>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useSettingsStore } from '@/stores/settings';
import { playTapFeedback } from '@/utils/feedback';
import { HOME_ENTRY_META, isDefaultHomeEntryOrder, type HomeEntryKey } from '@/utils/storage';

const settings = useSettingsStore();
const expanded = ref(false);

const homeVisibleCount = computed(() =>
  HOME_ENTRY_META.filter((item) => settings.homeEntries[item.key] !== false).length
);

const isDefaultOrder = computed(() => isDefaultHomeEntryOrder(settings.homeEntryOrder));

function toggleExpanded() {
  expanded.value = !expanded.value;
  if (settings.haptic) void playTapFeedback();
}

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
.card-head { display: flex; align-items: center; justify-content: space-between; gap: 16rpx; }
.home-vis-head-trigger {
  cursor: pointer;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.14s ease;
  -webkit-tap-highlight-color: transparent;
}
.home-vis-head-trigger:active { transform: scale(.985); opacity: 0.86; }
.card-title-wrap { flex: 1; min-width: 0; }
.card-title { font-size: 30rpx; font-weight: 700; color: var(--text); }
.card-copy { margin-top: 8rpx; color: var(--text-secondary); font-size: 22rpx; line-height: 1.45; }
.home-vis-head-right {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  gap: 10rpx;
}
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
.home-vis-chevron {
  width: 44rpx;
  height: 44rpx;
  border-radius: 14rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: transform 180ms ease;
}
.home-vis-chevron.is-open {
  transform: rotate(180deg);
}
.home-vis-chevron-svg {
  display: block;
}
.home-vis-body {
  margin-top: 18rpx;
  padding-top: 16rpx;
  border-top: 1rpx solid var(--line);
}
.home-vis-toolbar {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 10rpx;
  margin-bottom: 10rpx;
}
.home-vis-reset {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin: 0;
  padding: 7rpx 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), .34);
  background: rgba(var(--accent-rgb), .12);
  color: var(--accent-ink);
  font-size: 19rpx;
  font-weight: 700;
  line-height: 1.25;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.14s ease;
}
.home-vis-reset::after { border: 0; }
.home-vis-reset:active { transform: scale(.95); }
.home-vis-reset.is-muted {
  border-color: var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  opacity: 0.78;
}
.home-vis-list { display: flex; flex-direction: column; gap: 10rpx; }
.home-vis-item { display: flex; align-items: center; gap: 14rpx; padding: 10rpx 2rpx; transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1); }
.home-vis-item:active .toggle { transform: scale(.94); }
.home-vis-copy { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4rpx; }
.home-vis-name { color: var(--text); font-size: 24rpx; font-weight: 700; line-height: 1.35; }
.home-vis-sub { color: var(--text-secondary); font-size: 19rpx; line-height: 1.45; }
.toggle { position: relative; flex: 0 0 auto; width: 92rpx; height: 54rpx; border-radius: 999rpx; background: rgba(126, 143, 167, .34); box-shadow: inset 0 2rpx 6rpx var(--shadow-dark); transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), background 200ms ease, box-shadow 200ms ease; }
.toggle:active { transform: scale(.94); }
.toggle.on { background: linear-gradient(135deg, var(--accent), var(--accent-2)); }
.toggle-knob { position: absolute; top: 5rpx; left: 5rpx; width: 44rpx; height: 44rpx; border-radius: 50%; background: #fff; box-shadow: 0 2rpx 8rpx rgba(12, 18, 30, .22); transition: transform 200ms cubic-bezier(.32, .72, .24, 1); }
.toggle-sm { width: 78rpx; height: 46rpx; }
.toggle-sm .toggle-knob { top: 4rpx; left: 4rpx; width: 38rpx; height: 38rpx; }
.toggle-sm.on .toggle-knob { transform: translateX(32rpx); }
.hint { margin-top: 18rpx; color: var(--text-secondary); font-size: 21rpx; line-height: 1.6; }

@media (prefers-reduced-motion: reduce) {
  .home-vis-head-trigger,
  .home-vis-chevron,
  .home-vis-reset {
    transition: none;
  }
}
</style>

<style>
html.is-wide .settings-home-vis-block { break-inside: avoid; page-break-inside: avoid; }
html[data-theme="dark"] .settings-home-vis-block .home-vis-reset.is-muted,
html.has-photo.photo-dark .settings-home-vis-block .home-vis-reset.is-muted {
  background: rgba(255, 255, 255, 0.08);
  border-color: rgba(255, 255, 255, 0.16);
}
html.glass-off .settings-home-vis-block .home-vis-reset.is-muted,
html.glass-off .settings-home-vis-block .home-vis-chevron {
  background: var(--surface-strong);
}
</style>
