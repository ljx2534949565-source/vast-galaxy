<template>
  <GlassModal
    :open="open"
    aria-label="角色设定卡管理"
    :z-index="385"
    max-width="680rpx"
    wide-max-width="820rpx"
    max-height="86vh"
    padding="30rpx 24rpx 24rpx"
    layout="flex"
    gap="14rpx"
    mask-blur="soft18"
    :glow-bar="true"
    mask-class="exam-lore-mask"
    panel-class="exam-lore-card glass-card"
    overlay-id="exam-lore-manager"
    :back-priority="385"
    :back-scope="resolvedBackScope"
    :intercept-back="false"
    data-no-bounce
    @close="closeManager"
  >
    <view class="exam-lore-head">
      <view class="exam-lore-head-meta">
        <view class="exam-lore-title-row">
          <text class="exam-lore-title">角色设定卡</text>
          <text class="exam-lore-count-pill">{{ loreCards.length }}</text>
        </view>
        <text class="exam-lore-sub">{{ resolvedSubtitle }}</text>
      </view>
      <view class="exam-lore-head-actions">
        <button
          class="exam-mini-btn is-accent"
          @click="toggleCreateForm"
        >
          <AppIcon name="plus" :size="13" />
          <text>{{ loreFormOpen && !loreEditingId ? '收起' : '新建' }}</text>
        </button>
        <button
          class="exam-lore-close-btn"
          aria-label="关闭角色设定卡管理"
          @click="closeManager"
        >
          <AppIcon name="close" :size="17" />
        </button>
      </view>
    </view>

    <!-- 关键词筛选 -->
    <view class="exam-lore-search-row">
      <input
        v-model="loreFilterQuery"
        class="exam-lore-input"
        maxlength="40"
        placeholder="按角色名、世界观或背景摘要筛选…"
        aria-label="筛选角色设定卡"
      />
      <button
        v-if="loreFilterQuery.trim()"
        class="exam-mini-btn"
        @click="loreFilterQuery = ''"
      >清空</button>
    </view>

    <!-- 新建 / 编辑设定卡表单 -->
    <view v-if="loreFormOpen" class="exam-lore-editor">
      <input
        v-model="loreKeywordDraft"
        class="exam-lore-input"
        maxlength="40"
        placeholder="关键词（如角色名、乐队、作品或机构）"
        aria-label="设定卡关键词"
      />
      <textarea
        v-model="loreSummaryDraft"
        class="exam-lore-textarea"
        maxlength="280"
        placeholder="简短背景设定（80–200 字为佳，命题时保持事实与气质一致）"
        aria-label="设定卡背景摘要"
      />
      <view class="exam-lore-editor-actions">
        <button class="exam-mini-btn" @click="closeForm">取消</button>
        <button
          class="exam-mini-btn is-primary"
          :disabled="!loreKeywordDraft.trim() || !loreSummaryDraft.trim()"
          @click="onSaveCard"
        >{{ loreEditingId ? '保存修改' : '保存设定卡' }}</button>
      </view>
    </view>

    <!-- 设定卡列表 -->
    <view class="exam-lore-scroll">
      <view v-if="filteredLoreCards.length === 0" class="exam-lore-empty">
        <text class="exam-lore-empty-title">
          {{ loreCards.length === 0 ? '还没有保存的角色设定卡' : '未找到匹配的设定卡' }}
        </text>
        <text class="exam-lore-empty-desc">
          {{ loreCards.length === 0 ? '点右上角「+ 新建」手动录入，或在开启联网查设出题时自动收录。' : '换个关键词试试，或清空筛选查看全部设定卡。' }}
        </text>
      </view>

      <view v-else class="exam-lore-list">
        <view
          v-for="card in filteredLoreCards"
          :key="card.id"
          class="exam-lore-item"
          :class="{ 'is-highlighted': activeHighlightId === card.id }"
        >
          <view class="exam-lore-item-top">
            <view class="exam-lore-item-title-wrap">
              <text class="exam-lore-item-key">{{ card.keyword }}</text>
              <text
                class="exam-lore-source-pill"
                :class="card.source === 'web' ? 'is-web' : 'is-manual'"
              >{{ card.source === 'web' ? '🌐 联网查设' : '✏️ 手动创建' }}</text>
            </view>
            <text class="exam-lore-item-time">{{ formatExamDate(card.updatedAt) }}</text>
          </view>
          <text class="exam-lore-item-summary">{{ card.summary }}</text>
          <view class="exam-lore-item-actions">
            <button
              class="exam-mini-btn is-primary"
              :disabled="generating"
              @click="emit('use-card', card)"
            >
              <AppIcon name="sparkles" :size="12" />
              <text>{{ resolvedActionLabel }}</text>
            </button>
            <button
              class="exam-mini-btn"
              @click="onEditCard(card)"
            >
              <AppIcon name="pen" :size="12" />
              <text>编辑</text>
            </button>
            <button
              class="exam-mini-btn is-danger-outline"
              @click="emit('ask-delete', card)"
            >
              <AppIcon name="trash" :size="12" />
              <text>删除</text>
            </button>
          </view>
        </view>
      </view>
    </view>
  </GlassModal>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import GlassModal from '@/components/ui/GlassModal.vue';
import { useBackOverlay } from '@/utils/backNav';
import type { LoreCard } from '@/utils/examStudio';
import { formatExamDate } from './examFormatters';

const props = defineProps<{
  open: boolean;
  loreCards: LoreCard[];
  highlightId?: string;
  generating: boolean;
  actionLabel?: string;
  subtitle?: string;
  backScope?: 'page' | 'global';
  openCreateOnShow?: boolean;
}>();

const resolvedActionLabel = computed(() => props.actionLabel?.trim() || '用它出题');
const resolvedSubtitle = computed(
  () => props.subtitle?.trim() || '管理本地缓存与手动创建的角色/世界观背景，出题时自动注入'
);
const resolvedBackScope = computed<'page' | 'global'>(() => props.backScope === 'global' ? 'global' : 'page');

const emit = defineEmits<{
  'close': [];
  'save-card': [payload: { id?: string; keyword: string; summary: string; source: 'manual' | 'web' }];
  'use-card': [card: LoreCard];
  'ask-delete': [card: LoreCard];
}>();

const loreFilterQuery = ref('');
const loreFormOpen = ref(false);
const loreEditingId = ref('');
const loreKeywordDraft = ref('');
const loreSummaryDraft = ref('');
const localHighlightId = ref('');

const activeHighlightId = computed(() => localHighlightId.value || props.highlightId || '');

const filteredLoreCards = computed<LoreCard[]>(() => {
  const q = loreFilterQuery.value.trim().toLowerCase();
  if (!q) return props.loreCards;
  return props.loreCards.filter((card) =>
    card.keyword.toLowerCase().includes(q)
    || card.summary.toLowerCase().includes(q)
  );
});

function resetForm() {
  loreEditingId.value = '';
  loreKeywordDraft.value = '';
  loreSummaryDraft.value = '';
}

function closeForm() {
  loreFormOpen.value = false;
  resetForm();
}

function closeManager() {
  localHighlightId.value = '';
  closeForm();
  emit('close');
}

watch(
  () => props.open,
  (val) => {
    if (val) {
      loreFilterQuery.value = '';
      localHighlightId.value = props.highlightId || '';
      if (props.openCreateOnShow) {
        resetForm();
        loreFormOpen.value = true;
      } else {
        closeForm();
      }
    }
  }
);

watch(
  () => props.loreCards,
  (cards) => {
    if (loreEditingId.value && !cards.some((c) => c.id === loreEditingId.value)) {
      closeForm();
    }
    if (localHighlightId.value && !cards.some((c) => c.id === localHighlightId.value)) {
      localHighlightId.value = '';
    }
  }
);

const overlayId = `exam-lore-manager-${Math.random().toString(36).slice(2, 8)}`;
useBackOverlay(
  () => props.open,
  () => {
    if (loreFormOpen.value) {
      closeForm();
      return;
    }
    closeManager();
  },
  { id: overlayId, priority: 385, scope: props.backScope === 'global' ? 'global' : 'page' }
);

function toggleCreateForm() {
  if (loreFormOpen.value && !loreEditingId.value) {
    closeForm();
    return;
  }
  resetForm();
  loreFormOpen.value = true;
}

function onEditCard(card: LoreCard) {
  loreEditingId.value = card.id;
  loreKeywordDraft.value = card.keyword;
  loreSummaryDraft.value = card.summary;
  loreFormOpen.value = true;
}

function onSaveCard() {
  const keyword = loreKeywordDraft.value.trim();
  const summary = loreSummaryDraft.value.trim();
  if (!keyword || !summary) return;
  const existing = loreEditingId.value
    ? props.loreCards.find((c) => c.id === loreEditingId.value)
    : undefined;
  const targetId = loreEditingId.value || `lore_manual_${Date.now()}`;
  emit('save-card', {
    id: loreEditingId.value || undefined,
    keyword,
    summary,
    source: existing?.source ?? 'manual'
  });
  localHighlightId.value = targetId;
  closeForm();
}
</script>

<style scoped>
.exam-lore-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12rpx;
}
.exam-lore-head-meta {
  flex: 1;
  min-width: 0;
}
.exam-lore-title-row {
  display: flex;
  align-items: center;
  gap: 8rpx;
}
.exam-lore-title {
  font-size: 31rpx;
  font-weight: 780;
  color: var(--text);
}
.exam-lore-count-pill {
  min-width: 34rpx;
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  background: rgba(var(--accent-rgb), 0.16);
  color: var(--accent-ink);
  font-size: 20rpx;
  font-weight: 760;
  font-variant-numeric: tabular-nums;
  text-align: center;
}
.exam-lore-sub {
  display: block;
  margin-top: 4rpx;
  font-size: 20rpx;
  line-height: 1.4;
  color: var(--text-secondary);
}
.exam-lore-head-actions {
  display: flex;
  align-items: center;
  gap: 8rpx;
  flex: 0 0 auto;
}
.exam-lore-close-btn {
  width: 56rpx;
  height: 56rpx;
  margin: 0;
  padding: 0;
  border-radius: 18rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 120ms ease;
}
.exam-lore-close-btn::after { border: 0; }
.exam-lore-close-btn:active { transform: scale(0.92); }

.exam-lore-search-row {
  display: flex;
  align-items: center;
  gap: 8rpx;
}
.exam-lore-input {
  flex: 1;
  min-width: 0;
  width: 100%;
  height: 68rpx;
  padding: 0 18rpx;
  box-sizing: border-box;
  border-radius: 18rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text);
  font-size: 23rpx;
}
.exam-lore-textarea {
  width: 100%;
  min-height: 112rpx;
  padding: 12rpx 16rpx;
  box-sizing: border-box;
  border-radius: 18rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text);
  font-size: 23rpx;
  line-height: 1.5;
}

.exam-lore-editor {
  padding: 16rpx;
  border-radius: 20rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.30);
  background: var(--surface-soft);
  display: flex;
  flex-direction: column;
  gap: 10rpx;
}
.exam-lore-editor-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8rpx;
}

.exam-lore-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior-y: contain;
  -webkit-overflow-scrolling: touch;
  padding-bottom: 4rpx;
}
.exam-lore-empty {
  padding: 40rpx 20rpx;
  text-align: center;
  display: flex;
  flex-direction: column;
  gap: 8rpx;
}
.exam-lore-empty-title {
  font-size: 26rpx;
  font-weight: 720;
  color: var(--text);
}
.exam-lore-empty-desc {
  font-size: 21rpx;
  line-height: 1.55;
  color: var(--text-secondary);
}

.exam-lore-list {
  display: flex;
  flex-direction: column;
  gap: 12rpx;
}
.exam-lore-item {
  padding: 18rpx;
  border-radius: 20rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  display: flex;
  flex-direction: column;
  gap: 8rpx;
  content-visibility: auto;
  contain-intrinsic-size: 136rpx;
}
.exam-lore-item.is-highlighted {
  border-color: rgba(var(--accent-rgb), 0.56);
  background: rgba(var(--accent-rgb), 0.10);
}
.exam-lore-item-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10rpx;
  flex-wrap: wrap;
}
.exam-lore-item-title-wrap {
  display: flex;
  align-items: center;
  gap: 8rpx;
  flex-wrap: wrap;
}
.exam-lore-item-key {
  font-size: 25rpx;
  font-weight: 760;
  color: var(--text);
}
.exam-lore-source-pill {
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  font-size: 18rpx;
  font-weight: 700;
}
.exam-lore-source-pill.is-web {
  background: rgba(var(--accent-rgb), 0.16);
  color: var(--accent-ink);
}
.exam-lore-source-pill.is-manual {
  background: var(--surface);
  border: 1rpx solid var(--line);
  color: var(--text-secondary);
}
.exam-lore-item-time {
  font-size: 19rpx;
  color: var(--text-secondary);
  font-variant-numeric: tabular-nums;
}
.exam-lore-item-summary {
  font-size: 22rpx;
  line-height: 1.55;
  color: var(--text-secondary);
  word-break: break-word;
}
.exam-lore-item-actions {
  display: flex;
  align-items: center;
  gap: 8rpx;
  flex-wrap: wrap;
  margin-top: 2rpx;
}

.exam-mini-btn {
  display: inline-flex;
  align-items: center;
  gap: 6rpx;
  margin: 0;
  padding: 8rpx 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text);
  font-size: 20rpx;
  font-weight: 680;
  line-height: 1.25;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.exam-mini-btn::after { border: 0; }
.exam-mini-btn:active { transform: scale(0.95); }
.exam-mini-btn.is-accent {
  border-color: rgba(var(--accent-rgb), 0.34);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-ink);
}
.exam-mini-btn.is-primary {
  border-color: transparent;
  background: var(--accent-gradient);
  color: var(--accent-contrast);
}
.exam-mini-btn.is-danger-outline {
  border-color: rgba(215, 76, 100, 0.34);
  color: var(--danger);
}
.exam-mini-btn[disabled] {
  opacity: 0.5;
}

@media (prefers-reduced-motion: reduce) {
  .exam-lore-close-btn,
  .exam-mini-btn {
    transition: none;
  }
}
</style>

<style>
/* 角色设定卡管理弹窗外边距对齐 StoryTheaterModal（遮罩模糊/玻璃/宽屏均由 GlassModal 原生承接） */
.exam-lore-mask {
  padding: calc(30rpx + max(var(--inset-top, 0px), env(safe-area-inset-top, 0px)))
    24rpx
    calc(36rpx + max(var(--inset-bottom, 0px), env(safe-area-inset-bottom, 0px))) !important;
}
</style>
