<template>
  <view class="ai-page" :class="{ 'has-pending-images': view === 'chat' && pendingImages.length > 0 }">
    <!-- 顶部一行固定在屏幕上：聊天从它下面滚过去，它不会跟着消失 -->
    <view class="ai-head" :class="{ 'is-solid': scrolled, 'is-chat': view === 'chat' }">
      <view class="top-bar">
        <BackButton
          v-if="view === 'chat'"
          variant="compact"
          :size="22"
          aria-label="返回模型页"
          extra-class="back-button"
          @click="backToModels"
        />
        <view class="top-heading">
          <view class="top-title">{{ view === 'chat' ? (aiRuntime.activeSession?.title || 'AI 对话') : 'AI' }}</view>
          <view class="top-subtitle" :class="{ 'is-alert': headStatus.tone === 'alert', 'is-ok': headStatus.tone === 'ok' }">{{ headStatus.text }}</view>
        </view>
        <view class="top-actions">
          <button
            v-if="view === 'chat'"
            class="icon-button session-trigger-btn"
            aria-label="切换对话或新建话题"
            @click="openSessionDrawer"
          >
            <AppIcon name="list" :size="20" />
            <view
              v-if="otherSessionsUnreadCount > 0 || otherSessionsRunningCount > 0"
              class="session-head-dot"
              :class="{ 'is-running': otherSessionsRunningCount > 0 && otherSessionsUnreadCount === 0 }"
              aria-hidden="true"
            />
          </button>
          <button
            v-if="view === 'chat'"
            class="icon-button"
            aria-label="新建话题"
            @click="onCreateSession"
          >
            <AppIcon name="plus" :size="20" />
          </button>
          <button v-if="view === 'chat' && aiRuntime.messages.length" class="icon-button" aria-label="清空当前会话" @click="askClear">
            <AppIcon name="trash" :size="20" />
          </button>
          <button class="icon-button" aria-label="设置" @click="openSettings">
            <AppIcon name="gear" :size="21" />
          </button>
        </view>
      </view>
    </view>

    <!-- ═══ 一级：模型页 ═══ -->
    <view v-if="view === 'models'" class="page-content model-home">
      <!-- ── 上：云端模型卡片 ── -->
      <view class="glass-card provider-card cloud-provider fade-up">
        <view class="provider-head">
          <view class="provider-badge is-cloud">
            <AppIcon name="cloud" :size="18" />
            <text>云端模型</text>
          </view>
          <text class="provider-status" :class="cloudStatus.tone ? 'is-' + cloudStatus.tone : ''">{{ cloudStatus.short }}</text>
        </view>
        <view class="provider-title">{{ cloudStatus.title }}</view>
        <view class="provider-copy">{{ cloudStatus.hint }}</view>

        <!-- 多套云端配置快捷秒切胶囊 -->
        <view v-if="lab.ai.provider === 'cloud' && lab.cloudProfiles.length > 0" class="profile-quick-bar">
          <view class="profile-quick-head">
            <text class="profile-quick-label">快捷切换配置</text>
            <button class="profile-quick-manage" @click="openKey">管理配置</button>
          </view>
          <view class="profile-quick-list">
            <button
              v-for="profile in lab.cloudProfiles"
              :key="profile.id"
              class="profile-quick-chip"
              :class="{ 'is-active': lab.ai.activeProfileId === profile.id }"
              @click="quickSwitchProfile(profile.id, profile.name)"
            >
              <text class="profile-quick-name">{{ profile.name }}</text>
              <text class="profile-quick-model">{{ profile.model }}</text>
            </button>
          </view>
        </view>

        <button class="provider-config" @click="openKey">
          <AppIcon name="gear" :size="16" />
          <text>{{ cloudConfigured ? (lab.cloudProfiles.length > 0 ? `管理配置（${lab.cloudProfiles.length} 套）` : '修改云端配置') : '填写 API Key / 联网' }}</text>
        </button>

        <button class="primary-button enter-chat-btn" :disabled="!cloudStatus.ready" @click="startChat('cloud')">
          <text>{{ cloudStatus.ready ? '开始对话' : '未就绪' }}</text>
          <AppIcon name="send" :size="17" />
        </button>
      </view>

      <!-- ── 下：本地模型卡片 ── -->
      <view class="glass-card provider-card local-provider fade-up">
        <view class="provider-head">
          <view class="provider-badge is-local">
            <AppIcon name="cpu" :size="18" />
            <text>本地模型</text>
          </view>
          <text class="provider-status" :class="localStatus.tone ? 'is-' + localStatus.tone : ''">{{ localStatus.short }}</text>
        </view>
        <view class="provider-title">{{ localStatus.title }}</view>
        <view class="provider-copy">{{ localStatus.hint }}</view>

        <view class="provider-switch-row">
          <view class="switch-label">
            <text class="switch-name">本地引擎</text>
            <text class="switch-state" :class="{ 'is-on': lab.localLoaded }">
              {{ lab.localLoaded ? '运行中 · 占运行内存' : '已关闭 · 不占性能' }}
            </text>
          </view>
          <button
            class="engine-toggle"
            :class="{ 'is-on': lab.localLoaded, 'is-busy': loadingModel }"
            :disabled="loadingModel"
            role="switch"
            :aria-checked="lab.localLoaded ? 'true' : 'false'"
            aria-label="本地模型开关"
            @click="toggleEngine"
          >
            <view class="engine-knob" />
          </button>
        </view>

        <view class="local-rec-box">
          <view class="local-rec-head">
            <text class="local-rec-title">离线 / 断网应急备胎</text>
            <text class="local-rec-sub">仅精选 3 款 Qwen Q4_K_M 稳定轻量模型</text>
          </view>
          <view class="local-rec-list">
            <view v-for="rec in LOCAL_MODEL_RECOMMENDATIONS" :key="rec.id" class="local-rec-item">
              <view class="local-rec-row">
                <text class="local-rec-name">{{ rec.title }}</text>
                <text class="local-rec-tier" :class="rec.recommendedComplexity === 'lite' ? 'is-lite' : 'is-std'">{{ rec.complexityLabel }}</text>
              </view>
              <text class="local-rec-meta">{{ rec.sizeLabel }} · {{ rec.ramRequirement }}</text>
            </view>
          </view>
        </view>

        <template v-if="!lab.localLoaded">
          <button class="provider-config" :disabled="loadingModel" @click="pickFromFile">
            <AppIcon name="folder" :size="16" />
            <text>{{ loadingModel ? '正在加载，请稍候…' : (lab.localModelPath ? '重新选择模型文件' : '选择本地模型文件 .gguf') }}</text>
          </button>
          <view v-if="loadError" class="load-error">{{ loadError }}</view>
          <button class="provider-config is-quiet" @click="openGuide">
            <AppIcon name="book" :size="16" />
            <text>看部署教程</text>
          </button>
        </template>

        <view class="stored-section">
          <view class="stored-head">
            <text class="stored-title">手机里已存的模型</text>
            <text v-if="storedTotal" class="stored-total">共 {{ storedTotal }}</text>
            <button class="stored-refresh" :disabled="storedLoading" @click="refreshStored">刷新</button>
          </view>
          <template v-if="stored.length">
            <view v-for="file in stored" :key="file.path" class="stored-item" :class="{ 'is-active': file.active }">
              <view class="stored-meta">
                <text class="stored-name">{{ file.name }}</text>
                <text class="stored-sub">{{ formatModelSize(file.size) }}<text v-if="file.active" class="stored-active-tag"> · 当前使用中</text></text>
              </view>
              <button
                v-if="!file.active"
                class="stored-use"
                :disabled="loadingModel || !!switchingTo"
                @click="switchToStored(file)"
              >
                {{ switchingTo === file.name ? '切换中' : '用这个' }}
              </button>
              <button class="stored-del" :disabled="deleting" @click="askDeleteStored(file)">
                <AppIcon name="trash" :size="16" />
              </button>
            </view>
            <view class="stored-hint">点「用这个」就能换一个模型开启（不用先关引擎，也不用重新选文件）。卸载只是关掉引擎不删文件；这里删除才会真正腾出空间。源文件在「下载」目录里的不受影响。</view>
          </template>
          <view v-else class="stored-empty">
            {{ storedLoading ? '正在读取…' : '还没有存过模型副本' }}
          </view>
        </view>

        <button class="primary-button enter-chat-btn" :disabled="!localStatus.ready" @click="startChat('local')">
          <text>{{ localStatus.ready ? '开始对话' : '未加载模型' }}</text>
          <AppIcon name="send" :size="17" />
        </button>
      </view>
    </view>

    <!-- ═══ 二级：对话页（共享 ChatViewport + ChatComposer） ═══ -->
    <view v-else ref="chatContentEl" class="page-content chat-view" @scroll="onInnerChatScroll">
      <!-- 多会话轻巧切换条 -->
      <view class="chat-session-bar glass-card">
        <button class="chat-session-pill" @click="openSessionDrawer">
          <AppIcon name="list" :size="15" />
          <text class="chat-session-pill-title">{{ aiRuntime.activeSession?.title || '新话题' }}</text>
          <text v-if="aiRuntime.sessions.length > 1" class="chat-session-pill-count">{{ aiRuntime.sessions.length }}</text>
          <text v-if="otherSessionsRunningCount > 0" class="chat-session-pill-running">后台 {{ otherSessionsRunningCount }} 生成中</text>
          <view v-if="otherSessionsUnreadCount > 0" class="chat-session-pill-dot" aria-hidden="true" />
        </button>
        <button class="chat-session-new-btn" @click="onCreateSession">
          <AppIcon name="plus" :size="14" />
          <text>新话题</text>
        </button>
      </view>

      <!-- 对话顶栏多配置秒切胶囊 -->
      <view v-if="activeProvider === 'cloud' && lab.ai.provider === 'cloud' && lab.cloudProfiles.length > 0" class="chat-profile-bar glass-card">
        <scroll-view scroll-x class="chat-profile-scroll" :show-scrollbar="false">
          <view class="chat-profile-track">
            <button
              v-for="profile in lab.cloudProfiles"
              :key="profile.id"
              class="chat-profile-chip"
              :class="{ 'is-active': lab.ai.activeProfileId === profile.id }"
              @click="quickSwitchProfile(profile.id, profile.name)"
            >
              <text class="chat-profile-name">{{ profile.name }}</text>
            </button>
          </view>
        </scroll-view>
        <button class="chat-profile-manage" @click="openKey">管理配置</button>
      </view>

      <view v-if="!aiRuntime.messages.length" class="suggest fade-up">
        <view class="suggest-title">可以这样问</view>
        <button v-for="item in suggestions" :key="item" class="suggest-item" @click="ask(item)">
          <text class="suggest-text">{{ item }}</text>
          <AppIcon name="send" :size="15" />
        </button>
      </view>

      <ChatViewport
        ref="viewportRef"
        :messages="aiRuntime.messages"
        variant="panel"
        :generating="waiting"
        :status-text="aiRuntime.chatStatusText"
        :speaking-msg-id="speakingMsgId"
        :follow-ups-enabled="lab.followUpsEnabled"
        :show-open-key="true"
        :is-favorited="chatShared.isReplyFavorited"
        @retry="retry"
        @open-key="openKey"
        @click-receipt="chatShared.onClickReceipt"
        @undo-receipt="chatShared.undoReceipt"
        @open-source="chatShared.openOrCopySource"
        @toggle-favorite="chatShared.toggleFavoriteReply"
        @toggle-speak="toggleSpeak"
        @copy="(text) => chatShared.copyPlainText(text, '已复制这条回答')"
        @import-exam="chatShared.importReadingToExam"
        @continue="continueReply"
        @use-followup="useFollowUp"
      />
    </view>

    <!-- 共享输入栏：只在二级对话页显示 -->
    <ChatComposer
      v-if="view === 'chat' && status.ready"
      v-model="draft"
      v-model:focused="composerFocused"
      variant="panel"
      :generating="waiting"
      :can-send="canSend"
      :max-length="MAX_INPUT"
      placeholder="问词、问句子，或贴图拍题…"
      :hint="composerHint"
      :show-scroll-bottom="!autoFollow && aiRuntime.messages.length > 0"
      :web-search-active="webSearchActive"
      :web-search-configured="webSearchConfigured"
      :show-effort="lab.ai.provider === 'cloud'"
      :effort-active="currentEffort !== 'auto'"
      :effort-label="currentEffortLabel"
      :active-tool-count="activeToolCount"
      :total-tool-count="totalToolCount"
      :pending-images="pendingImages"
      :image-menu-open="imageMenuOpen"
      :uploading-image="uploadingImage"
      :vision-supported="visionSupported"
      @submit="submit"
      @stop="stopGeneration"
      @scroll-bottom="chatScroll.onTapScrollBottom"
      @toggle-web-search="chatShared.toggleWebSearch"
      @cycle-effort="chatShared.cycleReasoningEffort"
      @click-image-btn="chatShared.onClickImageBtn"
      @pick-images="chatShared.pickImages"
      @remove-image="chatShared.removePendingImage"
      @quick-image-send="onQuickImageSend"
    />

    <!-- 多会话切换抽屉（统一使用 BottomSheet 壳） -->
    <BottomSheet
      :open="sessionDrawerOpen"
      aria-label="对话会话列表"
      surface="glass"
      :z-index="460"
      max-width="780rpx"
      max-height="76vh"
      padding="24rpx"
      mask-class="session-drawer-mask"
      sheet-class="session-drawer"
      overlay-id="ai-panel-session-drawer"
      :back-priority="460"
      back-scope="page"
      @close="closeSessionDrawer"
    >
      <view class="sd-head">
        <text class="sd-title">全部话题（{{ aiRuntime.sessions.length }}）</text>
        <view class="sd-head-acts">
          <button class="sd-new-btn" @click="onCreateSession">
            <AppIcon name="plus" :size="14" />
            <text>新话题</text>
          </button>
          <button class="sd-close-btn" aria-label="关闭话题列表" @click="closeSessionDrawer">
            <AppIcon name="close" :size="17" />
          </button>
        </view>
      </view>
      <scroll-view scroll-y class="sd-list">
        <view
          v-for="sess in aiRuntime.sortedSessions"
          :key="sess.id"
          class="sd-item"
          :class="{ 'is-active': sess.id === aiRuntime.activeSessionId }"
          @click="onSelectSession(sess.id)"
        >
          <view class="sd-item-main">
            <view v-if="renamingSessionId === sess.id" class="sd-rename-row" @click.stop>
              <input
                v-model="renameDraft"
                class="sd-rename-input"
                :maxlength="40"
                placeholder="输入话题名称"
                @confirm="chatShared.confirmRenameSession"
              />
              <button class="sd-mini-btn is-primary" @click="chatShared.confirmRenameSession">保存</button>
              <button class="sd-mini-btn" @click="chatShared.cancelRenameSession">取消</button>
            </view>
            <template v-else>
              <view class="sd-item-title-row">
                <text v-if="sess.pinned" class="sd-pin-tag">📌</text>
                <text class="sd-item-title">{{ sess.title || '新话题' }}</text>
                <text v-if="aiRuntime.isSessionRunning(sess.id)" class="sd-running-badge">生成中</text>
                <view
                  v-else-if="sess.unread && sess.id !== aiRuntime.activeSessionId"
                  class="sd-unread-dot"
                  aria-hidden="true"
                />
              </view>
              <text class="sd-item-meta">{{ sess.messages.length }} 条消息 · {{ formatSessionTime(sess.updatedAt) }}</text>
            </template>
          </view>
          <view v-if="renamingSessionId !== sess.id" class="sd-item-acts" @click.stop>
            <button class="sd-mini-btn" @click="chatShared.startRenameSession(sess)">改名</button>
            <button class="sd-mini-btn" @click="aiRuntime.togglePinSession(sess.id)">{{ sess.pinned ? '取消置顶' : '置顶' }}</button>
            <button class="sd-mini-btn is-danger" @click="onDeleteSession(sess.id)">删除</button>
          </view>
        </view>
      </scroll-view>
    </BottomSheet>

    <AiSetupDialog v-model="setupOpen" :start="setupStart" @local="onLocal" @saved="onSaved" />

    <ConfirmDialog
      v-if="clearOpen"
      :model-value="true"
      title="清空对话"
      content="这台手机上的对话记录会被删掉，API Key 和接入方案不受影响。"
      confirm-text="清空"
      cancel-text="留着"
      :danger="true"
      @confirm="doClear"
      @cancel="clearOpen = false"
    />

    <ConfirmDialog
      v-if="unloadOpen"
      :model-value="true"
      title="关闭本地模型"
      :content="`关闭 ${lab.localModelName || '本地模型'}，释放它占用的运行内存。只是关掉引擎，模型文件仍留在手机里、不会删除，下次打开开关就能重新加载。`"
      confirm-text="关闭模型"
      cancel-text="继续用"
      :danger="true"
      @confirm="doUnload"
      @cancel="unloadOpen = false"
    />

    <ConfirmDialog
      v-if="deleteTarget"
      :model-value="true"
      title="删除本地模型"
      :content="`把 ${deleteTarget.name} 从手机里彻底删除，腾出 ${formatModelSize(deleteTarget.size)} 空间。你在「下载」目录里自己放的源文件不会被删，下次还能重新选。`"
      confirm-text="删除释放空间"
      cancel-text="留着"
      :danger="true"
      @confirm="doDeleteStored"
      @cancel="deleteTarget = null"
    />
  </view>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import AiSetupDialog from '@/components/AiSetupDialog.vue';
import ConfirmDialog from '@/components/ConfirmDialog.vue';
import ChatComposer from '@/components/chat/ChatComposer.vue';
import ChatViewport from '@/components/chat/ChatViewport.vue';
import BackButton from '@/components/ui/BackButton.vue';
import BottomSheet from '@/components/ui/BottomSheet.vue';
import { useChatScroll } from '@/composables/useChatScroll';
import { useChatShared } from '@/composables/useChatShared';
import { useTTS } from '@/composables/useTTS';
import { useAiRuntimeStore, type AiRuntimeMessage } from '@/stores/aiRuntime';
import { useLabStore } from '@/stores/lab';
import { useProgressStore } from '@/stores/progress';
import { isValidApiKey, maskApiKey } from '@/utils/ai';
import { setChatActive, useBackOverlay } from '@/utils/backNav';
import { MAX_INPUT } from '@/utils/chat';
import { MAX_CHAT_ATTACHMENTS, type ChatImageRef } from '@/utils/chatContracts';
import { formatSessionTime, stripMarkdownForSpeech } from '@/utils/chatHelpers';
import { playTapFeedback } from '@/utils/feedback';
import { getWordById } from '@/utils/wordLookup';
import {
  LOCAL_MODEL_RECOMMENDATIONS,
  deleteStoredModel,
  formatModelSize,
  listStoredModels,
  loadModel,
  pickModel as pickModelFile,
  modelStatus,
  unloadModel,
  type StoredModel
} from '@/utils/localModel';

const props = withDefaults(defineProps<{
  active?: boolean;
}>(), {
  active: true
});

const lab = useLabStore();
const progress = useProgressStore();
const aiRuntime = useAiRuntimeStore();
const isPanelActive = computed(() => props.active && aiRuntime.fullScreenAiActive);

const view = ref<'models' | 'chat'>('models');
const activeProvider = ref<'cloud' | 'local'>(lab.ai.provider === 'local' ? 'local' : 'cloud');

const draft = ref('');
const composerFocused = ref(false);
const waiting = computed(() => aiRuntime.sending);
const chatContentEl = ref<HTMLElement | null>(null);
const viewportRef = ref<InstanceType<typeof ChatViewport> | null>(null);
const sessionDrawerOpen = ref(false);
const setupOpen = ref(false);
const setupStart = ref<'plan' | 'key' | 'warn'>('plan');
const clearOpen = ref(false);
const unloadOpen = ref(false);

const chatShared = useChatShared({
  source: 'panel',
  getEngine: () => activeProvider.value,
  isPasteActive: () => view.value === 'chat',
  onOpenKey: openKey,
  withTapFeedback: true
});

const {
  totalToolCount,
  activeToolCount,
  webSearchConfigured,
  webSearchActive,
  currentEffort,
  currentEffortLabel,
  pendingImages,
  imageMenuOpen,
  uploadingImage,
  visionSupported,
  otherSessionsUnreadCount,
  otherSessionsRunningCount,
  renamingSessionId,
  renameDraft
} = chatShared;

/* ── 滚动宿主与共享流式自动跟随引擎 ── */
function isChatScrollActive(): boolean {
  if (!isPanelActive.value || view.value !== 'chat') return false;
  if (typeof document !== 'undefined') {
    if (document.querySelector('.home-index-page.is-turning')) return false;
    const panel = document.querySelector<HTMLElement>('.tab-panel[data-tab="1"]');
    if (panel && !panel.classList.contains('is-on')) return false;
  }
  return true;
}

function chatScrollHost(): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  const chat = document.documentElement.classList.contains('keyboard-chat');
  return chat ? document.querySelector<HTMLElement>('.ai-page .page-content') : null;
}

function chatDistanceFromBottom(): number {
  if (typeof window === 'undefined' || typeof document === 'undefined') return 0;
  const host = chatScrollHost();
  if (host) {
    return Math.max(0, host.scrollHeight - host.scrollTop - host.clientHeight);
  }
  const doc = document.documentElement;
  const scrollTop = window.scrollY || doc.scrollTop || 0;
  return Math.max(0, doc.scrollHeight - scrollTop - window.innerHeight);
}

function scrollHostToBottom(smooth: boolean) {
  const host = chatScrollHost();
  if (host) {
    host.scrollTo({ top: host.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
  } else if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
  }
}

const chatScroll = useChatScroll({
  isActive: isChatScrollActive,
  getDistanceFromBottom: chatDistanceFromBottom,
  scrollHostToBottom,
  requireHeightDelta: true
});
const autoFollow = chatScroll.autoFollow;

function resolveThreadEl(): HTMLElement | null {
  return viewportRef.value?.getRootEl()
    ?? (typeof document !== 'undefined' ? document.querySelector<HTMLElement>('.ai-page .thread') : null);
}

function bindThreadResizeObserver() {
  chatScroll.bindResizeObserver([resolveThreadEl()]);
}

function onInnerChatScroll() {
  if (!isPanelActive.value) return;
  const host = chatScrollHost();
  if (host) {
    scrolled.value = host.scrollTop > 6;
  }
  chatScroll.updateFromScroll();
}

/* ── 多会话抽屉操作 ── */
function openSessionDrawer() {
  void playTapFeedback();
  imageMenuOpen.value = false;
  renamingSessionId.value = '';
  sessionDrawerOpen.value = true;
}

function closeSessionDrawer() {
  renamingSessionId.value = '';
  sessionDrawerOpen.value = false;
}

function onCreateSession() {
  void playTapFeedback();
  stopSpeaking();
  aiRuntime.createSession();
  closeSessionDrawer();
  void chatScroll.scrollToEnd(true);
}

function onSelectSession(sessionId: string) {
  void playTapFeedback();
  stopSpeaking();
  aiRuntime.switchSession(sessionId);
  closeSessionDrawer();
  void chatScroll.scrollToEnd(true);
}

async function onDeleteSession(sessionId: string) {
  void playTapFeedback();
  stopSpeaking();
  await aiRuntime.deleteSession(sessionId);
}

async function onQuickImageSend(promptText: string) {
  if (waiting.value || uploadingImage.value || pendingImages.value.length === 0) return;
  imageMenuOpen.value = false;
  const imgs = [...pendingImages.value];
  await ask(promptText, imgs, () => {
    pendingImages.value = [];
    draft.value = '';
  });
}

/* ── 回答朗读（本地系统 TTS）── */
const { speak, stop: stopTTS } = useTTS();
const speakingMsgId = ref<string>('');

async function toggleSpeak(msg: AiRuntimeMessage) {
  void playTapFeedback();
  if (speakingMsgId.value === msg.id) {
    stopSpeaking();
    return;
  }
  if (!msg || msg.role !== 'assistant' || msg.failed) return;
  const text = stripMarkdownForSpeech(msg.content);
  if (!text) return;
  speakingMsgId.value = msg.id;
  try {
    await speak(text);
  } catch {
    speakingMsgId.value = '';
  }
}

function stopSpeaking() {
  if (!speakingMsgId.value) return;
  stopTTS();
  speakingMsgId.value = '';
}

/* ── 本地模型：加载 / 开关 / 状态 / 副本管理 ── */
const loadingModel = ref(false);
const loadError = ref('');
const stored = ref<StoredModel[]>([]);
const storedLoading = ref(false);
const deleting = ref(false);
const deleteTarget = ref<StoredModel | null>(null);
const switchingTo = ref('');

const storedTotal = computed(() => {
  const bytes = stored.value.reduce((sum, f) => sum + f.size, 0);
  return formatModelSize(bytes);
});

async function refreshStored() {
  storedLoading.value = true;
  stored.value = await listStoredModels();
  storedLoading.value = false;
}

function askDeleteStored(file: StoredModel) {
  deleteTarget.value = file;
}

async function doDeleteStored() {
  const file = deleteTarget.value;
  deleteTarget.value = null;
  if (!file) return;
  deleting.value = true;
  const ok = await deleteStoredModel(file.name);
  deleting.value = false;
  if (!ok) {
    uni.showToast({ title: '删除失败，稍后再试', icon: 'none' });
    return;
  }
  if (file.name === lab.localModelName) {
    lab.setLocalModel('', '');
    lab.setLocalLoaded(false);
  }
  await refreshStored();
  uni.showToast({ title: '已删除，空间已释放', icon: 'success' });
}

async function loadFromPath(path: string, name: string, alreadyLoading = false) {
  if ((!alreadyLoading && loadingModel.value) || !path) return;
  loadingModel.value = true;
  loadError.value = '';
  lab.setLocalModel(path, name);
  const res = await loadModel(path);
  loadingModel.value = false;
  if (res.ok) {
    lab.setLocalLoaded(true);
    void refreshStored();
    await chatScroll.scrollToEnd();
    uni.showToast({ title: '本地模型已就绪', icon: 'success' });
  } else {
    lab.setLocalLoaded(false);
    loadError.value = res.error || '加载失败，确认选中的是 Q4_K_M 量化的 .gguf 模型，且手机内存够用';
  }
}

async function switchToStored(file: StoredModel) {
  if (loadingModel.value || switchingTo.value || file.active) return;
  void playTapFeedback();
  switchingTo.value = file.name;
  await loadFromPath(file.path, file.name);
  switchingTo.value = '';
}

async function pickFromFile() {
  if (loadingModel.value) return;
  loadingModel.value = true;
  loadError.value = '';
  let res: { cancelled?: boolean; path?: string; name?: string };
  try {
    res = await pickModelFile();
  } catch (e) {
    loadingModel.value = false;
    loadError.value = (e as Error)?.message || '读取文件失败';
    return;
  }
  if (res.cancelled || !res.path) {
    loadingModel.value = false;
    return;
  }
  await loadFromPath(res.path, res.name || '本地模型', true);
}

function toggleEngine() {
  if (loadingModel.value) return;
  void playTapFeedback();
  if (lab.localLoaded) {
    unloadOpen.value = true;
    return;
  }
  if (lab.localModelPath) {
    void loadFromPath(lab.localModelPath, lab.localModelName || '本地模型');
  } else {
    void pickFromFile();
  }
}

async function doUnload() {
  unloadOpen.value = false;
  await unloadModel();
  lab.setLocalLoaded(false);
  uni.showToast({ title: '已关闭本地模型', icon: 'none' });
}

/* ── 云端 / 本地卡片状态 ── */
const cloudConfigured = computed(() => lab.ai.network && isValidApiKey(lab.ai.apiKey).ok);

const cloudStatus = computed(() => {
  const ai = lab.ai;
  if (!ai.network) {
    return { ready: false, tone: '', short: '待联网', title: '联网还没打开', hint: '云端要把你问的那句话发到接口，得先联网。点下面的配置按钮填 Key 时会引导你打开。', head: '联网开关关着' };
  }
  if (!isValidApiKey(ai.apiKey).ok) {
    return { ready: false, tone: '', short: '待配置', title: '还差一个 API Key', hint: '填一次就存在本机，之后不用再输。支持 DeepSeek 等 OpenAI 兼容接口。', head: '还没填 API Key' };
  }
  const health = lab.aiHealthState;
  if (health === 'ok') return { ready: true, tone: 'ok', short: '已连通', title: '云端模型已就绪', hint: `${ai.model} · 已连通。点开始对话，问词问句都行。`, head: `${ai.model} · 已连通` };
  if (health === 'failed') return { ready: true, tone: 'alert', short: '上次没连上', title: '云端模型已就绪', hint: `${ai.model} · 上次没连上，可以直接重试。`, head: `${ai.model} · 上次没连上` };
  return { ready: true, tone: '', short: '未验证连通', title: '云端模型已就绪', hint: `${ai.model} · 未验证连通。点开始对话试一句。`, head: `${ai.model} · 未验证连通` };
});

const localStatus = computed(() => {
  if (lab.localLoaded) {
    return { ready: true, tone: 'ok', short: '已加载', title: '本地模型已就绪', hint: `${lab.localModelName || '已加载'} · 离线可用。点开始对话，不用联网。`, head: `${lab.localModelName || '本地模型'} · 离线可用` };
  }
  if (lab.localModelPath) {
    return { ready: false, tone: '', short: '待加载', title: '模型还没加载', hint: '点下面的按钮重新加载你上次选的模型。', head: '本地模型未加载' };
  }
  return { ready: false, tone: '', short: '未导入', title: '还没选模型文件', hint: '点下面的按钮，在文件管理里选 .gguf 模型。模型只在你手机里跑，不联网、不上传。', head: '本地模型未导入' };
});

const status = computed(() => (activeProvider.value === 'local' ? localStatus.value : cloudStatus.value));

const headStatus = computed(() => {
  if (view.value === 'chat') {
    const s = activeProvider.value === 'local' ? localStatus.value : cloudStatus.value;
    return { tone: s.tone, text: s.head };
  }
  const c = cloudStatus.value.ready ? '云端可用' : '云端待配置';
  const l = localStatus.value.ready ? '本地已加载' : '本地未加载';
  return { tone: '', text: `${c} · ${l}` };
});

watch(
  () => status.value.ready,
  (ready) => {
    if (!ready && view.value === 'chat') view.value = 'models';
  }
);

function quickSwitchProfile(profileId: string, name: string) {
  if (waiting.value) {
    uni.showToast({ title: '回答生成中，请稍候再切换配置', icon: 'none', duration: 1200 });
    return;
  }
  if (lab.ai.activeProfileId === profileId) return;
  if (!lab.selectCloudProfile(profileId)) return;
  void playTapFeedback();
  uni.showToast({ title: `已切换至 ${name}`, icon: 'none', duration: 1200 });
}

const canSend = computed(() => !waiting.value && !uploadingImage.value && (draft.value.trim().length > 0 || pendingImages.value.length > 0));
const composerHint = computed(() =>
  waiting.value
    ? (aiRuntime.chatStatusText || '正在生成… 切话题或最小化不会中断')
    : (visionSupported.value ? `Enter 发送 · 支持拍照/粘贴最多 ${MAX_CHAT_ATTACHMENTS} 张图 · 与悬浮球同脑` : `Enter 发送 · 最多 ${MAX_INPUT} 字 · 与悬浮球实时同步`)
);

const suggestions = computed(() => {
  const list = [
    '帮我区分 affect 和 effect，各给一个例句',
    '用 abandon 写一个考研阅读风格的句子',
    'principle 老是记不住，给个记得住的办法'
  ];
  const wrong = progress.mistakes
    .slice(-3)
    .map((item) => getWordById(item.wordId)?.word ?? '')
    .filter(Boolean);
  if (wrong.length) list.push(`讲讲我错过的这几个词：${wrong.join('、')}`);
  return list;
});

async function startChat(which: 'cloud' | 'local') {
  void playTapFeedback();
  const ok = which === 'local' ? localStatus.value.ready : cloudStatus.value.ready;
  if (!ok) return;
  activeProvider.value = which;
  aiRuntime.setPreferredEngine(which);
  view.value = 'chat';
  aiRuntime.setFullScreenChatVisible(true);
  await chatScroll.scrollToEnd(true);
  bindThreadResizeObserver();
}

function backToModels() {
  if (view.value !== 'chat') return;
  stopSpeaking();
  void playTapFeedback();
  imageMenuOpen.value = false;
  closeSessionDrawer();
  view.value = 'models';
  aiRuntime.setFullScreenChatVisible(false);
}

function stopGeneration() {
  void playTapFeedback();
  aiRuntime.stopChat();
}

async function continueReply(msgId: string) {
  if (waiting.value) return;
  stopSpeaking();
  void playTapFeedback();
  await aiRuntime.continueMessage(msgId, {
    engine: activeProvider.value,
    source: 'panel'
  });
  await chatScroll.scrollToEnd();
}

watch(
  [() => view.value, () => isPanelActive.value, () => aiRuntime.fullScreenAiActive],
  ([v, panelActive, fullActive]) => {
    const chatVisible = Boolean(fullActive && v === 'chat');
    setChatActive(chatVisible);
    aiRuntime.setFullScreenChatVisible(chatVisible);
    if (panelActive && v === 'chat') {
      void nextTick(() => {
        if (isChatScrollActive()) bindThreadResizeObserver();
      });
    } else {
      chatScroll.disconnectResizeObserver();
    }
  },
  { immediate: true, flush: 'sync' }
);

watch(
  () => aiRuntime.pendingOpenChatView,
  (pending) => {
    if (!pending) return;
    aiRuntime.consumePendingOpenChatView();
    if (cloudStatus.value.ready || localStatus.value.ready) {
      activeProvider.value = aiRuntime.activeChatEngine;
    }
    view.value = 'chat';
    aiRuntime.setFullScreenChatVisible(true);
    autoFollow.value = true;
    void nextTick(() => {
      if (!isChatScrollActive()) return;
      bindThreadResizeObserver();
      void chatScroll.scrollToEnd(true);
      if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
        window.requestAnimationFrame(() => {
          if (autoFollow.value && isChatScrollActive()) chatScroll.scrollNow(false);
        });
      }
    });
  },
  { immediate: true }
);

watch(
  () => {
    const last = aiRuntime.messages[aiRuntime.messages.length - 1];
    return `${aiRuntime.activeSessionId}:${aiRuntime.messages.length}:${last?.content?.length ?? 0}:${last?.receipts?.length ?? 0}:${last?.sources?.length ?? 0}:${last?.followUps?.length ?? 0}:${last?.truncated ? 1 : 0}:${last?.pending ? 1 : 0}`;
  },
  () => {
    if (isChatScrollActive() && autoFollow.value) {
      void chatScroll.scrollToEnd(false);
    }
  }
);

useBackOverlay(
  () => view.value === 'chat' && imageMenuOpen.value,
  () => { imageMenuOpen.value = false; },
  { id: 'ai-panel-image-menu', priority: 260, scope: 'page' }
);
useBackOverlay(
  () => view.value === 'chat' && aiRuntime.fullScreenAiActive,
  backToModels,
  { id: 'ai-panel-chat-view', priority: 150, scope: 'page' }
);

function openSettings() {
  void playTapFeedback();
  uni.navigateTo({ url: '/pages/settings/settings' });
}

function openKey() {
  setupStart.value = 'key';
  setupOpen.value = true;
}

function openGuide() {
  void playTapFeedback();
  if (lab.localWarnHidden) {
    uni.navigateTo({ url: '/pages/ai-guide/ai-guide' });
    return;
  }
  setupStart.value = 'warn';
  setupOpen.value = true;
}

function onLocal(dontShow: boolean) {
  if (dontShow) lab.hideLocalWarn();
  uni.navigateTo({ url: '/pages/ai-guide/ai-guide' });
}

function onSaved() {
  uni.showToast({ title: `已保存 ${maskApiKey(lab.ai.apiKey)}`, icon: 'none' });
}

async function submit() {
  const text = draft.value.trim();
  const imgs = [...pendingImages.value];
  if ((!text && imgs.length === 0) || waiting.value || uploadingImage.value) return;
  imageMenuOpen.value = false;
  await ask(text, imgs, () => {
    draft.value = '';
    pendingImages.value = [];
  });
}

async function ask(text: string, images?: ChatImageRef[], onAccepted?: () => void) {
  if (waiting.value) return;
  stopSpeaking();
  const prevCount = aiRuntime.messages.length;
  void chatScroll.scrollToEnd(true);
  const sendTask = aiRuntime.sendMessage(text, {
    engine: activeProvider.value,
    source: 'panel',
    ...(images && images.length > 0 ? { images } : {})
  });
  if (aiRuntime.sending || aiRuntime.messages.length > prevCount) {
    onAccepted?.();
  }
  await sendTask;
  await chatScroll.scrollToEnd(false);
}

async function focusComposer() {
  composerFocused.value = false;
  await nextTick();
  composerFocused.value = true;
}

function useFollowUp(text: string) {
  if (waiting.value) return;
  void playTapFeedback();
  stopSpeaking();
  draft.value = text;
  void focusComposer();
}

async function retry() {
  await aiRuntime.retryLastFailed({
    engine: activeProvider.value,
    source: 'panel'
  });
  await chatScroll.scrollToEnd();
}

function askClear() {
  clearOpen.value = true;
}

async function doClear() {
  clearOpen.value = false;
  stopSpeaking();
  await aiRuntime.clearChat(aiRuntime.activeSessionId);
  void playTapFeedback();
}

/* ── 软键盘外层视口锁死与滚动恢复 ── */
function lockOuterScrollInKeyboard() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (!document.documentElement.classList.contains('keyboard-ai-full')) return;
  if (window.scrollY !== 0) window.scrollTo(0, 0);
  if (document.documentElement.scrollTop !== 0) document.documentElement.scrollTop = 0;
  if (document.body.scrollTop !== 0) document.body.scrollTop = 0;
  const pageBody = document.querySelector<HTMLElement>('uni-page-body');
  if (pageBody && pageBody.scrollTop !== 0) pageBody.scrollTop = 0;
}

let restoreScrollY = 0;
function onKeyboardChange(event: Event) {
  if (!isPanelActive.value) {
    restoreScrollY = 0;
    return;
  }
  const detail = (event as CustomEvent<{ open?: boolean; chat?: boolean; scrollBefore?: number }>).detail ?? {};
  if (detail.open) {
    if (!detail.chat) return;
    restoreScrollY = Math.max(0, Math.round(Number(detail.scrollBefore) || 0));
    lockOuterScrollInKeyboard();
    requestAnimationFrame(() => {
      if (!isPanelActive.value) return;
      lockOuterScrollInKeyboard();
      const host = chatScrollHost();
      if (host) {
        host.scrollTop = restoreScrollY;
        scrolled.value = host.scrollTop > 6;
      }
    });
    return;
  }
  if (restoreScrollY > 0) {
    const y = restoreScrollY;
    restoreScrollY = 0;
    requestAnimationFrame(() => {
      if (!isPanelActive.value) return;
      window.scrollTo(0, y);
      scrolled.value = y > 6;
    });
  } else {
    requestAnimationFrame(() => readScroll());
  }
}

const scrolled = ref(false);
let scrollTick = 0;
function readScroll() {
  scrollTick = 0;
  if (!isPanelActive.value) return;
  lockOuterScrollInKeyboard();
  const host = chatScrollHost();
  scrolled.value = host
    ? host.scrollTop > 6
    : (window.scrollY > 6 || document.documentElement.scrollTop > 6);
  chatScroll.updateFromScroll();
}
function onScroll() {
  if (scrollTick) return;
  scrollTick = window.requestAnimationFrame(readScroll);
}

onMounted(() => {
  if (!progress.loaded) progress.init();
  aiRuntime.initFromLab();
  window.addEventListener('keyboardchange', onKeyboardChange);
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('touchstart', chatScroll.onTouchStart, { passive: true });
  window.addEventListener('touchmove', chatScroll.onTouchMove, { passive: true });
  window.addEventListener('touchend', chatScroll.onTouchEnd, { passive: true });
  window.addEventListener('touchcancel', chatScroll.onTouchEnd, { passive: true });
  window.addEventListener('wheel', chatScroll.onWheel, { passive: true });
  window.addEventListener('paste', chatShared.onPasteEvent);
  readScroll();
  if (view.value === 'chat') {
    void nextTick(() => bindThreadResizeObserver());
  }
  void modelStatus().then((s) => {
    lab.setLocalLoaded(s.loaded === true);
  });
  void refreshStored();
});

onUnmounted(() => {
  window.removeEventListener('keyboardchange', onKeyboardChange);
  window.removeEventListener('scroll', onScroll);
  window.removeEventListener('touchstart', chatScroll.onTouchStart);
  window.removeEventListener('touchmove', chatScroll.onTouchMove);
  window.removeEventListener('touchend', chatScroll.onTouchEnd);
  window.removeEventListener('touchcancel', chatScroll.onTouchEnd);
  window.removeEventListener('wheel', chatScroll.onWheel);
  window.removeEventListener('paste', chatShared.onPasteEvent);
  chatScroll.disconnectResizeObserver();
  chatShared.cleanupOrphanImages();
  setChatActive(false);
  aiRuntime.setFullScreenChatVisible(false);
  stopTTS();
  if (scrollTick) window.cancelAnimationFrame(scrollTick);
  scrollTick = 0;
});
</script>

<style scoped>
.ai-page { padding-bottom: 320rpx; }
.ai-page.has-pending-images { padding-bottom: 430rpx; }

/* ── 固定顶栏（无界渐变毛玻璃，零硬边） ── */
.ai-head {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 45;
  padding: calc(max(var(--inset-top, 0px), env(safe-area-inset-top, 0px)) + 18rpx) 28rpx 26rpx;
  pointer-events: none;
}
.ai-head::before {
  content: '';
  position: absolute;
  inset: 0 0 -45px 0;
  z-index: 0;
  background: var(--head-veil);
  pointer-events: none;
  opacity: 0;
  transition: opacity 220ms ease;
}
.ai-head.is-solid::before { opacity: 1; }
.ai-head.is-chat {
  background: transparent;
  border-bottom: 0;
  padding: calc(max(var(--inset-top, 0px), env(safe-area-inset-top, 0px)) + 14rpx) 22rpx 18rpx;
}
.ai-head.is-chat::before {
  display: block;
  inset: 0 0 -48px 0;
  background: var(--head-veil);
  opacity: 1;
}
.ai-head .top-title,
.ai-head .top-subtitle {
  text-shadow: 0 1rpx 2rpx var(--head-glow), 0 0 18rpx var(--head-glow);
}
.ai-head .top-bar {
  position: relative;
  z-index: 1;
  width: 100%;
  max-width: 820px;
  margin: 0 auto !important;
  display: flex;
  align-items: center;
  gap: 12rpx;
  pointer-events: none;
}
.ai-head .top-actions {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 8rpx;
  margin-left: auto;
  pointer-events: auto;
}
.top-heading { flex: 1; min-width: 0; }
.ai-head.is-chat .top-heading {
  flex: 1;
  min-width: 0;
  text-align: left;
  pointer-events: none;
}
.ai-head.is-chat .top-title,
.ai-head.is-chat .top-subtitle {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ai-head.is-chat .top-title { font-size: 32rpx; line-height: 1.25; }
.ai-head.is-chat .top-subtitle { margin-top: 2rpx; font-size: 19rpx; line-height: 1.25; }
.ai-head :deep(.back-button) {
  flex: 0 0 auto;
  align-self: center;
  pointer-events: auto;
}
.ai-page .page-content { padding-top: 176rpx; }

.ai-page .top-bar .icon-button {
  width: 66rpx;
  height: 66rpx;
  margin: 0;
  border-radius: 50%;
  border-color: transparent;
  background: var(--surface-soft);
  box-shadow: none;
  color: var(--text-secondary);
}
.ai-page .top-bar .icon-button::before { display: none; }

/* ── 一级模型页 ── */
.model-home { display: flex; flex-direction: column; gap: 22rpx; }
.provider-card { padding: 30rpx; }
.provider-head { display: flex; align-items: center; justify-content: space-between; gap: 12rpx; }
.provider-badge {
  display: inline-flex; align-items: center; gap: 8rpx;
  padding: 6rpx 16rpx; border-radius: 999rpx;
  font-size: 19rpx; font-weight: 750; letter-spacing: 1rpx;
}
.provider-badge.is-local { background: rgba(var(--accent-rgb), .14); color: var(--accent-ink); }
.provider-badge.is-cloud { background: rgba(56, 178, 172, .16); color: #2f9c96; }
.provider-status { flex: none; font-size: 19rpx; font-weight: 700; color: var(--text-secondary); }
.provider-status.is-ok { color: #3aa675; }
.provider-status.is-alert { color: #d9556d; }
.provider-title { margin-top: 16rpx; color: var(--text); font-size: 34rpx; font-weight: 780; line-height: 1.35; }
.provider-copy { margin-top: 10rpx; color: var(--text-secondary); font-size: 22rpx; line-height: 1.65; }
.provider-config {
  display: flex; align-items: center; justify-content: center; gap: 10rpx;
  width: 100%; margin-top: 20rpx; padding: 16rpx 0;
  border-radius: 14rpx; border: 1rpx solid var(--line);
  background: var(--surface-soft); color: var(--accent-ink);
  font-size: 22rpx; font-weight: 700; line-height: 1.4;
}
.provider-config::after { border: 0; }
.provider-config:active { opacity: .75; }
.provider-config[disabled] { opacity: .65; background: var(--surface-soft) !important; color: var(--accent-ink) !important; border-color: var(--line) !important; -webkit-text-fill-color: var(--accent-ink) !important; }
.provider-config.is-quiet { margin-top: 10rpx; color: var(--text-secondary); font-weight: 600; }
.enter-chat-btn { display: flex; align-items: center; justify-content: center; gap: 10rpx; width: 100%; margin-top: 20rpx; }
.provider-card .enter-chat-btn[disabled] { opacity: .5; }
.provider-switch-row { display: flex; align-items: center; gap: 16rpx; margin-top: 20rpx; padding: 16rpx 18rpx; border-radius: 16rpx; background: var(--surface-soft); }
.switch-label { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4rpx; }
.switch-name { color: var(--text); font-size: 23rpx; font-weight: 700; }
.switch-state { color: var(--text-secondary); font-size: 19rpx; }
.switch-state.is-on { color: #3aa675; }
.engine-toggle { flex: none; width: 96rpx; height: 56rpx; margin: 0; padding: 4rpx; box-sizing: border-box; border: 0; border-radius: 999rpx; background: var(--surface-strong); box-shadow: inset 0 0 0 1rpx var(--line); display: flex; align-items: center; transition: opacity 200ms ease; }
.engine-toggle::after { border: 0; }
.engine-toggle.is-on { background: linear-gradient(135deg, var(--accent), var(--accent-2)); }
.engine-toggle.is-busy { opacity: .6; }
.engine-knob { width: 48rpx; height: 48rpx; border-radius: 50%; background: #fff; box-shadow: 0 2rpx 8rpx rgba(0, 0, 0, .28); transition: transform 200ms cubic-bezier(.22, 1, .32, 1); }
.engine-toggle.is-on .engine-knob { transform: translateX(40rpx); }
.load-error { margin-top: 14rpx; padding: 14rpx 16rpx; border-radius: 12rpx; background: rgba(217, 85, 109, .12); color: #d9556d; font-size: 20rpx; line-height: 1.6; }

/* ── 已存模型副本管理 ── */
.stored-section { margin-top: 26rpx; padding-top: 22rpx; border-top: 1rpx solid var(--line); }
.stored-head { display: flex; align-items: center; gap: 12rpx; }
.stored-title { color: var(--text); font-size: 22rpx; font-weight: 700; }
.stored-total { color: var(--text-secondary); font-size: 19rpx; }
.stored-refresh { margin: 0 0 0 auto; padding: 6rpx 18rpx; border-radius: 999rpx; border: 1rpx solid var(--line); background: var(--surface-soft); color: var(--accent-ink); font-size: 19rpx; font-weight: 700; line-height: 1.5; }
.stored-refresh::after { border: 0; }
.stored-refresh[disabled] { opacity: .5; }
.stored-item { display: flex; align-items: center; gap: 12rpx; margin-top: 14rpx; padding: 14rpx 16rpx; border-radius: 14rpx; background: var(--surface-soft); border: 1rpx solid transparent; }
.stored-item.is-active { border-color: rgba(var(--accent-rgb), .5); }
.stored-meta { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4rpx; }
.stored-name { color: var(--text); font-size: 20rpx; font-weight: 650; word-break: break-all; }
.stored-sub { color: var(--text-secondary); font-size: 18rpx; }
.stored-active-tag { color: var(--accent-ink); font-weight: 700; }
.stored-use { flex: none; display: flex; align-items: center; justify-content: center; height: 60rpx; margin: 0; padding: 0 18rpx; border-radius: 14rpx; border: 1rpx solid rgba(var(--accent-rgb), .55); background: rgba(var(--accent-rgb), .14); color: var(--accent-ink); font-size: 19rpx; font-weight: 650; line-height: 1; }
.stored-use::after { border: 0; }
.stored-use[disabled] { opacity: .55; background: rgba(var(--accent-rgb), .14) !important; color: var(--accent-ink) !important; border-color: rgba(var(--accent-rgb), .55) !important; -webkit-text-fill-color: var(--accent-ink) !important; }
.stored-del { flex: none; display: flex; align-items: center; justify-content: center; width: 60rpx; height: 60rpx; margin: 0; border-radius: 14rpx; border: 0; background: rgba(217, 85, 109, .12); color: #d9556d; }
.stored-del::after { border: 0; }
.stored-del[disabled] { opacity: .5; }
.stored-hint { margin-top: 14rpx; color: var(--text-secondary); font-size: 18rpx; line-height: 1.6; }
.stored-empty { margin-top: 16rpx; color: var(--text-secondary); font-size: 19rpx; text-align: center; padding: 16rpx 0; }

/* ── 云端配置秒切 & 本地推荐 ── */
.profile-quick-bar { margin-top: 18rpx; padding: 14rpx 16rpx; border-radius: 16rpx; border: 1rpx solid var(--line); background: var(--surface-soft); }
.profile-quick-head { display: flex; align-items: center; justify-content: space-between; gap: 10rpx; margin-bottom: 10rpx; }
.profile-quick-label { color: var(--text-secondary); font-size: 19rpx; font-weight: 700; }
.profile-quick-manage { margin: 0; padding: 2rpx 12rpx; border: 0; background: transparent; color: var(--accent-ink); font-size: 19rpx; font-weight: 700; line-height: 1.3; }
.profile-quick-manage::after { border: 0; }
.profile-quick-list { display: flex; flex-wrap: wrap; gap: 8rpx; }
.profile-quick-chip { display: inline-flex; flex-direction: column; align-items: flex-start; margin: 0; padding: 8rpx 16rpx; border-radius: 14rpx; border: 1rpx solid var(--line); background: var(--surface); color: var(--text); text-align: left; line-height: 1.3; transition: transform 120ms ease, opacity 140ms ease; }
.profile-quick-chip::after { border: 0; }
.profile-quick-chip:active { transform: scale(.96); }
.profile-quick-chip.is-active { border-color: var(--accent-ink); background: rgba(var(--accent-rgb), .14); color: var(--accent-ink); }
.profile-quick-name { font-size: 20rpx; font-weight: 720; }
.profile-quick-model { font-size: 16rpx; color: var(--text-secondary); opacity: .9; max-width: 240rpx; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.chat-profile-bar { display: flex; align-items: center; gap: 10rpx; margin-bottom: 14rpx; padding: 10rpx 14rpx; border-radius: 18rpx; }
.chat-profile-scroll { flex: 1; min-width: 0; white-space: nowrap; }
.chat-profile-track { display: inline-flex; align-items: center; gap: 8rpx; }
.chat-profile-chip { flex: none; margin: 0; padding: 7rpx 16rpx; border-radius: 999rpx; border: 1rpx solid var(--line); background: var(--surface-soft); color: var(--text-secondary); font-size: 19rpx; font-weight: 680; line-height: 1.3; transition: transform 120ms ease, opacity 140ms ease; }
.chat-profile-chip::after { border: 0; }
.chat-profile-chip:active { transform: scale(.96); }
.chat-profile-chip.is-active { border-color: var(--accent-ink); background: rgba(var(--accent-rgb), .16); color: var(--accent-ink); font-weight: 740; }
.chat-profile-name { white-space: nowrap; }
.chat-profile-manage { flex: none; margin: 0; padding: 7rpx 14rpx; border-radius: 999rpx; border: 1rpx solid var(--line); background: var(--surface-soft); color: var(--accent-ink); font-size: 18rpx; font-weight: 700; line-height: 1.3; }
.chat-profile-manage::after { border: 0; }

.local-rec-box { margin-top: 18rpx; padding: 16rpx; border-radius: 16rpx; border: 1rpx solid var(--line); background: var(--surface-soft); }
.local-rec-head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 6rpx; }
.local-rec-title { color: var(--text); font-size: 21rpx; font-weight: 740; }
.local-rec-sub { color: var(--text-secondary); font-size: 17rpx; }
.local-rec-list { display: flex; flex-direction: column; gap: 8rpx; margin-top: 12rpx; }
.local-rec-item { padding: 10rpx 12rpx; border-radius: 12rpx; border: 1rpx solid var(--line); background: var(--surface); }
.local-rec-row { display: flex; align-items: center; justify-content: space-between; gap: 8rpx; flex-wrap: wrap; }
.local-rec-name { color: var(--text); font-size: 19rpx; font-weight: 700; }
.local-rec-tier { padding: 2rpx 10rpx; border-radius: 999rpx; font-size: 16rpx; font-weight: 700; white-space: nowrap; }
.local-rec-tier.is-lite { background: rgba(58, 166, 117, .14); color: #248462; }
.local-rec-tier.is-std { background: rgba(var(--accent-rgb), .14); color: var(--accent-ink); }
.local-rec-meta { display: block; margin-top: 4rpx; color: var(--text-secondary); font-size: 17rpx; }

/* ── 快捷提问 ── */
.suggest { display: flex; flex-direction: column; gap: 12rpx; margin-top: 8rpx; }
.suggest-title { padding-left: 6rpx; color: var(--text-secondary); font-size: 20rpx; font-weight: 700; letter-spacing: 2rpx; }
.suggest-item { display: flex; align-items: center; gap: 12rpx; width: 100%; margin: 0; padding: 20rpx 22rpx; border-radius: 20rpx; border: 1rpx solid var(--line); background: var(--surface); color: var(--text); text-align: left; line-height: 1.5; transition: transform 120ms ease; }
.suggest-item::after { border: 0; }
.suggest-item:active { transform: scale(.988); border-color: var(--accent-ink); }
.suggest-text { flex: 1; font-size: 23rpx; }
.suggest-item .app-icon { color: var(--accent-ink); opacity: .7; }

/* ── 多会话顶栏指示、轻巧切换条与抽屉内容 ── */
.session-trigger-btn { position: relative; }
.session-head-dot { position: absolute; top: 8rpx; right: 8rpx; width: 12rpx; height: 12rpx; border-radius: 50%; background: #22c55e; border: 2rpx solid var(--surface); }
.session-head-dot.is-running { background: #f59e0b; }

.chat-session-bar { display: flex; align-items: center; justify-content: space-between; gap: 10rpx; margin-bottom: 14rpx; padding: 10rpx 14rpx; border-radius: 18rpx; }
.chat-session-pill { flex: 1; min-width: 0; margin: 0; padding: 6rpx 12rpx; border: 0; border-radius: 12rpx; background: var(--surface-soft); color: var(--text); display: inline-flex; align-items: center; gap: 8rpx; line-height: 1.3; }
.chat-session-pill::after { border: 0; }
.chat-session-pill-title { font-size: 21rpx; font-weight: 720; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.chat-session-pill-count { flex: 0 0 auto; padding: 2rpx 10rpx; border-radius: 999rpx; background: rgba(var(--accent-rgb), .14); color: var(--accent-ink); font-size: 17rpx; font-weight: 720; }
.chat-session-pill-running { flex: 0 0 auto; padding: 2rpx 10rpx; border-radius: 999rpx; background: rgba(245, 158, 11, .16); color: #b77505; font-size: 17rpx; font-weight: 700; }
.chat-session-pill-dot { flex: 0 0 auto; width: 12rpx; height: 12rpx; border-radius: 50%; background: #22c55e; }
.chat-session-new-btn { flex: 0 0 auto; margin: 0; padding: 8rpx 16rpx; border-radius: 999rpx; border: 1rpx solid rgba(var(--accent-rgb), .42); background: rgba(var(--accent-rgb), .14); color: var(--accent-ink); font-size: 19rpx; font-weight: 720; line-height: 1.25; display: inline-flex; align-items: center; gap: 4rpx; transition: transform 120ms ease, opacity 120ms ease; }
.chat-session-new-btn::after { border: 0; }
.chat-session-new-btn:active { transform: scale(.96); opacity: .85; }

.sd-head { display: flex; align-items: center; justify-content: space-between; gap: 12rpx; padding-bottom: 16rpx; border-bottom: 1rpx solid var(--line); }
.sd-title { color: var(--text); font-size: 27rpx; font-weight: 780; }
.sd-head-acts { display: flex; align-items: center; gap: 10rpx; }
.sd-new-btn { margin: 0; padding: 8rpx 18rpx; border-radius: 999rpx; border: 0; background: var(--accent-gradient); color: var(--accent-contrast); font-size: 20rpx; font-weight: 720; line-height: 1.3; display: inline-flex; align-items: center; gap: 5rpx; }
.sd-new-btn::after { border: 0; }
.sd-close-btn { width: 56rpx; height: 56rpx; margin: 0; padding: 0; border-radius: 16rpx; border: 1rpx solid var(--line); background: var(--surface-soft); color: var(--text-secondary); display: flex; align-items: center; justify-content: center; }
.sd-close-btn::after { border: 0; }
.sd-list { flex: 1; min-height: 0; max-height: 58vh; margin-top: 14rpx; }
.sd-item { display: flex; flex-direction: column; gap: 10rpx; padding: 16rpx 18rpx; margin-bottom: 12rpx; border-radius: 18rpx; border: 1rpx solid var(--line); background: var(--surface-soft); }
.sd-item.is-active { border-color: rgba(var(--accent-rgb), .52); background: rgba(var(--accent-rgb), .12); }
.sd-item-main { display: flex; flex-direction: column; gap: 6rpx; }
.sd-item-title-row { display: flex; align-items: center; gap: 8rpx; }
.sd-pin-tag { font-size: 20rpx; flex: 0 0 auto; }
.sd-item-title { flex: 1; min-width: 0; color: var(--text); font-size: 24rpx; font-weight: 740; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sd-running-badge { flex: 0 0 auto; padding: 2rpx 12rpx; border-radius: 999rpx; background: rgba(245, 158, 11, .18); color: #b77505; font-size: 18rpx; font-weight: 720; }
.sd-unread-dot { flex: 0 0 auto; width: 14rpx; height: 14rpx; border-radius: 50%; background: #22c55e; }
.sd-item-meta { color: var(--text-secondary); font-size: 19rpx; }
.sd-item-acts { display: flex; align-items: center; justify-content: flex-end; gap: 8rpx; }
.sd-rename-row { display: flex; align-items: center; gap: 8rpx; }
.sd-rename-input { flex: 1; min-width: 0; height: 58rpx; padding: 0 14rpx; border-radius: 12rpx; border: 1rpx solid rgba(var(--accent-rgb), .5); background: var(--surface); color: var(--text); font-size: 22rpx; }
.sd-mini-btn { margin: 0; padding: 6rpx 14rpx; border-radius: 999rpx; border: 1rpx solid var(--line); background: var(--surface); color: var(--text-secondary); font-size: 18rpx; font-weight: 680; line-height: 1.3; }
.sd-mini-btn::after { border: 0; }
.sd-mini-btn.is-primary { border-color: rgba(var(--accent-rgb), .5); background: rgba(var(--accent-rgb), .16); color: var(--accent-ink); }
.sd-mini-btn.is-danger { border-color: rgba(215, 76, 100, .38); color: var(--danger); }
</style>

<style>
html.glass-off .ai-page .ai-head.is-chat::before {
  background: var(--head-veil);
  opacity: 1;
}
html[data-theme="dark"] .ai-page .local-rec-tier.is-lite,
html.has-photo.photo-dark .ai-page .local-rec-tier.is-lite {
  background: rgba(67, 182, 141, .22);
  color: #8ee8c6;
}
html.glass-off .ai-page .chat-profile-bar,
html.glass-off .ai-page .chat-session-bar,
html.glass-off .ai-page .session-drawer {
  background: var(--surface-strong);
  border-color: var(--line);
}
html[data-theme="dark"] .ai-page .chat-session-pill-running,
html.has-photo.photo-dark .ai-page .chat-session-pill-running,
html[data-theme="dark"] .ai-page .sd-running-badge,
html.has-photo.photo-dark .ai-page .sd-running-badge {
  background: rgba(245, 189, 86, .2);
  color: #fcd88f;
}
html .ai-page .page-content { max-width: 820px; }
html.is-tablet .ai-page .page-content { max-width: 1040px; }
html.is-tablet.is-wide .ai-page .page-content { max-width: 1120px; }
html.is-tablet .ai-page .ai-head .top-bar { max-width: 1040px; }
html.is-tablet.is-wide .ai-page .ai-head .top-bar { max-width: 1120px; }
html.is-wide .ai-page .suggest { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14rpx; }
html.is-wide .ai-page .suggest-title { grid-column: 1 / -1; }
</style>
