<template>
  <view class="exam-split">
    <!-- 左栏：题干 / 原文 / 原生 SVG 图表 -->
    <view class="exam-passage-pane">
      <view class="exam-passage-head glass-card">
        <view class="exam-passage-title-row">
          <text class="exam-passage-title serif">{{ passage.title }}</text>
          <button
            class="exam-star-btn"
            :class="{ 'is-fav': passage.favorite }"
            :aria-pressed="passage.favorite"
            :aria-label="passage.favorite ? '取消收藏题目' : '收藏题目'"
            @click="emit('toggle-favorite', passage.id)"
          >
            <svg
              class="exam-svg"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              :fill="passage.favorite ? 'currentColor' : 'none'"
              stroke="currentColor"
              stroke-width="1.9"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
            </svg>
          </button>
        </view>

        <view class="exam-meta-pills">
          <text class="exam-meta-pill is-accent">{{ subjectiveTypeBadge(passage) }}</text>
          <text class="exam-meta-pill">{{ passage.topic }}</text>
          <text v-if="passage.examType === 'translation'" class="exam-meta-pill">
            {{ passage.wordCount }} 词 · 15 分
          </text>
          <text v-else-if="passage.writingSpec" class="exam-meta-pill">
            {{ passage.writingSpec.wordLimit.min }}–{{ passage.writingSpec.wordLimit.max }} 词 · {{ totalScoreOf(passage) }} 分
          </text>
          <text
            v-if="passage.gradeReport"
            class="exam-meta-pill"
            :class="scoreToneClass(passage.gradeReport.score, passage.gradeReport.maxScore)"
          >
            {{ passage.gradeReport.score }} / {{ passage.gradeReport.maxScore }} 分 · {{ passage.gradeReport.bandLabel }}
          </text>
        </view>

        <view v-if="passage.examType === 'translation'" class="exam-tool-strip">
          <button
            class="exam-switch-chip"
            :class="{ on: showHighlights }"
            :aria-pressed="showHighlights"
            @click="emit('update:showHighlights', !showHighlights)"
          >
            <text class="exam-switch-dot is-highlight" aria-hidden="true" />
            <text>{{ showHighlights ? '核心词高亮：开' : '核心词高亮：关' }}</text>
          </button>
          <button
            v-if="passage.translationSpec?.referenceTranslation"
            class="exam-switch-chip"
            :class="{ on: showTranslations }"
            :aria-pressed="showTranslations"
            @click="emit('update:showTranslations', !showTranslations)"
          >
            <text class="exam-switch-dot is-trans" aria-hidden="true" />
            <text>{{ showTranslations ? '参考译文：开' : '参考译文：关' }}</text>
          </button>
        </view>
      </view>

      <!-- ① 英译汉原文区（复用核心词点词查询） -->
      <template v-if="passage.examType === 'translation'">
        <view class="exam-article glass-card">
          <view v-if="passage.translationSpec?.directions" class="exam-subj-directions">
            <text class="exam-subj-dir-tag">Directions</text>
            <text class="exam-subj-dir-text serif">{{ passage.translationSpec.directions }}</text>
          </view>
          <view class="exam-article-tip">
            <text>点击段落中任意英文词即可查释义、定位 2192 词库课次与收藏</text>
          </view>
          <view
            v-for="(paraTokens, pIdx) in tokenizedParagraphs"
            :key="`${passage.id}_tp_${pIdx}`"
            class="exam-para-block"
          >
            <view class="exam-para-line">
              <text class="exam-para-index">P{{ pIdx + 1 }}</text>
              <view class="exam-para-text serif"><template
                  v-for="(tok, tIdx) in paraTokens"
                  :key="tIdx"
                ><text
                    class="exam-token"
                    :class="buildTokenClasses(tok)"
                    @click="emit('click-token', tok)"
                  >{{ tok.text }}</text></template></view>
            </view>
          </view>

          <view
            v-if="showTranslations && passage.translationSpec?.referenceTranslation"
            class="exam-trans-box"
          >
            <text class="exam-trans-tag">参</text>
            <text class="exam-trans-text">{{ passage.translationSpec.referenceTranslation }}</text>
          </view>

          <view
            v-if="passage.translationSpec?.keyPoints?.length && (passage.submitted || showTranslations)"
            class="exam-subj-keypoints"
          >
            <text class="exam-subj-sub-title">核心采分点提示</text>
            <view
              v-for="(kp, kIdx) in passage.translationSpec.keyPoints"
              :key="`kp-${kIdx}`"
              class="exam-subj-kp-item"
            >
              <text class="exam-subj-kp-num">{{ kIdx + 1 }}</text>
              <text class="exam-subj-kp-text">{{ kp }}</text>
            </view>
          </view>
        </view>
      </template>

      <!-- ② 写作题目区（小作文要点卡 / 大作文原生 SVG 图表） -->
      <template v-else-if="passage.writingSpec">
        <WritingChartView
          v-if="passage.writingSpec.chart"
          :chart="passage.writingSpec.chart"
          class="exam-subj-chart"
        />

        <view class="exam-article glass-card">
          <view class="exam-subj-directions">
            <text class="exam-subj-dir-tag">
              {{ passage.writingSpec.part === 'small' ? `小作文 · ${passage.writingSpec.genre}` : '图表大作文 · Part B' }}
            </text>
            <text class="exam-subj-dir-text serif">{{ passage.writingSpec.directions }}</text>
          </view>

          <view v-if="passage.writingSpec.requirements.length > 0" class="exam-subj-keypoints">
            <text class="exam-subj-sub-title">审题要点</text>
            <view
              v-for="(req, rIdx) in passage.writingSpec.requirements"
              :key="`req-${rIdx}`"
              class="exam-subj-kp-item"
            >
              <text class="exam-subj-kp-num">{{ rIdx + 1 }}</text>
              <text class="exam-subj-kp-text">{{ req }}</text>
            </view>
          </view>

          <view v-if="passage.writingSpec.sampleOutline?.length" class="exam-subj-outline">
            <button class="exam-switch-chip" :class="{ on: showWritingOutline }" @click="emit('update:showWritingOutline', !showWritingOutline)">
              <text>{{ showWritingOutline ? '收起参考提纲' : '展开三段式参考提纲' }}</text>
            </button>
            <view v-if="showWritingOutline" class="exam-subj-outline-list">
              <text
                v-for="(step, sIdx) in passage.writingSpec.sampleOutline"
                :key="`ol-${sIdx}`"
                class="exam-subj-outline-step"
              >{{ sIdx + 1 }}. {{ step }}</text>
            </view>
          </view>
        </view>
      </template>
    </view>

    <!-- 右栏：作答区 + 手写拍照交卷 + 精批结果报告 -->
    <view class="exam-questions-pane">
      <!-- 作答与手写拍照卡 -->
      <view class="exam-subj-composer glass-card">
        <view class="exam-subj-comp-head">
          <view class="exam-subj-comp-meta">
            <text class="exam-subj-comp-title">
              {{ passage.examType === 'translation' ? '中文译文作答区' : '英文作文作答区' }}
            </text>
            <text class="exam-subj-word-stat" :class="subjectiveCountTone">
              {{ subjectiveWordStatText }}
            </text>
          </view>
          <button
            v-if="subjectiveDraft.trim()"
            class="exam-mini-btn"
            @click="emit('clear-draft')"
          >清空</button>
        </view>

        <textarea
          v-model="draftModel"
          class="exam-subj-textarea"
          :class="{ serif: passage.examType === 'writing' }"
          maxlength="8000"
          :placeholder="passage.examType === 'translation'
            ? '在这里输入你的中文译文（或直接点击下方「📷 拍手写稿交卷」拍照提交）…'
            : 'Write your English essay here (or tap the camera button below to submit handwritten sheets)...'"
          aria-label="主观题作答文本框"
          @input="emit('draft-input')"
        />

        <!-- 手写拍照交卷栏（支持 1–2 页） -->
        <view class="exam-hw-section">
          <view class="exam-hw-bar">
            <button
              class="exam-hw-primary-btn"
              :disabled="gradingThisPassage || uploadingHandwriting"
              @click="emit('pick-handwriting', 'camera')"
            >
              <AppIcon name="image" :size="16" />
              <text>📷 拍手写稿交卷（{{ handwritingRefs.length }}/2 页）</text>
            </button>
            <button
              class="exam-mini-btn"
              :disabled="gradingThisPassage || uploadingHandwriting"
              @click="emit('pick-handwriting', 'album')"
            >
              <text>相册选图</text>
            </button>
          </view>

          <text v-if="!visionSupported" class="exam-hw-vision-hint">
            提示：当前配置未启用识图（{{ visionReason || '请切至支持识图的云端模型如 Gemini / GPT-4o / Qwen-VL' }}），可先键盘输入交卷。
          </text>

          <view v-if="handwritingRefs.length > 0" class="exam-hw-thumbs">
            <view
              v-for="(refItem, idx) in handwritingRefs"
              :key="refItem.imageId"
              class="exam-hw-thumb-card"
            >
              <image
                v-if="handwritingThumbUrls[refItem.imageId]"
                class="exam-hw-thumb-img"
                :src="handwritingThumbUrls[refItem.imageId]"
                mode="aspectFill"
              />
              <view v-else class="exam-hw-thumb-placeholder">
                <text>手写第 {{ idx + 1 }} 页</text>
              </view>
              <text class="exam-hw-page-tag">第 {{ idx + 1 }} 页</text>
              <button
                class="exam-hw-remove-btn"
                :aria-label="`移除手写第 ${idx + 1} 页`"
                @click.stop="emit('remove-handwriting', refItem.imageId)"
              >
                <AppIcon name="close" :size="12" />
              </button>
            </view>
          </view>
        </view>

        <!-- 精批中状态 / 报错提示 -->
        <view v-if="gradingThisPassage" class="exam-subj-status-bar" role="status">
          <view class="exam-gen-dot" aria-hidden="true" />
          <text class="exam-subj-status-text">{{ gradingStatus || '正在精批答卷…' }}</text>
        </view>
        <view v-else-if="gradingError" class="exam-subj-error-bar" role="alert">
          <text class="exam-subj-error-text">{{ gradingError }}</text>
          <button class="exam-mini-btn" @click="emit('dismiss-grading-error')">收起</button>
        </view>

        <!-- 提交精批按钮组 -->
        <view class="exam-subj-submit-row">
          <button
            v-if="handwritingRefs.length > 0"
            class="primary-button exam-submit-btn"
            :disabled="gradingThisPassage"
            @click="emit('submit-grade', true)"
          >
            <AppIcon name="sparkles" :size="17" />
            <text>{{ gradingThisPassage ? '手写识图精批中…' : '📷 交卷手写拍照精批' }}</text>
          </button>
          <button
            :class="handwritingRefs.length > 0 ? 'secondary-button exam-submit-btn' : 'primary-button exam-submit-btn'"
            :disabled="gradingThisPassage || !subjectiveDraft.trim()"
            @click="emit('submit-grade', false)"
          >
            <AppIcon name="check" :size="17" />
            <text>{{ gradingThisPassage ? '精批中…' : (handwritingRefs.length > 0 ? '按文字稿精批' : '交卷 AI 红笔精批') }}</text>
          </button>
        </view>
      </view>

      <!-- 精批结果报告面板 -->
      <view v-if="passage.gradeReport" class="exam-report-stack">
        <!-- ① 手写识别转录稿可编辑卡（手写交卷时置顶） -->
        <view
          v-if="passage.gradeReport.isHandwritten || passage.handwritingTranscript"
          class="exam-report-card glass-card is-transcript"
        >
          <view class="exam-report-head">
            <text class="exam-report-title">📝 手写识别转录稿（可核对修改）</text>
            <button
              class="exam-mini-btn is-primary"
              :disabled="gradingThisPassage || !transcriptDraft.trim()"
              @click="emit('regrade-transcript')"
            >
              <AppIcon name="reset" :size="12" />
              <text>按修改后文字重批</text>
            </button>
          </view>
          <text class="exam-report-tip">若个别字词识别有偏差，可直接编辑下方转录文字并点击「按修改后文字重批」。</text>
          <textarea
            v-model="transcriptModel"
            class="exam-subj-textarea is-compact"
            maxlength="8000"
            aria-label="手写识别转录稿"
            @input="emit('transcript-input')"
          />
        </view>

        <!-- ② 考研真题档位与分数卡 -->
        <view class="exam-report-card glass-card is-score">
          <view class="exam-report-score-row">
            <view class="exam-report-score-main">
              <text class="exam-score-num serif">{{ passage.gradeReport.score }}</text>
              <text class="exam-score-denom">/ {{ passage.gradeReport.maxScore }} 分</text>
              <text class="exam-band-pill">{{ passage.gradeReport.bandLabel }}</text>
            </view>
            <button
              class="exam-star-pill-btn"
              :class="{ 'is-fav': isReportFavorited }"
              @click="emit('toggle-fav-report')"
            >
              <text>{{ isReportFavorited ? '★ 已收藏精批' : '☆ 收藏整篇精批' }}</text>
            </button>
          </view>

          <text class="exam-report-overall">{{ passage.gradeReport.overallComment }}</text>

          <view v-if="dimensionEntries.length > 0" class="exam-dim-grid">
            <view
              v-for="dim in dimensionEntries"
              :key="dim.key"
              class="exam-dim-card"
            >
              <text class="exam-dim-label">{{ dim.label }}</text>
              <text class="exam-dim-text">{{ dim.text }}</text>
            </view>
          </view>
        </view>

        <!-- ③ 逐句红笔批改卡 -->
        <view
          v-if="passage.gradeReport.corrections.length > 0"
          class="exam-report-card glass-card"
        >
          <view class="exam-report-head">
            <text class="exam-report-title">🖍️ 逐句红笔批改（{{ passage.gradeReport.corrections.length }} 处）</text>
          </view>
          <view class="exam-corr-list">
            <view
              v-for="(item, cIdx) in passage.gradeReport.corrections"
              :key="`corr-${cIdx}`"
              class="exam-corr-item"
            >
              <text v-if="item.original" class="exam-corr-orig serif">{{ item.original }}</text>
              <view class="exam-corr-issue-row">
                <text class="exam-corr-tag">{{ correctionCategoryLabel(item.category) }}</text>
                <text class="exam-corr-issue">{{ item.issue }}</text>
              </view>
              <view class="exam-corr-imp-row">
                <text class="exam-corr-imp serif">{{ item.improved }}</text>
                <view class="exam-corr-btns">
                  <button
                    v-if="item.improved"
                    class="exam-mini-btn is-accent"
                    @click="emit('fav-sentence', item.improved)"
                  >
                    <text>⭐ 收藏范句</text>
                  </button>
                  <button
                    v-if="passage.examType === 'writing' && item.improved"
                    class="exam-mini-btn is-vault"
                    @click="emit('save-to-writing-vault', { text: item.improved, chinese: item.issue, sceneTag: 'AI润色金句' })"
                  >
                    <text>存入写作语料库</text>
                  </button>
                </view>
              </view>
            </view>
          </view>
        </view>

        <!-- ④ 用你背过的词升级表达（2192 核心词库闭环） -->
        <view
          v-if="passage.gradeReport.vocabUpgrades.length > 0"
          class="exam-report-card glass-card is-vocab"
        >
          <view class="exam-report-head">
            <text class="exam-report-title">
              {{ passage.examType === 'translation' ? '✨ 已背词库点拨与表达衔接' : '✨ 用你背过的词升级表达' }}
            </text>
            <text class="exam-report-sub-badge">点击升级词可查课次</text>
          </view>
          <view class="exam-up-list">
            <view
              v-for="(up, uIdx) in passage.gradeReport.vocabUpgrades"
              :key="`up-${uIdx}`"
              class="exam-up-item"
            >
              <view class="exam-up-top">
                <text class="exam-up-orig">{{ up.original }}</text>
                <text class="exam-up-arrow">→</text>
                <button class="exam-up-word-btn" @click="emit('click-upgrade-word', up)">
                  <text class="serif">{{ up.upgraded }}</text>
                </button>
                <text v-if="up.unit && up.lesson" class="exam-up-loc">
                  Unit {{ up.unit }} · Lesson {{ up.lesson }}
                </text>
              </view>
              <text v-if="up.meaning" class="exam-up-meaning">{{ up.meaning }}</text>
              <text v-if="up.reason" class="exam-up-reason">{{ up.reason }}</text>
              <view v-if="up.example" class="exam-up-ex-row">
                <text class="exam-up-ex serif">{{ up.example }}</text>
                <view class="exam-corr-btns">
                  <button
                    class="exam-mini-btn"
                    @click="emit('fav-sentence', up.example)"
                  >⭐ 收藏</button>
                  <button
                    v-if="passage.examType === 'writing'"
                    class="exam-mini-btn is-vault"
                    @click="emit('save-to-writing-vault', { text: up.example, chinese: `${up.original} → ${up.upgraded}${up.reason ? '：' + up.reason : ''}`, sceneTag: '已背词升级' })"
                  >存入语料库</button>
                </view>
              </view>
            </view>
          </view>
        </view>

        <!-- ⑤ 高分参考范文 / 参考译文 -->
        <view
          v-if="passage.gradeReport.referenceModel"
          class="exam-report-card glass-card"
        >
          <view class="exam-report-head">
            <text class="exam-report-title">
              {{ passage.examType === 'translation' ? '📖 高分参考译文' : '📖 高分参考范文' }}
            </text>
            <view class="exam-report-acts">
              <button
                class="exam-mini-btn is-accent"
                :class="{ 'is-speaking': speakingModel }"
                @click="emit('toggle-speak-model')"
              >
                <AppIcon name="volume" :size="13" />
                <text>{{ speakingModel ? '停止朗读' : '一键朗读' }}</text>
              </button>
              <button
                class="exam-mini-btn"
                @click="emit('copy-model')"
              >
                <text>复制</text>
              </button>
              <button
                class="exam-mini-btn is-accent"
                @click="emit('toggle-fav-report')"
              >
                <text>{{ isReportFavorited ? '★ 已收藏' : '☆ 收藏' }}</text>
              </button>
              <button
                v-if="passage.examType === 'writing'"
                class="exam-mini-btn is-vault"
                @click="emit('save-to-writing-vault', { text: passage.gradeReport.referenceModel, chinese: passage.title || '高分参考范文', sceneTag: 'AI精批范文' })"
              >
                <text>存入写作语料库</text>
              </button>
            </view>
          </view>
          <text class="exam-report-model-text serif">{{ passage.gradeReport.referenceModel }}</text>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import WritingChartView from '@/components/WritingChartView.vue';
import type { ChatImageRef } from '@/utils/chatContracts';
import type { ClozeToken } from '@/utils/examPlugins/cloze';
import type { ReadingPassageRecord, VocabUpgradeItem } from '@/utils/examStudio';
import {
  buildDimensionEntries,
  buildTokenClasses,
  correctionCategoryLabel,
  scoreToneClass,
  subjectiveTypeBadge,
  totalScoreOf
} from './examFormatters';

const props = defineProps<{
  passage: ReadingPassageRecord;
  tokenizedParagraphs: ClozeToken[][];
  showHighlights: boolean;
  showTranslations: boolean;
  showWritingOutline: boolean;
  subjectiveDraft: string;
  transcriptDraft: string;
  subjectiveWordStatText: string;
  subjectiveCountTone: string;
  handwritingRefs: ChatImageRef[];
  handwritingThumbUrls: Record<string, string>;
  uploadingHandwriting: boolean;
  visionSupported: boolean;
  visionReason: string;
  gradingThisPassage: boolean;
  gradingStatus: string;
  gradingError: string;
  isReportFavorited: boolean;
  speakingModel: boolean;
}>();

const emit = defineEmits<{
  'toggle-favorite': [passageId: string];
  'update:showHighlights': [value: boolean];
  'update:showTranslations': [value: boolean];
  'update:showWritingOutline': [value: boolean];
  'update:subjectiveDraft': [value: string];
  'update:transcriptDraft': [value: string];
  'click-token': [tok: ClozeToken];
  'draft-input': [];
  'clear-draft': [];
  'transcript-input': [];
  'pick-handwriting': [source: 'camera' | 'album'];
  'remove-handwriting': [imageId: string];
  'dismiss-grading-error': [];
  'submit-grade': [useHandwriting: boolean];
  'regrade-transcript': [];
  'toggle-fav-report': [];
  'fav-sentence': [sentence: string];
  'save-to-writing-vault': [payload: { text: string; chinese?: string; sceneTag?: string }];
  'click-upgrade-word': [up: VocabUpgradeItem];
  'toggle-speak-model': [];
  'copy-model': [];
}>();

const draftModel = computed({
  get: () => props.subjectiveDraft,
  set: (v: string) => emit('update:subjectiveDraft', v)
});

const transcriptModel = computed({
  get: () => props.transcriptDraft,
  set: (v: string) => emit('update:transcriptDraft', v)
});

const dimensionEntries = computed(() => buildDimensionEntries(props.passage.gradeReport?.dimensions));
</script>

<style scoped>
.exam-split {
  display: flex;
  flex-direction: column;
  gap: 20rpx;
}
.exam-passage-pane,
.exam-questions-pane {
  display: flex;
  flex-direction: column;
  gap: 16rpx;
  min-width: 0;
}

.exam-passage-head {
  padding: 22rpx 24rpx;
  display: flex;
  flex-direction: column;
  gap: 14rpx;
}
.exam-passage-title-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14rpx;
}
.exam-passage-title {
  flex: 1;
  min-width: 0;
  font-size: 36rpx;
  font-weight: 760;
  line-height: 1.28;
  color: var(--text);
  overflow-wrap: anywhere;
}

.exam-star-btn {
  flex: 0 0 auto;
  width: 60rpx;
  height: 60rpx;
  margin: 0;
  padding: 0;
  border-radius: 18rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.exam-star-btn::after { border: 0; }
.exam-star-btn:active { transform: scale(0.94); }
.exam-star-btn.is-fav {
  border-color: rgba(217, 142, 20, 0.44);
  background: rgba(245, 179, 54, 0.16);
  color: #b77822;
}
.exam-svg {
  display: block;
}

.exam-meta-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 8rpx;
}
.exam-meta-pill {
  padding: 4rpx 14rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 20rpx;
  font-weight: 660;
  line-height: 1.3;
}
.exam-meta-pill.is-accent {
  border-color: rgba(var(--accent-rgb), 0.32);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-ink);
}
.exam-meta-pill.is-correct {
  border-color: rgba(22, 136, 95, 0.32);
  background: rgba(22, 136, 95, 0.12);
  color: var(--success);
}
.exam-meta-pill.is-wrong {
  border-color: rgba(215, 76, 100, 0.32);
  background: rgba(215, 76, 100, 0.12);
  color: var(--danger);
}
.exam-meta-pill.is-gold {
  border-color: rgba(217, 142, 20, 0.36);
  background: rgba(245, 179, 54, 0.14);
  color: #a86406;
}

.exam-tool-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 10rpx;
}
.exam-switch-chip {
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
  margin: 0;
  padding: 8rpx 18rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 21rpx;
  font-weight: 680;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.exam-switch-chip::after { border: 0; }
.exam-switch-chip:active { transform: scale(0.95); }
.exam-switch-chip.on {
  border-color: rgba(var(--accent-rgb), 0.42);
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
}
.exam-switch-dot {
  width: 12rpx;
  height: 12rpx;
  border-radius: 999rpx;
  background: var(--text-secondary);
}
.exam-switch-chip.on .exam-switch-dot.is-highlight {
  background: var(--warning);
}
.exam-switch-chip.on .exam-switch-dot.is-trans {
  background: var(--accent);
}

.exam-article {
  padding: 22rpx 24rpx 28rpx;
  display: flex;
  flex-direction: column;
  gap: 22rpx;
}
.exam-article-tip {
  font-size: 20rpx;
  color: var(--text-secondary);
  padding-bottom: 10rpx;
  border-bottom: 1rpx dashed var(--line);
}
.exam-para-block {
  display: flex;
  flex-direction: column;
  gap: 12rpx;
  padding: 10rpx 12rpx;
  margin: -10rpx -12rpx;
  border-radius: 18rpx;
  border: 1rpx solid transparent;
  scroll-margin-top: 120rpx;
}
.exam-para-line {
  display: block;
  line-height: 1.88;
}
.exam-para-index {
  display: inline-block;
  margin-right: 12rpx;
  padding: 1rpx 10rpx;
  border-radius: 8rpx;
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
  font-size: 19rpx;
  font-weight: 740;
  line-height: 1.45;
  vertical-align: middle;
}
.exam-para-text {
  display: inline;
  font-size: 29rpx;
  color: var(--text);
  overflow-wrap: break-word;
}
.exam-token.is-word {
  cursor: pointer;
  border-radius: 5rpx;
  padding: 0 1rpx;
}
.exam-token.is-word:active {
  background: rgba(var(--accent-rgb), 0.22);
}
.exam-token.is-core {
  border-bottom: 2rpx solid rgba(var(--accent-rgb), 0.28);
}
.exam-token.is-embedded {
  background: rgba(var(--accent-rgb), 0.12);
  border-bottom: 2rpx solid rgba(var(--accent-rgb), 0.72);
  color: var(--accent-ink);
}
.exam-token.is-rare {
  background: rgba(245, 179, 54, 0.14);
  border-bottom: 3rpx dashed #d98e14;
}
.exam-token.is-nemesis {
  background: rgba(215, 76, 100, 0.14);
  border-bottom: 3rpx solid var(--danger);
  color: var(--danger);
}
.exam-token.is-evidence {
  background: rgba(245, 179, 54, 0.26);
  border-radius: 4rpx;
}
.exam-token.is-evidence.is-nemesis {
  background: rgba(215, 76, 100, 0.22);
}
.exam-trans-box {
  display: flex;
  align-items: flex-start;
  gap: 10rpx;
  padding: 12rpx 16rpx;
  border-radius: 14rpx;
  background: var(--surface-soft);
  border-left: 5rpx solid var(--accent);
}
.exam-trans-tag {
  flex: 0 0 auto;
  padding: 1rpx 8rpx;
  border-radius: 7rpx;
  background: rgba(var(--accent-rgb), 0.16);
  color: var(--accent-ink);
  font-size: 18rpx;
  font-weight: 740;
  margin-top: 3rpx;
}
.exam-trans-text {
  flex: 1;
  min-width: 0;
  font-size: 23rpx;
  line-height: 1.65;
  color: var(--text-secondary);
}

.exam-score-num {
  font-size: 48rpx;
  font-weight: 780;
  line-height: 1;
  color: var(--accent-ink);
}
.exam-score-denom {
  font-size: 24rpx;
  font-weight: 680;
  color: var(--text-secondary);
}
.exam-submit-btn {
  width: 100%;
  font-size: 26rpx;
}
.exam-gen-dot {
  width: 14rpx;
  height: 14rpx;
  border-radius: 999rpx;
  background: var(--accent);
  animation: exam-subj-pulse 1.1s ease-in-out infinite;
  will-change: transform, opacity;
}
@keyframes exam-subj-pulse {
  0%, 100% { opacity: 0.45; transform: scale(0.85); }
  50% { opacity: 1; transform: scale(1.18); }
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
.exam-mini-btn[disabled] {
  opacity: 0.5;
}

@media (prefers-reduced-motion: reduce) {
  .exam-gen-dot,
  .exam-star-btn,
  .exam-switch-chip,
  .exam-mini-btn {
    animation: none;
    transition: none;
  }
}
</style>

<style>
/* 主观题（英译汉 / 小作文 / 图表大作文）专属工作区与精批报告样式（非 scoped + .exam-page 前缀） */
.exam-page .exam-subj-chart {
  margin-bottom: 18rpx;
}
.exam-page .exam-subj-directions {
  display: flex;
  flex-direction: column;
  gap: 8rpx;
  padding: 14rpx 16rpx;
  margin-bottom: 14rpx;
  border-radius: 16rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.28);
  background: rgba(var(--accent-rgb), 0.08);
}
.exam-page .exam-subj-dir-tag {
  align-self: flex-start;
  padding: 3rpx 12rpx;
  border-radius: 999rpx;
  background: rgba(var(--accent-rgb), 0.16);
  color: var(--accent-ink);
  font-size: 19rpx;
  font-weight: 740;
}
.exam-page .exam-subj-dir-text {
  font-size: 24rpx;
  line-height: 1.62;
  color: var(--text);
  white-space: pre-wrap;
  word-break: break-word;
}
.exam-page .exam-subj-keypoints {
  margin-top: 16rpx;
  padding-top: 14rpx;
  border-top: 1rpx solid var(--line);
  display: flex;
  flex-direction: column;
  gap: 10rpx;
}
.exam-page .exam-subj-sub-title {
  font-size: 22rpx;
  font-weight: 760;
  color: var(--accent-ink);
}
.exam-page .exam-subj-kp-item {
  display: flex;
  align-items: flex-start;
  gap: 10rpx;
}
.exam-page .exam-subj-kp-num {
  flex: 0 0 auto;
  width: 34rpx;
  height: 34rpx;
  border-radius: 999rpx;
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
  font-size: 19rpx;
  font-weight: 760;
  display: flex;
  align-items: center;
  justify-content: center;
}
.exam-page .exam-subj-kp-text {
  flex: 1;
  min-width: 0;
  font-size: 22rpx;
  line-height: 1.55;
  color: var(--text);
}
.exam-page .exam-subj-outline {
  margin-top: 14rpx;
  display: flex;
  flex-direction: column;
  gap: 10rpx;
}
.exam-page .exam-subj-outline-list {
  display: flex;
  flex-direction: column;
  gap: 6rpx;
  padding: 12rpx 14rpx;
  border-radius: 14rpx;
  background: var(--surface-soft);
  border: 1rpx solid var(--line);
}
.exam-page .exam-subj-outline-step {
  font-size: 22rpx;
  line-height: 1.52;
  color: var(--text-secondary);
}

.exam-page .exam-subj-composer {
  padding: 20rpx 22rpx;
  display: flex;
  flex-direction: column;
  gap: 14rpx;
}
.exam-page .exam-subj-comp-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10rpx;
}
.exam-page .exam-subj-comp-meta {
  display: flex;
  flex-direction: column;
  gap: 4rpx;
}
.exam-page .exam-subj-comp-title {
  font-size: 26rpx;
  font-weight: 760;
  color: var(--text);
}
.exam-page .exam-subj-word-stat {
  font-size: 21rpx;
  color: var(--text-secondary);
  font-variant-numeric: tabular-nums;
}
.exam-page .exam-subj-word-stat.is-ok {
  color: var(--success);
  font-weight: 700;
}
.exam-page .exam-subj-word-stat.is-warn {
  color: #c87a1c;
}
.exam-page .exam-subj-textarea {
  width: 100%;
  min-height: 260rpx;
  padding: 16rpx 18rpx;
  box-sizing: border-box;
  border-radius: 18rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text);
  font-size: 25rpx;
  line-height: 1.66;
}
.exam-page .exam-subj-textarea.is-compact {
  min-height: 170rpx;
  font-size: 23rpx;
}

.exam-page .exam-hw-section {
  display: flex;
  flex-direction: column;
  gap: 10rpx;
}
.exam-page .exam-hw-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10rpx;
}
.exam-page .exam-hw-primary-btn {
  flex: 1;
  min-width: 260rpx;
  height: 70rpx;
  margin: 0;
  padding: 0 18rpx;
  border-radius: 18rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.42);
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
  font-size: 23rpx;
  font-weight: 740;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8rpx;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.14s ease;
}
.exam-page .exam-hw-primary-btn::after { border: 0; }
.exam-page .exam-hw-primary-btn:active { transform: scale(0.96); }
.exam-page .exam-hw-primary-btn[disabled] { opacity: 0.48; }
.exam-page .exam-hw-vision-hint {
  font-size: 20rpx;
  line-height: 1.48;
  color: var(--text-secondary);
}
.exam-page .exam-hw-thumbs {
  display: flex;
  gap: 12rpx;
  flex-wrap: wrap;
}
.exam-page .exam-hw-thumb-card {
  position: relative;
  width: 176rpx;
  height: 220rpx;
  border-radius: 16rpx;
  overflow: hidden;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
}
.exam-page .exam-hw-thumb-img {
  width: 100%;
  height: 100%;
  display: block;
}
.exam-page .exam-hw-thumb-placeholder {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 20rpx;
  color: var(--text-secondary);
}
.exam-page .exam-hw-page-tag {
  position: absolute;
  left: 8rpx;
  bottom: 8rpx;
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  background: rgba(15, 23, 42, 0.72);
  color: #ffffff;
  font-size: 18rpx;
  font-weight: 700;
}
.exam-page .exam-hw-remove-btn {
  position: absolute;
  top: 8rpx;
  right: 8rpx;
  width: 40rpx;
  height: 40rpx;
  margin: 0;
  padding: 0;
  border-radius: 999rpx;
  border: 0;
  background: rgba(15, 23, 42, 0.72);
  color: #ffffff;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.exam-page .exam-hw-remove-btn::after { border: 0; }
.exam-page .exam-hw-remove-btn:active { transform: scale(0.94); }

.exam-page .exam-subj-status-bar {
  display: flex;
  align-items: center;
  gap: 10rpx;
  padding: 12rpx 16rpx;
  border-radius: 14rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.34);
  background: rgba(var(--accent-rgb), 0.10);
}
.exam-page .exam-subj-status-text {
  font-size: 22rpx;
  font-weight: 680;
  color: var(--accent-ink);
}
.exam-page .exam-subj-error-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10rpx;
  padding: 12rpx 16rpx;
  border-radius: 14rpx;
  border: 1rpx solid rgba(215, 76, 100, 0.36);
  background: rgba(215, 76, 100, 0.10);
}
.exam-page .exam-subj-error-text {
  flex: 1;
  font-size: 21rpx;
  line-height: 1.45;
  color: var(--danger);
}
.exam-page .exam-subj-submit-row {
  display: flex;
  flex-direction: column;
  gap: 10rpx;
}

.exam-page .exam-report-stack {
  margin-top: 18rpx;
  display: flex;
  flex-direction: column;
  gap: 16rpx;
}
.exam-page .exam-report-card {
  padding: 20rpx 22rpx;
  display: flex;
  flex-direction: column;
  gap: 12rpx;
}
.exam-page .exam-report-card.is-vocab {
  border-color: rgba(var(--accent-rgb), 0.36);
}
.exam-page .exam-report-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10rpx;
}
.exam-page .exam-report-title {
  font-size: 26rpx;
  font-weight: 760;
  color: var(--text);
}
.exam-page .exam-report-sub-badge {
  font-size: 19rpx;
  color: var(--accent-ink);
  font-weight: 660;
}
.exam-page .exam-report-tip {
  font-size: 21rpx;
  color: var(--text-secondary);
  line-height: 1.45;
}
.exam-page .exam-report-score-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12rpx;
}
.exam-page .exam-report-score-main {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 10rpx;
}
.exam-page .exam-band-pill {
  padding: 5rpx 14rpx;
  border-radius: 999rpx;
  background: rgba(var(--accent-rgb), 0.16);
  color: var(--accent-ink);
  font-size: 21rpx;
  font-weight: 760;
}
.exam-page .exam-star-pill-btn {
  margin: 0;
  padding: 8rpx 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text);
  font-size: 21rpx;
  font-weight: 700;
  line-height: 1.25;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.exam-page .exam-star-pill-btn::after { border: 0; }
.exam-page .exam-star-pill-btn:active { transform: scale(0.95); }
.exam-page .exam-star-pill-btn.is-fav {
  border-color: rgba(239, 189, 107, 0.55);
  background: rgba(239, 189, 107, 0.18);
  color: #b57b18;
}
.exam-page .exam-report-overall {
  font-size: 24rpx;
  line-height: 1.62;
  color: var(--text);
}
.exam-page .exam-dim-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10rpx;
}
.exam-page .exam-dim-card {
  padding: 12rpx 14rpx;
  border-radius: 14rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  display: flex;
  flex-direction: column;
  gap: 4rpx;
}
.exam-page .exam-dim-label {
  font-size: 20rpx;
  font-weight: 760;
  color: var(--accent-ink);
}
.exam-page .exam-dim-text {
  font-size: 21rpx;
  line-height: 1.5;
  color: var(--text-secondary);
}

.exam-page .exam-corr-list,
.exam-page .exam-up-list {
  display: flex;
  flex-direction: column;
  gap: 12rpx;
}
.exam-page .exam-corr-item,
.exam-page .exam-up-item {
  padding: 14rpx 16rpx;
  border-radius: 16rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  display: flex;
  flex-direction: column;
  gap: 8rpx;
}
.exam-page .exam-corr-orig {
  font-size: 23rpx;
  line-height: 1.52;
  color: var(--danger);
  text-decoration: line-through;
  opacity: 0.88;
}
.exam-page .exam-corr-issue-row {
  display: flex;
  align-items: baseline;
  gap: 8rpx;
  flex-wrap: wrap;
}
.exam-page .exam-corr-tag {
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  background: rgba(215, 76, 100, 0.14);
  color: var(--danger);
  font-size: 18rpx;
  font-weight: 740;
}
.exam-page .exam-corr-issue {
  font-size: 21rpx;
  color: var(--text-secondary);
  line-height: 1.48;
}
.exam-page .exam-corr-imp-row,
.exam-page .exam-up-ex-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10rpx;
  flex-wrap: wrap;
}
.exam-page .exam-corr-btns {
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
  flex-wrap: wrap;
  flex: 0 0 auto;
}
.exam-page .exam-mini-btn.is-vault {
  border-color: rgba(16, 185, 129, 0.45);
  background: rgba(16, 185, 129, 0.14);
  color: #047857;
  font-weight: 740;
}
html[data-theme="dark"] .exam-page .exam-mini-btn.is-vault,
html.has-photo.photo-dark .exam-page .exam-mini-btn.is-vault {
  color: #6ee7b7;
  background: rgba(16, 185, 129, 0.22);
}
.exam-page .exam-corr-imp {
  flex: 1;
  min-width: 0;
  font-size: 24rpx;
  font-weight: 660;
  line-height: 1.55;
  color: var(--success);
}

.exam-page .exam-up-top {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8rpx;
}
.exam-page .exam-up-orig {
  font-size: 22rpx;
  color: var(--text-secondary);
  text-decoration: line-through;
}
.exam-page .exam-up-arrow {
  font-size: 21rpx;
  font-weight: 760;
  color: var(--accent-ink);
}
.exam-page .exam-up-word-btn {
  margin: 0;
  padding: 4rpx 14rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.38);
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
  font-size: 24rpx;
  font-weight: 780;
  line-height: 1.3;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.exam-page .exam-up-word-btn::after { border: 0; }
.exam-page .exam-up-word-btn:active { transform: scale(0.95); }
.exam-page .exam-up-loc {
  padding: 3rpx 12rpx;
  border-radius: 999rpx;
  background: rgba(22, 136, 95, 0.14);
  color: var(--success);
  font-size: 19rpx;
  font-weight: 740;
}
.exam-page .exam-up-meaning {
  font-size: 21rpx;
  font-weight: 660;
  color: var(--text);
}
.exam-page .exam-up-reason {
  font-size: 21rpx;
  line-height: 1.48;
  color: var(--text-secondary);
}
.exam-page .exam-up-ex {
  flex: 1;
  min-width: 0;
  font-size: 22rpx;
  line-height: 1.52;
  color: var(--text);
}
.exam-page .exam-report-acts {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8rpx;
}
.exam-page .exam-report-model-text {
  font-size: 24rpx;
  line-height: 1.72;
  color: var(--text);
  white-space: pre-wrap;
  word-break: break-word;
}

html[data-theme="dark"] .exam-page .exam-token.is-rare,
html.has-photo.photo-dark .exam-page .exam-token.is-rare {
  background: rgba(239, 189, 107, 0.16);
  border-bottom-color: #efbd6b;
}
html[data-theme="dark"] .exam-page .exam-token.is-nemesis,
html.has-photo.photo-dark .exam-page .exam-token.is-nemesis {
  background: rgba(255, 130, 149, 0.18);
  border-bottom-color: var(--danger);
}
html[data-theme="dark"] .exam-page .exam-token.is-evidence,
html.has-photo.photo-dark .exam-page .exam-token.is-evidence {
  background: rgba(239, 189, 107, 0.28);
  color: #fff8ea;
}
html[data-theme="dark"] .exam-page .exam-meta-pill.is-gold,
html[data-theme="dark"] .exam-page .exam-star-btn.is-fav,
html.has-photo.photo-dark .exam-page .exam-meta-pill.is-gold,
html.has-photo.photo-dark .exam-page .exam-star-btn.is-fav {
  color: #f4c977;
  border-color: rgba(239, 189, 107, 0.38);
  background: rgba(239, 189, 107, 0.14);
}
html[data-theme="dark"] .exam-page .exam-star-pill-btn.is-fav,
html.has-photo.photo-dark .exam-page .exam-star-pill-btn.is-fav {
  color: #f4c977;
  border-color: rgba(239, 189, 107, 0.45);
  background: rgba(239, 189, 107, 0.18);
}
html[data-theme="dark"] .exam-page .exam-up-loc,
html.has-photo.photo-dark .exam-page .exam-up-loc {
  color: #5ce0a8;
  background: rgba(92, 224, 168, 0.18);
}
html.glass-off .exam-page .exam-article,
html.glass-off .exam-page .exam-passage-head,
html.glass-off .exam-page .exam-subj-composer,
html.glass-off .exam-page .exam-report-card {
  background: var(--surface);
  border-color: var(--line);
}
html.is-wide .exam-page .exam-split {
  flex: 1;
  min-height: 0;
  flex-direction: row;
  align-items: stretch;
  gap: 24rpx;
}
html.is-wide .exam-page .exam-passage-pane {
  flex: 1.15;
  min-width: 0;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior-y: contain;
  -webkit-overflow-scrolling: touch;
  padding-right: 6rpx;
  padding-bottom: 80rpx;
}
html.is-wide .exam-page .exam-questions-pane {
  flex: 1;
  min-width: 0;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior-y: contain;
  -webkit-overflow-scrolling: touch;
  padding-right: 6rpx;
  padding-bottom: 80rpx;
}
</style>
