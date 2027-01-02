<template>
  <view class="page favorites-page">
    <view class="page-content">
      <FavoritesPanel :embedded="false" :initial-tab="initialTab" />
    </view>
  </view>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { onLoad, onShow } from '@dcloudio/uni-app';
import FavoritesPanel from '@/components/panels/FavoritesPanel.vue';
import { useExamStore } from '@/stores/exam';
import { useProgressStore } from '@/stores/progress';
import { useWritingVaultStore } from '@/stores/writingVault';

const progress = useProgressStore();
const exam = useExamStore();
const writingVault = useWritingVaultStore();
const initialTab = ref('words');

onLoad((options) => {
  if (typeof options?.tab === 'string' && options.tab.trim()) {
    initialTab.value = options.tab.trim();
  }
});

onShow(() => {
  progress.reload();
  exam.reload();
  writingVault.reload();
});
</script>

<style scoped>
.favorites-page {
  min-height: 100vh;
}
</style>
