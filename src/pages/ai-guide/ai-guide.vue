<template>
  <view class="page ai-guide-page">
    <view class="page-content">
      <view class="top-bar">
        <button class="icon-button" aria-label="返回" @click="goBack">
          <AppIcon name="back" :size="25" />
        </button>
        <view class="guide-heading">
          <view class="top-title">本地模型部署</view>
          <view class="top-subtitle">离线 / 断网应急备胎 · 三步配好</view>
        </view>
        <view class="top-spacer" />
      </view>

      <view class="status card glass-card fade-up">
        <view class="status-chips">
          <view class="status-chip"><AppIcon name="cpu" :size="14" /><text>定位：离线 / 断网应急备胎</text></view>
          <view class="status-chip is-ready">稳字当头 · Qwen Q4_K_M</view>
        </view>
        <view class="status-copy">
          日常背词与阅读出题建议优先使用云端模型；本地模型专用于「离线 / 断网应急备胎（稳字当头，主推通用稳定轻量模型）」。
          已淘汰过重或易踩坑的实验架构模型，仅保留 3 款经验证的 Qwen Q4_K_M 轻量单文件模型。
        </view>
      </view>

      <view class="steps">
        <!-- 1 -->
        <view class="step card glass-card fade-up">
          <view class="step-head">
            <view class="step-no">1</view>
            <view class="step-title-wrap">
              <view class="step-title">先确认手机扛得住</view>
              <view class="step-sub">这一步不合格，后面都白搭</view>
            </view>
          </view>
          <view class="step-body">
            打开「设置 → 关于手机」，确认三件事：处理器是 <text class="em">arm64</text>（2018 年以后的机型基本都是）、
            系统在 <text class="em">Android 8.0</text> 以上、可用运行内存不小于 <text class="em">4GB</text>。
            4GB 内存机型建议选 1.5B 轻量应急档；6GB 优先 3B 稳妥首选；8GB 以上可试 4B 进阶清晰档。
          </view>

          <view class="fig fig-device">
            <view class="dev">
              <view class="dev-bar" />
              <view class="dev-screen">
                <text class="dev-num">6.0</text>
                <text class="dev-unit">GB 推荐</text>
                <view class="dev-bars">
                  <view class="dev-pill is-on" />
                  <view class="dev-pill is-on" />
                  <view class="dev-pill is-on" />
                  <view class="dev-pill" />
                </view>
              </view>
            </view>
            <view class="dev-notes">
              <view class="note"><text class="note-k">架构</text><text class="note-v">arm64-v8a</text><text class="note-ok">✓</text></view>
              <view class="note"><text class="note-k">系统</text><text class="note-v">Android 8.0+</text><text class="note-ok">✓</text></view>
              <view class="note"><text class="note-k">内存</text><text class="note-v">4GB / 6GB / 8GB+</text><text class="note-ok">✓</text></view>
            </view>
          </view>
        </view>

        <!-- 2 -->
        <view class="step card glass-card fade-up">
          <view class="step-head">
            <view class="step-no">2</view>
            <view class="step-title-wrap">
              <view class="step-title">下载精选轻量模型（共 {{ models.length }} 款）</view>
              <view class="step-sub">只认 .gguf，只下 Q4_K_M 量化</view>
            </view>
          </view>
          <view class="step-body">
            下方全部来自 ModelScope 国内镜像，均为通用稳定的 <text class="em">Qwen Q4_K_M</text> 单文件模型（.gguf），
            复制直链或直接点「打开下载」即可。挑一款适合自己手机内存的就好，不用全下。
          </view>

          <view class="model-picker">
            <view
              v-for="(m, i) in models"
              :key="m.id"
              class="model-opt"
              :class="{ 'is-active': picked === i }"
              @click="picked = i"
            >
              <view class="opt-head">
                <view class="opt-radio"><view v-if="picked === i" class="opt-dot" /></view>
                <view class="opt-title-wrap">
                  <text class="opt-title">{{ m.title }}</text>
                  <text class="opt-size">{{ m.sizeLabel }} · {{ m.ramRequirement }}</text>
                </view>
                <view class="opt-badges">
                  <text class="opt-badge" :class="m.recommendedComplexity === 'lite' ? 'is-stable' : 'is-mid'">{{ m.badge }}</text>
                  <text class="opt-tier" :class="m.recommendedComplexity === 'lite' ? 'is-lite' : 'is-std'">{{ m.complexityLabel }}</text>
                </view>
              </view>
              <view class="opt-scenario">{{ m.scenario }}</view>
              <view class="opt-note">{{ m.note }}</view>
              <view class="opt-file">文件名：<text class="opt-file-code">{{ m.file }}</text></view>
            </view>
          </view>

          <view class="download-link">
            <text class="dl-label">当前选中：{{ models[picked].title }}</text>
            <text class="dl-file" user-select="true">{{ models[picked].file }}</text>
            <text class="dl-url" user-select="true">{{ models[picked].url }}</text>
            <view class="dl-actions">
              <button class="dl-copy" @click="copyLink">
                <AppIcon name="download" :size="16" />
                <text>{{ copied ? '已复制 ✓' : '复制直链' }}</text>
              </button>
              <button class="dl-open" @click="openExternalLink">
                <text>打开下载</text>
              </button>
            </view>
            <text class="dl-tip">若内置打开受限，点「复制直链」后粘贴到系统浏览器下载</text>
          </view>
        </view>

        <!-- 3 -->
        <view class="step card glass-card fade-up">
          <view class="step-head">
            <view class="step-no">3</view>
            <view class="step-title-wrap">
              <view class="step-title">在 App 里选中它</view>
              <view class="step-sub">选中后即可开启离线应急问答</view>
            </view>
          </view>
          <view class="step-body">
            下载好之后不用挪位置、也不用建文件夹。回到 AI 页，点「选择本地模型文件 .gguf」，
            在文件管理里找到刚下载的 gguf 选中它。App 会把文件复制进内部自己管理，
            加载成功后就能断网应急问答，以后打开开关直接复用，不用每次都选。
          </view>

          <view class="fig fig-pick">
            <button class="pick-btn" @click="goAI">
              <AppIcon name="folder" :size="17" />
              <text>去 AI 页选模型</text>
            </button>
            <view class="pick-ready">已下好文件 · 点此直达</view>
          </view>
        </view>
      </view>

      <view class="section-label">性能预期</view>
      <view class="card glass-card fade-up perf-card">
        <view class="perf-row is-head">
          <text class="perf-c1">档位（Q4_K_M）</text>
          <text class="perf-c2">内存建议</text>
          <text class="perf-c3">适用复杂度</text>
        </view>
        <view v-for="m in models" :key="m.id + '-perf'" class="perf-row">
          <text class="perf-c1">{{ m.title }}</text>
          <text class="perf-c2">{{ m.sizeLabel }} / {{ m.ramRequirement }}</text>
          <text class="perf-c3">{{ m.complexityLabel }}</text>
        </view>
        <view class="hint">
          离线推理采用流式逐字输出，首字一出来就能看到内容。
          配合「设置 → AI 私教」里的复杂度档位（极简轻量 / 标准刷题）使用，可明显降低端侧负担并提升响应速度。
        </view>
      </view>

      <view class="section-label">四个坑</view>
      <view class="card glass-card fade-up">
        <view class="pit"><text class="pit-k">发热</text><text class="pit-v">连续问十几轮，机身会明显烫手并降频，越答越慢。放到凉快的桌面上，别捂在被子里。</text></view>
        <view class="pit"><text class="pit-k">边充边跑</text><text class="pit-v">充电本身就在发热，再叠上推理，多数机型会直接限频到一半速度。</text></view>
        <view class="pit"><text class="pit-k">答错</text><text class="pit-v">本地模型定位断网应急，代替不了词典：可能把形近词、词根混在一起。关键释义仍要核对单词书。</text></view>
        <view class="pit"><text class="pit-k">换机</text><text class="pit-v">模型文件不跟着 App 走。换手机后重新下载一次，再到 AI 页选中它就行。</text></view>
      </view>

      <button class="primary-button done-button" @click="goBack">知道了，返回设置</button>
      <view class="footnote">教程随版本更新 · 模型版权归各自发布方所有</view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import { useLabStore } from '@/stores/lab';
import { LOCAL_MODEL_RECOMMENDATIONS } from '@/utils/localModel';

const lab = useLabStore();
/** 单一事实源：直接从 @/utils/localModel 导入 3 款稳健通用 Qwen Q4_K_M 模型 */
const models = LOCAL_MODEL_RECOMMENDATIONS;
/** 默认选中「Qwen2.5-3B-Instruct（稳妥首选）」 */
const picked = ref(1);
const copied = ref(false);

function copyText(text: string, onDone: () => void) {
  const writeFallback = () => {
    try {
      if (typeof document !== 'undefined') {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
    } catch {
      // 忽略兜底失败
    }
    onDone();
  };
  // #ifdef APP-PLUS
  uni.setClipboardData({ data: text, success: onDone, fail: writeFallback });
  // #endif
  // #ifndef APP-PLUS
  writeFallback();
  // #endif
}

function copyLink() {
  const url = models[picked.value].url;
  copyText(url, showCopied);
}

function openExternalLink() {
  const url = models[picked.value].url;
  // #ifdef APP-PLUS
  try {
    const plusApi = (globalThis as unknown as { plus?: { runtime?: { openURL?: (u: string) => void } } }).plus;
    if (plusApi?.runtime?.openURL) {
      plusApi.runtime.openURL(url);
      return;
    }
  } catch {
    // 回退剪贴板提示
  }
  // #endif
  if (typeof window !== 'undefined' && typeof window.open === 'function') {
    const win = window.open(url, '_blank', 'noopener,noreferrer');
    if (win) return;
  }
  copyText(url, () => {
    showCopied();
    uni.showToast({ title: '已复制直链，请粘贴到浏览器打开', icon: 'none', duration: 1600 });
  });
}

function showCopied() {
  copied.value = true;
  setTimeout(() => { copied.value = false; }, 2000);
}

onMounted(() => {
  lab.init();
  lab.markGuideRead();
});

function goBack() {
  uni.navigateBack({ delta: 1, fail: () => uni.reLaunch({ url: '/pages/settings/settings' }) });
}

function goAI() {
  try { uni.setStorageSync('ky_v1_tab', 1); } catch { /* 忽略 */ }
  uni.reLaunch({ url: '/pages/index/index' });
}
</script>

<style scoped>
.guide-heading { flex: 1; min-width: 0; margin-left: 22rpx; }
.top-spacer { width: 66rpx; flex: 0 0 auto; }
.card { padding: 26rpx; }
.section-label { margin: 34rpx 0 14rpx 8rpx; color: var(--text-secondary); font-size: 21rpx; font-weight: 700; letter-spacing: 3rpx; }

.status { padding: 22rpx 24rpx; }
.status-chips { display: flex; flex-wrap: wrap; gap: 10rpx; }
.status-chip { display: inline-flex; align-items: center; gap: 8rpx; padding: 7rpx 16rpx; border-radius: 999rpx; background: rgba(var(--accent-rgb), .14); color: var(--accent-ink); font-size: 20rpx; font-weight: 700; }
.status-chip.is-ready { background: rgba(58, 166, 117, .16); color: #248462; }
.status-copy { margin-top: 14rpx; color: var(--text-secondary); font-size: 21rpx; line-height: 1.65; }

.steps { display: flex; flex-direction: column; gap: 18rpx; margin-top: 18rpx; }
.step { padding: 26rpx 26rpx 22rpx; }
.step-head { display: flex; align-items: flex-start; gap: 16rpx; }
.step-no { flex: none; width: 52rpx; height: 52rpx; display: flex; align-items: center; justify-content: center; border-radius: 16rpx; background: linear-gradient(135deg, var(--accent), var(--accent-2)); color: var(--accent-contrast); font-size: 24rpx; font-weight: 800; }
.step-title-wrap { flex: 1; min-width: 0; padding-top: 2rpx; }
.step-title { color: var(--text); font-size: 29rpx; font-weight: 760; }
.step-sub { margin-top: 5rpx; color: var(--text-secondary); font-size: 20rpx; letter-spacing: .5rpx; }
.step-body { margin-top: 16rpx; color: var(--text-secondary); font-size: 22rpx; line-height: 1.72; }
.em { color: var(--text); font-weight: 700; }

.fig { margin-top: 20rpx; padding: 20rpx; border-radius: 20rpx; border: 1rpx solid var(--line); background: var(--surface-soft); }
.fig-device { display: flex; align-items: center; gap: 22rpx; }
.dev { flex: none; width: 118rpx; padding: 10rpx 10rpx 12rpx; border-radius: 16rpx; border: 2rpx solid var(--line); background: var(--surface); }
.dev-bar { width: 34rpx; height: 5rpx; margin: 0 auto 8rpx; border-radius: 999rpx; background: var(--line); }
.dev-screen { display: flex; flex-direction: column; align-items: center; gap: 2rpx; }
.dev-num { color: var(--accent-ink); font-size: 30rpx; font-weight: 800; line-height: 1; font-variant-numeric: tabular-nums; }
.dev-unit { color: var(--text-secondary); font-size: 15rpx; }
.dev-bars { display: flex; flex-direction: column; gap: 4rpx; width: 100%; margin-top: 10rpx; }
.dev-pill { height: 6rpx; border-radius: 999rpx; background: var(--line); }
.dev-pill.is-on { background: linear-gradient(90deg, var(--accent), var(--accent-2)); }
.dev-notes { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 10rpx; }
.note { display: flex; align-items: center; gap: 10rpx; padding: 9rpx 14rpx; border-radius: 12rpx; background: var(--surface); border: 1rpx solid var(--line); }
.note-k { flex: 0 0 52rpx; color: var(--text-secondary); font-size: 18rpx; }
.note-v { flex: 1; color: var(--text); font-size: 20rpx; font-weight: 650; }
.note-ok { color: #3aa675; font-size: 20rpx; font-weight: 800; }

/* 第二步：3 款精选模型卡片 */
.model-picker { display: flex; flex-direction: column; gap: 12rpx; margin-top: 16rpx; }
.model-opt { padding: 18rpx 18rpx 16rpx; border-radius: 18rpx; border: 2rpx solid var(--line); background: var(--surface); transition: transform 120ms ease, opacity 140ms ease; }
.model-opt.is-active { border-color: var(--accent-ink); background: rgba(var(--accent-rgb), .08); }
.opt-head { display: flex; align-items: flex-start; gap: 14rpx; }
.opt-radio { flex: none; width: 34rpx; height: 34rpx; margin-top: 2rpx; border-radius: 50%; border: 3rpx solid var(--line); display: flex; align-items: center; justify-content: center; }
.model-opt.is-active .opt-radio { border-color: var(--accent-ink); }
.opt-dot { width: 16rpx; height: 16rpx; border-radius: 50%; background: var(--accent); }
.opt-title-wrap { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4rpx; }
.opt-title { color: var(--text); font-size: 22rpx; font-weight: 760; word-break: break-word; }
.opt-size { color: var(--text-secondary); font-size: 19rpx; font-weight: 650; }
.opt-badges { flex: none; display: flex; flex-direction: column; align-items: flex-end; gap: 6rpx; }
.opt-badge { padding: 3rpx 12rpx; border-radius: 999rpx; font-size: 17rpx; font-weight: 750; white-space: nowrap; }
.opt-badge.is-mid { background: rgba(var(--accent-rgb), .16); color: var(--accent-ink); }
.opt-badge.is-stable { background: rgba(126, 143, 167, .18); color: var(--text-secondary); }
.opt-tier { padding: 3rpx 10rpx; border-radius: 999rpx; font-size: 16rpx; font-weight: 720; white-space: nowrap; }
.opt-tier.is-lite { background: rgba(58, 166, 117, .15); color: #248462; }
.opt-tier.is-std { background: rgba(var(--accent-rgb), .14); color: var(--accent-ink); }
.opt-scenario { margin-top: 10rpx; color: var(--text); font-size: 19rpx; font-weight: 650; line-height: 1.5; }
.opt-note { margin-top: 6rpx; color: var(--text-secondary); font-size: 19rpx; line-height: 1.55; }
.opt-file { margin-top: 8rpx; color: var(--text-secondary); font-size: 17rpx; line-height: 1.45; }
.opt-file-code { font-family: ui-monospace, Menlo, monospace; color: var(--accent-ink); word-break: break-all; }

/* 第二步：下载直链与打开/复制 */
.download-link { margin-top: 14rpx; padding: 16rpx 18rpx; border-radius: 16rpx; border: 1rpx solid var(--line); background: var(--surface); display: flex; flex-direction: column; gap: 10rpx; }
.dl-label { color: var(--text); font-size: 20rpx; font-weight: 720; }
.dl-file { color: var(--text-secondary); font-size: 17rpx; font-family: ui-monospace, Menlo, monospace; word-break: break-all; }
.dl-url { padding: 12rpx 14rpx; border-radius: 12rpx; background: var(--surface-soft); color: var(--accent-ink); font-size: 17rpx; line-height: 1.55; font-family: ui-monospace, Menlo, monospace; word-break: break-all; }
.dl-actions { display: flex; align-items: center; gap: 12rpx; flex-wrap: wrap; }
.dl-copy { display: inline-flex; align-items: center; gap: 8rpx; margin: 0; padding: 14rpx 24rpx; border-radius: 12rpx; background: linear-gradient(135deg, var(--accent), var(--accent-2)); color: var(--accent-contrast); font-size: 20rpx; font-weight: 750; line-height: 1.4; border: 0; }
.dl-copy::after { border: 0; }
.dl-open { display: inline-flex; align-items: center; gap: 6rpx; margin: 0; padding: 13rpx 22rpx; border-radius: 12rpx; border: 1rpx solid rgba(var(--accent-rgb), .45); background: var(--surface-soft); color: var(--accent-ink); font-size: 20rpx; font-weight: 720; line-height: 1.4; }
.dl-open::after { border: 0; }
.dl-tip { color: var(--text-secondary); font-size: 18rpx; line-height: 1.45; }

/* 第三步 */
.fig-pick { display: flex; align-items: center; gap: 16rpx; }
.pick-btn { display: flex; align-items: center; justify-content: center; gap: 10rpx; margin: 0; padding: 16rpx 24rpx; border-radius: 16rpx; border: 1rpx dashed var(--accent); background: var(--surface); color: var(--accent-ink); font-size: 21rpx; font-weight: 700; line-height: 1.4; }
.pick-btn::after { border: 0; }
.pick-ready { padding: 5rpx 14rpx; border-radius: 999rpx; background: rgba(58, 166, 117, .14); color: #248462; font-size: 17rpx; font-weight: 750; letter-spacing: .5rpx; }

.perf-card { padding: 20rpx 22rpx 24rpx; }
.perf-row { display: flex; align-items: center; gap: 12rpx; padding: 11rpx 0; border-bottom: 1rpx solid var(--line); font-size: 19rpx; }
.perf-row:last-of-type { border-bottom: 0; }
.perf-row.is-head { color: var(--text-secondary); font-size: 18rpx; font-weight: 700; letter-spacing: 1rpx; }
.perf-c1 { flex: 1.4; min-width: 0; color: var(--text); }
.perf-c2 { flex: 1.1; text-align: right; color: var(--text-secondary); font-variant-numeric: tabular-nums; }
.perf-c3 { flex: 1; text-align: right; color: var(--text-secondary); }
.perf-row.is-head .perf-c1, .perf-row.is-head .perf-c2, .perf-row.is-head .perf-c3 { color: var(--text-secondary); }
.hint { margin-top: 14rpx; color: var(--text-secondary); font-size: 19rpx; line-height: 1.65; opacity: .88; }

.pit { display: flex; gap: 14rpx; padding: 13rpx 0; border-bottom: 1rpx solid var(--line); }
.pit:last-child { border-bottom: 0; }
.pit-k { flex: 0 0 88rpx; color: var(--text); font-size: 21rpx; font-weight: 700; }
.pit-v { flex: 1; color: var(--text-secondary); font-size: 21rpx; line-height: 1.62; }

.done-button { width: 100%; margin-top: 30rpx; }
.footnote { margin: 26rpx 0 12rpx; text-align: center; color: var(--text-secondary); font-size: 19rpx; opacity: .7; }
</style>

<style>
html[data-theme="dark"] .ai-guide-page .status-chip.is-ready,
html.has-photo.photo-dark .ai-guide-page .status-chip.is-ready,
html[data-theme="dark"] .ai-guide-page .opt-tier.is-lite,
html.has-photo.photo-dark .ai-guide-page .opt-tier.is-lite,
html[data-theme="dark"] .ai-guide-page .pick-ready,
html.has-photo.photo-dark .ai-guide-page .pick-ready {
  background: rgba(67, 182, 141, .22);
  color: #8ee8c6;
}
html.is-tablet .ai-guide-page .page-content { max-width: 980px; }
html.is-wide .ai-guide-page .fig { padding: 22rpx; }
html.is-wide .ai-guide-page .model-picker { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14rpx; }
html.is-wide .ai-guide-page .model-picker > * { min-width: 0; }
</style>
