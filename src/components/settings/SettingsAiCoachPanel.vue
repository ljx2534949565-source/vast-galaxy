<template>
  <view class="settings-ai-coach">
    <view class="aic-head">
      <view class="aic-title-wrap">
        <view class="aic-title">AI 私教与任务复杂度</view>
        <view class="aic-copy">按需开关能力与工具定义，越轻量越省 Token</view>
      </view>
      <view class="aic-status-wrap">
        <view class="aic-status-badge" :class="{ 'is-custom': settings.aiComplexityPreset === 'custom' }">
          {{ aiPresetBadgeLabel }}
        </view>
        <text class="aic-tool-summary">已开启 {{ settings.activeAiToolCount }}/{{ AI_ALL_TOOL_IDS.length }} 项工具</text>
      </view>
    </view>

    <!-- 1. 全局 AI 悬浮球开关 -->
    <view class="aic-orb-row" role="switch" :aria-checked="settings.aiOrbEnabled" aria-label="全局 AI 悬浮球开关" @click="toggleAiOrb">
      <view class="aic-row-copy">
        <text class="aic-row-name">全局 AI 悬浮球</text>
        <text class="aic-row-sub">默认右侧中上停靠，不遮挡音乐球与错词球</text>
      </view>
      <view class="toggle" :class="{ on: settings.aiOrbEnabled }"><view class="toggle-knob" /></view>
    </view>

    <!-- 2. 顶部三档快速切换胶囊 -->
    <view class="aic-preset-row">
      <button
        v-for="preset in AI_PRESET_LIST"
        :key="preset.id"
        class="aic-preset-chip"
        :class="{ active: settings.aiComplexityPreset === preset.id }"
        :aria-pressed="settings.aiComplexityPreset === preset.id"
        @click="pickAiPreset(preset.id)"
      >
        <text class="aic-preset-label">{{ preset.label }}</text>
        <text class="aic-preset-count">{{ presetToolCount(preset.id) }}/{{ AI_ALL_TOOL_IDS.length }} 工具</text>
      </button>
    </view>
    <view class="aic-preset-subtitle">{{ activeAiPresetSubtitle }}</view>

    <!-- 0 工具安心提示 -->
    <view v-if="settings.activeAiToolCount === 0" class="aic-zero-tip">
      <AppIcon name="check" :size="15" />
      <text>已彻底卸载全部工具定义，零额外 Token 消耗</text>
    </view>

    <!-- 2.5 AI 输出长度上限 -->
    <view class="aic-len-section">
      <view class="aic-len-head">
        <text class="aic-row-name">AI 输出长度上限</text>
        <text class="aic-status-badge aic-len-badge" :class="{ 'is-custom': settings.aiOutputLength === 'custom' }">
          {{ aiOutputLengthBadgeLabel }}
        </text>
      </view>

      <view class="aic-len-row">
        <button
          v-for="spec in AI_OUTPUT_LENGTH_PRESETS"
          :key="spec.id"
          class="aic-len-chip"
          :class="{ active: settings.aiOutputLength === spec.id }"
          :aria-pressed="settings.aiOutputLength === spec.id"
          @click="pickAiOutputLength(spec.id)"
        >
          <text class="aic-len-label">{{ spec.label }}</text>
          <text class="aic-len-tokens">{{ spec.cloudMaxTokens }}</text>
        </button>
      </view>
      <view class="aic-len-note">高思考链模型建议设 16384–65536；若接口不支持超限将自动回落 16384 重试</view>

      <view class="aic-len-custom-row">
        <text class="aic-len-custom-label">自定义上限</text>
        <input
          v-model="aiMaxTokensDraft"
          class="aic-len-input"
          type="number"
          :placeholder="`${AI_OUTPUT_LENGTH_MIN}–${AI_OUTPUT_LENGTH_MAX}`"
          @blur="commitAiMaxTokens"
          @confirm="commitAiMaxTokens"
        />
        <button class="aic-len-apply" @click="commitAiMaxTokens">应用</button>
      </view>
      <view class="aic-len-summary">
        云端 {{ settings.resolvedCloudMaxTokens('chat') }} tokens · 本地 {{ settings.resolvedLocalPredict }} tokens（范围 {{ AI_OUTPUT_LENGTH_MIN }}–{{ AI_OUTPUT_LENGTH_MAX }}）
      </view>
    </view>

    <!-- 3. 可折叠展开的「深度自定义各项能力」区域 -->
    <button
      class="aic-fold-btn"
      :aria-expanded="showAiDeepCustom"
      @click="toggleAiDeepCustom"
    >
      <text class="aic-fold-title">深度自定义各项能力</text>
      <text class="aic-fold-meta">{{ showAiDeepCustom ? '收起' : '展开' }}</text>
      <view class="aic-fold-arrow" :class="{ 'is-open': showAiDeepCustom }">
        <AppIcon name="back" :size="13" />
      </view>
    </button>

    <view v-if="showAiDeepCustom" class="aic-deep-panel">
      <view class="aic-group">
        <view class="aic-group-title">出题工坊</view>
        <view class="aic-item" role="switch" :aria-checked="settings.aiFeatures.examCustomEnabled" @click="toggleAiFeature('examCustomEnabled')">
          <view class="aic-row-copy">
            <text class="aic-row-name">弹出自定义选项卡</text>
            <text class="aic-row-sub">关闭后点生成直接一键出题</text>
          </view>
          <view class="toggle aic-toggle-sm" :class="{ on: settings.aiFeatures.examCustomEnabled }"><view class="toggle-knob" /></view>
        </view>
        <view class="aic-item" role="switch" :aria-checked="settings.aiFeatures.examEmbedMistakes" @click="toggleAiFeature('examEmbedMistakes')">
          <view class="aic-row-copy">
            <text class="aic-row-name">自动埋入错词 / 宿敌 / 僻义</text>
            <text class="aic-row-sub">将薄弱词汇自然融入新生成真题</text>
          </view>
          <view class="toggle aic-toggle-sm" :class="{ on: settings.aiFeatures.examEmbedMistakes }"><view class="toggle-knob" /></view>
        </view>
        <view class="aic-item" role="switch" :aria-checked="settings.aiFeatures.examAntiRepeat" @click="toggleAiFeature('examAntiRepeat')">
          <view class="aic-row-copy">
            <text class="aic-row-name">近 10 篇标题避重 + 论证结构轮换</text>
            <text class="aic-row-sub">避免题材与篇章结构雷同</text>
          </view>
          <view class="toggle aic-toggle-sm" :class="{ on: settings.aiFeatures.examAntiRepeat }"><view class="toggle-knob" /></view>
        </view>
        <view class="aic-item" role="switch" :aria-checked="settings.aiFeatures.webSearchLore" @click="toggleAiFeature('webSearchLore')">
          <view class="aic-row-copy">
            <text class="aic-row-name">角色 / 世界观联网查设</text>
            <text class="aic-row-sub">受联网总开关 + 搜索 Key 双重门控，命中本地卡不重复查</text>
          </view>
          <view class="toggle aic-toggle-sm" :class="{ on: settings.aiFeatures.webSearchLore }"><view class="toggle-knob" /></view>
        </view>
      </view>

      <view class="aic-group">
        <view class="aic-group-title">视野与学情感知</view>
        <view class="aic-item" role="switch" :aria-checked="settings.aiFeatures.aiCurrentContext" @click="toggleAiFeature('aiCurrentContext')">
          <view class="aic-row-copy">
            <text class="aic-row-name">感知当前页面与在刷单词 / 题目</text>
            <text class="aic-row-sub">让悬浮球直接看懂你停在哪一题</text>
          </view>
          <view class="toggle aic-toggle-sm" :class="{ on: settings.aiFeatures.aiCurrentContext }"><view class="toggle-knob" /></view>
        </view>
        <view class="aic-item" role="switch" :aria-checked="settings.aiFeatures.aiStudyHistory" @click="toggleAiFeature('aiStudyHistory')">
          <view class="aic-row-copy">
            <text class="aic-row-name">注入热力图 / 宿敌 / 真题战绩等长期学情</text>
            <text class="aic-row-sub">提供更贴合薄弱点的复习建议</text>
          </view>
          <view class="toggle aic-toggle-sm" :class="{ on: settings.aiFeatures.aiStudyHistory }"><view class="toggle-knob" /></view>
        </view>
      </view>

      <view class="aic-group">
        <view class="aic-group-title">软件内工具箱</view>

        <view class="aic-tool-group">
          <view class="aic-item aic-item-head" role="switch" :aria-checked="settings.aiFeatures.aiReadToolsEnabled" @click="toggleAiFeature('aiReadToolsEnabled')">
            <view class="aic-row-copy">
              <text class="aic-row-name">只读与检索工具组（{{ AI_READ_TOOL_IDS.length }} 项）</text>
              <text class="aic-row-sub">{{ settings.aiFeatures.aiReadToolsEnabled ? '已开启 · 按下方勾选挂载工具定义' : '已关闭 · 子项显灰但保留勾选记忆' }}</text>
            </view>
            <view class="toggle aic-toggle-sm" :class="{ on: settings.aiFeatures.aiReadToolsEnabled }"><view class="toggle-knob" /></view>
          </view>
          <view class="aic-tool-sublist" :class="{ 'is-group-off': !settings.aiFeatures.aiReadToolsEnabled }">
            <view
              v-for="toolId in AI_READ_TOOL_IDS"
              :key="toolId"
              class="aic-tool-item"
              role="switch"
              :aria-checked="settings.aiFeatures.aiEnabledTools[toolId]"
              @click="toggleAiTool(toolId)"
            >
              <view class="aic-row-copy">
                <text class="aic-tool-name">{{ AI_TOOL_META[toolId].label }}</text>
                <text class="aic-row-sub">{{ AI_TOOL_META[toolId].description }}</text>
              </view>
              <view class="toggle aic-toggle-xs" :class="{ on: settings.aiFeatures.aiEnabledTools[toolId] }"><view class="toggle-knob" /></view>
            </view>
          </view>
        </view>

        <view class="aic-tool-group">
          <view class="aic-item aic-item-head" role="switch" :aria-checked="settings.aiFeatures.aiWriteToolsEnabled" @click="toggleAiFeature('aiWriteToolsEnabled')">
            <view class="aic-row-copy">
              <text class="aic-row-name">写入操作工具组（{{ AI_WRITE_TOOL_IDS.length }} 项）</text>
              <text class="aic-row-sub">{{ settings.aiFeatures.aiWriteToolsEnabled ? '已开启 · 所有写入均附带撤销按钮' : '已关闭 · 子项显灰但保留勾选记忆' }}</text>
            </view>
            <view class="toggle aic-toggle-sm" :class="{ on: settings.aiFeatures.aiWriteToolsEnabled }"><view class="toggle-knob" /></view>
          </view>
          <view class="aic-tool-sublist" :class="{ 'is-group-off': !settings.aiFeatures.aiWriteToolsEnabled }">
            <view
              v-for="toolId in AI_WRITE_TOOL_IDS"
              :key="toolId"
              class="aic-tool-item"
              role="switch"
              :aria-checked="settings.aiFeatures.aiEnabledTools[toolId]"
              @click="toggleAiTool(toolId)"
            >
              <view class="aic-row-copy">
                <text class="aic-tool-name">{{ AI_TOOL_META[toolId].label }}</text>
                <text class="aic-row-sub">{{ AI_TOOL_META[toolId].description }}</text>
              </view>
              <view class="toggle aic-toggle-xs" :class="{ on: settings.aiFeatures.aiEnabledTools[toolId] }"><view class="toggle-knob" /></view>
            </view>
          </view>
        </view>
      </view>
    </view>

    <!-- 4. 可选联网搜索 API 配置区 -->
    <button
      class="aic-fold-btn aic-ws-fold"
      :aria-expanded="showWebSearchConfig"
      @click="toggleWebSearchConfig"
    >
      <text class="aic-fold-title">联网搜索 API 配置（可选）</text>
      <text class="aic-fold-meta">{{ settings.webSearchEnabled ? webSearchProviderLabel : '未启用' }}</text>
      <view class="aic-fold-arrow" :class="{ 'is-open': showWebSearchConfig }">
        <AppIcon name="back" :size="13" />
      </view>
    </button>

    <view v-if="showWebSearchConfig" class="aic-ws-panel">
      <view class="aic-item" role="switch" :aria-checked="settings.webSearchEnabled" aria-label="启用联网搜索开关" @click="toggleWebSearchEnabled">
        <view class="aic-row-copy">
          <text class="aic-row-name">启用联网搜索</text>
          <text class="aic-row-sub">开启后可供全屏对话、悬浮球联网搜索与出题查设共同使用</text>
        </view>
        <view class="toggle aic-toggle-sm" :class="{ on: settings.webSearchEnabled }"><view class="toggle-knob" /></view>
      </view>

      <view v-if="!lab.ai.network" class="aic-ws-warn">
        <text>当前「实验室 → 联网」总开关已关闭，请先开启联网总开关后方可发出外部搜索请求。</text>
      </view>

      <view class="aic-ws-field">
        <text class="aic-ws-label">服务商</text>
        <view class="aic-ws-providers">
          <button
            v-for="item in WEB_SEARCH_PROVIDERS"
            :key="item.id"
            class="aic-ws-chip"
            :class="{ active: settings.webSearchProvider === item.id }"
            :aria-pressed="settings.webSearchProvider === item.id"
            @click="pickWebSearchProvider(item.id)"
          >{{ item.label }}</button>
        </view>
      </view>

      <view class="aic-ws-field">
        <text class="aic-ws-label">
          接口地址{{ settings.webSearchProvider === 'custom' ? '（必填）' : '（留空使用默认）' }}
        </text>
        <input
          v-model="wsEndpointDraft"
          class="aic-ws-input"
          type="text"
          :placeholder="wsEndpointPlaceholder"
          @blur="commitWebSearchFields"
        />
      </view>

      <view class="aic-ws-field">
        <text class="aic-ws-label">API Key（仅存本机，不随备份导出）</text>
        <input
          v-model="wsKeyDraft"
          class="aic-ws-input"
          password
          placeholder="输入搜索服务 API Key"
          @blur="commitWebSearchFields"
        />
      </view>

      <view class="aic-ws-actions">
        <button
          class="aic-ws-test-btn"
          :disabled="wsTesting"
          @click="onTestWebSearch"
        >{{ wsTesting ? '测试中…' : '测试连通' }}</button>
      </view>

      <view
        v-if="wsTestResult"
        class="aic-ws-result"
        :class="wsTestResult.ok ? 'is-ok' : 'is-fail'"
      >
        {{ wsTestResult.text }}
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import { useLabStore } from '@/stores/lab';
import { useSettingsStore } from '@/stores/settings';
import {
  AI_ALL_TOOL_IDS,
  AI_COMPLEXITY_PRESETS,
  AI_OUTPUT_LENGTH_MAX,
  AI_OUTPUT_LENGTH_MIN,
  AI_OUTPUT_LENGTH_PRESETS,
  AI_READ_TOOL_IDS,
  AI_TOOL_META,
  AI_WRITE_TOOL_IDS,
  countActiveAiTools,
  type AiFeatureFlags,
  type AiOutputLengthPreset,
  type AiToolId,
  type WebSearchProvider
} from '@/utils/aiComplexity';
import { playTapFeedback } from '@/utils/feedback';
import { DEFAULT_SEARCH_ENDPOINTS, testWebSearchConnection } from '@/utils/webSearch';

const settings = useSettingsStore();
const lab = useLabStore();

const AI_PRESET_LIST = [
  AI_COMPLEXITY_PRESETS.lite,
  AI_COMPLEXITY_PRESETS.standard,
  AI_COMPLEXITY_PRESETS.pro
] as const;

const WEB_SEARCH_PROVIDERS: ReadonlyArray<{ id: WebSearchProvider; label: string }> = [
  { id: 'tavily', label: 'Tavily' },
  { id: 'bocha', label: '博查 (Bocha)' },
  { id: 'serper', label: 'Serper' },
  { id: 'custom', label: '自定义 JSON' }
];

const showAiDeepCustom = ref(false);
const showWebSearchConfig = ref(false);
const wsEndpointDraft = ref(settings.webSearchEndpoint || '');
const wsKeyDraft = ref(settings.webSearchKey || '');
const wsTesting = ref(false);
const wsTestResult = ref<{ ok: boolean; text: string } | null>(null);
const aiMaxTokensDraft = ref(String(settings.aiMaxTokens));

watch(() => settings.aiMaxTokens, (val) => { aiMaxTokensDraft.value = String(val); });
watch(() => settings.webSearchEndpoint, (val) => { wsEndpointDraft.value = val || ''; });
watch(() => settings.webSearchKey, (val) => { wsKeyDraft.value = val || ''; });

const aiOutputLengthBadgeLabel = computed(() => {
  const cur = settings.aiOutputLength;
  if (cur === 'custom') return '自定义';
  const hit = AI_OUTPUT_LENGTH_PRESETS.find((item) => item.id === cur);
  return hit ? `${hit.label} (${hit.cloudMaxTokens})` : '标准';
});

const aiPresetBadgeLabel = computed(() => {
  const p = settings.aiComplexityPreset;
  if (p === 'custom') return '自定义';
  return AI_COMPLEXITY_PRESETS[p].label;
});

const activeAiPresetSubtitle = computed(() => {
  const p = settings.aiComplexityPreset;
  if (p === 'custom') {
    return `已进入自定义微调模式 · 当前激活 ${settings.activeAiToolCount}/${AI_ALL_TOOL_IDS.length} 项工具定义`;
  }
  return AI_COMPLEXITY_PRESETS[p].subtitle;
});

const webSearchProviderLabel = computed(
  () => WEB_SEARCH_PROVIDERS.find((item) => item.id === settings.webSearchProvider)?.label ?? 'Tavily'
);

const wsEndpointPlaceholder = computed(() =>
  DEFAULT_SEARCH_ENDPOINTS[settings.webSearchProvider] || '请输入自定义搜索 JSON 接口地址'
);

function presetToolCount(id: 'lite' | 'standard' | 'pro'): number {
  return countActiveAiTools(AI_COMPLEXITY_PRESETS[id].features);
}

function pickAiOutputLength(id: Exclude<AiOutputLengthPreset, 'custom'>) {
  settings.setAiOutputLength(id);
  aiMaxTokensDraft.value = String(settings.aiMaxTokens);
  void playTapFeedback();
}

function commitAiMaxTokens() {
  const raw = Number(String(aiMaxTokensDraft.value).trim());
  if (!Number.isFinite(raw) || raw <= 0) {
    aiMaxTokensDraft.value = String(settings.aiMaxTokens);
    return;
  }
  settings.setAiMaxTokens(raw);
  aiMaxTokensDraft.value = String(settings.aiMaxTokens);
  void playTapFeedback();
}

function toggleAiOrb() {
  settings.setAiOrbEnabled(!settings.aiOrbEnabled);
  void playTapFeedback();
}

function pickAiPreset(id: 'lite' | 'standard' | 'pro') {
  settings.setAiComplexityPreset(id);
  void playTapFeedback();
}

function toggleAiDeepCustom() {
  showAiDeepCustom.value = !showAiDeepCustom.value;
  void playTapFeedback();
}

function toggleWebSearchConfig() {
  showWebSearchConfig.value = !showWebSearchConfig.value;
  void playTapFeedback();
}

function toggleAiFeature(key: Exclude<keyof AiFeatureFlags, 'aiEnabledTools'>) {
  settings.setAiFeature(key, !settings.aiFeatures[key]);
  void playTapFeedback();
}

function toggleAiTool(toolId: AiToolId) {
  settings.setAiToolEnabled(toolId, !settings.aiFeatures.aiEnabledTools[toolId]);
  void playTapFeedback();
}

function toggleWebSearchEnabled() {
  settings.setWebSearchConfig({ webSearchEnabled: !settings.webSearchEnabled });
  wsTestResult.value = null;
  void playTapFeedback();
}

function pickWebSearchProvider(provider: WebSearchProvider) {
  if (settings.webSearchProvider === provider) return;
  const prevDefault = DEFAULT_SEARCH_ENDPOINTS[settings.webSearchProvider] || '';
  const currentDraft = wsEndpointDraft.value.trim();
  const nextEndpoint = (!currentDraft || currentDraft === prevDefault) ? '' : currentDraft;
  wsEndpointDraft.value = nextEndpoint;
  settings.setWebSearchConfig({ webSearchProvider: provider, webSearchEndpoint: nextEndpoint });
  wsTestResult.value = null;
  void playTapFeedback();
}

function commitWebSearchFields() {
  settings.setWebSearchConfig({
    webSearchEndpoint: wsEndpointDraft.value.trim(),
    webSearchKey: wsKeyDraft.value.trim()
  });
}

async function onTestWebSearch() {
  if (wsTesting.value) return;
  commitWebSearchFields();
  wsTestResult.value = null;
  if (!lab.ai.network) {
    wsTestResult.value = { ok: false, text: '测试未发起：请先开启「实验室 → 联网」总开关。' };
    return;
  }
  if (!settings.webSearchEnabled) {
    wsTestResult.value = { ok: false, text: '测试未发起：请先开启上方的「启用联网搜索」开关。' };
    return;
  }
  wsTesting.value = true;
  try {
    const res = await testWebSearchConnection({
      networkEnabled: lab.ai.network,
      webSearchEnabled: settings.webSearchEnabled,
      provider: settings.webSearchProvider,
      endpoint: settings.webSearchEndpoint,
      apiKey: settings.webSearchKey
    });
    if (res.ok) {
      const preview = res.summary.length > 60 ? `${res.summary.slice(0, 60)}…` : res.summary;
      wsTestResult.value = { ok: true, text: `连通成功：${preview}` };
    } else {
      wsTestResult.value = { ok: false, text: res.error || '连通失败，请检查接口地址与 API Key。' };
    }
  } catch (err) {
    wsTestResult.value = { ok: false, text: `测试异常：${(err as Error)?.message ?? String(err)}` };
  } finally {
    wsTesting.value = false;
  }
}
</script>

<style scoped>
.settings-ai-coach { padding: 20rpx 2rpx 12rpx; }
.aic-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16rpx; }
.aic-title-wrap { flex: 1; min-width: 0; }
.aic-title { color: var(--text); font-size: 27rpx; font-weight: 740; }
.aic-copy { margin-top: 6rpx; color: var(--text-secondary); font-size: 20rpx; line-height: 1.45; }
.aic-status-wrap { flex: 0 0 auto; display: flex; flex-direction: column; align-items: flex-end; gap: 6rpx; }
.aic-status-badge {
  padding: 6rpx 16rpx;
  border-radius: 999rpx;
  background: var(--surface-soft);
  border: 1rpx solid var(--line);
  color: var(--accent-ink);
  font-size: 20rpx;
  font-weight: 740;
  white-space: nowrap;
}
.aic-status-badge.is-custom {
  border-color: rgba(235, 148, 56, .5);
  background: rgba(235, 148, 56, .16);
  color: #c26a12;
}
.aic-tool-summary { color: var(--text-secondary); font-size: 18rpx; font-weight: 650; font-variant-numeric: tabular-nums; white-space: nowrap; }
.aic-orb-row {
  display: flex;
  align-items: center;
  gap: 16rpx;
  margin-top: 18rpx;
  padding: 18rpx 20rpx;
  border-radius: 18rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.aic-orb-row:active { transform: scale(.985); }
.aic-orb-row:active .toggle { transform: scale(.94); }
.aic-row-copy { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4rpx; }
.aic-row-name { color: var(--text); font-size: 24rpx; font-weight: 700; line-height: 1.35; }
.aic-row-sub { color: var(--text-secondary); font-size: 19rpx; line-height: 1.45; }
.toggle { position: relative; flex: 0 0 auto; width: 92rpx; height: 54rpx; border-radius: 999rpx; background: rgba(126, 143, 167, .34); box-shadow: inset 0 2rpx 6rpx var(--shadow-dark); transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), background 200ms ease, box-shadow 200ms ease; }
.toggle:active { transform: scale(.94); }
.toggle.on { background: linear-gradient(135deg, var(--accent), var(--accent-2)); }
.toggle-knob { position: absolute; top: 5rpx; left: 5rpx; width: 44rpx; height: 44rpx; border-radius: 50%; background: #fff; box-shadow: 0 2rpx 8rpx rgba(12, 18, 30, .22); transition: transform 200ms cubic-bezier(.32, .72, .24, 1); }
.toggle.on .toggle-knob { transform: translateX(38rpx); }
.aic-toggle-sm { width: 78rpx; height: 46rpx; }
.aic-toggle-sm .toggle-knob { top: 4rpx; left: 4rpx; width: 38rpx; height: 38rpx; }
.aic-toggle-sm.on .toggle-knob { transform: translateX(32rpx); }
.aic-toggle-xs { width: 68rpx; height: 40rpx; }
.aic-toggle-xs .toggle-knob { top: 4rpx; left: 4rpx; width: 32rpx; height: 32rpx; }
.aic-toggle-xs.on .toggle-knob { transform: translateX(28rpx); }
.aic-preset-row { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10rpx; margin-top: 18rpx; }
.aic-preset-chip {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4rpx;
  min-height: 82rpx;
  margin: 0;
  padding: 12rpx 8rpx;
  border-radius: 18rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  line-height: 1.25;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.14s ease;
}
.aic-preset-chip::after { border: 0; }
.aic-preset-chip:active { transform: scale(.95); }
.aic-preset-chip.active {
  border-color: var(--accent-ink);
  background: var(--accent-gradient-soft);
  color: var(--accent-ink);
  box-shadow: 0 0 0 3rpx var(--glow);
}
.aic-preset-label { font-size: 22rpx; font-weight: 740; white-space: nowrap; }
.aic-preset-count { font-size: 17rpx; opacity: .82; font-variant-numeric: tabular-nums; white-space: nowrap; }
.aic-preset-subtitle { margin-top: 12rpx; color: var(--text-secondary); font-size: 20rpx; line-height: 1.5; padding: 0 4rpx; }
.aic-zero-tip {
  display: flex;
  align-items: center;
  gap: 8rpx;
  margin-top: 14rpx;
  padding: 12rpx 16rpx;
  border-radius: 14rpx;
  border: 1rpx solid rgba(67, 182, 141, .34);
  background: rgba(67, 182, 141, .12);
  color: #248462;
  font-size: 20rpx;
  font-weight: 680;
  line-height: 1.4;
}
.aic-len-section {
  margin-top: 18rpx;
  padding: 18rpx;
  border-radius: 18rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  display: flex;
  flex-direction: column;
  gap: 12rpx;
}
.aic-len-head { display: flex; align-items: center; justify-content: space-between; gap: 12rpx; }
.aic-len-badge { font-size: 18rpx; padding: 4rpx 14rpx; }
.aic-len-row { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10rpx; }
.aic-len-chip {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3rpx;
  min-height: 76rpx;
  margin: 0;
  padding: 10rpx 8rpx;
  border-radius: 14rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text-secondary);
  line-height: 1.25;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.14s ease;
}
.aic-len-chip::after { border: 0; }
.aic-len-chip:active { transform: scale(.95); }
.aic-len-chip.active {
  border-color: var(--accent-ink);
  background: var(--accent-gradient-soft);
  color: var(--accent-ink);
  box-shadow: 0 0 0 3rpx var(--glow);
}
.aic-len-label { font-size: 22rpx; font-weight: 740; white-space: nowrap; }
.aic-len-tokens { font-size: 17rpx; opacity: .82; font-variant-numeric: tabular-nums; white-space: nowrap; }
.aic-len-note { color: var(--text-secondary); font-size: 19rpx; line-height: 1.45; }
.aic-len-custom-row { display: flex; align-items: center; gap: 10rpx; }
.aic-len-custom-label { flex: none; color: var(--text); font-size: 21rpx; font-weight: 700; white-space: nowrap; }
.aic-len-input {
  flex: 1;
  min-width: 0;
  height: 66rpx;
  padding: 0 16rpx;
  box-sizing: border-box;
  border-radius: 12rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text);
  font-size: 22rpx;
  font-variant-numeric: tabular-nums;
}
.aic-len-apply {
  flex: none;
  height: 66rpx;
  line-height: 66rpx;
  margin: 0;
  padding: 0 20rpx;
  border-radius: 12rpx;
  border: 1rpx solid rgba(var(--accent-rgb), .42);
  background: var(--surface);
  color: var(--accent-ink);
  font-size: 20rpx;
  font-weight: 720;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.14s ease;
}
.aic-len-apply::after { border: 0; }
.aic-len-apply:active { transform: scale(.95); }
.aic-len-summary { color: var(--accent-ink); font-size: 19rpx; font-weight: 680; font-variant-numeric: tabular-nums; }
.aic-fold-btn {
  display: flex;
  align-items: center;
  gap: 10rpx;
  width: 100%;
  margin: 16rpx 0 0;
  padding: 16rpx 18rpx;
  border-radius: 16rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text);
  text-align: left;
  line-height: 1.3;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.14s ease;
}
.aic-fold-btn::after { border: 0; }
.aic-fold-btn:active { transform: scale(.985); opacity: .88; }
.aic-fold-title { flex: 1; min-width: 0; font-size: 23rpx; font-weight: 700; }
.aic-fold-meta { flex: 0 0 auto; color: var(--text-secondary); font-size: 20rpx; font-weight: 650; }
.aic-fold-arrow { display: flex; color: var(--text-secondary); transform: rotate(-90deg); transition: transform 180ms ease; }
.aic-fold-arrow.is-open { transform: rotate(90deg); }
.aic-deep-panel,
.aic-ws-panel {
  margin-top: 12rpx;
  padding: 18rpx;
  border-radius: 18rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  display: flex;
  flex-direction: column;
  gap: 18rpx;
}
.aic-group { display: flex; flex-direction: column; gap: 10rpx; }
.aic-group + .aic-group { padding-top: 14rpx; border-top: 1rpx solid var(--line); }
.aic-group-title { color: var(--accent-ink); font-size: 20rpx; font-weight: 760; letter-spacing: 1rpx; padding: 0 2rpx; }
.aic-item { display: flex; align-items: center; gap: 14rpx; padding: 10rpx 2rpx; }
.aic-item:active .toggle,
.aic-tool-item:active .toggle { transform: scale(.94); }
.aic-item-head { padding: 12rpx 14rpx; border-radius: 14rpx; background: var(--surface); border: 1rpx solid var(--line); }
.aic-tool-group { display: flex; flex-direction: column; gap: 8rpx; margin-top: 4rpx; }
.aic-tool-sublist {
  display: flex;
  flex-direction: column;
  gap: 6rpx;
  padding: 6rpx 10rpx 6rpx 18rpx;
  border-left: 3rpx solid var(--line);
  transition: opacity 180ms ease;
}
.aic-tool-sublist.is-group-off { opacity: .45; }
.aic-tool-item { display: flex; align-items: center; gap: 12rpx; padding: 8rpx 0; }
.aic-tool-name { color: var(--text); font-size: 22rpx; font-weight: 680; line-height: 1.3; }
.aic-ws-fold { margin-top: 14rpx; }
.aic-ws-warn {
  padding: 12rpx 16rpx;
  border-radius: 14rpx;
  border: 1rpx solid rgba(235, 148, 56, .42);
  background: rgba(235, 148, 56, .14);
  color: #b8620c;
  font-size: 20rpx;
  line-height: 1.45;
}
.aic-ws-field { display: flex; flex-direction: column; gap: 8rpx; }
.aic-ws-label { color: var(--text); font-size: 21rpx; font-weight: 700; padding: 0 2rpx; }
.aic-ws-providers { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10rpx; }
.aic-ws-chip {
  height: 66rpx;
  line-height: 66rpx;
  margin: 0;
  padding: 0 12rpx;
  border-radius: 14rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text-secondary);
  font-size: 21rpx;
  font-weight: 680;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.14s ease;
}
.aic-ws-chip::after { border: 0; }
.aic-ws-chip:active { transform: scale(.95); }
.aic-ws-chip.active {
  border-color: var(--accent-ink);
  background: var(--accent-gradient-soft);
  color: var(--accent-ink);
}
.aic-ws-input {
  width: 100%;
  height: 76rpx;
  padding: 0 18rpx;
  border-radius: 14rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text);
  font-size: 22rpx;
  box-sizing: border-box;
}
.aic-ws-actions { display: flex; gap: 12rpx; }
.aic-ws-test-btn {
  flex: 1;
  height: 76rpx;
  line-height: 76rpx;
  margin: 0;
  padding: 0 20rpx;
  border-radius: 16rpx;
  border: 1rpx solid rgba(var(--accent-rgb), .4);
  background: var(--surface);
  color: var(--accent-ink);
  font-size: 23rpx;
  font-weight: 720;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.14s ease;
}
.aic-ws-test-btn::after { border: 0; }
.aic-ws-test-btn:active { transform: scale(.96); }
.aic-ws-test-btn[disabled] { opacity: .6; }
.aic-ws-result {
  padding: 12rpx 16rpx;
  border-radius: 14rpx;
  font-size: 20rpx;
  line-height: 1.45;
  word-break: break-word;
}
.aic-ws-result.is-ok {
  border: 1rpx solid rgba(67, 182, 141, .38);
  background: rgba(67, 182, 141, .14);
  color: #248462;
}
.aic-ws-result.is-fail {
  border: 1rpx solid rgba(217, 85, 109, .38);
  background: rgba(217, 85, 109, .12);
  color: #c84058;
}
</style>

<style>
html[data-theme="dark"] .settings-ai-coach .aic-status-badge.is-custom,
html.has-photo.photo-dark .settings-ai-coach .aic-status-badge.is-custom {
  border-color: rgba(246, 178, 92, .48);
  background: rgba(246, 178, 92, .20);
  color: #ffc57c;
}
html[data-theme="dark"] .settings-ai-coach .aic-zero-tip,
html.has-photo.photo-dark .settings-ai-coach .aic-zero-tip,
html[data-theme="dark"] .settings-ai-coach .aic-ws-result.is-ok,
html.has-photo.photo-dark .settings-ai-coach .aic-ws-result.is-ok {
  border-color: rgba(110, 224, 182, .40);
  background: rgba(67, 182, 141, .20);
  color: #8ee8c6;
}
html[data-theme="dark"] .settings-ai-coach .aic-ws-warn,
html.has-photo.photo-dark .settings-ai-coach .aic-ws-warn {
  border-color: rgba(246, 178, 92, .45);
  background: rgba(246, 178, 92, .18);
  color: #ffc883;
}
html[data-theme="dark"] .settings-ai-coach .aic-ws-result.is-fail,
html.has-photo.photo-dark .settings-ai-coach .aic-ws-result.is-fail {
  border-color: rgba(242, 118, 138, .44);
  background: rgba(217, 85, 109, .22);
  color: #ff9eb0;
}
html.is-wide .settings-ai-coach .aic-ws-providers {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}
html[data-theme="dark"] .settings-ai-coach .aic-len-section,
html.has-photo.photo-dark .settings-ai-coach .aic-len-section {
  background: rgba(var(--accent-rgb), .08);
}
html[data-theme="dark"] .settings-ai-coach .aic-len-summary,
html.has-photo.photo-dark .settings-ai-coach .aic-len-summary {
  color: var(--accent-ink);
}
</style>
