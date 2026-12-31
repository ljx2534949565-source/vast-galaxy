<template>
  <view class="setting-block settings-refresh-block">
    <view class="section-label">流畅度</view>
    <view class="card glass-card fade-up">
      <view class="card-head">
        <view class="card-title-wrap">
          <view class="card-title">觉得左右滑动卡顿？</view>
          <view class="card-copy">很多手机默认把普通应用锁在 60Hz，没跑满屏幕的高刷新率。到系统设置里把本应用加进「使用高刷新率的应用」白名单，滑动会顺很多。</view>
        </view>
      </view>
      <image
        class="refresh-tip-shot"
        src="/static/high-refresh-tip.jpg"
        mode="widthFix"
        aria-label="系统设置中的使用高刷新率的应用页面，开启 Vast Galaxy 开关"
      />
      <view class="hint">路径通常在：设置 → 显示与亮度 → 屏幕刷新率 / 使用高刷新率的应用。不同品牌叫法略有差异，搜「高刷新率」一般就能找到。</view>
    </view>
  </view>
</template>

<script setup lang="ts">
// 纯静态引导卡片，无额外脚本状态
</script>

<style scoped>
.setting-block { min-width: 0; }
.section-label { margin: 30rpx 0 14rpx 8rpx; color: var(--text-secondary); font-size: 21rpx; font-weight: 700; letter-spacing: 3rpx; }
.card { padding: 26rpx; }
.card-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 20rpx; }
.card-title-wrap { flex: 1; min-width: 0; }
.card-title { font-size: 30rpx; font-weight: 700; color: var(--text); }
.card-copy { margin-top: 8rpx; color: var(--text-secondary); font-size: 22rpx; line-height: 1.5; }
.refresh-tip-shot { display: block; width: 100%; margin-top: 20rpx; border-radius: 16rpx; border: 1rpx solid var(--line); }
.hint { margin-top: 18rpx; color: var(--text-secondary); font-size: 21rpx; line-height: 1.6; }
</style>

<style>
html.is-wide .settings-refresh-block { break-inside: avoid; page-break-inside: avoid; }
</style>
