<template>
  <view class="setting-block settings-study-block">
    <view class="section-label">答题与氛围</view>
    <view class="card glass-card fade-up">
      <view class="card-head">
        <view class="card-title-wrap">
          <view class="card-title">答对自动下一题</view>
          <view class="card-copy">答对后 0.3 秒自动翻页，答错会停住</view>
        </view>
        <view
          class="toggle"
          :class="{ on: settings.autoNext }"
          role="switch"
          :aria-checked="settings.autoNext"
          aria-label="答对自动下一题开关"
          @click="toggleAutoNext"
        >
          <view class="toggle-knob" />
        </view>
      </view>
      <view class="hint">翻页前有一条 0.3 秒进度线，点一下就能停在本题。</view>
    </view>

    <view class="card glass-card fade-up card-spaced">
      <view class="card-head">
        <view class="card-title-wrap">
          <view class="card-title">切换下一题自动朗读</view>
          <view class="card-copy">翻到下一题时自动读出新单词，默认关闭</view>
        </view>
        <view
          class="toggle"
          :class="{ on: settings.autoSpeak }"
          role="switch"
          :aria-checked="settings.autoSpeak"
          aria-label="切换下一题自动朗读开关"
          @click="toggleAutoSpeak"
        >
          <view class="toggle-knob" />
        </view>
      </view>
      <view class="hint">学习、复习、错题专练和快速测验都会生效；中→英模式下不会提前朗读，避免剧透答案。</view>
    </view>

    <view class="card glass-card fade-up card-spaced">
      <view class="card-head">
        <view class="card-title-wrap">
          <view class="card-title">刷词 BGM 氛围自动切换</view>
          <view class="card-copy">进入不同学习模式时，自动切到对应氛围歌单</view>
        </view>
        <view
          class="toggle"
          :class="{ on: settings.bgmAutoSwitch }"
          role="switch"
          :aria-checked="settings.bgmAutoSwitch"
          aria-label="刷词 BGM 氛围自动切换开关"
          @click="toggleBgmAutoSwitch"
        >
          <view class="toggle-knob" />
        </view>
      </view>
      <view class="bgm-mood-stats">
        <view class="bgm-mood-pill is-chill">
          <text class="bgm-mood-pill-label">舒缓</text>
          <text class="bgm-mood-pill-count">{{ bgmChillCount }} 首</text>
        </view>
        <view class="bgm-mood-pill is-hype">
          <text class="bgm-mood-pill-label">燃曲</text>
          <text class="bgm-mood-pill-count">{{ bgmHypeCount }} 首</text>
        </view>
        <button v-if="settings.experimental" class="bgm-mood-link" @click="goMusic">去音乐面板</button>
      </view>
      <view class="hint">
        看单词 / 今日复习 / 听词电台切舒缓；学新词 / 测验 / 宿敌 / 易混 / 僻义切燃曲。仅播放中生效、不打断当前氛围；可在音乐面板为曲目标记「舒 / 燃」。
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useLabStore } from '@/stores/lab';
import { useSettingsStore } from '@/stores/settings';
import { playTapFeedback } from '@/utils/feedback';

const emit = defineEmits<{
  'go-music': [];
}>();

const settings = useSettingsStore();
const lab = useLabStore();

const bgmChillCount = computed(() => {
  if (!lab.music.tracks.length) return settings.bgmChillIds.length;
  const ids = new Set(lab.music.tracks.map((track) => track.id));
  return settings.bgmChillIds.filter((id) => ids.has(id)).length;
});

const bgmHypeCount = computed(() => {
  if (!lab.music.tracks.length) return settings.bgmHypeIds.length;
  const ids = new Set(lab.music.tracks.map((track) => track.id));
  return settings.bgmHypeIds.filter((id) => ids.has(id)).length;
});

function toggleAutoNext() {
  settings.setAutoNext(!settings.autoNext);
  void playTapFeedback();
}

function toggleAutoSpeak() {
  settings.setAutoSpeak(!settings.autoSpeak);
  void playTapFeedback();
}

function toggleBgmAutoSwitch() {
  settings.setBgmAutoSwitch(!settings.bgmAutoSwitch);
  void playTapFeedback();
}

function goMusic() {
  emit('go-music');
}
</script>

<style scoped>
.setting-block { min-width: 0; }
.section-label { margin: 30rpx 0 14rpx 8rpx; color: var(--text-secondary); font-size: 21rpx; font-weight: 700; letter-spacing: 3rpx; }
.card { padding: 26rpx; }
.card-spaced { margin-top: 20rpx; }
.card-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 20rpx; }
.card-title-wrap { flex: 1; min-width: 0; }
.card-title { font-size: 30rpx; font-weight: 700; color: var(--text); }
.card-copy { margin-top: 8rpx; color: var(--text-secondary); font-size: 22rpx; }
.toggle { position: relative; flex: 0 0 auto; width: 92rpx; height: 54rpx; margin-top: 4rpx; border-radius: 999rpx; background: rgba(126, 143, 167, .34); box-shadow: inset 0 2rpx 6rpx var(--shadow-dark); transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), background 200ms ease, box-shadow 200ms ease; }
.toggle:active { transform: scale(.94); }
.toggle.on { background: linear-gradient(135deg, var(--accent), var(--accent-2)); }
.toggle-knob { position: absolute; top: 5rpx; left: 5rpx; width: 44rpx; height: 44rpx; border-radius: 50%; background: #fff; box-shadow: 0 2rpx 8rpx rgba(12, 18, 30, .22); transition: transform 200ms cubic-bezier(.32, .72, .24, 1); }
.toggle.on .toggle-knob { transform: translateX(38rpx); }
.bgm-mood-stats { display: flex; flex-wrap: wrap; align-items: center; gap: 12rpx; margin-top: 20rpx; }
.bgm-mood-pill {
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
  padding: 9rpx 18rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  font-size: 21rpx;
  line-height: 1.25;
}
.bgm-mood-pill.is-chill { border-color: rgba(67, 182, 141, .34); background: rgba(67, 182, 141, .12); color: #2d946f; }
.bgm-mood-pill.is-hype { border-color: rgba(var(--accent-rgb), .36); background: rgba(var(--accent-rgb), .12); color: var(--accent-ink); }
.bgm-mood-pill-label { font-weight: 740; }
.bgm-mood-pill-count { font-variant-numeric: tabular-nums; font-weight: 650; }
.bgm-mood-link {
  margin: 0 0 0 auto;
  padding: 8rpx 18rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), .34);
  background: var(--surface-soft);
  color: var(--accent-ink);
  font-size: 20rpx;
  font-weight: 700;
  line-height: 1.3;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.bgm-mood-link::after { border: 0; }
.bgm-mood-link:active { transform: scale(.95); }
.hint { margin-top: 18rpx; color: var(--text-secondary); font-size: 21rpx; line-height: 1.6; }
</style>

<style>
html[data-theme="dark"] .settings-study-block .bgm-mood-pill.is-chill {
  border-color: rgba(94, 214, 170, .38);
  background: rgba(67, 182, 141, .18);
  color: #7ee3bd;
}
html.photo-dark .settings-study-block .bgm-mood-pill.is-chill {
  border-color: rgba(110, 224, 182, .42);
  background: rgba(67, 182, 141, .22);
  color: #8ee8c6;
}
html.is-wide .settings-study-block { break-inside: avoid; page-break-inside: avoid; }
</style>
