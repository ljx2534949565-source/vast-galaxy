<template>
  <view v-if="modelValue" class="ai-mask ai-setup-mask" @click="close">
    <view class="ai-panel" @click.stop>
      <view class="ai-top">
        <view class="ai-step">{{ stepLabel }}</view>
        <button class="ai-close" aria-label="关闭" @click="close"><AppIcon name="close" :size="15" /></button>
      </view>

      <!-- ① 第一次点进来：先选路 -->
      <template v-if="step === 'plan'">
        <view class="ai-title">请选择实现方案</view>
        <view class="ai-sub">两条路最后都通向同一个输入框，选完随时可以换。</view>

        <view class="plan-list">
          <button class="plan" @click="step = 'warn'">
            <view class="plan-icon"><AppIcon name="cpu" :size="22" /></view>
            <view class="plan-body">
              <view class="plan-head">
                <text class="plan-name">接入本地模型</text>
                <text class="plan-tag is-local">完全离线</text>
              </view>
              <text class="plan-desc">模型文件放在手机上，断网应急也能用，说的话不出这台设备。</text>
              <text class="plan-meta">推荐 Qwen 1.5B–4B Q4_K_M（约 1.1–2.5GB）· 吃内存和电</text>
            </view>
          </button>

          <button class="plan" @click="toCloud">
            <view class="plan-icon is-cloud"><AppIcon name="cloud" :size="22" /></view>
            <view class="plan-body">
              <view class="plan-head">
                <text class="plan-name">接入云端模型</text>
                <text class="plan-tag is-cloud">需要联网</text>
              </view>
              <text class="plan-desc">支持多套配置随时秒切（如 Gemini 主力 + DeepSeek 备用），响应快、不占内存。</text>
              <text class="plan-meta">要打开联网功能 · 每次提问会发到接口</text>
            </view>
          </button>
        </view>

        <button class="ai-ghost" @click="close">稍后再说</button>
      </template>

      <!-- ② 本地：先把代价讲清楚 -->
      <template v-else-if="step === 'warn'">
        <view class="ai-title">本地模型不花钱，但很吃手机</view>
        <view class="warn-quote">本地模型定位为离线 / 断网应急备胎，对性能消耗较大，日常仍建议优先使用云端模型</view>
        <view class="warn-list">
          <view class="warn-item">
            <text class="warn-k">内存</text>
            <text class="warn-v">精简后仅推荐 3 款 Qwen Q4_K_M（约 1.1–2.5GB）：4GB 选 1.5B 轻量应急，6GB 选 3B 稳妥首选，8GB 可上 4B 进阶清晰。</text>
          </view>
          <view class="warn-item">
            <text class="warn-k">发热</text>
            <text class="warn-v">连续生成十分钟，中端机会明显烫手并降频，之后越答越慢。</text>
          </view>
          <view class="warn-item">
            <text class="warn-k">效果</text>
            <text class="warn-v">轻量模型擅长断网应急解释词义，长难句分析与真题出题仍建议切回云端。</text>
          </view>
        </view>
        <label class="warn-check" @click="dontShow = !dontShow">
          <view class="check-box" :class="{ 'is-on': dontShow }"><AppIcon v-if="dontShow" name="check" :size="15" /></view>
          <text>以后不再显示这条提醒</text>
        </label>
        <view class="ai-actions">
          <button class="ai-button ghost" @click="backFromWarn">返回</button>
          <button class="ai-button primary" @click="confirmLocal">仍然使用</button>
        </view>
      </template>

      <!-- ③ 多套云端配置管理 + 填 Key + 自动拉取模型 -->
      <template v-else>
        <view class="ai-title">云端 API 配置</view>
        <view class="ai-sub">可保存多套配置随时秒切。所有 Key 只留在本机，不进备份包、不同步。</view>

        <!-- 已保存配置列表 -->
        <view class="profiles-block">
          <view class="profiles-head">
            <text class="field-label">已保存配置（{{ lab.cloudProfiles.length }}）</text>
            <button class="profile-new-btn" @click="startNewProfile">+ 新建配置</button>
          </view>

          <view v-if="lab.cloudProfiles.length" class="profiles-list">
            <view
              v-for="profile in lab.cloudProfiles"
              :key="profile.id"
              class="profile-item"
              :class="{
                'is-editing': editingProfileId === profile.id,
                'is-active': lab.ai.activeProfileId === profile.id
              }"
              @click="selectProfileItem(profile)"
            >
              <view class="profile-main">
                <view class="profile-name-row">
                  <view v-if="lab.ai.activeProfileId === profile.id" class="profile-check">
                    <AppIcon name="check" :size="12" />
                  </view>
                  <text class="profile-name">{{ profile.name }}</text>
                  <text v-if="lab.ai.activeProfileId === profile.id" class="profile-active-tag">当前</text>
                  <text
                    class="profile-vision-tag"
                    :class="profileSupportsVision(profile) ? 'is-vision' : 'is-text-only'"
                  >{{ profileSupportsVision(profile) ? '识图' : '纯文本' }}</text>
                </view>
                <text class="profile-meta">{{ presetLabelOf(profile.providerId) }} · {{ profile.model }}</text>
              </view>

              <view class="profile-ops" @click.stop>
                <button
                  class="profile-op-btn"
                  aria-label="复制配置"
                  @click="copyProfileItem(profile.id)"
                >复制</button>
                <button
                  class="profile-op-btn is-danger"
                  aria-label="删除配置"
                  @click="requestDeleteProfile(profile.id)"
                >删除</button>
              </view>

              <view v-if="deleteConfirmId === profile.id" class="profile-confirm-row" @click.stop>
                <text class="profile-confirm-text">确定删除「{{ profile.name }}」？</text>
                <view class="profile-confirm-actions">
                  <button class="profile-confirm-btn" @click="deleteConfirmId = ''">取消</button>
                  <button class="profile-confirm-btn is-danger" @click="confirmDeleteProfile(profile.id)">确认删除</button>
                </view>
              </view>
            </view>
          </view>
          <view v-else class="profiles-empty">暂无已保存配置，填好下方表单点保存即可创建第一套。</view>
        </view>

        <!-- 编辑态提示 -->
        <view class="editor-head">
          <text class="editor-badge" :class="{ 'is-new': !editingProfileId }">
            {{ editingProfileId ? '正在编辑配置' : '新建云端配置' }}
          </text>
        </view>

        <!-- 配置名称 -->
        <view class="field field-compact">
          <text class="field-label">配置名称</text>
          <input
            v-model="nameDraft"
            class="field-input"
            :placeholder="defaultNamePlaceholder"
            placeholder-class="field-ph"
            :maxlength="40"
          />
          <text class="field-hint">例如「Gemini 主力」「DeepSeek 备用」，便于在对话顶栏一键秒切。</text>
        </view>

        <!-- 服务商一键带出地址和模型名 -->
        <view class="preset-block">
          <text class="field-label">选服务商（点一下自动填好地址和模型名）</text>
          <view class="preset-row">
            <button
              v-for="preset in AI_PRESETS"
              :key="preset.id"
              class="preset-chip"
              :class="{ 'is-on': activePreset === preset.id }"
              @click="applyPreset(preset)"
            >{{ preset.label }}</button>
          </view>
          <text class="field-hint preset-note">{{ activeNote }}</text>
        </view>

        <view class="field">
          <view class="field-head">
            <text class="field-label">API Key</text>
            <view class="field-tools">
              <button class="field-tool" @click="pasteKey">粘贴</button>
              <button class="field-tool" @click="showKey = !showKey">{{ showKey ? '隐藏' : '显示' }}</button>
            </view>
          </view>
          <input
            v-model="keyDraft"
            class="field-input"
            :password="!showKey"
            placeholder="sk-… 或 AIza…"
            placeholder-class="field-ph"
            :maxlength="200"
            confirm-type="done"
          />
          <text class="field-hint">复制好 Key 之后点右上角「粘贴」，不必长按输入框。</text>
        </view>

        <view class="field">
          <text class="field-label">接口地址</text>
          <input
            v-model="baseDraft"
            class="field-input"
            placeholder="https://generativelanguage.googleapis.com/v1beta/openai"
            placeholder-class="field-ph"
            :maxlength="200"
          />
          <text class="field-hint">支持 https:// 或 http://（局域网自建服务可填 http://192.168.1.10:8080）。不要 Key 的服务随手填个短口令（如 x）。</text>
        </view>

        <!-- 模型名 + 拉取模型列表 + 搜索筛选选择器 -->
        <view class="field">
          <view class="field-head">
            <text class="field-label">模型名（支持手动填写兜底）</text>
            <view class="field-tools">
              <button
                class="fetch-models-btn"
                :disabled="fetchingModels"
                @click="fetchModels"
              >
                {{ fetchingModels ? '拉取中…' : '拉取模型列表' }}
              </button>
            </view>
          </view>
          <input
            v-model="modelDraft"
            class="field-input"
            placeholder="gemini-3.5-flash-lite"
            placeholder-class="field-ph"
            :maxlength="64"
          />
          <text class="field-hint">可手动输入任意模型名（兼容不开放 /models 的中转站），或点击右上角自动检测。</text>

          <view v-if="modelFetchError" class="model-fetch-msg is-error">{{ modelFetchError }}</view>
          <view v-else-if="modelFetchNotice" class="model-fetch-msg is-ok">{{ modelFetchNotice }}</view>

          <!-- 已缓存模型展开条 -->
          <view v-if="modelsCacheDraft.length" class="model-picker-toggle-row">
            <button class="model-picker-toggle" @click="modelPickerOpen = !modelPickerOpen">
              <text>{{ modelPickerOpen ? '收起模型列表' : `展开可选模型（${modelsCacheDraft.length} 个）` }}</text>
            </button>
          </view>

          <!-- 自动拉取的模型选择器 -->
          <view v-if="modelPickerOpen && modelsCacheDraft.length" class="model-picker-panel">
            <input
              v-model="modelSearch"
              class="model-search-input"
              placeholder="输入关键词筛选模型…"
              placeholder-class="field-ph"
              :maxlength="64"
            />
            <view class="model-filter-bar">
              <button
                class="model-filter-pill"
                :class="{ 'is-on': showAllModels }"
                @click="toggleShowAllModels"
              >{{ showAllModels ? '✓ 显示全部（含非对话模型）' : '显示全部（含非对话模型）' }}</button>
              <text class="model-filter-count">
                {{ filteredModels.length }}/{{ modelsCacheDraft.length }}
                <template v-if="!showAllModels && hiddenNonChatCount > 0">（已过滤 {{ hiddenNonChatCount }} 非对话）</template>
              </text>
            </view>

            <view v-if="filteredModels.length" class="model-list">
              <button
                v-for="id in filteredModels"
                :key="id"
                class="model-option"
                :class="{ 'is-selected': modelDraft.trim() === id }"
                @click="pickModel(id)"
              >
                <text class="model-option-id">{{ id }}</text>
                <text v-if="!isNonChatModel(id) && inferModelSupportsVision(id)" class="model-option-tag is-vision">识图</text>
                <text v-if="showAllModels && isNonChatModel(id)" class="model-option-tag is-nonchat">非对话</text>
                <AppIcon v-if="modelDraft.trim() === id" name="check" :size="14" />
              </button>
            </view>
            <view v-else class="model-list-empty">没有匹配的模型，试试清空关键词或开启「显示全部」，也可以直接在上方手动输入。</view>
          </view>
        </view>

        <!-- 思考强度切换 -->
        <view class="field field-compact">
          <text class="field-label">思考强度（兼容支持的推理模型）</text>
          <view class="preset-row">
            <button
              v-for="opt in REASONING_EFFORT_OPTIONS"
              :key="opt.value"
              class="preset-chip"
              :class="{ 'is-on': reasoningEffortDraft === opt.value }"
              @click="reasoningEffortDraft = opt.value"
            >{{ opt.label }}</button>
          </view>
          <text class="field-hint">「自动」不发送额外参数；DeepSeek 官方端点自动映射 thinking 开关，其他端点传 reasoning_effort（不支持时自动回退）。</text>
        </view>

        <!-- 多模态识图（Vision）能力配置 -->
        <view class="field field-compact">
          <view class="field-head">
            <text class="field-label">支持识图（Vision）</text>
            <text
              class="vision-detect-pill"
              :class="effectiveVisionOn ? 'is-on' : 'is-off'"
            >{{ effectiveVisionOn ? '可发图识图' : '仅纯文本' }}</text>
          </view>
          <view class="preset-row">
            <button
              v-for="opt in VISION_MODE_OPTIONS"
              :key="opt.key"
              class="preset-chip"
              :class="{ 'is-on': supportsVisionDraft === opt.value }"
              @click="selectVisionMode(opt.value)"
            >{{ opt.label }}</button>
          </view>
          <text class="field-hint">
            自动启发式检测：当前模型「{{ effectiveModelName }}」默认{{ autoVisionDetected ? '支持识图' : '不支持识图（纯文本）' }}。若使用中转站自定义模型名，可手动强制开启或关闭。
          </text>
        </view>

        <view v-if="keyError" class="field-error">{{ keyError }}</view>
        <template v-else>
          <view v-if="mismatch" class="field-warn is-alert">{{ mismatch }}</view>
          <view v-if="!lab.ai.network" class="field-warn">联网功能还关着：配置会存下来，去「设置 → 实验室 → 联网」打开就能开始对话和拉取模型。</view>
        </template>

        <view class="ai-actions">
          <button class="ai-button ghost" @click="backFromKey">{{ lab.ai.provider ? '关闭' : '返回' }}</button>
          <button class="ai-button primary" @click="submitKey">{{ editingProfileId ? '保存修改' : '保存并启用' }}</button>
        </view>
        <view class="ai-foot">保存后回到「AI」板块就能一键切换多套配置并开始对话。</view>
      </template>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import { useLabStore } from '@/stores/lab';
import {
  AI_PRESETS,
  REASONING_EFFORT_OPTIONS,
  configMismatch,
  filterChatModels,
  inferModelSupportsVision,
  isNonChatModel,
  isValidApiBase,
  isValidApiKey,
  matchPreset,
  normalizeApiKey,
  normalizeModel,
  normalizeReasoningEffort,
  normalizeSupportsVision,
  type AiPreset,
  type CloudAiProfile,
  type ReasoningEffort
} from '@/utils/ai';
import { fetchCloudModels } from '@/utils/cloudStream';
import { playTapFeedback } from '@/utils/feedback';
import { readClipboard } from '@/utils/clipboard';
import { useBackOverlay } from '@/utils/backNav';
import { useScrollLock } from '@/utils/scrollLock';

type Step = 'plan' | 'warn' | 'key';

const props = withDefaults(
  defineProps<{
    modelValue: boolean;
    /** 进入时的落点：plan 选方案，key 填 Key，warn 只看性能警告 */
    start?: 'plan' | 'key' | 'warn';
  }>(),
  { start: 'plan' }
);

const emit = defineEmits<{
  'update:modelValue': [boolean];
  /** 用户执意选本地：父级负责跳教程页；参数 = 是否勾选「以后不再显示」 */
  local: [dontShow: boolean];
  /** 云端参数已保存 */
  saved: [];
}>();

const lab = useLabStore();
const step = ref<Step>('plan');
const dontShow = ref(false);
const showKey = ref(false);

const editingProfileId = ref('');
const nameDraft = ref('');
const keyDraft = ref('');
const baseDraft = ref('');
const modelDraft = ref('');
const reasoningEffortDraft = ref<ReasoningEffort>('auto');
const supportsVisionDraft = ref<boolean | null>(null);
const keyError = ref('');
const deleteConfirmId = ref('');

const VISION_MODE_OPTIONS: ReadonlyArray<{ key: string; value: boolean | null; label: string }> = [
  { key: 'auto', value: null, label: '自动识别' },
  { key: 'on', value: true, label: '强制开启' },
  { key: 'off', value: false, label: '强制关闭' }
];

/* ── 自动拉取模型列表与筛选 ── */
const modelsCacheDraft = ref<string[]>([]);
const fetchingModels = ref(false);
const modelFetchError = ref('');
const modelFetchNotice = ref('');
const modelPickerOpen = ref(false);
const modelSearch = ref('');
const showAllModels = ref(false);

const STEP_LABEL: Record<Step, string> = {
  plan: '选择方案',
  warn: '本地模型',
  key: '云端模型'
};
const stepLabel = computed(() => STEP_LABEL[step.value]);
const activePreset = computed(() => matchPreset(baseDraft.value, modelDraft.value));
const activeNote = computed(() => {
  const hit = AI_PRESETS.find((preset) => preset.id === activePreset.value);
  return hit ? hit.note : '自定义：把服务商文档里的「OpenAI 兼容地址」原样填到下面，模型名照抄它的示例。';
});
const defaultNamePlaceholder = computed(() => {
  const hit = AI_PRESETS.find((preset) => preset.id === activePreset.value);
  return hit ? `${hit.label} 主力` : '例如：自建中转主力';
});
const mismatch = computed(() => configMismatch(baseDraft.value, modelDraft.value));
const effectiveModelName = computed(() => normalizeModel(modelDraft.value));
const autoVisionDetected = computed(() => inferModelSupportsVision(effectiveModelName.value));
const effectiveVisionOn = computed(() => (
  supportsVisionDraft.value !== null ? supportsVisionDraft.value : autoVisionDetected.value
));

function profileSupportsVision(profile: CloudAiProfile): boolean {
  const override = normalizeSupportsVision(profile.supportsVision);
  return override !== undefined ? override : inferModelSupportsVision(profile.model);
}

function selectVisionMode(value: boolean | null) {
  supportsVisionDraft.value = value;
  void playTapFeedback();
}

const filteredModels = computed(() => {
  const baseList = filterChatModels(modelsCacheDraft.value, showAllModels.value);
  const kw = modelSearch.value.trim().toLowerCase();
  if (!kw) return baseList;
  return baseList.filter((id) => id.toLowerCase().includes(kw));
});

const hiddenNonChatCount = computed(() => {
  const total = filterChatModels(modelsCacheDraft.value, true).length;
  const chatOnly = filterChatModels(modelsCacheDraft.value, false).length;
  return Math.max(0, total - chatOnly);
});

function presetLabelOf(providerId: string): string {
  const hit = AI_PRESETS.find((item) => item.id === providerId);
  return hit ? hit.label : '自定义';
}

function loadDraftFromProfile(profile: CloudAiProfile | null) {
  deleteConfirmId.value = '';
  keyError.value = '';
  modelFetchError.value = '';
  modelFetchNotice.value = '';
  modelSearch.value = '';
  showAllModels.value = false;
  if (profile) {
    editingProfileId.value = profile.id;
    nameDraft.value = profile.name;
    keyDraft.value = profile.apiKey;
    baseDraft.value = profile.apiBase;
    modelDraft.value = profile.model;
    reasoningEffortDraft.value = normalizeReasoningEffort(profile.reasoningEffort);
    const visionOverride = normalizeSupportsVision(profile.supportsVision);
    supportsVisionDraft.value = visionOverride !== undefined ? visionOverride : null;
    modelsCacheDraft.value = Array.isArray(profile.modelsCache) ? [...profile.modelsCache] : [];
    modelPickerOpen.value = false;
    return;
  }
  const fallbackPreset = AI_PRESETS[0];
  editingProfileId.value = '';
  nameDraft.value = '';
  keyDraft.value = lab.ai.apiKey;
  baseDraft.value = lab.ai.apiKey ? lab.ai.apiBase : fallbackPreset.apiBase;
  modelDraft.value = lab.ai.apiKey ? lab.ai.model : fallbackPreset.model;
  reasoningEffortDraft.value = normalizeReasoningEffort(lab.ai.reasoningEffort);
  const topVision = normalizeSupportsVision(lab.ai.supportsVision);
  supportsVisionDraft.value = topVision !== undefined ? topVision : null;
  modelsCacheDraft.value = [];
  modelPickerOpen.value = false;
}

function startNewProfile() {
  const preset = AI_PRESETS[0];
  editingProfileId.value = '';
  nameDraft.value = '';
  keyDraft.value = '';
  baseDraft.value = preset.apiBase;
  modelDraft.value = preset.model;
  reasoningEffortDraft.value = 'auto';
  supportsVisionDraft.value = null;
  modelsCacheDraft.value = [];
  modelPickerOpen.value = false;
  modelSearch.value = '';
  showAllModels.value = false;
  modelFetchError.value = '';
  modelFetchNotice.value = '';
  keyError.value = '';
  deleteConfirmId.value = '';
  void playTapFeedback();
}

function selectProfileItem(profile: CloudAiProfile) {
  void playTapFeedback();
  lab.selectCloudProfile(profile.id);
  loadDraftFromProfile(profile);
}

function copyProfileItem(profileId: string) {
  void playTapFeedback();
  const created = lab.duplicateCloudProfile(profileId);
  if (!created) return;
  lab.selectCloudProfile(created.id);
  loadDraftFromProfile(created);
  uni.showToast({ title: `已复制：${created.name}`, icon: 'none', duration: 1300 });
}

function requestDeleteProfile(profileId: string) {
  void playTapFeedback();
  deleteConfirmId.value = deleteConfirmId.value === profileId ? '' : profileId;
}

function confirmDeleteProfile(profileId: string) {
  void playTapFeedback();
  lab.deleteCloudProfile(profileId);
  deleteConfirmId.value = '';
  loadDraftFromProfile(lab.activeCloudProfile);
  uni.showToast({ title: '已删除配置', icon: 'none', duration: 1200 });
}

/** 只改地址和模型名，Key 不动：换服务商时不用重新粘贴一遍 */
function applyPreset(preset: AiPreset) {
  baseDraft.value = preset.apiBase;
  modelDraft.value = preset.model;
  keyError.value = '';
  modelFetchError.value = '';
  modelFetchNotice.value = '';
  void playTapFeedback();
}

function toggleShowAllModels() {
  showAllModels.value = !showAllModels.value;
  void playTapFeedback();
}

function pickModel(id: string) {
  modelDraft.value = id;
  keyError.value = '';
  void playTapFeedback();
}

async function fetchModels() {
  if (fetchingModels.value) return;
  modelFetchError.value = '';
  modelFetchNotice.value = '';
  if (!lab.ai.network) {
    modelFetchError.value = '联网开关尚未开启，请先去「设置 → 实验室 → 联网」打开后再拉取模型列表。';
    return;
  }
  const baseCheck = isValidApiBase(baseDraft.value);
  if (!baseCheck.ok) {
    modelFetchError.value = baseCheck.reason;
    return;
  }
  const keyCheck = isValidApiKey(keyDraft.value);
  if (!keyCheck.ok) {
    modelFetchError.value = '请先填写 API Key 再拉取模型列表。';
    return;
  }

  fetchingModels.value = true;
  void playTapFeedback();
  try {
    const res = await fetchCloudModels(baseDraft.value, keyDraft.value, lab.ai.network);
    if (!res.ok) {
      modelFetchError.value = res.error || '拉取模型列表失败，仍可直接在上方手动填写模型名。';
      return;
    }
    modelsCacheDraft.value = res.models;
    modelSearch.value = '';
    modelPickerOpen.value = true;
    modelFetchNotice.value = `已拉取 ${res.models.length} 个模型，点击下方候选即可填入。`;
    if (editingProfileId.value) {
      lab.updateProfileModelsCache(editingProfileId.value, res.models);
    }
  } finally {
    fetchingModels.value = false;
  }
}

function resolveStart(): Step {
  if (props.start === 'warn') return 'warn';
  return props.start === 'key' ? 'key' : 'plan';
}

function backFromWarn() {
  if (props.start === 'warn') {
    close();
    return;
  }
  step.value = 'plan';
}

function backFromKey() {
  if (lab.ai.provider) {
    close();
    return;
  }
  step.value = 'plan';
}

watch(
  () => props.modelValue,
  (open) => {
    if (!open) return;
    dontShow.value = false;
    showKey.value = false;
    loadDraftFromProfile(lab.activeCloudProfile);
    step.value = resolveStart();
  },
  { immediate: true }
);

function close() {
  emit('update:modelValue', false);
  void playTapFeedback();
}

const overlayId = `ai-setup-dialog-${Math.random().toString(36).slice(2, 8)}`;
useBackOverlay(() => props.modelValue, () => close(), {
  id: overlayId,
  priority: 1000,
  scope: 'global'
});
useScrollLock(() => props.modelValue, overlayId);

function toCloud() {
  if (!lab.cloudProfiles.length && !lab.ai.apiKey) {
    const preset = AI_PRESETS[0];
    baseDraft.value = preset.apiBase;
    modelDraft.value = preset.model;
  }
  step.value = 'key';
  void playTapFeedback();
}

function confirmLocal() {
  lab.chooseLocal();
  emit('local', dontShow.value);
  close();
}

/** 剪贴板里常常是一整句「我的 key 是 sk-…」，能抽出 key 就只取 key */
function extractKey(text: string): string {
  const matched = text.match(/sk-[A-Za-z0-9_-]{16,}/);
  return normalizeApiKey(matched ? matched[0] : text);
}

async function pasteKey() {
  const raw = await readClipboard();
  const value = extractKey(raw);
  if (!value) {
    uni.showToast({ title: '剪贴板里没有可用内容，长按输入框粘贴', icon: 'none' });
    return;
  }
  keyDraft.value = value;
  keyError.value = '';
  void playTapFeedback();
}

function submitKey() {
  const cleanName = nameDraft.value.trim() || defaultNamePlaceholder.value;
  const result = lab.saveCloudProfile({
    id: editingProfileId.value || undefined,
    name: cleanName,
    apiKey: keyDraft.value,
    apiBase: baseDraft.value,
    model: normalizeModel(modelDraft.value),
    modelsCache: modelsCacheDraft.value.length ? modelsCacheDraft.value : undefined,
    reasoningEffort: reasoningEffortDraft.value,
    supportsVision: supportsVisionDraft.value
  });
  if (!result.ok) {
    keyError.value = result.reason;
    return;
  }
  if (result.profileId) editingProfileId.value = result.profileId;
  keyError.value = '';
  emit('saved');
  close();
}
</script>

<style scoped>
.ai-mask {
  position: fixed;
  z-index: 1000;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 40rpx 34rpx;
  background: var(--dialog-mask);
  -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-sat));
  backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-sat));
  animation: ai-mask-in 180ms ease both;
}
.ai-panel {
  width: 100%;
  max-width: 680rpx;
  max-height: 86vh;
  overflow-y: auto;
  padding: 28rpx 30rpx 30rpx;
  border-radius: 32rpx;
  border: 1rpx solid var(--line);
  background:
    linear-gradient(158deg, var(--surface-strong), var(--surface) 72%) padding-box,
    linear-gradient(140deg, var(--glass-sheen), rgba(255, 255, 255, .05) 46%, var(--glass-refract)) border-box;
  -webkit-backdrop-filter: blur(var(--glass-blur-strong)) saturate(var(--glass-sat)) brightness(var(--glass-bright));
  backdrop-filter: blur(var(--glass-blur-strong)) saturate(var(--glass-sat)) brightness(var(--glass-bright));
  box-shadow: 0 34rpx 70rpx -30rpx var(--shadow-dark), inset 0 2rpx 0 var(--glass-sheen);
  animation: ai-panel-in 230ms cubic-bezier(.22, 1, .32, 1) both;
}
.ai-top { display: flex; align-items: center; justify-content: space-between; margin-bottom: 16rpx; }
.ai-step { color: var(--text-secondary); font-size: 19rpx; font-weight: 700; letter-spacing: 2rpx; }
.ai-close { display: flex; align-items: center; justify-content: center; width: 52rpx; height: 52rpx; margin: 0; padding: 0; border: 0; border-radius: 50%; background: var(--surface-soft); color: var(--text-secondary); line-height: 1; }
.ai-title { color: var(--text); font-size: 34rpx; font-weight: 780; letter-spacing: .4rpx; }
.ai-sub { margin-top: 12rpx; color: var(--text-secondary); font-size: 22rpx; line-height: 1.62; }

/* 两张方案卡 */
.plan-list { display: flex; flex-direction: column; gap: 14rpx; margin-top: 22rpx; }
.plan { display: flex; align-items: flex-start; gap: 16rpx; width: 100%; margin: 0; padding: 20rpx 18rpx; border-radius: 22rpx; border: 1rpx solid var(--line); background: var(--surface-soft); text-align: left; line-height: 1.4; transition: transform 120ms ease, opacity 160ms ease; }
.plan:active { transform: scale(.985); border-color: var(--accent-ink); }
.plan-icon { flex: none; width: 64rpx; height: 64rpx; display: flex; align-items: center; justify-content: center; border-radius: 18rpx; background: var(--surface-strong); color: var(--accent-ink); }
.plan-icon.is-cloud { color: var(--accent-2); }
.plan-body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 6rpx; }
.plan-head { display: flex; align-items: center; gap: 10rpx; }
.plan-name { color: var(--text); font-size: 27rpx; font-weight: 750; white-space: nowrap; }
.plan-tag { padding: 2rpx 12rpx; border-radius: 999rpx; font-size: 18rpx; font-weight: 700; letter-spacing: .5rpx; }
.plan-tag.is-local { background: rgba(var(--accent-rgb), .16); color: var(--accent-ink); }
.plan-tag.is-cloud { background: rgba(56, 178, 172, .16); color: #2f9c96; }
.plan-desc { color: var(--text); font-size: 22rpx; line-height: 1.55; }
.plan-meta { color: var(--text-secondary); font-size: 20rpx; }

.ai-ghost { width: 100%; height: 76rpx; margin: 20rpx 0 0; padding: 0; border: 0; border-radius: 20rpx; background: transparent; color: var(--text-secondary); font-size: 24rpx; line-height: 76rpx; }
.ai-ghost::after { border: 0; }

/* 本地警告 */
.warn-quote { margin-top: 20rpx; padding: 20rpx 22rpx; border-radius: 18rpx; border-left: 5rpx solid #e0873c; background: rgba(224, 135, 60, .12); color: var(--text); font-size: 24rpx; font-weight: 650; line-height: 1.6; }
.warn-list { display: flex; flex-direction: column; gap: 14rpx; margin-top: 20rpx; }
.warn-item { display: flex; gap: 14rpx; }
.warn-k { flex: 0 0 56rpx; color: var(--text-secondary); font-size: 21rpx; font-weight: 700; letter-spacing: 1rpx; }
.warn-v { flex: 1; color: var(--text-secondary); font-size: 21rpx; line-height: 1.62; }

.warn-check { display: flex; align-items: center; gap: 12rpx; margin-top: 22rpx; padding: 4rpx 2rpx; color: var(--text-secondary); font-size: 21rpx; }
.check-box { flex: none; width: 34rpx; height: 34rpx; display: flex; align-items: center; justify-content: center; border-radius: 9rpx; border: 2rpx solid var(--line); background: var(--surface-soft); color: var(--accent-contrast); }
.check-box.is-on { background: var(--accent); border-color: var(--accent-ink); }

/* 多套配置列表 */
.profiles-block { margin-top: 20rpx; padding: 16rpx; border-radius: 20rpx; border: 1rpx solid var(--line); background: var(--surface-soft); }
.profiles-head { display: flex; align-items: center; justify-content: space-between; gap: 12rpx; }
.profile-new-btn {
  margin: 0;
  padding: 6rpx 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), .42);
  background: var(--surface);
  color: var(--accent-ink);
  font-size: 20rpx;
  font-weight: 720;
  line-height: 1.4;
  transition: transform 120ms ease, opacity 140ms ease;
}
.profile-new-btn::after { border: 0; }
.profile-new-btn:active { transform: scale(.96); opacity: .82; }
.profiles-list { display: flex; flex-direction: column; gap: 10rpx; margin-top: 12rpx; }
.profile-item {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10rpx;
  padding: 12rpx 14rpx;
  border-radius: 16rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  transition: transform 120ms ease, opacity 140ms ease;
}
.profile-item:active { opacity: .88; }
.profile-item.is-editing { border-color: var(--accent-ink); box-shadow: 0 0 0 2rpx var(--glow); }
.profile-item.is-active { background: rgba(var(--accent-rgb), .08); }
.profile-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4rpx; }
.profile-name-row { display: flex; align-items: center; gap: 8rpx; min-width: 0; }
.profile-check {
  flex: none;
  width: 24rpx;
  height: 24rpx;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--accent);
  color: var(--accent-contrast);
}
.profile-name { color: var(--text); font-size: 22rpx; font-weight: 720; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.profile-active-tag { flex: none; padding: 1rpx 10rpx; border-radius: 999rpx; background: rgba(56, 178, 172, .16); color: #2f9c96; font-size: 16rpx; font-weight: 700; }
.profile-vision-tag { flex: none; padding: 1rpx 10rpx; border-radius: 999rpx; font-size: 16rpx; font-weight: 700; }
.profile-vision-tag.is-vision { background: rgba(var(--accent-rgb), .16); color: var(--accent-ink); }
.profile-vision-tag.is-text-only { background: var(--surface-soft); border: 1rpx solid var(--line); color: var(--text-secondary); }
.vision-detect-pill { flex: none; padding: 3rpx 12rpx; border-radius: 999rpx; font-size: 17rpx; font-weight: 700; }
.vision-detect-pill.is-on { background: rgba(58, 166, 117, .15); color: #26845c; }
.vision-detect-pill.is-off { background: var(--surface-soft); border: 1rpx solid var(--line); color: var(--text-secondary); }
.profile-meta { color: var(--text-secondary); font-size: 18rpx; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.profile-ops { flex: none; display: flex; align-items: center; gap: 6rpx; }
.profile-op-btn {
  margin: 0;
  padding: 5rpx 12rpx;
  border-radius: 10rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 18rpx;
  font-weight: 650;
  line-height: 1.35;
}
.profile-op-btn::after { border: 0; }
.profile-op-btn.is-danger { color: #d9556d; border-color: rgba(217, 85, 109, .3); background: rgba(217, 85, 109, .08); }
.profile-confirm-row {
  width: 100%;
  margin-top: 4rpx;
  padding-top: 10rpx;
  border-top: 1rpx dashed var(--line);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10rpx;
}
.profile-confirm-text { flex: 1; min-width: 0; color: #c84b66; font-size: 19rpx; font-weight: 650; }
.profile-confirm-actions { flex: none; display: flex; gap: 8rpx; }
.profile-confirm-btn {
  margin: 0;
  padding: 5rpx 14rpx;
  border-radius: 10rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 18rpx;
  font-weight: 680;
  line-height: 1.35;
}
.profile-confirm-btn::after { border: 0; }
.profile-confirm-btn.is-danger { border-color: #d9556d; background: #d9556d; color: #fff; }
.profiles-empty { margin-top: 10rpx; color: var(--text-secondary); font-size: 19rpx; line-height: 1.5; }

.editor-head { margin-top: 18rpx; }
.editor-badge {
  display: inline-block;
  padding: 4rpx 14rpx;
  border-radius: 999rpx;
  background: rgba(var(--accent-rgb), .14);
  color: var(--accent-ink);
  font-size: 18rpx;
  font-weight: 720;
}
.editor-badge.is-new { background: rgba(56, 178, 172, .16); color: #2f9c96; }

.field { margin-top: 20rpx; }
.field-compact { margin-top: 12rpx; }
.preset-block { margin-top: 20rpx; }
.preset-row { display: flex; flex-wrap: wrap; gap: 10rpx; margin-top: 10rpx; }
.preset-chip {
  margin: 0;
  padding: 9rpx 18rpx;
  border: 1rpx solid var(--line);
  border-radius: 999rpx;
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 20rpx;
  line-height: 1.4;
  transition: transform 120ms ease, opacity 160ms ease;
}
.preset-chip::after { border: 0; }
.preset-chip:active { transform: scale(.96); }
.preset-chip.is-on {
  background: linear-gradient(135deg, rgba(var(--accent-rgb), .18), rgba(56, 178, 172, .14));
  border-color: var(--accent-ink);
  color: var(--text);
  font-weight: 700;
}
.preset-note { line-height: 1.5; }
.field-head { display: flex; align-items: center; justify-content: space-between; gap: 10rpx; }
.field-label { color: var(--text); font-size: 22rpx; font-weight: 700; }
.field-tools { display: flex; align-items: center; gap: 6rpx; }
.field-tool { margin: 0; padding: 0 10rpx; border: 0; background: transparent; color: var(--accent-ink); font-size: 20rpx; line-height: 1.4; }
.field-tool::after { border: 0; }
.field-input { width: 100%; height: 82rpx; margin-top: 10rpx; padding: 0 22rpx; box-sizing: border-box; border-radius: 18rpx; border: 1rpx solid var(--line); background: var(--surface-soft); color: var(--text); font-size: 23rpx; }
.field-ph { color: var(--text-secondary); opacity: .6; }
.field-hint { display: block; margin-top: 8rpx; color: var(--text-secondary); font-size: 19rpx; line-height: 1.5; }

/* 自动拉取模型 */
.fetch-models-btn {
  margin: 0;
  padding: 6rpx 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), .42);
  background: rgba(var(--accent-rgb), .12);
  color: var(--accent-ink);
  font-size: 19rpx;
  font-weight: 700;
  line-height: 1.35;
  transition: transform 120ms ease, opacity 140ms ease;
}
.fetch-models-btn::after { border: 0; }
.fetch-models-btn:active { transform: scale(.96); }
.fetch-models-btn[disabled] { opacity: .6; }
.model-fetch-msg { margin-top: 10rpx; padding: 10rpx 14rpx; border-radius: 12rpx; font-size: 19rpx; line-height: 1.45; }
.model-fetch-msg.is-ok { background: rgba(58, 166, 117, .14); color: #26845c; }
.model-fetch-msg.is-error { background: rgba(217, 85, 109, .12); color: #c84058; }
.model-picker-toggle-row { margin-top: 10rpx; }
.model-picker-toggle {
  width: 100%;
  margin: 0;
  padding: 10rpx 14rpx;
  border-radius: 12rpx;
  border: 1rpx dashed rgba(var(--accent-rgb), .42);
  background: var(--surface-soft);
  color: var(--accent-ink);
  font-size: 19rpx;
  font-weight: 680;
  line-height: 1.4;
}
.model-picker-toggle::after { border: 0; }
.model-picker-panel {
  margin-top: 10rpx;
  padding: 14rpx;
  border-radius: 16rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  display: flex;
  flex-direction: column;
  gap: 10rpx;
}
.model-search-input {
  width: 100%;
  height: 68rpx;
  padding: 0 18rpx;
  box-sizing: border-box;
  border-radius: 12rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text);
  font-size: 21rpx;
}
.model-filter-bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8rpx; }
.model-filter-pill {
  margin: 0;
  padding: 5rpx 14rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text-secondary);
  font-size: 18rpx;
  font-weight: 650;
  line-height: 1.35;
}
.model-filter-pill::after { border: 0; }
.model-filter-pill.is-on { border-color: var(--accent-ink); background: rgba(var(--accent-rgb), .14); color: var(--accent-ink); }
.model-filter-count { color: var(--text-secondary); font-size: 17rpx; font-variant-numeric: tabular-nums; }
.model-list { max-height: 300rpx; overflow-y: auto; display: flex; flex-direction: column; gap: 6rpx; }
.model-option {
  display: flex;
  align-items: center;
  gap: 8rpx;
  width: 100%;
  margin: 0;
  padding: 11rpx 14rpx;
  border-radius: 12rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text);
  text-align: left;
  line-height: 1.35;
}
.model-option::after { border: 0; }
.model-option.is-selected {
  border-color: var(--accent-ink);
  background: rgba(var(--accent-rgb), .12);
  color: var(--accent-ink);
  font-weight: 700;
}
.model-option-id { flex: 1; min-width: 0; font-size: 20rpx; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; word-break: break-all; }
.model-option-tag.is-vision {
  flex: none;
  padding: 1rpx 8rpx;
  border-radius: 999rpx;
  background: rgba(var(--accent-rgb), .14);
  color: var(--accent-ink);
  font-size: 16rpx;
  font-weight: 680;
}
.model-option-tag.is-nonchat {
  flex: none;
  padding: 1rpx 8rpx;
  border-radius: 999rpx;
  background: rgba(224, 135, 60, .16);
  color: #b8620c;
  font-size: 16rpx;
  font-weight: 650;
}
.model-list-empty { padding: 14rpx 8rpx; color: var(--text-secondary); font-size: 19rpx; line-height: 1.5; text-align: center; }

.field-error { margin-top: 14rpx; padding: 12rpx 18rpx; border-radius: 14rpx; background: rgba(217, 85, 109, .14); color: #d9556d; font-size: 21rpx; }
.field-warn { margin-top: 14rpx; padding: 12rpx 18rpx; border-radius: 14rpx; background: rgba(224, 135, 60, .13); color: #d98332; font-size: 21rpx; line-height: 1.5; }
.field-warn.is-alert { background: rgba(217, 85, 109, .12); color: #c85b6e; font-weight: 650; }

.ai-actions { display: flex; gap: 14rpx; margin-top: 24rpx; }
.ai-button { flex: 1; height: 84rpx; margin: 0; padding: 0; border-radius: 22rpx; border: 1rpx solid transparent; font-size: 26rpx; font-weight: 700; line-height: 84rpx; text-align: center; transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.14s ease; }
.ai-button::after { border: 0; }
.ai-button:active { transform: scale(.96); }
.ai-button.ghost { flex: 0 0 180rpx; background: var(--surface-soft); border-color: var(--line); color: var(--text-secondary); }
.ai-button.primary { background: linear-gradient(135deg, var(--accent), var(--accent-2)); color: var(--accent-contrast); box-shadow: 8rpx 12rpx 24rpx var(--glow); }
.ai-foot { margin-top: 16rpx; color: var(--text-secondary); font-size: 19rpx; line-height: 1.6; opacity: .82; }
@keyframes ai-mask-in { from { opacity: 0; } to { opacity: 1; } }
@keyframes ai-panel-in {
  from { opacity: 0; transform: translateY(26rpx) scale(.95); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}
</style>

<style>
html[data-theme="dark"] .ai-setup-mask .profile-active-tag,
html.has-photo.photo-dark .ai-setup-mask .profile-active-tag,
html[data-theme="dark"] .ai-setup-mask .editor-badge.is-new,
html.has-photo.photo-dark .ai-setup-mask .editor-badge.is-new {
  background: rgba(56, 178, 172, .24);
  color: #7ee3dc;
}
html[data-theme="dark"] .ai-setup-mask .model-fetch-msg.is-ok,
html.has-photo.photo-dark .ai-setup-mask .model-fetch-msg.is-ok,
html[data-theme="dark"] .ai-setup-mask .vision-detect-pill.is-on,
html.has-photo.photo-dark .ai-setup-mask .vision-detect-pill.is-on {
  background: rgba(67, 182, 141, .2);
  color: #8ee8c6;
}
html[data-theme="dark"] .ai-setup-mask .model-fetch-msg.is-error,
html.has-photo.photo-dark .ai-setup-mask .model-fetch-msg.is-error,
html[data-theme="dark"] .ai-setup-mask .profile-confirm-text,
html.has-photo.photo-dark .ai-setup-mask .profile-confirm-text {
  color: #ff9eb0;
}
html[data-theme="dark"] .ai-setup-mask .model-option-tag.is-nonchat,
html.has-photo.photo-dark .ai-setup-mask .model-option-tag.is-vision {
  flex: none;
  padding: 1rpx 8rpx;
  border-radius: 999rpx;
  background: rgba(var(--accent-rgb), .14);
  color: var(--accent-ink);
  font-size: 16rpx;
  font-weight: 680;
}
.model-option-tag.is-nonchat {
  background: rgba(246, 178, 92, .22);
  color: #ffc57c;
}
html.glass-off .ai-setup-mask .ai-panel {
  background: var(--surface-strong);
}
html.is-wide .ai-setup-mask .ai-panel {
  max-width: 760rpx;
}
</style>
