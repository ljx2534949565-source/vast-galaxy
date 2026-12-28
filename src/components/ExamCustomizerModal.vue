<template>
  <view v-if="visible" class="exam-customizer-mask" data-no-bounce @click="close">
    <view
      class="exam-customizer-card glass-card"
      role="dialog"
      aria-modal="true"
      aria-label="英语二阅读自定义出题面板"
      @click.stop
    >
      <view class="ecm-glow-bar" aria-hidden="true" />

      <!-- 顶栏 -->
      <view class="ecm-head">
        <view class="ecm-head-meta">
          <view class="ecm-title-row">
            <view class="ecm-head-icon">
              <AppIcon name="sparkles" :size="16" />
            </view>
            <text class="ecm-title">{{ modalTitle }}</text>
          </view>
          <text class="ecm-subtitle">{{ modalSubtitle }}</text>
        </view>
        <button class="ecm-close-btn" aria-label="关闭自定义出题面板" @click="close">
          <AppIcon name="close" :size="18" />
        </button>
      </view>

      <!-- 主滚动表单 -->
      <view class="ecm-scroll">
        <!-- 顶部快捷栏：随机摇梗 / 沿用上次秒开 / 剧本预设 -->
        <view class="ecm-quick-box">
          <view class="ecm-quick-actions">
            <button
              class="ecm-quick-btn is-dice"
              :disabled="generating"
              @click="onRandomScenario"
            >
              <text class="ecm-quick-btn-text">🎲 随机摇梗</text>
            </button>
            <button
              class="ecm-quick-btn is-bolt"
              :disabled="generating || !exam.lastCustomConfig"
              @click="onQuickLast"
            >
              <text class="ecm-quick-btn-text">⚡ 沿用上次秒开</text>
            </button>
          </view>

          <view class="ecm-preset-row">
            <text class="ecm-preset-label">常用预设</text>
            <button
              class="ecm-preset-add"
              @click="showSavePreset = !showSavePreset"
            >
              <AppIcon name="plus" :size="12" />
              <text>{{ showSavePreset ? '收起' : '存为预设' }}</text>
            </button>
          </view>

          <view v-if="showSavePreset" class="ecm-inline-editor">
            <input
              v-model="presetNameDraft"
              class="ecm-input ecm-inline-input"
              maxlength="24"
              placeholder="输入预设名称（如：赛博政策评论）"
              aria-label="预设名称"
            />
            <button class="ecm-inline-save" @click="onSavePreset">保存</button>
          </view>

          <view v-if="exam.presets.length > 0" class="ecm-preset-list">
            <view
              v-for="preset in exam.presets"
              :key="preset.id"
              class="ecm-preset-chip"
            >
              <button
                class="ecm-preset-apply"
                @click="applyPreset(preset)"
              >{{ preset.name }}</button>
              <button
                class="ecm-preset-del"
                :aria-label="`删除预设 ${preset.name}`"
                @click.stop="onDeletePreset(preset)"
              >
                <AppIcon name="close" :size="11" />
              </button>
            </view>
          </view>
          <text v-else class="ecm-preset-empty">暂无保存的预设，配好一套题材后点「存为预设」可随时复用。</text>
        </view>

        <!-- 完形空数 / 新题型子类型 / 写作题型专属切换 -->
        <view v-if="activeExamType === 'cloze'" class="ecm-section">
          <text class="ecm-label">完形空数</text>
          <view class="ecm-pills">
            <button
              class="ecm-pill"
              :class="{ on: (form.clozeBlankCount ?? 10) === 10 }"
              @click="form.clozeBlankCount = 10"
            >10 空速刷（每空 1 分）</button>
            <button
              class="ecm-pill"
              :class="{ on: form.clozeBlankCount === 20 }"
              @click="form.clozeBlankCount = 20"
            >20 空全真（每空 0.5 分）</button>
          </view>
        </view>
        <view v-else-if="activeExamType === 'new_type'" class="ecm-section">
          <text class="ecm-label">新题型子类型</text>
          <view class="ecm-pills">
            <button
              class="ecm-pill"
              :class="{ on: (form.newTypeSubtype ?? 'headings') === 'headings' }"
              @click="form.newTypeSubtype = 'headings'"
            >小标题对应（段落配标题）</button>
            <button
              class="ecm-pill"
              :class="{ on: form.newTypeSubtype === 'matching' }"
              @click="form.newTypeSubtype = 'matching'"
            >多项对应（人物配观点）</button>
          </view>
        </view>
        <view v-else-if="activeExamType === 'writing'" class="ecm-section">
          <text class="ecm-label">写作题型</text>
          <view class="ecm-pills">
            <button
              class="ecm-pill"
              :class="{ on: (form.writingPart ?? 'big') === 'small' }"
              @click="form.writingPart = 'small'"
            >小作文 Part A（应用文 · 10 分）</button>
            <button
              class="ecm-pill"
              :class="{ on: (form.writingPart ?? 'big') === 'big' }"
              @click="form.writingPart = 'big'"
            >大作文 Part B（图表作文 · 15 分）</button>
          </view>

          <template v-if="(form.writingPart ?? 'big') === 'small'">
            <text class="ecm-label ecm-label-gap">应用文体裁</text>
            <view class="ecm-pills">
              <button
                v-for="opt in writingGenreOptions"
                :key="opt"
                class="ecm-pill"
                :class="{ on: (form.writingGenre || writingGenreOptions[0]) === opt }"
                @click="form.writingGenre = opt"
              >{{ opt }}</button>
            </view>
          </template>
          <template v-else>
            <text class="ecm-label ecm-label-gap">图表类型（原生 SVG / 表格）</text>
            <view class="ecm-pills">
              <button
                v-for="opt in writingChartOptions"
                :key="opt.id"
                class="ecm-pill"
                :class="{ on: (form.chartType ?? 'bar') === opt.id }"
                @click="form.chartType = opt.id"
              >{{ opt.label }}</button>
            </view>
          </template>
        </view>

        <!-- 风格 & 题材 -->
        <view class="ecm-section">
          <text class="ecm-label">文风基调</text>
          <view class="ecm-pills">
            <button
              v-for="opt in styleOptions"
              :key="opt"
              class="ecm-pill"
              :class="{ on: form.style === opt }"
              @click="form.style = opt"
            >{{ opt }}</button>
          </view>
          <input
            v-model="form.style"
            class="ecm-input"
            maxlength="40"
            placeholder="也可自定义文风，例如：冷峻社论 / 科技杂志特稿"
            aria-label="文风基调"
          />
        </view>

        <view class="ecm-section">
          <text class="ecm-label">题材领域</text>
          <view class="ecm-pills">
            <button
              v-for="opt in topicOptions"
              :key="opt"
              class="ecm-pill"
              :class="{ on: form.topic === opt }"
              @click="form.topic = opt"
            >{{ opt }}</button>
          </view>
          <input
            v-model="form.topic"
            class="ecm-input"
            maxlength="40"
            placeholder="也可自定义题材，例如：航天商业 / 文化遗产保护"
            aria-label="题材领域"
          />
        </view>

        <!-- 世界观 / 主角 / 情节梗概 -->
        <view class="ecm-section">
          <text class="ecm-label">背景 / 世界观（选填）</text>
          <input
            v-model="form.worldview"
            class="ecm-input"
            maxlength="120"
            placeholder="例如：近未来城市算法审计 / 传统博物馆数字化转型"
            aria-label="世界观"
          />

          <text class="ecm-label ecm-label-gap">主角 / 切入对象（选填）</text>
          <input
            v-model="form.protagonist"
            class="ecm-input"
            maxlength="60"
            placeholder="例如：公共政策研究员林然 / 策展人周明"
            aria-label="主角"
          />

          <text class="ecm-label ecm-label-gap">核心冲突 / 情节梗概（选填）</text>
          <textarea
            v-model="form.plot"
            class="ecm-textarea"
            maxlength="180"
            placeholder="简要写出你想讨论的核心矛盾或反转事件（最多 180 字）"
            aria-label="情节梗概"
          />
        </view>

        <!-- 错词埋入开关 -->
        <view class="ecm-switch-row" @click="form.embedMistakes = !form.embedMistakes">
          <view class="ecm-switch-copy">
            <text class="ecm-switch-title">择优融入我的错词 / 宿敌 / 熟词僻义</text>
            <text class="ecm-switch-sub">语义优先，仅挑选 2–4 个与题材天然契合的词融入，绝不生硬硬塞</text>
          </view>
          <view class="ecm-toggle" :class="{ on: form.embedMistakes }" role="switch" :aria-checked="form.embedMistakes">
            <view class="ecm-toggle-thumb" />
          </view>
        </view>

        <!-- 角色设定卡区（LoreCard 常驻显眼入口） -->
        <view class="ecm-lore-box">
          <view class="ecm-lore-head">
            <view class="ecm-lore-title-group">
              <text class="ecm-label">角色设定卡</text>
              <text class="ecm-lore-count-badge">{{ exam.loreCards.length }}</text>
            </view>
            <view class="ecm-lore-head-btns">
              <button
                class="ecm-lore-expand-btn is-create"
                @click="onToggleCreateLore"
              >
                <AppIcon name="plus" :size="12" />
                <text>{{ loreFormOpen && !editingLoreId ? '收起新建' : '新建' }}</text>
              </button>
              <button
                class="ecm-lore-expand-btn"
                @click="loreExpanded = !loreExpanded"
              >
                <text>{{ loreExpanded ? '收起列表' : `展开全部 (${exam.loreCards.length})` }}</text>
              </button>
            </view>
          </view>

          <!-- 命中 / 联网查设状态条 -->
          <view class="ecm-lore-status" :class="`is-${loreStatus.kind}`">
            <text class="ecm-lore-status-tag">{{ loreStatus.tag }}</text>
            <text class="ecm-lore-status-text">{{ loreStatus.text }}</text>
          </view>

          <view v-if="matchedLore" class="ecm-lore-hit">
            <view class="ecm-lore-hit-head">
              <text class="ecm-lore-hit-key">已命中：{{ matchedLore.keyword }}</text>
              <text class="ecm-lore-source" :class="matchedLore.source === 'web' ? 'is-web' : 'is-manual'">
                {{ matchedLore.source === 'web' ? '🌐 联网查设' : '✏️ 手动创建' }}
              </text>
            </view>
            <text class="ecm-lore-hit-sum">{{ matchedLore.summary }}</text>
          </view>

          <!-- 新建 / 编辑设定卡表单 -->
          <view v-if="loreFormOpen" class="ecm-lore-form">
            <input
              v-model="loreKeywordDraft"
              class="ecm-input"
              maxlength="40"
              placeholder="关键词（如角色名、乐队或世界观名称）"
              aria-label="设定卡关键词"
            />
            <textarea
              v-model="loreSummaryDraft"
              class="ecm-textarea ecm-lore-textarea"
              maxlength="280"
              placeholder="简短背景设定（供命题时保持事实与气质一致）"
              aria-label="设定卡摘要"
            />
            <view class="ecm-lore-form-btns">
              <button
                class="ecm-lore-mini-btn"
                @click="closeLoreForm"
              >取消</button>
              <button
                class="ecm-lore-mini-btn is-primary"
                :disabled="!loreKeywordDraft.trim() || !loreSummaryDraft.trim()"
                @click="saveLoreCard"
              >{{ editingLoreId ? '保存修改' : '保存设定卡' }}</button>
            </view>
          </view>

          <!-- 本地设定卡列表（常驻可见，支持一键选用/编辑/删除） -->
          <view v-if="loreExpanded" class="ecm-lore-manager">
            <view v-if="exam.loreCards.length > 0" class="ecm-lore-list">
              <view
                v-for="card in exam.loreCards"
                :key="card.id"
                class="ecm-lore-item"
                :class="{ 'is-matched': matchedLore?.id === card.id }"
              >
                <view class="ecm-lore-item-main">
                  <view class="ecm-lore-item-head">
                    <text class="ecm-lore-item-key">{{ card.keyword }}</text>
                    <text class="ecm-lore-source" :class="card.source === 'web' ? 'is-web' : 'is-manual'">
                      {{ card.source === 'web' ? '🌐 联网' : '✏️ 手动' }}
                    </text>
                  </view>
                  <text class="ecm-lore-item-sum">{{ card.summary }}</text>
                </view>
                <view class="ecm-lore-item-actions">
                  <button
                    class="ecm-lore-use-btn"
                    :class="{ 'is-active': matchedLore?.id === card.id }"
                    @click="useLoreCard(card)"
                  >{{ matchedLore?.id === card.id ? '已选用' : '选用' }}</button>
                  <button
                    class="ecm-lore-icon-btn"
                    :aria-label="`编辑设定卡 ${card.keyword}`"
                    @click="editLoreCard(card)"
                  >
                    <AppIcon name="pen" :size="13" />
                  </button>
                  <button
                    class="ecm-lore-icon-btn is-danger"
                    :aria-label="`删除设定卡 ${card.keyword}`"
                    @click="deleteLoreCard(card)"
                  >
                    <AppIcon name="trash" :size="13" />
                  </button>
                </view>
              </view>
            </view>
            <text v-else class="ecm-preset-empty">还没有本地设定卡。点击右上角「+ 新建」，或在联网查设开启时自动收录。</text>
          </view>
        </view>
      </view>

      <!-- 底部主按钮 -->
      <view class="ecm-actions">
        <button class="ecm-btn is-secondary" :disabled="generating" @click="close">
          <text class="ecm-btn-text">取消</text>
        </button>
        <button class="ecm-btn is-primary" :disabled="generating" @click="onSubmitGenerate">
          <AppIcon name="sparkles" :size="16" />
          <text class="ecm-btn-text">{{ generating ? '后台命题中…' : submitBtnText }}</text>
        </button>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import { useExamStore } from '@/stores/exam';
import { useLabStore } from '@/stores/lab';
import { useSettingsStore } from '@/stores/settings';
import {
  DEFAULT_EXAM_CUSTOM_CONFIG,
  findLoreCardByKeyword,
  pickNextRandomScenario,
  RANDOM_SCENARIO_SEEDS,
  STYLE_OPTIONS,
  TOPIC_OPTIONS,
  WRITING_CHART_OPTIONS,
  WRITING_GENRE_OPTIONS,
  type ExamCustomConfig,
  type ExamPreset,
  type ExamTypeId,
  type LoreCard
} from '@/utils/examStudio';
import { canUseWebSearch } from '@/utils/webSearch';

// 模块级洗牌历史：一轮遍历所有随机种子绝不重复，弹窗开关后仍连续防撞车
const recentScenarioKeys: string[] = [];

const props = defineProps<{
  visible: boolean;
  initialConfig?: ExamCustomConfig;
  generating?: boolean;
  examType?: ExamTypeId;
}>();

const activeExamType = computed<ExamTypeId>(() => props.examType || 'reading_part_a');
const modalTitle = computed(() => {
  if (activeExamType.value === 'cloze') return '自定义完形命题';
  if (activeExamType.value === 'new_type') return '自定义新题型命题';
  if (activeExamType.value === 'translation') return '自定义英译汉命题';
  if (activeExamType.value === 'writing') return '自定义写作命题';
  return '自定义阅读命题';
});
const modalSubtitle = computed(() => {
  if (activeExamType.value === 'cloze') return '英语知识运用 · 默认 10 空速刷 / 可选 20 空全真 · 10 分';
  if (activeExamType.value === 'new_type') return 'Part B 7选5 匹配 · 小标题对应 / 多项对应 · 10 分';
  if (activeExamType.value === 'translation') return 'Part C 外刊段落汉译 · 约 150 词 · 15 分 · 支持手写拍照精批';
  if (activeExamType.value === 'writing') {
    return (form.writingPart ?? 'big') === 'small'
      ? 'Part A 应用文小作文 · 100–120 词 · 10 分 · 已背词库升级精批'
      : 'Part B 图表大作文 · 150–200 词 · 15 分 · 原生 SVG 图表 + 精批';
  }
  return '趣味为壳，英语二学术评述为骨 · 350–420 词 · 5 题';
});
const submitBtnText = computed(() => {
  if (activeExamType.value === 'cloze') return '后台生成完形填空';
  if (activeExamType.value === 'new_type') return '后台生成阅读新题型';
  if (activeExamType.value === 'translation') return '后台生成英译汉段落';
  if (activeExamType.value === 'writing') {
    return (form.writingPart ?? 'big') === 'small' ? '后台生成小作文题目' : '后台生成图表大作文';
  }
  return '开始生成英语二阅读';
});

const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'generate', config: ExamCustomConfig): void;
}>();

const exam = useExamStore();
const lab = useLabStore();
const settings = useSettingsStore();

const styleOptions = STYLE_OPTIONS;
const topicOptions = TOPIC_OPTIONS;
const writingGenreOptions = WRITING_GENRE_OPTIONS;
const writingChartOptions = WRITING_CHART_OPTIONS;

const form = reactive<ExamCustomConfig>({ ...DEFAULT_EXAM_CUSTOM_CONFIG });

const showSavePreset = ref(false);
const presetNameDraft = ref('');

const loreExpanded = ref(true);
const loreFormOpen = ref(false);
const editingLoreId = ref('');
const loreKeywordDraft = ref('');
const loreSummaryDraft = ref('');

const matchedLore = computed(() =>
  findLoreCardByKeyword(exam.loreCards, form.protagonist, form.worldview)
);

const webSearchReady = computed(() =>
  settings.aiFeatures.webSearchLore === true
  && canUseWebSearch({
    networkEnabled: lab.ai.network === true,
    webSearchEnabled: settings.webSearchEnabled === true,
    provider: settings.webSearchProvider,
    apiKey: settings.webSearchKey,
    endpoint: settings.webSearchEndpoint
  })
);

const loreStatus = computed<{ kind: 'hit' | 'ready' | 'warn'; tag: string; text: string }>(() => {
  if (matchedLore.value) {
    return {
      kind: 'hit',
      tag: '缓存已命中',
      text: `已匹配本地设定卡「${matchedLore.value.keyword}」，本次出题零联网消耗。`
    };
  }
  if (!form.protagonist.trim() && !form.worldview.trim()) {
    return webSearchReady.value
      ? {
        kind: 'ready',
        tag: '联网查设就绪',
        text: '填写主角或世界观后，生成时将自动联网补全背景设定并缓存。'
      }
      : {
        kind: 'warn',
        tag: '可选联网',
        text: '填写特定角色/作品时，可先在设置开启联网总开关与搜索 API，或手动新增设定卡。'
      };
  }
  if (webSearchReady.value) {
    return {
      kind: 'ready',
      tag: '联网查设就绪',
      text: '本地暂无匹配卡；生成时将自动联网查设并缓存到本地。'
    };
  }
  if (settings.aiFeatures.webSearchLore !== true) {
    return {
      kind: 'warn',
      tag: '查设已关闭',
      text: '当前预设未开启「角色/世界观联网查设」，可在设置开启或手动添加本地设定卡。'
    };
  }
  return {
    kind: 'warn',
    tag: '未开联网查设',
    text: '需先开启联网总开关与搜索 API 才能自动查设，也可点击右侧手动添加设定卡。'
  };
});

function applyConfigToForm(cfg?: ExamCustomConfig | null) {
  const source = cfg || DEFAULT_EXAM_CUSTOM_CONFIG;
  form.style = source.style || DEFAULT_EXAM_CUSTOM_CONFIG.style;
  form.topic = source.topic || DEFAULT_EXAM_CUSTOM_CONFIG.topic;
  form.worldview = source.worldview || '';
  form.protagonist = source.protagonist || '';
  form.plot = source.plot || '';
  form.embedMistakes = typeof source.embedMistakes === 'boolean' ? source.embedMistakes : true;
  form.clozeBlankCount = source.clozeBlankCount === 20 ? 20 : 10;
  form.newTypeSubtype = source.newTypeSubtype === 'matching' ? 'matching' : 'headings';
  form.writingPart = source.writingPart === 'small' ? 'small' : 'big';
  form.writingGenre = source.writingGenre || WRITING_GENRE_OPTIONS[0];
  form.chartType = source.chartType || 'bar';
}

function snapshotForm(): ExamCustomConfig {
  return {
    style: form.style.trim() || DEFAULT_EXAM_CUSTOM_CONFIG.style,
    topic: form.topic.trim() || DEFAULT_EXAM_CUSTOM_CONFIG.topic,
    worldview: form.worldview.trim(),
    protagonist: form.protagonist.trim(),
    plot: form.plot.trim(),
    embedMistakes: form.embedMistakes,
    ...(form.clozeBlankCount ? { clozeBlankCount: form.clozeBlankCount } : {}),
    ...(form.newTypeSubtype ? { newTypeSubtype: form.newTypeSubtype } : {}),
    ...(form.writingPart ? { writingPart: form.writingPart } : {}),
    ...(form.writingGenre?.trim() ? { writingGenre: form.writingGenre.trim() } : {}),
    ...(form.chartType ? { chartType: form.chartType } : {})
  };
}

function close() {
  emit('close');
}

function onRandomScenario() {
  const { config, key, cycleReset } = pickNextRandomScenario(recentScenarioKeys);
  if (cycleReset) {
    recentScenarioKeys.length = 0;
  }
  recentScenarioKeys.push(key);
  config.embedMistakes = form.embedMistakes;
  applyConfigToForm(config);
  uni.showToast({
    title: `已摇出新梗（${recentScenarioKeys.length}/${RANDOM_SCENARIO_SEEDS.length}）`,
    icon: 'none'
  });
}

function onQuickLast() {
  const last = exam.lastCustomConfig;
  if (!last) return;
  applyConfigToForm(last);
  emit('generate', { ...last });
}

function applyPreset(preset: ExamPreset) {
  applyConfigToForm(preset.config);
  uni.showToast({ title: `已套用「${preset.name}」`, icon: 'none' });
}

function onSavePreset() {
  const name = presetNameDraft.value.trim();
  if (!name) {
    uni.showToast({ title: '请输入预设名称', icon: 'none' });
    return;
  }
  exam.savePreset(name, snapshotForm());
  presetNameDraft.value = '';
  showSavePreset.value = false;
  uni.showToast({ title: '预设已保存', icon: 'success' });
}

function onDeletePreset(preset: ExamPreset) {
  exam.deletePreset(preset.id);
  uni.showToast({ title: `已删除「${preset.name}」`, icon: 'none' });
}

function resetLoreDraft() {
  editingLoreId.value = '';
  loreKeywordDraft.value = '';
  loreSummaryDraft.value = '';
}

function closeLoreForm() {
  loreFormOpen.value = false;
  resetLoreDraft();
}

function onToggleCreateLore() {
  if (loreFormOpen.value && !editingLoreId.value) {
    closeLoreForm();
    return;
  }
  resetLoreDraft();
  loreFormOpen.value = true;
  loreExpanded.value = true;
}

function useLoreCard(card: LoreCard) {
  form.protagonist = card.keyword;
  uni.showToast({ title: `已选用设定卡「${card.keyword}」`, icon: 'none' });
}

function editLoreCard(card: LoreCard) {
  editingLoreId.value = card.id;
  loreKeywordDraft.value = card.keyword;
  loreSummaryDraft.value = card.summary;
  loreFormOpen.value = true;
  loreExpanded.value = true;
}

function saveLoreCard() {
  const keyword = loreKeywordDraft.value.trim();
  const summary = loreSummaryDraft.value.trim();
  if (!keyword || !summary) return;
  const existing = editingLoreId.value
    ? exam.loreCards.find((c) => c.id === editingLoreId.value)
    : undefined;
  exam.upsertLoreCard({
    id: editingLoreId.value || `lore_manual_${Date.now()}`,
    keyword,
    summary,
    source: existing?.source ?? 'manual'
  });
  const wasEdit = Boolean(editingLoreId.value);
  closeLoreForm();
  uni.showToast({ title: wasEdit ? '设定卡已更新' : '设定卡已添加', icon: 'success' });
}

function deleteLoreCard(card: LoreCard) {
  exam.deleteLoreCard(card.id);
  if (editingLoreId.value === card.id) closeLoreForm();
  uni.showToast({ title: `已删除「${card.keyword}」`, icon: 'none' });
}

function onSubmitGenerate() {
  if (props.generating) return;
  const payload = snapshotForm();
  exam.setLastCustomConfig(payload);
  emit('generate', payload);
}

watch(
  () => props.visible,
  (isOpen) => {
    if (isOpen) {
      lab.init();
      if (!exam.loaded) exam.init();
      applyConfigToForm(props.initialConfig || exam.lastCustomConfig || DEFAULT_EXAM_CUSTOM_CONFIG);
      showSavePreset.value = false;
      presetNameDraft.value = '';
      loreExpanded.value = true;
      closeLoreForm();
    }
  },
  { immediate: true }
);
</script>

<style scoped>
/* z-index: 380，低于 AiAgentOrb 半屏抽屉(420) 与 ConfirmDialog(999) */
.exam-customizer-mask {
  position: fixed;
  inset: 0;
  z-index: 380;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: calc(26rpx + max(var(--inset-top, 0px), env(safe-area-inset-top, 0px)))
    22rpx
    calc(30rpx + max(var(--inset-bottom, 0px), env(safe-area-inset-bottom, 0px)));
  background: var(--dialog-mask);
  -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-sat));
  backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-sat));
  animation: ecm-mask-in 170ms ease both;
  will-change: opacity;
}

@keyframes ecm-mask-in {
  from { opacity: 0; }
  to { opacity: 1; }
}

.exam-customizer-card {
  position: relative;
  width: 100%;
  max-width: 680rpx;
  max-height: 86vh;
  display: flex;
  flex-direction: column;
  padding: 26rpx 24rpx 22rpx;
  border-radius: 30rpx;
  border: 1rpx solid var(--line);
  overflow: hidden;
  background:
    linear-gradient(158deg, var(--surface-strong), var(--surface) 74%) padding-box,
    linear-gradient(140deg, var(--glass-sheen), rgba(255, 255, 255, 0.06) 46%, var(--glass-refract)) border-box;
  -webkit-backdrop-filter: blur(var(--glass-blur-strong)) saturate(var(--glass-sat)) brightness(var(--glass-bright));
  backdrop-filter: blur(var(--glass-blur-strong)) saturate(var(--glass-sat)) brightness(var(--glass-bright));
  box-shadow: 0 30rpx 64rpx -28rpx var(--shadow-dark), inset 0 2rpx 0 var(--glass-sheen);
  animation: ecm-card-in 220ms cubic-bezier(0.22, 1, 0.32, 1) both;
  will-change: transform, opacity;
}

@keyframes ecm-card-in {
  from {
    opacity: 0;
    transform: translate3d(0, 24rpx, 0) scale(0.95);
  }
  to {
    opacity: 1;
    transform: translate3d(0, 0, 0) scale(1);
  }
}

.ecm-glow-bar {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 7rpx;
  background: var(--accent-track);
  opacity: 0.92;
  pointer-events: none;
}

.ecm-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12rpx;
}

.ecm-head-meta {
  flex: 1;
  min-width: 0;
}

.ecm-title-row {
  display: flex;
  align-items: center;
  gap: 10rpx;
}

.ecm-head-icon {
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

.ecm-title {
  color: var(--text);
  font-size: 32rpx;
  font-weight: 780;
  line-height: 1.2;
}

.ecm-subtitle {
  display: block;
  margin-top: 6rpx;
  color: var(--text-secondary);
  font-size: 21rpx;
  line-height: 1.35;
}

.ecm-close-btn {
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
}
.ecm-close-btn::after { border: 0; }
.ecm-close-btn:active { transform: scale(0.92); }

.ecm-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior-y: contain;
  -webkit-overflow-scrolling: touch;
  margin-top: 16rpx;
  display: flex;
  flex-direction: column;
  gap: 14rpx;
  padding-bottom: 6rpx;
}

.ecm-quick-box,
.ecm-section,
.ecm-lore-box {
  padding: 16rpx 18rpx;
  border-radius: 22rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  display: flex;
  flex-direction: column;
  gap: 10rpx;
}

.ecm-quick-actions {
  display: flex;
  gap: 10rpx;
}

.ecm-quick-btn {
  flex: 1;
  min-height: 68rpx;
  margin: 0;
  padding: 0 14rpx;
  border-radius: 18rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.30);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-ink);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 120ms ease, opacity 120ms ease;
}
.ecm-quick-btn::after { border: 0; }
.ecm-quick-btn:active { transform: scale(0.96); }
.ecm-quick-btn[disabled] { opacity: 0.42; }
.ecm-quick-btn.is-bolt {
  background: var(--surface);
  border-color: var(--line);
  color: var(--text);
}
.ecm-quick-btn-text {
  font-size: 22rpx;
  font-weight: 720;
}

.ecm-preset-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10rpx;
  margin-top: 2rpx;
}

.ecm-preset-label {
  color: var(--text-secondary);
  font-size: 20rpx;
  font-weight: 680;
}

.ecm-preset-add {
  display: inline-flex;
  align-items: center;
  gap: 4rpx;
  margin: 0;
  padding: 4rpx 12rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--accent-ink);
  font-size: 19rpx;
  font-weight: 700;
  line-height: 1.3;
}
.ecm-preset-add::after { border: 0; }

.ecm-inline-editor {
  display: flex;
  align-items: center;
  gap: 8rpx;
}
.ecm-inline-input {
  flex: 1;
  min-width: 0;
}
.ecm-inline-save {
  flex: 0 0 auto;
  margin: 0;
  padding: 0 22rpx;
  height: 68rpx;
  border-radius: 16rpx;
  border: 0;
  background: var(--accent-gradient);
  color: var(--accent-contrast);
  font-size: 22rpx;
  font-weight: 720;
}
.ecm-inline-save::after { border: 0; }

.ecm-preset-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8rpx;
}

.ecm-preset-chip {
  display: inline-flex;
  align-items: center;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  overflow: hidden;
}
.ecm-preset-apply {
  margin: 0;
  padding: 6rpx 12rpx 6rpx 16rpx;
  border: 0;
  background: transparent;
  color: var(--text);
  font-size: 20rpx;
  font-weight: 660;
  line-height: 1.25;
}
.ecm-preset-apply::after { border: 0; }
.ecm-preset-del {
  margin: 0;
  padding: 6rpx 10rpx 6rpx 6rpx;
  border: 0;
  background: transparent;
  color: var(--text-secondary);
  display: flex;
  align-items: center;
  justify-content: center;
}
.ecm-preset-del::after { border: 0; }

.ecm-preset-empty {
  color: var(--text-secondary);
  font-size: 20rpx;
  line-height: 1.4;
}

.ecm-label {
  color: var(--text);
  font-size: 22rpx;
  font-weight: 720;
}
.ecm-label-gap {
  margin-top: 6rpx;
}

.ecm-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 8rpx;
}

.ecm-pill {
  margin: 0;
  padding: 7rpx 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text-secondary);
  font-size: 21rpx;
  font-weight: 660;
  line-height: 1.25;
  transition: transform 120ms ease;
}
.ecm-pill::after { border: 0; }
.ecm-pill:active { transform: scale(0.95); }
.ecm-pill.on {
  border-color: transparent;
  background: var(--accent-gradient);
  color: var(--accent-contrast);
}

.ecm-input {
  width: 100%;
  height: 68rpx;
  padding: 0 18rpx;
  box-sizing: border-box;
  border-radius: 16rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text);
  font-size: 23rpx;
}

.ecm-textarea {
  width: 100%;
  min-height: 112rpx;
  padding: 12rpx 16rpx;
  box-sizing: border-box;
  border-radius: 16rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text);
  font-size: 23rpx;
  line-height: 1.48;
}

.ecm-switch-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14rpx;
  padding: 16rpx 18rpx;
  border-radius: 22rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.24);
  background: var(--surface-soft);
}
.ecm-switch-copy {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4rpx;
}
.ecm-switch-title {
  color: var(--text);
  font-size: 23rpx;
  font-weight: 720;
}
.ecm-switch-sub {
  color: var(--text-secondary);
  font-size: 20rpx;
  line-height: 1.35;
}

.ecm-toggle {
  flex: 0 0 auto;
  width: 78rpx;
  height: 44rpx;
  border-radius: 999rpx;
  background: var(--line);
  padding: 4rpx;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  transition: opacity 120ms ease;
}
.ecm-toggle.on {
  background: var(--accent-gradient);
}
.ecm-toggle-thumb {
  width: 36rpx;
  height: 36rpx;
  border-radius: 50%;
  background: #ffffff;
  transform: translate3d(0, 0, 0);
  transition: transform 180ms cubic-bezier(0.22, 1, 0.32, 1);
  box-shadow: 0 2rpx 6rpx rgba(0, 0, 0, 0.16);
}
.ecm-toggle.on .ecm-toggle-thumb {
  transform: translate3d(34rpx, 0, 0);
}

.ecm-lore-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10rpx;
  flex-wrap: wrap;
}
.ecm-lore-title-group {
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
}
.ecm-lore-count-badge {
  min-width: 32rpx;
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  background: rgba(var(--accent-rgb), 0.16);
  color: var(--accent-ink);
  font-size: 19rpx;
  font-weight: 760;
  font-variant-numeric: tabular-nums;
  text-align: center;
}
.ecm-lore-head-btns {
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
}
.ecm-lore-expand-btn {
  display: inline-flex;
  align-items: center;
  gap: 4rpx;
  margin: 0;
  padding: 5rpx 14rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--accent-ink);
  font-size: 20rpx;
  font-weight: 700;
  line-height: 1.25;
}
.ecm-lore-expand-btn.is-create {
  border-color: rgba(var(--accent-rgb), 0.34);
  background: rgba(var(--accent-rgb), 0.12);
}
.ecm-lore-expand-btn::after { border: 0; }

.ecm-lore-status {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 8rpx;
  padding: 10rpx 14rpx;
  border-radius: 14rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
}
.ecm-lore-status.is-hit {
  border-color: rgba(22, 136, 95, 0.32);
  background: rgba(22, 136, 95, 0.10);
}
.ecm-lore-status.is-ready {
  border-color: rgba(var(--accent-rgb), 0.30);
  background: rgba(var(--accent-rgb), 0.10);
}
.ecm-lore-status.is-warn {
  border-color: rgba(183, 120, 34, 0.30);
  background: rgba(245, 179, 54, 0.10);
}

.ecm-lore-status-tag {
  padding: 1rpx 9rpx;
  border-radius: 7rpx;
  font-size: 18rpx;
  font-weight: 760;
  background: var(--surface-soft);
  color: var(--text);
}
.ecm-lore-status.is-hit .ecm-lore-status-tag {
  background: rgba(22, 136, 95, 0.18);
  color: var(--success);
}
.ecm-lore-status.is-ready .ecm-lore-status-tag {
  background: rgba(var(--accent-rgb), 0.18);
  color: var(--accent-ink);
}
.ecm-lore-status.is-warn .ecm-lore-status-tag {
  background: rgba(183, 120, 34, 0.18);
  color: #9e5d06;
}

.ecm-lore-status-text {
  flex: 1;
  min-width: 0;
  color: var(--text-secondary);
  font-size: 20rpx;
  line-height: 1.4;
}

.ecm-lore-hit {
  padding: 10rpx 14rpx;
  border-radius: 14rpx;
  background: var(--surface);
  border: 1rpx solid rgba(22, 136, 95, 0.24);
  display: flex;
  flex-direction: column;
  gap: 4rpx;
}
.ecm-lore-hit-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8rpx;
}
.ecm-lore-hit-key {
  color: var(--success);
  font-size: 21rpx;
  font-weight: 740;
}
.ecm-lore-hit-sum {
  color: var(--text);
  font-size: 21rpx;
  line-height: 1.45;
}

.ecm-lore-manager {
  display: flex;
  flex-direction: column;
  gap: 12rpx;
  padding-top: 4rpx;
}
.ecm-lore-form {
  display: flex;
  flex-direction: column;
  gap: 8rpx;
}
.ecm-lore-textarea {
  min-height: 86rpx;
}
.ecm-lore-form-btns {
  display: flex;
  justify-content: flex-end;
  gap: 8rpx;
}
.ecm-lore-mini-btn {
  margin: 0;
  padding: 7rpx 18rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text-secondary);
  font-size: 20rpx;
  font-weight: 700;
  line-height: 1.25;
}
.ecm-lore-mini-btn::after { border: 0; }
.ecm-lore-mini-btn[disabled] { opacity: 0.45; }
.ecm-lore-mini-btn.is-primary {
  border-color: transparent;
  background: var(--accent-gradient);
  color: var(--accent-contrast);
}

.ecm-lore-list {
  display: flex;
  flex-direction: column;
  gap: 8rpx;
}
.ecm-lore-item {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10rpx;
  padding: 12rpx 14rpx;
  border-radius: 14rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  content-visibility: auto;
  contain-intrinsic-size: 96rpx;
}
.ecm-lore-item.is-matched {
  border-color: rgba(22, 136, 95, 0.42);
  background: rgba(22, 136, 95, 0.06);
}
.ecm-lore-item-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4rpx;
}
.ecm-lore-item-head {
  display: flex;
  align-items: center;
  gap: 8rpx;
  flex-wrap: wrap;
}
.ecm-lore-item-key {
  color: var(--text);
  font-size: 22rpx;
  font-weight: 720;
}
.ecm-lore-source {
  padding: 2rpx 8rpx;
  border-radius: 6rpx;
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 17rpx;
  font-weight: 660;
}
.ecm-lore-source.is-web {
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
}
.ecm-lore-source.is-manual {
  background: var(--surface-soft);
  color: var(--text-secondary);
}
.ecm-lore-item-sum {
  color: var(--text-secondary);
  font-size: 20rpx;
  line-height: 1.4;
  word-break: break-word;
}
.ecm-lore-item-actions {
  display: flex;
  align-items: center;
  gap: 6rpx;
  flex: 0 0 auto;
}
.ecm-lore-use-btn {
  height: 44rpx;
  margin: 0;
  padding: 0 12rpx;
  border-radius: 12rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.34);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-ink);
  font-size: 19rpx;
  font-weight: 720;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.ecm-lore-use-btn::after { border: 0; }
.ecm-lore-use-btn.is-active {
  border-color: rgba(22, 136, 95, 0.38);
  background: rgba(22, 136, 95, 0.14);
  color: var(--success);
}
.ecm-lore-icon-btn {
  width: 44rpx;
  height: 44rpx;
  margin: 0;
  padding: 0;
  border-radius: 12rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  display: flex;
  align-items: center;
  justify-content: center;
}
.ecm-lore-icon-btn::after { border: 0; }
.ecm-lore-icon-btn.is-danger {
  color: var(--danger);
}

.ecm-actions {
  display: flex;
  align-items: stretch;
  gap: 12rpx;
  margin-top: 16rpx;
}
.ecm-btn {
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
  transition: transform 120ms ease, opacity 120ms ease;
}
.ecm-btn::after { border: 0; }
.ecm-btn:active { transform: scale(0.97); }
.ecm-btn[disabled] { opacity: 0.45; }
.ecm-btn.is-secondary {
  flex: 0 0 auto;
  min-width: 150rpx;
  background: var(--surface-soft);
  border-color: var(--line);
  color: var(--text);
}
.ecm-btn.is-primary {
  background: var(--accent-gradient);
  color: var(--accent-contrast);
  box-shadow: 6rpx 10rpx 22rpx var(--glow), inset 0 1rpx 0 rgba(255, 255, 255, 0.28);
}
.ecm-btn-text {
  font-size: 25rpx;
  font-weight: 730;
}

@media (prefers-reduced-motion: reduce) {
  .exam-customizer-mask,
  .exam-customizer-card,
  .ecm-close-btn,
  .ecm-quick-btn,
  .ecm-pill,
  .ecm-toggle-thumb,
  .ecm-btn {
    animation: none;
    transition: none;
  }
}
</style>

<style>
html.is-wide .exam-customizer-mask .exam-customizer-card {
  max-width: 800rpx;
}
html[data-theme="dark"] .exam-customizer-mask .ecm-lore-status.is-warn,
html.has-photo.photo-dark .exam-customizer-mask .ecm-lore-status.is-warn {
  border-color: rgba(245, 189, 86, 0.36);
  background: rgba(245, 189, 86, 0.14);
}
html[data-theme="dark"] .exam-customizer-mask .ecm-lore-status.is-warn .ecm-lore-status-tag,
html.has-photo.photo-dark .exam-customizer-mask .ecm-lore-status.is-warn .ecm-lore-status-tag {
  background: rgba(245, 189, 86, 0.22);
  color: #fcd88f;
}
html.glass-liquid .exam-customizer-mask .exam-customizer-card {
  border-color: var(--glass-edge);
}
html.glass-off .exam-customizer-mask .exam-customizer-card {
  background: var(--dialog-fill);
  border-color: var(--line);
}
</style>
