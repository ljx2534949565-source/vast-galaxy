<template>
  <view
    ref="rootEl"
    class="chat-viewport"
    :class="variant === 'orb' ? 'aao-msg-content is-orb' : 'thread is-panel'"
  >
    <slot v-if="messages.length === 0" name="empty" />

    <!-- ═══ 全屏模式（AiPanel） ═══ -->
    <template v-if="variant === 'panel'">
      <view
        v-for="(turn, index) in messages"
        :key="turn.id"
        class="turn"
        :class="turn.role"
      >
        <view class="turn-avatar" :class="turn.role">
          <AppIcon :name="turn.role === 'user' ? 'pen' : 'spark'" :size="15" />
        </view>

        <view
          class="bubble"
          :class="[turn.role, { 'is-failed': turn.failed }]"
          @touchstart="onBubblePressStart"
          @touchmove="onBubblePressMove"
          @touchend="onBubblePressEnd"
          @touchcancel="onBubblePressEnd"
        >
          <text v-if="turn.role === 'user' && turn.contextLabel" class="bubble-ctx-tag">{{ turn.contextLabel }}</text>
          <ChatImageThumbnails v-if="turn.images && turn.images.length" :images="turn.images" />
          <view v-if="turn.role === 'assistant' && turn.pending && !turn.content" class="bubble-thinking">
            <text class="thinking-text">{{ statusText || '正在思考…' }}</text>
            <view class="dot" /><view class="dot" /><view class="dot" />
          </view>
          <view v-else-if="turn.role === 'assistant'" class="bubble-text md-safe">
            <SafeMarkdownView :content="formatDisplayContent(turn.content)" />
          </view>
          <text v-else-if="turn.content" class="bubble-text">{{ turn.content }}</text>
          <view v-if="turn.failed" class="bubble-actions">
            <button class="retry" @click="emit('retry')">重发</button>
            <button v-if="showOpenKey" class="retry is-ghost" @click="emit('open-key')">改接入参数</button>
          </view>
        </view>

        <ChatReceiptList
          v-if="turn.role === 'assistant' && turn.receipts && turn.receipts.length"
          :receipts="turn.receipts"
          variant="panel"
          @click-receipt="(rc) => emit('click-receipt', rc)"
          @undo-receipt="(rcId) => emit('undo-receipt', turn.id, rcId)"
        />

        <ChatSourcesBox
          v-if="turn.role === 'assistant' && turn.sources && turn.sources.length"
          :msg-id="turn.id"
          :sources="turn.sources"
          variant="panel"
          @open-source="(src) => emit('open-source', src)"
        />

        <view
          v-if="turn.role === 'assistant' && !turn.pending && !turn.failed && turn.content.trim()"
          class="assistant-actions"
        >
          <button
            class="speak-btn fav-btn"
            :class="{ 'is-fav': isFavorited(turn) }"
            :aria-label="isFavorited(turn) ? '取消收藏这条回复' : '收藏这条回复'"
            @click.stop="emit('toggle-favorite', turn)"
            @touchstart.stop
          >
            <text>{{ isFavorited(turn) ? '★ 已收藏' : '☆ 收藏' }}</text>
          </button>
          <button
            class="speak-btn"
            :class="{ 'is-speaking': speakingMsgId === turn.id }"
            :aria-label="speakingMsgId === turn.id ? '停止朗读' : '朗读这条回答'"
            @click.stop="emit('toggle-speak', turn)"
            @touchstart.stop
          >
            <AppIcon name="volume" :size="15" />
            <text>{{ speakingMsgId === turn.id ? '停止' : '朗读' }}</text>
          </button>
          <button
            class="speak-btn"
            aria-label="复制这条回答"
            @click.stop="emit('copy', turn.content)"
            @touchstart.stop
          >
            <text>复制</text>
          </button>
          <button
            v-if="hasTranscribedReading(turn.content)"
            class="import-exam-btn"
            aria-label="一键导入真题工坊"
            @click.stop="emit('import-exam', turn.content)"
            @touchstart.stop
          >
            <text>📄 一键导入真题工坊</text>
          </button>
          <button
            v-if="turn.truncated && !generating && index === messages.length - 1"
            class="continue-btn"
            @click.stop="emit('continue', turn.id)"
            @touchstart.stop
          >
            <AppIcon name="sparkles" :size="14" />
            <text>继续生成 / 续写</text>
          </button>
        </view>

        <view
          v-if="turn.role === 'assistant' && !turn.failed && turn.truncated && (generating || index !== messages.length - 1)"
          class="truncated-tip"
        >
          内容达到当前输出长度上限，已截断
        </view>

        <view
          v-if="followUpsEnabled && index === messages.length - 1 && turn.role === 'assistant' && !turn.pending && !turn.failed && turn.followUps && turn.followUps.length"
          class="followups"
        >
          <view class="followups-title">你可能还想问</view>
          <button
            v-for="q in turn.followUps"
            :key="q"
            class="followup-item"
            @click.stop="emit('use-followup', q)"
            @touchstart.stop
          >
            <text class="followup-text">{{ q }}</text>
            <AppIcon name="send" :size="13" />
          </button>
        </view>
      </view>
    </template>

    <!-- ═══ 半屏模式（AiAgentOrb） ═══ -->
    <template v-else>
      <view
        v-for="(msg, msgIdx) in messages"
        :key="msg.id"
        class="aao-msg-item"
        :class="[`is-${msg.role}`, { 'is-older-msg': messages.length > 30 && msgIdx < messages.length - 15 }]"
      >
        <text
          v-if="msg.role === 'user' && msg.contextLabel"
          class="aao-msg-ctx-tag"
        >{{ msg.contextLabel }}</text>

        <view class="aao-bubble" :class="{ 'is-error': msg.failed }">
          <ChatImageThumbnails
            v-if="msg.images && msg.images.length"
            :images="msg.images"
            :compact="true"
          />
          <view v-if="msg.role === 'assistant' && msg.pending && !msg.content" class="aao-thinking">
            <text class="aao-thinking-text">{{ statusText || '思考中…' }}</text>
            <view class="aao-dot" />
            <view class="aao-dot aao-dot-2" />
            <view class="aao-dot aao-dot-3" />
          </view>
          <view v-else-if="msg.content || msg.pending" class="aao-rich-body">
            <SafeMarkdownView :content="msg.role === 'assistant' ? formatDisplayContent(msg.content) : msg.content" />
            <text
              v-if="msg.pending"
              class="aao-cursor"
              aria-hidden="true"
            >▍</text>
          </view>
        </view>

        <ChatReceiptList
          v-if="msg.receipts && msg.receipts.length"
          :receipts="msg.receipts"
          variant="orb"
          @click-receipt="(rc) => emit('click-receipt', rc)"
          @undo-receipt="(rcId) => emit('undo-receipt', msg.id, rcId)"
        />

        <ChatSourcesBox
          v-if="msg.role === 'assistant' && msg.sources && msg.sources.length"
          :msg-id="msg.id"
          :sources="msg.sources"
          variant="orb"
          @open-source="(src) => emit('open-source', src)"
        />

        <view
          v-if="msg.role === 'assistant' && msg.failed && !msg.pending"
          class="aao-msg-actions"
        >
          <button
            class="aao-retry-btn"
            :disabled="generating"
            @click="emit('retry')"
          >重试</button>
        </view>

        <view
          v-if="msg.role === 'assistant' && !msg.pending && !msg.failed && msg.content.trim()"
          class="aao-msg-actions"
        >
          <button
            class="aao-msg-act-btn"
            :class="{ 'is-fav': isFavorited(msg) }"
            :aria-label="isFavorited(msg) ? '取消收藏这条回复' : '收藏这条回复'"
            @click="emit('toggle-favorite', msg)"
          >
            <text>{{ isFavorited(msg) ? '★ 已收藏' : '☆ 收藏' }}</text>
          </button>
          <button
            class="aao-msg-act-btn"
            :class="{ 'is-active': speakingMsgId === msg.id }"
            :aria-label="speakingMsgId === msg.id ? '停止朗读' : '朗读这条回复'"
            @click="emit('toggle-speak', msg)"
          >
            <AppIcon name="volume" :size="12" />
            <text>{{ speakingMsgId === msg.id ? '停止' : '朗读' }}</text>
          </button>
          <button
            class="aao-msg-act-btn"
            @click="emit('copy', msg.content)"
          >复制</button>
          <button
            v-if="hasTranscribedReading(msg.content)"
            class="aao-msg-act-btn is-import"
            @click="emit('import-exam', msg.content)"
          >📄 一键导入真题工坊</button>
        </view>

        <view
          v-if="msg.role === 'assistant' && msg.truncated && !msg.pending && !generating && msg.content"
          class="aao-continue-row"
        >
          <text class="aao-continue-hint">回复因长度上限截断</text>
          <button
            class="aao-continue-btn"
            @click="emit('continue', msg.id)"
          >继续生成 / 续写</button>
        </view>
      </view>
    </template>
  </view>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import ChatImageThumbnails from '@/components/ChatImageThumbnails.vue';
import SafeMarkdownView from '@/components/SafeMarkdownView.vue';
import ChatReceiptList from '@/components/chat/ChatReceiptList.vue';
import ChatSourcesBox from '@/components/chat/ChatSourcesBox.vue';
import type {
  AiChatReceiptItem,
  AiRuntimeMessage,
  AiRuntimeSource
} from '@/stores/aiRuntime';
import { formatDisplayContent, hasTranscribedReading } from '@/utils/chatHelpers';

const props = withDefaults(
  defineProps<{
    messages: AiRuntimeMessage[];
    variant?: 'panel' | 'orb';
    generating?: boolean;
    statusText?: string;
    speakingMsgId?: string;
    followUpsEnabled?: boolean;
    showOpenKey?: boolean;
    isFavorited: (msg: AiRuntimeMessage) => boolean;
  }>(),
  {
    variant: 'panel',
    generating: false,
    statusText: '',
    speakingMsgId: '',
    followUpsEnabled: false,
    showOpenKey: false
  }
);

const emit = defineEmits<{
  retry: [];
  'open-key': [];
  'click-receipt': [receipt: AiChatReceiptItem];
  'undo-receipt': [msgId: string, receiptId: string];
  'open-source': [source: AiRuntimeSource];
  'toggle-favorite': [msg: AiRuntimeMessage];
  'toggle-speak': [msg: AiRuntimeMessage];
  copy: [text: string];
  'import-exam': [content: string];
  continue: [msgId: string];
  'use-followup': [text: string];
}>();

const rootEl = ref<HTMLElement | null>(null);

function getRootEl(): HTMLElement | null {
  const raw = rootEl.value as unknown as { $el?: unknown } | null;
  if (raw instanceof HTMLElement) return raw;
  if (raw?.$el instanceof HTMLElement) return raw.$el;
  return null;
}

defineExpose({ getRootEl });

/* ── 长按气泡兜底复制（900ms 且未选中任何字符时整条复制） ── */
let pressTimer = 0;
let pressX = 0;
let pressY = 0;

function bubbleOf(target: EventTarget | null): HTMLElement | null {
  const element = target as HTMLElement | null;
  if (!element || typeof element.closest !== 'function') return null;
  return element.closest<HTMLElement>('.bubble-text');
}

function onBubblePressStart(event: TouchEvent) {
  if (props.variant !== 'panel') return;
  const bubble = bubbleOf(event.target);
  const touch = event.touches?.[0];
  if (!bubble || !touch || typeof window === 'undefined') return;
  pressX = touch.clientX;
  pressY = touch.clientY;
  window.clearTimeout(pressTimer);
  pressTimer = window.setTimeout(() => {
    pressTimer = 0;
    const selected = window.getSelection?.()?.toString().trim() ?? '';
    if (selected) return;
    const text = bubble.textContent?.trim() ?? '';
    if (text) emit('copy', text);
  }, 900);
}

function onBubblePressMove(event: TouchEvent) {
  if (!pressTimer) return;
  const touch = event.touches?.[0];
  if (!touch) return;
  if (Math.abs(touch.clientX - pressX) > 8 || Math.abs(touch.clientY - pressY) > 8) {
    if (typeof window !== 'undefined') window.clearTimeout(pressTimer);
    pressTimer = 0;
  }
}

function onBubblePressEnd() {
  if (!pressTimer) return;
  if (typeof window !== 'undefined') window.clearTimeout(pressTimer);
  pressTimer = 0;
}

onBeforeUnmount(() => {
  if (pressTimer && typeof window !== 'undefined') {
    window.clearTimeout(pressTimer);
    pressTimer = 0;
  }
});
</script>

<style scoped>
/* ═══ 全屏对话样式（panel） ═══ */
.thread {
  display: flex;
  flex-direction: column;
  gap: 18rpx;
  margin-top: 10rpx;
}
.turn {
  display: flex;
  gap: 12rpx;
  align-items: flex-start;
}
.turn.user {
  flex-direction: row-reverse;
}
.turn.assistant {
  flex-wrap: wrap;
}
.turn-avatar {
  flex: none;
  width: 48rpx;
  height: 48rpx;
  margin-top: 4rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 14rpx;
  background: var(--surface-strong);
  color: var(--text-secondary);
}
.turn-avatar.assistant {
  color: var(--accent-ink);
}
.bubble {
  max-width: 78%;
  padding: 18rpx 22rpx;
  border-radius: 22rpx;
  font-size: 24rpx;
  line-height: 1.7;
  white-space: pre-wrap;
  word-break: break-word;
}
.bubble.user {
  border-top-right-radius: 8rpx;
  background: linear-gradient(135deg, var(--accent), var(--accent-2));
  color: var(--accent-contrast);
  box-shadow: 6rpx 10rpx 22rpx var(--glow);
}
.bubble.assistant {
  border-top-left-radius: 8rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text);
}
.bubble.is-failed {
  border-color: rgba(217, 85, 109, .4);
}
.bubble-ctx-tag {
  display: inline-block;
  margin-bottom: 6rpx;
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  background: rgba(255, 255, 255, 0.22);
  font-size: 17rpx;
  font-weight: 660;
}
.bubble-text {
  display: block;
  -webkit-user-select: text;
  user-select: text;
  -webkit-touch-callout: default;
}
.md-safe {
  display: flex;
  flex-direction: column;
  gap: 6rpx;
  white-space: normal;
}
.bubble-thinking {
  display: flex;
  align-items: center;
  gap: 8rpx;
}
.thinking-text {
  font-size: 26rpx;
  color: var(--text-secondary);
  letter-spacing: 1rpx;
}
.dot {
  width: 10rpx;
  height: 10rpx;
  border-radius: 50%;
  background: var(--text-secondary);
  opacity: .4;
  animation: chat-blink 1.1s infinite;
}
.dot:nth-child(2) { animation-delay: .16s; }
.dot:nth-child(3) { animation-delay: .32s; }
@keyframes chat-blink {
  0%, 70%, 100% { opacity: .25; transform: translateY(0); }
  35% { opacity: .9; transform: translateY(-3rpx); }
}
.bubble-actions {
  display: flex;
  align-items: center;
  gap: 20rpx;
  margin-top: 12rpx;
}
.retry {
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--accent-ink);
  font-size: 20rpx;
  font-weight: 700;
  line-height: 1.4;
}
.retry::after { border: 0; }
.retry.is-ghost {
  color: var(--text-secondary);
  font-weight: 600;
}
.assistant-actions {
  width: calc(100% - 60rpx);
  margin: 2rpx 0 0 60rpx;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10rpx;
}
.speak-btn {
  flex: none;
  display: flex;
  align-items: center;
  gap: 6rpx;
  margin: 0;
  padding: 8rpx 16rpx;
  border: 1rpx solid var(--line);
  border-radius: 999rpx;
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 19rpx;
  font-weight: 650;
  line-height: 1.3;
}
.speak-btn::after { border: 0; }
.speak-btn:active { opacity: .7; }
.speak-btn.is-speaking {
  color: #d9556d;
  border-color: rgba(217, 85, 109, .4);
}
.fav-btn.is-fav {
  border-color: rgba(245, 166, 35, 0.52);
  background: rgba(245, 166, 35, 0.14);
  color: #b77505;
}
.import-exam-btn {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 6rpx;
  margin: 0;
  padding: 8rpx 18rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(56, 178, 172, .48);
  background: rgba(56, 178, 172, .14);
  color: #1f8a84;
  font-size: 19rpx;
  font-weight: 740;
  line-height: 1.3;
  transition: transform 120ms ease, opacity 120ms ease;
}
.import-exam-btn::after { border: 0; }
.import-exam-btn:active { transform: scale(.96); opacity: .84; }
.continue-btn {
  flex: none;
  display: flex;
  align-items: center;
  gap: 6rpx;
  margin: 0;
  padding: 8rpx 18rpx;
  border: 1rpx solid rgba(var(--accent-rgb), .52);
  border-radius: 999rpx;
  background: linear-gradient(135deg, rgba(var(--accent-rgb), .18), rgba(56, 178, 172, .14));
  color: var(--accent-ink);
  font-size: 19rpx;
  font-weight: 740;
  line-height: 1.3;
  transition: transform 120ms ease, opacity 140ms ease;
}
.continue-btn::after { border: 0; }
.continue-btn:active { transform: scale(.96); opacity: .82; }
.truncated-tip {
  width: calc(100% - 60rpx);
  margin: 4rpx 0 0 60rpx;
  color: #c97a2c;
  font-size: 18rpx;
  font-weight: 650;
}
.followups {
  width: calc(100% - 60rpx);
  margin: 10rpx 0 6rpx 60rpx;
  display: flex;
  flex-direction: column;
  gap: 10rpx;
  animation: chat-fade-up-in 240ms ease-out both;
}
.followups-title {
  padding-left: 4rpx;
  color: var(--text-secondary);
  font-size: 19rpx;
  font-weight: 700;
  letter-spacing: 1rpx;
}
.followup-item {
  display: flex;
  align-items: center;
  gap: 10rpx;
  width: 100%;
  margin: 0;
  padding: 16rpx 20rpx;
  border-radius: 16rpx;
  border: 1rpx solid rgba(var(--accent-rgb), .38);
  background: var(--surface);
  color: var(--text);
  text-align: left;
  line-height: 1.5;
  transition: transform 120ms ease;
}
.followup-item::after { border: 0; }
.followup-item:active { transform: scale(.99); border-color: var(--accent-ink); }
.followup-text { flex: 1; font-size: 22rpx; color: var(--accent-ink); }
.followup-item .app-icon { color: var(--accent-ink); opacity: .8; }
@keyframes chat-fade-up-in {
  from { opacity: 0; transform: translateY(8rpx); }
  to { opacity: 1; transform: translateY(0); }
}

@media (max-width: 360px) {
  .bubble { max-width: 82%; }
}

/* ═══ 半屏模式样式（orb） ═══ */
.aao-msg-content {
  min-height: 100%;
  display: flex;
  flex-direction: column;
  gap: 12rpx;
}
.aao-msg-item {
  display: flex;
  flex-direction: column;
  gap: 7rpx;
}
.aao-msg-item.is-older-msg {
  content-visibility: auto;
  contain-intrinsic-size: auto 96px;
}
.aao-msg-item.is-user {
  align-items: flex-end;
}
.aao-msg-item.is-assistant {
  align-items: flex-start;
}
.aao-msg-ctx-tag {
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  background: var(--surface-soft);
  border: 1rpx solid var(--line);
  color: var(--text-secondary);
  font-size: 17rpx;
  font-weight: 660;
}
.aao-bubble {
  max-width: 88%;
  padding: 14rpx 18rpx;
  border-radius: 22rpx;
  border: 1rpx solid rgba(120, 138, 165, 0.22);
  background: rgba(255, 255, 255, 0.88);
  color: var(--text);
}
.aao-msg-item.is-user .aao-bubble {
  border-color: transparent;
  background: var(--accent-gradient);
  color: var(--accent-contrast);
  border-bottom-right-radius: 8rpx;
}
.aao-msg-item.is-assistant .aao-bubble {
  border-bottom-left-radius: 8rpx;
}
.aao-bubble.is-error {
  border-color: rgba(215, 76, 100, 0.36);
  background: rgba(215, 76, 100, 0.10);
  color: var(--danger);
}
.aao-thinking {
  display: flex;
  align-items: center;
  gap: 7rpx;
}
.aao-thinking-text {
  color: var(--text-secondary);
  font-size: 22rpx;
}
.aao-dot {
  width: 8rpx;
  height: 8rpx;
  border-radius: 50%;
  background: var(--accent-ink);
  opacity: 0.35;
  animation: chat-orb-dot-blink 1.2s ease-in-out infinite;
}
.aao-dot-2 { animation-delay: 0.2s; }
.aao-dot-3 { animation-delay: 0.4s; }
@keyframes chat-orb-dot-blink {
  0%, 100% { opacity: 0.25; transform: scale(0.85); }
  50% { opacity: 1; transform: scale(1.1); }
}
.aao-rich-body {
  display: flex;
  flex-direction: column;
  gap: 4rpx;
}
.aao-cursor {
  margin-left: 3rpx;
  color: var(--accent-ink);
  animation: chat-cursor-blink 0.85s ease-in-out infinite;
}
@keyframes chat-cursor-blink {
  0%, 100% { opacity: 0.28; }
  50% { opacity: 1; }
}
.aao-msg-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8rpx;
}
.aao-msg-act-btn {
  display: inline-flex;
  align-items: center;
  gap: 4rpx;
  margin: 0;
  padding: 4rpx 12rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text-secondary);
  font-size: 18rpx;
  font-weight: 660;
  line-height: 1.3;
  transition: transform 120ms ease;
}
.aao-msg-act-btn::after { border: 0; }
.aao-msg-act-btn:active { transform: scale(0.95); }
.aao-msg-act-btn.is-fav {
  border-color: rgba(245, 166, 35, 0.52);
  background: rgba(245, 166, 35, 0.14);
  color: #b77505;
}
.aao-msg-act-btn.is-active {
  border-color: rgba(var(--accent-rgb), 0.45);
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
}
.aao-msg-act-btn.is-import {
  border-color: rgba(56, 178, 172, 0.48);
  background: rgba(56, 178, 172, 0.14);
  color: #1f8a84;
}
.aao-retry-btn {
  margin: 0;
  padding: 5rpx 18rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.46);
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
  font-size: 19rpx;
  font-weight: 720;
  line-height: 1.3;
}
.aao-retry-btn::after { border: 0; }
.aao-retry-btn[disabled] { opacity: 0.45; }
.aao-continue-row {
  max-width: 88%;
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8rpx 12rpx;
  padding: 6rpx 12rpx;
  border-radius: 14rpx;
  border: 1rpx solid rgba(217, 142, 20, 0.34);
  background: rgba(245, 179, 54, 0.12);
}
.aao-continue-hint {
  color: #9e5d06;
  font-size: 19rpx;
  font-weight: 660;
}
.aao-continue-btn {
  margin: 0;
  padding: 5rpx 16rpx;
  border: 0;
  border-radius: 999rpx;
  background: var(--accent-gradient);
  color: var(--accent-contrast);
  font-size: 19rpx;
  font-weight: 720;
  line-height: 1.3;
}
.aao-continue-btn::after { border: 0; }

@media (prefers-reduced-motion: reduce) {
  .dot,
  .aao-dot,
  .aao-cursor,
  .followups {
    animation: none;
  }
}
</style>

<style>
html.is-tablet .chat-viewport.is-panel .bubble {
  max-width: 82%;
}
html[data-theme="dark"] .chat-viewport.is-panel .fav-btn.is-fav,
html.has-photo.photo-dark .chat-viewport.is-panel .fav-btn.is-fav {
  border-color: rgba(245, 189, 86, 0.52);
  background: rgba(245, 189, 86, 0.18);
  color: #fcd88f;
}
html[data-theme="dark"] .chat-viewport.is-panel .continue-btn,
html.has-photo.photo-dark .chat-viewport.is-panel .continue-btn {
  background: linear-gradient(135deg, rgba(var(--accent-rgb), .26), rgba(56, 178, 172, .22));
  border-color: rgba(var(--accent-rgb), .56);
}
html[data-theme="dark"] .chat-viewport.is-panel .truncated-tip,
html.has-photo.photo-dark .chat-viewport.is-panel .truncated-tip {
  color: #ffc57c;
}
html[data-theme="dark"] .chat-viewport.is-panel .import-exam-btn,
html.has-photo.photo-dark .chat-viewport.is-panel .import-exam-btn {
  border-color: rgba(86, 212, 206, .48);
  background: rgba(56, 178, 172, .22);
  color: #8ceae5;
}
html[data-theme="dark"] .chat-viewport.is-orb .aao-msg-item.is-assistant .aao-bubble,
html.has-photo.photo-dark .chat-viewport.is-orb .aao-msg-item.is-assistant .aao-bubble {
  background: rgba(30, 42, 60, 0.88);
  border-color: rgba(180, 206, 238, 0.18);
}
html.glass-off .chat-viewport.is-orb .aao-msg-item.is-assistant .aao-bubble {
  background: #ffffff;
  border-color: var(--line);
}
html.glass-off[data-theme="dark"] .chat-viewport.is-orb .aao-msg-item.is-assistant .aao-bubble,
html.glass-off.has-photo.photo-dark .chat-viewport.is-orb .aao-msg-item.is-assistant .aao-bubble {
  background: #1f2e42;
  border-color: var(--line);
}
html[data-theme="dark"] .chat-viewport.is-orb .aao-bubble.is-error,
html.has-photo.photo-dark .chat-viewport.is-orb .aao-bubble.is-error {
  background: rgba(255, 130, 149, 0.14);
  border-color: rgba(255, 130, 149, 0.36);
}
html[data-theme="dark"] .chat-viewport.is-orb .aao-continue-row,
html.has-photo.photo-dark .chat-viewport.is-orb .aao-continue-row {
  border-color: rgba(245, 189, 86, 0.36);
  background: rgba(245, 189, 86, 0.14);
}
html[data-theme="dark"] .chat-viewport.is-orb .aao-continue-hint,
html.has-photo.photo-dark .chat-viewport.is-orb .aao-continue-hint {
  color: #fcd88f;
}
html[data-theme="dark"] .chat-viewport.is-orb .aao-msg-act-btn.is-fav,
html.has-photo.photo-dark .chat-viewport.is-orb .aao-msg-act-btn.is-fav {
  border-color: rgba(245, 189, 86, 0.52);
  background: rgba(245, 189, 86, 0.18);
  color: #fcd88f;
}
html[data-theme="dark"] .chat-viewport.is-orb .aao-msg-act-btn.is-import,
html.has-photo.photo-dark .chat-viewport.is-orb .aao-msg-act-btn.is-import {
  border-color: rgba(86, 212, 206, 0.48);
  background: rgba(56, 178, 172, 0.22);
  color: #8ceae5;
}
</style>
