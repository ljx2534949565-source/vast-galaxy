<template>
  <view class="page settings-page">
    <!-- 常驻吸顶顶栏：复用 --head-veil 渐变与 mask-image 柔和羽化消隐，零硬边 -->
    <view class="settings-head" :class="{ 'is-scrolled': scrolled }">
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
    </view>

    <view class="page-content settings-body">
      <view v-if="activeTab === 'appearance'" class="settings-grid">
        <SettingsWallpaperCard
          ref="wallpaperCardRef"
          @open-dialog="openWallpaperDialog"
          @preview-cheer="onPreviewCheer"
          @open-ai-setup="openAiSetup"
        />
        <SettingsAccentCard />
        <SettingsGlassCard />
        <SettingsThemeCard />
        <SettingsRefreshCard />
      </view>

      <view v-else class="settings-grid">
        <SettingsHomeEntriesCard />
        <SettingsCheerCard @go-wallpaper="switchTab('appearance', { resetTop: true })" />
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

    <AiSetupDialog
      v-model="aiSetupOpen"
      start="key"
      @saved="onAiSetupSaved"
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
import { nextTick, onMounted, onUnmounted, ref } from 'vue';
import { onShow } from '@dcloudio/uni-app';
import AiSetupDialog from '@/components/AiSetupDialog.vue';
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
import { useMockExamStore } from '@/stores/mockExam';
import { useProgressStore } from '@/stores/progress';
import { useSettingsStore } from '@/stores/settings';
import { useSyntaxStore } from '@/stores/syntax';
import { useWritingVaultStore } from '@/stores/writingVault';
import type { CheerMessage } from '@/utils/cheer';
import { playTapFeedback } from '@/utils/feedback';
import { downloadBackup, importBackup } from '@/utils/storage';

type SettingsTab = 'appearance' | 'features';

const settings = useSettingsStore();
const lab = useLabStore();
const progress = useProgressStore();

const activeTab = ref<SettingsTab>('appearance');
const scrolled = ref(false);
const wallpaperCardRef = ref<InstanceType<typeof SettingsWallpaperCard> | null>(null);
const dialog = ref<WallpaperDialogRequest | null>(null);
const promptDialog = ref(false);
const aiSetupOpen = ref(false);
const cheerPreview = ref<CheerMessage | null>(null);
const showBackup = ref(false);
const backupMode = ref<'export' | 'import'>('export');
const backupText = ref('');

const tabScrollY: Record<SettingsTab, number> = {
  appearance: 0,
  features: 0
};

let scrollRaf = 0;
let scrollRestoreRaf = 0;
let scrollRestoreGuardOff: (() => void) | null = null;
let switchingTab = false;

function cancelPendingScrollRestore() {
  if (scrollRestoreRaf && typeof window !== 'undefined') {
    window.cancelAnimationFrame(scrollRestoreRaf);
  }
  scrollRestoreRaf = 0;
  if (scrollRestoreGuardOff) {
    scrollRestoreGuardOff();
    scrollRestoreGuardOff = null;
  }
}

function readSettingsScrollY(): number {
  if (typeof window === 'undefined') return 0;
  const docTop = typeof document !== 'undefined'
    ? (document.documentElement?.scrollTop || document.body?.scrollTop || 0)
    : 0;
  return Math.max(0, Math.round(window.scrollY || docTop || 0));
}

function readScrollState() {
  scrollRaf = 0;
  const y = readSettingsScrollY();
  scrolled.value = y > 8;
  if (!switchingTab) {
    tabScrollY[activeTab.value] = y;
  }
}

function onWindowScroll() {
  if (scrollRaf || typeof window === 'undefined') return;
  scrollRaf = window.requestAnimationFrame(readScrollState);
}

/** 切分页时在下一帧瞬间无动画恢复目标分页上次滚动位置（严禁 smooth 回顶动画） */
function applySettingsScrollInstant(targetY: number) {
  cancelPendingScrollRestore();
  const y = Math.max(0, Math.round(targetY));
  scrolled.value = y > 8;
  if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
    window.scrollTo({ top: y, behavior: 'auto' });
    if (typeof window.requestAnimationFrame === 'function') {
      let userInteracted = false;
      const onUserMove = () => {
        userInteracted = true;
        cancelPendingScrollRestore();
      };
      window.addEventListener('touchstart', onUserMove, { passive: true, once: true });
      window.addEventListener('wheel', onUserMove, { passive: true, once: true });
      scrollRestoreGuardOff = () => {
        window.removeEventListener('touchstart', onUserMove);
        window.removeEventListener('wheel', onUserMove);
      };
      scrollRestoreRaf = window.requestAnimationFrame(() => {
        scrollRestoreRaf = 0;
        const off = scrollRestoreGuardOff;
        scrollRestoreGuardOff = null;
        off?.();
        switchingTab = false;
        if (userInteracted) return;
        if (Math.abs(readSettingsScrollY() - y) > 2) {
          window.scrollTo({ top: y, behavior: 'auto' });
        }
        scrolled.value = readSettingsScrollY() > 8;
      });
      return;
    }
    switchingTab = false;
    return;
  }
  switchingTab = false;
  if (typeof uni !== 'undefined' && typeof uni.pageScrollTo === 'function') {
    uni.pageScrollTo({ scrollTop: y, duration: 0 });
  }
}

onMounted(() => {
  if (typeof window !== 'undefined') {
    window.addEventListener('scroll', onWindowScroll, { passive: true });
    readScrollState();
  }
});

onUnmounted(() => {
  cancelPendingScrollRestore();
  if (typeof window !== 'undefined') {
    window.removeEventListener('scroll', onWindowScroll);
    if (scrollRaf) window.cancelAnimationFrame(scrollRaf);
  }
  scrollRaf = 0;
});

onShow(() => {
  lab.init();
  readScrollState();
});

function switchTab(tab: SettingsTab, options?: { resetTop?: boolean }) {
  if (activeTab.value === tab) {
    if (options?.resetTop) {
      tabScrollY[tab] = 0;
      applySettingsScrollInstant(0);
    }
    return;
  }
  tabScrollY[activeTab.value] = readSettingsScrollY();
  if (options?.resetTop) {
    tabScrollY[tab] = 0;
  }
  switchingTab = true;
  activeTab.value = tab;
  if (settings.haptic) void playTapFeedback();
  const targetY = tabScrollY[tab] ?? 0;
  void nextTick(() => applySettingsScrollInstant(targetY));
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

function openAiSetup() {
  aiSetupOpen.value = true;
}

function onAiSetupSaved() {
  settings.wallpaperCheerError = '';
  uni.showToast({ title: '云端 API 配置已保存', icon: 'success', duration: 1400 });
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
    useSyntaxStore().reload();
    useMockExamStore().reload();
    useWritingVaultStore().reload();
    showBackup.value = false;
    uni.showToast({ title: `已恢复 ${result.progressCount} 条进度`, icon: 'none' });
  } catch (error) {
    uni.showModal({ title: '导入失败', content: (error as Error).message, showCancel: false });
  }
}
</script>

<style scoped>
.settings-head {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 45;
  padding: var(--pad-t, calc(28rpx + max(var(--inset-top, 0px), env(safe-area-inset-top, 0px)))) var(--pad-x, 28rpx) 22rpx;
  background: transparent;
  border-bottom: 0;
  pointer-events: none;
}
.settings-head::before {
  content: '';
  position: absolute;
  inset: 0 0 -48px 0;
  z-index: 0;
  pointer-events: none;
  background: var(--head-veil);
  -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-sat));
  backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-sat));
  -webkit-mask-image: linear-gradient(to bottom, #000 0%, #000 46%, rgba(0, 0, 0, 0.72) 66%, rgba(0, 0, 0, 0.28) 84%, transparent 100%);
  mask-image: linear-gradient(to bottom, #000 0%, #000 46%, rgba(0, 0, 0, 0.72) 66%, rgba(0, 0, 0, 0.28) 84%, transparent 100%);
  opacity: 0.92;
  transition: opacity 180ms ease;
}
.settings-head.is-scrolled::before {
  opacity: 1;
}
.settings-head .top-title,
.settings-head .top-subtitle {
  text-shadow: 0 1rpx 2rpx var(--head-glow), 0 0 18rpx var(--head-glow);
}
.settings-top-bar {
  position: relative;
  z-index: 1;
  width: 100%;
  max-width: 760px;
  min-height: 84rpx;
  margin: 0 auto;
  display: flex;
  align-items: center;
  gap: 16rpx;
  pointer-events: auto;
}
.settings-body {
  padding-top: 108rpx;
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
  border: 1rpx solid var(--glass-edge);
  background: var(--surface);
  box-shadow: 0 8rpx 20rpx -12rpx var(--shadow-dark), inset 0 1rpx 0 var(--glass-sheen);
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
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), color 160ms ease, background 160ms ease;
}
.settings-seg-btn::after { border: 0; }
.settings-seg-btn:active { transform: scale(.95); }
.settings-seg-btn.is-active {
  background: var(--accent-gradient);
  color: var(--accent-contrast);
  box-shadow: 0 6rpx 16rpx var(--glow), inset 0 1rpx 0 rgba(255, 255, 255, .28);
}
.settings-grid { display: block; }
.footnote { margin-top: 46rpx; text-align: center; color: var(--text-secondary); font-size: 20rpx; opacity: .72; }

@media (prefers-reduced-motion: reduce) {
  .settings-head::before,
  .settings-seg-btn {
    transition: none;
  }
}
</style>

<style>
html.is-wide .settings-page .settings-grid { columns: 2; column-gap: 28rpx; }
html.is-tablet .settings-page .page-content,
html.is-tablet .settings-page .settings-top-bar { max-width: 980px; }
html[data-theme="dark"] .settings-page .settings-head::before,
html.has-photo.photo-dark .settings-page .settings-head::before {
  background: var(--head-veil);
}
html.glass-liquid .settings-page .settings-head::before {
  background: var(--head-veil);
}
html.glass-off .settings-page .settings-head::before {
  background: var(--head-veil);
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
  opacity: 1;
}
html.glass-off .settings-page .settings-seg {
  background: var(--surface-strong);
  border-color: var(--line);
}
</style>
