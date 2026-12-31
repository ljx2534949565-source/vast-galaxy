<template>
  <view class="setting-block settings-backup-block">
    <view class="section-label">数据保险箱</view>
    <view class="card glass-card fade-up">
      <view class="card-head">
        <view class="card-title-wrap">
          <view class="card-title">进度只属于你</view>
          <view class="card-copy">本地 JSON 备份学习进度、收藏与偏好设置，无需登录或联网</view>
        </view>
      </view>
      <view class="backup-actions">
        <button class="secondary-button backup-btn" @click="emit('open-export')">
          <AppIcon name="download" :size="19" />
          <text>导出备份</text>
        </button>
        <button class="secondary-button backup-btn" @click="emit('open-import')">
          <AppIcon name="upload" :size="19" />
          <text>导入备份</text>
        </button>
      </view>
      <view class="hint">导出会自动剥离 API Key 等本机密钥，换机或清理缓存前可随时备份恢复。</view>
    </view>
  </view>
</template>

<script setup lang="ts">
import AppIcon from '@/components/AppIcon.vue';

const emit = defineEmits<{
  'open-export': [];
  'open-import': [];
}>();
</script>

<style scoped>
.setting-block { min-width: 0; }
.section-label { margin: 30rpx 0 14rpx 8rpx; color: var(--text-secondary); font-size: 21rpx; font-weight: 700; letter-spacing: 3rpx; }
.card { padding: 26rpx; }
.card-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 20rpx; }
.card-title-wrap { flex: 1; min-width: 0; }
.card-title { font-size: 30rpx; font-weight: 700; color: var(--text); }
.card-copy { margin-top: 8rpx; color: var(--text-secondary); font-size: 22rpx; }
.backup-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 16rpx; margin-top: 22rpx; }
.backup-btn { width: 100%; margin: 0; }
.hint { margin-top: 18rpx; color: var(--text-secondary); font-size: 21rpx; line-height: 1.6; }
</style>

<style>
html.is-wide .settings-backup-block { break-inside: avoid; page-break-inside: avoid; }
</style>
