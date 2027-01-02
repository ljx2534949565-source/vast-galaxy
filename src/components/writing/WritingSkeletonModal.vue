<template>
  <GlassModal
    :open="open"
    :title="editingItem ? '编辑考场骨架' : '新建专属考场骨架'"
    aria-label="编辑或新建写作考场骨架"
    max-width="740rpx"
    wide-max-width="920rpx"
    max-height="88vh"
    :glow-bar="true"
    overlay-id="writing-skeleton-editor-modal"
    @close="emit('close')"
  >
    <view class="wsm-body">
      <!-- ① 标题与大/小作文归属 -->
      <view class="wsm-row-top">
        <view class="wsm-group-seg">
          <button
            class="wsm-seg-btn"
            :class="{ 'is-on': group === 'big' }"
            @click="group = 'big'"
          >图表大作文 (15分)</button>
          <button
            class="wsm-seg-btn"
            :class="{ 'is-on': group === 'small' }"
            @click="group = 'small'"
          >应用文小作文 (10分)</button>
        </view>
      </view>

      <view class="wsm-two">
        <view class="wsm-field">
          <text class="wsm-label">骨架名称</text>
          <input
            v-model="title"
            class="wsm-input"
            maxlength="80"
            placeholder="如：我的静态饼图大作文万能模板"
          />
        </view>
        <view class="wsm-field">
          <text class="wsm-label">适用题型标签</text>
          <input
            v-model="subLabel"
            class="wsm-input"
            maxlength="50"
            placeholder="如：折线对比 / 建议信通用"
          />
        </view>
      </view>

      <!-- ② 从句库一键拼装成篇 -->
      <view class="wsm-assemble-bar">
        <button class="secondary-button wsm-asm-toggle" @click="pickerOpen = !pickerOpen">
          <AppIcon name="plus" :size="15" />
          <text>{{ pickerOpen ? '收起句库拼装面板' : '从现有句库一键拼装成篇' }}</text>
        </button>
        <view class="wsm-flags">
          <button class="wsm-flag-pill" :class="{ 'is-on': pinned }" @click="pinned = !pinned">
            {{ pinned ? '📌 已置顶' : '置顶' }}
          </button>
          <button class="wsm-flag-pill" :class="{ 'is-on': mustRecite }" @click="mustRecite = !mustRecite">
            {{ mustRecite ? '★ 必背' : '☆ 必背' }}
          </button>
        </view>
      </view>

      <view v-if="pickerOpen" class="wsm-picker">
        <view class="wsm-picker-tip">点击下方任意语料，直接追加拼装进当前骨架正文（已按当前大/小作文过滤）：</view>
        <view class="wsm-picker-list">
          <button
            v-for="item in candidateCorpus"
            :key="item.id"
            class="wsm-pick-item"
            @click="appendFromCorpus(item)"
          >
            <text class="wsm-pick-cat">{{ categoryLabel(item.category) }}</text>
            <text class="wsm-pick-en serif">{{ item.english }}</text>
          </button>
        </view>
      </view>

      <!-- ③ 快捷槽位插入条 + 骨架正文 -->
      <view class="wsm-block">
        <view class="wsm-label-row">
          <text class="wsm-label">骨架正文（用 {{ slotSyntaxHint }} 标槽位，用 [[...]] 标挖空）</text>
        </view>
        <view class="wsm-slot-chips" data-horizontal-scroll>
          <button
            v-for="slot in quickSlots"
            :key="slot"
            class="wsm-slot-chip"
            @click="insertSlot(slot)"
          >{{ formatSlotInsertLabel(slot) }}</button>
          <button class="wsm-slot-chip is-cloze" @click="insertRaw(' [[高分亮点短语]] ')">+ [[挖空]]</button>
        </view>
        <textarea
          v-model="content"
          class="wsm-textarea serif"
          maxlength="6000"
          placeholder="使用 {{图表主题}}、{{数据A}} 等占位符编写你的专属三段考场骨架…"
        />
        <view class="wsm-slot-summary">
          已识别 {{ detectedSlots.length }} 个可替换槽位：{{ detectedSlots.length ? detectedSlots.join('、') : '暂无（可用上方按钮一键插入）' }}
        </view>
      </view>

      <!-- ④ 使用指引 -->
      <view class="wsm-block">
        <text class="wsm-label">套用策略与考场备注（选填）</text>
        <input
          v-model="guideNote"
          class="wsm-input"
          maxlength="400"
          placeholder="如：首段写一升一降，二段内因+外因，成文控制在 170 词左右"
        />
      </view>

      <view class="wsm-footer">
        <button class="secondary-button wsm-btn" @click="emit('close')">取消</button>
        <button
          class="primary-button wsm-btn"
          :disabled="!title.trim() || !content.trim()"
          @click="handleSave"
        >
          {{ editingItem ? '保存骨架修改' : '保存我的考场骨架' }}
        </button>
      </view>
    </view>
  </GlassModal>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import GlassModal from '@/components/ui/GlassModal.vue';
import { useSettingsStore } from '@/stores/settings';
import { useWritingVaultStore } from '@/stores/writingVault';
import { playTapFeedback } from '@/utils/feedback';
import {
  WRITING_CATEGORY_MAP,
  extractSlotNames,
  type WritingCorpusCategory,
  type WritingCorpusItem,
  type WritingSkeletonItem,
  type WritingVaultGroup
} from '@/utils/writingVault';

const props = defineProps<{
  open: boolean;
  editingItem?: WritingSkeletonItem | null;
}>();

const emit = defineEmits<{
  close: [];
  saved: [item: WritingSkeletonItem];
}>();

const vault = useWritingVaultStore();
const settings = useSettingsStore();

const slotSyntaxHint = '{{槽位}}';

const title = ref('');
const group = ref<WritingVaultGroup>('big');
const subLabel = ref('');
const content = ref('');
const guideNote = ref('');
const pinned = ref(false);
const mustRecite = ref(true);
const pickerOpen = ref(false);

const quickSlots = computed(() =>
  group.value === 'big'
    ? ['图表主题', '年份', '数据A', '数据B', '上升项', '下降项', '驱动因素', '社会领域']
    : ['收信对象', '活动名称', '日期', '地点', '建议一', '建议二', '核心优势']
);

const detectedSlots = computed(() => extractSlotNames(content.value));

const candidateCorpus = computed(() =>
  vault.corpus.filter((item) => item.group === group.value)
);

watch(
  () => props.open,
  (val) => {
    if (!val) return;
    pickerOpen.value = false;
    const item = props.editingItem;
    if (item) {
      title.value = item.title;
      group.value = item.group;
      subLabel.value = item.subLabel;
      content.value = item.content;
      guideNote.value = item.guideNote;
      pinned.value = item.pinned;
      mustRecite.value = item.mustRecite;
    } else {
      title.value = '';
      group.value = 'big';
      subLabel.value = '';
      content.value = '';
      guideNote.value = '';
      pinned.value = false;
      mustRecite.value = true;
    }
  }
);

function categoryLabel(cat: WritingCorpusCategory): string {
  return WRITING_CATEGORY_MAP[cat]?.label || '写作语料';
}

function formatSlotInsertLabel(name: string): string {
  return `+ {{${name}}}`;
}

function insertSlot(name: string) {
  insertRaw(`{{${name}}}`);
}

function insertRaw(snippet: string) {
  if (settings.haptic) void playTapFeedback();
  content.value = content.value ? `${content.value}${snippet}` : snippet.trim();
}

function appendFromCorpus(item: WritingCorpusItem) {
  if (settings.haptic) void playTapFeedback();
  const sep = content.value.trim() ? '\n\n' : '';
  content.value = `${content.value.trim()}${sep}${item.english}`;
  uni.showToast({ title: '已拼装加入骨架正文', icon: 'none', duration: 900 });
}

function handleSave() {
  if (!title.value.trim() || !content.value.trim()) return;
  if (settings.haptic) void playTapFeedback();
  const saved = vault.upsertSkeletonItem({
    id: props.editingItem?.id,
    title: title.value,
    group: group.value,
    subLabel: subLabel.value,
    content: content.value,
    guideNote: guideNote.value,
    sampleSlots: props.editingItem?.sampleSlots,
    pinned: pinned.value,
    mustRecite: mustRecite.value
  });
  if (saved) {
    emit('saved', saved);
    emit('close');
  }
}
</script>

<style scoped>
.wsm-body {
  margin-top: 16rpx;
  display: flex;
  flex-direction: column;
  gap: 14rpx;
}
.wsm-group-seg {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8rpx;
  padding: 6rpx;
  border-radius: 18rpx;
  background: var(--surface-soft);
  border: 1rpx solid var(--line);
}
.wsm-seg-btn {
  margin: 0;
  min-height: 60rpx;
  border-radius: 14rpx;
  border: 0;
  background: transparent;
  color: var(--text-secondary);
  font-size: 22rpx;
  font-weight: 720;
}
.wsm-seg-btn::after { border: 0; }
.wsm-seg-btn.is-on {
  background: var(--accent-gradient);
  color: var(--accent-contrast);
}

.wsm-two { display: grid; grid-template-columns: 1.3fr 1fr; gap: 10rpx; }
.wsm-field, .wsm-block { display: flex; flex-direction: column; gap: 8rpx; }
.wsm-label { font-size: 21rpx; font-weight: 740; color: var(--text); }
.wsm-input {
  width: 100%;
  height: 66rpx;
  padding: 0 14rpx;
  box-sizing: border-box;
  border-radius: 14rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text);
  font-size: 22rpx;
}

.wsm-assemble-bar { display: flex; align-items: center; justify-content: space-between; gap: 10rpx; flex-wrap: wrap; }
.wsm-asm-toggle { margin: 0; min-height: 60rpx; padding: 0 18rpx; font-size: 21rpx; }
.wsm-flags { display: flex; gap: 8rpx; }
.wsm-flag-pill {
  margin: 0;
  padding: 0 16rpx;
  height: 58rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 20rpx;
  font-weight: 720;
}
.wsm-flag-pill::after { border: 0; }
.wsm-flag-pill.is-on {
  border-color: rgba(245, 158, 11, 0.52);
  background: rgba(245, 158, 11, 0.16);
  color: #b45309;
}

.wsm-picker {
  padding: 14rpx;
  border-radius: 18rpx;
  background: var(--surface-soft);
  border: 1rpx solid var(--line);
  display: flex;
  flex-direction: column;
  gap: 10rpx;
}
.wsm-picker-tip { font-size: 19rpx; color: var(--text-secondary); }
.wsm-picker-list { max-height: 220rpx; overflow-y: auto; display: flex; flex-direction: column; gap: 8rpx; }
.wsm-pick-item {
  margin: 0;
  padding: 12rpx 14rpx;
  border-radius: 14rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  text-align: left;
  display: flex;
  flex-direction: column;
  gap: 4rpx;
}
.wsm-pick-item::after { border: 0; }
.wsm-pick-cat { font-size: 18rpx; font-weight: 740; color: var(--accent-ink); }
.wsm-pick-en { font-size: 21rpx; line-height: 1.45; color: var(--text); }

.wsm-slot-chips { display: flex; gap: 8rpx; overflow-x: auto; padding-bottom: 2rpx; }
.wsm-slot-chip {
  flex: 0 0 auto;
  margin: 0;
  padding: 5rpx 14rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(14, 165, 233, 0.36);
  background: rgba(14, 165, 233, 0.12);
  color: #0284c7;
  font-size: 19rpx;
  font-weight: 700;
}
.wsm-slot-chip::after { border: 0; }
.wsm-slot-chip.is-cloze {
  border-color: rgba(var(--accent-rgb), 0.42);
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
}

.wsm-textarea {
  width: 100%;
  min-height: 260rpx;
  padding: 16rpx;
  box-sizing: border-box;
  border-radius: 18rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text);
  font-size: 23rpx;
  line-height: 1.68;
}
.wsm-slot-summary { font-size: 19rpx; color: var(--text-secondary); line-height: 1.45; }

.wsm-footer { display: grid; grid-template-columns: 1fr 1.8fr; gap: 12rpx; }
.wsm-btn { margin: 0; min-height: 78rpx; font-size: 23rpx; }
</style>

<style>
html[data-theme="dark"] .wsm-slot-chip,
html.has-photo.photo-dark .wsm-slot-chip { color: #7dd3fc; background: rgba(14, 165, 233, 0.22); }
html[data-theme="dark"] .wsm-flag-pill.is-on,
html.has-photo.photo-dark .wsm-flag-pill.is-on { color: #fde68a; }
</style>
