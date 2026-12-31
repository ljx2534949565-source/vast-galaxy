<template>
  <view class="setting-block settings-feedback-block">
    <view class="section-label">反馈</view>
    <view class="card glass-card fade-up">
      <view class="card-head">
        <view class="card-title-wrap">
          <view class="card-title">触感反馈</view>
          <view class="card-copy">答对轻快三连击，答错一顿一沉，各配自己的动效节奏</view>
        </view>
        <view
          class="toggle"
          :class="{ on: settings.haptic }"
          role="switch"
          :aria-checked="settings.haptic"
          aria-label="触感反馈开关"
          @click="toggleHaptic"
        >
          <view class="toggle-knob" />
        </view>
      </view>
      <view class="haptic-row">
        <button class="haptic-button" @click="tryHaptic('correct')">试试答对</button>
        <button class="haptic-button" @click="tryHaptic('wrong')">试试答错</button>
      </view>
      <view class="hint">
        {{ settings.haptic ? '关掉开关后，答题、开关、切换都不会再震动。' : '震动已关闭，两个试听按钮也不会响。' }}
        点了没感觉，先确认系统设置里的「触感反馈 / 振动强度」没有关到最低或静音。
      </view>
    </view>

    <view class="card glass-card fade-up card-spaced">
      <view class="card-head">
        <view class="card-title-wrap">
          <view class="card-title">答题音效</view>
          <view class="card-copy">答对答错各配一段提示音，默认关闭</view>
        </view>
        <view
          class="toggle"
          :class="{ on: settings.sound }"
          role="switch"
          :aria-checked="settings.sound"
          aria-label="答题音效开关"
          @click="toggleSound"
        >
          <view class="toggle-knob" />
        </view>
      </view>

      <view class="sound-group">
        <view class="sound-group-title">答对</view>
        <view class="sound-options">
          <button
            class="sound-option"
            :class="{ chosen: settings.correctSound === 'warm_pop' }"
            @click="chooseCorrect('warm_pop')"
          >
            <text class="sound-option-name">温暖轻弹</text>
            <text class="sound-option-tag">{{ settings.correctSound === 'warm_pop' ? '使用中' : '点选' }}</text>
          </button>
          <button
            class="sound-option"
            :class="{ chosen: settings.correctSound === 'triple_chime' }"
            @click="chooseCorrect('triple_chime')"
          >
            <text class="sound-option-name">三连音</text>
            <text class="sound-option-tag">{{ settings.correctSound === 'triple_chime' ? '使用中' : '点选' }}</text>
          </button>
        </view>
      </view>

      <view class="sound-group">
        <view class="sound-group-title">答错</view>
        <view class="sound-options">
          <button
            class="sound-option"
            :class="{ chosen: settings.wrongSound === 'muted_double' }"
            @click="chooseWrong('muted_double')"
          >
            <text class="sound-option-name">闷双音</text>
            <text class="sound-option-tag">{{ settings.wrongSound === 'muted_double' ? '使用中' : '点选' }}</text>
          </button>
          <button
            class="sound-option"
            :class="{ chosen: settings.wrongSound === 'soft_wood_tap' }"
            @click="chooseWrong('soft_wood_tap')"
          >
            <text class="sound-option-name">轻木鱼</text>
            <text class="sound-option-tag">{{ settings.wrongSound === 'soft_wood_tap' ? '使用中' : '点选' }}</text>
          </button>
        </view>
      </view>

      <view class="haptic-row">
        <button class="haptic-button" @click="trySound('correct')">试听答对</button>
        <button class="haptic-button" @click="trySound('wrong')">试听答错</button>
      </view>
      <view class="hint">
        {{ settings.sound ? '音效已开启，答题时会播放上面的声音。' : '音效关闭中，打开开关后答题才会响；试听按钮关着也能听。' }}
        音效和震动各自独立，可以只开其中一个。
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { useSettingsStore } from '@/stores/settings';
import { playCorrectFeedback, playTapFeedback, playWrongFeedback, previewSound } from '@/utils/feedback';

const settings = useSettingsStore();

function toggleHaptic() {
  settings.setHaptic(!settings.haptic);
  if (settings.haptic) void playTapFeedback();
}

function toggleSound() {
  settings.setSound(!settings.sound);
  if (settings.haptic) void playTapFeedback();
}

function chooseCorrect(name: string) {
  if (settings.correctSound === name) return;
  settings.setCorrectSound(name);
  if (settings.haptic) void playTapFeedback();
  void previewSound(name);
}

function chooseWrong(name: string) {
  if (settings.wrongSound === name) return;
  settings.setWrongSound(name);
  if (settings.haptic) void playTapFeedback();
  void previewSound(name);
}

function trySound(kind: 'correct' | 'wrong') {
  void previewSound(kind === 'correct' ? settings.correctSound : settings.wrongSound);
}

async function tryHaptic(kind: 'correct' | 'wrong') {
  const result = await (kind === 'correct' ? playCorrectFeedback() : playWrongFeedback());
  const title =
    result === 'native' ? '已触发原生震动' : result === 'web' ? '已触发网页震动' : '没有可用的马达';
  uni.showToast({ title, icon: 'none', duration: 1200 });
}
</script>

<style scoped>
.setting-block { min-width: 0; }
.section-label { margin: 24rpx 0 14rpx 8rpx; color: var(--text-secondary); font-size: 21rpx; font-weight: 700; letter-spacing: 3rpx; }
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
.haptic-row { display: flex; gap: 16rpx; margin-top: 22rpx; }
.haptic-button { display: flex; flex: 1; align-items: center; justify-content: center; height: 84rpx; margin: 0; padding: 0; border-radius: 20rpx; border: 1rpx solid rgba(var(--accent-rgb), .38); background: var(--surface-soft); color: var(--accent-ink); font-size: 24rpx; font-weight: 650; transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1); }
.haptic-button::after { border: 0; }
.haptic-button:active { transform: scale(.96); }
.sound-group { margin-top: 26rpx; }
.sound-group-title { font-size: 25rpx; font-weight: 650; color: var(--text); margin-bottom: 14rpx; }
.sound-options { display: flex; gap: 16rpx; }
.sound-option {
  display: flex; flex: 1; flex-direction: column; align-items: flex-start; justify-content: center;
  min-height: 96rpx; margin: 0; padding: 16rpx 20rpx; border-radius: 18rpx;
  border: 1rpx solid rgba(var(--accent-rgb), .38); background: var(--surface-soft);
  color: var(--text); text-align: left; line-height: 1.3;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.sound-option::after { border: 0; }
.sound-option:active { transform: scale(.96); }
.sound-option.chosen { border-color: var(--accent-ink); background: rgba(var(--accent-rgb), .16); box-shadow: 0 0 0 1rpx var(--accent) inset; }
.sound-option-name { font-size: 26rpx; font-weight: 650; }
.sound-option-tag { font-size: 21rpx; color: var(--text-secondary); margin-top: 6rpx; }
.sound-option.chosen .sound-option-tag { color: var(--accent-ink); }
.hint { margin-top: 18rpx; color: var(--text-secondary); font-size: 21rpx; line-height: 1.6; }
</style>

<style>
html.is-wide .settings-feedback-block { break-inside: avoid; page-break-inside: avoid; }
</style>
