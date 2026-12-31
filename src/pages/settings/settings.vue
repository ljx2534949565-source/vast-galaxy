<template>
  <view class="page settings-page">
    <view class="page-content">
      <view class="top-bar settings-top-bar">
        <BackButton variant="default" :size="22" @click="goBack" />
        <view class="setting-heading">
          <view class="top-title">设置</view>
          <view class="top-subtitle">v{{ APP_VERSION }} · 数据留在本机</view>
        </view>
        <view class="settings-seg" role="tablist" aria-label="设置分组">
          <button
            class="settings-seg-btn"
            :class="{ 'is-active': activeTab === 'appearance' }"
            role="tab"
            :aria-selected="activeTab === 'appearance' ? 'true' : 'false'"
            @click="switchTab('appearance')"
          >外观</button>
          <button
            class="settings-seg-btn"
            :class="{ 'is-active': activeTab === 'features' }"
            role="tab"
            :aria-selected="activeTab === 'features' ? 'true' : 'false'"
            @click="switchTab('features')"
          >功能</button>
        </view>
      </view>

      <view v-if="activeTab === 'appearance'" class="settings-grid">
        <SettingsWallpaperCard
          ref="wallpaperCardRef"
          @open-dialog="openWallpaperDialog"
          @request-wallpaper-cheer="onRequestWallpaperCheer"
        />
        <SettingsAccentCard />
        <SettingsGlassCard />
        <SettingsThemeCard />
        <SettingsRefreshCard />
      </view>

      <view v-else class="settings-grid">
        <SettingsHomeEntriesCard />
        <SettingsCheerCard @preview-cheer="onPreviewCheer" @go-wallpaper="switchTab('appearance')" />
        <SettingsBackupCard @open-export="openExport" @open-import="openImport" />
        <SettingsStudyCard @go-music="goMusic" />
        <SettingsFeedbackCard />
        <SettingsLabCard @open-prompt="openPromptDialog" @go-music="goMusic" />
      </view>

      <view class="footnote">{{ APP_VERSION }} · 数据留在本机 · 不收集任何信息</view>
    </view>

    <HomeBackupModal
      v-model="backupText"
      :open="showBackup"
      :mode="backupMode"
      @close="showBackup = false"
      @copy="copyBackup"
      @confirm-import="confirmImport"
    />

    <SystemPromptDialog
      v-model="promptDialog"
      :current="lab.systemPrompt"
      @save="onPromptSaved"
    />

    <ConfirmDialog
      v-if="dialog"
      :model-value="true"
      :title="dialog.title"
      :content="dialog.message"
      :confirm-text="dialog.confirmText"
      :cancel-text="dialog.cancelText"
      :danger="dialog.danger"
      :single="dialog.single"
      @confirm="confirmDialog"
      @cancel="dialog = null"
    />

    <CheerBanner :message="cheerPreview" />
  </view>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { onShow } from '@dcloudio/uni-app';
import CheerBanner from '@/components/CheerBanner.vue';
import ConfirmDialog from '@/components/ConfirmDialog.vue';
import SystemPromptDialog from '@/components/SystemPromptDialog.vue';
import HomeBackupModal from '@/components/home/HomeBackupModal.vue';
import BackButton from '@/components/ui/BackButton.vue';
import SettingsAccentCard from '@/components/settings/SettingsAccentCard.vue';
import SettingsBackupCard from '@/components/settings/SettingsBackupCard.vue';
import SettingsCheerCard from '@/components/settings/SettingsCheerCard.vue';
import SettingsFeedbackCard from '@/components/settings/SettingsFeedbackCard.vue';
import SettingsGlassCard from '@/components/settings/SettingsGlassCard.vue';
import SettingsHomeEntriesCard from '@/components/settings/SettingsHomeEntriesCard.vue';
import SettingsLabCard from '@/components/settings/SettingsLabCard.vue';
import SettingsRefreshCard from '@/components/settings/SettingsRefreshCard.vue';
import SettingsStudyCard from '@/components/settings/SettingsStudyCard.vue';
import SettingsThemeCard from '@/components/settings/SettingsThemeCard.vue';
import SettingsWallpaperCard, { type WallpaperDialogRequest } from '@/components/settings/SettingsWallpaperCard.vue';
import { APP_VERSION } from '@/config/app';
import { useLabStore } from '@/stores/lab';
import { useProgressStore } from '@/stores/progress';
import { useSettingsStore } from '@/stores/settings';
import { pickCheerMessage, type CheerMessage } from '@/utils/cheer';
import { playTapFeedback } from '@/utils/feedback';
import { downloadBackup, importBackup } from '@/utils/storage';

type SettingsTab = 'appearance' | 'features';

const settings = useSettingsStore();
const lab = useLabStore();
const progress = useProgressStore();

const activeTab = ref<SettingsTab>('appearance');
const wallpaperCardRef = ref<InstanceType<typeof SettingsWallpaperCard> | null>(null);
const dialog = ref<WallpaperDialogRequest | null>(null);
const promptDialog = ref(false);
const cheerPreview = ref<CheerMessage | null>(null);
const showBackup = ref(false);
const backupMode = ref<'export' | 'import'>('export');
const backupText = ref('');

onShow(() => {
  lab.init();
});

function switchTab(tab: SettingsTab) {
  if (activeTab.value === tab) return;
  activeTab.value = tab;
  if (settings.haptic) void playTapFeedback();
}

function goBack() {
  uni.navigateBack({ delta: 1, fail: () => uni.reLaunch({ url: '/pages/index/index' }) });
}

function goMusic() {
  try {
    uni.setStorageSync('ky_v1_tab', 2);
  } catch {
    // 忽略存储异常
  }
  uni.reLaunch({ url: '/pages/index/index' });
}

function openWallpaperDialog(payload: WallpaperDialogRequest) {
  dialog.value = payload;
}

function confirmDialog() {
  const state = dialog.value;
  dialog.value = null;
  if (state?.kind === 'remove' && settings.background) {
    settings.removeBackground();
    uni.showToast({ title: '已恢复默认背景', icon: 'none' });
  } else if (state?.kind === 'delete' && state.wallpaperId) {
    void settings.deleteWallpaper(state.wallpaperId);
    uni.showToast({ title: '历史壁纸已删除', icon: 'none' });
  } else if (state?.kind === 'compact') {
    void wallpaperCardRef.value?.compactWallpapers();
  }
}

function openPromptDialog() {
  void playTapFeedback();
  promptDialog.value = true;
}

function onPromptSaved(text: string) {
  lab.setSystemPrompt(text);
  uni.showToast({ title: '提示词已保存', icon: 'success' });
}

function onPreviewCheer(message: CheerMessage) {
  cheerPreview.value = message;
}

async function onRequestWallpaperCheer() {
  activeTab.value = 'features';
  if (settings.haptic) void playTapFeedback();
  const res = await settings.generateWallpaperCheerFromCurrent();
  if (res.ok) {
    uni.showToast({
      title: `已生成「${res.personaName || '壁纸搭子'}」${res.count ?? 0} 条专属应援词`,
      icon: 'none',
      duration: 2000
    });
    const msg = pickCheerMessage(
      { kind: 'combo', combo: 10 },
      { ...settings.cheerConfig, cheerEnabled: true }
    );
    if (msg) cheerPreview.value = msg;
  } else if (res.error) {
    uni.showToast({ title: res.error.slice(0, 32), icon: 'none', duration: 2200 });
  }
}

function openExport() {
  if (settings.haptic) void playTapFeedback();
  backupText.value = downloadBackup();
  backupMode.value = 'export';
  showBackup.value = true;
}

function openImport() {
  if (settings.haptic) void playTapFeedback();
  backupText.value = '';
  backupMode.value = 'import';
  showBackup.value = true;
}

function copyBackup() {
  uni.setClipboardData({
    data: backupText.value,
    success: () => uni.showToast({ title: '备份已复制', icon: 'success' })
  });
}

function confirmImport() {
  try {
    const result = importBackup(backupText.value);
    progress.reload();
    settings.restore();
    showBackup.value = false;
    uni.showToast({ title: `已恢复 ${result.progressCount} 条进度`, icon: 'none' });
  } catch (error) {
    uni.showModal({ title: '导入失败', content: (error as Error).message, showCancel: false });
  }
}
</script>

<style scoped>
.settings-top-bar {
  display: flex;
  align-items: center;
  gap: 16rpx;
}
.setting-heading {
  flex: 1;
  min-width: 0;
}
.settings-seg {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  gap: 4rpx;
  padding: 5rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
}
.settings-seg-btn {
  min-width: 96rpx;
  height: 58rpx;
  margin: 0;
  padding: 0 22rpx;
  border: 0;
  border-radius: 999rpx;
  background: transparent;
  color: var(--text-secondary);
  font-size: 23rpx;
  font-weight: 700;
  line-height: 58rpx;
  transition: transform 120ms ease, color 160ms ease, background 160ms ease;
}
.settings-seg-btn::after { border: 0; }
.settings-seg-btn:active { transform: scale(.96); }
.settings-seg-btn.is-active {
  background: var(--accent-gradient);
  color: var(--accent-contrast);
  box-shadow: 0 6rpx 16rpx var(--glow), inset 0 1rpx 0 rgba(255, 255, 255, .28);
}
.settings-grid { display: block; }
.footnote { margin-top: 46rpx; text-align: center; color: var(--text-secondary); font-size: 20rpx; opacity: .72; }
</style>

<style>
html.is-wide .settings-page .settings-grid { columns: 2; column-gap: 28rpx; }
html.is-tablet .settings-page .page-content { max-width: 980px; }
html.glass-off .settings-page .settings-seg {
  background: var(--surface-strong);
  border-color: var(--line);
}
</style>
