<template>
  <view class="setting-block settings-lab-block">
    <view class="section-label">实验室</view>
    <view class="card glass-card fade-up lab-card">
      <view class="row-line" role="switch" :aria-checked="settings.experimental" aria-label="实验性功能总开关" @click="toggleExperimental">
        <view class="row-copy">
          <view class="row-name">实验性功能</view>
          <view class="row-sub">{{ settings.experimental ? '已开启 · 底部出现 AI / 单词 / 句法 / 收藏 / 音乐与 AI 私教配置' : '默认关闭 · 打开后解锁 AI 私教、长难句拆解、悬浮球与本地音乐' }}</view>
        </view>
        <view class="toggle" :class="{ on: settings.experimental }"><view class="toggle-knob" /></view>
      </view>

      <template v-if="settings.experimental">
        <view class="lab-divider" />

        <view class="row-line" role="switch" :aria-checked="lab.ai.network" aria-label="联网开关" @click="toggleNetwork">
          <view class="row-copy">
            <view class="row-name">联网</view>
            <view class="row-sub">{{ lab.ai.network ? '已开启 · 只有你主动提问时才会发出请求' : '已关闭 · 应用不会发出任何请求' }}</view>
          </view>
          <view class="toggle" :class="{ on: lab.ai.network }"><view class="toggle-knob" /></view>
        </view>

        <view class="lab-divider" />

        <view class="row-line" @click="emit('open-prompt')">
          <view class="row-copy">
            <view class="row-name">系统提示词</view>
            <view class="row-sub">{{ promptSummary }}</view>
          </view>
          <view class="row-value">
            <view class="row-arrow"><AppIcon name="back" :size="14" /></view>
          </view>
        </view>

        <view class="lab-divider" />

        <view class="row-line" role="switch" :aria-checked="lab.followUpsEnabled" aria-label="追问建议开关" @click="toggleFollowUps">
          <view class="row-copy">
            <view class="row-name">追问建议</view>
            <view class="row-sub">{{ lab.followUpsEnabled ? '已开启 · 每次回答后猜两条你可能想接着问的话' : '已关闭 · 回答后不再显示追问' }}</view>
          </view>
          <view class="toggle" :class="{ on: lab.followUpsEnabled }"><view class="toggle-knob" /></view>
        </view>

        <view class="lab-divider" />

        <view class="row-line" @click="emit('go-music')">
          <view class="row-copy">
            <view class="row-name">本地音乐</view>
            <view class="row-sub">曲库和全量 / 增量扫描都在「音乐」板块</view>
          </view>
          <view class="row-value">
            <text>{{ lab.hasLibrary ? `${lab.stats.count} 首` : '未扫描' }}</text>
            <view class="row-arrow"><AppIcon name="back" :size="14" /></view>
          </view>
        </view>

        <view class="lab-divider" />

        <!-- 整体归并进实验室内部的「AI 私教与任务复杂度」全套配置 -->
        <SettingsAiCoachPanel />
      </template>

      <view class="hint">
        <template v-if="settings.experimental">AI 私教、悬浮球、联网搜索与本地音乐均收口在此。关掉上面的开关，底部功能栏、悬浮球和全部 AI 配置会一起收起，已填的 Key、参数和已扫的曲库都完整保留。</template>
        <template v-else>这是给新功能试水用的开关，默认关闭。关着的时候，AI 和音乐不会在界面上的任何位置出现。</template>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import SettingsAiCoachPanel from '@/components/settings/SettingsAiCoachPanel.vue';
import { useLabStore } from '@/stores/lab';
import { useSettingsStore } from '@/stores/settings';
import { SYSTEM_PROMPT } from '@/utils/chat';
import { playTapFeedback } from '@/utils/feedback';

const emit = defineEmits<{
  'open-prompt': [];
  'go-music': [];
}>();

const settings = useSettingsStore();
const lab = useLabStore();

const promptSummary = computed(() => {
  const first = (lab.systemPrompt || '').split('\n').find((line) => line.trim())?.trim() || '';
  const cut = first.length > 22 ? first.slice(0, 22) + '…' : first;
  return lab.systemPrompt && lab.systemPrompt !== SYSTEM_PROMPT ? `自定义 · ${cut}` : `默认 · ${cut}`;
});

function toggleExperimental() {
  settings.setExperimental(!settings.experimental);
  void playTapFeedback();
  if (settings.experimental) {
    uni.showToast({ title: '实验室已开启，AI 与音乐已解锁', icon: 'none', duration: 1400 });
  }
}

function toggleNetwork() {
  lab.setNetwork(!lab.ai.network);
  void playTapFeedback();
  uni.showToast({ title: lab.ai.network ? '联网功能已开启' : '联网功能已关闭', icon: 'none', duration: 1200 });
}

function toggleFollowUps() {
  lab.setFollowUpsEnabled(!lab.followUpsEnabled);
  void playTapFeedback();
  uni.showToast({ title: lab.followUpsEnabled ? '追问建议已开启' : '追问建议已关闭', icon: 'none', duration: 1200 });
}
</script>

<style scoped>
.setting-block { min-width: 0; }
.section-label { margin: 30rpx 0 14rpx 8rpx; color: var(--text-secondary); font-size: 21rpx; font-weight: 700; letter-spacing: 3rpx; }
.card { padding: 26rpx; }
.lab-card { padding: 6rpx 24rpx; }
.row-line {
  display: flex;
  align-items: center;
  gap: 18rpx;
  padding: 22rpx 2rpx;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.14s ease;
}
.row-line:active { transform: scale(.985); opacity: .82; }
.row-line:active .toggle { transform: scale(.94); }
.row-copy { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 5rpx; }
.row-name { color: var(--text); font-size: 25rpx; font-weight: 700; }
.row-sub { color: var(--text-secondary); font-size: 20rpx; line-height: 1.5; }
.row-value {
  flex: none;
  display: flex;
  align-items: center;
  gap: 6rpx;
  max-width: 46%;
  color: var(--text-secondary);
  font-size: 21rpx;
  font-weight: 650;
  text-align: right;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.row-arrow { display: flex; color: var(--text-secondary); opacity: .5; transform: rotate(180deg); }
.lab-divider { height: 1rpx; background: var(--line); opacity: .7; }
.toggle { position: relative; flex: 0 0 auto; width: 92rpx; height: 54rpx; border-radius: 999rpx; background: rgba(126, 143, 167, .34); box-shadow: inset 0 2rpx 6rpx var(--shadow-dark); transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), background 200ms ease, box-shadow 200ms ease; }
.toggle:active { transform: scale(.94); }
.toggle.on { background: linear-gradient(135deg, var(--accent), var(--accent-2)); }
.toggle-knob { position: absolute; top: 5rpx; left: 5rpx; width: 44rpx; height: 44rpx; border-radius: 50%; background: #fff; box-shadow: 0 2rpx 8rpx rgba(12, 18, 30, .22); transition: transform 200ms cubic-bezier(.32, .72, .24, 1); }
.toggle.on .toggle-knob { transform: translateX(38rpx); }
.hint { margin-top: 10rpx; padding: 4rpx 2rpx 18rpx; color: var(--text-secondary); font-size: 21rpx; line-height: 1.6; }
</style>

<style>
html.glass-off .settings-lab-block .lab-card {
  background: var(--surface-strong);
  border-color: var(--line);
}
html.is-wide .settings-lab-block { break-inside: avoid; page-break-inside: avoid; }
</style>
