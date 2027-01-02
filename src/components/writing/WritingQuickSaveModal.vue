<template>
  <GlassModal
    :open="open"
    :title="editingId ? '编辑写作语料' : '存入写作语料库'"
    aria-label="存入或编辑写作语料"
    max-width="720rpx"
    wide-max-width="860rpx"
    max-height="88vh"
    :glow-bar="true"
    overlay-id="writing-quick-save-modal"
    @close="emit('close')"
  >
    <view class="wqs-body">
      <!-- ① 分类标签快速勾选 -->
      <view class="wqs-block">
        <view class="wqs-label">选择英语二写作分类标签</view>

        <view class="wqs-group-lbl">图表大作文（15分 · 三段式）</view>
        <view class="wqs-chips">
          <button
            v-for="cat in bigCategories"
            :key="cat.id"
            class="wqs-chip"
            :class="{ 'is-on': category === cat.id }"
            @click="selectCategory(cat.id)"
          >{{ cat.tagLabel }}</button>
        </view>

        <view class="wqs-group-lbl">应用文小作文（10分 · 六大题型）</view>
        <view class="wqs-chips">
          <button
            v-for="cat in smallCategories"
            :key="cat.id"
            class="wqs-chip"
            :class="{ 'is-on': category === cat.id }"
            @click="selectCategory(cat.id)"
          >{{ cat.tagLabel }}</button>
        </view>

        <!-- 小作文段落定位 -->
        <view v-if="isSmallGroup" class="wqs-stage-row">
          <text class="wqs-stage-lbl">适用段落：</text>
          <button
            v-for="st in SMALL_WRITING_STAGES"
            :key="st.id"
            class="wqs-stage-chip"
            :class="{ 'is-on': stage === st.id }"
            @click="stage = st.id"
          >{{ st.shortLabel }}</button>
        </view>
      </view>

      <!-- ② 英文语料输入 + [[挖空]] / {{槽位}} 语法快捷工具 -->
      <view class="wqs-block">
        <view class="wqs-label-row">
          <text class="wqs-label">英文高分句 / 模板片段</text>
          <view class="wqs-helper-btns">
            <button class="wqs-mini-btn" @click="appendToken(' [[高分短语]] ')">+ [[挖空]]</button>
            <button class="wqs-mini-btn" @click="appendSlotToken">{{ SLOT_BTN_LABEL }}</button>
          </view>
        </view>
        <textarea
          v-model="englishText"
          class="wqs-textarea serif"
          maxlength="1600"
          placeholder="粘贴或微调高分表达，用 [[短语]] 标记挖空默写词，用 {{主题}} 标记可替换槽位…"
        />
        <view class="wqs-preview-tip">
          <text>挖空预览：检测到 {{ clozePreview.blanks.length }} 处默写点</text>
          <text v-if="clozePreview.usedManualMarkers" class="wqs-tip-ok">（已按 [[...]] 精准挖空）</text>
          <text v-else class="wqs-tip-auto">（未写 [[...]] 时将自动提取高分短语挖空）</text>
        </view>
      </view>

      <!-- ③ 中文释义与场景微标签 -->
      <view class="wqs-row-two">
        <view class="wqs-field">
          <text class="wqs-label">场景标签（选填）</text>
          <input
            v-model="sceneTag"
            class="wqs-input"
            maxlength="40"
            placeholder="如：数据反超 / 礼貌建议"
          />
        </view>
        <view class="wqs-field is-toggle" role="switch" :aria-checked="mustRecite" @click="mustRecite = !mustRecite">
          <text class="wqs-label">考前必背标星</text>
          <view class="wqs-star-pill" :class="{ 'is-on': mustRecite }">
            {{ mustRecite ? '★ 考前必背' : '☆ 普通收录' }}
          </view>
        </view>
      </view>

      <view class="wqs-block">
        <text class="wqs-label">中文释义 / 使用提示（默写时可作思路提示）</text>
        <input
          v-model="chineseText"
          class="wqs-input"
          maxlength="400"
          placeholder="简述中文含义或适用语境…"
        />
      </view>

      <view class="wqs-footer">
        <button class="secondary-button wqs-btn" @click="emit('close')">取消</button>
        <button
          class="primary-button wqs-btn"
          :disabled="!englishText.trim()"
          @click="handleSave"
        >
          {{ editingId ? '保存修改' : '存入语料库并加入 SM-2' }}
        </button>
      </view>
    </view>
  </GlassModal>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import GlassModal from '@/components/ui/GlassModal.vue';
import { useSettingsStore } from '@/stores/settings';
import { useWritingVaultStore } from '@/stores/writingVault';
import { playTapFeedback } from '@/utils/feedback';
import {
  SMALL_WRITING_STAGES,
  WRITING_CATEGORY_META,
  groupOfCategory,
  parseWritingClozeSegments,
  type SmallWritingStage,
  type WritingCorpusCategory,
  type WritingCorpusItem,
  type WritingCorpusSource
} from '@/utils/writingVault';

const props = withDefaults(defineProps<{
  open: boolean;
  editingId?: string;
  initialEnglish?: string;
  initialChinese?: string;
  initialCategory?: WritingCorpusCategory;
  initialStage?: SmallWritingStage;
  initialSceneTag?: string;
  initialMustRecite?: boolean;
  source?: WritingCorpusSource;
}>(), {
  editingId: '',
  initialEnglish: '',
  initialChinese: '',
  initialCategory: 'big_intro',
  initialStage: 'body',
  initialSceneTag: '',
  initialMustRecite: false,
  source: 'custom'
});

const emit = defineEmits<{
  close: [];
  saved: [item: WritingCorpusItem];
}>();

const vault = useWritingVaultStore();
const settings = useSettingsStore();

const SLOT_BTN_LABEL = '+ {{槽位}}';
const bigCategories = WRITING_CATEGORY_META.filter((c) => c.group === 'big');
const smallCategories = WRITING_CATEGORY_META.filter((c) => c.group === 'small');

const category = ref<WritingCorpusCategory>(props.initialCategory);
const stage = ref<SmallWritingStage>(props.initialStage);
const englishText = ref('');
const chineseText = ref('');
const sceneTag = ref('');
const mustRecite = ref(false);

const isSmallGroup = computed(() => groupOfCategory(category.value) === 'small');
const clozePreview = computed(() => parseWritingClozeSegments(englishText.value, 5));

watch(
  () => props.open,
  (val) => {
    if (val) {
      category.value = props.initialCategory || 'big_intro';
      stage.value = props.initialStage || 'body';
      englishText.value = props.initialEnglish || '';
      chineseText.value = props.initialChinese || '';
      sceneTag.value = props.initialSceneTag || '';
      mustRecite.value = Boolean(props.initialMustRecite);
    }
  }
);

function selectCategory(id: WritingCorpusCategory) {
  category.value = id;
  if (settings.haptic) void playTapFeedback();
}

function appendToken(token: string) {
  englishText.value = `${englishText.value}${token}`;
}

function appendSlotToken() {
  appendToken(' {{主题}} ');
}

function handleSave() {
  if (!englishText.value.trim()) return;
  if (settings.haptic) void playTapFeedback();
  const saved = vault.upsertCorpusItem({
    id: props.editingId || undefined,
    category: category.value,
    stage: isSmallGroup.value ? stage.value : undefined,
    english: englishText.value,
    chinese: chineseText.value,
    sceneTag: sceneTag.value,
    mustRecite: mustRecite.value,
    source: props.source
  });
  if (saved) {
    emit('saved', saved);
    emit('close');
  }
}
</script>

<style scoped>
.wqs-body {
  margin-top: 16rpx;
  display: flex;
  flex-direction: column;
  gap: 16rpx;
}
.wqs-block { display: flex; flex-direction: column; gap: 8rpx; }
.wqs-label-row { display: flex; align-items: center; justify-content: space-between; gap: 10rpx; flex-wrap: wrap; }
.wqs-label { font-size: 22rpx; font-weight: 740; color: var(--text); }
.wqs-group-lbl { margin-top: 4rpx; font-size: 19rpx; font-weight: 700; color: var(--text-secondary); }

.wqs-chips { display: flex; flex-wrap: wrap; gap: 8rpx; }
.wqs-chip {
  margin: 0;
  padding: 6rpx 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 20rpx;
  font-weight: 700;
}
.wqs-chip::after { border: 0; }
.wqs-chip.is-on {
  background: var(--accent-gradient);
  border-color: transparent;
  color: var(--accent-contrast);
}

.wqs-stage-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8rpx;
  margin-top: 6rpx;
}
.wqs-stage-lbl { font-size: 19rpx; color: var(--text-secondary); font-weight: 700; }
.wqs-stage-chip {
  margin: 0;
  padding: 5rpx 14rpx;
  border-radius: 12rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 19rpx;
  font-weight: 700;
}
.wqs-stage-chip::after { border: 0; }
.wqs-stage-chip.is-on {
  border-color: var(--accent);
  background: rgba(var(--accent-rgb), 0.16);
  color: var(--accent-ink);
}

.wqs-helper-btns { display: flex; gap: 8rpx; }
.wqs-mini-btn {
  margin: 0;
  padding: 4rpx 12rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.36);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-ink);
  font-size: 18rpx;
  font-weight: 720;
}
.wqs-mini-btn::after { border: 0; }

.wqs-textarea {
  width: 100%;
  min-height: 170rpx;
  padding: 16rpx;
  box-sizing: border-box;
  border-radius: 18rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text);
  font-size: 24rpx;
  line-height: 1.62;
}
.wqs-preview-tip { font-size: 19rpx; color: var(--text-secondary); line-height: 1.4; }
.wqs-tip-ok { color: var(--success); font-weight: 700; }
.wqs-tip-auto { color: var(--accent-ink); }

.wqs-row-two { display: grid; grid-template-columns: 1.2fr 1fr; gap: 12rpx; align-items: end; }
.wqs-field { display: flex; flex-direction: column; gap: 8rpx; }
.wqs-input {
  width: 100%;
  height: 68rpx;
  padding: 0 16rpx;
  box-sizing: border-box;
  border-radius: 16rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text);
  font-size: 22rpx;
}
.wqs-star-pill {
  height: 68rpx;
  line-height: 68rpx;
  text-align: center;
  border-radius: 16rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 21rpx;
  font-weight: 740;
}
.wqs-star-pill.is-on {
  border-color: rgba(245, 158, 11, 0.50);
  background: rgba(245, 158, 11, 0.16);
  color: #b45309;
}

.wqs-footer { display: grid; grid-template-columns: 1fr 1.8fr; gap: 12rpx; margin-top: 4rpx; }
.wqs-btn { margin: 0; min-height: 78rpx; font-size: 23rpx; }
</style>

<style>
html[data-theme="dark"] .wqs-star-pill.is-on,
html.has-photo.photo-dark .wqs-star-pill.is-on { color: #fde68a; }
</style>
