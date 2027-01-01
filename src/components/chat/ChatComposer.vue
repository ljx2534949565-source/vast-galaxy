<template>
  <!-- ═══ 全屏模式（AiPanel：固定底栏 + 防拖拽穿透） ═══ -->
  <view
    v-if="variant === 'panel'"
    class="composer chat-composer-panel"
    @touchmove="onComposerTouchMove"
  >
    <!-- 脱离底部时在输入栏上方独立行显示「回到底部 ↓」，绝不抢焦点/关软键盘 -->
    <view v-if="showScrollBottom" class="composer-float-row">
      <button
        class="chat-scroll-bottom-btn"
        aria-label="回到底部"
        @touchstart.prevent="emit('scroll-bottom')"
        @mousedown.prevent
        @click.prevent="emit('scroll-bottom')"
      >回到底部 ↓</button>
    </view>

    <!-- 模型快捷切换弹层（位于输入栏工具区正上方，单手拇指触手可及） -->
    <view
      v-if="modelMenuOpen && modelProfiles.length > 0"
      class="composer-model-menu glass-card"
      role="menu"
      aria-label="快速切换云端模型"
    >
      <view class="composer-model-list">
        <button
          v-for="profile in modelProfiles"
          :key="profile.id"
          class="composer-model-item"
          :class="{ 'is-active': activeModelProfileId === profile.id }"
          role="menuitemradio"
          :aria-checked="activeModelProfileId === profile.id ? 'true' : 'false'"
          @click="onPickModelProfile(profile.id, profile.name)"
        >
          <view class="composer-model-copy">
            <text class="composer-model-name">{{ profile.name }}</text>
            <text class="composer-model-id">{{ profile.model }}</text>
          </view>
          <AppIcon
            v-if="activeModelProfileId === profile.id"
            class="composer-model-check"
            name="check"
            :size="15"
          />
        </button>
      </view>
    </view>

    <view class="composer-toolbar">
      <button
        v-if="modelProfiles.length > 0"
        class="web-search-pill model-switch-pill"
        :class="{ 'is-on': modelMenuOpen, 'is-open': modelMenuOpen }"
        :disabled="generating"
        :aria-expanded="modelMenuOpen ? 'true' : 'false'"
        :aria-label="`当前模型 ${resolvedModelLabel}，点击切换`"
        @click="toggleModelMenu"
      >
        <AppIcon name="cloud" :size="12" />
        <text class="model-pill-name">{{ resolvedModelLabel }}</text>
        <text
          v-if="modelProfiles.length > 1"
          class="model-pill-caret"
          :class="{ 'is-open': modelMenuOpen }"
          aria-hidden="true"
        >▾</text>
      </button>
      <button
        class="web-search-pill"
        :class="{ 'is-on': webSearchActive, 'is-unready': !webSearchConfigured }"
        :aria-pressed="webSearchActive"
        @click="emit('toggle-web-search')"
      >
        <text class="web-pill-dot" aria-hidden="true" />
        <text>🌐 联网</text>
        <text class="web-pill-state">{{ webSearchActive ? '开' : (webSearchConfigured ? '关' : '未配') }}</text>
      </button>
      <button
        v-if="showEffort"
        class="web-search-pill"
        :class="{ 'is-on': effortActive }"
        :aria-label="`切换思考强度，当前${effortLabel}`"
        @click="emit('cycle-effort')"
      >
        <text>🧠 思考</text>
        <text class="web-pill-state">{{ effortLabel }}</text>
      </button>
      <text v-if="!generating" class="composer-tool-badge" :class="{ 'is-lite': activeToolCount === 0 }">
        {{ activeToolCount === 0 ? '零工具极简' : `工具箱 ${activeToolCount}/${totalToolCount}` }}
      </text>
      <button
        v-else
        class="composer-stop-pill"
        aria-label="停止生成"
        @click="emit('stop')"
      >停止生成</button>
    </view>

    <view v-if="pendingImages.length > 0" class="composer-image-bar-wrap">
      <ChatImageBar
        :images="pendingImages"
        :disabled="generating || uploadingImage"
        @remove="(id) => emit('remove-image', id)"
        @quick-send="(text) => emit('quick-image-send', text)"
      />
    </view>

    <view v-if="imageMenuOpen" class="composer-image-menu glass-card">
      <button class="composer-image-menu-item" :disabled="uploadingImage" @click="emit('pick-images', 'camera')">
        <text>📷 拍照识图</text>
      </button>
      <button class="composer-image-menu-item" :disabled="uploadingImage" @click="emit('pick-images', 'album')">
        <text>🖼️ 相册选图</text>
      </button>
    </view>

    <view class="composer-inner glass-card">
      <button
        class="composer-img-btn"
        :class="{ 'is-has': pendingImages.length > 0, 'is-off': !visionSupported }"
        :disabled="generating || uploadingImage"
        aria-label="添加图片"
        @click="emit('click-image-btn')"
      >
        <AppIcon name="image" :size="20" />
        <text v-if="pendingImages.length > 0" class="composer-img-count">{{ pendingImages.length }}</text>
      </button>
      <textarea
        :value="modelValue"
        class="composer-input"
        :maxlength="maxLength"
        :disabled="generating"
        :focus="focused"
        auto-height
        :show-confirm-bar="false"
        :placeholder="placeholder"
        placeholder-class="composer-ph"
        confirm-type="send"
        @input="onTextInput"
        @focus="emit('update:focused', true)"
        @blur="emit('update:focused', false)"
        @confirm="emit('submit')"
      />
      <button
        v-if="generating"
        class="send is-stop"
        aria-label="停止生成"
        @click="emit('stop')"
      >
        <text class="stop-square" />
      </button>
      <button
        v-else
        class="send"
        :class="{ 'is-ready': canSend }"
        :disabled="!canSend"
        aria-label="发送"
        @click="emit('submit')"
      >
        <AppIcon name="send" :size="19" />
      </button>
    </view>

    <view v-if="hint" class="composer-hint">{{ hint }}</view>
  </view>

  <!-- ═══ 半屏模式（AiAgentOrb：内嵌抽屉底部） ═══ -->
  <view v-else class="chat-composer-orb">
    <view class="aao-compose-meta">
      <button
        class="aao-web-pill"
        :class="{ 'is-on': webSearchActive, 'is-unready': !webSearchConfigured }"
        :aria-pressed="webSearchActive"
        @click="emit('toggle-web-search')"
      >
        <text class="aao-web-dot" aria-hidden="true" />
        <text>🌐 联网搜索</text>
        <text class="aao-web-state">{{ webSearchActive ? '开' : (webSearchConfigured ? '关' : '未配') }}</text>
      </button>
      <button
        v-if="showEffort"
        class="aao-web-pill"
        :class="{ 'is-on': effortActive }"
        :aria-label="`切换思考强度，当前${effortLabel}`"
        @click="emit('cycle-effort')"
      >
        <text>🧠 思考</text>
        <text class="aao-web-state">{{ effortLabel }}</text>
      </button>
      <button
        v-if="generating"
        class="aao-stop-pill"
        aria-label="停止生成"
        @click="emit('stop')"
      >停止生成</button>
    </view>

    <ChatImageBar
      v-if="pendingImages.length > 0"
      :images="pendingImages"
      :disabled="generating || uploadingImage"
      :compact="true"
      @remove="(id) => emit('remove-image', id)"
      @quick-send="(text) => emit('quick-image-send', text)"
    />

    <view v-if="imageMenuOpen" class="aao-img-menu">
      <button class="aao-img-menu-btn" :disabled="uploadingImage" @click="emit('pick-images', 'camera')">📷 拍照</button>
      <button class="aao-img-menu-btn" :disabled="uploadingImage" @click="emit('pick-images', 'album')">🖼️ 相册选图</button>
    </view>

    <view class="aao-input-bar">
      <button
        class="aao-img-btn"
        :class="{ 'is-has': pendingImages.length > 0, 'is-off': !visionSupported }"
        :disabled="generating || uploadingImage"
        aria-label="添加图片"
        @click="emit('click-image-btn')"
      >
        <AppIcon name="image" :size="18" />
        <text v-if="pendingImages.length > 0" class="aao-img-count">{{ pendingImages.length }}</text>
      </button>
      <textarea
        :value="modelValue"
        class="aao-input"
        :focus="focused"
        :maxlength="maxLength"
        :auto-height="true"
        confirm-type="send"
        :placeholder="placeholder"
        aria-label="向 AI 助教提问"
        @input="onTextInput"
        @focus="emit('update:focused', true)"
        @blur="emit('update:focused', false)"
        @confirm="emit('submit')"
      />
      <button
        v-if="generating"
        class="aao-send-btn is-stop"
        aria-label="停止生成"
        @click="emit('stop')"
      >
        <text class="aao-stop-square" />
      </button>
      <button
        v-else
        class="aao-send-btn"
        :disabled="!canSend"
        aria-label="发送消息"
        @click="emit('submit')"
      >
        <AppIcon name="send" :size="17" />
      </button>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import ChatImageBar from '@/components/ChatImageBar.vue';
import type { ChatImageRef } from '@/utils/chatContracts';

export interface ComposerModelProfile {
  id: string;
  name: string;
  model: string;
}

const props = withDefaults(
  defineProps<{
    modelValue: string;
    variant?: 'panel' | 'orb';
    focused?: boolean;
    generating?: boolean;
    canSend?: boolean;
    maxLength?: number;
    placeholder?: string;
    hint?: string;
    showScrollBottom?: boolean;
    modelProfiles?: ComposerModelProfile[];
    activeModelProfileId?: string;
    activeModelLabel?: string;
    modelMenuOpen?: boolean;
    webSearchActive?: boolean;
    webSearchConfigured?: boolean;
    showEffort?: boolean;
    effortActive?: boolean;
    effortLabel?: string;
    activeToolCount?: number;
    totalToolCount?: number;
    pendingImages?: ChatImageRef[];
    imageMenuOpen?: boolean;
    uploadingImage?: boolean;
    visionSupported?: boolean;
  }>(),
  {
    variant: 'panel',
    focused: false,
    generating: false,
    canSend: false,
    maxLength: 800,
    placeholder: '问词、问句子，或贴图拍题…',
    hint: '',
    showScrollBottom: false,
    modelProfiles: () => [],
    activeModelProfileId: '',
    activeModelLabel: '',
    modelMenuOpen: false,
    webSearchActive: false,
    webSearchConfigured: false,
    showEffort: false,
    effortActive: false,
    effortLabel: '自动',
    activeToolCount: 0,
    totalToolCount: 0,
    pendingImages: () => [],
    imageMenuOpen: false,
    uploadingImage: false,
    visionSupported: false
  }
);

const emit = defineEmits<{
  'update:modelValue': [value: string];
  'update:focused': [value: boolean];
  'update:modelMenuOpen': [value: boolean];
  submit: [];
  stop: [];
  'scroll-bottom': [];
  'select-model-profile': [profileId: string, name: string];
  'toggle-web-search': [];
  'cycle-effort': [];
  'click-image-btn': [];
  'pick-images': [mode: 'camera' | 'album'];
  'remove-image': [imageId: string];
  'quick-image-send': [promptText: string];
}>();

const resolvedModelLabel = computed(() => {
  if (props.activeModelLabel) return props.activeModelLabel;
  const hit = props.modelProfiles.find((p) => p.id === props.activeModelProfileId) ?? props.modelProfiles[0];
  return hit?.name || hit?.model || '云端模型';
});

function toggleModelMenu() {
  if (props.generating || props.modelProfiles.length === 0) return;
  emit('update:modelMenuOpen', !props.modelMenuOpen);
}

function onPickModelProfile(profileId: string, name: string) {
  emit('update:modelMenuOpen', false);
  emit('select-model-profile', profileId, name);
}

function onTextInput(ev: { detail?: { value?: string }; target?: { value?: string } | null }) {
  const next = ev.detail?.value ?? ev.target?.value ?? '';
  emit('update:modelValue', String(next));
}

/**
 * 阻止手指在全屏底部输入栏外壳上下拖动时触发安卓 WebView 外层视口平移，
 * 杜绝软键盘展开态下输入框被划飞至屏幕顶部。
 */
function onComposerTouchMove(event: TouchEvent) {
  if (typeof document === 'undefined') return;
  if (!document.documentElement.classList.contains('keyboard-open')) return;
  const target = event.target as HTMLElement | null;
  if (target && (target.tagName === 'TEXTAREA' || target.closest?.('.composer-input'))) {
    const ta = (target.tagName === 'TEXTAREA' ? target : target.closest('textarea')) as HTMLTextAreaElement | null;
    if (ta && ta.scrollHeight > ta.clientHeight + 2) return;
  }
  const modelList = target?.closest?.('.composer-model-list') as HTMLElement | null;
  if (modelList && modelList.scrollHeight > modelList.clientHeight + 2) return;
  if (event.cancelable) event.preventDefault();
}
</script>

<style scoped>
/* ═══ 全屏输入栏（panel） ═══ */
.composer {
  position: fixed;
  left: 0;
  right: 0;
  bottom: calc(152rpx + max(var(--inset-bottom, 0px), env(safe-area-inset-bottom, 0px)));
  transition: bottom 180ms ease;
  z-index: 55;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 0 28rpx;
  pointer-events: none;
}
.composer-float-row {
  width: 100%;
  max-width: 820px;
  display: flex;
  justify-content: flex-end;
  margin-bottom: 10rpx;
  pointer-events: none;
}
.chat-scroll-bottom-btn {
  pointer-events: auto;
  margin: 0;
  padding: 10rpx 22rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.44);
  background: var(--surface-strong);
  color: var(--accent-ink);
  font-size: 20rpx;
  font-weight: 740;
  line-height: 1.25;
  box-shadow: 0 10rpx 26rpx -10rpx var(--shadow-dark);
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.14s ease;
}
.chat-scroll-bottom-btn::after { border: 0; }
.chat-scroll-bottom-btn:active { transform: scale(0.95); }

.composer-model-menu {
  pointer-events: auto;
  width: 100%;
  max-width: 820px;
  margin-bottom: 10rpx;
  padding: 10rpx;
  border-radius: 22rpx;
}
.composer-model-list {
  display: flex;
  flex-direction: column;
  gap: 6rpx;
  max-height: 360rpx;
  overflow-y: auto;
  overscroll-behavior-y: contain;
  -webkit-overflow-scrolling: touch;
  touch-action: pan-y;
}
.composer-model-item {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
  margin: 0;
  padding: 12rpx 16rpx;
  border-radius: 16rpx;
  border: 1rpx solid transparent;
  background: var(--surface-soft);
  color: var(--text);
  text-align: left;
  line-height: 1.3;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.composer-model-item::after { border: 0; }
.composer-model-item:active { transform: scale(0.985); }
.composer-model-item.is-active {
  border-color: rgba(var(--accent-rgb), 0.50);
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
}
.composer-model-copy {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3rpx;
}
.composer-model-name {
  font-size: 22rpx;
  font-weight: 740;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.composer-model-id {
  font-size: 18rpx;
  color: var(--text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.composer-model-check {
  flex: 0 0 auto;
  color: var(--accent-ink);
}

.composer-toolbar {
  pointer-events: auto;
  width: 100%;
  max-width: 820px;
  display: flex;
  align-items: center;
  flex-wrap: nowrap;
  gap: 8rpx;
  margin-bottom: 8rpx;
  padding: 0 4rpx;
  overflow-x: auto;
  scrollbar-width: none;
  -webkit-overflow-scrolling: touch;
  touch-action: pan-x;
}
.composer-toolbar::-webkit-scrollbar { display: none; }
.web-search-pill {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  gap: 6rpx;
  margin: 0;
  padding: 6rpx 14rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text-secondary);
  font-size: 19rpx;
  font-weight: 680;
  line-height: 1.3;
  white-space: nowrap;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.14s ease;
}
.web-search-pill::after { border: 0; }
.web-search-pill:active { transform: scale(.95); }
.web-search-pill[disabled] { opacity: .5; }
.web-search-pill.is-on {
  border-color: rgba(var(--accent-rgb), .52);
  background: rgba(var(--accent-rgb), .16);
  color: var(--accent-ink);
}
.web-search-pill.is-unready { opacity: .78; }
.model-switch-pill {
  max-width: 240rpx;
  border-color: rgba(var(--accent-rgb), .36);
  color: var(--accent-ink);
}
.model-pill-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 730;
}
.model-pill-caret {
  flex: 0 0 auto;
  font-size: 17rpx;
  opacity: .76;
  transition: transform 0.16s cubic-bezier(0.22, 1, 0.36, 1);
}
.model-pill-caret.is-open {
  transform: rotate(180deg);
}
.web-pill-dot {
  width: 10rpx;
  height: 10rpx;
  border-radius: 50%;
  background: var(--text-secondary);
  opacity: .45;
}
.web-search-pill.is-on .web-pill-dot {
  background: #22c55e;
  opacity: 1;
}
.web-pill-state {
  font-size: 17rpx;
  opacity: .85;
}
.composer-tool-badge {
  flex: 0 0 auto;
  margin-left: auto;
  padding: 5rpx 14rpx;
  border-radius: 999rpx;
  background: rgba(22, 136, 95, .14);
  color: var(--success);
  font-size: 18rpx;
  font-weight: 700;
  white-space: nowrap;
}
.composer-tool-badge.is-lite {
  background: var(--surface);
  border: 1rpx solid var(--line);
  color: var(--text-secondary);
}
.composer-stop-pill {
  flex: 0 0 auto;
  margin: 0 0 0 auto;
  padding: 5rpx 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(215, 76, 100, .42);
  background: rgba(215, 76, 100, .14);
  color: var(--danger);
  font-size: 18rpx;
  font-weight: 720;
  line-height: 1.3;
  white-space: nowrap;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.composer-stop-pill::after { border: 0; }
.composer-stop-pill:active { transform: scale(.95); }

.composer-image-bar-wrap {
  pointer-events: auto;
  width: 100%;
  max-width: 820px;
}
.composer-image-menu {
  pointer-events: auto;
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  gap: 10rpx;
  margin-bottom: 8rpx;
  padding: 8rpx 12rpx;
  border-radius: 18rpx;
}
.composer-image-menu-item {
  margin: 0;
  padding: 8rpx 18rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text);
  font-size: 20rpx;
  font-weight: 700;
  line-height: 1.3;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.14s ease;
}
.composer-image-menu-item::after { border: 0; }
.composer-image-menu-item:active { transform: scale(.95); }

.composer-inner {
  pointer-events: auto;
  overflow: visible;
  display: flex;
  align-items: flex-end;
  gap: 10rpx;
  width: 100%;
  max-width: 820px;
  padding: 10rpx 10rpx 10rpx 22rpx;
  border-radius: 26rpx;
}
.composer-img-btn {
  position: relative;
  overflow: visible;
  flex: none;
  width: 64rpx;
  height: 64rpx;
  margin: 0 0 3rpx 0;
  padding: 0;
  border-radius: 18rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.14s ease;
}
.composer-img-btn::after { border: 0; }
.composer-img-btn:active { transform: scale(.94); }
.composer-img-btn.is-has {
  border-color: rgba(var(--accent-rgb), .52);
  background: rgba(var(--accent-rgb), .14);
  color: var(--accent-ink);
}
.composer-img-btn.is-off { opacity: .56; }
.composer-img-count {
  position: absolute;
  top: -6rpx;
  right: -6rpx;
  min-width: 26rpx;
  height: 26rpx;
  padding: 0 6rpx;
  border-radius: 999rpx;
  background: var(--accent);
  color: var(--accent-contrast);
  font-size: 16rpx;
  font-weight: 760;
  display: flex;
  align-items: center;
  justify-content: center;
}
.composer-input {
  width: 0;
  min-width: 0;
  flex: 1 1 0%;
  min-height: 60rpx;
  max-height: 220rpx;
  padding: 14rpx 0;
  color: var(--text);
  font-size: 24rpx;
  line-height: 1.6;
}
.composer-ph { color: var(--text-secondary); opacity: .6; }
.composer .send {
  flex: none;
  width: 70rpx;
  height: 70rpx;
  margin: 0;
  padding: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 0;
  border-radius: 20rpx;
  background: var(--surface-strong);
  color: var(--text-secondary);
  line-height: 1;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.14s ease;
}
.composer .send::after { border: 0; }
.composer .send.is-ready {
  background: linear-gradient(135deg, var(--accent), var(--accent-2));
  color: var(--accent-contrast);
  box-shadow: 6rpx 8rpx 18rpx var(--glow);
}
.composer .send:disabled { opacity: .55; }
.composer .send:active { transform: scale(.94); }
.composer .send.is-stop {
  background: rgba(215, 76, 100, 0.16);
  border: 1rpx solid rgba(215, 76, 100, 0.40);
}
.stop-square {
  width: 20rpx;
  height: 20rpx;
  border-radius: 5rpx;
  background: var(--danger);
}
.composer-hint {
  margin-top: 8rpx;
  color: var(--text-secondary);
  font-size: 18rpx;
  opacity: .7;
}

/* ═══ 半屏输入栏（orb） ═══ */
.chat-composer-orb {
  flex: 0 0 auto;
  width: 100%;
  display: flex;
  flex-direction: column;
}
.aao-compose-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8rpx;
  padding: 6rpx 0 4rpx;
  flex: 0 0 auto;
}
.aao-web-pill {
  display: inline-flex;
  align-items: center;
  gap: 6rpx;
  margin: 0;
  padding: 5rpx 14rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 18rpx;
  font-weight: 680;
  line-height: 1.3;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.14s ease;
}
.aao-web-pill::after { border: 0; }
.aao-web-pill:active { transform: scale(0.95); }
.aao-web-pill.is-on {
  border-color: rgba(var(--accent-rgb), 0.5);
  background: rgba(var(--accent-rgb), 0.16);
  color: var(--accent-ink);
}
.aao-web-pill.is-unready { opacity: 0.76; }
.aao-web-dot {
  width: 9rpx;
  height: 9rpx;
  border-radius: 50%;
  background: var(--text-secondary);
  opacity: 0.45;
}
.aao-web-pill.is-on .aao-web-dot {
  background: #22c55e;
  opacity: 1;
}
.aao-web-state { font-size: 16rpx; opacity: 0.85; }
.aao-stop-pill {
  margin: 0;
  padding: 5rpx 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(215, 76, 100, 0.42);
  background: rgba(215, 76, 100, 0.12);
  color: var(--danger);
  font-size: 18rpx;
  font-weight: 720;
  line-height: 1.3;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.aao-stop-pill::after { border: 0; }
.aao-stop-pill:active { transform: scale(0.95); }

.aao-img-menu {
  display: flex;
  align-items: center;
  gap: 8rpx;
  padding: 4rpx 0 6rpx;
  flex: 0 0 auto;
}
.aao-img-menu-btn {
  margin: 0;
  padding: 6rpx 14rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text);
  font-size: 19rpx;
  font-weight: 680;
  line-height: 1.3;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.aao-img-menu-btn::after { border: 0; }
.aao-img-menu-btn:active { transform: scale(0.95); }

.aao-input-bar {
  width: 100%;
  overflow: visible;
  display: flex;
  align-items: flex-end;
  gap: 10rpx;
  padding-top: 10rpx;
  border-top: 1rpx solid var(--line);
  flex: 0 0 auto;
}
.aao-img-btn {
  position: relative;
  overflow: visible;
  flex: 0 0 auto;
  width: 64rpx;
  height: 64rpx;
  margin: 0 0 3rpx 0;
  padding: 0;
  border-radius: 18rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.14s ease;
}
.aao-img-btn::after { border: 0; }
.aao-img-btn:active { transform: scale(0.94); }
.aao-img-btn.is-has {
  border-color: rgba(var(--accent-rgb), 0.5);
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
}
.aao-img-btn.is-off { opacity: 0.54; }
.aao-img-count {
  position: absolute;
  top: -6rpx;
  right: -6rpx;
  min-width: 24rpx;
  height: 24rpx;
  padding: 0 5rpx;
  border-radius: 999rpx;
  background: var(--accent);
  color: var(--accent-contrast);
  font-size: 15rpx;
  font-weight: 760;
  display: flex;
  align-items: center;
  justify-content: center;
}
.aao-input {
  width: 0;
  min-width: 0;
  flex: 1 1 0%;
  min-height: 70rpx;
  max-height: 180rpx;
  padding: 14rpx 18rpx;
  box-sizing: border-box;
  border-radius: 20rpx;
  border: 1rpx solid rgba(120, 138, 165, 0.24);
  background: rgba(255, 255, 255, 0.88);
  color: var(--text);
  font-size: 24rpx;
  line-height: 1.42;
}
.aao-send-btn {
  flex: 0 0 auto;
  width: 70rpx;
  height: 70rpx;
  margin: 0;
  padding: 0;
  border-radius: 20rpx;
  border: 0;
  background: var(--accent-gradient);
  color: var(--accent-contrast);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.14s ease;
}
.aao-send-btn::after { border: 0; }
.aao-send-btn:active { transform: scale(0.94); }
.aao-send-btn[disabled] { opacity: 0.42; }
.aao-send-btn.is-stop {
  background: rgba(215, 76, 100, 0.16);
  border: 1rpx solid rgba(215, 76, 100, 0.40);
}
.aao-stop-square {
  width: 20rpx;
  height: 20rpx;
  border-radius: 5rpx;
  background: var(--danger);
}
</style>

<style>
html.is-tablet .chat-composer-panel .composer-float-row,
html.is-tablet .chat-composer-panel .composer-model-menu,
html.is-tablet .chat-composer-panel .composer-toolbar,
html.is-tablet .chat-composer-panel .composer-image-bar-wrap,
html.is-tablet .chat-composer-panel .composer-inner {
  max-width: 1040px;
}
html.is-tablet.is-wide .chat-composer-panel .composer-float-row,
html.is-tablet.is-wide .chat-composer-panel .composer-model-menu,
html.is-tablet.is-wide .chat-composer-panel .composer-toolbar,
html.is-tablet.is-wide .chat-composer-panel .composer-image-bar-wrap,
html.is-tablet.is-wide .chat-composer-panel .composer-inner {
  max-width: 1120px;
}
html[data-theme="dark"] .chat-composer-panel .composer-model-menu,
html.has-photo.photo-dark .chat-composer-panel .composer-model-menu {
  background: rgba(20, 30, 44, 0.92);
  border-color: rgba(186, 210, 240, 0.24);
}
html.glass-off .chat-composer-panel .web-search-pill,
html.glass-off .chat-composer-panel .composer-model-menu {
  background: var(--surface-strong);
  border-color: var(--line);
}
html[data-theme="dark"] .chat-composer-orb .aao-input,
html.has-photo.photo-dark .chat-composer-orb .aao-input {
  background: rgba(30, 42, 60, 0.88);
  border-color: rgba(180, 206, 238, 0.20);
}
html.glass-off .chat-composer-orb .aao-input {
  background: #ffffff;
  border-color: var(--line);
}
html.glass-off[data-theme="dark"] .chat-composer-orb .aao-input,
html.glass-off.has-photo.photo-dark .chat-composer-orb .aao-input {
  background: #1f2e42;
  border-color: var(--line);
}
</style>
