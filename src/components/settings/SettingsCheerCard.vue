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

      <!-- 壁纸人物识图专属应援库（1 次识图、平时 0 耗费本地轮播） -->
      <view class="wp-cheer-panel">
        <view class="wp-cheer-head">
          <view class="wp-cheer-head-meta">
            <view class="wp-cheer-title-row">
              <text class="wp-cheer-title">壁纸专属应援库</text>
              <text class="wp-cheer-zero-tag">0 耗费轮播</text>
            </view>
            <text class="wp-cheer-sub">
              {{ wallpaperPackSummary }}
            </text>
          </view>
          <button
            v-if="!settings.background"
            class="wp-cheer-link-btn"
            @click="emit('go-wallpaper')"
          >去选壁纸</button>
        </view>

        <!-- 已生成的角色标签与壁纸匹配状态 -->
        <view v-if="wallpaperPack" class="wp-cheer-persona-card">
          <view class="wp-cheer-persona-row">
            <text class="wp-cheer-persona-pill">✦ {{ wallpaperPack.personaName }}</text>
            <text class="wp-cheer-count-pill">{{ wallpaperPack.lines.length }} 条专属台词</text>
            <text
              v-if="isWallpaperMismatched"
              class="wp-cheer-mismatch-pill"
            >壁纸已更换</text>
          </view>
          <text v-if="wallpaperPack.personaTone" class="wp-cheer-tone">{{ wallpaperPack.personaTone }}</text>
        </view>

        <!-- 手动触发识图按钮（严禁静默自动调用，仅点击发起 1 次多模态识图） -->
        <button
          class="wp-cheer-gen-btn"
          :disabled="settings.wallpaperCheerGenerating"
          @click="triggerVisionGenerate"
        >
          <AppIcon name="sparkles" :size="16" />
          <text>
            {{ settings.wallpaperCheerGenerating
              ? '正在识图识别画中人物并定制台词…'
              : (wallpaperPack ? '✨ 重新识图生成当前壁纸专属应援词' : '✨ 识图生成当前壁纸专属应援词') }}
          </text>
        </button>

        <!-- 识图失败友好提示（保留旧词库不覆盖） -->
        <view v-if="settings.wallpaperCheerError" class="wp-cheer-error" role="alert">
          <text class="wp-cheer-error-text">{{ settings.wallpaperCheerError }}</text>
        </view>

        <!-- 应援来源切换：壁纸专属优先 / 混合轮播 / 仅默认应援 -->
        <view class="wp-cheer-source-wrap">
          <text class="wp-cheer-source-label">应援来源</text>
          <view class="wp-cheer-source-row" role="radiogroup" aria-label="应援来源切换">
            <button
              v-for="opt in CHEER_SOURCE_OPTIONS"
              :key="opt.value"
              class="wp-cheer-source-pill"
              :class="{ active: settings.cheerSourceMode === opt.value }"
              role="radio"
              :aria-checked="settings.cheerSourceMode === opt.value"
              @click="pickCheerSource(opt.value)"
            >
              <text class="wp-cheer-source-text">{{ opt.label }}</text>
            </button>
          </view>
          <text class="wp-cheer-source-desc">{{ activeSourceDesc }}</text>
        </view>

        <!-- 台词列表展开预览与单条删除 / 清空 -->
        <view v-if="wallpaperPack" class="wp-cheer-manage-bar">
          <button
            class="wp-cheer-manage-btn"
            @click="linesExpanded = !linesExpanded"
          >
            <text>{{ linesExpanded ? '收起台词列表' : `展开台词列表（${wallpaperPack.lines.length}）` }}</text>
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

      <!-- 默认/兜底应援风格 -->
      <view class="cheer-sub-label">默认应援风格</view>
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
          <text>{{ wallpaperPack && settings.cheerSourceMode !== 'default_only' ? '试播一句（含壁纸专属口吻）' : '试播一句' }}</text>
        </button>
      </view>

      <view class="hint">
        {{ settings.cheerEnabled
          ? '已开启应援彩蛋，气泡固定在顶部且不阻挡点击。壁纸专属台词仅在本地纯文本缓存，平时轮播 0 Token 耗费。'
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
  CHEER_SOURCE_OPTIONS,
  CHEER_STYLE_OPTIONS,
  WALLPAPER_CHEER_SCENE_LABELS,
  pickCheerMessage,
  type CheerCustomLines,
  type CheerEvent,
  type CheerMessage,
  type CheerSourceMode,
  type CheerStyle,
  type WallpaperCheerScene
} from '@/utils/cheer';
import { playTapFeedback } from '@/utils/feedback';

const emit = defineEmits<{
  'preview-cheer': [message: CheerMessage];
  'go-wallpaper': [];
}>();

const settings = useSettingsStore();
const cheerDraft = ref<CheerCustomLines>({ ...settings.cheerCustom });
const cheerDemoIndex = ref(0);
const lastCheerPreviewText = ref('');
const linesExpanded = ref(false);

watch(
  () => settings.cheerCustom,
  (val) => {
    cheerDraft.value = { ...val };
  },
  { deep: true }
);

const wallpaperPack = computed(() => settings.wallpaperCheer);
const currentWpMeta = computed(() => settings.currentWallpaperMeta);

const isWallpaperMismatched = computed(() => {
  if (!wallpaperPack.value || !currentWpMeta.value) return false;
  return wallpaperPack.value.wallpaperId !== currentWpMeta.value.id;
});

const wallpaperPackSummary = computed(() => {
  if (wallpaperPack.value) {
    if (isWallpaperMismatched.value) {
      return '检测到当前壁纸与缓存词库不同，可点下方重新识图更新，或继续沿用现有台词。';
    }
    return '已绑定当前壁纸并缓存至本机纯文本词库，平时刷词与打卡轮播零延迟、0 Token。';
  }
  if (!settings.background) {
    return '先在「外观 → 自定义背景」设置一张喜欢的壁纸，即可 1 次识图定制专属口吻应援词。';
  }
  return '点击下方按钮仅发起 1 次多模态识图，识别画中人物/意境生成 15～20 条专属应援台词。';
});

const activeSourceDesc = computed(
  () => CHEER_SOURCE_OPTIONS.find((item) => item.value === settings.cheerSourceMode)?.desc ?? ''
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

function sceneLabelOf(scene?: WallpaperCheerScene): string {
  return WALLPAPER_CHEER_SCENE_LABELS[scene ?? 'general'] ?? '通用';
}

function toggleCheerEnabled() {
  settings.setCheerEnabled(!settings.cheerEnabled);
  if (settings.haptic) void playTapFeedback();
}

function pickCheerStyle(style: CheerStyle) {
  if (settings.cheerStyle === style) return;
  settings.setCheerStyle(style);
  void playTapFeedback();
}

function pickCheerSource(mode: CheerSourceMode) {
  if (settings.cheerSourceMode === mode) return;
  settings.setCheerSourceMode(mode);
  void playTapFeedback();
}

async function triggerVisionGenerate() {
  if (!settings.background) {
    uni.showToast({ title: '请先在外观页导入一张壁纸', icon: 'none', duration: 1800 });
    return;
  }
  void playTapFeedback();
  const res = await settings.generateWallpaperCheerFromCurrent();
  if (res.ok) {
    linesExpanded.value = true;
    uni.showToast({
      title: `已生成「${res.personaName || '壁纸搭子'}」${res.count ?? 0} 条专属应援词`,
      icon: 'none',
      duration: 2000
    });
    previewCheer();
  } else if (res.error) {
    uni.showToast({ title: res.error.slice(0, 32), icon: 'none', duration: 2200 });
  }
}

function removeSingleLine(lineId: string) {
  settings.removeWallpaperCheerLine(lineId);
  void playTapFeedback();
  uni.showToast({ title: '已删除该条台词', icon: 'none', duration: 1000 });
}

function confirmClearWallpaperCheer() {
  uni.showModal({
    title: '清空壁纸专属应援词库',
    content: '清空后将回退到默认应援风格，不影响壁纸本身。确认清空吗？',
    confirmText: '清空',
    cancelText: '取消',
    success: (res) => {
      if (!res.confirm) return;
      settings.clearWallpaperCheer();
      linesExpanded.value = false;
      uni.showToast({ title: '已清空壁纸专属词库', icon: 'none', duration: 1200 });
    }
  });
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
      cheerCustom: customSource,
      cheerSourceMode: settings.cheerSourceMode,
      wallpaperCheer: settings.wallpaperCheer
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

.wp-cheer-panel {
  margin-top: 22rpx;
  padding: 20rpx;
  border-radius: 22rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.26);
  background: var(--surface-soft);
  display: flex;
  flex-direction: column;
  gap: 14rpx;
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
  gap: 6rpx;
}
.wp-cheer-title-row {
  display: flex;
  align-items: center;
  gap: 10rpx;
  flex-wrap: wrap;
}
.wp-cheer-title {
  color: var(--text);
  font-size: 25rpx;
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
  font-size: 20rpx;
  line-height: 1.5;
}
.wp-cheer-link-btn {
  flex: 0 0 auto;
  margin: 0;
  padding: 8rpx 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.36);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-ink);
  font-size: 20rpx;
  font-weight: 700;
  line-height: 1.25;
  transition: transform 120ms ease;
}
.wp-cheer-link-btn::after { border: 0; }
.wp-cheer-link-btn:active { transform: scale(.95); }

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
.wp-cheer-mismatch-pill {
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(183, 120, 34, 0.36);
  background: rgba(183, 120, 34, 0.12);
  color: var(--warning);
  font-size: 18rpx;
  font-weight: 700;
}
.wp-cheer-tone {
  color: var(--text-secondary);
  font-size: 20rpx;
  line-height: 1.45;
}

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
  transition: transform 120ms ease, opacity 120ms ease;
}
.wp-cheer-gen-btn::after { border: 0; }
.wp-cheer-gen-btn:active { transform: scale(.98); }
.wp-cheer-gen-btn[disabled] { opacity: 0.62; }

.wp-cheer-error {
  padding: 12rpx 16rpx;
  border-radius: 14rpx;
  border: 1rpx solid rgba(215, 76, 100, 0.34);
  background: rgba(215, 76, 100, 0.10);
}
.wp-cheer-error-text {
  color: var(--danger);
  font-size: 21rpx;
  line-height: 1.48;
}

.wp-cheer-source-wrap {
  display: flex;
  flex-direction: column;
  gap: 8rpx;
}
.wp-cheer-source-label {
  color: var(--text);
  font-size: 21rpx;
  font-weight: 700;
}
.wp-cheer-source-row {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8rpx;
}
.wp-cheer-source-pill {
  margin: 0;
  padding: 10rpx 8rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text-secondary);
  display: flex;
  align-items: center;
  justify-content: center;
  line-height: 1.25;
  transition: transform 120ms ease, opacity 120ms ease;
}
.wp-cheer-source-pill::after { border: 0; }
.wp-cheer-source-pill:active { transform: scale(.96); }
.wp-cheer-source-pill.active {
  border-color: var(--accent-ink);
  background: var(--accent-gradient-soft);
  color: var(--accent-ink);
}
.wp-cheer-source-text {
  font-size: 20rpx;
  font-weight: 700;
  white-space: nowrap;
}
.wp-cheer-source-desc {
  color: var(--text-secondary);
  font-size: 19rpx;
  line-height: 1.45;
}

.wp-cheer-manage-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10rpx;
}
.wp-cheer-manage-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6rpx;
  margin: 0;
  padding: 8rpx 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--accent-ink);
  font-size: 20rpx;
  font-weight: 680;
  line-height: 1.25;
  transition: transform 120ms ease;
}
.wp-cheer-manage-btn::after { border: 0; }
.wp-cheer-manage-btn:active { transform: scale(.96); }
.wp-cheer-manage-btn.is-danger {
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
  display: flex;
  align-items: flex-start;
  gap: 10rpx;
  padding: 10rpx 12rpx;
  border-radius: 14rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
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
  transition: transform 120ms ease;
}
.wp-cheer-line-del::after { border: 0; }
.wp-cheer-line-del:active { transform: scale(.9); color: var(--danger); }

.cheer-sub-label {
  margin-top: 22rpx;
  color: var(--text);
  font-size: 22rpx;
  font-weight: 700;
  padding: 0 4rpx;
}
.cheer-style-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12rpx; margin-top: 12rpx; }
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
  transition: transform 120ms ease, opacity 120ms ease;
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
  transition: transform 120ms ease;
}
.cheer-preview-btn::after { border: 0; }
.cheer-preview-btn:active { transform: scale(.985); }
.hint { margin-top: 18rpx; color: var(--text-secondary); font-size: 21rpx; line-height: 1.6; }

@media (prefers-reduced-motion: reduce) {
  .wp-cheer-gen-btn,
  .wp-cheer-source-pill,
  .wp-cheer-manage-btn,
  .wp-cheer-link-btn,
  .wp-cheer-line-del,
  .cheer-style-chip,
  .cheer-save-btn,
  .cheer-preview-btn {
    transition: none;
  }
}
</style>

<style>
html.is-wide .settings-cheer-block { break-inside: avoid; page-break-inside: avoid; }
html[data-theme="dark"] .settings-cheer-block .wp-cheer-zero-tag,
html.has-photo.photo-dark .settings-cheer-block .wp-cheer-zero-tag {
  background: rgba(101, 216, 173, 0.18);
  color: #65d8ad;
}
html[data-theme="dark"] .settings-cheer-block .wp-cheer-error,
html.has-photo.photo-dark .settings-cheer-block .wp-cheer-error {
  background: rgba(255, 130, 149, 0.14);
  border-color: rgba(255, 130, 149, 0.36);
}
html[data-theme="dark"] .settings-cheer-block .wp-cheer-mismatch-pill,
html.has-photo.photo-dark .settings-cheer-block .wp-cheer-mismatch-pill {
  background: rgba(239, 189, 107, 0.18);
  border-color: rgba(239, 189, 107, 0.40);
  color: #efbd6b;
}
html.glass-off .settings-cheer-block .wp-cheer-panel {
  background: var(--surface);
}
</style>
