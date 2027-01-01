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
        <img
          v-if="settings.background"
          class="preview-img"
          :src="settings.background"
          :style="{ objectPosition: currentPreviewFocusPosition }"
          alt="当前背景"
          draggable="false"
        />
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
            <img
              class="wallpaper-thumb"
              :src="item.dataUrl"
              :style="{ objectPosition: wallpaperFocusPosition(item.id) }"
              :alt="item.name"
              draggable="false"
            />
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

    <!-- 壁纸专属应援库（就地收拢在自定义背景正下方：常驻识图入口、风景拒识、手动纠正角色、原地生成不跳页、0 耗费本地轮播） -->
    <view class="card glass-card fade-up wp-cheer-card" role="region" aria-label="壁纸专属应援库">
      <view class="wp-cheer-head">
        <view class="wp-cheer-head-meta">
          <view class="wp-cheer-title-row">
            <text class="wp-cheer-title">壁纸专属应援库</text>
            <text class="wp-cheer-zero-tag">0 耗费轮播</text>
          </view>
          <text class="wp-cheer-sub">{{ wallpaperPackSummary }}</text>
        </view>
      </view>

      <!-- 已生成的当前壁纸角色称谓、台词条数与多壁纸缓存状态 -->
      <view v-if="wallpaperPack" class="wp-cheer-persona-card">
        <view class="wp-cheer-persona-row">
          <text class="wp-cheer-persona-pill">✦ {{ wallpaperPack.personaName }}</text>
          <text class="wp-cheer-count-pill">{{ wallpaperPack.lines.length }} 条专属台词</text>
          <text
            v-if="wallpaperPack.manualCharacterName"
            class="wp-cheer-manual-pill"
          >手动指定</text>
          <text
            v-if="otherCachedCount > 0"
            class="wp-cheer-cache-pill"
          >另有 {{ otherCachedCount }} 张已缓存</text>
        </view>
        <text v-if="wallpaperPack.personaTone" class="wp-cheer-tone">{{ wallpaperPack.personaTone }}</text>
      </view>

      <!-- 风景/无人物壁纸明确拒识提示（绝不保存虚假应援词、绝不影响其他历史壁纸缓存，下方保留轻量防误判入口） -->
      <view v-if="isLandscapeRejected" class="wp-cheer-landscape" role="status">
        <text class="wp-cheer-landscape-title">风景壁纸不支持这个功能</text>
        <text class="wp-cheer-landscape-copy">当前画面未识别到清晰的人物或角色形象，未生成虚假应援词，其他历史壁纸词库不受影响。</text>
        <button
          class="wp-cheer-landscape-link"
          :disabled="settings.wallpaperCheerGenerating"
          @click="openManualEditor"
        >
          <text>其实画里有人物？点此手动指定</text>
        </button>
      </view>

      <!-- 常驻识图入口（只要已选用自定义壁纸即始终可原地触发；严禁静默调用、绝不跳页） -->
      <button
        v-if="settings.background"
        class="wp-cheer-gen-btn"
        :class="{ 'is-secondary': !needsFreshVision }"
        :disabled="settings.wallpaperCheerGenerating"
        @click="triggerVisionGenerate"
      >
        <AppIcon name="sparkles" :size="16" />
        <text class="wp-cheer-gen-text">{{ visionButtonText }}</text>
      </button>

      <!-- 手动纠正/指定角色轻量入口（无论已生成、未生成或被判为风景壁纸均可随时就地展开，绝不跳页） -->
      <view v-if="settings.background" class="wp-cheer-manual-trigger-row">
        <button
          class="wp-cheer-manual-toggle"
          :class="{ 'is-open': manualEditorOpen }"
          :disabled="settings.wallpaperCheerGenerating"
          @click="toggleManualEditor"
        >
          <AppIcon name="pen" :size="13" />
          <text>{{ manualEditorOpen ? '收起手动指定' : '认错了？手动指定角色' }}</text>
        </button>
      </view>

      <!-- 就地展开的手动角色输入框（优先查本地设定卡、可选联网补全、支持纯文本/识图双模生成） -->
      <view v-if="settings.background && manualEditorOpen" class="wp-cheer-manual-box">
        <view class="wp-cheer-manual-head">
          <text class="wp-cheer-manual-label">告诉 AI 画中角色是谁</text>
          <text class="wp-cheer-manual-tip">优先匹配本地设定卡；开启联网搜索时将自动补全角色性格与口癖</text>
        </view>
        <input
          v-model="manualCharacterInput"
          class="wp-cheer-manual-input"
          type="text"
          :maxlength="40"
          confirm-type="done"
          placeholder="告诉 AI 画中是谁，如：桑多涅 / 原神 桑多涅"
          :disabled="settings.wallpaperCheerGenerating"
          @confirm="triggerManualCharacterGenerate"
        />
        <view class="wp-cheer-manual-actions">
          <button
            class="wp-cheer-manual-cancel"
            :disabled="settings.wallpaperCheerGenerating"
            @click="closeManualEditor"
          >取消</button>
          <button
            class="wp-cheer-manual-submit"
            :disabled="settings.wallpaperCheerGenerating || !manualCharacterInput.trim()"
            @click="triggerManualCharacterGenerate"
          >
            <AppIcon name="sparkles" :size="14" />
            <text>{{ settings.wallpaperCheerGenerating ? '正在按此角色生成…' : '✨ 按此角色重新生成' }}</text>
          </button>
        </view>
      </view>

      <!-- 原地报错提示（仅在完全未配置任何云端 API Key 时提供前往配置的明确入口） -->
      <view v-if="settings.wallpaperCheerError" class="wp-cheer-error" role="alert">
        <text class="wp-cheer-error-text">{{ settings.wallpaperCheerError }}</text>
        <button
          v-if="!hasAnyCloudApiKey"
          class="wp-cheer-config-btn"
          @click="openApiConfig"
        >前往配置云端 API</button>
      </view>

      <!-- 轻量词库管理：展开台词列表 / 试播一句 / 清空词库 -->
      <view v-if="wallpaperPack" class="wp-cheer-manage-bar">
        <button
          class="wp-cheer-manage-btn"
          @click="linesExpanded = !linesExpanded"
        >
          <text>{{ linesExpanded ? '收起台词列表' : `展开台词列表（${wallpaperPack.lines.length}）` }}</text>
        </button>
        <button
          class="wp-cheer-manage-btn is-preview"
          @click="previewCheer"
        >
          <AppIcon name="sparkles" :size="13" />
          <text>试播一句</text>
        </button>
        <button
          class="wp-cheer-manage-btn is-danger"
          @click="confirmClearWallpaperCheer"
        >
          <AppIcon name="trash" :size="13" />
          <text>清空词库</text>
        </button>
      </view>

      <view v-if="wallpaperPack && linesExpanded" class="wp-cheer-lines-list">
        <view
          v-for="line in wallpaperPack.lines"
          :key="line.id"
          class="wp-cheer-line-item"
        >
          <text class="wp-cheer-scene-tag">{{ sceneLabelOf(line.scene) }}</text>
          <text class="wp-cheer-line-text">{{ line.text }}</text>
          <button
            class="wp-cheer-line-del"
            aria-label="删除这条专属应援台词"
            @click="removeSingleLine(line.id)"
          >
            <AppIcon name="close" :size="12" />
          </button>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import { useLabStore } from '@/stores/lab';
import { useSettingsStore } from '@/stores/settings';
import { isValidApiKey } from '@/utils/ai';
import {
  WALLPAPER_CHEER_SCENE_LABELS,
  formatWallpaperFocusPosition,
  pickCheerMessage,
  type CheerEvent,
  type CheerMessage,
  type WallpaperCheerScene
} from '@/utils/cheer';
import { playTapFeedback } from '@/utils/feedback';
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
  'preview-cheer': [message: CheerMessage];
  'open-ai-setup': [];
}>();

const settings = useSettingsStore();
const lab = useLabStore();
const linesExpanded = ref(false);
const manualEditorOpen = ref(false);
const manualCharacterInput = ref('');
const cheerDemoIndex = ref(0);
const lastCheerPreviewText = ref('');

const CHEER_DEMO_EVENTS: ReadonlyArray<CheerEvent> = [
  { kind: 'combo', combo: 10 },
  { kind: 'record' },
  { kind: 'nemesis', word: 'ambiguous' },
  { kind: 'stumble', word: 'ubiquitous' },
  { kind: 'streak', streak: 7 }
];

const wallpaperPack = computed(() => settings.wallpaperCheer);
const currentWpMeta = computed(() => settings.currentWallpaperMeta);
const totalCachedCount = computed(() => settings.cachedWallpaperCheerCount);
const otherCachedCount = computed(() => {
  const total = totalCachedCount.value;
  return wallpaperPack.value ? Math.max(0, total - 1) : total;
});

const isLandscapeRejected = computed(() => {
  const id = currentWpMeta.value?.id;
  return Boolean(settings.background && id && settings.wallpaperCheerLandscapeRejectedId === id);
});

/** 顶部「当前背景」大预览图露脸焦点（仅作用于预览图，不改变全屏壁纸铺满居中） */
const currentPreviewFocusPosition = computed(() =>
  formatWallpaperFocusPosition(wallpaperPack.value?.faceFocus)
);

/** 历史壁纸缩略图露脸焦点（缺省回退 50% 50%） */
function wallpaperFocusPosition(wallpaperId: string): string {
  return formatWallpaperFocusPosition(settings.wallpaperCheerMap[wallpaperId]?.faceFocus);
}

watch(
  () => currentWpMeta.value?.id,
  () => {
    linesExpanded.value = false;
    manualEditorOpen.value = false;
    manualCharacterInput.value = wallpaperPack.value?.manualCharacterName || '';
  }
);

/** 当前已选用自定义壁纸，且这张壁纸尚未生成专属应援词库 */
const needsFreshVision = computed(() => {
  if (!settings.background) return false;
  return !wallpaperPack.value;
});

const hasAnyCloudApiKey = computed(() => {
  if (isValidApiKey(lab.ai.apiKey).ok) return true;
  return lab.cloudProfiles.some((profile) => isValidApiKey(profile.apiKey).ok);
});

const wallpaperPackSummary = computed(() => {
  if (!settings.background) {
    return totalCachedCount.value > 0
      ? `当前为默认渐变背景；本机已为 ${totalCachedCount.value} 张历史壁纸保留独立专属词库，切换回对应壁纸即可自动跟随。`
      : '在上方导入或选择一张人物/角色壁纸后，即可 1 次识图定制画中人物专属口吻应援词。';
  }
  if (!wallpaperPack.value) {
    return otherCachedCount.value > 0
      ? `当前壁纸尚未定制专属词库（其余 ${otherCachedCount.value} 张历史壁纸的词库已独立保留，切换自动跟随）；点击下方按钮仅发起 1 次识图即可为这张壁纸定制并自动摆正预览图露脸。`
      : '点击下方按钮仅发起 1 次多模态识图，识别画中人物生成 15～20 条专属应援台词并自动摆正预览图露脸，平时 0 Token 轮播。';
  }
  return '已独立绑定当前壁纸并缓存至本机纯文本词库，切换历史壁纸自动跟随、平时 0 Token 轮播。';
});

const visionButtonText = computed(() => {
  if (settings.wallpaperCheerGenerating) {
    return '正在识图识别画中人物并定制台词…';
  }
  if (!wallpaperPack.value) {
    return '✨ 立即识图定制当前壁纸专属应援词';
  }
  return '✨ 重新识图生成当前壁纸专属应援词';
});

const storageText = computed(() => {
  void settings.wallpapers.length;
  const { chars } = wallpaperUsage();
  return `已用约 ${formatStorage(chars)} / 配额约 ${formatStorage(STORAGE_QUOTA_CHARS)}`;
});

function sceneLabelOf(scene?: WallpaperCheerScene): string {
  return WALLPAPER_CHEER_SCENE_LABELS[scene ?? 'general'] ?? '通用';
}

function openManualEditor() {
  if (settings.haptic) void playTapFeedback();
  if (!manualCharacterInput.value.trim()) {
    manualCharacterInput.value = wallpaperPack.value?.manualCharacterName || '';
  }
  manualEditorOpen.value = true;
}

function closeManualEditor() {
  manualEditorOpen.value = false;
}

function toggleManualEditor() {
  if (manualEditorOpen.value) {
    closeManualEditor();
    return;
  }
  openManualEditor();
}

async function triggerVisionGenerate() {
  if (!settings.background) {
    uni.showToast({ title: '请先在上方导入或选择一张壁纸', icon: 'none', duration: 1800 });
    return;
  }
  if (settings.haptic) void playTapFeedback();
  const res = await settings.generateWallpaperCheerFromCurrent();
  if (res.ok) {
    manualEditorOpen.value = false;
    uni.showToast({
      title: `已生成「${res.personaName || '壁纸搭子'}」${res.count ?? 0} 条专属应援词`,
      icon: 'none',
      duration: 2000
    });
    previewCheer();
  } else if (res.rejectedAsLandscape) {
    uni.showToast({ title: '风景壁纸不支持这个功能', icon: 'none', duration: 2000 });
  } else if (res.error) {
    uni.showToast({ title: res.error.slice(0, 32), icon: 'none', duration: 2200 });
  }
}

async function triggerManualCharacterGenerate() {
  const name = manualCharacterInput.value.trim();
  if (!settings.background) {
    uni.showToast({ title: '请先在上方导入或选择一张壁纸', icon: 'none', duration: 1800 });
    return;
  }
  if (!name) {
    uni.showToast({ title: '请先输入角色名', icon: 'none', duration: 1500 });
    return;
  }
  if (settings.haptic) void playTapFeedback();
  const res = await settings.generateWallpaperCheerFromCurrent({ manualCharacterName: name });
  if (res.ok) {
    manualEditorOpen.value = false;
    uni.showToast({
      title: `已按「${res.personaName || name}」生成 ${res.count ?? 0} 条专属应援词`,
      icon: 'none',
      duration: 2000
    });
    previewCheer();
  } else if (res.error) {
    uni.showToast({ title: res.error.slice(0, 32), icon: 'none', duration: 2200 });
  }
}

function openApiConfig() {
  if (settings.haptic) void playTapFeedback();
  emit('open-ai-setup');
}

function removeSingleLine(lineId: string) {
  settings.removeWallpaperCheerLine(lineId);
  if (settings.haptic) void playTapFeedback();
  uni.showToast({ title: '已删除该条台词', icon: 'none', duration: 1000 });
}

function confirmClearWallpaperCheer() {
  uni.showModal({
    title: '清空当前壁纸专属词库',
    content: '仅清空当前壁纸的专属应援词库，不影响壁纸本身与其他历史壁纸已缓存的词库。确认清空吗？',
    confirmText: '清空',
    cancelText: '取消',
    success: (res) => {
      if (!res.confirm) return;
      settings.clearWallpaperCheer();
      linesExpanded.value = false;
      manualEditorOpen.value = false;
      uni.showToast({ title: '已清空当前壁纸词库', icon: 'none', duration: 1200 });
    }
  });
}

function previewCheer() {
  if (!wallpaperPack.value) return;
  const event = CHEER_DEMO_EVENTS[cheerDemoIndex.value % CHEER_DEMO_EVENTS.length];
  cheerDemoIndex.value += 1;
  const msg = pickCheerMessage(
    event,
    {
      cheerEnabled: true,
      wallpaperCheer: wallpaperPack.value
    },
    lastCheerPreviewText.value
  );
  if (msg) {
    lastCheerPreviewText.value = msg.text;
    emit('preview-cheer', msg);
    if (settings.haptic) void playTapFeedback();
  }
}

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
.preview-img { width: 100%; height: 100%; display: block; object-fit: cover; }
.preview.is-empty { display: flex; align-items: center; justify-content: center; border-style: dashed; }
.preview-empty { display: flex; flex-direction: column; align-items: center; gap: 14rpx; color: var(--text-secondary); font-size: 22rpx; }
.preview-tag { position: absolute; right: 16rpx; bottom: 16rpx; padding: 6rpx 16rpx; border-radius: 30rpx; background: rgba(12, 18, 28, .55); color: #fff; font-size: 19rpx; }
.action-row { display: flex; gap: 16rpx; margin-top: 22rpx; }
.action-row .primary-button { flex: 1; display: flex; align-items: center; justify-content: center; gap: 10rpx; margin: 0; }
.action-row .secondary-button { flex: 0 0 190rpx; margin: 0; }
.history-head { display: flex; align-items: center; justify-content: space-between; gap: 16rpx; margin-top: 28rpx; }
.history-title { color: var(--text); font-size: 25rpx; font-weight: 700; }
.history-count { color: var(--text-secondary); font-size: 20rpx; }
.wallpaper-scroll { width: 100%; margin-top: 14rpx; white-space: nowrap; }
.wallpaper-list { display: inline-flex; gap: 14rpx; padding: 4rpx 4rpx 14rpx; }
.wallpaper-item { position: relative; flex: 0 0 auto; width: 218rpx; height: 142rpx; overflow: hidden; border: 3rpx solid transparent; border-radius: 18rpx; background: var(--surface-soft); box-shadow: 0 6rpx 16rpx var(--shadow-dark); transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), border-color 160ms ease; }
.wallpaper-item:active { transform: scale(.96); }
.wallpaper-item.active { border-color: var(--accent-ink); box-shadow: 0 0 0 3rpx var(--glow), 0 6rpx 16rpx var(--shadow-dark); }
.wallpaper-thumb { width: 100%; height: 100%; display: block; object-fit: cover; }
.wallpaper-shade { position: absolute; inset: 45% 0 0; pointer-events: none; background: linear-gradient(transparent, rgba(7, 12, 22, .68)); }
.wallpaper-name { position: absolute; left: 12rpx; bottom: 10rpx; color: #fff; font-size: 19rpx; font-weight: 650; text-shadow: 0 1rpx 3rpx rgba(0, 0, 0, .5); }
.wallpaper-current { position: absolute; left: 10rpx; top: 10rpx; padding: 4rpx 10rpx; border-radius: 999rpx; background: var(--accent); color: var(--accent-contrast); font-size: 16rpx; }
.wallpaper-delete { position: absolute; right: 8rpx; top: 8rpx; display: flex; align-items: center; justify-content: center; width: 38rpx; height: 38rpx; margin: 0; padding: 0; border: 0; border-radius: 50%; background: rgba(8, 13, 23, .62); color: #fff; line-height: 1; transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1); }
.wallpaper-delete::after { border: 0; }
.wallpaper-delete:active { transform: scale(.94); }
.wallpaper-default { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10rpx; border-style: dashed; border-color: var(--line); background: radial-gradient(circle at 25% 20%, var(--orb-1), transparent 60%), linear-gradient(145deg, var(--bg), var(--bg-deep)); color: var(--text-secondary); font-size: 20rpx; }
.wallpaper-default.active { border-color: var(--accent-ink); color: var(--accent-ink); }
.storage-row { display: flex; align-items: center; justify-content: space-between; gap: 12rpx; margin-top: 16rpx; padding: 12rpx 18rpx; border-radius: 16rpx; background: var(--surface-soft); }
.storage-text { flex: 1; min-width: 0; color: var(--text-secondary); font-size: 20rpx; line-height: 1.4; }
.storage-action { flex: none; margin: 0; padding: 8rpx 18rpx; border: 1rpx solid var(--line); border-radius: 999rpx; background: transparent; color: var(--accent-ink); font-size: 20rpx; font-weight: 700; line-height: 1.4; transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1); }
.storage-action::after { border: 0; }
.storage-action:active { transform: scale(.95); }
.hint { margin-top: 18rpx; color: var(--text-secondary); font-size: 21rpx; line-height: 1.6; }

/* ── 壁纸专属应援库（直挂自定义背景卡片正下方） ── */
.wp-cheer-card {
  margin-top: 20rpx;
  display: flex;
  flex-direction: column;
  gap: 16rpx;
}
.wp-cheer-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12rpx;
}
.wp-cheer-head-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 8rpx;
}
.wp-cheer-title-row {
  display: flex;
  align-items: center;
  gap: 10rpx;
  flex-wrap: wrap;
}
.wp-cheer-title {
  color: var(--text);
  font-size: 28rpx;
  font-weight: 740;
}
.wp-cheer-zero-tag {
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  background: rgba(22, 136, 95, 0.14);
  color: var(--success);
  font-size: 18rpx;
  font-weight: 720;
}
.wp-cheer-sub {
  color: var(--text-secondary);
  font-size: 21rpx;
  line-height: 1.5;
}

.wp-cheer-persona-card {
  padding: 14rpx 16rpx;
  border-radius: 16rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.24);
  background: rgba(var(--accent-rgb), 0.08);
  display: flex;
  flex-direction: column;
  gap: 6rpx;
}
.wp-cheer-persona-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8rpx;
}
.wp-cheer-persona-pill {
  padding: 3rpx 12rpx;
  border-radius: 999rpx;
  background: var(--accent-gradient);
  color: var(--accent-contrast);
  font-size: 20rpx;
  font-weight: 740;
}
.wp-cheer-count-pill {
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text-secondary);
  font-size: 19rpx;
  font-weight: 660;
}
.wp-cheer-manual-pill {
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-2-rgb), 0.36);
  background: rgba(var(--accent-2-rgb), 0.14);
  color: var(--accent-ink);
  font-size: 18rpx;
  font-weight: 700;
}
.wp-cheer-cache-pill {
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.30);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-ink);
  font-size: 18rpx;
  font-weight: 700;
}
.wp-cheer-tone {
  color: var(--text-secondary);
  font-size: 20rpx;
  line-height: 1.45;
}

.wp-cheer-landscape {
  padding: 16rpx 18rpx;
  border-radius: 16rpx;
  border: 1rpx solid rgba(183, 120, 34, 0.32);
  background: rgba(183, 120, 34, 0.09);
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8rpx;
}
.wp-cheer-landscape-title {
  color: var(--warning);
  font-size: 23rpx;
  font-weight: 760;
  line-height: 1.35;
}
.wp-cheer-landscape-copy {
  color: var(--text-secondary);
  font-size: 20rpx;
  line-height: 1.5;
}
.wp-cheer-landscape-link {
  display: inline-flex;
  align-items: center;
  margin: 4rpx 0 0;
  padding: 6rpx 14rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.34);
  background: var(--surface);
  color: var(--accent-ink);
  font-size: 20rpx;
  font-weight: 700;
  line-height: 1.25;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.14s ease;
}
.wp-cheer-landscape-link::after { border: 0; }
.wp-cheer-landscape-link:active { transform: scale(.95); }
.wp-cheer-landscape-link[disabled] { opacity: 0.52; }

.wp-cheer-gen-btn {
  display: flex;
  width: 100%;
  align-items: center;
  justify-content: center;
  gap: 8rpx;
  min-height: 78rpx;
  margin: 0;
  padding: 12rpx 20rpx;
  border: 0;
  border-radius: 18rpx;
  background: var(--accent-gradient);
  color: var(--accent-contrast);
  font-size: 23rpx;
  font-weight: 730;
  line-height: 1.3;
  box-shadow: 4rpx 8rpx 18rpx var(--glow);
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.14s ease;
}
.wp-cheer-gen-btn::after { border: 0; }
.wp-cheer-gen-btn:active { transform: scale(.96); }
.wp-cheer-gen-btn[disabled] { opacity: 0.62; }
.wp-cheer-gen-btn.is-secondary {
  border: 1rpx solid rgba(var(--accent-rgb), 0.34);
  background: var(--surface-soft);
  color: var(--accent-ink);
  box-shadow: none;
}
.wp-cheer-gen-text {
  line-height: 1.3;
}

.wp-cheer-manual-trigger-row {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  margin-top: -4rpx;
}
.wp-cheer-manual-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6rpx;
  margin: 0;
  padding: 7rpx 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 20rpx;
  font-weight: 680;
  line-height: 1.25;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), border-color 160ms ease, color 160ms ease;
}
.wp-cheer-manual-toggle::after { border: 0; }
.wp-cheer-manual-toggle:active { transform: scale(.95); }
.wp-cheer-manual-toggle.is-open {
  border-color: rgba(var(--accent-rgb), 0.38);
  color: var(--accent-ink);
}
.wp-cheer-manual-toggle[disabled] { opacity: 0.52; }

.wp-cheer-manual-box {
  padding: 16rpx;
  border-radius: 16rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.28);
  background: var(--surface-soft);
  display: flex;
  flex-direction: column;
  gap: 12rpx;
}
.wp-cheer-manual-head {
  display: flex;
  flex-direction: column;
  gap: 4rpx;
}
.wp-cheer-manual-label {
  color: var(--text);
  font-size: 22rpx;
  font-weight: 720;
}
.wp-cheer-manual-tip {
  color: var(--text-secondary);
  font-size: 19rpx;
  line-height: 1.45;
}
.wp-cheer-manual-input {
  width: 100%;
  min-height: 74rpx;
  padding: 12rpx 18rpx;
  border-radius: 14rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text);
  font-size: 22rpx;
  line-height: 1.4;
}
.wp-cheer-manual-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10rpx;
}
.wp-cheer-manual-cancel {
  margin: 0;
  padding: 10rpx 20rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: transparent;
  color: var(--text-secondary);
  font-size: 21rpx;
  font-weight: 660;
  line-height: 1.25;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.14s ease;
}
.wp-cheer-manual-cancel::after { border: 0; }
.wp-cheer-manual-cancel:active { transform: scale(.95); }
.wp-cheer-manual-cancel[disabled] { opacity: 0.5; }
.wp-cheer-manual-submit {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6rpx;
  margin: 0;
  padding: 10rpx 22rpx;
  border: 0;
  border-radius: 999rpx;
  background: var(--accent-gradient);
  color: var(--accent-contrast);
  font-size: 21rpx;
  font-weight: 730;
  line-height: 1.25;
  box-shadow: 0 6rpx 16rpx var(--glow);
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.14s ease;
}
.wp-cheer-manual-submit::after { border: 0; }
.wp-cheer-manual-submit:active { transform: scale(.95); }
.wp-cheer-manual-submit[disabled] { opacity: 0.52; box-shadow: none; }

.wp-cheer-error {
  padding: 14rpx 16rpx;
  border-radius: 16rpx;
  border: 1rpx solid rgba(215, 76, 100, 0.34);
  background: rgba(215, 76, 100, 0.10);
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 10rpx;
}
.wp-cheer-error-text {
  color: var(--danger);
  font-size: 21rpx;
  line-height: 1.5;
}
.wp-cheer-config-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin: 0;
  padding: 8rpx 18rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.40);
  background: var(--surface);
  color: var(--accent-ink);
  font-size: 20rpx;
  font-weight: 720;
  line-height: 1.25;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.wp-cheer-config-btn::after { border: 0; }
.wp-cheer-config-btn:active { transform: scale(.95); }

.wp-cheer-manage-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10rpx;
}
.wp-cheer-manage-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6rpx;
  margin: 0;
  padding: 9rpx 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--accent-ink);
  font-size: 20rpx;
  font-weight: 680;
  line-height: 1.2;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.wp-cheer-manage-btn::after { border: 0; }
.wp-cheer-manage-btn:active { transform: scale(.95); }
.wp-cheer-manage-btn.is-preview {
  border-color: rgba(var(--accent-rgb), 0.36);
  background: rgba(var(--accent-rgb), 0.10);
}
.wp-cheer-manage-btn.is-danger {
  margin-left: auto;
  border-color: rgba(215, 76, 100, 0.34);
  color: var(--danger);
}

.wp-cheer-lines-list {
  display: flex;
  flex-direction: column;
  gap: 8rpx;
  max-height: 420rpx;
  overflow-y: auto;
  overscroll-behavior-y: contain;
  -webkit-overflow-scrolling: touch;
}
.wp-cheer-line-item {
  flex: 0 0 auto;
  display: flex;
  align-items: flex-start;
  gap: 10rpx;
  padding: 10rpx 12rpx;
  border-radius: 14rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
}
.wp-cheer-scene-tag {
  flex: 0 0 auto;
  margin-top: 2rpx;
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
  font-size: 18rpx;
  font-weight: 700;
}
.wp-cheer-line-text {
  flex: 1;
  min-width: 0;
  color: var(--text);
  font-size: 21rpx;
  line-height: 1.48;
  word-break: break-word;
}
.wp-cheer-line-del {
  flex: 0 0 auto;
  width: 38rpx;
  height: 38rpx;
  margin: 0;
  padding: 0;
  border-radius: 12rpx;
  border: 1rpx solid var(--line);
  background: transparent;
  color: var(--text-secondary);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.wp-cheer-line-del::after { border: 0; }
.wp-cheer-line-del:active { transform: scale(.94); color: var(--danger); }

@media (prefers-reduced-motion: reduce) {
  .wp-cheer-gen-btn,
  .wp-cheer-config-btn,
  .wp-cheer-manage-btn,
  .wp-cheer-line-del,
  .wp-cheer-landscape-link,
  .wp-cheer-manual-toggle,
  .wp-cheer-manual-cancel,
  .wp-cheer-manual-submit {
    transition: none;
  }
}
</style>

<style>
html.is-wide .settings-wallpaper-block { break-inside: avoid; page-break-inside: avoid; }
html[data-theme="dark"] .settings-wallpaper-block .wp-cheer-zero-tag,
html.has-photo.photo-dark .settings-wallpaper-block .wp-cheer-zero-tag {
  background: rgba(101, 216, 173, 0.18);
  color: #65d8ad;
}
html[data-theme="dark"] .settings-wallpaper-block .wp-cheer-error,
html.has-photo.photo-dark .settings-wallpaper-block .wp-cheer-error {
  background: rgba(255, 130, 149, 0.14);
  border-color: rgba(255, 130, 149, 0.36);
}
html[data-theme="dark"] .settings-wallpaper-block .wp-cheer-landscape,
html.has-photo.photo-dark .settings-wallpaper-block .wp-cheer-landscape {
  background: rgba(239, 189, 107, 0.14);
  border-color: rgba(239, 189, 107, 0.38);
}
html[data-theme="dark"] .settings-wallpaper-block .wp-cheer-cache-pill,
html.has-photo.photo-dark .settings-wallpaper-block .wp-cheer-cache-pill,
html[data-theme="dark"] .settings-wallpaper-block .wp-cheer-manual-pill,
html.has-photo.photo-dark .settings-wallpaper-block .wp-cheer-manual-pill {
  background: rgba(var(--accent-rgb), 0.22);
  border-color: rgba(var(--accent-rgb), 0.42);
  color: var(--accent-ink);
}
html[data-theme="dark"] .settings-wallpaper-block .wp-cheer-manual-input,
html.has-photo.photo-dark .settings-wallpaper-block .wp-cheer-manual-input {
  background: rgba(14, 22, 34, 0.62);
  border-color: rgba(190, 214, 245, 0.24);
  color: var(--text);
}
html.glass-off .settings-wallpaper-block .wp-cheer-persona-card,
html.glass-off .settings-wallpaper-block .wp-cheer-line-item,
html.glass-off .settings-wallpaper-block .wp-cheer-manage-btn,
html.glass-off .settings-wallpaper-block .wp-cheer-manual-box,
html.glass-off .settings-wallpaper-block .wp-cheer-manual-toggle {
  background: var(--surface);
}
html.glass-off .settings-wallpaper-block .wp-cheer-manual-input {
  background: var(--surface-soft);
}
</style>
