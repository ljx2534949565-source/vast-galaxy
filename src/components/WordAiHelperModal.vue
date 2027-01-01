<template>
  <view v-if="open" class="word-ai-mask" @click="close">
    <view
      class="word-ai-card glass-card"
      role="dialog"
      aria-modal="true"
      aria-label="AI 单词助记"
      @click.stop
    >
      <view class="wai-glow-bar" aria-hidden="true" />

      <!-- 顶栏：标题 + 收藏 + 收藏夹 + 关闭 -->
      <view class="wai-head">
        <view class="wai-head-meta">
          <view class="wai-head-title-row">
            <view class="wai-head-icon">
              <AppIcon name="sparkles" :size="16" />
            </view>
            <text class="wai-title">AI 助记</text>
            <text v-if="isPersisted && content && !generating" class="wai-cache-badge">
              {{ savedSourceLabel ? `已永久保存 · ${savedSourceLabel}` : '已永久保存' }}
            </text>
          </view>
          <text class="wai-subtitle">三段式考研速记 · 词根 / 真题例句 / 避坑</text>
        </view>
        <view class="wai-head-actions">
          <button
            class="wai-fav-link"
            aria-label="打开收藏夹"
            @click="openFavoritesPage"
          >
            <text class="wai-fav-link-text">收藏夹</text>
          </button>
          <button
            v-if="word"
            class="wai-star-btn"
            :class="{ on: isFavorite }"
            :aria-label="isFavorite ? `取消收藏 ${word.word}` : `收藏 ${word.word}`"
            :aria-pressed="isFavorite"
            @click="toggleFavorite"
          >
            <svg
              width="17"
              height="17"
              viewBox="0 0 24 24"
              :fill="isFavorite ? 'currentColor' : 'none'"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
            </svg>
          </button>
          <button class="wai-close-btn" aria-label="关闭 AI 助记" @click="close">
            <AppIcon name="close" :size="18" />
          </button>
        </view>
      </view>

      <!-- 主内容滚动区 -->
      <view class="wai-scroll">
        <!-- 词头信息卡 -->
        <view v-if="word" class="wai-word-card">
          <view class="wai-word-head">
            <view class="wai-word-meta">
              <view class="wai-word-line">
                <text class="wai-word-text serif">{{ word.word }}</text>
                <text v-if="word.phonetic" class="wai-phonetic serif">{{ word.phonetic }}</text>
                <text
                  v-if="wrongBadge"
                  class="wai-wrong-pill"
                  :class="`is-${wrongBadge.level}`"
                >{{ wrongBadge.label }}</text>
                <text v-if="rareInfo" class="wai-rare-pill">熟词僻义</text>
              </view>
              <view class="wai-meaning-line">
                <text v-if="posLabel" class="wai-pos">{{ posLabel }}</text>
                <text class="wai-meaning">{{ word.meaning }}</text>
              </view>
            </view>
            <button
              class="wai-speak-btn"
              :class="{ 'is-speaking': speaking }"
              :aria-label="`朗读 ${word.word}`"
              @click.stop="playWord"
            >
              <AppIcon name="volume" :size="18" />
            </button>
          </view>

          <view v-if="rareInfo" class="wai-rare-strip">
            <text class="wai-rare-tag">高频僻义</text>
            <text class="wai-rare-text">
              熟义「{{ rareInfo.common }}」→ 考研「{{ rareInfo.highlight }}」· {{ rareInfo.tip }}
            </text>
          </view>
        </view>

        <!-- 引擎状态与切换 -->
        <view v-if="hasAnyEngine" class="wai-engine-bar">
          <view class="wai-engine-info">
            <AppIcon :name="activeEngine === 'cloud' ? 'cloud' : 'cpu'" :size="14" />
            <text class="wai-engine-text">
              {{ activeEngine === 'cloud' ? '云端流式通道就绪' : '本地离线模型就绪' }}
            </text>
          </view>
          <view v-if="canSwitchEngine" class="wai-engine-toggle" role="group" aria-label="推理通道切换">
            <button
              class="wai-engine-pill"
              :class="{ on: activeEngine === 'cloud' }"
              :disabled="generating"
              @click="setEngine('cloud')"
            >云端</button>
            <button
              class="wai-engine-pill"
              :class="{ on: activeEngine === 'local' }"
              :disabled="generating"
              @click="setEngine('local')"
            >本地</button>
          </view>
        </view>

        <!-- 无可用引擎兜底卡 -->
        <view v-else class="wai-fallback-card">
          <view class="wai-fallback-head">
            <view class="wai-fallback-icon">
              <AppIcon name="sparkles" :size="18" />
            </view>
            <view class="wai-fallback-meta">
              <text class="wai-fallback-title">还没开启 AI 引擎？复制去外面问！</text>
              <text class="wai-fallback-desc">
                可在「AI 助教」开启联网配置云端模型，或加载离线 GGUF 本地模型，即可在弹窗内秒出助记。
              </text>
            </view>
          </view>
          <button
            class="wai-copy-prompt-btn"
            :disabled="!word"
            @click="copyPrompt"
          >
            <AppIcon v-if="promptCopied" name="check" :size="16" />
            <text class="wai-copy-prompt-text">
              {{ promptCopied ? '已复制助记 Prompt！' : '一键复制助记 Prompt' }}
            </text>
          </button>
        </view>

        <!-- 错误提示条 -->
        <view v-if="errorMsg" class="wai-error-bar" role="alert">
          <text class="wai-error-text">{{ errorMsg }}</text>
          <button class="wai-error-copy" @click="copyPrompt">复制 Prompt</button>
        </view>

        <!-- 生成内容展示区（纯分段文本安全渲染） -->
        <view v-if="content || generating" class="wai-result-box">
          <view class="wai-result-head">
            <view class="wai-result-tags">
              <text class="wai-result-label">考研助记卡</text>
              <text v-if="generating" class="wai-streaming-tag">生成中…</text>
            </view>
            <button
              v-if="content && !generating"
              class="wai-mini-copy"
              @click="copyResult"
            >
              <text>{{ resultCopied ? '已复制' : '复制助记' }}</text>
            </button>
          </view>

          <view v-if="generating && !content" class="wai-thinking">
            <text class="wai-thinking-text">正在提炼速记方法</text>
            <view class="wai-dot" />
            <view class="wai-dot wai-dot-2" />
            <view class="wai-dot wai-dot-3" />
          </view>

          <view v-else class="wai-paragraphs">
            <view
              v-for="(line, lIdx) in parsedLines"
              :key="lIdx"
              class="wai-line"
              :class="{ 'is-heading': line.isHeading, 'is-empty': line.isEmpty }"
            >
              <template v-for="(seg, sIdx) in line.segments" :key="sIdx">
                <text v-if="seg.bold" class="wai-seg-bold">{{ seg.text }}</text>
                <text v-else class="wai-seg-text">{{ seg.text }}</text>
              </template>
              <text
                v-if="generating && lIdx === parsedLines.length - 1"
                class="wai-cursor"
                aria-hidden="true"
              >▍</text>
            </view>
          </view>

          <!-- 截断提示与一键续写 -->
          <view v-if="truncated && !generating && content && hasAnyEngine" class="wai-truncate-bar">
            <text class="wai-truncate-text">输出因长度上限被截断，可一键续写并自动保存</text>
            <button
              class="wai-continue-btn"
              @click="continueMnemonic"
            >
              <AppIcon name="sparkles" :size="13" />
              <text>继续生成 / 续写</text>
            </button>
          </view>
        </view>

        <!-- 已就绪但尚未生成时的轻提示 -->
        <view v-else-if="hasAnyEngine && word && !errorMsg" class="wai-ready-hint">
          <text class="wai-ready-hint-text">点击下方按钮，生成该词的词根速记、真题例句与避坑提示。</text>
        </view>
      </view>

      <!-- 底部操作栏 -->
      <view v-if="hasAnyEngine && word" class="wai-actions">
        <button
          v-if="generating"
          class="wai-btn is-danger"
          @click="stopGeneration"
        >
          <text class="wai-btn-text">停止生成</text>
        </button>
        <template v-else>
          <button
            class="wai-btn is-secondary"
            @click="copyPrompt"
          >
            <text class="wai-btn-text">{{ promptCopied ? '已复制' : '复制 Prompt' }}</text>
          </button>
          <button
            class="wai-btn is-primary"
            @click="generateMnemonic(true)"
          >
            <AppIcon :name="content ? 'reset' : 'sparkles'" :size="16" />
            <text class="wai-btn-text">{{ content ? '重新生成' : '生成助记' }}</text>
          </button>
        </template>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import { useTTS } from '@/composables/useTTS';
import { getRareMeaning } from '@/data/rareMeanings';
import { useLabStore } from '@/stores/lab';
import { useProgressStore } from '@/stores/progress';
import { useSettingsStore } from '@/stores/settings';
import { buildContinuePrompt } from '@/utils/chat';
import { cancelCloudStream, streamChat } from '@/utils/cloudStream';
import { generateStream as localGenerateStream, runLocalExclusive } from '@/utils/localModel';
import type { WordItem } from '@/utils/quiz';
import { getStubbornBadge } from '@/utils/wrongStats';
import { useBackOverlay } from '@/utils/backNav';
import { useScrollLock } from '@/utils/scrollLock';

interface TextSegment {
  text: string;
  bold: boolean;
}

interface ParsedLine {
  isHeading: boolean;
  isEmpty: boolean;
  segments: TextSegment[];
}

const props = withDefaults(
  defineProps<{
    open: boolean;
    word: WordItem | null;
    regenerateOnOpen?: boolean;
  }>(),
  {
    regenerateOnOpen: false
  }
);

const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'saved', payload: { wordId: number; content: string; source: 'cloud' | 'local' }): void;
}>();

const lab = useLabStore();
const store = useProgressStore();
const settings = useSettingsStore();
const { speak, stop } = useTTS();

const preferredEngine = ref<'cloud' | 'local'>('cloud');
const content = ref('');
const generating = ref(false);
const truncated = ref(false);
const isPersisted = ref(false);
const savedSource = ref<'cloud' | 'local' | null>(null);
const errorMsg = ref('');
const speaking = ref(false);
const promptCopied = ref(false);
const resultCopied = ref(false);

const isFavorite = computed(() =>
  props.word ? store.isWordFavorite(props.word.id) : false
);

const savedSourceLabel = computed(() => {
  if (savedSource.value === 'cloud') return '云端';
  if (savedSource.value === 'local') return '本地';
  return '';
});

let genRunId = 0;
let promptCopyTimer: ReturnType<typeof setTimeout> | null = null;
let resultCopyTimer: ReturnType<typeof setTimeout> | null = null;

/** 严格遵守 lab.ai.network 总开关 */
const hasCloud = computed(() => lab.cloudReady && lab.ai.network === true);
const hasLocal = computed(() => lab.localLoaded);
const hasAnyEngine = computed(() => hasCloud.value || hasLocal.value);
const canSwitchEngine = computed(() => hasCloud.value && hasLocal.value);

const activeEngine = computed<'cloud' | 'local'>(() => {
  if (hasCloud.value && hasLocal.value) return preferredEngine.value;
  if (hasCloud.value) return 'cloud';
  return 'local';
});

const rareInfo = computed(() =>
  props.word ? getRareMeaning(props.word.word) : null
);

const wrongBadge = computed(() => {
  if (!props.word) return null;
  const badge = getStubbornBadge(store.wrongCountOf(props.word.id));
  return badge.level === 'none' ? null : badge;
});

const posLabel = computed(() => {
  if (!props.word) return '';
  const rawPos = (props.word.pos || '').trim();
  const rawMeaning = (props.word.meaning || '').trim();
  if (!rawPos) return '';
  return rawMeaning.toLowerCase().startsWith(rawPos.toLowerCase()) ? '' : rawPos;
});

/** 将文本按行和 **加粗** 拆分成纯文本片段，安全渲染 */
const parsedLines = computed<ParsedLine[]>(() => {
  const raw = String(content.value || '');
  if (!raw) return [];
  const lines = raw.split(/\r?\n/);
  const result: ParsedLine[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      if (result.length > 0 && !result[result.length - 1].isEmpty) {
        result.push({ isHeading: false, isEmpty: true, segments: [] });
      }
      continue;
    }
    const isHeading = /^(?:#{1,3}\s+|[①②③]\s*)/.test(trimmed);
    const cleaned = trimmed.replace(/^#{1,3}\s+/, '');
    const parts = cleaned.split(/\*\*([^*]+)\*\*/g);
    const segments: TextSegment[] = [];
    for (let i = 0; i < parts.length; i += 1) {
      const text = parts[i];
      if (!text) continue;
      segments.push({ text, bold: i % 2 === 1 });
    }
    if (segments.length === 0) {
      segments.push({ text: cleaned, bold: false });
    }
    result.push({ isHeading, isEmpty: false, segments });
  }
  while (result.length > 0 && result[result.length - 1].isEmpty) {
    result.pop();
  }
  return result;
});

function buildMnemonicPrompt(target: WordItem): {
  systemPrompt: string;
  userPrompt: string;
  combinedPrompt: string;
} {
  const rare = getRareMeaning(target.word);
  const posPart = target.pos ? `${target.pos} ` : '';
  const phoneticPart = target.phonetic ? ` ${target.phonetic}` : '';
  const rareLine = rare
    ? `\n已知熟词僻义：常见义「${rare.common}」，考研高频「${rare.highlight}」（${rare.tip}）。`
    : '';
  const systemPrompt =
    '你是精炼的考研英语单词助记教练。请严格按以下三段输出，总字数控制在 220 字以内，不要寒暄，适配手机小屏快速浏览：\n'
    + '① **速记**：给出词根词缀拆解或简明联想速记（1-2句）。\n'
    + '② **例句**：给出 1 句贴近考研阅读风格的英文例句，紧跟简明中文译文。\n'
    + '③ **避坑**：给出 1-2 个易混词对比或熟词僻义避坑提示（1-2句）。';
  const userPrompt =
    `单词：${target.word}${phoneticPart}\n释义：${posPart}${target.meaning}${rareLine}\n请直接输出①②③三段助记。`;
  return {
    systemPrompt,
    userPrompt,
    combinedPrompt: `${systemPrompt}\n\n${userPrompt}`
  };
}

function clearTimers() {
  if (promptCopyTimer !== null) {
    clearTimeout(promptCopyTimer);
    promptCopyTimer = null;
  }
  if (resultCopyTimer !== null) {
    clearTimeout(resultCopyTimer);
    resultCopyTimer = null;
  }
}

function stopAudioAndStream() {
  genRunId += 1;
  generating.value = false;
  void cancelCloudStream();
  if (speaking.value) {
    speaking.value = false;
  }
  stop();
}

function stopGeneration() {
  genRunId += 1;
  generating.value = false;
  void cancelCloudStream();
}

function close() {
  stopAudioAndStream();
  clearTimers();
  promptCopied.value = false;
  resultCopied.value = false;
  emit('close');
}

const overlayId = `word-ai-helper-${Math.random().toString(36).slice(2, 8)}`;
useBackOverlay(() => props.open, () => close(), {
  id: overlayId,
  priority: 340,
  scope: 'page'
});
useScrollLock(() => props.open, overlayId);

function toggleFavorite() {
  if (!props.word) return;
  const next = store.toggleWordFavorite(props.word.id);
  uni.showToast({
    title: next ? '已收藏，连同助记归入收藏夹' : '已取消收藏',
    icon: 'none',
    duration: 1400
  });
}

function openFavoritesPage() {
  close();
  uni.navigateTo({
    url: '/pages/favorites/favorites'
  });
}

function setEngine(engine: 'cloud' | 'local') {
  if (generating.value) return;
  preferredEngine.value = engine;
  errorMsg.value = '';
}

function playWord() {
  if (!props.word) return;
  const wordText = props.word.word;
  speaking.value = true;
  speak(wordText, { lang: 'en', silent: false })
    .catch(() => undefined)
    .finally(() => {
      speaking.value = false;
    });
}

function copyText(text: string, kind: 'prompt' | 'result') {
  if (!text) return;
  uni.setClipboardData({
    data: text,
    success: () => {
      if (kind === 'prompt') {
        promptCopied.value = true;
        if (promptCopyTimer !== null) clearTimeout(promptCopyTimer);
        promptCopyTimer = setTimeout(() => {
          promptCopyTimer = null;
          promptCopied.value = false;
        }, 2000);
        uni.showToast({ title: 'Prompt 已复制', icon: 'success' });
      } else {
        resultCopied.value = true;
        if (resultCopyTimer !== null) clearTimeout(resultCopyTimer);
        resultCopyTimer = setTimeout(() => {
          resultCopyTimer = null;
          resultCopied.value = false;
        }, 2000);
        uni.showToast({ title: '助记已复制', icon: 'success' });
      }
    }
  });
}

function copyPrompt() {
  if (!props.word) return;
  const built = buildMnemonicPrompt(props.word);
  copyText(built.combinedPrompt, 'prompt');
}

function copyResult() {
  if (!content.value) return;
  copyText(content.value, 'result');
}

async function generateMnemonic(forceRefresh: boolean) {
  const target = props.word;
  if (!target || !hasAnyEngine.value) return;
  if (generating.value) return;

  if (!forceRefresh) {
    const saved = store.getWordAiNote(target.id);
    if (saved && saved.content.trim()) {
      content.value = saved.content;
      truncated.value = false;
      isPersisted.value = true;
      savedSource.value = saved.source;
      errorMsg.value = '';
      return;
    }
  }

  const runId = ++genRunId;
  errorMsg.value = '';
  truncated.value = false;
  isPersisted.value = false;
  savedSource.value = null;
  content.value = '';
  generating.value = true;

  const built = buildMnemonicPrompt(target);
  const engine = activeEngine.value;

  try {
    let result: { ok: boolean; text: string; truncated?: boolean; error?: string };

    if (engine === 'cloud' && hasCloud.value) {
      result = await streamChat(
        lab.ai,
        [{ role: 'user', content: built.userPrompt, at: Date.now() }],
        built.systemPrompt,
        (_piece, full) => {
          if (runId !== genRunId) return;
          content.value = full;
        },
        { maxTokens: settings.resolvedCloudMaxTokens('helper') }
      );
    } else if (hasLocal.value) {
      result = await runLocalExclusive(() =>
        localGenerateStream(
          built.combinedPrompt,
          (_piece, full) => {
            if (runId !== genRunId) return;
            content.value = full;
          },
          { maxTokens: settings.resolvedLocalPredict }
        )
      );
    } else {
      errorMsg.value = '当前没有可用的 AI 引擎，请先配置云端或加载本地模型。';
      return;
    }

    if (runId !== genRunId) return;

    const finalText = (result.text || content.value || '').trim();
    if (!result.ok && !finalText) {
      errorMsg.value = result.error || '生成失败，可以复制 Prompt 去外部提问。';
      return;
    }
    content.value = finalText;
    truncated.value = result.truncated === true;
    if (finalText) {
      store.saveWordAiNote(target.id, finalText, engine);
      isPersisted.value = true;
      savedSource.value = engine;
      emit('saved', { wordId: target.id, content: finalText, source: engine });
    }
    if (!result.ok && result.error) {
      errorMsg.value = result.error;
    }
  } catch (e) {
    if (runId !== genRunId) return;
    errorMsg.value = (e as Error)?.message || '生成出错，请稍后重试。';
  } finally {
    if (runId === genRunId) {
      generating.value = false;
    }
  }
}

async function continueMnemonic() {
  const target = props.word;
  if (!target || !hasAnyEngine.value || generating.value || !truncated.value || !content.value) return;

  const baseText = content.value;
  const runId = ++genRunId;
  errorMsg.value = '';
  truncated.value = false;
  generating.value = true;

  const built = buildMnemonicPrompt(target);
  const continuePrompt = buildContinuePrompt(baseText);
  const engine = activeEngine.value;

  try {
    let result: { ok: boolean; text: string; truncated?: boolean; error?: string };

    if (engine === 'cloud' && hasCloud.value) {
      result = await streamChat(
        lab.ai,
        [
          { role: 'user', content: built.userPrompt, at: Date.now() },
          { role: 'assistant', content: baseText, at: Date.now() },
          { role: 'user', content: continuePrompt, at: Date.now() }
        ],
        built.systemPrompt,
        (_piece, full) => {
          if (runId !== genRunId) return;
          content.value = baseText + full;
        },
        { maxTokens: settings.resolvedCloudMaxTokens('helper') }
      );
    } else if (hasLocal.value) {
      const localPrompt = `${built.combinedPrompt}\n\n已生成：\n${baseText}\n\n${continuePrompt}`;
      result = await runLocalExclusive(() =>
        localGenerateStream(
          localPrompt,
          (_piece, full) => {
            if (runId !== genRunId) return;
            content.value = baseText + full;
          },
          { maxTokens: settings.resolvedLocalPredict }
        )
      );
    } else {
      truncated.value = true;
      errorMsg.value = '当前没有可用的 AI 引擎，无法续写。';
      return;
    }

    if (runId !== genRunId) return;

    const appended = result.text || '';
    if (!result.ok && !appended && content.value === baseText) {
      truncated.value = true;
      errorMsg.value = result.error || '续写失败，请重试。';
      return;
    }

    const finalText = (appended ? baseText + appended : content.value).trim();
    content.value = finalText;
    truncated.value = result.truncated === true;
    if (finalText) {
      store.saveWordAiNote(target.id, finalText, engine);
      isPersisted.value = true;
      savedSource.value = engine;
      emit('saved', { wordId: target.id, content: finalText, source: engine });
    }
    if (!result.ok && result.error) {
      errorMsg.value = result.error;
    }
  } catch (e) {
    if (runId !== genRunId) return;
    if (content.value === baseText) truncated.value = true;
    errorMsg.value = (e as Error)?.message || '续写出错，请稍后重试。';
  } finally {
    if (runId === genRunId) {
      generating.value = false;
    }
  }
}

function hydrateForCurrentWord() {
  stopAudioAndStream();
  errorMsg.value = '';
  promptCopied.value = false;
  resultCopied.value = false;
  truncated.value = false;
  isPersisted.value = false;
  savedSource.value = null;
  content.value = '';

  const target = props.word;
  if (!target) return;

  if (!props.regenerateOnOpen) {
    const saved = store.getWordAiNote(target.id);
    if (saved && saved.content.trim()) {
      content.value = saved.content;
      isPersisted.value = true;
      savedSource.value = saved.source;
      return;
    }
  }

  if (hasAnyEngine.value) {
    void generateMnemonic(!!props.regenerateOnOpen);
  }
}

watch(
  () => [props.open, props.word?.id] as const,
  ([isOpen]) => {
    if (isOpen) {
      if (!store.loaded) store.init();
      lab.init();
      preferredEngine.value = hasCloud.value ? 'cloud' : 'local';
      hydrateForCurrentWord();
    } else {
      stopAudioAndStream();
      clearTimers();
      promptCopied.value = false;
      resultCopied.value = false;
      truncated.value = false;
      errorMsg.value = '';
    }
  },
  { immediate: true }
);

onBeforeUnmount(() => {
  clearTimers();
  stopAudioAndStream();
});
</script>

<style scoped>
/* z-index: 340，高于 StoryTheaterModal(335)，严格低于 ConfirmDialog(999) */
.word-ai-mask {
  position: fixed;
  inset: 0;
  z-index: 340;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: calc(28rpx + max(var(--inset-top, 0px), env(safe-area-inset-top, 0px)))
    24rpx
    calc(34rpx + max(var(--inset-bottom, 0px), env(safe-area-inset-bottom, 0px)));
  background: var(--dialog-mask);
  -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-sat));
  backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-sat));
  animation: wai-mask-in 170ms ease both;
  will-change: opacity;
}

@keyframes wai-mask-in {
  from { opacity: 0; }
  to { opacity: 1; }
}

.word-ai-card {
  position: relative;
  width: 100%;
  max-width: 650rpx;
  max-height: 82vh;
  display: flex;
  flex-direction: column;
  padding: 28rpx 24rpx 24rpx;
  border-radius: 30rpx;
  border: 1rpx solid var(--line);
  overflow: hidden;
  background:
    linear-gradient(158deg, var(--surface-strong), var(--surface) 74%) padding-box,
    linear-gradient(140deg, var(--glass-sheen), rgba(255, 255, 255, 0.06) 46%, var(--glass-refract)) border-box;
  -webkit-backdrop-filter: blur(var(--glass-blur-strong)) saturate(var(--glass-sat)) brightness(var(--glass-bright));
  backdrop-filter: blur(var(--glass-blur-strong)) saturate(var(--glass-sat)) brightness(var(--glass-bright));
  box-shadow: 0 30rpx 64rpx -28rpx var(--shadow-dark), inset 0 2rpx 0 var(--glass-sheen);
  animation: wai-card-in 220ms cubic-bezier(0.22, 1, 0.32, 1) both;
  will-change: transform, opacity;
}

@keyframes wai-card-in {
  from {
    opacity: 0;
    transform: translate3d(0, 24rpx, 0) scale(0.95);
  }
  to {
    opacity: 1;
    transform: translate3d(0, 0, 0) scale(1);
  }
}

.wai-glow-bar {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 7rpx;
  background: var(--accent-track);
  opacity: 0.92;
  pointer-events: none;
}

.wai-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12rpx;
}

.wai-head-meta {
  flex: 1;
  min-width: 0;
}

.wai-head-title-row {
  display: flex;
  align-items: center;
  gap: 10rpx;
}

.wai-head-icon {
  width: 40rpx;
  height: 40rpx;
  border-radius: 13rpx;
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
}

.wai-title {
  color: var(--text);
  font-size: 32rpx;
  font-weight: 780;
  line-height: 1.2;
}

.wai-cache-badge {
  padding: 2rpx 12rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(22, 136, 95, 0.28);
  background: rgba(22, 136, 95, 0.12);
  color: var(--success);
  font-size: 19rpx;
  font-weight: 700;
}

.wai-subtitle {
  display: block;
  margin-top: 6rpx;
  color: var(--text-secondary);
  font-size: 21rpx;
  line-height: 1.35;
}

.wai-head-actions {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 8rpx;
}

.wai-fav-link {
  flex: 0 0 auto;
  height: 54rpx;
  margin: 0;
  padding: 0 16rpx;
  border-radius: 17rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.28);
  background: rgba(var(--accent-rgb), 0.10);
  color: var(--accent-ink);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 120ms ease;
  -webkit-tap-highlight-color: transparent;
}
.wai-fav-link::after { border: 0; }
.wai-fav-link:active { transform: scale(0.93); }
.wai-fav-link-text {
  font-size: 20rpx;
  font-weight: 720;
  line-height: 1;
}

.wai-star-btn {
  flex: 0 0 auto;
  width: 54rpx;
  height: 54rpx;
  margin: 0;
  padding: 0;
  border-radius: 17rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 120ms ease;
  -webkit-tap-highlight-color: transparent;
}
.wai-star-btn::after { border: 0; }
.wai-star-btn:active { transform: scale(0.9); }
.wai-star-btn.on {
  border-color: rgba(245, 158, 11, 0.50);
  background: rgba(245, 158, 11, 0.18);
  color: #d97706;
}

.wai-close-btn {
  flex: 0 0 auto;
  width: 54rpx;
  height: 54rpx;
  margin: 0;
  padding: 0;
  border-radius: 17rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 120ms ease;
  -webkit-tap-highlight-color: transparent;
}
.wai-close-btn::after { border: 0; }
.wai-close-btn:active { transform: scale(0.92); }

.wai-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior-y: contain;
  -webkit-overflow-scrolling: touch;
  margin-top: 18rpx;
  display: flex;
  flex-direction: column;
  gap: 14rpx;
  padding-bottom: 6rpx;
}

.wai-word-card {
  padding: 18rpx;
  border-radius: 22rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.22);
  background: var(--surface-soft);
  display: flex;
  flex-direction: column;
  gap: 12rpx;
}

.wai-word-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12rpx;
}

.wai-word-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6rpx;
}

.wai-word-line {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8rpx 10rpx;
}

.wai-word-text {
  color: var(--text);
  font-size: 38rpx;
  font-weight: 780;
  line-height: 1.15;
  word-break: break-word;
}

.wai-phonetic {
  color: var(--text-secondary);
  font-size: 22rpx;
}

.wai-wrong-pill {
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  font-size: 18rpx;
  font-weight: 720;
  border: 1rpx solid rgba(215, 76, 100, 0.30);
  background: rgba(215, 76, 100, 0.12);
  color: var(--danger);
}
.wai-wrong-pill.is-watch {
  border-color: rgba(183, 120, 34, 0.32);
  background: rgba(183, 120, 34, 0.12);
  color: var(--warning);
}
.wai-wrong-pill.is-habitual {
  border-color: rgba(234, 88, 12, 0.38);
  background: rgba(234, 88, 12, 0.12);
  color: #c2410c;
}
.wai-wrong-pill.is-nemesis {
  border-color: rgba(215, 76, 100, 0.46);
  background: rgba(215, 76, 100, 0.18);
  color: var(--danger);
}

.wai-rare-pill {
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(217, 142, 20, 0.34);
  background: rgba(245, 179, 54, 0.14);
  color: #9e5d06;
  font-size: 18rpx;
  font-weight: 720;
}

.wai-meaning-line {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 8rpx;
}

.wai-pos {
  padding: 0 8rpx;
  border-radius: 7rpx;
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
  font-size: 19rpx;
  font-weight: 700;
}

.wai-meaning {
  color: var(--text);
  font-size: 25rpx;
  line-height: 1.45;
}

.wai-speak-btn {
  flex: 0 0 auto;
  width: 60rpx;
  height: 60rpx;
  margin: 0;
  padding: 0;
  border-radius: 18rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--accent-ink);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 120ms ease, opacity 120ms ease;
}
.wai-speak-btn::after { border: 0; }
.wai-speak-btn:active { transform: scale(0.92); }
.wai-speak-btn.is-speaking {
  background: var(--accent-gradient);
  border-color: transparent;
  color: var(--accent-contrast);
}

.wai-rare-strip {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 8rpx;
  padding: 10rpx 14rpx;
  border-radius: 14rpx;
  border: 1rpx solid rgba(183, 120, 34, 0.28);
  background: rgba(245, 179, 54, 0.10);
}
.wai-rare-tag {
  padding: 1rpx 8rpx;
  border-radius: 7rpx;
  background: rgba(183, 120, 34, 0.18);
  color: #9e5d06;
  font-size: 18rpx;
  font-weight: 740;
}
.wai-rare-text {
  flex: 1;
  min-width: 0;
  color: var(--text);
  font-size: 21rpx;
  line-height: 1.45;
}

.wai-engine-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
  padding: 11rpx 16rpx;
  border-radius: 18rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
}
.wai-engine-info {
  display: flex;
  align-items: center;
  gap: 8rpx;
  color: var(--success);
}
.wai-engine-text {
  font-size: 21rpx;
  font-weight: 660;
}
.wai-engine-toggle {
  display: flex;
  gap: 4rpx;
  padding: 3rpx;
  border-radius: 999rpx;
  background: var(--surface);
  border: 1rpx solid var(--line);
}
.wai-engine-pill {
  margin: 0;
  padding: 4rpx 14rpx;
  border: 0;
  border-radius: 999rpx;
  background: transparent;
  color: var(--text-secondary);
  font-size: 20rpx;
  font-weight: 680;
  line-height: 1.3;
}
.wai-engine-pill::after { border: 0; }
.wai-engine-pill.on {
  background: var(--accent-gradient);
  color: var(--accent-contrast);
}

.wai-fallback-card {
  display: flex;
  flex-direction: column;
  gap: 16rpx;
  padding: 20rpx;
  border-radius: 22rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.30);
  background: linear-gradient(135deg, rgba(var(--accent-rgb), 0.12), rgba(var(--accent-2-rgb), 0.08));
}
.wai-fallback-head {
  display: flex;
  align-items: flex-start;
  gap: 14rpx;
}
.wai-fallback-icon {
  flex: 0 0 auto;
  width: 50rpx;
  height: 50rpx;
  border-radius: 15rpx;
  background: rgba(var(--accent-rgb), 0.16);
  color: var(--accent-ink);
  display: flex;
  align-items: center;
  justify-content: center;
}
.wai-fallback-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6rpx;
}
.wai-fallback-title {
  color: var(--text);
  font-size: 25rpx;
  font-weight: 740;
}
.wai-fallback-desc {
  color: var(--text-secondary);
  font-size: 22rpx;
  line-height: 1.5;
}
.wai-copy-prompt-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8rpx;
  min-height: 80rpx;
  margin: 0;
  padding: 0 22rpx;
  border: 0;
  border-radius: 20rpx;
  background: var(--accent-gradient);
  color: var(--accent-contrast);
  box-shadow: 6rpx 10rpx 22rpx var(--glow), inset 0 1rpx 0 rgba(255, 255, 255, 0.28);
  transition: transform 120ms ease, opacity 120ms ease;
}
.wai-copy-prompt-btn::after { border: 0; }
.wai-copy-prompt-btn:active { transform: scale(0.97); }
.wai-copy-prompt-btn[disabled] { opacity: 0.45; }
.wai-copy-prompt-text {
  font-size: 25rpx;
  font-weight: 730;
}

.wai-error-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
  padding: 14rpx 18rpx;
  border-radius: 18rpx;
  border: 1rpx solid rgba(215, 76, 100, 0.34);
  background: rgba(215, 76, 100, 0.10);
}
.wai-error-text {
  flex: 1;
  min-width: 0;
  color: var(--danger);
  font-size: 22rpx;
  line-height: 1.45;
}
.wai-error-copy {
  flex: 0 0 auto;
  margin: 0;
  padding: 7rpx 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(215, 76, 100, 0.38);
  background: var(--surface);
  color: var(--danger);
  font-size: 20rpx;
  font-weight: 700;
}
.wai-error-copy::after { border: 0; }

.wai-result-box {
  padding: 20rpx;
  border-radius: 22rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  display: flex;
  flex-direction: column;
  gap: 14rpx;
}
.wai-result-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
}
.wai-result-tags {
  display: flex;
  align-items: center;
  gap: 10rpx;
}
.wai-result-label {
  padding: 4rpx 14rpx;
  border-radius: 999rpx;
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
  font-size: 20rpx;
  font-weight: 720;
}
.wai-streaming-tag {
  color: var(--accent-ink);
  font-size: 20rpx;
  font-weight: 660;
  animation: wai-pulse 1.1s ease-in-out infinite;
}
.wai-mini-copy {
  margin: 0;
  padding: 6rpx 14rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text-secondary);
  font-size: 20rpx;
  font-weight: 660;
  line-height: 1.25;
}
.wai-mini-copy::after { border: 0; }
.wai-mini-copy:active { transform: scale(0.95); }

.wai-thinking {
  display: flex;
  align-items: center;
  gap: 8rpx;
  padding: 12rpx 0;
}
.wai-thinking-text {
  color: var(--text-secondary);
  font-size: 24rpx;
}
.wai-dot {
  width: 10rpx;
  height: 10rpx;
  border-radius: 50%;
  background: var(--accent-ink);
  opacity: 0.35;
  animation: wai-dot-blink 1.2s ease-in-out infinite;
}
.wai-dot-2 { animation-delay: 0.2s; }
.wai-dot-3 { animation-delay: 0.4s; }

@keyframes wai-dot-blink {
  0%, 100% { opacity: 0.25; transform: scale(0.85); }
  50% { opacity: 1; transform: scale(1.1); }
}

.wai-paragraphs {
  display: flex;
  flex-direction: column;
  gap: 8rpx;
}
.wai-line {
  color: var(--text);
  font-size: 25rpx;
  line-height: 1.72;
  word-break: break-word;
}
.wai-line.is-empty {
  height: 10rpx;
}
.wai-line.is-heading {
  margin-top: 6rpx;
}
.wai-line.is-heading:first-child {
  margin-top: 0;
}
.wai-seg-bold {
  font-weight: 760;
  color: var(--accent-ink);
}
.wai-seg-text {
  color: var(--text);
}
.wai-cursor {
  display: inline-block;
  margin-left: 4rpx;
  color: var(--accent-ink);
  animation: wai-pulse 0.85s ease-in-out infinite;
}

.wai-truncate-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10rpx 12rpx;
  padding: 12rpx 16rpx;
  border-radius: 16rpx;
  border: 1rpx solid rgba(217, 142, 20, 0.36);
  background: rgba(245, 179, 54, 0.12);
}
.wai-truncate-text {
  flex: 1;
  min-width: 0;
  color: #9e5d06;
  font-size: 20rpx;
  font-weight: 660;
  line-height: 1.4;
}
.wai-continue-btn {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  gap: 6rpx;
  margin: 0;
  padding: 7rpx 18rpx;
  border: 0;
  border-radius: 999rpx;
  background: var(--accent-gradient);
  color: var(--accent-contrast);
  font-size: 21rpx;
  font-weight: 730;
  line-height: 1.25;
  transition: transform 120ms ease;
}
.wai-continue-btn::after { border: 0; }
.wai-continue-btn:active { transform: scale(0.95); }

@keyframes wai-pulse {
  0%, 100% { opacity: 0.28; }
  50% { opacity: 1; }
}

.wai-ready-hint {
  padding: 28rpx 20rpx;
  border-radius: 20rpx;
  border: 1rpx dashed var(--line);
  background: var(--surface-soft);
  text-align: center;
}
.wai-ready-hint-text {
  color: var(--text-secondary);
  font-size: 23rpx;
  line-height: 1.5;
}

.wai-actions {
  display: flex;
  align-items: stretch;
  gap: 12rpx;
  margin-top: 18rpx;
}
.wai-btn {
  flex: 1;
  min-height: 82rpx;
  margin: 0;
  padding: 0 20rpx;
  border-radius: 22rpx;
  border: 1rpx solid transparent;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8rpx;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.14s ease;
}
.wai-btn::after { border: 0; }
.wai-btn:active { transform: scale(0.96); }
.wai-btn.is-secondary {
  flex: 0 0 auto;
  min-width: 186rpx;
  background: var(--surface-soft);
  border-color: var(--line);
  color: var(--text);
}
.wai-btn.is-primary {
  background: var(--accent-gradient);
  color: var(--accent-contrast);
  box-shadow: 6rpx 10rpx 22rpx var(--glow), inset 0 1rpx 0 rgba(255, 255, 255, 0.28);
}
.wai-btn.is-danger {
  background: rgba(215, 76, 100, 0.14);
  border-color: rgba(215, 76, 100, 0.40);
  color: var(--danger);
}
.wai-btn-text {
  font-size: 25rpx;
  font-weight: 730;
}

@media (prefers-reduced-motion: reduce) {
  .word-ai-mask,
  .word-ai-card,
  .wai-streaming-tag,
  .wai-cursor,
  .wai-dot,
  .wai-btn,
  .wai-fav-link,
  .wai-star-btn,
  .wai-close-btn,
  .wai-speak-btn,
  .wai-copy-prompt-btn {
    animation: none;
    transition: none;
  }
}
</style>

<style>
html.is-wide .word-ai-mask .word-ai-card {
  max-width: 760rpx;
}
html[data-theme="dark"] .word-ai-mask .wai-rare-strip,
html.has-photo.photo-dark .word-ai-mask .wai-rare-strip {
  border-color: rgba(245, 189, 86, 0.36);
  background: rgba(245, 189, 86, 0.14);
}
html[data-theme="dark"] .word-ai-mask .wai-rare-tag,
html.has-photo.photo-dark .word-ai-mask .wai-rare-tag,
html[data-theme="dark"] .word-ai-mask .wai-rare-pill,
html.has-photo.photo-dark .word-ai-mask .wai-rare-pill {
  background: rgba(245, 189, 86, 0.22);
  border-color: rgba(245, 189, 86, 0.40);
  color: #fcd88f;
}
html[data-theme="dark"] .word-ai-mask .wai-wrong-pill.is-habitual,
html.has-photo.photo-dark .word-ai-mask .wai-wrong-pill.is-habitual {
  color: #fd9b59;
  background: rgba(249, 115, 22, 0.22);
  border-color: rgba(249, 115, 22, 0.46);
}
html[data-theme="dark"] .word-ai-mask .wai-wrong-pill.is-nemesis,
html.has-photo.photo-dark .word-ai-mask .wai-wrong-pill.is-nemesis {
  color: #ff8ea1;
  background: rgba(239, 83, 111, 0.24);
  border-color: rgba(255, 112, 136, 0.50);
}
html[data-theme="dark"] .word-ai-mask .wai-error-bar,
html.has-photo.photo-dark .word-ai-mask .wai-error-bar {
  background: rgba(255, 130, 149, 0.14);
  border-color: rgba(255, 130, 149, 0.36);
}
html[data-theme="dark"] .word-ai-mask .wai-truncate-bar,
html.has-photo.photo-dark .word-ai-mask .wai-truncate-bar {
  border-color: rgba(245, 189, 86, 0.38);
  background: rgba(245, 189, 86, 0.14);
}
html[data-theme="dark"] .word-ai-mask .wai-truncate-text,
html.has-photo.photo-dark .word-ai-mask .wai-truncate-text {
  color: #fcd88f;
}
html.glass-liquid .word-ai-mask .word-ai-card {
  border-color: var(--glass-edge);
}
html.glass-off .word-ai-mask .word-ai-card {
  background: var(--dialog-fill);
  border-color: var(--line);
}
html[data-theme="dark"] .word-ai-mask .wai-star-btn.on,
html.has-photo.photo-dark .word-ai-mask .wai-star-btn.on {
  color: #fbbf24;
  border-color: rgba(251, 191, 36, 0.50);
  background: rgba(251, 191, 36, 0.20);
}
</style>
