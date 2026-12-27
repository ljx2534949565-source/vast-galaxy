<template>
  <view v-if="settings.aiOrbEnabled" class="ai-agent-orb-root">
    <!-- 悬浮球：纯 transform: translate3d 定位与缩放，绝不动 backdrop-filter / border-radius / blur -->
    <view
      ref="orbEl"
      class="aao-orb-anchor"
      :class="{
        'is-dragging': isDragging,
        'is-snapping': isSnapping,
        'is-hidden': aiContext.orbOpen
      }"
      :style="orbAnchorStyle"
      role="button"
      aria-label="AI 助教悬浮球：轻点打开半屏抽屉，按住可拖动贴边"
      @click="onClickOrb"
    >
      <view class="aao-orb-body" :class="{ 'is-busy': generating }">
        <view class="aao-orb-ring" aria-hidden="true" />
        <AppIcon class="aao-orb-icon" name="sparkles" :size="22" />
        <view v-if="activeToolCount > 0" class="aao-orb-dot" aria-hidden="true" />
      </view>
    </view>

    <!-- 半屏透视玻璃抽屉：z-index 420，低于 ConfirmDialog(999) 且高于 380 系列弹窗 -->
    <view
      v-if="drawerMounted"
      class="aao-drawer-mask"
      :class="{ 'is-open': drawerOpen }"
      @click="closeDrawer"
    >
      <view
        class="aao-drawer glass-card"
        :class="{ 'is-open': drawerOpen }"
        role="dialog"
        aria-modal="true"
        aria-label="AI 助教悬浮抽屉"
        @click.stop
      >
        <view class="aao-handle" aria-hidden="true" />

        <!-- 顶栏：上下文徽标 + 工具数小标 + 清空 + 关闭 -->
        <view class="aao-head">
          <view class="aao-head-left">
            <view class="aao-badge-row">
              <text
                class="aao-ctx-badge"
                :class="{ 'is-pure': !contextEnabled }"
              >{{ contextBadgeText }}</text>
              <text
                class="aao-tool-badge"
                :class="{ 'is-lite': activeToolCount === 0 }"
              >{{ toolBadgeText }}</text>
            </view>
            <view v-if="canSwitchEngine" class="aao-engine-row">
              <button
                class="aao-engine-pill"
                :class="{ on: activeEngine === 'cloud' }"
                :disabled="generating"
                @click="preferredEngine = 'cloud'"
              >云端</button>
              <button
                class="aao-engine-pill"
                :class="{ on: activeEngine === 'local' }"
                :disabled="generating"
                @click="preferredEngine = 'local'"
              >本地</button>
            </view>
            <text v-else class="aao-engine-hint">{{ engineStatusText }}</text>
          </view>

          <view class="aao-head-actions">
            <button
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

        <!-- 快捷提问气泡 -->
        <view class="aao-quick-row">
          <button
            v-for="q in quickPrompts"
            :key="q"
            class="aao-quick-chip"
            :disabled="generating"
            @click="onQuickPrompt(q)"
          >{{ q }}</button>
        </view>

        <!-- 消息列表（零 v-html / innerHTML；启用 content-visibility: auto） -->
        <view ref="msgListEl" class="aao-msg-list">
          <view v-if="messages.length === 0" class="aao-empty">
            <view class="aao-empty-icon">
              <AppIcon name="sparkles" :size="20" />
            </view>
            <text class="aao-empty-title">
              {{ hasAnyEngine ? '随时问我，不打断当前学习' : '还未连接可用 AI 引擎' }}
            </text>
            <text class="aao-empty-sub">
              {{
                hasAnyEngine
                  ? (contextEnabled ? '已自动挂载上方页面视野，可直接点快捷提问。' : '当前为纯净对话模式，不会读取当前页面或题干。')
                  : '请先在「AI」页开启联网总开关并配置云端 API，或加载离线 GGUF 本地模型。'
              }}
            </text>
          </view>

          <view
            v-for="msg in messages"
            :key="msg.id"
            class="aao-msg-item"
            :class="`is-${msg.role}`"
          >
            <view class="aao-bubble" :class="{ 'is-error': msg.error }">
              <view v-if="msg.role === 'assistant' && msg.pending && !msg.content" class="aao-thinking">
                <text class="aao-thinking-text">思考中</text>
                <view class="aao-dot" />
                <view class="aao-dot aao-dot-2" />
                <view class="aao-dot aao-dot-3" />
              </view>

              <view v-else class="aao-rich-body">
                <template v-for="(block, bIdx) in parseMessageBlocks(msg.content)" :key="bIdx">
                  <view v-if="block.kind === 'code'" class="aao-code-block">
                    <text class="aao-code-text">{{ block.text }}</text>
                  </view>
                  <view v-else-if="block.kind === 'empty'" class="aao-line-gap" />
                  <view v-else class="aao-line">
                    <template v-for="(seg, sIdx) in block.segments" :key="sIdx">
                      <text v-if="seg.kind === 'bold'" class="aao-seg-bold">{{ seg.text }}</text>
                      <text v-else-if="seg.kind === 'code'" class="aao-seg-code">{{ seg.text }}</text>
                      <text v-else class="aao-seg-text">{{ seg.text }}</text>
                    </template>
                    <text
                      v-if="msg.pending && bIdx === parseMessageBlocks(msg.content).length - 1"
                      class="aao-cursor"
                      aria-hidden="true"
                    >▍</text>
                  </view>
                </template>
              </view>
            </view>

            <!-- 截断一键续写提示条（零工具流式 / 工具非流式 / 本地均适用） -->
            <view
              v-if="msg.role === 'assistant' && msg.truncated && !msg.pending && !generating && msg.content"
              class="aao-continue-row"
            >
              <text class="aao-continue-hint">回复因长度上限截断</text>
              <button
                class="aao-continue-btn"
                @click="continueMessage(msg)"
              >继续生成 / 续写</button>
            </view>

            <!-- AI 工具执行回执卡（写操作带一键撤销按钮） -->
            <view
              v-for="(rc, rIdx) in msg.receipts || []"
              :key="`${msg.id}_rc_${rIdx}`"
              class="aao-receipt-card"
              :class="{
                'is-write': rc.group === 'write' && rc.ok,
                'is-fail': !rc.ok,
                'is-undone': rc.undone
              }"
            >
              <view class="aao-receipt-main">
                <text class="aao-receipt-tag">
                  {{ rc.undone ? '已撤销' : (rc.group === 'write' ? '已执行写入' : (rc.ok ? '已读取' : '已拦截')) }}
                </text>
                <text class="aao-receipt-text">{{ rc.summary }}</text>
              </view>
              <button
                v-if="rc.group === 'write' && rc.ok && rc.undoPayload"
                class="aao-undo-btn"
                :disabled="rc.undone"
                @click="onUndoReceipt(rc)"
              >{{ rc.undone ? '已撤销' : '撤销' }}</button>
            </view>
          </view>
        </view>

        <!-- 输入区（兼容软键盘 --keyboard-height） -->
        <view class="aao-input-bar">
          <textarea
            v-model="inputText"
            class="aao-input"
            :maxlength="800"
            :auto-height="true"
            confirm-type="send"
            placeholder="问难句、问选哪题，或说“帮我收藏这个词”…"
            aria-label="向 AI 助教提问"
            @confirm="onSend"
          />
          <button
            v-if="generating"
            class="aao-send-btn is-stop"
            aria-label="停止生成"
            @click="stopGeneration"
          >
            <text class="aao-stop-square" />
          </button>
          <button
            v-else
            class="aao-send-btn"
            :disabled="!inputText.trim()"
            aria-label="发送消息"
            @click="onSend"
          >
            <AppIcon name="send" :size="17" />
          </button>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import { getRareMeaning } from '@/data/rareMeanings';
import { useAiContextStore } from '@/stores/aiContext';
import { useExamStore } from '@/stores/exam';
import { useLabStore } from '@/stores/lab';
import { useProgressStore } from '@/stores/progress';
import { useSettingsStore } from '@/stores/settings';
import {
  buildAgentRequestBody,
  buildAgentSystemPrompt,
  executeAiToolCall,
  getActiveAiTools,
  parseToolCallsFromResponse,
  type AgentMessage,
  type AiToolRuntime,
  type ToolExecutionReceipt
} from '@/utils/aiAgentTools';
import { AI_TOOL_META, getActiveAiToolIds } from '@/utils/aiComplexity';
import { buildContinuePrompt, resolveEndpoint, translateNetworkError, describeHttpError } from '@/utils/chat';
import { cancelCloudStream, streamChat } from '@/utils/cloudStream';
import { lookupCoreWord } from '@/utils/examPlugins/readingPartA';
import { localDateKey } from '@/utils/heatmap';
import { generateStream as localGenerateStream, runLocalExclusive } from '@/utils/localModel';

interface UiReceipt extends ToolExecutionReceipt {
  undone?: boolean;
}

interface UiMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  pending?: boolean;
  error?: boolean;
  truncated?: boolean;
  receipts?: UiReceipt[];
}

interface TextSeg {
  kind: 'text' | 'bold' | 'code';
  text: string;
}

interface ParsedBlock {
  kind: 'line' | 'empty' | 'code';
  text?: string;
  segments?: TextSeg[];
}

interface OrbPoint {
  x: number;
  y: number;
}

const POSITION_KEY = 'ky_v1_ai_orb_position';
const ORB_SIZE = 48;
const EDGE_MARGIN = 10;
const DRAG_THRESHOLD_PX = 7;
const TOP_SAFE_GAP = 72;
const BOTTOM_SAFE_GAP = 140; // 避开底部导航栏与右下 MusicOrb
const TOTAL_TOOL_COUNT = Object.keys(AI_TOOL_META).length;

const quickPrompts = [
  '拆解当前难句',
  '为什么选这题',
  '给我做学情诊断',
  '帮我收藏重点词'
];

// 跨页面共享悬浮球位置（避免切页时闪烁回默认点）
const sharedPos = ref<OrbPoint | null>(null);

const settings = useSettingsStore();
const lab = useLabStore();
const progress = useProgressStore();
const exam = useExamStore();
const aiContext = useAiContextStore();

const orbEl = ref<HTMLElement | null>(null);
const msgListEl = ref<HTMLElement | null>(null);

const isDragging = ref(false);
const isSnapping = ref(false);
const drawerMounted = ref(false);
const drawerOpen = ref(false);

const preferredEngine = ref<'cloud' | 'local'>('cloud');
const messages = ref<UiMessage[]>([]);
const inputText = ref('');
const generating = ref(false);

let runId = 0;
let drawerUnmountTimer: ReturnType<typeof setTimeout> | null = null;
let snapTimer: ReturnType<typeof setTimeout> | null = null;
let rafOpenId = 0;

/* ── 引擎与能力状态 ── */
const hasCloud = computed(() => lab.cloudReady && lab.ai.network === true);
const hasLocal = computed(() => lab.localLoaded);
const hasAnyEngine = computed(() => hasCloud.value || hasLocal.value);
const canSwitchEngine = computed(() => hasCloud.value && hasLocal.value);
const activeEngine = computed<'cloud' | 'local'>(() => {
  if (hasCloud.value && hasLocal.value) return preferredEngine.value;
  if (hasCloud.value) return 'cloud';
  return 'local';
});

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

const activeToolCount = computed(() => getActiveAiToolIds(settings.aiFeatures).length);
const toolBadgeText = computed(() =>
  activeToolCount.value === 0 ? '零工具极简' : `${activeToolCount.value}/${TOTAL_TOOL_COUNT} 工具`
);

const orbAnchorStyle = computed<Record<string, string>>(() => {
  const pos = sharedPos.value ?? computeDefaultPosition();
  return {
    transform: `translate3d(${pos.x.toFixed(1)}px, ${pos.y.toFixed(1)}px, 0)`
  };
});

/* ── 纯 GPU 拖动与边缘吸附 ── */
function readInsetPx(varName: string): number {
  if (typeof window === 'undefined' || typeof document === 'undefined') return 0;
  const raw = window.getComputedStyle(document.documentElement).getPropertyValue(varName);
  const parsed = Number.parseFloat(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function viewportSize(): { vw: number; vh: number } {
  if (typeof window === 'undefined') return { vw: 390, vh: 844 };
  return {
    vw: window.innerWidth || 390,
    vh: window.innerHeight || 844
  };
}

function computeDefaultPosition(): OrbPoint {
  const { vw, vh } = viewportSize();
  const minY = readInsetPx('--inset-top') + TOP_SAFE_GAP;
  const maxY = Math.max(minY, vh - readInsetPx('--inset-bottom') - BOTTOM_SAFE_GAP - ORB_SIZE);
  const y = Math.min(maxY, Math.max(minY, vh * 0.22));
  return {
    x: Math.max(EDGE_MARGIN, vw - ORB_SIZE - EDGE_MARGIN),
    y
  };
}

function clampPoint(p: OrbPoint): OrbPoint {
  const { vw, vh } = viewportSize();
  const minX = EDGE_MARGIN;
  const maxX = Math.max(EDGE_MARGIN, vw - ORB_SIZE - EDGE_MARGIN);
  const minY = readInsetPx('--inset-top') + TOP_SAFE_GAP;
  const maxY = Math.max(minY, vh - readInsetPx('--inset-bottom') - BOTTOM_SAFE_GAP - ORB_SIZE);
  return {
    x: Math.min(maxX, Math.max(minX, Number.isFinite(p.x) ? p.x : maxX)),
    y: Math.min(maxY, Math.max(minY, Number.isFinite(p.y) ? p.y : vh * 0.22))
  };
}

function snapPoint(p: OrbPoint): OrbPoint {
  const { vw } = viewportSize();
  const clamped = clampPoint(p);
  const maxX = Math.max(EDGE_MARGIN, vw - ORB_SIZE - EDGE_MARGIN);
  const targetX = clamped.x + ORB_SIZE / 2 < vw / 2 ? EDGE_MARGIN : maxX;
  return { x: targetX, y: clamped.y };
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
    // 忽略读取异常，回落到默认右侧中上停靠
  }
  sharedPos.value = computeDefaultPosition();
}

function persistPosition(p: OrbPoint) {
  try {
    uni.setStorageSync(POSITION_KEY, { x: Math.round(p.x), y: Math.round(p.y) });
  } catch {
    // 忽略写入异常
  }
}

function resolveOrbEl(): HTMLElement | null {
  const raw = orbEl.value as unknown as { $el?: unknown } | null;
  if (raw instanceof HTMLElement) return raw;
  if (raw?.$el instanceof HTMLElement) return raw.$el;
  return typeof document !== 'undefined'
    ? (document.querySelector('.aao-orb-anchor') as HTMLElement | null)
    : null;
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

/* ── 抽屉开合（仅 transform / opacity） ── */
function openDrawer() {
  aiContext.orbOpen = true;
}

function closeDrawer() {
  aiContext.closeOrb();
}

function mountDrawerAnim() {
  if (drawerUnmountTimer !== null) {
    clearTimeout(drawerUnmountTimer);
    drawerUnmountTimer = null;
  }
  drawerMounted.value = true;
  if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
    if (rafOpenId) window.cancelAnimationFrame(rafOpenId);
    rafOpenId = window.requestAnimationFrame(() => {
      rafOpenId = window.requestAnimationFrame(() => {
        rafOpenId = 0;
        drawerOpen.value = true;
        scrollToBottom();
      });
    });
  } else {
    drawerOpen.value = true;
  }
}

function unmountDrawerAnim() {
  if (rafOpenId && typeof window !== 'undefined') {
    window.cancelAnimationFrame(rafOpenId);
    rafOpenId = 0;
  }
  drawerOpen.value = false;
  if (drawerUnmountTimer !== null) clearTimeout(drawerUnmountTimer);
  drawerUnmountTimer = setTimeout(() => {
    drawerUnmountTimer = null;
    if (!drawerOpen.value) drawerMounted.value = false;
  }, 210);
}

function scrollToBottom() {
  nextTick(() => {
    const raw = msgListEl.value as unknown as { $el?: unknown } | null;
    const el = raw instanceof HTMLElement ? raw : (raw?.$el instanceof HTMLElement ? raw.$el : null);
    if (el) el.scrollTop = el.scrollHeight;
  });
}

/* ── 零 v-html 安全分段解析（支持代码块 / **加粗** / `行内代码`） ── */
function parseInlineSegments(line: string): TextSeg[] {
  const segs: TextSeg[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let last = 0;
  let match: RegExpExecArray | null = pattern.exec(line);
  while (match !== null) {
    if (match.index > last) {
      segs.push({ kind: 'text', text: line.slice(last, match.index) });
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      segs.push({ kind: 'bold', text: token.slice(2, -2) });
    } else if (token.startsWith('`') && token.endsWith('`')) {
      segs.push({ kind: 'code', text: token.slice(1, -1) });
    }
    last = match.index + token.length;
    match = pattern.exec(line);
  }
  if (last < line.length) {
    segs.push({ kind: 'text', text: line.slice(last) });
  }
  return segs.length ? segs : [{ kind: 'text', text: line }];
}

function parseMessageBlocks(raw: string): ParsedBlock[] {
  const text = String(raw || '');
  if (!text) return [];
  const blocks: ParsedBlock[] = [];
  const lines = text.split(/\r?\n/);
  let inCode = false;
  let codeLines: string[] = [];

  for (const line of lines) {
    if (/^\s*```/.test(line)) {
      if (inCode) {
        blocks.push({ kind: 'code', text: codeLines.join('\n') });
        codeLines = [];
        inCode = false;
      } else {
        inCode = true;
      }
      continue;
    }
    if (inCode) {
      codeLines.push(line);
      continue;
    }
    const trimmed = line.trim();
    if (!trimmed) {
      if (blocks.length > 0 && blocks[blocks.length - 1].kind !== 'empty') {
        blocks.push({ kind: 'empty' });
      }
      continue;
    }
    blocks.push({ kind: 'line', segments: parseInlineSegments(line) });
  }
  if (inCode && codeLines.length > 0) {
    blocks.push({ kind: 'code', text: codeLines.join('\n') });
  }
  return blocks;
}

/* ── AI 工具运行时 & 一键撤销 ── */
function buildToolRuntime(): AiToolRuntime {
  return {
    getStudySummary: () => {
      if (!progress.loaded) progress.init();
      if (!exam.loaded) exam.init();
      const todayKey = localDateKey();
      const todayLog = progress.dailyLog[todayKey];
      const wanted = progress.wantedWords(8).map((w) => ({
        word: w.word,
        meaning: w.meaning,
        wrongCount: progress.wrongCountOf(w.id)
      }));
      return {
        totalWords: progress.total,
        mastered: progress.mastered,
        learning: progress.learning,
        dueCount: progress.dueCount,
        mistakeCount: progress.mistakes.length,
        todayStudied: todayLog?.studied ?? 0,
        todayCorrect: todayLog?.correct ?? 0,
        topWeakWords: wanted,
        examArchiveCount: exam.archive.length,
        examWrongCount: exam.wrongQuestions.length
      };
    },
    getCurrentContext: () => {
      if (!contextEnabled.value) {
        return { disabled: true, note: '用户已关闭当前上下文读取开关。' };
      }
      return {
        context: aiContext.current,
        summary: aiContext.formatContextSummary()
      };
    },
    lookupWordLocation: ({ word }) => {
      const hit = lookupCoreWord(word);
      const rare = getRareMeaning(word);
      if (!hit) {
        return { found: false, word, message: '未在核心 2192 词库中找到该词。', rare };
      }
      return {
        found: true,
        wordId: hit.id,
        word: hit.word,
        phonetic: hit.phonetic,
        pos: hit.pos,
        meaning: hit.meaning,
        unit: hit.unit,
        lesson: hit.lesson ?? null,
        wrongCount: progress.wrongCountOf(hit.id),
        favorite: progress.isWordFavorite(hit.id),
        note: progress.getWordNote(hit.id) || '',
        rare
      };
    },
    getExamMistakes: ({ limit = 5 }) => {
      const cap = Math.max(1, Math.min(15, Math.floor(limit)));
      return exam.wrongQuestions.slice(0, cap);
    },
    favoriteWord: ({ word, note }) => {
      const hit = lookupCoreWord(word);
      if (!hit) {
        throw new Error(`未在核心词库中找到单词「${word}」`);
      }
      const prevFav = progress.isWordFavorite(hit.id);
      const prevNote = progress.getWordNote(hit.id) || '';
      progress.setWordFavorite(hit.id, true, note || prevNote || undefined);
      return {
        summary: `已收藏核心词「${hit.word}」${note ? `（笔记：${note}）` : ''}。`,
        data: { wordId: hit.id, word: hit.word, unit: hit.unit, lesson: hit.lesson },
        undoLabel: `撤销收藏「${hit.word}」`,
        undoPayload: {
          action: 'unfavorite_word',
          wordId: hit.id,
          word: hit.word,
          prevFav,
          prevNote
        }
      };
    },
    addWordMistake: ({ word, reason }) => {
      const hit = lookupCoreWord(word);
      if (!hit) {
        throw new Error(`未在核心词库中找到单词「${word}」`);
      }
      const wasPresent = progress.mistakes.some((item) => item.wordId === hit.id);
      progress.recordMistake(hit.id, 'study');
      return {
        summary: `已将「${hit.word}」加入错题本${reason ? `（${reason}）` : ''}。`,
        data: { wordId: hit.id, word: hit.word },
        undoLabel: `撤回错词「${hit.word}」`,
        undoPayload: {
          action: 'remove_word_mistake',
          wordId: hit.id,
          word: hit.word,
          wasPresent
        }
      };
    },
    favoriteQuestion: ({ passageId, questionId }) => {
      const targetPassageId = passageId || aiContext.current?.passageId || exam.activePassage?.id || '';
      if (!targetPassageId) {
        throw new Error('缺少篇章 ID，请先打开一篇阅读真题。');
      }
      const record = exam.archive.find((p) => p.id === targetPassageId);
      const prevFav = Boolean(record?.favoriteQuestionIds?.includes(questionId));
      exam.setQuestionFavorite(targetPassageId, questionId, true);
      return {
        summary: '已收藏当前阅读题目（防存档淘汰）。',
        data: { passageId: targetPassageId, questionId },
        undoLabel: '撤销收藏题目',
        undoPayload: {
          action: 'unfavorite_question',
          passageId: targetPassageId,
          questionId,
          prevFav
        }
      };
    },
    favoritePassage: ({ passageId }) => {
      const targetPassageId = passageId || aiContext.current?.passageId || exam.activePassage?.id || '';
      if (!targetPassageId) {
        throw new Error('缺少篇章 ID。');
      }
      const record = exam.archive.find((p) => p.id === targetPassageId);
      const prevFav = Boolean(record?.favorite);
      exam.setPassageFavorite(targetPassageId, true);
      return {
        summary: `已收藏阅读篇章「${record?.title || targetPassageId}」。`,
        data: { passageId: targetPassageId },
        undoLabel: '撤销收藏篇章',
        undoPayload: {
          action: 'unfavorite_passage',
          passageId: targetPassageId,
          prevFav
        }
      };
    }
  };
}

function onUndoReceipt(rc: UiReceipt) {
  if (rc.undone || !rc.undoPayload) return;
  const payload = rc.undoPayload;
  const action = String(payload.action || '');

  try {
    if (action === 'unfavorite_word') {
      const wordId = Number(payload.wordId) || lookupCoreWord(String(payload.word || ''))?.id;
      if (wordId) {
        const prevFav = Boolean(payload.prevFav);
        const prevNote = typeof payload.prevNote === 'string' ? payload.prevNote : '';
        progress.setWordFavorite(wordId, prevFav, prevNote || undefined);
        if (prevFav) progress.setWordNote(wordId, prevNote);
      }
    } else if (action === 'remove_word_mistake') {
      const wordId = Number(payload.wordId) || lookupCoreWord(String(payload.word || ''))?.id;
      if (wordId && !payload.wasPresent) {
        progress.removeMistake(wordId);
      }
    } else if (action === 'unfavorite_question') {
      const passageId = String(payload.passageId || '');
      const questionId = String(payload.questionId || '');
      if (passageId && questionId) {
        exam.setQuestionFavorite(passageId, questionId, Boolean(payload.prevFav));
      }
    } else if (action === 'unfavorite_passage') {
      const passageId = String(payload.passageId || '');
      if (passageId) {
        exam.setPassageFavorite(passageId, Boolean(payload.prevFav));
      }
    }
    rc.undone = true;
    uni.showToast({ title: '已撤销该操作', icon: 'success' });
  } catch (err) {
    uni.showToast({
      title: (err as Error)?.message || '撤销失败',
      icon: 'none'
    });
  }
}

function isFinishReasonLength(payload: unknown): boolean {
  if (!payload || typeof payload !== 'object') return false;
  const choices = (payload as Record<string, unknown>).choices;
  if (!Array.isArray(choices) || !choices.length) return false;
  const raw = (choices[0] as Record<string, unknown>)?.finish_reason;
  return typeof raw === 'string' && raw.trim().toLowerCase() === 'length';
}

/* ── 云端非流式 JSON POST（优先 CapacitorHttp，H5 降级 fetch） ── */
interface NativeHttp {
  post: (options: Record<string, unknown>) => Promise<{ status?: number; data?: unknown }>;
}

function getNativeHttp(): NativeHttp | null {
  if (typeof window === 'undefined') return null;
  const cap = (window as unknown as {
    Capacitor?: { isNativePlatform?: () => boolean; Plugins?: { CapacitorHttp?: NativeHttp } };
  })?.Capacitor;
  if (!cap?.isNativePlatform?.()) return null;
  return cap.Plugins?.CapacitorHttp ?? null;
}

async function postCloudJson(
  url: string,
  headers: Record<string, string>,
  body: Record<string, unknown>
): Promise<{ ok: boolean; payload?: unknown; error?: string }> {
  try {
    const native = getNativeHttp();
    let status = 0;
    let rawData: unknown = null;
    let rawText = '';

    if (native) {
      const res = await native.post({
        url,
        headers,
        data: body,
        connectTimeout: 12000,
        readTimeout: 45000
      });
      status = Number(res?.status) || 0;
      rawData = res?.data;
      rawText = typeof rawData === 'string' ? rawData : JSON.stringify(rawData ?? '');
    } else {
      const res = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(body)
      });
      status = res.status;
      rawText = await res.text();
    }

    if (status < 200 || status >= 300) {
      return { ok: false, error: describeHttpError(status, rawText) };
    }

    if (rawData && typeof rawData === 'object') {
      return { ok: true, payload: rawData };
    }
    try {
      return { ok: true, payload: JSON.parse(rawText) };
    } catch {
      return { ok: true, payload: rawText };
    }
  } catch (err) {
    return {
      ok: false,
      error: translateNetworkError((err as Error)?.message ?? String(err), url)
    };
  }
}

/* ── 会话发送引擎 ── */
function stopGeneration() {
  runId += 1;
  generating.value = false;
  void cancelCloudStream();
  const last = messages.value[messages.value.length - 1];
  if (last && last.pending) {
    last.pending = false;
    if (!last.content) last.content = '（已停止生成）';
  }
}

function clearConversation() {
  stopGeneration();
  messages.value = [];
}

function onQuickPrompt(text: string) {
  inputText.value = text;
  if (hasAnyEngine.value) {
    void onSend();
  }
}

function buildHistoryForApi(limit = 10): AgentMessage[] {
  return messages.value
    .filter((m) => !m.pending && !m.error && m.content.trim())
    .slice(-limit)
    .map((m) => ({
      role: m.role,
      content: m.content
    }));
}

async function onSend() {
  const prompt = inputText.value.trim();
  if (!prompt || generating.value) return;

  if (!hasAnyEngine.value) {
    messages.value.push(
      { id: `u_${Date.now()}`, role: 'user', content: prompt },
      {
        id: `a_${Date.now()}_err`,
        role: 'assistant',
        error: true,
        content: '当前尚未开启可用 AI 引擎。请前往「AI」页面开启联网总开关并配置云端 API，或加载离线 GGUF 模型后再提问。'
      }
    );
    inputText.value = '';
    scrollToBottom();
    return;
  }

  const currentRun = ++runId;
  inputText.value = '';
  const historyBefore = buildHistoryForApi(10);
  const apiMessages: AgentMessage[] = [...historyBefore, { role: 'user', content: prompt }];

  messages.value.push({ id: `u_${Date.now()}`, role: 'user', content: prompt });
  const assistantMsg: UiMessage = {
    id: `a_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    role: 'assistant',
    content: '',
    pending: true,
    receipts: []
  };
  messages.value.push(assistantMsg);
  generating.value = true;
  scrollToBottom();

  const basePrompt = lab.systemPrompt || '你是精炼、专业的考研英语二助教，请用简体中文直接回答。';
  const contextText = contextEnabled.value ? aiContext.formatContextSummary() : '';
  const activeTools = getActiveAiTools(settings.aiFeatures);
  const engine = activeEngine.value;

  try {
    // ── 分支 A：云端 + 零工具极简（直接走流式，零 tools 字段） ──
    if (engine === 'cloud' && hasCloud.value && activeTools.length === 0) {
      const sysPrompt = buildAgentSystemPrompt(basePrompt, settings.aiFeatures, contextText);
      const res = await streamChat(
        lab.ai,
        apiMessages.map((m) => ({
          role: m.role === 'assistant' ? 'assistant' : 'user',
          content: m.content,
          at: Date.now()
        })),
        sysPrompt,
        (_piece, full) => {
          if (currentRun !== runId) return;
          assistantMsg.content = full;
          scrollToBottom();
        },
        { maxTokens: settings.resolvedCloudMaxTokens('orb') }
      );
      if (currentRun !== runId) return;
      if (!res.ok && !assistantMsg.content) {
        assistantMsg.error = true;
        assistantMsg.content = res.error || '云端请求失败，请检查网络或配置。';
      } else {
        if (res.text) {
          assistantMsg.content = res.text;
        }
        assistantMsg.truncated = res.truncated === true;
      }
      return;
    }

    // ── 分支 B：云端 + 已启用工具（Function Calling 双轨） ──
    if (engine === 'cloud' && hasCloud.value) {
      const endpoint = resolveEndpoint(lab.ai);
      if (!endpoint) {
        assistantMsg.error = true;
        assistantMsg.content = '还没配置好：请确认联网总开关已打开、接口地址与 Key 有效。';
        return;
      }
      const reqBody = buildAgentRequestBody({
        messages: apiMessages,
        model: lab.ai.model,
        features: settings.aiFeatures,
        systemPrompt: basePrompt,
        contextText,
        stream: false
      });
      reqBody.max_tokens = settings.resolvedCloudMaxTokens('orb');
      const firstRes = await postCloudJson(endpoint.url, endpoint.headers, reqBody);
      if (currentRun !== runId) return;
      if (!firstRes.ok) {
        assistantMsg.error = true;
        assistantMsg.content = firstRes.error || '云端请求失败，请稍后重试。';
        return;
      }

      const firstTruncated = isFinishReasonLength(firstRes.payload);
      const parsed = parseToolCallsFromResponse(firstRes.payload);
      if (parsed.toolCalls.length === 0) {
        assistantMsg.content = parsed.content || '模型返回了空内容，请换个问法重试。';
        assistantMsg.truncated = firstTruncated;
        return;
      }

      // 执行工具并收集回执
      const runtime = buildToolRuntime();
      const receipts: UiReceipt[] = [];
      const toolReplyMessages: AgentMessage[] = [];
      for (const call of parsed.toolCalls.slice(0, 6)) {
        const receipt = await executeAiToolCall(
          { name: call.name, arguments: call.arguments },
          settings.aiFeatures,
          runtime
        );
        receipts.push({ ...receipt, undone: false });
        toolReplyMessages.push({
          role: 'tool',
          tool_call_id: call.id,
          name: call.name,
          content: JSON.stringify({
            ok: receipt.ok,
            summary: receipt.summary,
            data: receipt.data,
            error: receipt.error
          })
        });
      }
      if (currentRun !== runId) return;
      assistantMsg.receipts = receipts;

      // 回传工具结果生成最终中文回复
      const openaiCalls = parsed.toolCalls.slice(0, 6).map((c) => ({
        id: c.id,
        type: 'function',
        function: {
          name: c.name,
          arguments: JSON.stringify(c.arguments || {})
        }
      }));
      const followUpBody = buildAgentRequestBody({
        messages: [
          ...apiMessages,
          {
            role: 'assistant',
            content: parsed.content || '',
            tool_calls: openaiCalls
          },
          ...toolReplyMessages
        ],
        model: lab.ai.model,
        features: settings.aiFeatures,
        systemPrompt: basePrompt,
        contextText,
        stream: false
      });
      followUpBody.max_tokens = settings.resolvedCloudMaxTokens('orb');
      // 第二轮禁止递归再调工具，避免死循环
      delete followUpBody.tools;
      delete followUpBody.tool_choice;

      const secondRes = await postCloudJson(endpoint.url, endpoint.headers, followUpBody);
      if (currentRun !== runId) return;
      if (secondRes.ok) {
        const finalParsed = parseToolCallsFromResponse(secondRes.payload);
        assistantMsg.content = finalParsed.content || parsed.content || receipts.map((r) => r.summary).join('\n');
        assistantMsg.truncated = isFinishReasonLength(secondRes.payload);
      } else {
        assistantMsg.content = parsed.content || receipts.map((r) => r.summary).join('\n');
        assistantMsg.truncated = firstTruncated;
      }
      scrollToBottom();
      return;
    }

    // ── 分支 C：本地 GGUF 模型（严守 runLocalExclusive 互斥锁） ──
    if (hasLocal.value) {
      const sysPrompt = buildAgentSystemPrompt(basePrompt, settings.aiFeatures, contextText);
      const flatPrompt = [
        sysPrompt,
        ...apiMessages.map((m) => `${m.role === 'user' ? '用户' : '助教'}：${m.content}`),
        '助教：'
      ].join('\n\n');

      const res = await runLocalExclusive(() =>
        localGenerateStream(
          flatPrompt,
          (_piece, full) => {
            if (currentRun !== runId) return;
            assistantMsg.content = full;
            scrollToBottom();
          },
          { maxTokens: settings.resolvedLocalPredict }
        )
      );
      if (currentRun !== runId) return;

      const finalText = (res.text || assistantMsg.content || '').trim();
      if (!res.ok && !finalText) {
        assistantMsg.error = true;
        assistantMsg.content = res.error || '本地模型推理失败，请重试。';
        return;
      }

      if (activeTools.length > 0) {
        const parsed = parseToolCallsFromResponse(finalText);
        if (parsed.toolCalls.length > 0) {
          const runtime = buildToolRuntime();
          const receipts: UiReceipt[] = [];
          for (const call of parsed.toolCalls.slice(0, 4)) {
            const receipt = await executeAiToolCall(
              { name: call.name, arguments: call.arguments },
              settings.aiFeatures,
              runtime
            );
            receipts.push({ ...receipt, undone: false });
          }
          if (currentRun !== runId) return;
          assistantMsg.receipts = receipts;
          assistantMsg.content = parsed.content || receipts.map((r) => r.summary).join('\n');
          assistantMsg.truncated = false;
          return;
        }
      }
      assistantMsg.content = finalText;
      assistantMsg.truncated = res.truncated === true;
      return;
    }
  } catch (err) {
    if (currentRun !== runId) return;
    assistantMsg.error = true;
    assistantMsg.content = (err as Error)?.message || '执行出错，请稍后重试。';
  } finally {
    if (currentRun === runId) {
      assistantMsg.pending = false;
      generating.value = false;
      scrollToBottom();
    }
  }
}

async function continueMessage(msg: UiMessage) {
  if (generating.value || msg.role !== 'assistant' || !msg.truncated || !msg.content.trim()) return;
  if (!hasAnyEngine.value) {
    uni.showToast({ title: '暂无可用 AI 引擎，无法续写', icon: 'none' });
    return;
  }

  const currentRun = ++runId;
  const baseText = msg.content;
  const continuePrompt = buildContinuePrompt(baseText);
  const idx = messages.value.indexOf(msg);
  const priorTurns = (idx > 0 ? messages.value.slice(0, idx) : [])
    .filter((m) => !m.pending && !m.error && m.content.trim())
    .slice(-6)
    .map((m) => ({
      role: m.role,
      content: m.content,
      at: Date.now()
    }));

  const basePrompt = lab.systemPrompt || '你是精炼、专业的考研英语二助教，请用简体中文直接回答。';
  const contextText = contextEnabled.value ? aiContext.formatContextSummary() : '';
  const sysPrompt = contextText ? `${basePrompt}\n\n${contextText}` : basePrompt;
  const engine = activeEngine.value;

  msg.pending = true;
  msg.truncated = false;
  generating.value = true;
  scrollToBottom();

  try {
    if (engine === 'cloud' && hasCloud.value) {
      const res = await streamChat(
        lab.ai,
        [
          ...priorTurns,
          { role: 'assistant', content: baseText, at: Date.now() },
          { role: 'user', content: continuePrompt, at: Date.now() }
        ],
        sysPrompt,
        (_piece, full) => {
          if (currentRun !== runId) return;
          msg.content = baseText + full;
          scrollToBottom();
        },
        { maxTokens: settings.resolvedCloudMaxTokens('orb') }
      );
      if (currentRun !== runId) return;
      if (!res.ok && !res.text && msg.content === baseText) {
        msg.truncated = true;
        uni.showToast({ title: res.error || '续写失败，请重试', icon: 'none' });
        return;
      }
      if (res.text) {
        msg.content = baseText + res.text;
      }
      msg.truncated = res.truncated === true;
      return;
    }

    if (hasLocal.value) {
      const flatPrompt = [
        sysPrompt,
        ...priorTurns.map((m) => `${m.role === 'user' ? '用户' : '助教'}：${m.content}`),
        `助教：${baseText}`,
        `用户：${continuePrompt}`,
        '助教：'
      ].join('\n\n');

      const res = await runLocalExclusive(() =>
        localGenerateStream(
          flatPrompt,
          (_piece, full) => {
            if (currentRun !== runId) return;
            msg.content = baseText + full;
            scrollToBottom();
          },
          { maxTokens: settings.resolvedLocalPredict }
        )
      );
      if (currentRun !== runId) return;
      const appended = res.text || '';
      if (!res.ok && !appended && msg.content === baseText) {
        msg.truncated = true;
        uni.showToast({ title: res.error || '本地续写失败，请重试', icon: 'none' });
        return;
      }
      if (appended) {
        msg.content = baseText + appended;
      }
      msg.truncated = res.truncated === true;
    }
  } catch (err) {
    if (currentRun !== runId) return;
    if (msg.content === baseText) msg.truncated = true;
    uni.showToast({ title: (err as Error)?.message || '续写出错，请重试', icon: 'none' });
  } finally {
    if (currentRun === runId) {
      msg.pending = false;
      generating.value = false;
      scrollToBottom();
    }
  }
}

/* ── 生命周期与外部触发 ── */
watch(
  () => aiContext.orbOpen,
  (isOpen) => {
    if (isOpen) {
      lab.init();
      if (!progress.loaded) progress.init();
      if (!exam.loaded) exam.init();
      preferredEngine.value = hasCloud.value ? 'cloud' : 'local';
      mountDrawerAnim();
      const pending = aiContext.consumePendingPrompt();
      if (pending) {
        inputText.value = pending;
        if (hasAnyEngine.value && !generating.value) {
          void nextTick(() => {
            void onSend();
          });
        }
      }
    } else {
      unmountDrawerAnim();
    }
  },
  { immediate: true }
);

watch(
  () => settings.aiOrbEnabled,
  async (enabled) => {
    if (enabled) {
      restorePosition();
      await nextTick();
      bindPointerListeners();
    } else {
      unbindPointerListeners();
      if (aiContext.orbOpen) aiContext.closeOrb();
    }
  }
);

onMounted(async () => {
  lab.init();
  if (!exam.loaded) exam.init();
  restorePosition();
  if (typeof window !== 'undefined') {
    window.addEventListener('resize', onViewportResize);
  }
  if (settings.aiOrbEnabled) {
    await nextTick();
    bindPointerListeners();
  }
});

onBeforeUnmount(() => {
  stopGeneration();
  unbindPointerListeners();
  if (typeof window !== 'undefined') {
    window.removeEventListener('resize', onViewportResize);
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
.aao-orb-anchor.is-dragging {
  z-index: 125;
  cursor: grabbing;
}
.aao-orb-anchor.is-snapping {
  transition: transform 240ms cubic-bezier(0.22, 1, 0.32, 1);
}
.aao-orb-anchor.is-hidden {
  opacity: 0;
  pointer-events: none;
}

.aao-orb-body {
  position: relative;
  width: 48px;
  height: 48px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--accent-contrast);
  border: 1px solid rgba(255, 255, 255, 0.42);
  background: var(--accent-gradient);
  box-shadow:
    0 8px 22px -6px var(--glow),
    0 6px 16px -8px var(--shadow-dark),
    inset 0 1px 0 rgba(255, 255, 255, 0.46);
  transform: scale(1);
  transition: transform 140ms ease;
  will-change: transform;
}
.aao-orb-anchor.is-dragging .aao-orb-body {
  transform: scale(0.92);
}
.aao-orb-body.is-busy .aao-orb-ring {
  animation: aao-ring-pulse 1.3s ease-in-out infinite;
}

.aao-orb-ring {
  position: absolute;
  inset: -4px;
  border-radius: 50%;
  border: 1.5px solid rgba(var(--accent-rgb), 0.48);
  opacity: 0;
  pointer-events: none;
  will-change: transform, opacity;
}

@keyframes aao-ring-pulse {
  0% { transform: scale(0.95); opacity: 0.72; }
  100% { transform: scale(1.26); opacity: 0; }
}

.aao-orb-icon {
  pointer-events: none;
}

.aao-orb-dot {
  position: absolute;
  top: 2px;
  right: 2px;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: #22c55e;
  border: 1.5px solid #ffffff;
  pointer-events: none;
}

/* ── 半屏透视玻璃抽屉：z-index 420，低于 ConfirmDialog(999)，高于 380 弹窗 ── */
.aao-drawer-mask {
  position: fixed;
  inset: 0;
  z-index: 420;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  background: rgba(10, 17, 27, 0.24);
  opacity: 0;
  transition: opacity 190ms ease;
  will-change: opacity;
}
.aao-drawer-mask.is-open {
  opacity: 1;
}

.aao-drawer {
  width: 100%;
  max-width: 740rpx;
  height: 58vh;
  max-height: 76vh;
  display: flex;
  flex-direction: column;
  padding: 12rpx 22rpx calc(18rpx + max(var(--inset-bottom, 0px), env(safe-area-inset-bottom, 0px)) + var(--keyboard-height, 0px));
  border-radius: 34rpx 34rpx 0 0;
  border: 1rpx solid var(--line);
  border-bottom: 0;
  background:
    linear-gradient(164deg, var(--surface-strong), var(--surface) 78%) padding-box,
    linear-gradient(145deg, var(--glass-sheen), rgba(255, 255, 255, 0.08) 46%, var(--glass-refract)) border-box;
  -webkit-backdrop-filter: blur(var(--glass-blur-strong)) saturate(var(--glass-sat)) brightness(var(--glass-bright));
  backdrop-filter: blur(var(--glass-blur-strong)) saturate(var(--glass-sat)) brightness(var(--glass-bright));
  box-shadow: 0 -22px 52px -20px var(--shadow-dark), inset 0 1px 0 var(--glass-sheen);
  transform: translate3d(0, 100%, 0);
  opacity: 0.72;
  transition: transform 230ms cubic-bezier(0.22, 1, 0.32, 1), opacity 190ms ease;
  will-change: transform, opacity;
}
.aao-drawer.is-open {
  transform: translate3d(0, 0, 0);
  opacity: 1;
}

.aao-handle {
  align-self: center;
  width: 68rpx;
  height: 7rpx;
  border-radius: 999rpx;
  background: var(--line);
  margin-bottom: 12rpx;
  flex: 0 0 auto;
}

.aao-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10rpx;
  padding-bottom: 12rpx;
  border-bottom: 1rpx solid var(--line);
  flex: 0 0 auto;
}

.aao-head-left {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6rpx;
}

.aao-badge-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8rpx;
}

.aao-ctx-badge {
  padding: 4rpx 14rpx;
  border-radius: 999rpx;
  background: rgba(var(--accent-rgb), 0.16);
  color: var(--accent-ink);
  font-size: 20rpx;
  font-weight: 740;
  max-width: 320rpx;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.aao-ctx-badge.is-pure {
  background: var(--surface-soft);
  border: 1rpx solid var(--line);
  color: var(--text-secondary);
}

.aao-tool-badge {
  padding: 4rpx 12rpx;
  border-radius: 999rpx;
  background: rgba(22, 136, 95, 0.14);
  color: var(--success);
  font-size: 19rpx;
  font-weight: 720;
}
.aao-tool-badge.is-lite {
  background: var(--surface-soft);
  color: var(--text-secondary);
}

.aao-engine-row {
  display: inline-flex;
  align-self: flex-start;
  gap: 4rpx;
  padding: 2rpx;
  border-radius: 999rpx;
  background: var(--surface-soft);
  border: 1rpx solid var(--line);
}
.aao-engine-pill {
  margin: 0;
  padding: 3rpx 14rpx;
  border: 0;
  border-radius: 999rpx;
  background: transparent;
  color: var(--text-secondary);
  font-size: 19rpx;
  font-weight: 680;
  line-height: 1.3;
}
.aao-engine-pill::after { border: 0; }
.aao-engine-pill.on {
  background: var(--accent-gradient);
  color: var(--accent-contrast);
}

.aao-engine-hint {
  color: var(--text-secondary);
  font-size: 19rpx;
}

.aao-head-actions {
  display: flex;
  align-items: center;
  gap: 8rpx;
  flex: 0 0 auto;
}

.aao-icon-btn {
  width: 52rpx;
  height: 52rpx;
  margin: 0;
  padding: 0;
  border-radius: 16rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 120ms ease;
}
.aao-icon-btn::after { border: 0; }
.aao-icon-btn:active { transform: scale(0.92); }
.aao-icon-btn[disabled] { opacity: 0.4; }

.aao-quick-row {
  display: flex;
  align-items: center;
  gap: 8rpx;
  overflow-x: auto;
  padding: 12rpx 0 8rpx;
  flex: 0 0 auto;
  -webkit-overflow-scrolling: touch;
}
.aao-quick-chip {
  flex: 0 0 auto;
  margin: 0;
  padding: 7rpx 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text);
  font-size: 20rpx;
  font-weight: 660;
  line-height: 1.25;
  transition: transform 120ms ease;
}
.aao-quick-chip::after { border: 0; }
.aao-quick-chip:active { transform: scale(0.95); }
.aao-quick-chip[disabled] { opacity: 0.45; }

.aao-msg-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior-y: contain;
  -webkit-overflow-scrolling: touch;
  padding: 8rpx 2rpx 12rpx;
  display: flex;
  flex-direction: column;
  gap: 12rpx;
}

.aao-empty {
  margin: auto 0;
  padding: 36rpx 24rpx;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 8rpx;
}
.aao-empty-icon {
  width: 56rpx;
  height: 56rpx;
  border-radius: 18rpx;
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
  display: flex;
  align-items: center;
  justify-content: center;
}
.aao-empty-title {
  color: var(--text);
  font-size: 25rpx;
  font-weight: 740;
}
.aao-empty-sub {
  color: var(--text-secondary);
  font-size: 21rpx;
  line-height: 1.5;
  max-width: 520rpx;
}

.aao-msg-item {
  display: flex;
  flex-direction: column;
  gap: 8rpx;
  content-visibility: auto;
  contain-intrinsic-size: auto 96px;
}
.aao-msg-item.is-user {
  align-items: flex-end;
}
.aao-msg-item.is-assistant {
  align-items: flex-start;
}

.aao-bubble {
  max-width: 88%;
  padding: 14rpx 18rpx;
  border-radius: 22rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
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
  animation: aao-dot-blink 1.2s ease-in-out infinite;
}
.aao-dot-2 { animation-delay: 0.2s; }
.aao-dot-3 { animation-delay: 0.4s; }
@keyframes aao-dot-blink {
  0%, 100% { opacity: 0.25; transform: scale(0.85); }
  50% { opacity: 1; transform: scale(1.1); }
}

.aao-rich-body {
  display: flex;
  flex-direction: column;
  gap: 4rpx;
}
.aao-line {
  font-size: 24rpx;
  line-height: 1.62;
  word-break: break-word;
}
.aao-line-gap {
  height: 8rpx;
}
.aao-seg-bold {
  font-weight: 760;
}
.aao-seg-code {
  padding: 1rpx 8rpx;
  border-radius: 6rpx;
  background: rgba(var(--accent-rgb), 0.14);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 22rpx;
}
.aao-code-block {
  margin: 4rpx 0;
  padding: 10rpx 14rpx;
  border-radius: 12rpx;
  background: rgba(15, 23, 42, 0.08);
  border: 1rpx solid var(--line);
  overflow-x: auto;
}
.aao-code-text {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 21rpx;
  line-height: 1.48;
  white-space: pre-wrap;
  word-break: break-word;
}
.aao-cursor {
  margin-left: 3rpx;
  color: var(--accent-ink);
  animation: aao-cursor-blink 0.85s ease-in-out infinite;
}
@keyframes aao-cursor-blink {
  0%, 100% { opacity: 0.28; }
  50% { opacity: 1; }
}

/* ── 截断一键续写 ── */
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
  transition: transform 120ms ease;
}
.aao-continue-btn::after { border: 0; }
.aao-continue-btn:active { transform: scale(0.94); }

/* ── AI 写操作回执卡 ── */
.aao-receipt-card {
  max-width: 88%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
  padding: 10rpx 14rpx;
  border-radius: 16rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
}
.aao-receipt-card.is-write {
  border-color: rgba(22, 136, 95, 0.34);
  background: rgba(22, 136, 95, 0.10);
}
.aao-receipt-card.is-fail {
  border-color: rgba(215, 76, 100, 0.34);
  background: rgba(215, 76, 100, 0.08);
}
.aao-receipt-card.is-undone {
  opacity: 0.68;
  border-color: var(--line);
  background: var(--surface-soft);
}

.aao-receipt-main {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 8rpx;
}
.aao-receipt-tag {
  padding: 1rpx 8rpx;
  border-radius: 6rpx;
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 18rpx;
  font-weight: 740;
}
.aao-receipt-card.is-write .aao-receipt-tag {
  background: rgba(22, 136, 95, 0.20);
  color: var(--success);
}
.aao-receipt-card.is-fail .aao-receipt-tag {
  background: rgba(215, 76, 100, 0.18);
  color: var(--danger);
}
.aao-receipt-text {
  color: var(--text);
  font-size: 20rpx;
  line-height: 1.4;
}

.aao-undo-btn {
  flex: 0 0 auto;
  margin: 0;
  padding: 6rpx 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(22, 136, 95, 0.42);
  background: var(--surface);
  color: var(--success);
  font-size: 20rpx;
  font-weight: 720;
  line-height: 1.25;
}
.aao-undo-btn::after { border: 0; }
.aao-undo-btn[disabled] {
  opacity: 0.52;
  border-color: var(--line);
  color: var(--text-secondary);
}

/* ── 输入栏 ── */
.aao-input-bar {
  display: flex;
  align-items: flex-end;
  gap: 10rpx;
  padding-top: 10rpx;
  border-top: 1rpx solid var(--line);
  flex: 0 0 auto;
}
.aao-input {
  flex: 1;
  min-width: 0;
  min-height: 70rpx;
  max-height: 180rpx;
  padding: 14rpx 18rpx;
  box-sizing: border-box;
  border-radius: 20rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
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
  transition: transform 120ms ease, opacity 120ms ease;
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

@media (prefers-reduced-motion: reduce) {
  .aao-orb-anchor.is-snapping,
  .aao-orb-body,
  .aao-orb-body.is-busy .aao-orb-ring,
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
html.is-wide .ai-agent-orb-root .aao-drawer {
  max-width: 820rpx;
  border-radius: 30rpx 30rpx 0 0;
}
html[data-theme="dark"] .ai-agent-orb-root .aao-drawer-mask,
html.has-photo.photo-dark .ai-agent-orb-root .aao-drawer-mask {
  background: rgba(4, 9, 16, 0.36);
}
html[data-theme="dark"] .ai-agent-orb-root .aao-code-block,
html.has-photo.photo-dark .ai-agent-orb-root .aao-code-block {
  background: rgba(255, 255, 255, 0.06);
}
html[data-theme="dark"] .ai-agent-orb-root .aao-bubble.is-error,
html.has-photo.photo-dark .ai-agent-orb-root .aao-bubble.is-error {
  background: rgba(255, 130, 149, 0.14);
  border-color: rgba(255, 130, 149, 0.36);
}
html[data-theme="dark"] .ai-agent-orb-root .aao-continue-row,
html.has-photo.photo-dark .ai-agent-orb-root .aao-continue-row {
  border-color: rgba(245, 189, 86, 0.36);
  background: rgba(245, 189, 86, 0.14);
}
html[data-theme="dark"] .ai-agent-orb-root .aao-continue-hint,
html.has-photo.photo-dark .ai-agent-orb-root .aao-continue-hint {
  color: #fcd88f;
}
html.glass-liquid .ai-agent-orb-root .aao-drawer {
  border-color: var(--glass-edge);
}
html.glass-off .ai-agent-orb-root .aao-drawer {
  background: var(--dialog-fill);
  border-color: var(--line);
}
html.radio-sleep-active .ai-agent-orb-root {
  opacity: 0 !important;
  pointer-events: none !important;
  visibility: hidden !important;
}
</style>
