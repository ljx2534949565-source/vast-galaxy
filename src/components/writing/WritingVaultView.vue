<template>
  <view class="writing-vault">
    <!-- ① 顶部精简看板：已收录数 + 今日待默写 + 一键开启今日模板默写 -->
    <view class="wv-board glass-card fade-up">
      <view class="wv-board-head">
        <view class="wv-board-stats">
          <view class="wv-stat">
            <text class="wv-stat-num serif">{{ vault.totalItemCount }}</text>
            <text class="wv-stat-lbl">已收录语料/骨架</text>
          </view>
          <view class="wv-stat is-due">
            <text class="wv-stat-num serif">{{ vault.dueCount }}</text>
            <text class="wv-stat-lbl">今日待默写 (SM-2)</text>
          </view>
          <view class="wv-stat is-star">
            <text class="wv-stat-num serif">{{ vault.mustReciteCount }}</text>
            <text class="wv-stat-lbl">考前必背</text>
          </view>
        </view>
      </view>

      <view class="wv-board-actions">
        <button class="primary-button wv-drill-cta" @click="startTodayDrill">
          <AppIcon name="sparkles" :size="18" />
          <text>
            {{ vault.dueCount > 0 ? `一键开启今日模板默写（${vault.dueCount} 条待练）` : '全部已熟 · 开启自由刷模板默写' }}
          </text>
        </button>
        <button class="secondary-button wv-add-cta" @click="openNewCorpus()">
          <AppIcon name="plus" :size="17" />
          <text>录语料</text>
        </button>
      </view>
    </view>

    <!-- ② 三大核心子区切换条（图表大作文 / 小作文句库 / 我的考场骨架） -->
    <view class="wv-subtabs glass-card" role="tablist" aria-label="写作语料子区切换">
      <button
        class="wv-subtab"
        :class="{ 'is-active': activeSection === 'big' }"
        role="tab"
        :aria-selected="activeSection === 'big'"
        @click="pickSection('big')"
      >
        <text>图表大作文</text>
        <text class="wv-subtab-cnt serif">{{ vault.bigCorpus.length }}</text>
      </button>
      <button
        class="wv-subtab"
        :class="{ 'is-active': activeSection === 'small' }"
        role="tab"
        :aria-selected="activeSection === 'small'"
        @click="pickSection('small')"
      >
        <text>小作文句库</text>
        <text class="wv-subtab-cnt serif">{{ vault.smallCorpus.length }}</text>
      </button>
      <button
        class="wv-subtab"
        :class="{ 'is-active': activeSection === 'skeletons' }"
        role="tab"
        :aria-selected="activeSection === 'skeletons'"
        @click="pickSection('skeletons')"
      >
        <text>考场骨架</text>
        <text class="wv-subtab-cnt serif">{{ vault.skeletons.length }}</text>
      </button>
    </view>

    <!-- ③ 搜索 + 仅看考前必背筛选条 -->
    <view class="wv-toolbar">
      <view class="wv-search-box">
        <input
          v-model="keyword"
          class="wv-search-input"
          placeholder="搜索英文表达、中文释义或场景标签…"
        />
        <button v-if="keyword" class="wv-search-clear" aria-label="清空搜索" @click="keyword = ''">
          <AppIcon name="close" :size="14" />
        </button>
      </view>
      <button
        class="wv-must-pill"
        :class="{ 'is-on': mustReciteOnly }"
        :aria-pressed="mustReciteOnly"
        @click="toggleMustReciteOnly"
      >
        <text>{{ mustReciteOnly ? '★ 仅看必背' : '☆ 考前必背' }}</text>
      </button>
    </view>

    <!-- ════════════════ 子区 A：图表大作文积木（15分 · 三段式） ════════════════ -->
    <template v-if="activeSection === 'big'">
      <view class="wv-cat-row" data-horizontal-scroll>
        <button
          class="wv-cat-chip"
          :class="{ 'is-on': bigCatFilter === 'all' }"
          @click="bigCatFilter = 'all'"
        >全部三段 ({{ vault.bigCorpus.length }})</button>
        <button
          v-for="cat in bigCategories"
          :key="cat.id"
          class="wv-cat-chip"
          :class="{ 'is-on': bigCatFilter === cat.id }"
          @click="bigCatFilter = cat.id"
        >{{ cat.label }} ({{ countByCategory(cat.id) }})</button>
      </view>

      <view v-if="filteredCorpus.length > 0" class="wv-list">
        <view
          v-for="item in filteredCorpus"
          :key="item.id"
          class="wv-card glass-card"
          :class="{ 'is-must': item.mustRecite }"
        >
          <view class="wv-card-top">
            <view class="wv-badges">
              <text class="wv-cat-badge is-big">{{ categoryMeta(item.category).label }}</text>
              <text v-if="item.sceneTag" class="wv-scene-badge">{{ item.sceneTag }}</text>
              <text class="wv-sm2-badge" :class="`is-${vault.statusOf(item.id)}`">{{ sm2StatusLabel(item.id) }}</text>
            </view>
            <button
              class="wv-star-btn"
              :class="{ 'is-on': item.mustRecite }"
              :aria-label="item.mustRecite ? '取消考前必背' : '标记考前必背'"
              @click="onToggleCorpusStar(item.id)"
            >{{ item.mustRecite ? '★' : '☆' }}</button>
          </view>

          <!-- 英文语料：[[高分短语]] 柔光标亮 + {{槽位}} 胶囊高亮，零 v-html -->
          <view class="wv-english serif">
            <template v-for="(seg, idx) in parseDisplaySegments(item.english)" :key="idx">
              <text v-if="seg.type === 'slot'" class="wv-slot-token">{{ formatSlotBadge(seg.text) }}</text>
              <text v-else-if="seg.type === 'highlight'" class="wv-hl-token">{{ seg.text }}</text>
              <text v-else>{{ seg.text }}</text>
            </template>
          </view>

          <view v-if="item.chinese" class="wv-chinese">{{ item.chinese }}</view>

          <view class="wv-card-foot">
            <button class="wv-act-btn is-primary" @click="trainSingleCorpus(item)">
              <AppIcon name="sparkles" :size="14" />
              <text>挖空默写</text>
            </button>
            <view class="wv-act-right">
              <button class="wv-act-btn" @click="copyPlain(item.english)">复制</button>
              <button class="wv-act-btn" @click="openEditCorpus(item)">编辑</button>
              <button class="wv-act-btn is-del" @click="askDeleteCorpus(item)">删除</button>
            </view>
          </view>
        </view>
      </view>

      <view v-else class="wv-empty glass-card">
        <text class="wv-empty-title">当前筛选条件下暂无大作文语料</text>
        <view class="wv-empty-acts">
          <button class="primary-button wv-empty-btn" @click="openNewCorpus('big_intro')">+ 录入大作文积木</button>
          <button class="secondary-button wv-empty-btn" @click="restoreSeeds">补回内置种子</button>
        </view>
      </view>
    </template>

    <!-- ════════════════ 子区 B：小作文功能句库（10分 · 六大高频题型） ════════════════ -->
    <template v-else-if="activeSection === 'small'">
      <view class="wv-cat-row" data-horizontal-scroll>
        <button
          class="wv-cat-chip"
          :class="{ 'is-on': smallCatFilter === 'all' }"
          @click="smallCatFilter = 'all'"
        >全部题型 ({{ vault.smallCorpus.length }})</button>
        <button
          v-for="cat in smallCategories"
          :key="cat.id"
          class="wv-cat-chip"
          :class="{ 'is-on': smallCatFilter === cat.id }"
          @click="smallCatFilter = cat.id"
        >{{ cat.label }} ({{ countByCategory(cat.id) }})</button>
      </view>

      <view v-if="filteredCorpus.length > 0" class="wv-list">
        <view
          v-for="item in filteredCorpus"
          :key="item.id"
          class="wv-card glass-card"
          :class="{ 'is-must': item.mustRecite }"
        >
          <view class="wv-card-top">
            <view class="wv-badges">
              <text class="wv-cat-badge is-small">{{ categoryMeta(item.category).label }}</text>
              <text v-if="item.stage" class="wv-stage-badge">{{ SMALL_WRITING_STAGE_MAP[item.stage].label }}</text>
              <text v-if="item.sceneTag" class="wv-scene-badge">{{ item.sceneTag }}</text>
              <text class="wv-sm2-badge" :class="`is-${vault.statusOf(item.id)}`">{{ sm2StatusLabel(item.id) }}</text>
            </view>
            <button
              class="wv-star-btn"
              :class="{ 'is-on': item.mustRecite }"
              :aria-label="item.mustRecite ? '取消考前必背' : '标记考前必背'"
              @click="onToggleCorpusStar(item.id)"
            >{{ item.mustRecite ? '★' : '☆' }}</button>
          </view>

          <view class="wv-english serif">
            <template v-for="(seg, idx) in parseDisplaySegments(item.english)" :key="idx">
              <text v-if="seg.type === 'slot'" class="wv-slot-token">{{ formatSlotBadge(seg.text) }}</text>
              <text v-else-if="seg.type === 'highlight'" class="wv-hl-token">{{ seg.text }}</text>
              <text v-else>{{ seg.text }}</text>
            </template>
          </view>

          <view v-if="item.chinese" class="wv-chinese">{{ item.chinese }}</view>

          <view class="wv-card-foot">
            <button class="wv-act-btn is-primary" @click="trainSingleCorpus(item)">
              <AppIcon name="sparkles" :size="14" />
              <text>挖空默写</text>
            </button>
            <view class="wv-act-right">
              <button class="wv-act-btn" @click="copyPlain(item.english)">复制</button>
              <button class="wv-act-btn" @click="openEditCorpus(item)">编辑</button>
              <button class="wv-act-btn is-del" @click="askDeleteCorpus(item)">删除</button>
            </view>
          </view>
        </view>
      </view>

      <view v-else class="wv-empty glass-card">
        <text class="wv-empty-title">当前筛选条件下暂无小作文功能句</text>
        <view class="wv-empty-acts">
          <button class="primary-button wv-empty-btn" @click="openNewCorpus('small_suggestion')">+ 录入小作文功能句</button>
          <button class="secondary-button wv-empty-btn" @click="restoreSeeds">补回内置种子</button>
        </view>
      </view>
    </template>

    <!-- ════════════════ 子区 C：我的专属考场骨架（自由拼装 + 槽位高亮 + 实战填槽预览） ════════════════ -->
    <template v-else>
      <view class="wv-skel-bar">
        <button class="primary-button wv-new-skel-btn" @click="openNewSkeleton">
          <AppIcon name="plus" :size="16" />
          <text>新建 / 从句库拼装专属考场骨架</text>
        </button>
      </view>

      <view v-if="filteredSkeletons.length > 0" class="wv-list">
        <view
          v-for="sk in filteredSkeletons"
          :key="sk.id"
          class="wv-card glass-card is-skeleton"
          :class="{ 'is-pinned': sk.pinned }"
        >
          <view class="wv-card-top">
            <view class="wv-badges">
              <text v-if="sk.pinned" class="wv-pin-badge">📌 置顶</text>
              <text class="wv-cat-badge" :class="sk.group === 'big' ? 'is-big' : 'is-small'">
                {{ sk.group === 'big' ? '大作文 15分' : '小作文 10分' }}
              </text>
              <text class="wv-scene-badge">{{ sk.subLabel }}</text>
              <text class="wv-sm2-badge" :class="`is-${vault.statusOf(sk.id)}`">{{ sm2StatusLabel(sk.id) }}</text>
            </view>
            <view class="wv-skel-top-acts">
              <button
                class="wv-pin-btn"
                :class="{ 'is-on': sk.pinned }"
                @click="onToggleSkeletonPin(sk.id)"
              >{{ sk.pinned ? '取消置顶' : '置顶' }}</button>
              <button
                class="wv-star-btn"
                :class="{ 'is-on': sk.mustRecite }"
                @click="onToggleSkeletonStar(sk.id)"
              >{{ sk.mustRecite ? '★' : '☆' }}</button>
            </view>
          </view>

          <view class="wv-skel-title">{{ sk.title }}</view>
          <view v-if="sk.guideNote" class="wv-chinese">{{ sk.guideNote }}</view>

          <!-- 可替换槽位预览 / 原始骨架切换 -->
          <view v-if="previewOpenId === sk.id" class="wv-slot-sandbox">
            <view class="wv-sandbox-head">
              <text class="wv-sandbox-title">实战填槽预览（{{ extractSlotNames(sk.content).length }} 个可替换槽位）</text>
              <view class="wv-sandbox-acts">
                <button
                  v-if="sk.sampleSlots"
                  class="wv-mini-chip"
                  @click="fillSampleSlots(sk)"
                >填入示例主题</button>
                <button class="wv-mini-chip" @click="clearSandboxSlots(sk.id)">清空槽位</button>
              </view>
            </view>

            <view class="wv-sandbox-inputs">
              <view
                v-for="slotName in extractSlotNames(sk.content)"
                :key="slotName"
                class="wv-sandbox-field"
              >
                <text class="wv-sandbox-lbl">{{ slotName }}</text>
                <input
                  v-model="ensureSlotMap(sk.id)[slotName]"
                  class="wv-sandbox-inp"
                  :placeholder="sk.sampleSlots?.[slotName] || `输入 ${slotName}…`"
                />
              </view>
            </view>

            <view class="wv-sandbox-preview serif">
              <template v-for="(seg, idx) in filledPreviewOf(sk).segments" :key="idx">
                <text v-if="seg.type === 'filled'" class="wv-filled-token">{{ seg.text }}</text>
                <text v-else-if="seg.type === 'unfilled'" class="wv-slot-token">{{ seg.text }}</text>
                <text v-else>{{ seg.text }}</text>
              </template>
            </view>

            <button class="secondary-button wv-copy-filled" @click="copyFilledPreview(sk)">
              复制填槽成文
            </button>
          </view>

          <view v-else class="wv-skel-content serif">
            <template v-for="(seg, idx) in parseDisplaySegments(sk.content)" :key="idx">
              <text v-if="seg.type === 'slot'" class="wv-slot-token">{{ formatSlotBadge(seg.text) }}</text>
              <text v-else-if="seg.type === 'highlight'" class="wv-hl-token">{{ seg.text }}</text>
              <text v-else>{{ seg.text }}</text>
            </template>
          </view>

          <view class="wv-card-foot">
            <view class="wv-act-left">
              <button class="wv-act-btn is-primary" @click="trainSingleSkeleton(sk)">
                <AppIcon name="sparkles" :size="14" />
                <text>挖空默写</text>
              </button>
              <button
                v-if="extractSlotNames(sk.content).length > 0"
                class="wv-act-btn is-sandbox"
                :class="{ 'is-on': previewOpenId === sk.id }"
                @click="toggleSlotPreview(sk)"
              >
                <text>{{ previewOpenId === sk.id ? '收起填槽' : '实战填槽预览' }}</text>
              </button>
            </view>
            <view class="wv-act-right">
              <button class="wv-act-btn" @click="openEditSkeleton(sk)">编辑</button>
              <button class="wv-act-btn is-del" @click="askDeleteSkeleton(sk)">删除</button>
            </view>
          </view>
        </view>
      </view>

      <view v-else class="wv-empty glass-card">
        <text class="wv-empty-title">暂无匹配的考场骨架</text>
        <view class="wv-empty-acts">
          <button class="primary-button wv-empty-btn" @click="openNewSkeleton">+ 新建专属骨架</button>
          <button class="secondary-button wv-empty-btn" @click="restoreSeeds">补回内置骨架</button>
        </view>
      </view>
    </template>

    <!-- 挖空默写 + SM-2 弹窗 -->
    <WritingClozeTrainerModal
      :open="trainerOpen"
      :queue="trainerQueue"
      @close="trainerOpen = false"
    />

    <!-- 新增 / 编辑语料弹窗 -->
    <WritingQuickSaveModal
      :open="corpusModalOpen"
      :editing-id="editingCorpus?.id || ''"
      :initial-english="editingCorpus?.english || ''"
      :initial-chinese="editingCorpus?.chinese || ''"
      :initial-category="editingCorpus?.category || defaultNewCategory"
      :initial-stage="editingCorpus?.stage || 'opening'"
      :initial-scene-tag="editingCorpus?.sceneTag || ''"
      :initial-must-recite="editingCorpus?.mustRecite || false"
      source="custom"
      @close="corpusModalOpen = false"
      @saved="onCorpusSaved"
    />

    <!-- 新建 / 编辑考场骨架弹窗 -->
    <WritingSkeletonModal
      :open="skeletonModalOpen"
      :editing-item="editingSkeleton"
      @close="skeletonModalOpen = false"
      @saved="onSkeletonSaved"
    />

    <!-- 删除确认弹窗 -->
    <ConfirmDialog
      v-if="deleteConfirm"
      :model-value="true"
      :title="deleteConfirm.title"
      :content="deleteConfirm.content"
      confirm-text="确认删除"
      cancel-text="取消"
      :danger="true"
      @confirm="confirmDelete"
      @cancel="deleteConfirm = null"
    />
  </view>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import ConfirmDialog from '@/components/ConfirmDialog.vue';
import WritingClozeTrainerModal from '@/components/writing/WritingClozeTrainerModal.vue';
import WritingQuickSaveModal from '@/components/writing/WritingQuickSaveModal.vue';
import WritingSkeletonModal from '@/components/writing/WritingSkeletonModal.vue';
import { useSettingsStore } from '@/stores/settings';
import { useWritingVaultStore } from '@/stores/writingVault';
import { playTapFeedback } from '@/utils/feedback';
import {
  SMALL_WRITING_STAGE_MAP,
  WRITING_CATEGORY_MAP,
  WRITING_CATEGORY_META,
  extractSlotNames,
  fillTemplateSlots,
  isValidWritingCategory,
  parseDisplaySegments,
  stripClozeSyntax,
  type BigWritingCategory,
  type SmallWritingCategory,
  type WritingCorpusCategory,
  type WritingCorpusItem,
  type WritingRecallTarget,
  type WritingSkeletonItem
} from '@/utils/writingVault';

const vault = useWritingVaultStore();
const settings = useSettingsStore();

const activeSection = ref<'big' | 'small' | 'skeletons'>('big');
const bigCatFilter = ref<'all' | BigWritingCategory>('all');
const smallCatFilter = ref<'all' | SmallWritingCategory>('all');
const keyword = ref('');
const mustReciteOnly = ref(false);

const trainerOpen = ref(false);
const trainerQueue = ref<WritingRecallTarget[]>([]);

const corpusModalOpen = ref(false);
const editingCorpus = ref<WritingCorpusItem | null>(null);
const defaultNewCategory = ref<WritingCorpusCategory>('big_intro');

const skeletonModalOpen = ref(false);
const editingSkeleton = ref<WritingSkeletonItem | null>(null);

const previewOpenId = ref('');
const sandboxSlotMaps = reactive<Record<string, Record<string, string>>>({});

const deleteConfirm = ref<{
  title: string;
  content: string;
  onConfirm: () => void;
} | null>(null);

const bigCategories = WRITING_CATEGORY_META.filter((c) => c.group === 'big');
const smallCategories = WRITING_CATEGORY_META.filter((c) => c.group === 'small');

onMounted(() => {
  if (!vault.loaded) vault.init();
});

function formatSlotBadge(name: string): string {
  return `{{${name}}}`;
}

function categoryMeta(cat: WritingCorpusCategory) {
  return WRITING_CATEGORY_MAP[cat] ?? WRITING_CATEGORY_META[0];
}

function countByCategory(cat: WritingCorpusCategory): number {
  return vault.corpus.filter((item) => item.category === cat).length;
}

function sm2StatusLabel(id: string): string {
  const status = vault.statusOf(id);
  const card = vault.cardOf(id);
  if (status === 'new') return '新词条';
  if (status === 'due') return '待默写';
  if (status === 'mastered') return `已熟 · ${card?.interval || 1}天后`;
  return `巩固 · ${card?.interval || 1}天后`;
}

const filteredCorpus = computed<WritingCorpusItem[]>(() => {
  const group = activeSection.value === 'small' ? 'small' : 'big';
  const catFilter = group === 'big' ? bigCatFilter.value : smallCatFilter.value;
  const kw = keyword.value.trim().toLowerCase();

  return vault.corpus.filter((item) => {
    if (item.group !== group) return false;
    if (catFilter !== 'all' && item.category !== catFilter) return false;
    if (mustReciteOnly.value && !item.mustRecite) return false;
    if (kw) {
      const hay = `${item.english} ${item.chinese} ${item.sceneTag || ''} ${categoryMeta(item.category).label}`.toLowerCase();
      if (!hay.includes(kw)) return false;
    }
    return true;
  });
});

const filteredSkeletons = computed<WritingSkeletonItem[]>(() => {
  const kw = keyword.value.trim().toLowerCase();
  return vault.sortedSkeletons.filter((sk) => {
    if (mustReciteOnly.value && !sk.mustRecite) return false;
    if (kw) {
      const hay = `${sk.title} ${sk.subLabel} ${sk.content} ${sk.guideNote}`.toLowerCase();
      if (!hay.includes(kw)) return false;
    }
    return true;
  });
});

function pickSection(sec: 'big' | 'small' | 'skeletons') {
  activeSection.value = sec;
  if (settings.haptic) void playTapFeedback();
}

function toggleMustReciteOnly() {
  mustReciteOnly.value = !mustReciteOnly.value;
  if (settings.haptic) void playTapFeedback();
}

function toCorpusRecallTarget(item: WritingCorpusItem): WritingRecallTarget {
  const meta = categoryMeta(item.category);
  const stageText = item.stage ? ` · ${SMALL_WRITING_STAGE_MAP[item.stage].shortLabel}` : '';
  return {
    id: item.id,
    kind: 'corpus',
    title: `${meta.label}${stageText}`,
    subtitle: item.sceneTag || meta.tagLabel,
    text: item.english,
    chineseHint: item.chinese,
    mustRecite: item.mustRecite
  };
}

function toSkeletonRecallTarget(sk: WritingSkeletonItem): WritingRecallTarget {
  return {
    id: sk.id,
    kind: 'skeleton',
    title: sk.title,
    subtitle: `考场骨架 · ${sk.subLabel}`,
    text: sk.content,
    chineseHint: sk.guideNote,
    mustRecite: sk.mustRecite || sk.pinned
  };
}

function startTodayDrill() {
  if (settings.haptic) void playTapFeedback();
  const due = vault.dueQueue;
  if (due.length > 0) {
    trainerQueue.value = due.slice(0, 15);
    trainerOpen.value = true;
    return;
  }
  const fallback: WritingRecallTarget[] = [
    ...vault.corpus.filter((c) => c.mustRecite).map(toCorpusRecallTarget),
    ...vault.sortedSkeletons.filter((s) => s.mustRecite || s.pinned).map(toSkeletonRecallTarget)
  ];
  const finalQueue = fallback.length > 0
    ? fallback
    : [
      ...vault.corpus.slice(0, 10).map(toCorpusRecallTarget),
      ...vault.sortedSkeletons.slice(0, 3).map(toSkeletonRecallTarget)
    ];
  if (finalQueue.length === 0) {
    uni.showToast({ title: '语料库为空，请先录入或补回内置种子', icon: 'none' });
    return;
  }
  trainerQueue.value = finalQueue;
  trainerOpen.value = true;
}

function trainSingleCorpus(item: WritingCorpusItem) {
  if (settings.haptic) void playTapFeedback();
  trainerQueue.value = [toCorpusRecallTarget(item)];
  trainerOpen.value = true;
}

function trainSingleSkeleton(sk: WritingSkeletonItem) {
  if (settings.haptic) void playTapFeedback();
  trainerQueue.value = [toSkeletonRecallTarget(sk)];
  trainerOpen.value = true;
}

function openNewCorpus(presetCategory?: WritingCorpusCategory) {
  if (settings.haptic) void playTapFeedback();
  editingCorpus.value = null;
  defaultNewCategory.value = isValidWritingCategory(presetCategory)
    ? presetCategory
    : (activeSection.value === 'small' ? 'small_suggestion' : 'big_intro');
  corpusModalOpen.value = true;
}

function openEditCorpus(item: WritingCorpusItem) {
  if (settings.haptic) void playTapFeedback();
  editingCorpus.value = item;
  corpusModalOpen.value = true;
}

function onCorpusSaved() {
  uni.showToast({ title: editingCorpus.value ? '语料修改已保存' : '已存入写作语料库并加入 SM-2', icon: 'success', duration: 1400 });
}

function askDeleteCorpus(item: WritingCorpusItem) {
  deleteConfirm.value = {
    title: '删除该条写作语料？',
    content: '删除后该语料及其默写记录将移除（内置种子可随时通过「补回内置种子」恢复）。',
    onConfirm: () => {
      vault.deleteCorpusItem(item.id);
      uni.showToast({ title: '已删除语料', icon: 'none' });
    }
  };
}

function onToggleCorpusStar(id: string) {
  if (settings.haptic) void playTapFeedback();
  const starred = vault.toggleCorpusMustRecite(id);
  uni.showToast({ title: starred ? '已标记为考前必背' : '已取消必背标记', icon: 'none', duration: 1000 });
}

function openNewSkeleton() {
  if (settings.haptic) void playTapFeedback();
  editingSkeleton.value = null;
  skeletonModalOpen.value = true;
}

function openEditSkeleton(sk: WritingSkeletonItem) {
  if (settings.haptic) void playTapFeedback();
  editingSkeleton.value = sk;
  skeletonModalOpen.value = true;
}

function onSkeletonSaved() {
  uni.showToast({ title: editingSkeleton.value ? '考场骨架已更新' : '专属考场骨架已保存', icon: 'success', duration: 1400 });
}

function askDeleteSkeleton(sk: WritingSkeletonItem) {
  deleteConfirm.value = {
    title: '删除该套考场骨架？',
    content: `确定删除《${sk.title}》吗？`,
    onConfirm: () => {
      vault.deleteSkeletonItem(sk.id);
      if (previewOpenId.value === sk.id) previewOpenId.value = '';
      uni.showToast({ title: '已删除考场骨架', icon: 'none' });
    }
  };
}

function onToggleSkeletonPin(id: string) {
  if (settings.haptic) void playTapFeedback();
  vault.toggleSkeletonPin(id);
}

function onToggleSkeletonStar(id: string) {
  if (settings.haptic) void playTapFeedback();
  vault.toggleSkeletonMustRecite(id);
}

function ensureSlotMap(skeletonId: string): Record<string, string> {
  if (!sandboxSlotMaps[skeletonId]) {
    sandboxSlotMaps[skeletonId] = {};
  }
  return sandboxSlotMaps[skeletonId];
}

function toggleSlotPreview(sk: WritingSkeletonItem) {
  if (settings.haptic) void playTapFeedback();
  if (previewOpenId.value === sk.id) {
    previewOpenId.value = '';
    return;
  }
  previewOpenId.value = sk.id;
  const map = ensureSlotMap(sk.id);
  // 首次打开若有预置示例值，自动预填方便一眼看清成文效果
  if (Object.keys(map).length === 0 && sk.sampleSlots) {
    Object.assign(map, sk.sampleSlots);
  }
}

function fillSampleSlots(sk: WritingSkeletonItem) {
  if (!sk.sampleSlots) return;
  const map = ensureSlotMap(sk.id);
  Object.assign(map, sk.sampleSlots);
}

function clearSandboxSlots(skId: string) {
  sandboxSlotMaps[skId] = {};
}

function filledPreviewOf(sk: WritingSkeletonItem) {
  return fillTemplateSlots(sk.content, ensureSlotMap(sk.id));
}

function copyFilledPreview(sk: WritingSkeletonItem) {
  const plain = filledPreviewOf(sk).plainText;
  uni.setClipboardData({
    data: plain,
    success: () => uni.showToast({ title: '已复制实战填槽成文', icon: 'success', duration: 1300 })
  });
}

function copyPlain(raw: string) {
  uni.setClipboardData({
    data: stripClozeSyntax(raw),
    success: () => uni.showToast({ title: '已复制英文表达', icon: 'none', duration: 1100 })
  });
}

function restoreSeeds() {
  const res = vault.restoreMissingBuiltinSeeds();
  const total = res.corpusAdded + res.skeletonsAdded;
  uni.showToast({
    title: total > 0 ? `已补回 ${res.corpusAdded} 条语料与 ${res.skeletonsAdded} 套骨架` : '所有内置种子均已存在',
    icon: 'none',
    duration: 1500
  });
}

function confirmDelete() {
  const current = deleteConfirm.value;
  deleteConfirm.value = null;
  current?.onConfirm();
}
</script>

<style scoped>
.writing-vault {
  display: flex;
  flex-direction: column;
  gap: 16rpx;
}

/* ① 顶部精简看板 */
.wv-board {
  padding: 22rpx 24rpx;
  border-color: rgba(var(--accent-rgb), 0.34);
  background: linear-gradient(140deg, rgba(var(--accent-rgb), 0.16), rgba(var(--accent-3-rgb), 0.10) 56%, var(--surface) 86%);
  display: flex;
  flex-direction: column;
  gap: 16rpx;
}
.wv-board-stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10rpx;
}
.wv-stat {
  padding: 12rpx 8rpx;
  border-radius: 16rpx;
  background: var(--surface-soft);
  border: 1rpx solid var(--line);
  text-align: center;
  display: flex;
  flex-direction: column;
  gap: 4rpx;
}
.wv-stat-num { font-size: 36rpx; font-weight: 780; color: var(--text); font-variant-numeric: tabular-nums; }
.wv-stat.is-due .wv-stat-num { color: var(--accent-ink); }
.wv-stat.is-star .wv-stat-num { color: #d97706; }
.wv-stat-lbl { font-size: 19rpx; color: var(--text-secondary); }

.wv-board-actions { display: flex; gap: 12rpx; }
.wv-drill-cta { flex: 1; margin: 0; min-height: 78rpx; font-size: 23rpx; }
.wv-add-cta { flex: 0 0 auto; margin: 0; min-height: 78rpx; padding: 0 22rpx; font-size: 22rpx; }

/* ② 三大核心子区切换条 */
.wv-subtabs {
  padding: 8rpx;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8rpx;
  border-radius: 22rpx;
}
.wv-subtab {
  margin: 0;
  min-height: 64rpx;
  padding: 0 8rpx;
  border-radius: 16rpx;
  border: 0;
  background: transparent;
  color: var(--text-secondary);
  font-size: 22rpx;
  font-weight: 720;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6rpx;
}
.wv-subtab::after { border: 0; }
.wv-subtab.is-active {
  background: var(--accent-gradient);
  color: var(--accent-contrast);
  box-shadow: 0 6rpx 14rpx -6rpx var(--glow);
}
.wv-subtab-cnt { font-size: 19rpx; opacity: .88; }

/* ③ 搜索与必背筛选 */
.wv-toolbar { display: flex; align-items: center; gap: 10rpx; }
.wv-search-box {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  height: 66rpx;
  padding: 0 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
}
.wv-search-input { flex: 1; min-width: 0; font-size: 22rpx; color: var(--text); }
.wv-search-clear {
  margin: 0;
  padding: 0;
  width: 40rpx;
  height: 40rpx;
  border: 0;
  background: transparent;
  color: var(--text-secondary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.wv-search-clear::after { border: 0; }

.wv-must-pill {
  flex: 0 0 auto;
  margin: 0;
  height: 66rpx;
  padding: 0 20rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text-secondary);
  font-size: 21rpx;
  font-weight: 720;
}
.wv-must-pill::after { border: 0; }
.wv-must-pill.is-on {
  border-color: rgba(245, 158, 11, 0.54);
  background: rgba(245, 158, 11, 0.16);
  color: #b45309;
}

/* 分类筛选横条 */
.wv-cat-row { display: flex; gap: 8rpx; overflow-x: auto; padding-bottom: 2rpx; }
.wv-cat-chip {
  flex: 0 0 auto;
  margin: 0;
  padding: 8rpx 18rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text-secondary);
  font-size: 20rpx;
  font-weight: 700;
  white-space: nowrap;
}
.wv-cat-chip::after { border: 0; }
.wv-cat-chip.is-on {
  border-color: var(--accent);
  background: rgba(var(--accent-rgb), 0.16);
  color: var(--accent-ink);
}

/* 语料与骨架列表 */
.wv-list { display: flex; flex-direction: column; gap: 14rpx; }
.wv-card { padding: 22rpx; display: flex; flex-direction: column; gap: 12rpx; }
.wv-card.is-must { border-color: rgba(245, 158, 11, 0.36); }
.wv-card.is-pinned { border-color: rgba(var(--accent-rgb), 0.44); }

.wv-card-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 10rpx; }
.wv-badges { display: flex; flex-wrap: wrap; gap: 8rpx; flex: 1; min-width: 0; }
.wv-cat-badge { padding: 3rpx 12rpx; border-radius: 999rpx; font-size: 18rpx; font-weight: 740; }
.wv-cat-badge.is-big { background: rgba(59, 130, 246, 0.15); color: #2563eb; }
.wv-cat-badge.is-small { background: rgba(16, 185, 129, 0.15); color: #047857; }
.wv-stage-badge { padding: 3rpx 11rpx; border-radius: 999rpx; background: rgba(168, 85, 247, 0.14); color: #7c3aed; font-size: 18rpx; font-weight: 720; }
.wv-scene-badge { padding: 3rpx 11rpx; border-radius: 999rpx; background: var(--surface-soft); border: 1rpx solid var(--line); color: var(--text-secondary); font-size: 18rpx; font-weight: 660; }
.wv-pin-badge { padding: 3rpx 11rpx; border-radius: 999rpx; background: rgba(var(--accent-rgb), 0.16); color: var(--accent-ink); font-size: 18rpx; font-weight: 740; }
.wv-sm2-badge { padding: 3rpx 11rpx; border-radius: 999rpx; font-size: 18rpx; font-weight: 720; }
.wv-sm2-badge.is-new { background: rgba(14, 165, 233, 0.14); color: #0284c7; }
.wv-sm2-badge.is-due { background: rgba(245, 158, 11, 0.16); color: #b45309; }
.wv-sm2-badge.is-learning { background: rgba(var(--accent-rgb), 0.14); color: var(--accent-ink); }
.wv-sm2-badge.is-mastered { background: rgba(16, 185, 129, 0.15); color: #047857; }

.wv-star-btn {
  margin: 0;
  width: 52rpx;
  height: 52rpx;
  border-radius: 14rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 26rpx;
  line-height: 50rpx;
  text-align: center;
  padding: 0;
}
.wv-star-btn::after { border: 0; }
.wv-star-btn.is-on {
  border-color: rgba(245, 158, 11, 0.50);
  background: rgba(245, 158, 11, 0.18);
  color: #d97706;
}

.wv-english, .wv-skel-content {
  font-size: 25rpx;
  line-height: 1.75;
  color: var(--text);
  white-space: pre-wrap;
}
.wv-hl-token {
  padding: 2rpx 8rpx;
  border-radius: 8rpx;
  background: rgba(var(--accent-rgb), 0.15);
  color: var(--accent-ink);
  font-weight: 700;
}
.wv-slot-token {
  display: inline;
  padding: 2rpx 10rpx;
  margin: 0 3rpx;
  border-radius: 10rpx;
  background: rgba(14, 165, 233, 0.15);
  color: #0284c7;
  font-family: sans-serif;
  font-size: 20rpx;
  font-weight: 720;
}
.wv-filled-token {
  padding: 2rpx 8rpx;
  border-radius: 8rpx;
  background: rgba(16, 185, 129, 0.18);
  color: #047857;
  font-weight: 740;
}
.wv-chinese { font-size: 21rpx; line-height: 1.52; color: var(--text-secondary); }

.wv-card-foot { display: flex; align-items: center; justify-content: space-between; gap: 10rpx; flex-wrap: wrap; padding-top: 6rpx; border-top: 1rpx solid var(--line); }
.wv-act-left, .wv-act-right { display: flex; align-items: center; gap: 8rpx; flex-wrap: wrap; }
.wv-act-btn {
  margin: 0;
  padding: 7rpx 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 20rpx;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  gap: 6rpx;
}
.wv-act-btn::after { border: 0; }
.wv-act-btn.is-primary {
  background: var(--accent-gradient);
  border-color: transparent;
  color: var(--accent-contrast);
}
.wv-act-btn.is-sandbox.is-on {
  border-color: rgba(14, 165, 233, 0.50);
  background: rgba(14, 165, 233, 0.15);
  color: #0284c7;
}
.wv-act-btn.is-del { color: var(--danger); }

/* 骨架专属样式 */
.wv-skel-bar { display: flex; }
.wv-new-skel-btn { width: 100%; margin: 0; min-height: 76rpx; font-size: 23rpx; }
.wv-skel-top-acts { display: flex; align-items: center; gap: 8rpx; flex: 0 0 auto; }
.wv-pin-btn {
  margin: 0;
  padding: 0 14rpx;
  height: 52rpx;
  border-radius: 14rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 19rpx;
  font-weight: 700;
}
.wv-pin-btn::after { border: 0; }
.wv-pin-btn.is-on { border-color: var(--accent); color: var(--accent-ink); background: rgba(var(--accent-rgb), 0.14); }
.wv-skel-title { font-size: 29rpx; font-weight: 760; color: var(--text); }

/* 实战填槽预览沙盒 */
.wv-slot-sandbox {
  padding: 18rpx;
  border-radius: 18rpx;
  background: var(--surface-soft);
  border: 1rpx solid rgba(14, 165, 233, 0.34);
  display: flex;
  flex-direction: column;
  gap: 12rpx;
}
.wv-sandbox-head { display: flex; align-items: center; justify-content: space-between; gap: 10rpx; flex-wrap: wrap; }
.wv-sandbox-title { font-size: 21rpx; font-weight: 760; color: #0284c7; }
.wv-sandbox-acts { display: flex; gap: 8rpx; }
.wv-mini-chip {
  margin: 0;
  padding: 4rpx 14rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text);
  font-size: 18rpx;
  font-weight: 700;
}
.wv-mini-chip::after { border: 0; }

.wv-sandbox-inputs {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10rpx;
}
.wv-sandbox-field { display: flex; flex-direction: column; gap: 4rpx; }
.wv-sandbox-lbl { font-size: 18rpx; font-weight: 700; color: var(--text-secondary); }
.wv-sandbox-inp {
  height: 58rpx;
  padding: 0 12rpx;
  border-radius: 12rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text);
  font-size: 20rpx;
}
.wv-sandbox-preview {
  padding: 16rpx;
  border-radius: 14rpx;
  background: var(--surface);
  border: 1rpx solid var(--line);
  font-size: 24rpx;
  line-height: 1.75;
  color: var(--text);
  white-space: pre-wrap;
}
.wv-copy-filled { margin: 0; min-height: 68rpx; font-size: 22rpx; }

/* 空态 */
.wv-empty { padding: 48rpx 28rpx; text-align: center; display: flex; flex-direction: column; align-items: center; gap: 16rpx; }
.wv-empty-title { font-size: 25rpx; font-weight: 720; color: var(--text); }
.wv-empty-acts { display: flex; gap: 12rpx; flex-wrap: wrap; justify-content: center; }
.wv-empty-btn { margin: 0; min-height: 70rpx; padding: 0 24rpx; font-size: 22rpx; }
</style>

<style>
html[data-theme="dark"] .writing-vault .wv-cat-badge.is-big,
html.has-photo.photo-dark .writing-vault .wv-cat-badge.is-big { color: #93c5fd; background: rgba(59, 130, 246, 0.24); }
html[data-theme="dark"] .writing-vault .wv-cat-badge.is-small,
html.has-photo.photo-dark .writing-vault .wv-cat-badge.is-small,
html[data-theme="dark"] .writing-vault .wv-sm2-badge.is-mastered,
html.has-photo.photo-dark .writing-vault .wv-sm2-badge.is-mastered,
html[data-theme="dark"] .writing-vault .wv-filled-token,
html.has-photo.photo-dark .writing-vault .wv-filled-token { color: #6ee7b7; background: rgba(16, 185, 129, 0.24); }
html[data-theme="dark"] .writing-vault .wv-stage-badge,
html.has-photo.photo-dark .writing-vault .wv-stage-badge { color: #d8b4fe; background: rgba(168, 85, 247, 0.24); }
html[data-theme="dark"] .writing-vault .wv-slot-token,
html.has-photo.photo-dark .writing-vault .wv-slot-token,
html[data-theme="dark"] .writing-vault .wv-sm2-badge.is-new,
html.has-photo.photo-dark .writing-vault .wv-sm2-badge.is-new,
html[data-theme="dark"] .writing-vault .wv-sandbox-title,
html.has-photo.photo-dark .writing-vault .wv-sandbox-title { color: #7dd3fc; }
html[data-theme="dark"] .writing-vault .wv-sm2-badge.is-due,
html.has-photo.photo-dark .writing-vault .wv-sm2-badge.is-due,
html[data-theme="dark"] .writing-vault .wv-must-pill.is-on,
html.has-photo.photo-dark .writing-vault .wv-must-pill.is-on,
html[data-theme="dark"] .writing-vault .wv-star-btn.is-on,
html.has-photo.photo-dark .writing-vault .wv-star-btn.is-on { color: #fde68a; }
html.glass-off .writing-vault .wv-board,
html.glass-off .writing-vault .wv-subtabs,
html.glass-off .writing-vault .wv-card { background: var(--surface-strong); }
</style>
