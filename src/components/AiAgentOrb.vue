<template>
  <view v-if="orbShouldRender" class="ai-agent-orb-root">
    <!-- 悬浮球：纯 transform: translate3d 定位与缩放，绝不动 backdrop-filter / border-radius / blur -->
    <view
      ref="orbEl"
      class="aao-orb-anchor"
      :class="{
        'is-dragging': isDragging,
        'is-snapping': isSnapping,
        'is-hidden': aiRuntime.orbOpen
      }"
      :style="orbAnchorStyle"
      role="button"
      aria-label="AI 助教悬浮球：轻点打开半屏抽屉，按住可拖动贴边"
      @click="onClickOrb"
    >
      <view class="aao-orb-body" :class="{ 'is-busy': orbBusy }">
        <view class="aao-orb-aura" aria-hidden="true" />
        <view class="aao-orb-halo" aria-hidden="true" />
        <view class="aao-orb-ring" aria-hidden="true" />
        <view class="aao-orb-sphere" aria-hidden="true">
          <view class="aao-orb-pearl" />
          <view class="aao-orb-sheen" />
          <view class="aao-orb-rim" />
        </view>
        <view class="aao-orb-emblem" aria-hidden="true">
          <AppIcon class="aao-orb-icon" name="sparkles" :size="20" />
        </view>
        <view
          v-if="orbUnreadCount > 0 || orbBusy"
          class="aao-orb-dot"
          :class="{
            'is-unread': orbUnreadCount > 0,
            'is-running': orbUnreadCount === 0 && orbBusy
          }"
          aria-hidden="true"
        />
      </view>
    </view>

    <!-- 半屏透视玻璃抽屉：z-index 420 -->
    <view
      v-if="drawerMounted"
      ref="drawerMaskEl"
      class="aao-drawer-mask"
      :class="{ 'is-open': drawerOpen }"
      @click="closeDrawer"
    >
      <view
        ref="drawerEl"
        class="aao-drawer"
        :class="{ 'is-open': drawerOpen, 'is-handle-dragging': drawerDragging }"
        :style="drawerDynamicStyle"
        role="dialog"
        aria-modal="true"
        aria-label="AI 助教悬浮抽屉"
        @click.stop
      >
        <view
          ref="handleBarEl"
          class="aao-handle-bar"
          role="slider"
          aria-label="上下拖动调整抽屉高度，向下拖可最小化为悬浮球"
        >
          <view class="aao-handle" aria-hidden="true" />
        </view>

        <!-- 顶栏：模式切换胶囊 + 状态徽标 + 全屏展开 + 清空 + 关闭 -->
        <view class="aao-head">
          <view class="aao-head-left">
            <view class="aao-mode-row">
              <view class="aao-mode-switch" role="tablist" aria-label="悬浮抽屉模式切换">
                <button
                  class="aao-mode-btn"
                  :class="{ on: aiRuntime.orbMode === 'chat' }"
                  role="tab"
                  :aria-selected="aiRuntime.orbMode === 'chat'"
                  @click="switchMode('chat')"
                >
                  <text>AI 对话</text>
                  <view
                    v-if="aiRuntime.unreadChatCount > 0 && aiRuntime.orbMode !== 'chat'"
                    class="aao-mode-unread-dot"
                  />
                </button>
                <button
                  class="aao-mode-btn"
                  :class="{ on: aiRuntime.orbMode === 'story' }"
                  role="tab"
                  :aria-selected="aiRuntime.orbMode === 'story'"
                  @click="switchMode('story')"
                >
                  <text>小剧场</text>
                  <view
                    v-if="aiRuntime.unreadStoryCount > 0 && aiRuntime.orbMode !== 'story'"
                    class="aao-mode-unread-dot"
                  />
                </button>
              </view>
              <text
                v-if="aiRuntime.orbMode === 'chat'"
                class="aao-tool-badge"
                :class="{ 'is-lite': activeToolCount === 0 }"
              >{{ toolBadgeText }}</text>
            </view>

            <view v-if="aiRuntime.orbMode === 'chat'" class="aao-badge-row">
              <text
                class="aao-ctx-badge"
                :class="{ 'is-pure': !contextEnabled }"
              >{{ contextBadgeText }}</text>
              <view v-if="canSwitchEngine" class="aao-engine-row">
                <button
                  class="aao-engine-pill"
                  :class="{ on: activeEngine === 'cloud' }"
                  :disabled="generating"
                  @click="aiRuntime.setPreferredEngine('cloud')"
                >云端</button>
                <button
                  class="aao-engine-pill"
                  :class="{ on: activeEngine === 'local' }"
                  :disabled="generating"
                  @click="aiRuntime.setPreferredEngine('local')"
                >本地</button>
              </view>
              <text v-else class="aao-engine-hint">{{ engineStatusText }}</text>
            </view>

            <view v-else class="aao-badge-row">
              <text class="aao-ctx-badge">
                {{ aiRuntime.storyRunning ? '正在后台创作…' : `已存 ${aiRuntime.storyHistory.length} 篇短剧` }}
              </text>
              <view v-if="canSwitchEngine" class="aao-engine-row">
                <button
                  class="aao-engine-pill"
                  :class="{ on: activeStoryEngine === 'cloud' }"
                  :disabled="aiRuntime.storyRunning"
                  @click="aiRuntime.setStoryPreferredEngine('cloud')"
                >云端</button>
                <button
                  class="aao-engine-pill"
                  :class="{ on: activeStoryEngine === 'local' }"
                  :disabled="aiRuntime.storyRunning"
                  @click="aiRuntime.setStoryPreferredEngine('local')"
                >本地</button>
              </view>
            </view>
          </view>

          <view class="aao-head-actions">
            <button
              v-if="aiRuntime.orbMode === 'story' || settings.experimental"
              class="aao-icon-btn aao-expand-btn"
              :aria-label="aiRuntime.orbMode === 'chat' ? '全屏展开 AI 对话' : '展开小剧场'"
              @click="expandActiveMode"
            >
              <text class="aao-expand-text">全屏</text>
            </button>
            <button
              v-if="aiRuntime.orbMode === 'chat'"
              class="aao-icon-btn"
              aria-label="清空会话"
              :disabled="messages.length === 0 && !generating"
              @click="clearConversation"
            >
              <AppIcon name="trash" :size="15" />
            </button>
            <button
              class="aao-icon-btn"
              aria-label="关闭 AI 抽屉"
              @click="closeDrawer"
            >
              <AppIcon name="close" :size="17" />
            </button>
          </view>
        </view>

        <!-- 真题工坊后台状态条 -->
        <button
          v-if="examHasBgActivity || examUnreadCount > 0"
          class="aao-exam-banner"
          :class="{ 'is-ready': examUnreadCount > 0 && !examHasBgActivity }"
          @click="goExamStudio"
        >
          <view class="aao-exam-dot" :class="{ 'is-unread': examUnreadCount > 0, 'is-running': examHasBgActivity && examUnreadCount === 0 }" aria-hidden="true" />
          <text class="aao-exam-banner-text">真题工坊 · {{ examBgSummary }}</text>
          <text class="aao-exam-banner-go">查看 ›</text>
        </button>

        <!-- ═══ 模式 1：AI 对话（共享 ChatViewport + ChatComposer） ═══ -->
        <template v-if="aiRuntime.orbMode === 'chat'">
          <view class="aao-session-bar">
            <button class="aao-session-trigger" @click="toggleSessionSheet">
              <AppIcon name="list" :size="13" />
              <text class="aao-session-title">{{ aiRuntime.activeSession?.title || '新话题' }}</text>
              <text v-if="aiRuntime.sessions.length > 1" class="aao-session-count">{{ aiRuntime.sessions.length }}</text>
              <text v-if="otherSessionsRunningCount > 0" class="aao-session-run-tag">{{ otherSessionsRunningCount }} 生成中</text>
              <view v-if="otherSessionsUnreadCount > 0" class="aao-session-dot" aria-hidden="true" />
            </button>
            <button class="aao-session-new" @click="onCreateSession">
              <AppIcon name="plus" :size="12" />
              <text>新话题</text>
            </button>
          </view>

          <view v-if="sessionSheetOpen" class="aao-session-sheet">
            <view class="aao-ss-head">
              <text class="aao-ss-title">对话列表（{{ aiRuntime.sessions.length }}）</text>
              <button class="aao-ss-close" @click="closeSessionSheet">收起</button>
            </view>
            <view class="aao-ss-list">
              <view
                v-for="sess in aiRuntime.sortedSessions"
                :key="sess.id"
                class="aao-ss-item"
                :class="{ 'is-active': sess.id === aiRuntime.activeSessionId }"
                @click="onSelectSession(sess.id)"
              >
                <view v-if="renamingSessionId === sess.id" class="aao-ss-rename" @click.stop>
                  <input
                    v-model="renameDraft"
                    class="aao-ss-input"
                    :maxlength="40"
                    placeholder="输入话题名称"
                    @confirm="chatShared.confirmRenameSession"
                  />
                  <button class="aao-ss-mini is-primary" @click="chatShared.confirmRenameSession">保存</button>
                  <button class="aao-ss-mini" @click="chatShared.cancelRenameSession">取消</button>
                </view>
                <template v-else>
                  <view class="aao-ss-row">
                    <text v-if="sess.pinned" class="aao-ss-pin">📌</text>
                    <text class="aao-ss-name">{{ sess.title || '新话题' }}</text>
                    <text v-if="aiRuntime.isSessionRunning(sess.id)" class="aao-ss-running">生成中</text>
                    <view
                      v-else-if="sess.unread && sess.id !== aiRuntime.activeSessionId"
                      class="aao-ss-unread"
                      aria-hidden="true"
                    />
                  </view>
                  <view class="aao-ss-bottom">
                    <text class="aao-ss-meta">{{ sess.messages.length }} 条消息</text>
                    <view class="aao-ss-acts" @click.stop>
                      <button class="aao-ss-mini" @click="chatShared.startRenameSession(sess)">改名</button>
                      <button class="aao-ss-mini" @click="aiRuntime.togglePinSession(sess.id)">{{ sess.pinned ? '取消置顶' : '置顶' }}</button>
                      <button class="aao-ss-mini is-danger" @click="onDeleteSession(sess.id)">删除</button>
                    </view>
                  </view>
                </template>
              </view>
            </view>
          </view>

          <view class="aao-quick-row">
            <button
              v-for="q in quickPrompts"
              :key="q"
              class="aao-quick-chip"
              :disabled="generating"
              @click="onQuickPrompt(q)"
            >{{ q }}</button>
          </view>

          <view class="aao-msg-stage">
            <view ref="msgListEl" class="aao-msg-list" @scroll="chatScroll.updateFromScroll">
              <ChatViewport
                ref="viewportRef"
                :messages="messages"
                variant="orb"
                :generating="generating"
                :status-text="aiRuntime.chatStatusText"
                :speaking-msg-id="speakingId"
                :is-favorited="chatShared.isReplyFavorited"
                @retry="retryLastFailed"
                @click-receipt="chatShared.onClickReceipt"
                @undo-receipt="chatShared.undoReceipt"
                @open-source="chatShared.openOrCopySource"
                @toggle-favorite="chatShared.toggleFavoriteReply"
                @toggle-speak="toggleSpeakReply"
                @copy="(text) => chatShared.copyPlainText(text, '已复制回复')"
                @import-exam="chatShared.importReadingToExam"
                @continue="continueMessage"
              >
                <template #empty>
                  <view class="aao-empty">
                    <view class="aao-empty-icon">
                      <AppIcon name="sparkles" :size="20" />
                    </view>
                    <text class="aao-empty-title">
                      {{ hasAnyEngine ? '随时问我，与全屏对话实时同步' : '还未连接可用 AI 引擎' }}
                    </text>
                    <text class="aao-empty-sub">
                      {{
                        hasAnyEngine
                          ? (contextEnabled ? '已自动挂载上方页面视野，收起抽屉后台仍继续回复。' : '当前为纯净对话模式，不会读取当前页面或题干。')
                          : '请先在「AI」页开启联网总开关并配置云端 API，或加载离线 GGUF 本地模型。'
                      }}
                    </text>
                  </view>
                </template>
              </ChatViewport>
            </view>
            <button
              v-if="!autoFollow && messages.length > 0"
              class="aao-scroll-bottom-pill"
              aria-label="回到底部"
              @touchstart.prevent="chatScroll.onTapScrollBottom"
              @mousedown.prevent
              @click.prevent="chatScroll.onTapScrollBottom"
            >回到底部 ↓</button>
          </view>

          <ChatComposer
            v-model="inputText"
            v-model:focused="inputFocused"
            variant="orb"
            :generating="generating"
            :can-send="canSend"
            :max-length="800"
            placeholder="问难句、拍题识图，或说“帮我收藏这个词”…"
            :web-search-active="webSearchActive"
            :web-search-configured="webSearchConfigured"
            :show-effort="lab.ai.provider === 'cloud'"
            :effort-active="currentEffort !== 'auto'"
            :effort-label="currentEffortLabel"
            :pending-images="pendingImages"
            :image-menu-open="imageMenuOpen"
            :uploading-image="uploadingImage"
            :vision-supported="visionSupported"
            @submit="onSend"
            @stop="stopGeneration"
            @toggle-web-search="chatShared.toggleWebSearch"
            @cycle-effort="chatShared.cycleReasoningEffort"
            @click-image-btn="chatShared.onClickImageBtn"
            @pick-images="chatShared.pickImages"
            @remove-image="chatShared.removePendingImage"
            @quick-image-send="onQuickImageSend"
          />
        </template>

        <!-- ═══ 模式 2：内嵌魔性串词小剧场 ═══ -->
        <template v-else>
          <view class="aao-story-scroll">
            <view class="aao-story-style-row">
              <button
                v-for="opt in styleOptions"
                :key="opt.value"
                class="aao-story-style-pill"
                :class="{ on: aiRuntime.storyStyle === opt.value }"
                @click="aiRuntime.setStoryStyle(opt.value)"
              >{{ opt.label }}</button>
            </view>

            <view class="aao-story-words-head">
              <text class="aao-story-label">本场主角词（{{ aiRuntime.storyWordPool.length }}）</text>
              <button
                class="aao-story-swap"
                :disabled="aiRuntime.storyRunning"
                @click="refreshStoryBatch"
              >
                <AppIcon name="shuffle" :size="12" />
                <text>换一批</text>
              </button>
            </view>
            <view v-if="aiRuntime.storyWordPool.length > 0" class="aao-story-word-bar">
              <button
                v-for="item in aiRuntime.storyWordPool"
                :key="item.id"
                class="aao-story-word-chip"
                :class="{ 'is-selected': isStoryWordSelected(item.id) }"
                @click="toggleStoryWord(item)"
              >{{ item.word }}</button>
            </view>

            <view v-if="aiRuntime.storyError" class="aao-story-err">
              <text class="aao-story-err-text">{{ aiRuntime.storyError }}</text>
            </view>

            <view v-if="activeStoryText || aiRuntime.storyRunning" class="aao-story-card">
              <view class="aao-story-card-head">
                <view class="aao-story-head-tags">
                  <text class="aao-story-style-tag">{{ storyStyleLabel(aiRuntime.storyStyle) }}</text>
                  <text
                    v-for="roleName in activeStoryLoreNames"
                    :key="`orb-cur-${roleName}`"
                    class="aao-story-role-tag"
                  >🎭 {{ roleName }}</text>
                </view>
                <text v-if="aiRuntime.storyRunning" class="aao-story-streaming">创作中…</text>
                <view v-else-if="activeStoryText" class="aao-story-card-acts">
                  <button
                    class="aao-msg-act-btn"
                    :class="{ 'is-fav': isStoryCardFavorited(currentStoryRecord) }"
                    @click="toggleFavoriteStoryCard(currentStoryRecord)"
                  >{{ isStoryCardFavorited(currentStoryRecord) ? '★ 已收藏' : '☆ 收藏' }}</button>
                  <button
                    class="aao-msg-act-btn"
                    :class="{ 'is-active': speakingId === 'story_cur' }"
                    @click="toggleReadStoryText(activeStoryText, 'story_cur')"
                  >{{ speakingId === 'story_cur' ? '停止' : '朗读' }}</button>
                  <button
                    class="aao-msg-act-btn"
                    @click="chatShared.copyPlainText(activeStoryText, '短剧已复制')"
                  >复制</button>
                </view>
              </view>

              <view v-if="aiRuntime.storyRunning && !activeStoryText" class="aao-thinking">
                <text class="aao-thinking-text">正在构思魔性剧情</text>
                <view class="aao-dot" />
                <view class="aao-dot aao-dot-2" />
                <view class="aao-dot aao-dot-3" />
              </view>
              <view v-else class="aao-story-body">
                <template v-for="(seg, sIdx) in storySegments" :key="sIdx">
                  <button
                    v-if="seg.word"
                    class="aao-inline-word"
                    :class="{ 'is-active': isStoryWordSelected(seg.word.id) }"
                    @click="toggleStoryWord(seg.word)"
                  >{{ seg.text }}</button>
                  <text v-else class="aao-inline-text">{{ seg.text }}</text>
                </template>
                <text v-if="aiRuntime.storyRunning" class="aao-cursor" aria-hidden="true">▍</text>
              </view>
            </view>

            <view v-else class="aao-empty aao-story-empty">
              <text class="aao-empty-title">边刷词边听魔性小剧场</text>
              <text class="aao-empty-sub">点击下方「开始生成」，收起抽屉也能在后台继续写完。</text>
            </view>

            <view v-if="selectedStoryWords.length > 0" class="aao-story-detail-list">
              <view
                v-for="w in selectedStoryWords"
                :key="w.id"
                class="aao-story-detail-card"
              >
                <view class="aao-story-detail-top">
                  <view class="aao-story-detail-info">
                    <text class="aao-story-detail-word">{{ w.word }}</text>
                    <text v-if="w.phonetic" class="aao-story-detail-ph">{{ w.phonetic }}</text>
                  </view>
                  <view class="aao-story-detail-btns">
                    <button
                      class="aao-msg-act-btn"
                      :class="{ 'is-active': speakingId === `w_${w.id}` }"
                      @click="playSingleWord(w)"
                    >
                      <AppIcon name="volume" :size="12" />
                    </button>
                    <button
                      class="aao-msg-act-btn"
                      @click="removeStoryWord(w.id)"
                    >
                      <AppIcon name="close" :size="12" />
                    </button>
                  </view>
                </view>
                <text class="aao-story-detail-mean">{{ w.pos ? `${w.pos} ` : '' }}{{ w.meaning }}</text>
                <text v-if="rareInfoFor(w.word)" class="aao-story-rare">
                  僻义：{{ rareInfoFor(w.word)!.highlight }}（{{ rareInfoFor(w.word)!.tip }}）
                </text>
              </view>
            </view>

            <view v-if="aiRuntime.storyHistory.length > 0" class="aao-story-history">
              <view class="aao-story-words-head">
                <text class="aao-story-label">往期短剧（{{ aiRuntime.storyHistory.length }}）</text>
              </view>
              <view
                v-for="rec in aiRuntime.storyHistory"
                :key="rec.id"
                class="aao-hist-item"
              >
                <view class="aao-hist-head" @click="toggleHistoryItem(rec.id)">
                  <text class="aao-story-style-tag">{{ storyStyleLabel(rec.style) }}</text>
                  <text
                    v-for="roleName in (rec.loreNames || [])"
                    :key="`orb-h-${rec.id}-${roleName}`"
                    class="aao-story-role-tag"
                  >🎭 {{ roleName }}</text>
                  <text class="aao-hist-preview">{{ previewStory(rec.content) }}</text>
                </view>
                <view v-if="expandedHistoryId === rec.id" class="aao-hist-body">
                  <text class="aao-hist-full">{{ rec.content }}</text>
                  <view class="aao-story-card-acts">
                    <button
                      class="aao-msg-act-btn"
                      :class="{ 'is-fav': isStoryCardFavorited(rec) }"
                      @click.stop="toggleFavoriteStoryCard(rec)"
                    >{{ isStoryCardFavorited(rec) ? '★ 已收藏' : '☆ 收藏' }}</button>
                    <button
                      class="aao-msg-act-btn"
                      :class="{ 'is-active': speakingId === `hist_${rec.id}` }"
                      @click.stop="toggleReadStoryText(rec.content, `hist_${rec.id}`)"
                    >{{ speakingId === `hist_${rec.id}` ? '停止' : '朗读' }}</button>
                    <button
                      class="aao-msg-act-btn"
                      @click.stop="chatShared.copyPlainText(rec.content, '短剧已复制')"
                    >复制</button>
                  </view>
                </view>
              </view>
            </view>
          </view>

          <view class="aao-story-footer">
            <button
              v-if="aiRuntime.storyRunning"
              class="aao-story-main-btn is-stop"
              @click="aiRuntime.stopStoryGeneration()"
            >停止生成</button>
            <template v-else>
              <button
                class="aao-story-sec-btn"
                :disabled="!aiRuntime.storyWordPool.length"
                @click="copyStoryPrompt"
              >复制 Prompt</button>
              <button
                class="aao-story-main-btn"
                :disabled="!aiRuntime.storyWordPool.length || !hasAnyEngine"
                @click="startStoryGen"
              >{{ activeStoryText ? '再来一篇' : '开始生成' }}</button>
            </template>
          </view>
        </template>
      </view>
    </view>
  </view>
  <!-- 全局常驻小剧场弹窗 -->
  <StoryTheaterModal :open="aiRuntime.storyGlobalOpen" @close="aiRuntime.closeStoryModal()" />
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import ChatComposer from '@/components/chat/ChatComposer.vue';
import ChatViewport from '@/components/chat/ChatViewport.vue';
import StoryTheaterModal from '@/components/StoryTheaterModal.vue';
import { useChatScroll } from '@/composables/useChatScroll';
import { useChatShared } from '@/composables/useChatShared';
import { useTTS } from '@/composables/useTTS';
import { getRareMeaning } from '@/data/rareMeanings';
import { useAiContextStore } from '@/stores/aiContext';
import { useAiRuntimeStore, type AiRuntimeMessage } from '@/stores/aiRuntime';
import { useExamStore } from '@/stores/exam';
import { useLabStore } from '@/stores/lab';
import { useProgressStore } from '@/stores/progress';
import { useSettingsStore } from '@/stores/settings';
import { useBackOverlay } from '@/utils/backNav';
import { stripMarkdownForSpeech } from '@/utils/chatHelpers';
import { clampOrbPosition, snapOrbToEdge, type OrbPoint } from '@/utils/musicOrbMotion';
import { useScrollLock } from '@/utils/scrollLock';
import type { WordItem } from '@/utils/quiz';
import {
  STORY_STYLE_OPTIONS,
  buildStoryPrompt,
  parseStorySegments,
  resolveStoryLoreCards,
  type StoryRecord,
  type StoryStyle
} from '@/utils/storyTheater';

const POSITION_KEY = 'ky_v1_ai_orb_position';
const ORB_SIZE = 48;
const EDGE_MARGIN = 10;
const DRAG_THRESHOLD_PX = 7;

const quickPrompts = [
  '拆解当前难句',
  '为什么选这题',
  '给我做学情诊断',
  '帮我收藏重点词'
];

const sharedPos = ref<OrbPoint | null>(null);

const settings = useSettingsStore();
const lab = useLabStore();
const progress = useProgressStore();
const exam = useExamStore();
const aiContext = useAiContextStore();
const aiRuntime = useAiRuntimeStore();
const { speak, stop: stopTTS } = useTTS();

const orbEl = ref<HTMLElement | null>(null);
const drawerMaskEl = ref<HTMLElement | null>(null);
const drawerEl = ref<HTMLElement | null>(null);
const handleBarEl = ref<HTMLElement | null>(null);
const msgListEl = ref<HTMLElement | null>(null);
const viewportRef = ref<InstanceType<typeof ChatViewport> | null>(null);

const isDragging = ref(false);
const isSnapping = ref(false);
const drawerMounted = ref(false);
const drawerOpen = ref(false);

/* ── 抽屉顶部拖动杠：三档吸附（56vh / 82vh / 92vh）+ 下滑最小化 ── */
type DrawerHeightTier = 'half' | 'tall' | 'full';
const DRAWER_TIER_VH: Record<DrawerHeightTier, number> = {
  half: 56,
  tall: 82,
  full: 92
};
const DISMISS_DRAG_PX = 88;
const drawerTier = ref<DrawerHeightTier>('half');
const drawerDragging = ref(false);
const drawerDragHeightPx = ref<number | null>(null);
const drawerDragTranslateY = ref(0);

const drawerDynamicStyle = computed<Record<string, string>>(() => {
  const style: Record<string, string> = {
    height: drawerDragHeightPx.value !== null
      ? `${Math.round(drawerDragHeightPx.value)}px`
      : `${DRAWER_TIER_VH[drawerTier.value]}vh`
  };
  if (drawerDragging.value && drawerDragTranslateY.value > 0) {
    style.transform = `translate3d(0, calc(${Math.round(drawerDragTranslateY.value)}px - var(--keyboard-height, 0px)), 0)`;
  }
  return style;
});

const inputText = ref('');
const inputFocused = ref(false);
const sessionSheetOpen = ref(false);
const speakingId = ref('');
const selectedStoryWords = ref<WordItem[]>([]);
const expandedHistoryId = ref('');

let ttsToken = 0;
let drawerUnmountTimer: ReturnType<typeof setTimeout> | null = null;
let snapTimer: ReturnType<typeof setTimeout> | null = null;
let rafOpenId = 0;

/* ── 统一状态映射 ── */
const styleOptions = STORY_STYLE_OPTIONS;
const messages = computed(() => aiRuntime.messages);
const generating = computed(() => aiRuntime.sending);
const orbShouldRender = computed(() => settings.aiOrbEffectiveEnabled && aiRuntime.orbVisibleToUser);
const hasCloud = computed(() => lab.cloudReady && lab.ai.network === true);
const hasLocal = computed(() => lab.localLoaded);
const hasAnyEngine = computed(() => hasCloud.value || hasLocal.value);
const canSwitchEngine = computed(() => hasCloud.value && hasLocal.value);
const activeEngine = computed(() => aiRuntime.activeChatEngine);
const activeStoryEngine = computed(() => aiRuntime.activeStoryEngine);

function isCurrentPageExam(): boolean {
  try {
    if (typeof getCurrentPages === 'function') {
      const pages = getCurrentPages();
      const top = pages[pages.length - 1] as { route?: string } | undefined;
      return String(top?.route || '').includes('pages/exam/exam');
    }
  } catch {
    // 忽略非 uni 环境异常
  }
  return false;
}

const chatShared = useChatShared({
  source: 'orb',
  getEngine: () => activeEngine.value,
  isPasteActive: () => aiRuntime.orbOpen && aiRuntime.orbMode === 'chat',
  onBeforeNavigate: closeDrawer,
  onExamPendingImportInPlace: () => {
    if (!isCurrentPageExam()) return false;
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('ky-exam-pending-import'));
    }
    return true;
  }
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

const canSend = computed(() => !generating.value && !uploadingImage.value && (inputText.value.trim().length > 0 || pendingImages.value.length > 0));

/* ── 悬浮球聚合真题工坊后台运行态与未读红点 ── */
const examHasBgActivity = computed(() =>
  Boolean((exam as { hasBackgroundActivity?: boolean }).hasBackgroundActivity ?? (exam.generating || exam.grading))
);
const examUnreadCount = computed(() => {
  const total = (exam as { totalUnreadCount?: number }).totalUnreadCount;
  if (typeof total === 'number') return total;
  return (exam.unreadReadyCount || 0) + ((exam as { unreadGradedCount?: number }).unreadGradedCount || 0);
});
const examBgSummary = computed(() => {
  const text = (exam as { backgroundSummaryText?: string }).backgroundSummaryText;
  if (typeof text === 'string' && text.trim()) return text.trim();
  if (exam.generating) return '后台出题中…';
  if (exam.grading) return '后台精批中…';
  if (examUnreadCount.value > 0) return '新真题/精批已就绪 · 点击查看';
  return '';
});
const orbBusy = computed(() => aiRuntime.hasBackgroundActivity || examHasBgActivity.value);
const orbUnreadCount = computed(() =>
  aiRuntime.totalUnreadCount + aiRuntime.unreadStoryCount + examUnreadCount.value
);

function goExamStudio() {
  closeDrawer();
  if (isCurrentPageExam()) return;
  uni.navigateTo({ url: '/pages/exam/exam' });
}

const engineStatusText = computed(() => {
  if (hasCloud.value) return '云端通道就绪';
  if (hasLocal.value) return '本地离线模型就绪';
  if (lab.ai.provider === 'cloud' && !lab.ai.network) return '联网总开关已关闭';
  return '未连接 AI 引擎';
});

const contextEnabled = computed(() => settings.aiFeatures.aiCurrentContext !== false);
const contextBadgeText = computed(() =>
  contextEnabled.value ? aiContext.contextBadge : '纯净对话（未读上下文）'
);
const toolBadgeText = computed(() =>
  activeToolCount.value === 0 ? '零工具极简' : `${activeToolCount.value}/${totalToolCount} 工具`
);

const orbAnchorStyle = computed<Record<string, string>>(() => {
  const pos = sharedPos.value ?? computeDefaultPosition();
  return {
    transform: `translate3d(${pos.x.toFixed(1)}px, ${pos.y.toFixed(1)}px, 0)`
  };
});

/* ── 共享流式自动跟随引擎（与 AiPanel 严格一致） ── */
function resolveDomEl(elRef: { value: unknown }, fallbackSelector: string): HTMLElement | null {
  const raw = elRef.value as { $el?: unknown } | null;
  if (raw instanceof HTMLElement) return raw;
  if (raw?.$el instanceof HTMLElement) return raw.$el;
  return typeof document !== 'undefined'
    ? (document.querySelector(fallbackSelector) as HTMLElement | null)
    : null;
}

function resolveMsgListEl(): HTMLElement | null {
  return resolveDomEl(msgListEl, '.aao-msg-list');
}

const chatScroll = useChatScroll({
  isActive: () => drawerOpen.value && aiRuntime.orbMode === 'chat',
  getDistanceFromBottom: () => {
    const el = resolveMsgListEl();
    if (!el) return 0;
    return Math.max(0, el.scrollHeight - el.scrollTop - el.clientHeight);
  },
  scrollHostToBottom: (smooth) => {
    const el = resolveMsgListEl();
    if (!el) return;
    if (smooth && typeof el.scrollTo === 'function') {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    } else {
      el.scrollTop = el.scrollHeight;
    }
  },
  rafFollowUp: true
});
const autoFollow = chatScroll.autoFollow;

function bindMsgResizeObserver() {
  const content = viewportRef.value?.getRootEl()
    ?? (typeof document !== 'undefined' ? document.querySelector<HTMLElement>('.aao-msg-content') : null);
  chatScroll.bindResizeObserver([content, resolveMsgListEl()]);
}

function scrollToBottom(force = false, smooth = false) {
  if (!force && (!aiRuntime.orbOpen || aiRuntime.orbMode !== 'chat')) return;
  void chatScroll.scrollToEnd(force, smooth);
}

/* ── 内嵌小剧场衍生状态 ── */
const activeStoryText = computed(() =>
  aiRuntime.storyStreamText || aiRuntime.storyCurrent?.content || ''
);

const currentStoryRecord = computed<StoryRecord | null>(() => {
  const content = activeStoryText.value.trim();
  if (!content) return null;
  if (aiRuntime.storyCurrent && aiRuntime.storyCurrent.content.trim() === content) {
    return aiRuntime.storyCurrent;
  }
  return {
    id: aiRuntime.storyCurrent?.id || `story_orb_${aiRuntime.storyStyle}_${content.length}`,
    createdAt: aiRuntime.storyCurrent?.createdAt || Date.now(),
    style: aiRuntime.storyStyle,
    wordIds: aiRuntime.storyWordPool.map((w) => w.id),
    words: aiRuntime.storyWordPool.map((w) => w.word),
    content
  };
});

const storySegments = computed(() =>
  parseStorySegments(activeStoryText.value, aiRuntime.storyWordPool)
);

function storyStyleLabel(style: StoryStyle): string {
  return styleOptions.find((item) => item.value === style)?.label ?? '魔性剧场';
}

function previewStory(content: string): string {
  const flat = String(content || '').replace(/\s+/g, ' ').trim();
  return flat.length > 28 ? `${flat.slice(0, 28)}…` : flat;
}

function isStoryWordSelected(id: number): boolean {
  return selectedStoryWords.value.some((w) => w.id === id);
}

function toggleStoryWord(word: WordItem) {
  const idx = selectedStoryWords.value.findIndex((w) => w.id === word.id);
  if (idx >= 0) selectedStoryWords.value.splice(idx, 1);
  else selectedStoryWords.value.push(word);
}

function removeStoryWord(id: number) {
  selectedStoryWords.value = selectedStoryWords.value.filter((w) => w.id !== id);
}

function rareInfoFor(word: string) {
  return getRareMeaning(word);
}

function refreshStoryBatch() {
  selectedStoryWords.value = [];
  aiRuntime.refreshStoryWords();
}

const activeStoryLoreCards = computed(() =>
  resolveStoryLoreCards(aiRuntime.storySelectedLoreIds, exam.loreCards)
);

const activeStoryLoreNames = computed<string[]>(() => {
  if (aiRuntime.storyRunning) {
    return activeStoryLoreCards.value.map((c) => c.keyword);
  }
  const cur = aiRuntime.storyCurrent;
  if (cur && cur.content.trim() === activeStoryText.value.trim() && Array.isArray(cur.loreNames)) {
    return cur.loreNames;
  }
  return activeStoryLoreCards.value.map((c) => c.keyword);
});

function startStoryGen() {
  selectedStoryWords.value = [];
  if (!exam.loaded) exam.init();
  void aiRuntime.generateStory([...aiRuntime.storyWordPool], aiRuntime.storyStyle, {
    engine: activeStoryEngine.value,
    loreCards: resolveStoryLoreCards(aiRuntime.storySelectedLoreIds, exam.loreCards)
  });
}

function copyStoryPrompt() {
  if (!aiRuntime.storyWordPool.length) return;
  if (!exam.loaded) exam.init();
  const built = buildStoryPrompt(
    aiRuntime.storyWordPool,
    aiRuntime.storyStyle,
    resolveStoryLoreCards(aiRuntime.storySelectedLoreIds, exam.loreCards)
  );
  void chatShared.copyPlainText(built.combinedPrompt, 'Prompt 已复制');
}

function toggleHistoryItem(id: string) {
  expandedHistoryId.value = expandedHistoryId.value === id ? '' : id;
}

function isStoryCardFavorited(rec: StoryRecord | null): boolean {
  if (!rec) return false;
  return progress.isStoryFavorite(rec.id) || progress.isStoryFavorite(rec.content);
}

function toggleFavoriteStoryCard(rec: StoryRecord | null) {
  if (!rec) return;
  if (!progress.loaded) progress.init();
  const added = progress.toggleFavoriteStory(rec);
  uni.showToast({ title: added ? '已收藏短剧' : '已取消收藏', icon: 'none', duration: 1200 });
}

/* ── 朗读 ── */
function stopSpeaking() {
  ttsToken += 1;
  speakingId.value = '';
  stopTTS();
}

function toggleSpeakReply(msg: AiRuntimeMessage) {
  if (speakingId.value === msg.id) {
    stopSpeaking();
    return;
  }
  const text = stripMarkdownForSpeech(msg.content);
  if (!text) return;
  const token = ++ttsToken;
  speakingId.value = msg.id;
  void speak(text, { lang: 'zh', awaitEnd: true, silent: false })
    .catch(() => undefined)
    .finally(() => {
      if (token === ttsToken && speakingId.value === msg.id) speakingId.value = '';
    });
}

function toggleReadStoryText(rawText: string, key: string) {
  if (speakingId.value === key) {
    stopSpeaking();
    return;
  }
  const text = stripMarkdownForSpeech(rawText);
  if (!text) return;
  const token = ++ttsToken;
  speakingId.value = key;
  void speak(text, { lang: 'zh', awaitEnd: true, silent: false })
    .catch(() => undefined)
    .finally(() => {
      if (token === ttsToken && speakingId.value === key) speakingId.value = '';
    });
}

function playSingleWord(w: WordItem) {
  const key = `w_${w.id}`;
  const token = ++ttsToken;
  speakingId.value = key;
  void speak(w.word, { lang: 'en', silent: false })
    .catch(() => undefined)
    .finally(() => {
      if (token === ttsToken && speakingId.value === key) speakingId.value = '';
    });
}

/* ── 模式切换 & 形态无损切换 ── */
function switchMode(mode: 'chat' | 'story') {
  aiRuntime.setOrbMode(mode);
  if (mode === 'story' && aiRuntime.storyWordPool.length === 0) {
    aiRuntime.refreshStoryWords();
  }
  if (mode === 'chat') {
    scrollToBottom(true);
    void nextTick(() => bindMsgResizeObserver());
  }
}

function expandActiveMode() {
  stopSpeaking();
  if (aiRuntime.orbMode === 'story') {
    aiRuntime.closeOrb();
    aiRuntime.openStoryModal();
    return;
  }
  aiRuntime.expandOrbToFullScreenAi();
}

function openDrawer() {
  aiRuntime.openOrb();
}

function closeDrawer() {
  stopSpeaking();
  imageMenuOpen.value = false;
  closeSessionSheet();
  aiRuntime.closeOrb();
}

function toggleSessionSheet() {
  imageMenuOpen.value = false;
  renamingSessionId.value = '';
  sessionSheetOpen.value = !sessionSheetOpen.value;
}

function closeSessionSheet() {
  renamingSessionId.value = '';
  sessionSheetOpen.value = false;
}

function onCreateSession() {
  stopSpeaking();
  aiRuntime.createSession();
  closeSessionSheet();
  scrollToBottom(true);
}

function onSelectSession(sessionId: string) {
  stopSpeaking();
  aiRuntime.switchSession(sessionId);
  closeSessionSheet();
  scrollToBottom(true);
}

async function onDeleteSession(sessionId: string) {
  stopSpeaking();
  await aiRuntime.deleteSession(sessionId);
}

async function onQuickImageSend(promptText: string) {
  if (generating.value || uploadingImage.value || pendingImages.value.length === 0) return;
  imageMenuOpen.value = false;
  const imgs = [...pendingImages.value];
  const prevCount = aiRuntime.messages.length;
  scrollToBottom(true);
  const sendTask = aiRuntime.sendMessage(promptText, {
    engine: activeEngine.value,
    source: 'orb',
    images: imgs
  });
  if (aiRuntime.sending || aiRuntime.messages.length > prevCount) {
    pendingImages.value = [];
    inputText.value = '';
  }
  await sendTask;
  scrollToBottom(false);
}

async function clearConversation() {
  stopSpeaking();
  await aiRuntime.clearChat(aiRuntime.activeSessionId);
}

function stopGeneration() {
  aiRuntime.stopChat();
}

function onQuickPrompt(text: string) {
  inputText.value = text;
  if (hasAnyEngine.value) {
    void onSend();
  }
}

async function onSend(arg?: unknown) {
  const forceInterrupt = arg === true;
  const prompt = inputText.value.trim();
  const imgs = [...pendingImages.value];
  if (!prompt && imgs.length === 0) return;
  if ((generating.value && !forceInterrupt) || uploadingImage.value) return;
  imageMenuOpen.value = false;
  const prevCount = aiRuntime.messages.length;
  scrollToBottom(true);
  const sendTask = aiRuntime.sendMessage(prompt, {
    engine: activeEngine.value,
    source: 'orb',
    forceInterrupt,
    ...(imgs.length > 0 ? { images: imgs } : {})
  });
  if (aiRuntime.sending || aiRuntime.messages.length > prevCount) {
    inputText.value = '';
    pendingImages.value = [];
  }
  await sendTask;
  scrollToBottom(false);
}

async function retryLastFailed() {
  if (generating.value) return;
  scrollToBottom(true);
  await aiRuntime.retryLastFailed({
    engine: activeEngine.value,
    source: 'orb'
  });
  scrollToBottom(false);
}

async function continueMessage(msgId: string) {
  if (generating.value) return;
  await aiRuntime.continueMessage(msgId, {
    engine: activeEngine.value,
    source: 'orb'
  });
  scrollToBottom(false);
}

/* ── 纯 GPU 全屏自由拖动与边缘吸附（与音乐悬浮球统一边界算法，零上下空气墙） ── */
function viewportSize(): { vw: number; vh: number } {
  if (typeof window === 'undefined') return { vw: 390, vh: 844 };
  return {
    vw: window.innerWidth || 390,
    vh: window.innerHeight || 844
  };
}

function orbSize(): { width: number; height: number } {
  const rect = resolveOrbEl()?.getBoundingClientRect();
  return {
    width: rect && rect.width > 0 ? rect.width : ORB_SIZE,
    height: rect && rect.height > 0 ? rect.height : ORB_SIZE
  };
}

function computeDefaultPosition(): OrbPoint {
  const { vw, vh } = viewportSize();
  const { width, height } = orbSize();
  return clampOrbPosition(
    { x: Math.max(EDGE_MARGIN, vw - width - EDGE_MARGIN), y: vh * 0.22 },
    vw,
    vh,
    width,
    height,
    EDGE_MARGIN
  );
}

function clampPoint(p: OrbPoint): OrbPoint {
  const { vw, vh } = viewportSize();
  const { width, height } = orbSize();
  return clampOrbPosition(p, vw, vh, width, height, EDGE_MARGIN);
}

function snapPoint(p: OrbPoint): OrbPoint {
  const { vw, vh } = viewportSize();
  const { width, height } = orbSize();
  return snapOrbToEdge(p, vw, vh, width, height, EDGE_MARGIN, 0).point;
}

function restorePosition() {
  if (sharedPos.value) {
    sharedPos.value = snapPoint(sharedPos.value);
    return;
  }
  try {
    const saved = uni.getStorageSync(POSITION_KEY) as OrbPoint | '';
    if (saved && typeof saved === 'object' && Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
      sharedPos.value = snapPoint(saved);
      return;
    }
  } catch {
    // 忽略异常
  }
  sharedPos.value = computeDefaultPosition();
}

function persistPosition(p: OrbPoint) {
  try {
    uni.setStorageSync(POSITION_KEY, { x: Math.round(p.x), y: Math.round(p.y) });
  } catch {
    // 忽略异常
  }
}

function resolveOrbEl(): HTMLElement | null {
  return resolveDomEl(orbEl, '.aao-orb-anchor');
}

let boundEl: HTMLElement | null = null;
let activeTouchId: number | null = null;
let mouseDragging = false;
let startX = 0;
let startY = 0;
let originX = 0;
let originY = 0;
let moved = false;
let ignoreClickUntil = 0;
const TOUCH_OPTS: AddEventListenerOptions = { passive: false, capture: true };

function startDrag(clientX: number, clientY: number) {
  if (snapTimer !== null) {
    clearTimeout(snapTimer);
    snapTimer = null;
  }
  isSnapping.value = false;
  const cur = sharedPos.value ?? computeDefaultPosition();
  sharedPos.value = cur;
  startX = clientX;
  startY = clientY;
  originX = cur.x;
  originY = cur.y;
  moved = false;
}

function moveDrag(clientX: number, clientY: number) {
  const dx = clientX - startX;
  const dy = clientY - startY;
  if (!moved && Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
  if (!moved) {
    moved = true;
    isDragging.value = true;
  }
  sharedPos.value = clampPoint({ x: originX + dx, y: originY + dy });
}

function endDrag(cancelled: boolean) {
  const wasDrag = moved;
  moved = false;
  isDragging.value = false;
  ignoreClickUntil = Date.now() + 420;
  if (wasDrag) {
    const snapped = snapPoint(sharedPos.value ?? computeDefaultPosition());
    isSnapping.value = true;
    sharedPos.value = snapped;
    persistPosition(snapped);
    snapTimer = setTimeout(() => {
      snapTimer = null;
      isSnapping.value = false;
    }, 260);
  } else if (!cancelled) {
    openDrawer();
  }
}

function findTouch(ev: TouchEvent): Touch | null {
  if (activeTouchId === null) return null;
  for (const list of [ev.touches, ev.changedTouches]) {
    for (let i = 0; i < list.length; i += 1) {
      if (list[i].identifier === activeTouchId) return list[i];
    }
  }
  return null;
}

function onTouchStart(ev: TouchEvent) {
  ev.stopPropagation();
  if (ev.cancelable) ev.preventDefault();
  if (activeTouchId !== null) return;
  const t = ev.touches[0] || ev.changedTouches[0];
  if (!t) return;
  activeTouchId = t.identifier;
  startDrag(t.clientX, t.clientY);
}

function onTouchMove(ev: TouchEvent) {
  ev.stopPropagation();
  if (ev.cancelable) ev.preventDefault();
  const t = findTouch(ev);
  if (!t) return;
  moveDrag(t.clientX, t.clientY);
}

function finishTouch(ev: TouchEvent, cancelled: boolean) {
  ev.stopPropagation();
  if (ev.cancelable) ev.preventDefault();
  if (activeTouchId === null || !findTouch(ev)) return;
  activeTouchId = null;
  endDrag(cancelled);
}

function onTouchEnd(ev: TouchEvent) { finishTouch(ev, false); }
function onTouchCancel(ev: TouchEvent) { finishTouch(ev, true); }

function onMouseDown(ev: MouseEvent) {
  if (ev.button !== 0) return;
  mouseDragging = true;
  startDrag(ev.clientX, ev.clientY);
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mouseup', onMouseUp);
}

function onMouseMove(ev: MouseEvent) {
  if (!mouseDragging) return;
  moveDrag(ev.clientX, ev.clientY);
}

function onMouseUp() {
  if (!mouseDragging) return;
  mouseDragging = false;
  window.removeEventListener('mousemove', onMouseMove);
  window.removeEventListener('mouseup', onMouseUp);
  endDrag(false);
}

function onClickOrb() {
  if (Date.now() < ignoreClickUntil) {
    ignoreClickUntil = 0;
    return;
  }
  openDrawer();
}

function bindPointerListeners() {
  const el = resolveOrbEl();
  if (!el || el === boundEl) return;
  unbindPointerListeners();
  boundEl = el;
  el.addEventListener('touchstart', onTouchStart, TOUCH_OPTS);
  el.addEventListener('touchmove', onTouchMove, TOUCH_OPTS);
  el.addEventListener('touchend', onTouchEnd, TOUCH_OPTS);
  el.addEventListener('touchcancel', onTouchCancel, TOUCH_OPTS);
  el.addEventListener('mousedown', onMouseDown);
}

function unbindPointerListeners() {
  if (boundEl) {
    boundEl.removeEventListener('touchstart', onTouchStart, true);
    boundEl.removeEventListener('touchmove', onTouchMove, true);
    boundEl.removeEventListener('touchend', onTouchEnd, true);
    boundEl.removeEventListener('touchcancel', onTouchCancel, true);
    boundEl.removeEventListener('mousedown', onMouseDown);
    boundEl = null;
  }
  if (typeof window !== 'undefined') {
    window.removeEventListener('mousemove', onMouseMove);
    window.removeEventListener('mouseup', onMouseUp);
  }
}

function onViewportResize() {
  if (sharedPos.value) {
    sharedPos.value = snapPoint(sharedPos.value);
  }
}

/* ── 抽屉顶部拖动杠纵向手势（先 blur 防误弹键盘） ── */
let boundHandleEl: HTMLElement | null = null;
let handleTouchId: number | null = null;
let handleMouseActive = false;
let handleStartY = 0;
let handleStartHeightPx = 0;
let handleLastY = 0;
let handleLastTime = 0;
let handleVelocityY = 0;

function tierHeightPx(tier: DrawerHeightTier): number {
  const { vh } = viewportSize();
  return (DRAWER_TIER_VH[tier] / 100) * vh;
}

function blurOrbInput() {
  inputFocused.value = false;
  if (typeof document === 'undefined') return;
  const active = document.activeElement as HTMLElement | null;
  if (active && (active.tagName === 'TEXTAREA' || active.tagName === 'INPUT' || active.closest?.('.aao-input'))) {
    active.blur();
  }
  const textarea = document.querySelector('.ai-agent-orb-root .aao-input textarea') as HTMLTextAreaElement | null;
  if (textarea && typeof textarea.blur === 'function') {
    textarea.blur();
  }
}

function onOrbKeyboardChange(event: Event) {
  const detail = (event as CustomEvent<{ open?: boolean }>).detail ?? {};
  if (detail.open === false) {
    blurOrbInput();
  }
}

function beginHandleDrag(clientY: number) {
  blurOrbInput();
  handleStartY = clientY;
  handleLastY = clientY;
  handleLastTime = Date.now();
  handleVelocityY = 0;
  handleStartHeightPx = tierHeightPx(drawerTier.value);
  drawerDragging.value = true;
  drawerDragHeightPx.value = handleStartHeightPx;
  drawerDragTranslateY.value = 0;
}

function moveHandleDrag(clientY: number) {
  if (!drawerDragging.value) return;
  const now = Date.now();
  const dt = Math.max(1, now - handleLastTime);
  handleVelocityY = (clientY - handleLastY) / dt;
  handleLastY = clientY;
  handleLastTime = now;

  const dy = clientY - handleStartY;
  const halfPx = tierHeightPx('half');
  const fullPx = tierHeightPx('full');
  const candidate = handleStartHeightPx - dy;

  if (candidate >= halfPx) {
    drawerDragHeightPx.value = Math.min(fullPx, candidate);
    drawerDragTranslateY.value = 0;
  } else {
    drawerDragHeightPx.value = halfPx;
    drawerDragTranslateY.value = Math.max(0, halfPx - candidate);
  }
}

function finishHandleDrag(cancelled: boolean) {
  if (!drawerDragging.value) return;
  const curHeight = drawerDragHeightPx.value ?? handleStartHeightPx;
  const pullDown = drawerDragTranslateY.value;
  const vy = handleVelocityY;
  drawerDragging.value = false;
  drawerDragHeightPx.value = null;
  drawerDragTranslateY.value = 0;

  if (cancelled) return;

  if (pullDown >= DISMISS_DRAG_PX || (pullDown > 28 && vy > 0.55)) {
    drawerTier.value = 'half';
    closeDrawer();
    return;
  }
  if (vy < -0.55) {
    drawerTier.value = drawerTier.value === 'half' ? 'tall' : 'full';
    return;
  }
  if (vy > 0.55) {
    if (drawerTier.value === 'full') drawerTier.value = 'tall';
    else if (drawerTier.value === 'tall') drawerTier.value = 'half';
    else {
      drawerTier.value = 'half';
      closeDrawer();
    }
    return;
  }

  const tiers: DrawerHeightTier[] = ['half', 'tall', 'full'];
  let best: DrawerHeightTier = 'half';
  let minDiff = Infinity;
  for (const t of tiers) {
    const diff = Math.abs(curHeight - tierHeightPx(t));
    if (diff < minDiff) {
      minDiff = diff;
      best = t;
    }
  }
  drawerTier.value = best;
}

function findHandleTouch(ev: TouchEvent): Touch | null {
  if (handleTouchId === null) return null;
  for (const list of [ev.touches, ev.changedTouches]) {
    for (let i = 0; i < list.length; i += 1) {
      if (list[i].identifier === handleTouchId) return list[i];
    }
  }
  return null;
}

function onHandleTouchStart(ev: TouchEvent) {
  ev.stopPropagation();
  if (ev.cancelable) ev.preventDefault();
  if (handleTouchId !== null) return;
  const t = ev.touches[0] || ev.changedTouches[0];
  if (!t) return;
  handleTouchId = t.identifier;
  beginHandleDrag(t.clientY);
}

function onHandleTouchMove(ev: TouchEvent) {
  ev.stopPropagation();
  if (ev.cancelable) ev.preventDefault();
  const t = findHandleTouch(ev);
  if (!t) return;
  moveHandleDrag(t.clientY);
}

function onHandleTouchEnd(ev: TouchEvent) {
  ev.stopPropagation();
  if (ev.cancelable) ev.preventDefault();
  if (handleTouchId === null || !findHandleTouch(ev)) return;
  handleTouchId = null;
  finishHandleDrag(false);
}

function onHandleTouchCancel(ev: TouchEvent) {
  ev.stopPropagation();
  if (ev.cancelable) ev.preventDefault();
  if (handleTouchId === null || !findHandleTouch(ev)) return;
  handleTouchId = null;
  finishHandleDrag(true);
}

function onHandleMouseDown(ev: MouseEvent) {
  if (ev.button !== 0) return;
  ev.stopPropagation();
  ev.preventDefault();
  handleMouseActive = true;
  beginHandleDrag(ev.clientY);
  window.addEventListener('mousemove', onHandleMouseMove);
  window.addEventListener('mouseup', onHandleMouseUp);
}

function onHandleMouseMove(ev: MouseEvent) {
  if (!handleMouseActive) return;
  moveHandleDrag(ev.clientY);
}

function onHandleMouseUp() {
  if (!handleMouseActive) return;
  handleMouseActive = false;
  window.removeEventListener('mousemove', onHandleMouseMove);
  window.removeEventListener('mouseup', onHandleMouseUp);
  finishHandleDrag(false);
}

function bindHandleListeners() {
  const el = resolveDomEl(handleBarEl, '.aao-handle-bar');
  if (!el || el === boundHandleEl) return;
  unbindHandleListeners();
  boundHandleEl = el;
  el.addEventListener('touchstart', onHandleTouchStart, { passive: false });
  el.addEventListener('touchmove', onHandleTouchMove, { passive: false });
  el.addEventListener('touchend', onHandleTouchEnd, { passive: false });
  el.addEventListener('touchcancel', onHandleTouchCancel, { passive: false });
  el.addEventListener('mousedown', onHandleMouseDown);
}

function unbindHandleListeners() {
  if (boundHandleEl) {
    boundHandleEl.removeEventListener('touchstart', onHandleTouchStart);
    boundHandleEl.removeEventListener('touchmove', onHandleTouchMove);
    boundHandleEl.removeEventListener('touchend', onHandleTouchEnd);
    boundHandleEl.removeEventListener('touchcancel', onHandleTouchCancel);
    boundHandleEl.removeEventListener('mousedown', onHandleMouseDown);
    boundHandleEl = null;
  }
  handleTouchId = null;
  if (handleMouseActive && typeof window !== 'undefined') {
    handleMouseActive = false;
    window.removeEventListener('mousemove', onHandleMouseMove);
    window.removeEventListener('mouseup', onHandleMouseUp);
  }
}

/* ── 抽屉遮罩防滚动穿透守卫 + 消息区绑定共享手势锁 ── */
let boundMaskEl: HTMLElement | null = null;
let boundDrawerEl: HTMLElement | null = null;
let boundMsgListEl: HTMLElement | null = null;
let maskTouchStartX = 0;
let maskTouchStartY = 0;

function onMaskTouchStart(ev: TouchEvent) {
  const t = ev.touches?.[0];
  if (!t) return;
  maskTouchStartX = t.clientX;
  maskTouchStartY = t.clientY;
}

function onMaskTouchMove(ev: TouchEvent) {
  const t = ev.touches?.[0];
  if (!t) return;
  const dx = t.clientX - maskTouchStartX;
  const dy = t.clientY - maskTouchStartY;
  const target = ev.target instanceof HTMLElement ? ev.target : null;

  if (target && Math.abs(dx) > Math.abs(dy)) {
    const hScroller = target.closest('.cib-strip, .aao-quick-row, .md-table, .md-pre');
    if (hScroller) return;
  }

  const vScroller = target?.closest('.aao-msg-list, .aao-story-scroll, .aao-ss-list') as HTMLElement | null;
  if (!vScroller) {
    if (ev.cancelable) ev.preventDefault();
    return;
  }

  const scrollable = vScroller.scrollHeight > vScroller.clientHeight + 1;
  if (!scrollable) {
    if (ev.cancelable) ev.preventDefault();
    return;
  }
  const atTop = vScroller.scrollTop <= 0;
  const atBottom = vScroller.scrollTop + vScroller.clientHeight >= vScroller.scrollHeight - 1;
  if ((atTop && dy > 0) || (atBottom && dy < 0)) {
    if (ev.cancelable) ev.preventDefault();
  }
}

function onDrawerTransitionEnd(ev: TransitionEvent) {
  if (ev.target !== boundDrawerEl) return;
  if (ev.propertyName !== 'transform' && ev.propertyName !== 'height') return;
  if (drawerOpen.value && aiRuntime.orbMode === 'chat' && autoFollow.value && !chatScroll.isDraggingUp()) {
    chatScroll.scrollNow(false);
  }
}

function bindMaskAndDrawerGuards() {
  const mask = resolveDomEl(drawerMaskEl, '.aao-drawer-mask');
  if (mask && mask !== boundMaskEl) {
    unbindMaskAndDrawerGuards();
    boundMaskEl = mask;
    mask.addEventListener('touchstart', onMaskTouchStart, { passive: true });
    mask.addEventListener('touchmove', onMaskTouchMove, { passive: false });
  }
  const drawer = resolveDomEl(drawerEl, '.aao-drawer');
  if (drawer && drawer !== boundDrawerEl) {
    if (boundDrawerEl) boundDrawerEl.removeEventListener('transitionend', onDrawerTransitionEnd);
    boundDrawerEl = drawer;
    drawer.addEventListener('transitionend', onDrawerTransitionEnd);
  }
  const list = resolveMsgListEl();
  if (list && list !== boundMsgListEl) {
    if (boundMsgListEl) {
      boundMsgListEl.removeEventListener('touchstart', chatScroll.onTouchStart);
      boundMsgListEl.removeEventListener('touchmove', chatScroll.onTouchMove);
      boundMsgListEl.removeEventListener('touchend', chatScroll.onTouchEnd);
      boundMsgListEl.removeEventListener('touchcancel', chatScroll.onTouchEnd);
      boundMsgListEl.removeEventListener('wheel', chatScroll.onWheel);
    }
    boundMsgListEl = list;
    list.addEventListener('touchstart', chatScroll.onTouchStart, { passive: true });
    list.addEventListener('touchmove', chatScroll.onTouchMove, { passive: true });
    list.addEventListener('touchend', chatScroll.onTouchEnd, { passive: true });
    list.addEventListener('touchcancel', chatScroll.onTouchEnd, { passive: true });
    list.addEventListener('wheel', chatScroll.onWheel, { passive: true });
  }
}

function unbindMaskAndDrawerGuards() {
  if (boundMaskEl) {
    boundMaskEl.removeEventListener('touchstart', onMaskTouchStart);
    boundMaskEl.removeEventListener('touchmove', onMaskTouchMove);
    boundMaskEl = null;
  }
  if (boundDrawerEl) {
    boundDrawerEl.removeEventListener('transitionend', onDrawerTransitionEnd);
    boundDrawerEl = null;
  }
  if (boundMsgListEl) {
    boundMsgListEl.removeEventListener('touchstart', chatScroll.onTouchStart);
    boundMsgListEl.removeEventListener('touchmove', chatScroll.onTouchMove);
    boundMsgListEl.removeEventListener('touchend', chatScroll.onTouchEnd);
    boundMsgListEl.removeEventListener('touchcancel', chatScroll.onTouchEnd);
    boundMsgListEl.removeEventListener('wheel', chatScroll.onWheel);
    boundMsgListEl = null;
  }
}

function mountDrawerAnim() {
  if (drawerUnmountTimer !== null) {
    clearTimeout(drawerUnmountTimer);
    drawerUnmountTimer = null;
  }
  drawerDragging.value = false;
  drawerDragHeightPx.value = null;
  drawerDragTranslateY.value = 0;
  autoFollow.value = true;
  drawerMounted.value = true;
  void nextTick(() => {
    bindHandleListeners();
    bindMaskAndDrawerGuards();
    bindMsgResizeObserver();
  });
  if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
    if (rafOpenId) window.cancelAnimationFrame(rafOpenId);
    rafOpenId = window.requestAnimationFrame(() => {
      rafOpenId = window.requestAnimationFrame(() => {
        rafOpenId = 0;
        drawerOpen.value = true;
        scrollToBottom(true);
      });
    });
  } else {
    drawerOpen.value = true;
    scrollToBottom(true);
  }
}

function unmountDrawerAnim() {
  if (rafOpenId && typeof window !== 'undefined') {
    window.cancelAnimationFrame(rafOpenId);
    rafOpenId = 0;
  }
  unbindHandleListeners();
  unbindMaskAndDrawerGuards();
  chatScroll.disconnectResizeObserver();
  drawerDragging.value = false;
  drawerDragHeightPx.value = null;
  drawerDragTranslateY.value = 0;
  drawerOpen.value = false;
  if (drawerUnmountTimer !== null) clearTimeout(drawerUnmountTimer);
  drawerUnmountTimer = setTimeout(() => {
    drawerUnmountTimer = null;
    if (!drawerOpen.value) drawerMounted.value = false;
  }, 210);
}

/* ── 兼容旧页面通过 aiContext.openOrbWithPrompt() 唤起悬浮球 ── */
watch(
  () => aiContext.orbOpen,
  (isOpen) => {
    if (!isOpen) return;
    const prompt = aiContext.consumePendingPrompt();
    aiContext.closeOrb();
    aiRuntime.openOrb('chat', prompt || undefined);
  }
);

function triggerPendingDraft() {
  const draft = aiRuntime.consumePendingDraft();
  if (!draft) return;
  lab.init();
  aiRuntime.initFromLab();
  if (!progress.loaded) progress.init();
  if (!exam.loaded) exam.init();
  if (aiRuntime.orbMode !== 'chat') {
    aiRuntime.setOrbMode('chat');
  }
  if (!aiRuntime.orbOpen) {
    aiRuntime.openOrb('chat');
  }
  inputText.value = draft;
  if (hasAnyEngine.value) {
    void nextTick(() => {
      void onSend(true);
    });
  }
}

watch(
  () => aiRuntime.pendingDraft,
  (draft) => {
    if (!draft) return;
    triggerPendingDraft();
  },
  { immediate: true }
);

watch(
  () => aiRuntime.orbOpen,
  (isOpen) => {
    if (isOpen) {
      lab.init();
      aiRuntime.initFromLab();
      if (!progress.loaded) progress.init();
      if (!exam.loaded) exam.init();
      if (aiRuntime.orbMode === 'chat') aiRuntime.markChatRead();
      else {
        aiRuntime.markStoryRead();
        if (aiRuntime.storyWordPool.length === 0) aiRuntime.refreshStoryWords();
      }
      mountDrawerAnim();
      if (aiRuntime.orbMode === 'chat') {
        scrollToBottom(true);
      }
      if (aiRuntime.pendingDraft) {
        triggerPendingDraft();
      }
    } else {
      unmountDrawerAnim();
    }
  },
  { immediate: true }
);

watch(
  () => aiRuntime.orbMode,
  (mode) => {
    if (aiRuntime.orbOpen && mode === 'chat') {
      scrollToBottom(true);
      void nextTick(() => {
        bindMaskAndDrawerGuards();
        bindMsgResizeObserver();
      });
    }
  }
);

watch(
  () => {
    const last = aiRuntime.messages[aiRuntime.messages.length - 1];
    return `${aiRuntime.activeSessionId}:${aiRuntime.messages.length}:${last?.content?.length ?? 0}:${last?.receipts?.length ?? 0}:${last?.sources?.length ?? 0}:${last?.followUps?.length ?? 0}:${last?.truncated ? 1 : 0}:${last?.pending ? 1 : 0}`;
  },
  () => {
    if (aiRuntime.orbOpen && aiRuntime.orbMode === 'chat' && autoFollow.value) {
      scrollToBottom(false);
    }
  }
);

useBackOverlay(
  () => drawerOpen.value && (sessionSheetOpen.value || imageMenuOpen.value),
  () => {
    if (sessionSheetOpen.value) closeSessionSheet();
    else if (imageMenuOpen.value) imageMenuOpen.value = false;
  },
  { id: 'aao-inner-sheet', priority: 430, scope: 'global' }
);
useBackOverlay(
  () => drawerOpen.value,
  closeDrawer,
  { id: 'aao-drawer', priority: 420, scope: 'global' }
);
useScrollLock(() => drawerOpen.value, 'aao-drawer');

watch(
  () => settings.experimental,
  (on) => {
    if (!on && aiRuntime.orbOpen) {
      closeDrawer();
    }
  }
);

watch(
  orbShouldRender,
  async (visible) => {
    if (visible) {
      restorePosition();
      await nextTick();
      bindPointerListeners();
    } else {
      unbindPointerListeners();
    }
  }
);

onMounted(async () => {
  lab.init();
  aiRuntime.initFromLab();
  if (!progress.loaded) progress.init();
  if (!exam.loaded) exam.init();
  restorePosition();
  if (typeof window !== 'undefined') {
    window.addEventListener('resize', onViewportResize);
    window.addEventListener('paste', chatShared.onPasteEvent);
    window.addEventListener('keyboardchange', onOrbKeyboardChange);
  }
  if (orbShouldRender.value) {
    await nextTick();
    bindPointerListeners();
  }
});

onBeforeUnmount(() => {
  stopSpeaking();
  unbindPointerListeners();
  unbindHandleListeners();
  unbindMaskAndDrawerGuards();
  chatScroll.disconnectResizeObserver();
  chatShared.cleanupOrphanImages();
  if (typeof window !== 'undefined') {
    window.removeEventListener('resize', onViewportResize);
    window.removeEventListener('paste', chatShared.onPasteEvent);
    window.removeEventListener('keyboardchange', onOrbKeyboardChange);
  }
  if (drawerUnmountTimer !== null) clearTimeout(drawerUnmountTimer);
  if (snapTimer !== null) clearTimeout(snapTimer);
  if (rafOpenId && typeof window !== 'undefined') window.cancelAnimationFrame(rafOpenId);
});
</script>

<style scoped>
/* ── 悬浮球：z-index 85（拖动时 125），仅使用 GPU transform / opacity ── */
.aao-orb-anchor {
  position: fixed;
  left: 0;
  top: 0;
  z-index: 85;
  width: 48px;
  height: 48px;
  display: flex;
  align-items: center;
  justify-content: center;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-tap-highlight-color: transparent;
  cursor: grab;
  opacity: 1;
  will-change: transform, opacity;
}
.aao-orb-anchor.is-dragging { z-index: 125; cursor: grabbing; }
.aao-orb-anchor.is-snapping { transition: transform 240ms cubic-bezier(0.22, 1, 0.32, 1); }
.aao-orb-anchor.is-hidden { opacity: 0; pointer-events: none; }

.aao-orb-body {
  position: relative;
  width: 48px;
  height: 48px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: visible;
  transform: scale(1);
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
  will-change: transform;
}
.aao-orb-anchor:active .aao-orb-body { transform: scale(0.94); }
.aao-orb-anchor.is-dragging .aao-orb-body { transform: scale(0.92); }
/* 星璃珠光外晕（纯多段径向渐变，零 filter: blur()） */
.aao-orb-aura {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 96px;
  height: 96px;
  margin: -48px 0 0 -48px;
  border-radius: 50%;
  background:
    radial-gradient(
      circle closest-side at 50% 50%,
      rgba(var(--accent-2-rgb), 0.34) 0%,
      rgba(var(--accent-3-rgb), 0.16) 40%,
      rgba(var(--accent-rgb), 0.04) 64%,
      transparent 78%
    );
  pointer-events: none;
}
/* 细腻星环微光描边 */
.aao-orb-halo {
  position: absolute;
  inset: -3px;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.36);
  box-shadow: 0 0 10px rgba(var(--accent-3-rgb), 0.24);
  opacity: 0.72;
  pointer-events: none;
}
.aao-orb-body.is-busy .aao-orb-ring { animation: aao-ring-pulse 1.3s ease-in-out infinite; }
.aao-orb-ring { position: absolute; inset: -5px; border-radius: 50%; border: 1.5px solid rgba(var(--accent-3-rgb), 0.68); opacity: 0; pointer-events: none; will-change: transform, opacity; }
@keyframes aao-ring-pulse { 0% { transform: scale(0.95); opacity: 0.84; } 100% { transform: scale(1.32); opacity: 0; } }
/* 3D 半透明珠光星璃球体（与音乐悬浮球同源光照模型） */
.aao-orb-sphere {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.74);
  background:
    radial-gradient(circle at 27% 19%, rgba(255, 255, 255, 0.92) 0%, rgba(255, 255, 255, 0.30) 26%, transparent 50%),
    radial-gradient(circle at 76% 82%, rgba(var(--accent-3-rgb), 0.76) 0%, rgba(var(--accent-2-rgb), 0.34) 44%, transparent 72%),
    linear-gradient(140deg, rgba(var(--accent-rgb), 0.86) 0%, rgba(var(--accent-2-rgb), 0.84) 55%, rgba(var(--accent-3-rgb), 0.78) 100%);
  box-shadow:
    0 10px 24px -5px rgba(var(--accent-rgb), 0.42),
    0 3px 9px rgba(18, 26, 48, 0.22),
    inset 0 2px 5px rgba(255, 255, 255, 0.68),
    inset 0 -6px 12px rgba(20, 24, 58, 0.26);
  pointer-events: none;
}
.aao-orb-pearl {
  position: absolute;
  inset: 4px;
  border-radius: 50%;
  background:
    radial-gradient(circle at 32% 26%, rgba(255, 255, 255, 0.48), transparent 44%),
    linear-gradient(145deg, rgba(var(--accent-3-rgb), 0.34), rgba(var(--accent-2-rgb), 0.14));
  border: 1px solid rgba(255, 255, 255, 0.28);
  box-shadow: inset 0 0 10px rgba(255, 255, 255, 0.22);
  pointer-events: none;
}
.aao-orb-sheen {
  position: absolute;
  left: 8px;
  top: 5px;
  width: 19px;
  height: 7.5px;
  border-radius: 50%;
  background: radial-gradient(ellipse at 35% 50%, rgba(255, 255, 255, 0.92) 0%, rgba(255, 255, 255, 0.34) 50%, rgba(255, 255, 255, 0) 82%);
  transform: rotate(-24deg);
  pointer-events: none;
}
.aao-orb-rim {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  box-shadow:
    inset 0 -5px 9px rgba(var(--accent-3-rgb), 0.44),
    inset 2.5px 2.5px 6px rgba(255, 255, 255, 0.36);
  pointer-events: none;
}
.aao-orb-emblem {
  position: relative;
  z-index: 2;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #ffffff;
  background: radial-gradient(circle at 50% 50%, rgba(255, 255, 255, 0.24) 0%, transparent 68%);
  pointer-events: none;
}
.aao-orb-icon { display: block; pointer-events: none; }
.aao-orb-dot {
  position: absolute;
  z-index: 3;
  top: -1px;
  right: -1px;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  border: 2px solid rgba(255, 255, 255, 0.94);
  box-shadow: 0 2px 6px rgba(15, 23, 42, 0.28), inset 0 1px 1px rgba(255, 255, 255, 0.65);
  pointer-events: none;
}
.aao-orb-dot.is-unread { background: linear-gradient(135deg, #ff6b6b, #e11d48); }
.aao-orb-dot.is-running { background: linear-gradient(135deg, #fbbf24, #f59e0b); animation: aao-dot-blink 1.1s ease-in-out infinite; }

/* ── 半屏透视玻璃抽屉：z-index 420 ── */
.aao-drawer-mask {
  position: fixed;
  inset: 0;
  z-index: 420;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  box-sizing: border-box;
  overscroll-behavior: contain;
  background: rgba(10, 17, 27, 0.24);
  opacity: 0;
  transition: opacity 190ms ease;
  will-change: opacity;
}
.aao-drawer-mask.is-open { opacity: 1; }

.aao-drawer {
  width: 100%;
  max-width: 740rpx;
  height: 56vh;
  max-height: calc(100vh - var(--keyboard-height, 0px) - max(var(--inset-top, 0px), env(safe-area-inset-top, 0px)) - 24rpx);
  overflow: hidden;
  overscroll-behavior: contain;
  display: flex;
  flex-direction: column;
  padding: 0 22rpx calc(18rpx + max(var(--inset-bottom, 0px), env(safe-area-inset-bottom, 0px)));
  border-radius: 34rpx 34rpx 0 0;
  border: 1rpx solid rgba(255, 255, 255, 0.78);
  border-bottom: 0;
  background: linear-gradient(164deg, rgba(250, 252, 255, 0.92), rgba(244, 248, 255, 0.89) 78%);
  -webkit-backdrop-filter: blur(24px) saturate(150%);
  backdrop-filter: blur(24px) saturate(150%);
  box-shadow: 0 -22px 52px -18px var(--shadow-dark), inset 0 1px 0 rgba(255, 255, 255, 0.92);
  transform: translate3d(0, 100%, 0);
  opacity: 0.72;
  transition: transform 240ms cubic-bezier(0.22, 1, 0.36, 1), opacity 190ms ease, height 220ms cubic-bezier(0.22, 1, 0.32, 1);
  will-change: transform, opacity;
}
.aao-drawer.is-open { transform: translate3d(0, calc(-1 * var(--keyboard-height, 0px)), 0); opacity: 1; }
.aao-drawer.is-handle-dragging { transition: none; }

.aao-handle-bar { width: 100%; height: 40px; display: flex; align-items: center; justify-content: center; flex: 0 0 auto; touch-action: none; user-select: none; -webkit-user-select: none; cursor: ns-resize; }
.aao-handle { width: 72rpx; height: 8rpx; border-radius: 999rpx; background: var(--line); pointer-events: none; }

.aao-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10rpx; padding-bottom: 12rpx; border-bottom: 1rpx solid var(--line); flex: 0 0 auto; }
.aao-head-left { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 8rpx; }
.aao-mode-row { display: flex; align-items: center; flex-wrap: wrap; gap: 8rpx; }
.aao-mode-switch { display: inline-flex; padding: 3rpx; border-radius: 999rpx; background: var(--surface-soft); border: 1rpx solid var(--line); gap: 2rpx; }
.aao-mode-btn { position: relative; margin: 0; padding: 5rpx 16rpx; border: 0; border-radius: 999rpx; background: transparent; color: var(--text-secondary); font-size: 21rpx; font-weight: 720; line-height: 1.25; display: inline-flex; align-items: center; gap: 6rpx; }
.aao-mode-btn::after { border: 0; }
.aao-mode-btn.on { background: var(--accent-gradient); color: var(--accent-contrast); }
.aao-mode-unread-dot { width: 8rpx; height: 8rpx; border-radius: 50%; background: #22c55e; }
.aao-badge-row { display: flex; align-items: center; flex-wrap: wrap; gap: 8rpx; }
.aao-ctx-badge { padding: 4rpx 14rpx; border-radius: 999rpx; background: rgba(var(--accent-rgb), 0.16); color: var(--accent-ink); font-size: 20rpx; font-weight: 740; max-width: 300rpx; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.aao-ctx-badge.is-pure { background: var(--surface-soft); border: 1rpx solid var(--line); color: var(--text-secondary); }
.aao-tool-badge { padding: 4rpx 12rpx; border-radius: 999rpx; background: rgba(22, 136, 95, 0.14); color: var(--success); font-size: 19rpx; font-weight: 720; }
.aao-tool-badge.is-lite { background: var(--surface-soft); color: var(--text-secondary); }
.aao-engine-row { display: inline-flex; align-self: flex-start; gap: 4rpx; padding: 2rpx; border-radius: 999rpx; background: var(--surface-soft); border: 1rpx solid var(--line); }
.aao-engine-pill { margin: 0; padding: 3rpx 14rpx; border: 0; border-radius: 999rpx; background: transparent; color: var(--text-secondary); font-size: 19rpx; font-weight: 680; line-height: 1.3; }
.aao-engine-pill::after { border: 0; }
.aao-engine-pill.on { background: var(--accent-gradient); color: var(--accent-contrast); }
.aao-engine-hint { color: var(--text-secondary); font-size: 19rpx; }
.aao-head-actions { display: flex; align-items: center; gap: 8rpx; flex: 0 0 auto; }
.aao-icon-btn { width: 52rpx; height: 52rpx; margin: 0; padding: 0; border-radius: 16rpx; border: 1rpx solid var(--line); background: var(--surface-soft); color: var(--text-secondary); display: flex; align-items: center; justify-content: center; transition: transform 120ms ease; }
.aao-icon-btn::after { border: 0; }
.aao-icon-btn:active { transform: scale(0.92); }
.aao-icon-btn[disabled] { opacity: 0.4; }
.aao-expand-btn { width: auto; padding: 0 14rpx; }
.aao-expand-text { font-size: 20rpx; font-weight: 720; white-space: nowrap; }

.aao-quick-row { display: flex; align-items: center; gap: 8rpx; overflow-x: auto; padding: 12rpx 0 8rpx; flex: 0 0 auto; -webkit-overflow-scrolling: touch; }
.aao-quick-chip { flex: 0 0 auto; margin: 0; padding: 7rpx 16rpx; border-radius: 999rpx; border: 1rpx solid var(--line); background: var(--surface-soft); color: var(--text); font-size: 20rpx; font-weight: 660; line-height: 1.25; transition: transform 120ms ease; }
.aao-quick-chip::after { border: 0; }
.aao-quick-chip:active { transform: scale(0.95); }
.aao-quick-chip[disabled] { opacity: 0.45; }

.aao-exam-banner { flex: 0 0 auto; width: 100%; margin: 10rpx 0 2rpx; padding: 10rpx 14rpx; border-radius: 14rpx; border: 1rpx solid rgba(245, 158, 11, 0.36); background: rgba(245, 158, 11, 0.12); color: var(--text); display: flex; align-items: center; gap: 8rpx; line-height: 1.3; transition: transform 120ms ease, opacity 120ms ease; }
.aao-exam-banner::after { border: 0; }
.aao-exam-banner:active { transform: scale(0.985); opacity: 0.86; }
.aao-exam-banner.is-ready { border-color: rgba(239, 68, 68, 0.38); background: rgba(239, 68, 68, 0.10); }
.aao-exam-dot { flex: 0 0 auto; width: 11rpx; height: 11rpx; border-radius: 50%; }
.aao-exam-dot.is-unread { background: #ef4444; }
.aao-exam-dot.is-running { background: #f59e0b; animation: aao-dot-blink 1.1s ease-in-out infinite; }
.aao-exam-banner-text { flex: 1; min-width: 0; text-align: left; font-size: 19rpx; font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.aao-exam-banner-go { flex: 0 0 auto; color: var(--accent-ink); font-size: 18rpx; font-weight: 740; }

.aao-msg-stage { position: relative; flex: 1; min-height: 0; overflow: hidden; display: flex; flex-direction: column; }
.aao-msg-list { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior-y: contain; -webkit-overflow-scrolling: touch; padding: 8rpx 2rpx 16rpx; }
.aao-scroll-bottom-pill {
  position: absolute;
  right: 12rpx;
  bottom: 16rpx;
  z-index: 12;
  margin: 0;
  padding: 7rpx 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.42);
  background: var(--surface-strong);
  color: var(--accent-ink);
  font-size: 18rpx;
  font-weight: 720;
  line-height: 1.25;
  box-shadow: 0 8rpx 20rpx -8rpx var(--shadow-dark);
  transition: transform 120ms ease, opacity 120ms ease;
}
.aao-scroll-bottom-pill::after { border: 0; }
.aao-scroll-bottom-pill:active { transform: scale(0.94); }

.aao-empty { margin: auto 0; padding: 36rpx 24rpx; display: flex; flex-direction: column; align-items: center; text-align: center; gap: 8rpx; }
.aao-empty-icon { width: 56rpx; height: 56rpx; border-radius: 18rpx; background: rgba(var(--accent-rgb), 0.14); color: var(--accent-ink); display: flex; align-items: center; justify-content: center; }
.aao-empty-title { color: var(--text); font-size: 25rpx; font-weight: 740; }
.aao-empty-sub { color: var(--text-secondary); font-size: 21rpx; line-height: 1.5; max-width: 520rpx; }

.aao-thinking { display: flex; align-items: center; gap: 7rpx; }
.aao-thinking-text { color: var(--text-secondary); font-size: 22rpx; }
.aao-dot { width: 8rpx; height: 8rpx; border-radius: 50%; background: var(--accent-ink); opacity: 0.35; animation: aao-dot-blink 1.2s ease-in-out infinite; }
.aao-dot-2 { animation-delay: 0.2s; }
.aao-dot-3 { animation-delay: 0.4s; }
@keyframes aao-dot-blink { 0%, 100% { opacity: 0.25; transform: scale(0.85); } 50% { opacity: 1; transform: scale(1.1); } }
.aao-cursor { margin-left: 3rpx; color: var(--accent-ink); animation: aao-cursor-blink 0.85s ease-in-out infinite; }
@keyframes aao-cursor-blink { 0%, 100% { opacity: 0.28; } 50% { opacity: 1; } }

.aao-msg-act-btn { display: inline-flex; align-items: center; gap: 4rpx; margin: 0; padding: 4rpx 12rpx; border-radius: 999rpx; border: 1rpx solid var(--line); background: var(--surface); color: var(--text-secondary); font-size: 18rpx; font-weight: 660; line-height: 1.3; }
.aao-msg-act-btn::after { border: 0; }
.aao-msg-act-btn:active { transform: scale(0.95); }
.aao-msg-act-btn.is-fav { border-color: rgba(245, 166, 35, 0.52); background: rgba(245, 166, 35, 0.14); color: #b77505; }
.aao-msg-act-btn.is-active { border-color: rgba(var(--accent-rgb), 0.45); background: rgba(var(--accent-rgb), 0.14); color: var(--accent-ink); }

/* ── 内嵌小剧场样式 ── */
.aao-story-scroll { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior-y: contain; -webkit-overflow-scrolling: touch; padding: 10rpx 2rpx 12rpx; display: flex; flex-direction: column; gap: 12rpx; }
.aao-story-style-row { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8rpx; }
.aao-story-style-pill { margin: 0; padding: 10rpx 4rpx; border-radius: 14rpx; border: 1rpx solid var(--line); background: var(--surface-soft); color: var(--text-secondary); font-size: 20rpx; font-weight: 700; line-height: 1.2; }
.aao-story-style-pill::after { border: 0; }
.aao-story-style-pill.on { border-color: rgba(var(--accent-rgb), 0.48); background: rgba(var(--accent-rgb), 0.16); color: var(--accent-ink); }
.aao-story-words-head { display: flex; align-items: center; justify-content: space-between; gap: 8rpx; }
.aao-story-label { color: var(--text); font-size: 21rpx; font-weight: 720; }
.aao-story-swap { display: inline-flex; align-items: center; gap: 4rpx; margin: 0; padding: 5rpx 12rpx; border-radius: 999rpx; border: 1rpx solid var(--line); background: var(--surface-soft); color: var(--accent-ink); font-size: 19rpx; font-weight: 660; }
.aao-story-swap::after { border: 0; }
.aao-story-word-bar { display: flex; flex-wrap: wrap; gap: 8rpx; }
.aao-story-word-chip { margin: 0; padding: 5rpx 14rpx; border-radius: 999rpx; border: 1rpx solid var(--line); background: var(--surface); color: var(--text); font-size: 21rpx; font-weight: 660; }
.aao-story-word-chip::after { border: 0; }
.aao-story-word-chip.is-selected { border-color: rgba(var(--accent-rgb), 0.5); background: rgba(var(--accent-rgb), 0.16); color: var(--accent-ink); }
.aao-story-err { padding: 10rpx 14rpx; border-radius: 14rpx; border: 1rpx solid rgba(215, 76, 100, 0.34); background: rgba(215, 76, 100, 0.10); }
.aao-story-err-text { color: var(--danger); font-size: 20rpx; }
.aao-story-card { padding: 16rpx; border-radius: 18rpx; border: 1rpx solid var(--line); background: var(--surface-soft); display: flex; flex-direction: column; gap: 10rpx; }
.aao-story-card-head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8rpx; }
.aao-story-head-tags { display: flex; align-items: center; flex-wrap: wrap; gap: 6rpx; min-width: 0; }
.aao-story-style-tag { padding: 3rpx 10rpx; border-radius: 999rpx; background: rgba(var(--accent-rgb), 0.14); color: var(--accent-ink); font-size: 18rpx; font-weight: 720; flex: 0 0 auto; }
.aao-story-role-tag { padding: 2rpx 9rpx; border-radius: 999rpx; border: 1rpx solid rgba(var(--accent-rgb), 0.28); background: rgba(var(--accent-rgb), 0.08); color: var(--accent-ink); font-size: 17rpx; font-weight: 660; flex: 0 0 auto; }
.aao-story-streaming { color: var(--accent-ink); font-size: 19rpx; font-weight: 680; }
.aao-story-card-acts { display: flex; align-items: center; flex-wrap: wrap; gap: 6rpx; }
.aao-story-body { color: var(--text); font-size: 23rpx; line-height: 1.75; white-space: pre-wrap; word-break: break-word; }
.aao-inline-word { display: inline; margin: 0 2rpx; padding: 0 6rpx; border: 0; border-radius: 8rpx; background: rgba(var(--accent-rgb), 0.16); color: var(--accent-ink); font-size: 23rpx; font-weight: 720; line-height: 1.4; }
.aao-inline-word::after { border: 0; }
.aao-inline-word.is-active { background: var(--accent-gradient); color: var(--accent-contrast); }
.aao-inline-text { color: var(--text); }
.aao-story-empty { padding: 24rpx 16rpx; }
.aao-story-detail-list { display: flex; flex-direction: column; gap: 8rpx; }
.aao-story-detail-card { padding: 12rpx 14rpx; border-radius: 16rpx; border: 1rpx solid var(--line); background: var(--surface); display: flex; flex-direction: column; gap: 4rpx; }
.aao-story-detail-top { display: flex; align-items: center; justify-content: space-between; gap: 8rpx; }
.aao-story-detail-info { display: flex; align-items: baseline; gap: 8rpx; }
.aao-story-detail-word { color: var(--text); font-size: 24rpx; font-weight: 760; }
.aao-story-detail-ph { color: var(--text-secondary); font-size: 19rpx; }
.aao-story-detail-btns { display: flex; gap: 6rpx; }
.aao-story-detail-mean { color: var(--text); font-size: 20rpx; line-height: 1.45; }
.aao-story-rare { color: #b77505; font-size: 18rpx; line-height: 1.4; }
.aao-story-history { display: flex; flex-direction: column; gap: 8rpx; }
.aao-hist-item { padding: 10rpx 12rpx; border-radius: 14rpx; border: 1rpx solid var(--line); background: var(--surface); }
.aao-hist-head { display: flex; align-items: center; gap: 8rpx; }
.aao-hist-preview { flex: 1; min-width: 0; color: var(--text-secondary); font-size: 19rpx; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.aao-hist-body { margin-top: 8rpx; display: flex; flex-direction: column; gap: 8rpx; }
.aao-hist-full { color: var(--text); font-size: 21rpx; line-height: 1.65; white-space: pre-wrap; }
.aao-story-footer { display: flex; align-items: center; gap: 10rpx; padding-top: 10rpx; border-top: 1rpx solid var(--line); flex: 0 0 auto; }
.aao-story-sec-btn, .aao-story-main-btn { margin: 0; padding: 14rpx 18rpx; border-radius: 18rpx; font-size: 22rpx; font-weight: 720; line-height: 1.2; }
.aao-story-sec-btn::after, .aao-story-main-btn::after { border: 0; }
.aao-story-sec-btn { border: 1rpx solid var(--line); background: var(--surface-soft); color: var(--text); }
.aao-story-main-btn { flex: 1; border: 0; background: var(--accent-gradient); color: var(--accent-contrast); }
.aao-story-main-btn.is-stop { background: rgba(215, 76, 100, 0.16); border: 1rpx solid rgba(215, 76, 100, 0.42); color: var(--danger); }
.aao-story-sec-btn[disabled], .aao-story-main-btn[disabled] { opacity: 0.45; }

/* ── 悬浮球多会话切换条与浮层 ── */
.aao-session-bar { display: flex; align-items: center; justify-content: space-between; gap: 8rpx; padding: 10rpx 0 4rpx; flex: 0 0 auto; }
.aao-session-trigger { flex: 1; min-width: 0; margin: 0; padding: 6rpx 12rpx; border-radius: 12rpx; border: 1rpx solid var(--line); background: var(--surface-soft); color: var(--text); display: inline-flex; align-items: center; gap: 6rpx; line-height: 1.3; }
.aao-session-trigger::after { border: 0; }
.aao-session-title { font-size: 20rpx; font-weight: 720; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.aao-session-count { flex: 0 0 auto; padding: 1rpx 8rpx; border-radius: 999rpx; background: rgba(var(--accent-rgb), 0.14); color: var(--accent-ink); font-size: 16rpx; font-weight: 720; }
.aao-session-run-tag { flex: 0 0 auto; padding: 1rpx 8rpx; border-radius: 999rpx; background: rgba(245, 158, 11, 0.16); color: #b77505; font-size: 16rpx; font-weight: 700; }
.aao-session-dot { flex: 0 0 auto; width: 10rpx; height: 10rpx; border-radius: 50%; background: #22c55e; }
.aao-session-new { flex: 0 0 auto; margin: 0; padding: 6rpx 14rpx; border-radius: 999rpx; border: 1rpx solid rgba(var(--accent-rgb), 0.42); background: rgba(var(--accent-rgb), 0.14); color: var(--accent-ink); font-size: 18rpx; font-weight: 720; line-height: 1.25; display: inline-flex; align-items: center; gap: 4rpx; }
.aao-session-new::after { border: 0; }
.aao-session-new:active { transform: scale(0.95); }

.aao-session-sheet { flex: 0 0 auto; max-height: 36vh; margin: 4rpx 0 6rpx; padding: 12rpx; border-radius: 18rpx; border: 1rpx solid var(--line); background: var(--surface); display: flex; flex-direction: column; gap: 8rpx; overflow: hidden; }
.aao-ss-head { display: flex; align-items: center; justify-content: space-between; gap: 8rpx; }
.aao-ss-title { color: var(--text); font-size: 20rpx; font-weight: 740; }
.aao-ss-close { margin: 0; padding: 2rpx 12rpx; border: 0; background: transparent; color: var(--accent-ink); font-size: 19rpx; font-weight: 700; }
.aao-ss-close::after { border: 0; }
.aao-ss-list { overflow-y: auto; display: flex; flex-direction: column; gap: 8rpx; }
.aao-ss-item { padding: 10rpx 12rpx; border-radius: 14rpx; border: 1rpx solid var(--line); background: var(--surface-soft); display: flex; flex-direction: column; gap: 6rpx; }
.aao-ss-item.is-active { border-color: rgba(var(--accent-rgb), 0.48); background: rgba(var(--accent-rgb), 0.12); }
.aao-ss-row { display: flex; align-items: center; gap: 6rpx; }
.aao-ss-pin { font-size: 18rpx; flex: 0 0 auto; }
.aao-ss-name { flex: 1; min-width: 0; color: var(--text); font-size: 21rpx; font-weight: 720; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.aao-ss-running { flex: 0 0 auto; padding: 1rpx 8rpx; border-radius: 999rpx; background: rgba(245, 158, 11, 0.18); color: #b77505; font-size: 16rpx; font-weight: 700; }
.aao-ss-unread { flex: 0 0 auto; width: 11rpx; height: 11rpx; border-radius: 50%; background: #22c55e; }
.aao-ss-bottom { display: flex; align-items: center; justify-content: space-between; gap: 8rpx; }
.aao-ss-meta { color: var(--text-secondary); font-size: 17rpx; }
.aao-ss-acts { display: flex; align-items: center; gap: 6rpx; }
.aao-ss-rename { display: flex; align-items: center; gap: 6rpx; }
.aao-ss-input { flex: 1; min-width: 0; height: 48rpx; padding: 0 10rpx; border-radius: 10rpx; border: 1rpx solid rgba(var(--accent-rgb), 0.48); background: var(--surface); color: var(--text); font-size: 20rpx; }
.aao-ss-mini { margin: 0; padding: 3rpx 10rpx; border-radius: 999rpx; border: 1rpx solid var(--line); background: var(--surface); color: var(--text-secondary); font-size: 17rpx; font-weight: 680; line-height: 1.3; }
.aao-ss-mini::after { border: 0; }
.aao-ss-mini.is-primary { border-color: rgba(var(--accent-rgb), 0.48); background: rgba(var(--accent-rgb), 0.16); color: var(--accent-ink); }
.aao-ss-mini.is-danger { border-color: rgba(215, 76, 100, 0.36); color: var(--danger); }

@media (prefers-reduced-motion: reduce) {
  .aao-orb-anchor.is-snapping,
  .aao-orb-body,
  .aao-orb-body.is-busy .aao-orb-ring,
  .aao-orb-dot.is-running,
  .aao-drawer-mask,
  .aao-drawer,
  .aao-dot,
  .aao-cursor {
    animation: none;
    transition: none;
  }
}
</style>

<style>
html.keyboard-open .ai-agent-orb-root .aao-drawer {
  padding-bottom: 14rpx;
}
html.keyboard-open .ai-agent-orb-root .aao-quick-row {
  display: none;
}
html.is-wide .ai-agent-orb-root .aao-drawer {
  max-width: 820rpx;
  border-radius: 30rpx 30rpx 0 0;
}
html[data-theme="dark"] .ai-agent-orb-root .aao-drawer-mask,
html.has-photo.photo-dark .ai-agent-orb-root .aao-drawer-mask {
  background: rgba(4, 9, 16, 0.36);
}
html[data-theme="dark"] .ai-agent-orb-root .aao-drawer,
html.has-photo.photo-dark .ai-agent-orb-root .aao-drawer {
  background: linear-gradient(164deg, rgba(22, 31, 44, 0.93), rgba(18, 26, 38, 0.91) 78%);
  border-color: rgba(186, 210, 240, 0.22);
  box-shadow: 0 -22px 52px -18px rgba(0, 0, 0, 0.56), inset 0 1px 0 rgba(210, 230, 255, 0.16);
}
html[data-theme="dark"] .ai-agent-orb-root .aao-msg-act-btn.is-fav,
html.has-photo.photo-dark .ai-agent-orb-root .aao-msg-act-btn.is-fav {
  border-color: rgba(245, 189, 86, 0.52);
  background: rgba(245, 189, 86, 0.18);
  color: #fcd88f;
}
html[data-theme="dark"] .ai-agent-orb-root .aao-story-rare,
html.has-photo.photo-dark .ai-agent-orb-root .aao-story-rare,
html[data-theme="dark"] .ai-agent-orb-root .aao-session-run-tag,
html.has-photo.photo-dark .ai-agent-orb-root .aao-session-run-tag,
html[data-theme="dark"] .ai-agent-orb-root .aao-ss-running,
html.has-photo.photo-dark .ai-agent-orb-root .aao-ss-running {
  color: #fcd88f;
}
html.glass-liquid .ai-agent-orb-root .aao-drawer {
  background: linear-gradient(164deg, rgba(248, 251, 255, 0.90), rgba(242, 247, 255, 0.87) 78%);
  border-color: var(--glass-edge);
  box-shadow:
    0 -22px 52px -18px var(--shadow-dark),
    inset 0 2px 0 rgba(255, 255, 255, 0.94),
    inset 0 -1px 0 rgba(255, 255, 255, 0.16);
}
html.glass-liquid[data-theme="dark"] .ai-agent-orb-root .aao-drawer,
html.glass-liquid.has-photo.photo-dark .ai-agent-orb-root .aao-drawer {
  background: linear-gradient(164deg, rgba(20, 29, 42, 0.92), rgba(16, 24, 36, 0.90) 78%);
  border-color: var(--glass-edge);
  box-shadow:
    0 -22px 52px -18px rgba(0, 0, 0, 0.56),
    inset 0 1px 0 rgba(220, 238, 255, 0.22);
}
html.glass-off .ai-agent-orb-root .aao-drawer {
  background: #f8faff;
  border-color: var(--line);
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
}
html.glass-off[data-theme="dark"] .ai-agent-orb-root .aao-drawer,
html.glass-off.has-photo.photo-dark .ai-agent-orb-root .aao-drawer {
  background: #16202e;
  border-color: var(--line);
}
html[data-theme="dark"] .ai-agent-orb-root .aao-orb-sphere,
html.has-photo.photo-dark .ai-agent-orb-root .aao-orb-sphere {
  border-color: rgba(232, 242, 255, 0.58);
  background:
    radial-gradient(circle at 27% 19%, rgba(255, 255, 255, 0.86) 0%, rgba(255, 255, 255, 0.24) 26%, transparent 50%),
    radial-gradient(circle at 76% 82%, rgba(var(--accent-3-rgb), 0.68) 0%, rgba(var(--accent-2-rgb), 0.34) 46%, transparent 74%),
    linear-gradient(142deg, rgba(var(--accent-rgb), 0.82) 0%, rgba(var(--accent-2-rgb), 0.82) 56%, rgba(16, 26, 48, 0.88) 100%);
  box-shadow:
    0 12px 28px -4px rgba(0, 0, 0, 0.54),
    0 4px 18px rgba(var(--accent-rgb), 0.44),
    inset 0 2px 5px rgba(255, 255, 255, 0.56),
    inset 0 -7px 14px rgba(6, 10, 26, 0.46);
}
html[data-theme="dark"] .ai-agent-orb-root .aao-orb-halo,
html.has-photo.photo-dark .ai-agent-orb-root .aao-orb-halo {
  border-color: rgba(214, 232, 255, 0.32);
  box-shadow: 0 0 12px rgba(var(--accent-3-rgb), 0.34);
}
html[data-theme="dark"] .ai-agent-orb-root .aao-orb-dot,
html.has-photo.photo-dark .ai-agent-orb-root .aao-orb-dot {
  border-color: rgba(16, 24, 38, 0.92);
}
html.glass-liquid .ai-agent-orb-root .aao-orb-sphere {
  border-color: rgba(255, 255, 255, 0.90);
  box-shadow:
    0 10px 24px -5px rgba(var(--accent-rgb), 0.38),
    0 3px 10px rgba(18, 26, 48, 0.20),
    inset 0 2px 6px rgba(255, 255, 255, 0.86),
    inset 0 -5px 10px rgba(var(--accent-3-rgb), 0.36);
}
html.glass-liquid[data-theme="dark"] .ai-agent-orb-root .aao-orb-sphere,
html.glass-liquid.has-photo.photo-dark .ai-agent-orb-root .aao-orb-sphere {
  border-color: rgba(232, 244, 255, 0.72);
  box-shadow:
    0 12px 28px -4px rgba(0, 0, 0, 0.52),
    0 4px 18px rgba(var(--accent-3-rgb), 0.42),
    inset 0 2px 6px rgba(255, 255, 255, 0.68),
    inset 0 -6px 12px rgba(var(--accent-3-rgb), 0.34);
}
html.glass-off .ai-agent-orb-root .aao-orb-sphere {
  background:
    radial-gradient(circle at 27% 19%, rgba(255, 255, 255, 0.84) 0%, rgba(255, 255, 255, 0.24) 28%, transparent 52%),
    radial-gradient(circle at 76% 82%, rgba(var(--accent-3-rgb), 0.66) 0%, transparent 64%),
    var(--accent-gradient);
  border-color: rgba(255, 255, 255, 0.64);
}
html.glass-off[data-theme="dark"] .ai-agent-orb-root .aao-orb-sphere,
html.glass-off.has-photo.photo-dark .ai-agent-orb-root .aao-orb-sphere {
  background:
    radial-gradient(circle at 27% 19%, rgba(255, 255, 255, 0.78) 0%, rgba(255, 255, 255, 0.20) 28%, transparent 52%),
    radial-gradient(circle at 76% 82%, rgba(var(--accent-3-rgb), 0.56) 0%, transparent 64%),
    linear-gradient(142deg, var(--accent) 0%, var(--accent-2) 60%, #1d2842 100%);
  border-color: rgba(226, 238, 255, 0.48);
}
html.radio-sleep-active .ai-agent-orb-root {
  opacity: 0 !important;
  pointer-events: none !important;
  visibility: hidden !important;
}
</style>
