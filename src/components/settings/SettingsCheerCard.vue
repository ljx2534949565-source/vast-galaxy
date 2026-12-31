<template>
  <view class="setting-block settings-cheer-block">
    <view class="section-label">学习应援</view>
    <view class="card glass-card fade-up">
      <view class="card-head">
        <view class="card-title-wrap">
          <view class="card-title">学习应援彩蛋</view>
          <view class="card-copy">连击、破纪录、击破宿敌或连续打卡时弹出轻量鼓励气泡</view>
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

      <view class="cheer-style-grid">
        <button
          v-for="opt in CHEER_STYLE_OPTIONS"
          :key="opt.value"
          class="cheer-style-chip"
          :class="{ active: settings.cheerStyle === opt.value }"
          :aria-pressed="settings.cheerStyle === opt.value"
          @click="pickCheerStyle(opt.value)"
        >
          <text class="cheer-style-name">{{ opt.label }}</text>
        </button>
      </view>

      <view class="cheer-style-desc">{{ activeCheerDesc }}</view>

      <view v-if="settings.cheerStyle === 'custom'" class="cheer-custom-panel">
        <view v-for="field in CHEER_CUSTOM_FIELDS" :key="field.key" class="cheer-custom-field">
          <text class="cheer-custom-label">{{ field.label }}</text>
          <textarea
            v-model="cheerDraft[field.key]"
            class="cheer-textarea"
            :placeholder="field.placeholder"
            :maxlength="500"
            :auto-height="false"
            @blur="saveCheerCustom(false)"
          />
        </view>
        <view class="cheer-custom-tip">每行一句随机抽选，留空自动回退温柔学伴。可用占位符 {combo} / {streak} / {word}。</view>
        <button class="cheer-save-btn" @click="saveCheerCustom(true)">保存自定义台词</button>
      </view>

      <view class="cheer-preview-row">
        <button class="cheer-preview-btn" @click="previewCheer">
          <AppIcon name="sparkles" :size="17" />
          <text>试播一句</text>
        </button>
      </view>

      <view class="hint">
        {{ settings.cheerEnabled
          ? '已开启应援彩蛋，气泡固定在顶部且不阻挡点击。'
          : '应援总开关关闭中；打开后学习与首页生效，现在也可点「试播一句」预览。' }}
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import { useSettingsStore } from '@/stores/settings';
import {
  CHEER_STYLE_OPTIONS,
  pickCheerMessage,
  type CheerCustomLines,
  type CheerEvent,
  type CheerMessage,
  type CheerStyle
} from '@/utils/cheer';
import { playTapFeedback } from '@/utils/feedback';

const emit = defineEmits<{
  'preview-cheer': [message: CheerMessage];
}>();

const settings = useSettingsStore();
const cheerDraft = ref<CheerCustomLines>({ ...settings.cheerCustom });
const cheerDemoIndex = ref(0);
const lastCheerPreviewText = ref('');

watch(
  () => settings.cheerCustom,
  (val) => {
    cheerDraft.value = { ...val };
  },
  { deep: true }
);

const CHEER_CUSTOM_FIELDS: ReadonlyArray<{ key: keyof CheerCustomLines; label: string; placeholder: string }> = [
  { key: 'combo', label: '连击', placeholder: '每行一句，例如：连对 {combo} 题啦！' },
  { key: 'record', label: '破纪录', placeholder: '每行一句，例如：刷新纪录，状态超神！' },
  { key: 'stumble', label: '连错提醒', placeholder: '每行一句，例如：没事，记住 {word} 再冲！' },
  { key: 'streak', label: '连续打卡', placeholder: '每行一句，例如：坚持 {streak} 天，你真棒！' }
];

const CHEER_DEMO_EVENTS: ReadonlyArray<CheerEvent> = [
  { kind: 'combo', combo: 10 },
  { kind: 'record' },
  { kind: 'nemesis', word: 'ambiguous' },
  { kind: 'stumble', word: 'ubiquitous' },
  { kind: 'streak', streak: 7 }
];

const activeCheerDesc = computed(
  () => CHEER_STYLE_OPTIONS.find((item) => item.value === settings.cheerStyle)?.desc ?? ''
);

function toggleCheerEnabled() {
  settings.setCheerEnabled(!settings.cheerEnabled);
  if (settings.haptic) void playTapFeedback();
}

function pickCheerStyle(style: CheerStyle) {
  if (settings.cheerStyle === style) return;
  settings.setCheerStyle(style);
  void playTapFeedback();
}

function saveCheerCustom(notify: boolean) {
  settings.setCheerCustom({ ...cheerDraft.value });
  if (notify) {
    void playTapFeedback();
    uni.showToast({ title: '应援台词已保存', icon: 'success', duration: 1200 });
  }
}

function previewCheer() {
  const event = CHEER_DEMO_EVENTS[cheerDemoIndex.value % CHEER_DEMO_EVENTS.length];
  cheerDemoIndex.value += 1;
  const customSource = settings.cheerStyle === 'custom' ? { ...cheerDraft.value } : settings.cheerCustom;
  const msg = pickCheerMessage(
    event,
    {
      cheerEnabled: true,
      cheerStyle: settings.cheerStyle,
      cheerCustom: customSource
    },
    lastCheerPreviewText.value
  );
  if (msg) {
    lastCheerPreviewText.value = msg.text;
    emit('preview-cheer', msg);
    void playTapFeedback();
  }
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
.toggle { position: relative; flex: 0 0 auto; width: 92rpx; height: 54rpx; margin-top: 4rpx; border-radius: 999rpx; background: rgba(126, 143, 167, .34); box-shadow: inset 0 2rpx 6rpx var(--shadow-dark); transition: background 200ms ease, box-shadow 200ms ease; }
.toggle.on { background: linear-gradient(135deg, var(--accent), var(--accent-2)); }
.toggle-knob { position: absolute; top: 5rpx; left: 5rpx; width: 44rpx; height: 44rpx; border-radius: 50%; background: #fff; box-shadow: 0 2rpx 8rpx rgba(12, 18, 30, .22); transition: transform 200ms cubic-bezier(.32, .72, .24, 1); }
.toggle.on .toggle-knob { transform: translateX(38rpx); }
.cheer-style-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12rpx; margin-top: 22rpx; }
.cheer-style-chip {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 74rpx;
  margin: 0;
  padding: 10rpx 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  line-height: 1.25;
  transition: transform 120ms ease, border-color 180ms ease, color 180ms ease, box-shadow 180ms ease;
}
.cheer-style-chip::after { border: 0; }
.cheer-style-chip:active { transform: scale(.97); }
.cheer-style-chip.active {
  border-color: var(--accent-ink);
  background: var(--accent-gradient-soft);
  color: var(--accent-ink);
  box-shadow: 0 0 0 3rpx var(--glow);
}
.cheer-style-name { font-size: 24rpx; font-weight: 700; white-space: nowrap; }
.cheer-style-desc { margin-top: 14rpx; color: var(--text-secondary); font-size: 21rpx; line-height: 1.45; padding: 0 4rpx; }
.cheer-custom-panel {
  margin-top: 18rpx;
  padding: 18rpx;
  border-radius: 20rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  display: flex;
  flex-direction: column;
  gap: 14rpx;
}
.cheer-custom-field { display: flex; flex-direction: column; gap: 8rpx; }
.cheer-custom-label { color: var(--text); font-size: 22rpx; font-weight: 700; padding: 0 4rpx; }
.cheer-textarea {
  width: 100%;
  height: 112rpx;
  padding: 14rpx 16rpx;
  border-radius: 16rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text);
  font-size: 22rpx;
  line-height: 1.45;
}
.cheer-custom-tip { color: var(--text-secondary); font-size: 20rpx; line-height: 1.5; }
.cheer-save-btn {
  width: 100%;
  height: 76rpx;
  margin: 4rpx 0 0;
  padding: 0 20rpx;
  border-radius: 18rpx;
  border: 0;
  background: var(--accent-gradient);
  color: var(--accent-contrast);
  font-size: 24rpx;
  font-weight: 720;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 4rpx 8rpx 18rpx var(--glow);
  transition: transform 120ms ease;
}
.cheer-save-btn::after { border: 0; }
.cheer-save-btn:active { transform: scale(.98); }
.cheer-preview-row { margin-top: 20rpx; }
.cheer-preview-btn {
  display: flex;
  width: 100%;
  align-items: center;
  justify-content: center;
  gap: 10rpx;
  height: 84rpx;
  margin: 0;
  padding: 0;
  border-radius: 20rpx;
  border: 1rpx solid rgba(var(--accent-rgb), .38);
  background: var(--surface-soft);
  color: var(--accent-ink);
  font-size: 24rpx;
  font-weight: 650;
}
.cheer-preview-btn::after { border: 0; }
.cheer-preview-btn:active { transform: scale(.985); }
.hint { margin-top: 18rpx; color: var(--text-secondary); font-size: 21rpx; line-height: 1.6; }
</style>

<style>
html.is-wide .settings-cheer-block { break-inside: avoid; page-break-inside: avoid; }
</style>
