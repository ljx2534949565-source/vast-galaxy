<template>
  <view class="setting-block settings-wallpaper-block">
    <view class="section-label">外观</view>
    <view class="card glass-card fade-up">
      <view class="card-head">
        <view>
          <view class="card-title">自定义背景</view>
          <view class="card-copy">每次导入都会存入历史，所有页面一起换</view>
        </view>
      </view>

      <view class="preview" :class="{ 'is-empty': !settings.background }">
        <image v-if="settings.background" class="preview-img" :src="settings.background" mode="aspectFill" />
        <view v-else class="preview-empty">
          <AppIcon name="image" :size="34" />
          <text>还没有自定义背景</text>
        </view>
        <view v-if="settings.background" class="preview-tag">当前背景</view>
      </view>

      <view class="action-row">
        <button class="primary-button" @click="pickImage">
          <AppIcon name="upload" :size="19" />
          <text>{{ settings.background ? '更换图片' : '导入图片' }}</text>
        </button>
        <button v-if="settings.background" class="secondary-button" @click="askRemove">停用</button>
      </view>

      <!-- 更换新壁纸后的非侵入式 AI 应援定制引导条（严禁静默调用 API，必须用户点击确认） -->
      <view v-if="showWallpaperCheerPrompt" class="wp-cheer-banner" role="region" aria-label="壁纸专属应援提示">
        <view class="wp-cheer-banner-copy">
          <text class="wp-cheer-banner-title">检测到新壁纸</text>
          <text class="wp-cheer-banner-desc">要让 AI 识别画中人物、定制专属口吻应援词吗？（仅识图 1 次，平时 0 耗费轮播）</text>
        </view>
        <view class="wp-cheer-banner-acts">
          <button
            class="wp-cheer-btn is-primary"
            :disabled="settings.wallpaperCheerGenerating"
            @click="acceptWallpaperCheer"
          >
            <AppIcon name="sparkles" :size="14" />
            <text>{{ settings.wallpaperCheerGenerating ? '识图定制中…' : '✨ 立即识图定制' }}</text>
          </button>
          <button
            class="wp-cheer-btn is-ghost"
            :disabled="settings.wallpaperCheerGenerating"
            @click="dismissWallpaperCheer"
          >暂不</button>
        </view>
      </view>

      <view v-if="settings.wallpapers.length" class="history-head">
        <text class="history-title">历史壁纸</text>
        <text class="history-count">{{ settings.wallpapers.length }} 张 · 点图即换</text>
      </view>
      <scroll-view v-if="settings.wallpapers.length" scroll-x class="wallpaper-scroll" :show-scrollbar="false">
        <view class="wallpaper-list">
          <view
            class="wallpaper-item wallpaper-default"
            :class="{ active: !settings.background }"
            role="button"
            aria-label="使用默认渐变背景"
            @click="useDefaultBackground"
          >
            <AppIcon name="sparkles" :size="26" />
            <text>默认渐变</text>
          </view>
          <view
            v-for="item in settings.wallpapers"
            :key="item.id"
            class="wallpaper-item"
            :class="{ active: settings.background === item.dataUrl }"
            role="button"
            :aria-label="`切换到壁纸 ${item.name}`"
            @click="selectWallpaper(item.id)"
          >
            <image class="wallpaper-thumb" :src="item.dataUrl" mode="aspectFill" />
            <view class="wallpaper-shade" />
            <text class="wallpaper-name">{{ item.name }}</text>
            <text v-if="settings.background === item.dataUrl" class="wallpaper-current">使用中</text>
            <button class="wallpaper-delete" :aria-label="`删除壁纸 ${item.name}`" @click.stop="askDelete(item.id)">
              <AppIcon name="close" :size="14" />
            </button>
          </view>
        </view>
      </scroll-view>

      <view v-if="settings.wallpapers.length" class="storage-row">
        <text class="storage-text">{{ storageText }}</text>
        <button class="storage-action" @click="askCompact">压缩历史壁纸</button>
      </view>

      <view class="hint">从相册或文件里选一张图即可，会自动压成小体积图片并裁剪铺满，不上传网络。壁纸存在 App 内部的本地存储配额里，跟手机剩余空间无关；图片越小，能存的张数越多。历史会一直保留，只有点右上角删除才移除；每张图的名字固定跟着它自己，切换顺序变了也不会改名。</view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import { useSettingsStore } from '@/stores/settings';
import { replaceWallpaperData, wallpaperUsage } from '@/utils/storage';
import { STORAGE_QUOTA_CHARS, encodeFile, encodeFromSource, formatStorage } from '@/utils/photo';

export interface WallpaperDialogRequest {
  kind: 'remove' | 'delete' | 'notice' | 'compact';
  wallpaperId?: string;
  title: string;
  message: string;
  confirmText: string;
  cancelText: string;
  danger: boolean;
  single: boolean;
}

const emit = defineEmits<{
  'open-dialog': [payload: WallpaperDialogRequest];
  'request-wallpaper-cheer': [];
}>();

const settings = useSettingsStore();

const showWallpaperCheerPrompt = computed(() => {
  const meta = settings.currentWallpaperMeta;
  if (!meta || !settings.background) return false;
  return settings.wallpaperCheerPromptId === meta.id;
});

function acceptWallpaperCheer() {
  emit('request-wallpaper-cheer');
}

function dismissWallpaperCheer() {
  settings.dismissWallpaperCheerPrompt();
}

const storageText = computed(() => {
  void settings.wallpapers.length;
  const { chars } = wallpaperUsage();
  return `已用约 ${formatStorage(chars)} / 配额约 ${formatStorage(STORAGE_QUOTA_CHARS)}`;
});

function fail(title: string, message: string) {
  emit('open-dialog', {
    kind: 'notice',
    title,
    message,
    confirmText: '知道啦',
    cancelText: '取消',
    danger: false,
    single: true
  });
}

function failQuota() {
  emit('open-dialog', {
    kind: 'compact',
    title: '壁纸存不下了',
    message: '不是手机存储空间不足：是浏览器/WebView 分给这个 App 的本地存储配额（约 5 MB）用满了，壁纸图片都存在这里。点「一键压缩」把旧壁纸压小就能继续导入；也可以删掉几张不用的历史壁纸。',
    confirmText: '一键压缩',
    cancelText: '知道啦',
    danger: false,
    single: false
  });
}

function askCompact() {
  emit('open-dialog', {
    kind: 'compact',
    title: '压缩历史壁纸',
    message: '把已存的壁纸重新压成更小的图片（画质会略降），腾出空间后就能继续导入。当前背景、每张图的名字和使用顺序都不变。',
    confirmText: '开始压缩',
    cancelText: '取消',
    danger: false,
    single: false
  });
}

async function compactWallpapers() {
  const items = settings.wallpapers;
  if (!items.length) return;
  const before = wallpaperUsage().chars;
  uni.showLoading({ title: '正在压缩…', mask: true });
  try {
    const next: Array<{ id: string; dataUrl: string }> = [];
    for (const item of items) {
      try {
        next.push({ id: item.id, dataUrl: await encodeFromSource(item.dataUrl) });
      } catch {
        next.push({ id: item.id, dataUrl: item.dataUrl });
      }
    }
    replaceWallpaperData(next);
    await settings.refreshWallpapers();
    uni.hideLoading();
    const saved = Math.max(0, before - wallpaperUsage().chars);
    uni.showToast({
      title: saved > 0 ? `腾出约 ${formatStorage(saved)}，可以继续导入了` : '已经是最省空间的了',
      icon: 'none',
      duration: 1800
    });
  } catch (error) {
    uni.hideLoading();
    fail('没能压缩', (error as Error).message || '换几张图片再试试');
  }
}

function pickImage() {
  // #ifdef H5 || APP-PLUS
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  input.style.position = 'fixed';
  input.style.left = '-9999px';
  input.style.top = '-9999px';
  let used = false;
  input.addEventListener('change', async () => {
    used = true;
    const file = input.files && input.files[0];
    if (input.parentNode) input.parentNode.removeChild(input);
    if (!file) return;
    uni.showLoading({ title: '处理中…', mask: true });
    try {
      const dataUrl = await encodeFile(file);
      await settings.setBackgroundWarm(dataUrl);
      uni.hideLoading();
      uni.showToast({ title: '背景已应用', icon: 'none' });
    } catch (error) {
      uni.hideLoading();
      if ((error as Error).name === 'QuotaExceededError') {
        failQuota();
        return;
      }
      fail('图片没能导入', (error as Error).message || '换一张图片再试试');
    }
  });
  document.body.appendChild(input);
  input.click();
  setTimeout(() => {
    if (!used && input.parentNode) input.parentNode.removeChild(input);
  }, 90000);
  // #endif
}

function useDefaultBackground() {
  if (!settings.background) return;
  settings.removeBackground();
  uni.showToast({ title: '已切换默认渐变', icon: 'none' });
}

async function selectWallpaper(id: string) {
  try {
    await settings.selectWallpaper(id);
    uni.showToast({ title: '壁纸已切换', icon: 'none', duration: 800 });
  } catch (error) {
    fail('没能切换壁纸', (error as Error).message || '请重新导入这张图');
  }
}

function askRemove() {
  emit('open-dialog', {
    kind: 'remove',
    title: '停用当前背景',
    message: '会回到默认渐变，但这张图仍保留在历史壁纸里，随时可以切回来。',
    confirmText: '停用',
    cancelText: '保留',
    danger: false,
    single: false
  });
}

function askDelete(id: string) {
  emit('open-dialog', {
    kind: 'delete',
    wallpaperId: id,
    title: '删除这张历史壁纸',
    message: '只会从本机壁纸历史中删除，不影响学习记录。如果正在使用，会回到默认渐变。',
    confirmText: '删除',
    cancelText: '取消',
    danger: true,
    single: false
  });
}

defineExpose({ compactWallpapers });
</script>

<style scoped>
.setting-block { min-width: 0; }
.section-label { margin: 24rpx 0 14rpx 8rpx; color: var(--text-secondary); font-size: 21rpx; font-weight: 700; letter-spacing: 3rpx; }
.card { padding: 26rpx; }
.card-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 20rpx; }
.card-title { font-size: 30rpx; font-weight: 700; color: var(--text); }
.card-copy { margin-top: 8rpx; color: var(--text-secondary); font-size: 22rpx; }
.preview { position: relative; height: 300rpx; margin-top: 22rpx; border-radius: 20rpx; overflow: hidden; border: 1rpx solid var(--line); background: var(--surface-soft); }
.preview-img { width: 100%; height: 100%; display: block; }
.preview.is-empty { display: flex; align-items: center; justify-content: center; border-style: dashed; }
.preview-empty { display: flex; flex-direction: column; align-items: center; gap: 14rpx; color: var(--text-secondary); font-size: 22rpx; }
.preview-tag { position: absolute; right: 16rpx; bottom: 16rpx; padding: 6rpx 16rpx; border-radius: 30rpx; background: rgba(12, 18, 28, .55); color: #fff; font-size: 19rpx; }
.action-row { display: flex; gap: 16rpx; margin-top: 22rpx; }
.action-row .primary-button { flex: 1; display: flex; align-items: center; justify-content: center; gap: 10rpx; margin: 0; }
.action-row .secondary-button { flex: 0 0 190rpx; margin: 0; }
.wp-cheer-banner {
  margin-top: 18rpx;
  padding: 18rpx 20rpx;
  border-radius: 20rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.34);
  background: linear-gradient(135deg, rgba(var(--accent-rgb), 0.12), rgba(var(--accent-2-rgb), 0.08));
  display: flex;
  flex-direction: column;
  gap: 14rpx;
}
.wp-cheer-banner-copy {
  display: flex;
  flex-direction: column;
  gap: 4rpx;
}
.wp-cheer-banner-title {
  color: var(--text);
  font-size: 24rpx;
  font-weight: 740;
}
.wp-cheer-banner-desc {
  color: var(--text-secondary);
  font-size: 21rpx;
  line-height: 1.48;
}
.wp-cheer-banner-acts {
  display: flex;
  align-items: center;
  gap: 10rpx;
}
.wp-cheer-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6rpx;
  height: 66rpx;
  margin: 0;
  padding: 0 22rpx;
  border-radius: 999rpx;
  font-size: 22rpx;
  font-weight: 700;
  line-height: 1.25;
  transition: transform 120ms ease, opacity 120ms ease;
}
.wp-cheer-btn::after { border: 0; }
.wp-cheer-btn:active { transform: scale(.96); }
.wp-cheer-btn[disabled] { opacity: 0.55; }
.wp-cheer-btn.is-primary {
  flex: 1;
  border: 0;
  background: var(--accent-gradient);
  color: var(--accent-contrast);
  box-shadow: 0 6rpx 16rpx var(--glow);
}
.wp-cheer-btn.is-ghost {
  flex: 0 0 auto;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
}
.history-head { display: flex; align-items: center; justify-content: space-between; gap: 16rpx; margin-top: 28rpx; }
.history-title { color: var(--text); font-size: 25rpx; font-weight: 700; }
.history-count { color: var(--text-secondary); font-size: 20rpx; }
.wallpaper-scroll { width: 100%; margin-top: 14rpx; white-space: nowrap; }
.wallpaper-list { display: inline-flex; gap: 14rpx; padding: 4rpx 4rpx 14rpx; }
.wallpaper-item { position: relative; flex: 0 0 auto; width: 218rpx; height: 142rpx; overflow: hidden; border: 3rpx solid transparent; border-radius: 18rpx; background: var(--surface-soft); box-shadow: 0 6rpx 16rpx var(--shadow-dark); transition: transform 160ms ease, border-color 160ms ease; }
.wallpaper-item:active { transform: scale(.96); }
.wallpaper-item.active { border-color: var(--accent-ink); box-shadow: 0 0 0 3rpx var(--glow), 0 6rpx 16rpx var(--shadow-dark); }
.wallpaper-thumb { width: 100%; height: 100%; display: block; }
.wallpaper-shade { position: absolute; inset: 45% 0 0; pointer-events: none; background: linear-gradient(transparent, rgba(7, 12, 22, .68)); }
.wallpaper-name { position: absolute; left: 12rpx; bottom: 10rpx; color: #fff; font-size: 19rpx; font-weight: 650; text-shadow: 0 1rpx 3rpx rgba(0, 0, 0, .5); }
.wallpaper-current { position: absolute; left: 10rpx; top: 10rpx; padding: 4rpx 10rpx; border-radius: 999rpx; background: var(--accent); color: var(--accent-contrast); font-size: 16rpx; }
.wallpaper-delete { position: absolute; right: 8rpx; top: 8rpx; display: flex; align-items: center; justify-content: center; width: 38rpx; height: 38rpx; margin: 0; padding: 0; border: 0; border-radius: 50%; background: rgba(8, 13, 23, .62); color: #fff; line-height: 1; }
.wallpaper-delete::after { border: 0; }
.wallpaper-default { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10rpx; border-style: dashed; border-color: var(--line); background: radial-gradient(circle at 25% 20%, var(--orb-1), transparent 60%), linear-gradient(145deg, var(--bg), var(--bg-deep)); color: var(--text-secondary); font-size: 20rpx; }
.wallpaper-default.active { border-color: var(--accent-ink); color: var(--accent-ink); }
.storage-row { display: flex; align-items: center; justify-content: space-between; gap: 12rpx; margin-top: 16rpx; padding: 12rpx 18rpx; border-radius: 16rpx; background: var(--surface-soft); }
.storage-text { flex: 1; min-width: 0; color: var(--text-secondary); font-size: 20rpx; line-height: 1.4; }
.storage-action { flex: none; margin: 0; padding: 8rpx 18rpx; border: 1rpx solid var(--line); border-radius: 999rpx; background: transparent; color: var(--accent-ink); font-size: 20rpx; font-weight: 700; line-height: 1.4; }
.storage-action::after { border: 0; }
.hint { margin-top: 18rpx; color: var(--text-secondary); font-size: 21rpx; line-height: 1.6; }
</style>

<style>
html.is-wide .settings-wallpaper-block { break-inside: avoid; page-break-inside: avoid; }
html[data-theme="dark"] .settings-wallpaper-block .wp-cheer-banner,
html.has-photo.photo-dark .settings-wallpaper-block .wp-cheer-banner {
  border-color: rgba(var(--accent-rgb), 0.44);
  background: linear-gradient(135deg, rgba(var(--accent-rgb), 0.18), rgba(var(--accent-2-rgb), 0.12));
}
html.glass-off .settings-wallpaper-block .wp-cheer-banner {
  background: var(--surface-soft);
}
</style>
