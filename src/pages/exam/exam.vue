<template>
  <view class="page exam-page">
    <view class="page-content exam-content">
      <!-- 顶部导航 -->
      <view class="top-bar exam-topbar">
        <button class="icon-button exam-back-btn" aria-label="返回" @click="goBack">
          <AppIcon name="back" :size="24" />
        </button>
        <view class="exam-heading">
          <view class="top-title exam-title-line">
            <text>英语二真题工坊</text>
          </view>
          <view class="top-subtitle exam-subtitle">{{ headerSubtitle }}</view>
        </view>
        <view class="exam-head-actions">
          <button
            class="exam-head-btn is-lore"
            aria-label="管理角色设定卡"
            @click="openLoreManager()"
          >
            <AppIcon name="book" :size="15" />
            <text class="exam-head-btn-text">设定卡</text>
            <text class="exam-head-badge">{{ exam.loreCards.length }}</text>
          </button>
          <button
            class="exam-head-btn is-ghost"
            aria-label="打开 Prompt 与导入 JSON"
            @click="openImportModal"
          >
            <AppIcon name="upload" :size="15" />
            <text class="exam-head-btn-text">导入</text>
          </button>
          <button
            class="exam-head-btn is-primary"
            :disabled="generating"
            :aria-label="`生成新${activePluginLabel}`"
            @click="onClickGenerateEntry"
          >
            <AppIcon name="sparkles" :size="15" />
            <text class="exam-head-btn-text">{{ generating ? '出题中' : `新${activePluginShortLabel}` }}</text>
          </button>
        </view>
      </view>

      <!-- 题型频道条（插件化扩展位） -->
      <scroll-view scroll-x class="exam-channel-scroll" :show-scrollbar="false">
        <view class="exam-channel-row">
          <button
            v-for="plugin in examPlugins"
            :key="plugin.id"
            class="exam-channel-chip"
            :class="{
              on: activePluginId === plugin.id && plugin.available,
              'is-locked': !plugin.available
            }"
            :aria-pressed="activePluginId === plugin.id && plugin.available"
            @click="selectPlugin(plugin)"
          >
            <text class="exam-channel-label">{{ plugin.shortLabel }}</text>
            <text
              class="exam-channel-badge"
              :class="plugin.available ? 'is-live' : 'is-soon'"
            >{{ plugin.available ? (plugin.practiceScoreLabel || `${plugin.totalScore}分`) : plugin.badge }}</text>
          </button>
        </view>
      </scroll-view>
      <text v-if="activePlugin.paperScoreNote" class="exam-channel-note">
        {{ activePlugin.label }} · {{ activePlugin.paperScoreNote }}
      </text>

      <!-- 4 个子视图切换胶囊 -->
      <view class="exam-tabs" role="tablist" aria-label="工坊视图切换">
        <button
          v-for="tab in viewTabs"
          :key="tab.id"
          class="exam-tab-pill"
          :class="{ on: activeTab === tab.id }"
          role="tab"
          :aria-selected="activeTab === tab.id"
          @click="switchTab(tab.id)"
        >
          <text class="exam-tab-label">{{ tab.label }}</text>
          <text v-if="tab.count > 0" class="exam-tab-count">{{ tab.count }}</text>
        </button>
      </view>

      <!-- 后台新题/精批就绪轻量条（显式路由进入收藏/错题时不抢焦，由用户按需点击切换） -->
      <view
        v-if="!generating && !exam.grading && exam.totalUnreadCount > 0 && exam.backgroundSummaryText"
        class="exam-ready-banner glass-card"
        role="status"
      >
        <button class="exam-ready-main" @click="onOpenPendingReady">
          <view class="exam-ready-dot" aria-hidden="true" />
          <text class="exam-ready-text">{{ exam.backgroundSummaryText }}</text>
        </button>
        <button
          class="exam-lore-toast-close"
          aria-label="忽略后台就绪提示"
          @click="dismissPendingReady"
        >
          <AppIcon name="close" :size="13" />
        </button>
      </view>

      <!-- 联网自动收录设定卡提示条（仅当卡片已在角色设定卡列表中真实可见时展示） -->
      <view
        v-if="visibleRecentWebLoreCards.length > 0"
        class="exam-lore-toast-banner glass-card"
        role="status"
      >
        <button
          class="exam-lore-toast-main"
          @click="openLoreManager(visibleRecentWebLoreCards[0].id)"
        >
          <text class="exam-lore-toast-text">
            🌐 已联网收录设定卡「{{ visibleRecentWebLoreCards.map((c) => c.keyword).join('、') }}」· 点此查看
          </text>
        </button>
        <button
          class="exam-lore-toast-close"
          aria-label="关闭设定卡提示"
          @click="recentWebLoreCards = []"
        >
          <AppIcon name="close" :size="13" />
        </button>
      </view>

      <!-- 生成中状态条 / 错误提示条 -->
      <view v-if="generating" class="exam-gen-banner glass-card" role="status">
        <view class="exam-gen-top">
          <view class="exam-gen-dot" aria-hidden="true" />
          <text class="exam-gen-title">{{ genStatusText }}</text>
          <button
            v-if="activeGenChannel === 'cloud'"
            class="exam-gen-cancel"
            @click="cancelGeneration"
          >取消</button>
        </view>
        <text v-if="streamCharCount > 0" class="exam-gen-meta">
          已接收 {{ streamCharCount }} 字符 · 完成后自动校验 JSON 并渲染交互正文
        </text>
      </view>

      <view v-else-if="genError" class="exam-error-banner glass-card" role="alert">
        <view class="exam-error-main">
          <text class="exam-error-title">{{ canContinueGenerate ? '输出因长度上限被截断' : '本次命题未完成' }}</text>
          <text class="exam-error-desc">{{ genError }}</text>
        </view>
        <view class="exam-error-actions">
          <button
            v-if="canContinueGenerate"
            class="exam-mini-btn is-primary"
            :disabled="generating"
            @click="continueGenerate"
          >
            <AppIcon name="sparkles" :size="13" />
            <text>一键续写补全</text>
          </button>
          <button
            v-if="canRetryGenerate"
            class="exam-mini-btn"
            :class="{ 'is-primary': !canContinueGenerate }"
            :disabled="generating"
            @click="retryLastGenerate"
          >
            <AppIcon name="reset" :size="13" />
            <text>一键重试命题</text>
          </button>
          <button class="exam-mini-btn is-accent" @click="openImportModal">
            <text>手动导入 JSON</text>
          </button>
          <button class="exam-mini-btn" @click="exam.dismissGeneratingError()">
            <text>收起</text>
          </button>
        </view>
      </view>

      <!-- ════════════════ 视图一：刷一篇 ════════════════ -->
      <view v-if="activeTab === 'practice'" class="exam-practice-wrap">
        <view v-if="!activePassage" class="exam-empty-card glass-card">
          <view class="exam-empty-icon">
            <AppIcon name="book" :size="36" />
          </view>
          <text class="exam-empty-title">还没有{{ activePluginLabel }}篇章</text>
          <text class="exam-empty-desc">
            {{ activeEmptyDesc }}
          </text>
          <view class="exam-empty-actions">
            <button
              class="primary-button exam-empty-cta"
              :disabled="generating"
              @click="onClickGenerateEntry"
            >
              <AppIcon name="sparkles" :size="18" />
              <text>{{ settings.aiFeatures.examCustomEnabled ? `定制生成一篇${activePluginShortLabel}` : `一键生成${activePluginShortLabel}` }}</text>
            </button>
            <button class="secondary-button exam-empty-cta" @click="openImportModal">
              <AppIcon name="upload" :size="18" />
              <text>复制 Prompt / 导入 JSON</text>
            </button>
          </view>
        </view>

        <!-- ════════════════ 主观题（英译汉 Part C / 写作 Part A & B）专属工作区 ════════════════ -->
        <view v-else-if="isSubjectivePassage" class="exam-split">
          <!-- 左栏：题干 / 原文 / 原生 SVG 图表 -->
          <view class="exam-passage-pane">
            <view class="exam-passage-head glass-card">
              <view class="exam-passage-title-row">
                <text class="exam-passage-title serif">{{ activePassage.title }}</text>
                <button
                  class="exam-star-btn"
                  :class="{ 'is-fav': activePassage.favorite }"
                  :aria-pressed="activePassage.favorite"
                  :aria-label="activePassage.favorite ? '取消收藏题目' : '收藏题目'"
                  @click="onTogglePassageFavorite(activePassage.id)"
                >
                  <svg
                    class="exam-svg"
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    :fill="activePassage.favorite ? 'currentColor' : 'none'"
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
                <text class="exam-meta-pill is-accent">{{ subjectiveTypeBadge(activePassage) }}</text>
                <text class="exam-meta-pill">{{ activePassage.topic }}</text>
                <text v-if="activePassage.examType === 'translation'" class="exam-meta-pill">
                  {{ activePassage.wordCount }} 词 · 15 分
                </text>
                <text v-else-if="activePassage.writingSpec" class="exam-meta-pill">
                  {{ activePassage.writingSpec.wordLimit.min }}–{{ activePassage.writingSpec.wordLimit.max }} 词 · {{ totalScoreOf(activePassage) }} 分
                </text>
                <text
                  v-if="activePassage.gradeReport"
                  class="exam-meta-pill"
                  :class="scoreToneClass(activePassage.gradeReport.score, activePassage.gradeReport.maxScore)"
                >
                  {{ activePassage.gradeReport.score }} / {{ activePassage.gradeReport.maxScore }} 分 · {{ activePassage.gradeReport.bandLabel }}
                </text>
              </view>

              <view v-if="activePassage.examType === 'translation'" class="exam-tool-strip">
                <button
                  class="exam-switch-chip"
                  :class="{ on: showHighlights }"
                  :aria-pressed="showHighlights"
                  @click="showHighlights = !showHighlights"
                >
                  <text class="exam-switch-dot is-highlight" aria-hidden="true" />
                  <text>{{ showHighlights ? '核心词高亮：开' : '核心词高亮：关' }}</text>
                </button>
                <button
                  v-if="activePassage.translationSpec?.referenceTranslation"
                  class="exam-switch-chip"
                  :class="{ on: showTranslations }"
                  :aria-pressed="showTranslations"
                  @click="showTranslations = !showTranslations"
                >
                  <text class="exam-switch-dot is-trans" aria-hidden="true" />
                  <text>{{ showTranslations ? '参考译文：开' : '参考译文：关' }}</text>
                </button>
              </view>
            </view>

            <!-- ① 英译汉原文区（复用核心词点词查询） -->
            <template v-if="activePassage.examType === 'translation'">
              <view class="exam-article glass-card">
                <view v-if="activePassage.translationSpec?.directions" class="exam-subj-directions">
                  <text class="exam-subj-dir-tag">Directions</text>
                  <text class="exam-subj-dir-text serif">{{ activePassage.translationSpec.directions }}</text>
                </view>
                <view class="exam-article-tip">
                  <text>点击段落中任意英文词即可查释义、定位 2192 词库课次与收藏</text>
                </view>
                <view
                  v-for="(paraTokens, pIdx) in tokenizedParagraphs"
                  :key="`${activePassage.id}_tp_${pIdx}`"
                  class="exam-para-block"
                >
                  <view class="exam-para-line">
                    <text class="exam-para-index">P{{ pIdx + 1 }}</text>
                    <view class="exam-para-text serif"><template
                        v-for="(tok, tIdx) in paraTokens"
                        :key="tIdx"
                      ><text
                          class="exam-token"
                          :class="tokenClasses(tok)"
                          @click="onClickToken(tok)"
                        >{{ tok.text }}</text></template></view>
                  </view>
                </view>

                <view
                  v-if="showTranslations && activePassage.translationSpec?.referenceTranslation"
                  class="exam-trans-box"
                >
                  <text class="exam-trans-tag">参</text>
                  <text class="exam-trans-text">{{ activePassage.translationSpec.referenceTranslation }}</text>
                </view>

                <view
                  v-if="activePassage.translationSpec?.keyPoints?.length && (activePassage.submitted || showTranslations)"
                  class="exam-subj-keypoints"
                >
                  <text class="exam-subj-sub-title">核心采分点提示</text>
                  <view
                    v-for="(kp, kIdx) in activePassage.translationSpec.keyPoints"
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
            <template v-else-if="activePassage.writingSpec">
              <WritingChartView
                v-if="activePassage.writingSpec.chart"
                :chart="activePassage.writingSpec.chart"
                class="exam-subj-chart"
              />

              <view class="exam-article glass-card">
                <view class="exam-subj-directions">
                  <text class="exam-subj-dir-tag">
                    {{ activePassage.writingSpec.part === 'small' ? `小作文 · ${activePassage.writingSpec.genre}` : '图表大作文 · Part B' }}
                  </text>
                  <text class="exam-subj-dir-text serif">{{ activePassage.writingSpec.directions }}</text>
                </view>

                <view v-if="activePassage.writingSpec.requirements.length > 0" class="exam-subj-keypoints">
                  <text class="exam-subj-sub-title">审题要点</text>
                  <view
                    v-for="(req, rIdx) in activePassage.writingSpec.requirements"
                    :key="`req-${rIdx}`"
                    class="exam-subj-kp-item"
                  >
                    <text class="exam-subj-kp-num">{{ rIdx + 1 }}</text>
                    <text class="exam-subj-kp-text">{{ req }}</text>
                  </view>
                </view>

                <view v-if="activePassage.writingSpec.sampleOutline?.length" class="exam-subj-outline">
                  <button class="exam-switch-chip" :class="{ on: showWritingOutline }" @click="showWritingOutline = !showWritingOutline">
                    <text>{{ showWritingOutline ? '收起参考提纲' : '展开三段式参考提纲' }}</text>
                  </button>
                  <view v-if="showWritingOutline" class="exam-subj-outline-list">
                    <text
                      v-for="(step, sIdx) in activePassage.writingSpec.sampleOutline"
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
                    {{ activePassage.examType === 'translation' ? '中文译文作答区' : '英文作文作答区' }}
                  </text>
                  <text class="exam-subj-word-stat" :class="subjectiveCountTone">
                    {{ subjectiveWordStatText }}
                  </text>
                </view>
                <button
                  v-if="subjectiveDraft.trim()"
                  class="exam-mini-btn"
                  @click="clearSubjectiveDraft"
                >清空</button>
              </view>

              <textarea
                v-model="subjectiveDraft"
                class="exam-subj-textarea"
                :class="{ serif: activePassage.examType === 'writing' }"
                maxlength="8000"
                :placeholder="activePassage.examType === 'translation'
                  ? '在这里输入你的中文译文（或直接点击下方「📷 拍手写稿交卷」拍照提交）…'
                  : 'Write your English essay here (or tap the camera button below to submit handwritten sheets)...'"
                aria-label="主观题作答文本框"
                @input="onSubjectiveDraftInput"
              />

              <!-- 手写拍照交卷栏（支持 1–2 页） -->
              <view class="exam-hw-section">
                <view class="exam-hw-bar">
                  <button
                    class="exam-hw-primary-btn"
                    :disabled="gradingThisPassage || uploadingHandwriting"
                    @click="onPickHandwriting('camera')"
                  >
                    <AppIcon name="image" :size="16" />
                    <text>📷 拍手写稿交卷（{{ handwritingRefs.length }}/2 页）</text>
                  </button>
                  <button
                    class="exam-mini-btn"
                    :disabled="gradingThisPassage || uploadingHandwriting"
                    @click="onPickHandwriting('album')"
                  >
                    <text>相册选图</text>
                  </button>
                </view>

                <text v-if="!lab.visionSupported" class="exam-hw-vision-hint">
                  提示：当前配置未启用识图（{{ lab.visionReason || '请切至支持识图的云端模型如 Gemini / GPT-4o / Qwen-VL' }}），可先键盘输入交卷。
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
                      @click.stop="onRemoveHandwriting(refItem.imageId)"
                    >
                      <AppIcon name="close" :size="12" />
                    </button>
                  </view>
                </view>
              </view>

              <!-- 精批中状态 / 报错提示 -->
              <view v-if="gradingThisPassage" class="exam-subj-status-bar" role="status">
                <view class="exam-gen-dot" aria-hidden="true" />
                <text class="exam-subj-status-text">{{ exam.gradingStatus || '正在精批答卷…' }}</text>
              </view>
              <view v-else-if="exam.gradingError" class="exam-subj-error-bar" role="alert">
                <text class="exam-subj-error-text">{{ exam.gradingError }}</text>
                <button class="exam-mini-btn" @click="exam.dismissGradingError()">收起</button>
              </view>

              <!-- 提交精批按钮组 -->
              <view class="exam-subj-submit-row">
                <button
                  v-if="handwritingRefs.length > 0"
                  class="primary-button exam-submit-btn"
                  :disabled="gradingThisPassage"
                  @click="onSubmitSubjectiveGrade(true)"
                >
                  <AppIcon name="sparkles" :size="17" />
                  <text>{{ gradingThisPassage ? '手写识图精批中…' : '📷 交卷手写拍照精批' }}</text>
                </button>
                <button
                  :class="handwritingRefs.length > 0 ? 'secondary-button exam-submit-btn' : 'primary-button exam-submit-btn'"
                  :disabled="gradingThisPassage || !subjectiveDraft.trim()"
                  @click="onSubmitSubjectiveGrade(false)"
                >
                  <AppIcon name="check" :size="17" />
                  <text>{{ gradingThisPassage ? '精批中…' : (handwritingRefs.length > 0 ? '按文字稿精批' : '交卷 AI 红笔精批') }}</text>
                </button>
              </view>
            </view>

            <!-- ════════════════ 精批结果报告面板 ════════════════ -->
            <view v-if="activePassage.gradeReport" class="exam-report-stack">
              <!-- ① 手写识别转录稿可编辑卡（手写交卷时置顶） -->
              <view
                v-if="activePassage.gradeReport.isHandwritten || activePassage.handwritingTranscript"
                class="exam-report-card glass-card is-transcript"
              >
                <view class="exam-report-head">
                  <text class="exam-report-title">📝 手写识别转录稿（可核对修改）</text>
                  <button
                    class="exam-mini-btn is-primary"
                    :disabled="gradingThisPassage || !transcriptDraft.trim()"
                    @click="onRegradeWithTranscript"
                  >
                    <AppIcon name="reset" :size="12" />
                    <text>按修改后文字重批</text>
                  </button>
                </view>
                <text class="exam-report-tip">若个别字词识别有偏差，可直接编辑下方转录文字并点击「按修改后文字重批」。</text>
                <textarea
                  v-model="transcriptDraft"
                  class="exam-subj-textarea is-compact"
                  maxlength="8000"
                  aria-label="手写识别转录稿"
                  @input="onTranscriptDraftInput"
                />
              </view>

              <!-- ② 考研真题档位与分数卡 -->
              <view class="exam-report-card glass-card is-score">
                <view class="exam-report-score-row">
                  <view class="exam-report-score-main">
                    <text class="exam-score-num serif">{{ activePassage.gradeReport.score }}</text>
                    <text class="exam-score-denom">/ {{ activePassage.gradeReport.maxScore }} 分</text>
                    <text class="exam-band-pill">{{ activePassage.gradeReport.bandLabel }}</text>
                  </view>
                  <button
                    class="exam-star-pill-btn"
                    :class="{ 'is-fav': exam.isReportFavorited(activePassage.id) }"
                    @click="onToggleFavoriteReport"
                  >
                    <text>{{ exam.isReportFavorited(activePassage.id) ? '★ 已收藏精批' : '☆ 收藏整篇精批' }}</text>
                  </button>
                </view>

                <text class="exam-report-overall">{{ activePassage.gradeReport.overallComment }}</text>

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
                v-if="activePassage.gradeReport.corrections.length > 0"
                class="exam-report-card glass-card"
              >
                <view class="exam-report-head">
                  <text class="exam-report-title">🖍️ 逐句红笔批改（{{ activePassage.gradeReport.corrections.length }} 处）</text>
                </view>
                <view class="exam-corr-list">
                  <view
                    v-for="(item, cIdx) in activePassage.gradeReport.corrections"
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
                      <button
                        v-if="item.improved"
                        class="exam-mini-btn is-accent"
                        @click="onFavoriteSentence(item.improved)"
                      >
                        <text>⭐ 收藏范句</text>
                      </button>
                    </view>
                  </view>
                </view>
              </view>

              <!-- ④ ✨ 用你背过的词升级表达（2192 核心词库闭环） -->
              <view
                v-if="activePassage.gradeReport.vocabUpgrades.length > 0"
                class="exam-report-card glass-card is-vocab"
              >
                <view class="exam-report-head">
                  <text class="exam-report-title">
                    {{ activePassage.examType === 'translation' ? '✨ 已背词库点拨与表达衔接' : '✨ 用你背过的词升级表达' }}
                  </text>
                  <text class="exam-report-sub-badge">点击升级词可查课次</text>
                </view>
                <view class="exam-up-list">
                  <view
                    v-for="(up, uIdx) in activePassage.gradeReport.vocabUpgrades"
                    :key="`up-${uIdx}`"
                    class="exam-up-item"
                  >
                    <view class="exam-up-top">
                      <text class="exam-up-orig">{{ up.original }}</text>
                      <text class="exam-up-arrow">→</text>
                      <button class="exam-up-word-btn" @click="onClickUpgradeWord(up)">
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
                      <button
                        class="exam-mini-btn"
                        @click="onFavoriteSentence(up.example)"
                      >⭐ 收藏</button>
                    </view>
                  </view>
                </view>
              </view>

              <!-- ⑤ 高分参考范文 / 参考译文 -->
              <view
                v-if="activePassage.gradeReport.referenceModel"
                class="exam-report-card glass-card"
              >
                <view class="exam-report-head">
                  <text class="exam-report-title">
                    {{ activePassage.examType === 'translation' ? '📖 高分参考译文' : '📖 高分参考范文' }}
                  </text>
                  <view class="exam-report-acts">
                    <button
                      class="exam-mini-btn is-accent"
                      :class="{ 'is-speaking': speakingModel }"
                      @click="onToggleSpeakReferenceModel"
                    >
                      <AppIcon name="volume" :size="13" />
                      <text>{{ speakingModel ? '停止朗读' : '一键朗读' }}</text>
                    </button>
                    <button
                      class="exam-mini-btn"
                      @click="onCopyReferenceModel"
                    >
                      <text>复制</text>
                    </button>
                    <button
                      class="exam-mini-btn is-accent"
                      @click="onToggleFavoriteReport"
                    >
                      <text>{{ exam.isReportFavorited(activePassage.id) ? '★ 已收藏' : '☆ 收藏' }}</text>
                    </button>
                  </view>
                </view>
                <text class="exam-report-model-text serif">{{ activePassage.gradeReport.referenceModel }}</text>
              </view>
            </view>
          </view>
        </view>

        <view v-else class="exam-split">
          <!-- 左栏：文章头部 + 分词交互正文 -->
          <view class="exam-passage-pane">
            <view class="exam-passage-head glass-card">
              <view class="exam-passage-title-row">
                <text class="exam-passage-title serif">{{ activePassage.title }}</text>
                <button
                  class="exam-star-btn"
                  :class="{ 'is-fav': activePassage.favorite }"
                  :aria-pressed="activePassage.favorite"
                  :aria-label="activePassage.favorite ? '取消收藏文章' : '收藏文章'"
                  @click="onTogglePassageFavorite(activePassage.id)"
                >
                  <svg
                    class="exam-svg"
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    :fill="activePassage.favorite ? 'currentColor' : 'none'"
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
                <text class="exam-meta-pill is-accent">{{ activePassage.topic }}</text>
                <text class="exam-meta-pill">{{ activePassage.structure }}</text>
                <text class="exam-meta-pill">{{ activePassage.wordCount }} 词</text>
                <text v-if="activePassage.embeddedWords.length > 0" class="exam-meta-pill">
                  埋词 {{ activePassage.embeddedWords.length }}
                </text>
                <text
                  v-if="activePassage.submitted"
                  class="exam-meta-pill"
                  :class="scoreToneClass(activePassage.score, totalScoreOf(activePassage))"
                >
                  {{ activePassage.score }} / {{ totalScoreOf(activePassage) }} 分
                </text>
              </view>

              <!-- 精读开关栏 -->
              <view class="exam-tool-strip">
                <button
                  class="exam-switch-chip"
                  :class="{ on: showHighlights }"
                  :aria-pressed="showHighlights"
                  @click="showHighlights = !showHighlights"
                >
                  <text class="exam-switch-dot is-highlight" aria-hidden="true" />
                  <text>{{ showHighlights ? '精读高亮：开' : '精读高亮：关' }}</text>
                </button>
                <button
                  class="exam-switch-chip"
                  :class="{ on: showTranslations }"
                  :aria-pressed="showTranslations"
                  @click="showTranslations = !showTranslations"
                >
                  <text class="exam-switch-dot is-trans" aria-hidden="true" />
                  <text>{{ showTranslations ? '逐段精译：开' : '逐段精译：关' }}</text>
                </button>
              </view>

              <!-- 高亮图例（仅开启精读高亮时展示） -->
              <view v-if="showHighlights" class="exam-legend">
                <view class="exam-legend-item">
                  <text class="exam-legend-swatch is-nemesis" />
                  <text>宿敌词</text>
                </view>
                <view class="exam-legend-item">
                  <text class="exam-legend-swatch is-rare" />
                  <text>熟词僻义</text>
                </view>
                <view class="exam-legend-item">
                  <text class="exam-legend-swatch is-embedded" />
                  <text>埋入目标</text>
                </view>
                <view class="exam-legend-item">
                  <text class="exam-legend-swatch is-core" />
                  <text>核心词</text>
                </view>
                <view v-if="activeEvidenceParagraph >= 0" class="exam-legend-item">
                  <text class="exam-legend-swatch is-evidence" />
                  <text>证据句</text>
                </view>
              </view>
            </view>

            <!-- 正文段落列表（零 v-html 纯 token 渲染；完形填空自动渲染可点击内联空位） -->
            <view class="exam-article glass-card">
              <view class="exam-article-tip">
                <text>
                  {{ activePassage.examType === 'cloze'
                    ? '点击正文空位定位选项，或点击任意英文词查释义定位课次'
                    : '点击正文任意英文词即可查释义、定位课次与收藏记笔记' }}
                </text>
              </view>
              <view
                v-for="(paraTokens, pIdx) in tokenizedParagraphs"
                :id="`exam-para-${pIdx}`"
                :key="`${activePassage.id}_p_${pIdx}`"
                class="exam-para-block"
                :class="{ 'is-evidence-para': activeEvidenceParagraph === pIdx }"
              >
                <view class="exam-para-line">
                  <text class="exam-para-index">P{{ pIdx + 1 }}</text>
                  <view class="exam-para-text serif"><template
                      v-for="(tok, tIdx) in paraTokens"
                      :key="tIdx"
                    ><text
                        v-if="tok.isBlank"
                        class="exam-cloze-blank"
                        :class="clozeBlankClasses(tok)"
                        @click.stop="onClickClozeBlank(tok)"
                      >{{ clozeBlankLabel(tok) }}</text><text
                        v-else
                        class="exam-token"
                        :class="tokenClasses(tok)"
                        @click="onClickToken(tok)"
                      >{{ tok.text }}</text></template></view>
                </view>
                <view
                  v-if="showTranslations && activePassage.translations[pIdx]"
                  class="exam-trans-box"
                >
                  <text class="exam-trans-tag">译</text>
                  <text class="exam-trans-text">{{ activePassage.translations[pIdx] }}</text>
                </view>
              </view>
            </view>

            <!-- 新题型 Part B：7 项选项池 [A]–[G] -->
            <view
              v-if="activePassage.examType === 'new_type' && activePassage.optionBank && activePassage.optionBank.length"
              class="exam-bank-card glass-card"
            >
              <view class="exam-bank-head">
                <text class="exam-bank-title">
                  {{ activePassage.newTypeSubtype === 'matching' ? '观点匹配池（A–G）' : '小标题选项池（A–G）' }}
                </text>
                <text class="exam-bank-sub">已使用 {{ usedBankKeys.size }} / {{ activePassage.questions.length }}</text>
              </view>
              <view class="exam-bank-list">
                <view
                  v-for="(item, bIdx) in activePassage.optionBank"
                  :key="item.key"
                  class="exam-bank-item"
                  :class="{ 'is-used': usedBankKeys.has(bIdx) }"
                >
                  <text class="exam-bank-key">{{ item.key }}</text>
                  <view class="exam-bank-body">
                    <text class="exam-bank-text serif">{{ item.text }}</text>
                    <text
                      v-if="(activePassage.submitted || showTranslations) && item.translation"
                      class="exam-bank-zh"
                    >{{ item.translation }}</text>
                  </view>
                  <text v-if="usedBankKeys.has(bIdx)" class="exam-bank-used-tag">已用</text>
                </view>
              </view>
            </view>
          </view>

          <!-- 右栏：评分栏 + 5 道四选题 -->
          <view class="exam-questions-pane">
            <!-- 作答进度 / 交卷得分条 -->
            <view class="exam-score-bar glass-card">
              <template v-if="retryWrongMode">
                <view class="exam-score-top">
                  <view class="exam-score-copy">
                    <text class="exam-score-title">只重做错题模式</text>
                    <text class="exam-score-sub">
                      待攻克 {{ retryQuestions.length }} 题 · 已选 {{ retryAnsweredCount }} / {{ retryQuestions.length }}（答对自动移出错题本）
                    </text>
                  </view>
                  <button class="exam-mini-btn" @click="exitRetryWrongMode">
                    <text>退出重做</text>
                  </button>
                </view>
              </template>

              <template v-else-if="activePassage.submitted">
                <view class="exam-score-top">
                  <view class="exam-score-main">
                    <text class="exam-score-num serif">{{ activePassage.score }}</text>
                    <text class="exam-score-denom">/ {{ totalScoreOf(activePassage) }} 分</text>
                  </view>
                  <view class="exam-score-meta">
                    <text class="exam-score-pill is-correct">对 {{ passageCorrectCount }} 题</text>
                    <text
                      class="exam-score-pill"
                      :class="activePassage.wrongQuestionIds.length > 0 ? 'is-wrong' : 'is-correct'"
                    >
                      {{ activePassage.wrongQuestionIds.length > 0 ? `未攻克错题 ${activePassage.wrongQuestionIds.length}` : '已全部攻克' }}
                    </text>
                  </view>
                </view>
                <view class="exam-progress-track" aria-hidden="true">
                  <view
                    class="exam-progress-fill"
                    :style="{ transform: `scaleX(${scoreRatio})` }"
                  />
                </view>
                <view v-if="activePassage.wrongQuestionIds.length > 0" class="exam-score-actions">
                  <button class="exam-retry-btn" @click="enterRetryWrongMode">
                    <AppIcon name="reset" :size="15" />
                    <text>只重做错题（{{ activePassage.wrongQuestionIds.length }}）</text>
                  </button>
                </view>
              </template>

              <template v-else>
                <view class="exam-score-top">
                  <view class="exam-score-copy">
                    <text class="exam-score-title">答题卡（每题 {{ questionScoreOf(activePassage) }} 分，共 {{ totalScoreOf(activePassage) }} 分）</text>
                    <text class="exam-score-sub">
                      已作答 {{ answeredCount }} / {{ activePassage.questions.length }} 题
                    </text>
                  </view>
                  <text class="exam-progress-badge">{{ answeredCount }}/{{ activePassage.questions.length }}</text>
                </view>
                <view class="exam-progress-track" aria-hidden="true">
                  <view
                    class="exam-progress-fill is-accent"
                    :style="{ transform: `scaleX(${answeredRatio})` }"
                  />
                </view>
              </template>
            </view>

            <!-- 题目卡片列表 -->
            <view class="exam-q-list">
              <view
                v-for="q in displayedQuestions"
                :id="`exam-q-${q.id}`"
                :key="q.id"
                class="exam-q-card glass-card"
                :class="{
                  'is-focused': focusedQuestionId === q.id,
                  'is-q-wrong': activePassage.submitted && !retryWrongMode && isQuestionWrong(q),
                  'is-q-right': activePassage.submitted && !retryWrongMode && !isQuestionWrong(q)
                }"
                @click="focusQuestion(q)"
              >
                <view class="exam-q-head">
                  <view class="exam-q-tags">
                    <text class="exam-q-num">Q{{ q.index + 1 }}</text>
                    <text class="exam-q-type">{{ questionTypeLabel(q.type) }}</text>
                    <text
                      v-if="activePassage.submitted && !retryWrongMode"
                      class="exam-q-status"
                      :class="isQuestionWrong(q) ? 'is-wrong' : 'is-correct'"
                    >{{ isQuestionWrong(q) ? '待攻克' : `答对 +${questionScoreOf(activePassage)}` }}</text>
                  </view>
                  <button
                    class="exam-star-btn is-small"
                    :class="{ 'is-fav': isQuestionFavorited(activePassage, q.id) }"
                    :aria-pressed="isQuestionFavorited(activePassage, q.id)"
                    :aria-label="isQuestionFavorited(activePassage, q.id) ? '取消收藏此题' : '收藏此题'"
                    @click.stop="onToggleQuestionFavorite(activePassage.id, q.id)"
                  >
                    <svg
                      class="exam-svg"
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      :fill="isQuestionFavorited(activePassage, q.id) ? 'currentColor' : 'none'"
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

                <text class="exam-q-stem serif">{{ q.stem }}</text>

                <view v-if="activePassage.examType === 'new_type'" class="exam-newtype-grid">
                  <button
                    v-for="(opt, oIdx) in q.options"
                    :key="oIdx"
                    class="exam-newtype-btn"
                    :class="optionClasses(q, oIdx)"
                    @click.stop="onPickOption(q, oIdx)"
                  >
                    <text class="exam-newtype-letter">{{ LETTERS[oIdx] }}</text>
                  </button>
                </view>
                <view v-else class="exam-opt-list">
                  <button
                    v-for="(opt, oIdx) in q.options"
                    :key="oIdx"
                    class="exam-opt-btn"
                    :class="optionClasses(q, oIdx)"
                    @click.stop="onPickOption(q, oIdx)"
                  >
                    <text class="exam-opt-letter">{{ LETTERS[oIdx] }}</text>
                    <text class="exam-opt-text">{{ opt }}</text>
                    <AppIcon
                      v-if="showAnswerMarks && oIdx === q.answer"
                      class="exam-opt-mark"
                      name="check"
                      :size="16"
                    />
                    <AppIcon
                      v-else-if="showAnswerMarks && currentAnswerOf(q) === oIdx && oIdx !== q.answer"
                      class="exam-opt-mark"
                      name="close"
                      :size="16"
                    />
                  </button>
                </view>

                <!-- 交卷后解析与证据定位 -->
                <view v-if="activePassage.submitted && !retryWrongMode" class="exam-explain-box">
                  <view class="exam-explain-head">
                    <text class="exam-explain-ans">正确答案：{{ LETTERS[q.answer] }}</text>
                    <text v-if="currentAnswerOf(q) !== null" class="exam-explain-user">
                      你的选择：{{ LETTERS[currentAnswerOf(q)!] }}
                    </text>
                    <text v-else class="exam-explain-user is-miss">未作答</text>
                  </view>

                  <!-- 题干与选项逐项中文译文（兼容旧篇章与 4–7 项新题型） -->
                  <view
                    v-if="q.questionTranslation || (q.optionTranslations && q.optionTranslations.length === q.options.length)"
                    class="exam-q-trans-block"
                  >
                    <view v-if="q.questionTranslation" class="exam-q-trans-stem">
                      <text class="exam-q-trans-tag">题干译文</text>
                      <text class="exam-q-trans-stem-text">{{ q.questionTranslation }}</text>
                    </view>
                    <view
                      v-if="q.optionTranslations && q.optionTranslations.length === q.options.length"
                      class="exam-q-trans-opts"
                    >
                      <view
                        v-for="(optZh, oIdx) in q.optionTranslations"
                        :key="oIdx"
                        class="exam-q-trans-opt"
                        :class="{
                          'is-ans': oIdx === q.answer,
                          'is-picked-wrong': currentAnswerOf(q) === oIdx && oIdx !== q.answer
                        }"
                      >
                        <text class="exam-q-trans-letter">{{ LETTERS[oIdx] }}.</text>
                        <text class="exam-q-trans-opt-text">{{ optZh }}</text>
                        <text v-if="oIdx === q.answer" class="exam-q-trans-ans-tag">正解</text>
                      </view>
                    </view>
                  </view>

                  <text class="exam-explain-text">{{ q.explanation || '暂无中文解析。' }}</text>
                  <view class="exam-explain-actions">
                    <button
                      class="exam-locate-btn"
                      @click.stop="locateEvidence(q)"
                    >
                      <AppIcon name="target" :size="13" />
                      <text>定位原文第 {{ q.evidenceParagraph + 1 }} 段</text>
                    </button>
                    <button
                      class="exam-ask-btn"
                      @click.stop="askAiAboutQuestion(q)"
                    >
                      <AppIcon name="sparkles" :size="13" />
                      <text>问 AI 精讲</text>
                    </button>
                  </view>
                </view>
              </view>
            </view>

            <!-- 交卷 / 错题重做提交按钮 -->
            <view class="exam-submit-wrap">
              <button
                v-if="retryWrongMode"
                class="primary-button exam-submit-btn"
                :disabled="retryAnsweredCount === 0"
                @click="submitRetryWrong"
              >
                <AppIcon name="check" :size="18" />
                <text>提交错题重做（{{ retryAnsweredCount }}/{{ retryQuestions.length }}）</text>
              </button>
              <button
                v-else-if="!activePassage.submitted"
                class="primary-button exam-submit-btn"
                @click="onClickSubmitPassage"
              >
                <AppIcon name="check" :size="18" />
                <text>
                  {{ answeredCount === activePassage.questions.length ? `交卷评分（${totalScoreOf(activePassage)}分制）` : `交卷评分（已答 ${answeredCount}/${activePassage.questions.length}）` }}
                </text>
              </button>
            </view>
          </view>
        </view>
      </view>

      <!-- ════════════════ 视图二：阅读错题 ════════════════ -->
      <view v-else-if="activeTab === 'wrong'" class="exam-list-wrap">
        <view v-if="exam.wrongQuestions.length === 0" class="exam-empty-card glass-card">
          <view class="exam-empty-icon">
            <AppIcon name="check" :size="34" />
          </view>
          <text class="exam-empty-title">暂无未攻克真题错题</text>
          <text class="exam-empty-desc">刷完真题并交卷后，答错或漏答的题目会自动汇总到这里，随时回跳原文重做销账。</text>
          <button class="primary-button exam-empty-cta" @click="switchTab('practice')">
            <text>返回刷一篇</text>
          </button>
        </view>

        <view v-else class="exam-card-list">
          <view
            v-for="item in exam.wrongQuestions"
            :key="`${item.passageId}_${item.question.id}`"
            class="exam-item-card glass-card"
          >
            <view class="exam-item-head">
              <text class="exam-item-passage serif">{{ item.passageTitle }}</text>
              <text class="exam-meta-pill is-wrong">
                Q{{ item.question.index + 1 }} · {{ questionTypeLabel(item.question.type) }}
              </text>
            </view>
            <text class="exam-item-stem serif">{{ item.question.stem }}</text>
            <text v-if="item.question.questionTranslation" class="exam-item-stem-zh">
              译：{{ item.question.questionTranslation }}
            </text>
            <view
              v-if="item.question.optionTranslations && item.question.optionTranslations.length === item.question.options.length"
              class="exam-item-opts-zh"
            >
              <text
                v-for="(optZh, oIdx) in item.question.optionTranslations"
                :key="oIdx"
                class="exam-item-opt-zh"
                :class="{ 'is-ans': oIdx === item.question.answer }"
              >{{ LETTERS[oIdx] }}. {{ optZh }}</text>
            </view>
            <view class="exam-item-meta-row">
              <text class="exam-item-ans">
                原选：{{ item.userAnswer !== null ? LETTERS[item.userAnswer] : '未答' }}
                · 正解：{{ LETTERS[item.question.answer] }}
              </text>
              <text class="exam-item-para-tag">第 {{ item.question.evidenceParagraph + 1 }} 段</text>
            </view>
            <text v-if="item.evidenceParagraphText" class="exam-item-preview serif">
              {{ truncateText(item.evidenceParagraphText, 150) }}
            </text>
            <view class="exam-item-actions">
              <button
                class="exam-mini-btn is-accent"
                @click="jumpToPassageQuestion(item.passageId, item.question.id)"
              >
                <AppIcon name="target" :size="13" />
                <text>直达原文定位</text>
              </button>
              <button
                class="exam-mini-btn"
                @click="onRemoveWrongItem(item.passageId, item.question.id)"
              >
                <AppIcon name="check" :size="13" />
                <text>移出错题本</text>
              </button>
            </view>
          </view>
        </view>
      </view>

      <!-- ════════════════ 视图三：收藏题目 ════════════════ -->
      <view v-else-if="activeTab === 'fav_q'" class="exam-list-wrap">
        <view v-if="exam.favoriteQuestions.length === 0" class="exam-empty-card glass-card">
          <view class="exam-empty-icon">
            <AppIcon name="sparkles" :size="34" />
          </view>
          <text class="exam-empty-title">还没有收藏的题目</text>
          <text class="exam-empty-desc">刷题时点任意题目右上角的星标，即可跨文章汇总在这里精读复盘。</text>
          <button class="primary-button exam-empty-cta" @click="switchTab('practice')">
            <text>去刷真题</text>
          </button>
        </view>

        <view v-else class="exam-card-list">
          <view
            v-for="item in exam.favoriteQuestions"
            :key="`${item.passageId}_${item.question.id}`"
            class="exam-item-card glass-card"
          >
            <view class="exam-item-head">
              <text class="exam-item-passage serif">{{ item.passageTitle }}</text>
              <text class="exam-meta-pill is-accent">
                Q{{ item.question.index + 1 }} · {{ questionTypeLabel(item.question.type) }}
              </text>
            </view>
            <text class="exam-item-stem serif">{{ item.question.stem }}</text>
            <text v-if="item.question.questionTranslation" class="exam-item-stem-zh">
              译：{{ item.question.questionTranslation }}
            </text>
            <view
              v-if="item.question.optionTranslations && item.question.optionTranslations.length === item.question.options.length"
              class="exam-item-opts-zh"
            >
              <text
                v-for="(optZh, oIdx) in item.question.optionTranslations"
                :key="oIdx"
                class="exam-item-opt-zh"
                :class="{ 'is-ans': oIdx === item.question.answer }"
              >{{ LETTERS[oIdx] }}. {{ optZh }}</text>
            </view>
            <text v-if="item.question.explanation" class="exam-item-preview">
              {{ truncateText(item.question.explanation, 140) }}
            </text>
            <view class="exam-item-actions">
              <button
                class="exam-mini-btn is-accent"
                @click="jumpToPassageQuestion(item.passageId, item.question.id)"
              >
                <AppIcon name="book" :size="13" />
                <text>直达原文章</text>
              </button>
              <button
                class="exam-mini-btn"
                @click="onToggleQuestionFavorite(item.passageId, item.question.id)"
              >
                <text>取消收藏</text>
              </button>
            </view>
          </view>
        </view>
      </view>

      <!-- ════════════════ 视图四：历史与收藏文章 ════════════════ -->
      <view v-else class="exam-list-wrap">
        <view class="exam-archive-filter">
          <button
            class="exam-filter-chip"
            :class="{ on: archiveFilter === 'all' }"
            @click="archiveFilter = 'all'"
          >全部（{{ exam.archive.length }}）</button>
          <button
            class="exam-filter-chip"
            :class="{ on: archiveFilter === 'fav' }"
            @click="archiveFilter = 'fav'"
          >仅收藏（{{ exam.favoritePassages.length }}）</button>
        </view>

        <view v-if="filteredArchive.length === 0" class="exam-empty-card glass-card">
          <view class="exam-empty-icon">
            <AppIcon name="list" :size="34" />
          </view>
          <text class="exam-empty-title">
            {{ archiveFilter === 'fav' ? '还没有收藏的文章' : '存档列表为空' }}
          </text>
          <text class="exam-empty-desc">
            {{ archiveFilter === 'fav' ? '点击文章标题右侧星标即可永久收藏，不随存档上限淘汰。' : '生成或导入的第一套英语二真题会出现在这里。' }}
          </text>
          <button class="primary-button exam-empty-cta" @click="onClickGenerateEntry">
            <AppIcon name="sparkles" :size="17" />
            <text>生成新{{ activePluginShortLabel }}</text>
          </button>
        </view>

        <view v-else class="exam-card-list">
          <view
            v-for="item in filteredArchive"
            :key="item.id"
            class="exam-item-card glass-card is-archive-card"
            :class="{ 'is-active-archive': activePassage?.id === item.id }"
            @click="openArchivePassage(item.id)"
          >
            <view class="exam-item-head">
              <text class="exam-archive-title serif">{{ item.title }}</text>
              <view class="exam-archive-icons">
                <button
                  class="exam-star-btn is-small"
                  :class="{ 'is-fav': item.favorite }"
                  :aria-label="item.favorite ? '取消收藏文章' : '收藏文章'"
                  @click.stop="onTogglePassageFavorite(item.id)"
                >
                  <svg
                    class="exam-svg"
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    :fill="item.favorite ? 'currentColor' : 'none'"
                    stroke="currentColor"
                    stroke-width="1.9"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                  >
                    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                  </svg>
                </button>
                <button
                  class="exam-trash-btn"
                  :aria-label="`删除 ${item.title}`"
                  @click.stop="askDeletePassage(item)"
                >
                  <AppIcon name="trash" :size="15" />
                </button>
              </view>
            </view>

            <view class="exam-meta-pills">
              <text class="exam-meta-pill is-accent">{{ archiveTypeLabel(item) }}</text>
              <text class="exam-meta-pill">{{ item.topic }}</text>
              <text class="exam-meta-pill">{{ item.structure }}</text>
              <text class="exam-meta-pill">{{ item.wordCount }} 词</text>
              <text class="exam-meta-pill">{{ formatDate(item.createdAt) }}</text>
            </view>

            <view class="exam-archive-foot">
              <text
                v-if="item.submitted"
                class="exam-meta-pill"
                :class="scoreToneClass(item.score, totalScoreOf(item))"
              >{{ item.score }} / {{ totalScoreOf(item) }} 分</text>
              <text v-else class="exam-meta-pill">待作答</text>

              <text v-if="item.wrongQuestionIds.length > 0" class="exam-meta-pill is-wrong">
                错题 {{ item.wrongQuestionIds.length }}
              </text>
              <text v-if="item.favoriteQuestionIds.length > 0" class="exam-meta-pill is-gold">
                收藏题 {{ item.favoriteQuestionIds.length }}
              </text>
            </view>
          </view>
        </view>
      </view>
    </view>

    <!-- 角色设定卡管理抽屉/弹窗 -->
    <view
      v-if="loreManagerOpen"
      class="exam-lore-mask"
      data-no-bounce
      @click="closeLoreManager"
    >
      <view
        class="exam-lore-card"
        role="dialog"
        aria-modal="true"
        aria-label="角色设定卡管理"
        @click.stop
      >
        <view class="exam-lore-glow-bar" aria-hidden="true" />
        <view class="exam-lore-head">
          <view class="exam-lore-head-meta">
            <view class="exam-lore-title-row">
              <text class="exam-lore-title">角色设定卡</text>
              <text class="exam-lore-count-pill">{{ exam.loreCards.length }}</text>
            </view>
            <text class="exam-lore-sub">管理本地缓存与手动创建的角色/世界观背景，出题时自动注入</text>
          </view>
          <view class="exam-lore-head-actions">
            <button
              class="exam-mini-btn is-accent"
              @click="toggleLoreCreateForm"
            >
              <AppIcon name="plus" :size="13" />
              <text>{{ loreFormOpen && !loreEditingId ? '收起' : '新建' }}</text>
            </button>
            <button
              class="exam-lore-close-btn"
              aria-label="关闭角色设定卡管理"
              @click="closeLoreManager"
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
            <button class="exam-mini-btn" @click="closeLoreForm">取消</button>
            <button
              class="exam-mini-btn is-primary"
              :disabled="!loreKeywordDraft.trim() || !loreSummaryDraft.trim()"
              @click="onSaveLoreCard"
            >{{ loreEditingId ? '保存修改' : '保存设定卡' }}</button>
          </view>
        </view>

        <!-- 设定卡列表 -->
        <view class="exam-lore-scroll">
          <view v-if="filteredLoreCards.length === 0" class="exam-lore-empty">
            <text class="exam-lore-empty-title">
              {{ exam.loreCards.length === 0 ? '还没有保存的角色设定卡' : '未找到匹配的设定卡' }}
            </text>
            <text class="exam-lore-empty-desc">
              {{ exam.loreCards.length === 0 ? '点右上角「+ 新建」手动录入，或在开启联网查设出题时自动收录。' : '换个关键词试试，或清空筛选查看全部设定卡。' }}
            </text>
          </view>

          <view v-else class="exam-lore-list">
            <view
              v-for="card in filteredLoreCards"
              :key="card.id"
              class="exam-lore-item"
              :class="{ 'is-highlighted': highlightedLoreId === card.id }"
            >
              <view class="exam-lore-item-top">
                <view class="exam-lore-item-title-wrap">
                  <text class="exam-lore-item-key">{{ card.keyword }}</text>
                  <text
                    class="exam-lore-source-pill"
                    :class="card.source === 'web' ? 'is-web' : 'is-manual'"
                  >{{ card.source === 'web' ? '🌐 联网查设' : '✏️ 手动创建' }}</text>
                </view>
                <text class="exam-lore-item-time">{{ formatDate(card.updatedAt) }}</text>
              </view>
              <text class="exam-lore-item-summary">{{ card.summary }}</text>
              <view class="exam-lore-item-actions">
                <button
                  class="exam-mini-btn is-primary"
                  :disabled="generating"
                  @click="onUseLoreCardForExam(card)"
                >
                  <AppIcon name="sparkles" :size="12" />
                  <text>用它出题</text>
                </button>
                <button
                  class="exam-mini-btn"
                  @click="onEditLoreCard(card)"
                >
                  <AppIcon name="pen" :size="12" />
                  <text>编辑</text>
                </button>
                <button
                  class="exam-mini-btn is-danger-outline"
                  @click="askDeleteLoreCard(card)"
                >
                  <AppIcon name="trash" :size="12" />
                  <text>删除</text>
                </button>
              </view>
            </view>
          </view>
        </view>
      </view>
    </view>

    <!-- 底部挂载组件 -->
    <ExamCustomizerModal
      :visible="customizerOpen"
      :initial-config="customizerInitialConfig"
      :generating="generating"
      :exam-type="activePluginId"
      @close="customizerOpen = false"
      @generate="onGenerateFromModal"
    />

    <ReadingWordSheet
      :visible="wordSheetOpen"
      :surface-word="selectedSurfaceWord"
      :word-item="selectedWordItem"
      @close="wordSheetOpen = false"
    />

    <ReadingImportModal
      :visible="importModalOpen"
      :prompt-text="currentPromptText"
      :exam-type="activePluginId"
      :initial-title="importInitialTitle"
      :initial-text="importInitialText"
      @close="closeImportModal"
      @imported="onImportedPassage"
    />

    <ConfirmDialog
      v-if="dialog"
      :model-value="true"
      :title="dialog.title"
      :content="dialog.content"
      :confirm-text="dialog.confirmText"
      :cancel-text="dialog.cancelText"
      :danger="dialog.danger"
      @confirm="confirmDialog"
      @cancel="dialog = null"
    />
  </view>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, onUnmounted, reactive, ref, watch } from 'vue';
import { onHide, onLoad, onShow, onUnload } from '@dcloudio/uni-app';
import AppIcon from '@/components/AppIcon.vue';
import ConfirmDialog from '@/components/ConfirmDialog.vue';
import ExamCustomizerModal from '@/components/ExamCustomizerModal.vue';
import ReadingImportModal from '@/components/ReadingImportModal.vue';
import ReadingWordSheet from '@/components/ReadingWordSheet.vue';
import WritingChartView from '@/components/WritingChartView.vue';
import { useTTS } from '@/composables/useTTS';
import { getRareMeaningWords } from '@/data/rareMeanings';
import { useAiContextStore } from '@/stores/aiContext';
import { useExamStore } from '@/stores/exam';
import { useLabStore } from '@/stores/lab';
import { useProgressStore } from '@/stores/progress';
import { useSettingsStore } from '@/stores/settings';
import { useBackOverlay } from '@/utils/backNav';
import { consumePendingExamImport, type ChatImageRef } from '@/utils/chatContracts';
import {
  buildReadingPartAPrompt,
  lookupLexiconWord,
  tokenizeReadingParagraph,
  type ReadingToken
} from '@/utils/examPlugins/readingPartA';
import {
  buildClozePrompt,
  tokenizeClozeParagraph,
  type ClozeToken
} from '@/utils/examPlugins/cloze';
import {
  buildNewTypePrompt
} from '@/utils/examPlugins/newType';
import {
  buildTranslationPrompt
} from '@/utils/examPlugins/translation';
import {
  buildWritingPrompt
} from '@/utils/examPlugins/writing';
import {
  DEFAULT_EXAM_CUSTOM_CONFIG,
  EXAM_PLUGINS,
  extractRecentBlacklist,
  getExamPlugin,
  pickNextStructure,
  resolveSelectedLoreCards,
  type ExamCustomConfig,
  type ExamTypeId,
  type ExamTypePlugin,
  type FormatLoreContextOptions,
  type LoreCard,
  type ReadingPassageRecord,
  type ReadingQuestion,
  type ReadingQuestionType,
  type VocabUpgradeItem
} from '@/utils/examStudio';
import { getImageThumbUrl, saveImage } from '@/utils/imageStore';
import { applyBgmMood } from '@/utils/musicPlayer';
import { compressChatImageFile, pickChatImageFiles } from '@/utils/photo';
import type { WordItem } from '@/utils/quiz';
import { useScrollLock } from '@/utils/scrollLock';
import { getWordById } from '@/utils/wordLookup';

type ExamViewTab = 'practice' | 'wrong' | 'fav_q' | 'archive';

interface DialogState {
  title: string;
  content: string;
  confirmText: string;
  cancelText: string;
  danger: boolean;
  onConfirm: () => void;
}

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G'] as const;

const exam = useExamStore();
const progress = useProgressStore();
const settings = useSettingsStore();
const lab = useLabStore();
const aiContext = useAiContextStore();
const tts = useTTS();

const examPlugins = EXAM_PLUGINS;
const activePluginId = ref<ExamTypeId>('reading_part_a');
const activeTab = ref<ExamViewTab>('practice');
const archiveFilter = ref<'all' | 'fav'>('all');

// 精读视图开关（做题态默认关闭高亮防剧透，交卷后自动打开）
const showHighlights = ref(false);
const showTranslations = ref(false);
const focusedQuestionId = ref('');
const activeEvidenceParagraph = ref(-1);
const activeEvidenceSentence = ref('');

// 只重做错题模式
const retryWrongMode = ref(false);
const retryDraft = reactive<Record<string, number>>({});

// 弹窗状态
const customizerOpen = ref(false);
const customizerInitialConfig = ref<ExamCustomConfig | undefined>(undefined);
const importModalOpen = ref(false);
const importInitialTitle = ref('');
const importInitialText = ref('');
const wordSheetOpen = ref(false);
const selectedSurfaceWord = ref('');
const selectedWordItem = ref<WordItem | null>(null);
const dialog = ref<DialogState | null>(null);

// 主观题（英译汉 / 写作）工作区状态
const subjectiveDraft = ref('');
const transcriptDraft = ref('');
const showWritingOutline = ref(false);
const uploadingHandwriting = ref(false);
const handwritingThumbUrls = reactive<Record<string, string>>({});
const speakingModel = ref(false);

// 角色设定卡管理抽屉 & 联网新收录反馈
const loreManagerOpen = ref(false);
const loreFilterQuery = ref('');
const loreFormOpen = ref(false);
const loreEditingId = ref('');
const loreKeywordDraft = ref('');
const loreSummaryDraft = ref('');
const highlightedLoreId = ref('');
const recentWebLoreCards = ref<LoreCard[]>([]);
const visibleRecentWebLoreCards = computed<LoreCard[]>(() =>
  recentWebLoreCards.value.filter((card) =>
    exam.loreCards.some((live) => live.id === card.id)
  )
);

// 生成管线状态（全部托管在 exam store，退出本页绝不中止）
const generating = computed(() => exam.generating);
const activeGenChannel = computed(() => exam.generatingChannel);
const genStatusText = computed(() => exam.generatingStatus || '正在后台命题…');
const streamCharCount = computed(() => exam.generatingCharCount);
const genError = computed(() => exam.generatingError);
const lastRawOutput = computed(() => exam.generatingRawOutput);
const lastTruncated = computed(() => exam.generatingTruncated);
const canContinueGenerate = computed(() =>
  Boolean(lastTruncated.value && lastRawOutput.value.trim().length > 0 && exam.lastGenMeta)
);
const canRetryGenerate = computed(() => Boolean(exam.lastGenMeta));
const currentPromptText = ref('');
let bgmSwitchedNotified = false;
let pageMounted = true;
let hasExplicitTarget = false;

const activePlugin = computed(() => getExamPlugin(activePluginId.value));

const activePluginLabel = computed(() => {
  if (activePluginId.value === 'cloze') return '完形填空';
  if (activePluginId.value === 'new_type') return '阅读新题型';
  if (activePluginId.value === 'translation') return '英译汉 Part C';
  if (activePluginId.value === 'writing') return '英语二写作';
  return '阅读理解 Part A';
});
const activePluginShortLabel = computed(() => {
  if (activePluginId.value === 'cloze') return '完形';
  if (activePluginId.value === 'new_type') return '新题型';
  if (activePluginId.value === 'translation') return '翻译';
  if (activePluginId.value === 'writing') return '写作';
  return '阅读';
});
const activeEmptyDesc = computed(() => {
  if (activePluginId.value === 'cloze') {
    return '对标考研英语（二）英语知识运用：默认 10 空速刷 / 可选 20 空全真，满分 10 分。正文空位可点击联动选项，核心词随时查课次。';
  }
  if (activePluginId.value === 'new_type') {
    return '对标考研英语（二）阅读新题型 Part B：7 选 5 小标题对应 / 多项对应，每题 2 分满分 10 分，附完整译文与干扰项解析。';
  }
  if (activePluginId.value === 'translation') {
    return '对标考研英语（二）英译汉 Part C（15 分）：约 150 词外刊段落，支持点词查课次、键盘作答与手写拍照精批。';
  }
  if (activePluginId.value === 'writing') {
    return '对标考研英语（二）应用文小作文（10 分）与原生 SVG 图表大作文（15 分）：支持手写拍照精批与 ✨ 已背 2192 词库升级替换闭环。';
  }
  return '对标考研英语（二）Part A：350–420 词学术评述、4–5 段、5 道四选题。自动埋入你的错词与熟词僻义，点击正文任意单词即可定位词库课次。';
});

const activePassage = computed<ReadingPassageRecord | null>(() => {
  const cur = exam.activePassage;
  if (cur && (cur.examType || 'reading_part_a') === activePluginId.value) return cur;
  const fallback = exam.archive.find((item) => (item.examType || 'reading_part_a') === activePluginId.value);
  return fallback ?? null;
});

const isSubjectivePassage = computed(() =>
  activePassage.value?.examType === 'translation' || activePassage.value?.examType === 'writing'
);

const handwritingRefs = computed<ChatImageRef[]>(() => activePassage.value?.handwritingImages ?? []);

const gradingThisPassage = computed(() =>
  Boolean(exam.grading && activePassage.value && exam.gradingPassageId === activePassage.value.id)
);

const draftChineseCount = computed(() => {
  const clean = subjectiveDraft.value.replace(/\s+/g, '');
  return clean.length;
});

const draftEnglishWordCount = computed(() => {
  const words = subjectiveDraft.value.trim().match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g);
  return words ? words.length : 0;
});

const subjectiveWordStatText = computed(() => {
  const p = activePassage.value;
  if (!p) return '';
  if (p.examType === 'translation') {
    return `已写 ${draftChineseCount.value} 字`;
  }
  const limit = p.writingSpec?.wordLimit ?? { min: 150, max: 200 };
  const count = draftEnglishWordCount.value;
  const tag = count === 0 ? '' : count < limit.min ? ' · 偏少' : count > limit.max + 30 ? ' · 略超' : ' · 达标';
  return `已写 ${count} 词（建议 ${limit.min}–${limit.max} 词${tag}）`;
});

const subjectiveCountTone = computed(() => {
  const p = activePassage.value;
  if (!p || p.examType !== 'writing') return '';
  const limit = p.writingSpec?.wordLimit ?? { min: 150, max: 200 };
  const count = draftEnglishWordCount.value;
  if (!count) return '';
  if (count >= limit.min && count <= limit.max + 30) return 'is-ok';
  return 'is-warn';
});

const DIMENSION_LABELS: Record<string, string> = {
  accuracy: '忠实准确',
  fluency: '通顺地道',
  content: '内容要点',
  structure: '结构衔接',
  grammar: '语法句式',
  vocabulary: '用词表达'
};

const dimensionEntries = computed<Array<{ key: string; label: string; text: string }>>(() => {
  const dims = activePassage.value?.gradeReport?.dimensions;
  if (!dims) return [];
  const order = ['accuracy', 'fluency', 'content', 'structure', 'grammar', 'vocabulary'] as const;
  const out: Array<{ key: string; label: string; text: string }> = [];
  for (const key of order) {
    const val = dims[key];
    if (typeof val === 'string' && val.trim()) {
      out.push({ key, label: DIMENSION_LABELS[key] || key, text: val.trim() });
    }
  }
  return out;
});

const usedBankKeys = computed<Set<number>>(() => {
  const p = activePassage.value;
  const set = new Set<number>();
  if (!p || p.examType !== 'new_type') return set;
  for (const val of p.userAnswers) {
    if (typeof val === 'number' && val >= 0) set.add(val);
  }
  return set;
});

const viewTabs = computed<Array<{ id: ExamViewTab; label: string; count: number }>>(() => [
  { id: 'practice', label: '刷一篇', count: 0 },
  { id: 'wrong', label: '真题错题', count: exam.wrongQuestions.length },
  { id: 'fav_q', label: '收藏题目', count: exam.favoriteQuestions.length },
  { id: 'archive', label: '历史与收藏', count: exam.archive.length }
]);

const headerSubtitle = computed(() => {
  if (generating.value) return genStatusText.value;
  if (lab.cloudReady && lab.ai.network === true) return `云端就绪 · 已存 ${exam.archive.length} 篇`;
  if (lab.localLoaded) return `本地离线就绪 · 已存 ${exam.archive.length} 篇`;
  return `支持外部 Prompt 导入 · 已存 ${exam.archive.length} 篇`;
});

const nemesisIdSet = computed<ReadonlySet<number>>(() => {
  const list = progress.wantedWords(30);
  return new Set(list.map((w) => w.id));
});

const embeddedWordSet = computed<ReadonlySet<string>>(() => {
  const words = activePassage.value?.embeddedWords ?? [];
  return new Set(words.map((w) => String(w).trim().toLowerCase()).filter(Boolean));
});

const tokenizedParagraphs = computed<ClozeToken[][]>(() => {
  const passage = activePassage.value;
  if (!passage) return [];
  const ctx = {
    nemesisIds: nemesisIdSet.value,
    embeddedWords: embeddedWordSet.value,
    showHighlights: showHighlights.value
  };
  if (passage.examType === 'cloze') {
    return passage.paragraphs.map((para, pIdx) =>
      tokenizeClozeParagraph(para, {
        ...ctx,
        evidenceSentence: activeEvidenceParagraph.value === pIdx ? activeEvidenceSentence.value : undefined
      })
    );
  }
  return passage.paragraphs.map((para, pIdx) =>
    tokenizeReadingParagraph(para, {
      ...ctx,
      evidenceSentence: activeEvidenceParagraph.value === pIdx ? activeEvidenceSentence.value : undefined
    })
  );
});

const answeredCount = computed(() => {
  const p = activePassage.value;
  if (!p) return 0;
  return p.questions.reduce((sum, _, idx) => sum + (typeof p.userAnswers[idx] === 'number' ? 1 : 0), 0);
});

const answeredRatio = computed(() => {
  const total = activePassage.value?.questions.length || 0;
  if (!total) return 0;
  return Math.min(1, Math.max(0, answeredCount.value / total));
});

const passageCorrectCount = computed(() => {
  const p = activePassage.value;
  if (!p) return 0;
  let correct = 0;
  for (let i = 0; i < p.questions.length; i += 1) {
    if (p.userAnswers[i] === p.questions[i].answer) correct += 1;
  }
  return correct;
});

const scoreRatio = computed(() => {
  const p = activePassage.value;
  if (!p) return 0;
  const total = totalScoreOf(p);
  if (!total) return 0;
  return Math.min(1, Math.max(0, p.score / total));
});

const retryQuestions = computed<ReadingQuestion[]>(() => {
  const p = activePassage.value;
  if (!p) return [];
  const wrongSet = new Set(p.wrongQuestionIds);
  return p.questions.filter((q) => wrongSet.has(q.id));
});

const retryAnsweredCount = computed(() =>
  retryQuestions.value.reduce((sum, q) => sum + (typeof retryDraft[q.id] === 'number' ? 1 : 0), 0)
);

const displayedQuestions = computed<ReadingQuestion[]>(() => {
  const p = activePassage.value;
  if (!p) return [];
  return retryWrongMode.value ? retryQuestions.value : p.questions;
});

const showAnswerMarks = computed(() => Boolean(activePassage.value?.submitted && !retryWrongMode.value));

const filteredArchive = computed<ReadingPassageRecord[]>(() =>
  archiveFilter.value === 'fav' ? exam.favoritePassages : exam.archive
);

const filteredLoreCards = computed<LoreCard[]>(() => {
  const q = loreFilterQuery.value.trim().toLowerCase();
  if (!q) return exam.loreCards;
  return exam.loreCards.filter((card) =>
    card.keyword.toLowerCase().includes(q)
    || card.summary.toLowerCase().includes(q)
  );
});

const focusedQuestion = computed<ReadingQuestion | null>(() => {
  const p = activePassage.value;
  if (!p || !p.questions.length) return null;
  if (focusedQuestionId.value) {
    const hit = p.questions.find((q) => q.id === focusedQuestionId.value);
    if (hit) return hit;
  }
  return p.questions[0];
});

function totalScoreOf(passage: ReadingPassageRecord): number {
  if (passage.examType === 'cloze') return 10;
  if (passage.examType === 'translation') return 15;
  if (passage.examType === 'writing') {
    return passage.writingSpec?.part === 'small' ? 10 : 15;
  }
  const plugin = getExamPlugin(passage.examType || 'reading_part_a');
  return passage.questions.length * plugin.scorePerQuestion;
}

function subjectiveTypeBadge(passage: ReadingPassageRecord): string {
  if (passage.examType === 'translation') return '英译汉 Part C';
  return passage.writingSpec?.part === 'small'
    ? `小作文 · ${passage.writingSpec.genre || '应用文'}`
    : '图表大作文 Part B';
}

function archiveTypeLabel(passage: ReadingPassageRecord): string {
  switch (passage.examType) {
    case 'cloze': return '完形';
    case 'new_type': return '新题型';
    case 'translation': return '英译汉';
    case 'writing': return passage.writingSpec?.part === 'small' ? '小作文' : '大作文';
    default: return '阅读 A';
  }
}

function correctionCategoryLabel(cat?: string): string {
  switch (cat) {
    case 'grammar': return '语法';
    case 'vocab': return '用词';
    case 'logic': return '逻辑';
    case 'style': return '地道度';
    default: return '批改';
  }
}

function questionScoreOf(passage: ReadingPassageRecord): number {
  if (passage.examType === 'cloze') {
    const n = passage.questions.length || 10;
    return Math.round((10 / n) * 10) / 10;
  }
  return 2;
}

function questionTypeLabel(type: ReadingQuestionType): string {
  switch (type) {
    case 'detail': return '细节理解';
    case 'vocab': return '词义猜测';
    case 'inference': return '推理判断';
    case 'attitude': return '观点态度';
    case 'main_idea': return '主旨大意';
    case 'cloze_vocab': return '词义辨析';
    case 'cloze_logic': return '逻辑衔接';
    case 'cloze_collocation': return '固定搭配';
    case 'new_headings': return '小标题匹配';
    case 'new_matching': return '多项对应';
    default: return '英语二真题';
  }
}

function scoreToneClass(score: number, total: number): string {
  if (!total) return '';
  const ratio = score / total;
  if (ratio >= 0.8) return 'is-correct';
  if (ratio >= 0.6) return 'is-gold';
  return 'is-wrong';
}

function formatDate(ts: number): string {
  if (!ts) return '未知日期';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '未知日期';
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${mm}-${dd} ${hh}:${mi}`;
}

function truncateText(text: string, maxLen: number): string {
  const s = String(text ?? '').trim();
  if (s.length <= maxLen) return s;
  return `${s.slice(0, maxLen).trim()}…`;
}

function tokenClasses(tok: ReadingToken): Record<string, boolean> {
  return {
    'is-word': tok.isWord,
    'is-punct': !tok.isWord,
    'is-nemesis': tok.level === 'nemesis',
    'is-rare': tok.level === 'rare',
    'is-embedded': tok.level === 'embedded',
    'is-core': tok.level === 'core',
    'is-evidence': tok.isEvidence
  };
}

function isQuestionWrong(q: ReadingQuestion): boolean {
  const p = activePassage.value;
  if (!p) return false;
  return p.wrongQuestionIds.includes(q.id);
}

function isQuestionFavorited(passage: ReadingPassageRecord, qid: string): boolean {
  return passage.favoriteQuestionIds.includes(qid);
}

function currentAnswerOf(q: ReadingQuestion): number | null {
  const p = activePassage.value;
  if (!p) return null;
  if (retryWrongMode.value) {
    return typeof retryDraft[q.id] === 'number' ? retryDraft[q.id] : null;
  }
  const val = p.userAnswers[q.index];
  return typeof val === 'number' ? val : null;
}

function optionClasses(q: ReadingQuestion, oIdx: number): Record<string, boolean> {
  const picked = currentAnswerOf(q);
  const revealed = showAnswerMarks.value;
  return {
    'is-selected': !revealed && picked === oIdx,
    'is-correct-opt': revealed && oIdx === q.answer,
    'is-wrong-opt': revealed && picked === oIdx && oIdx !== q.answer,
    'is-dimmed': revealed && oIdx !== q.answer && picked !== oIdx
  };
}

function resetPassageViewState(passage?: ReadingPassageRecord | null) {
  retryWrongMode.value = false;
  clearRetryDraft();
  activeEvidenceParagraph.value = -1;
  activeEvidenceSentence.value = '';
  focusedQuestionId.value = passage?.questions[0]?.id ?? '';
  // 做题态默认关闭高亮防剧透，交卷态默认亮起
  showHighlights.value = Boolean(passage?.submitted);
  showTranslations.value = false;
  showWritingOutline.value = false;
  subjectiveDraft.value = passage?.userDraft ?? '';
  transcriptDraft.value = passage?.handwritingTranscript || passage?.gradeReport?.transcript || '';
  if (speakingModel.value) {
    tts.stop();
    speakingModel.value = false;
  }
  void hydrateHandwritingThumbs(passage?.handwritingImages ?? []);
}

async function hydrateHandwritingThumbs(refs: ChatImageRef[]) {
  for (const refItem of refs) {
    if (handwritingThumbUrls[refItem.imageId]) continue;
    try {
      const thumb = await getImageThumbUrl(refItem.imageId);
      if (thumb) handwritingThumbUrls[refItem.imageId] = thumb;
    } catch {
      // 忽略单张缩略图加载异常
    }
  }
}

function onSubjectiveDraftInput() {
  const p = activePassage.value;
  if (!p) return;
  exam.updateSubjectiveDraft(p.id, subjectiveDraft.value);
}

function clearSubjectiveDraft() {
  const p = activePassage.value;
  if (!p) return;
  subjectiveDraft.value = '';
  exam.updateSubjectiveDraft(p.id, '');
}

function onTranscriptDraftInput() {
  const p = activePassage.value;
  if (!p) return;
  exam.updateHandwritingTranscript(p.id, transcriptDraft.value);
}

async function onPickHandwriting(source: 'camera' | 'album') {
  const p = activePassage.value;
  if (!p) return;
  lab.init();
  if (!lab.visionSupported) {
    uni.showModal({
      title: '当前模型暂不支持手写识图',
      content: `${lab.visionReason || '当前配置的模型不支持图片识别。'}\n\n可在「AI」设置中切换支持识图的云端模型（如 Gemini / GPT-4o / Qwen-VL）并开启联网，或直接在上方文本框键盘输入作答。`,
      showCancel: false,
      confirmText: '知道了'
    });
    return;
  }
  const existing = p.handwritingImages?.length ?? 0;
  if (existing >= 2) {
    uni.showToast({ title: '最多上传 2 页手写照片，请先删除旧图', icon: 'none' });
    return;
  }
  uploadingHandwriting.value = true;
  try {
    const remain = 2 - existing;
    const files = await pickChatImageFiles({
      capture: source === 'camera' ? 'environment' : undefined,
      multiple: source === 'album' && remain > 1,
      maxCount: remain
    });
    if (!files.length) return;
    const refs: ChatImageRef[] = [];
    for (const file of files.slice(0, remain)) {
      const compressed = await compressChatImageFile(file, { maxEdge: 1440, quality: 0.84 });
      const savedRef = await saveImage({
        dataUrl: compressed.dataUrl,
        thumbDataUrl: compressed.thumbDataUrl,
        width: compressed.width,
        height: compressed.height,
        mimeType: compressed.mimeType,
        sizeBytes: compressed.sizeBytes,
        label: `手写稿_${p.id}`
      });
      handwritingThumbUrls[savedRef.imageId] = compressed.thumbDataUrl;
      refs.push(savedRef);
    }
    if (refs.length) {
      exam.attachHandwritingImages(p.id, refs);
      uni.showToast({ title: `已添加 ${refs.length} 页手写照片`, icon: 'success' });
    }
  } catch (err) {
    uni.showToast({ title: (err as Error)?.message || '读取手写照片失败', icon: 'none' });
  } finally {
    uploadingHandwriting.value = false;
  }
}

function onRemoveHandwriting(imageId: string) {
  const p = activePassage.value;
  if (!p) return;
  delete handwritingThumbUrls[imageId];
  exam.removeHandwritingImage(p.id, imageId);
}

async function onSubmitSubjectiveGrade(useHandwriting: boolean) {
  const p = activePassage.value;
  if (!p) return;
  if (subjectiveDraft.value !== (p.userDraft ?? '')) {
    exam.updateSubjectiveDraft(p.id, subjectiveDraft.value);
  }
  const res = await exam.gradeSubjectivePassage(p.id, { useHandwriting });
  // 离开页面后绝不吞掉未读精批红点，也不在后台弹 toast
  if (!pageMounted) return;
  if (res.ok && res.report) {
    exam.consumeLastGradedId();
    transcriptDraft.value = res.report.transcript || exam.archive.find((x) => x.id === p.id)?.handwritingTranscript || '';
    showHighlights.value = true;
    uni.showToast({
      title: `精批完成：${res.report.score}/${res.report.maxScore} 分`,
      icon: 'success',
      duration: 2400
    });
  } else if (res.error) {
    uni.showToast({ title: res.error, icon: 'none', duration: 2600 });
  }
}

async function onRegradeWithTranscript() {
  const p = activePassage.value;
  if (!p) return;
  const text = transcriptDraft.value.trim();
  if (!text) return;
  exam.updateHandwritingTranscript(p.id, text);
  const res = await exam.gradeSubjectivePassage(p.id, {
    useHandwriting: false,
    customTranscript: text
  });
  if (!pageMounted) return;
  if (res.ok && res.report) {
    exam.consumeLastGradedId();
    subjectiveDraft.value = text;
    uni.showToast({
      title: `重批完成：${res.report.score}/${res.report.maxScore} 分`,
      icon: 'success',
      duration: 2400
    });
  } else if (res.error) {
    uni.showToast({ title: res.error, icon: 'none', duration: 2600 });
  }
}

function onClickUpgradeWord(up: VocabUpgradeItem) {
  const byId = up.wordId ? getWordById(up.wordId) : undefined;
  const item = byId ?? lookupLexiconWord(up.upgraded);
  selectedSurfaceWord.value = up.upgraded;
  selectedWordItem.value = item ?? null;
  wordSheetOpen.value = true;
}

function onToggleFavoriteReport() {
  const p = activePassage.value;
  if (!p || !p.gradeReport) return;
  const saved = exam.toggleFavoriteExamReport(p);
  uni.showToast({ title: saved ? '已收藏整篇精批至「收藏夹」' : '已取消精批收藏', icon: 'none' });
}

function onFavoriteSentence(sentence: string) {
  const p = activePassage.value;
  if (!p) return;
  const ok = exam.addFavoriteExamSentence(p, sentence);
  if (ok) {
    uni.showToast({ title: '已收藏高分范句至「收藏夹」', icon: 'success' });
  }
}

function onToggleSpeakReferenceModel() {
  const p = activePassage.value;
  const text = p?.gradeReport?.referenceModel?.trim() || '';
  if (!p || !text) return;
  if (speakingModel.value) {
    tts.stop();
    speakingModel.value = false;
    return;
  }
  speakingModel.value = true;
  const lang = p.examType === 'writing' ? 'en' : 'zh';
  tts
    .speak(text, { lang })
    .catch(() => undefined)
    .finally(() => {
      speakingModel.value = false;
    });
}

function onCopyReferenceModel() {
  const text = activePassage.value?.gradeReport?.referenceModel?.trim() || '';
  if (!text) return;
  uni.setClipboardData({
    data: text,
    success: () => uni.showToast({ title: '已复制高分参考范本', icon: 'success' }),
    fail: () => uni.showToast({ title: '复制失败', icon: 'none' })
  });
}

function clearRetryDraft() {
  for (const key of Object.keys(retryDraft)) {
    delete retryDraft[key];
  }
}

/* ── 导航与频道 ── */
function goBack() {
  const pages = getCurrentPages();
  if (pages.length > 1) {
    uni.navigateBack();
  } else {
    uni.reLaunch({ url: '/pages/index/index' });
  }
}

function selectPlugin(plugin: ExamTypePlugin) {
  if (!plugin.available) {
    uni.showToast({ title: `${plugin.label} 即将上线，敬请期待`, icon: 'none' });
    return;
  }
  activePluginId.value = plugin.id;
  const matched = exam.archive.find((item) => (item.examType || 'reading_part_a') === plugin.id) ?? null;
  if (matched) {
    exam.setActivePassage(matched.id);
  }
  resetPassageViewState(matched);
  activeTab.value = 'practice';
}

function switchTab(tab: ExamViewTab) {
  activeTab.value = tab;
}

function triggerChillBgm() {
  void applyBgmMood('chill', {
    enabled: settings.bgmAutoSwitch,
    chillIds: settings.bgmChillIds,
    hypeIds: settings.bgmHypeIds,
    availableTracks: lab.music.tracks
  })
    .then((res) => {
      if (res.switched && !bgmSwitchedNotified) {
        bgmSwitchedNotified = true;
        uni.showToast({ title: '已切换至舒缓歌单', icon: 'none' });
      }
    })
    .catch(() => undefined);
}

/* ── 词库埋词 & Prompt 构建 ── */
function collectTargetWords(config: ExamCustomConfig): string[] {
  if (!settings.aiFeatures.examEmbedMistakes || !config.embedMistakes) {
    return [];
  }
  const picked: string[] = [];
  const seen = new Set<string>();
  const push = (word: string) => {
    const clean = String(word ?? '').trim();
    if (!clean || !/^[A-Za-z-]+$/.test(clean)) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    picked.push(clean);
  };

  for (const w of progress.wantedWords(8)) {
    push(w.word);
    if (picked.length >= 6) break;
  }
  if (picked.length < 8) {
    for (const w of progress.mistakeWords()) {
      push(w.word);
      if (picked.length >= 8) break;
    }
  }
  if (picked.length < 10) {
    const rareList = getRareMeaningWords();
    if (rareList.length > 0) {
      const start = Math.floor(Math.random() * rareList.length);
      for (let i = 0; i < rareList.length && picked.length < 10; i += 1) {
        push(rareList[(start + i) % rareList.length].word);
      }
    }
  }
  return picked.slice(0, 10);
}

function buildPromptPreview(config: ExamCustomConfig): string {
  const blacklist = settings.aiFeatures.examAntiRepeat
    ? extractRecentBlacklist(exam.archive, 10)
    : undefined;
  const structure = pickNextStructure(blacklist?.structures ?? []);
  const embeddedWords = collectTargetWords(config);
  const loreCards = resolveSelectedLoreCards(exam.loreCards, config);
  const loreBudget: FormatLoreContextOptions = {
    maxCards: 5,
    maxTotalChars: lab.ai.provider === 'local' && lab.localLoaded ? 360 : 600
  };
  if (activePluginId.value === 'cloze') {
    return buildClozePrompt({
      config,
      blankCount: config.clozeBlankCount === 20 ? 20 : 10,
      structure,
      recentTitles: blacklist?.titles ?? [],
      targetWords: embeddedWords,
      loreCards,
      loreBudget
    });
  }
  if (activePluginId.value === 'new_type') {
    return buildNewTypePrompt({
      config,
      subtype: config.newTypeSubtype === 'matching' ? 'matching' : 'headings',
      structure,
      recentTitles: blacklist?.titles ?? [],
      targetWords: embeddedWords,
      loreCards,
      loreBudget
    });
  }
  if (activePluginId.value === 'translation') {
    return buildTranslationPrompt({
      config,
      blacklist,
      embeddedWords,
      loreCards,
      loreBudget
    });
  }
  if (activePluginId.value === 'writing') {
    return buildWritingPrompt({
      config,
      blacklist,
      embeddedWords,
      loreCards,
      loreBudget
    });
  }
  return buildReadingPartAPrompt({
    config,
    embeddedWords,
    blacklist,
    structure,
    loreCards,
    loreBudget
  });
}

function openImportModal() {
  importInitialTitle.value = '';
  importInitialText.value = '';
  currentPromptText.value = buildPromptPreview(exam.lastCustomConfig || DEFAULT_EXAM_CUSTOM_CONFIG);
  importModalOpen.value = true;
}

function closeImportModal() {
  importModalOpen.value = false;
  importInitialTitle.value = '';
  importInitialText.value = '';
}

function tryConsumePendingPhotoImport() {
  const pending = consumePendingExamImport();
  if (!pending || !pending.paragraphs.length) return false;
  importInitialTitle.value = pending.title || '纸质转录阅读文章';
  importInitialText.value = pending.paragraphs.join('\n\n');
  currentPromptText.value = buildPromptPreview(exam.lastCustomConfig || DEFAULT_EXAM_CUSTOM_CONFIG);
  importModalOpen.value = true;
  return true;
}

function onImportedPassage(record: ReadingPassageRecord) {
  exam.addPassage(record);
  activePluginId.value = record.examType || 'reading_part_a';
  activeTab.value = 'practice';
  exam.dismissGeneratingError();
  resetPassageViewState(record);
}

/* ── 角色设定卡管理弹窗 ── */
function resetLoreForm() {
  loreEditingId.value = '';
  loreKeywordDraft.value = '';
  loreSummaryDraft.value = '';
}

function closeLoreForm() {
  loreFormOpen.value = false;
  resetLoreForm();
}

function openLoreManager(highlightId = '') {
  if (!exam.loaded) exam.init();
  highlightedLoreId.value = highlightId;
  loreFilterQuery.value = '';
  closeLoreForm();
  loreManagerOpen.value = true;
}

function closeLoreManager() {
  loreManagerOpen.value = false;
  highlightedLoreId.value = '';
  closeLoreForm();
}

useBackOverlay(
  () => loreManagerOpen.value,
  () => {
    if (loreFormOpen.value) {
      closeLoreForm();
      return;
    }
    closeLoreManager();
  },
  { id: 'exam-lore-manager', priority: 385, scope: 'page' }
);
useScrollLock(() => loreManagerOpen.value, 'exam-lore-manager');

function toggleLoreCreateForm() {
  if (loreFormOpen.value && !loreEditingId.value) {
    closeLoreForm();
    return;
  }
  resetLoreForm();
  loreFormOpen.value = true;
}

function onEditLoreCard(card: LoreCard) {
  loreEditingId.value = card.id;
  loreKeywordDraft.value = card.keyword;
  loreSummaryDraft.value = card.summary;
  loreFormOpen.value = true;
}

function onSaveLoreCard() {
  const keyword = loreKeywordDraft.value.trim();
  const summary = loreSummaryDraft.value.trim();
  if (!keyword || !summary) return;
  const existing = loreEditingId.value
    ? exam.loreCards.find((c) => c.id === loreEditingId.value)
    : undefined;
  const saved = exam.upsertLoreCard({
    id: loreEditingId.value || `lore_manual_${Date.now()}`,
    keyword,
    summary,
    source: existing?.source ?? 'manual'
  });
  const wasEdit = Boolean(loreEditingId.value);
  closeLoreForm();
  if (saved) highlightedLoreId.value = saved.id;
  uni.showToast({ title: wasEdit ? '设定卡已更新' : '设定卡已创建', icon: 'success' });
}

function askDeleteLoreCard(card: LoreCard) {
  dialog.value = {
    title: '删除这张设定卡？',
    content: `确定删除「${card.keyword}」吗？删除后不会影响已生成的历史真题，但下次出题不再自动引用。`,
    confirmText: '确认删除',
    cancelText: '取消',
    danger: true,
    onConfirm: () => {
      exam.deleteLoreCard(card.id);
      if (loreEditingId.value === card.id) closeLoreForm();
      if (highlightedLoreId.value === card.id) highlightedLoreId.value = '';
      recentWebLoreCards.value = recentWebLoreCards.value.filter((c) => c.id !== card.id);
      uni.showToast({ title: `已删除「${card.keyword}」`, icon: 'none' });
    }
  };
}

function onUseLoreCardForExam(card: LoreCard) {
  if (generating.value) return;
  closeLoreManager();
  const baseCfg = exam.lastCustomConfig || DEFAULT_EXAM_CUSTOM_CONFIG;
  const prefilled: ExamCustomConfig = {
    ...baseCfg,
    selectedLoreCardIds: [card.id]
  };
  if (settings.aiFeatures.examCustomEnabled) {
    customizerInitialConfig.value = prefilled;
    customizerOpen.value = true;
  } else {
    void runGenerate(prefilled);
  }
}

/* ── 生成入口与完整管线 ── */
function onClickGenerateEntry() {
  if (generating.value) return;
  if (!exam.loaded) exam.init();
  if (!progress.loaded) progress.init();
  lab.init();

  if (settings.aiFeatures.examCustomEnabled) {
    customizerInitialConfig.value = exam.lastCustomConfig || DEFAULT_EXAM_CUSTOM_CONFIG;
    customizerOpen.value = true;
  } else {
    // 极简/关闭定制时直接跳过弹窗一键极速生成
    const cfg = exam.lastCustomConfig || DEFAULT_EXAM_CUSTOM_CONFIG;
    void runGenerate(cfg);
  }
}

function onGenerateFromModal(config: ExamCustomConfig) {
  customizerOpen.value = false;
  void runGenerate(config);
}

function cancelGeneration() {
  exam.cancelBackgroundGenerate();
  uni.showToast({ title: '已取消本次生成', icon: 'none' });
}

async function runGenerate(rawConfig: ExamCustomConfig) {
  if (exam.generating) return;
  const targetType = activePluginId.value;
  const outcome = await exam.startBackgroundGenerate({
    examType: targetType,
    config: rawConfig
  });
  // 页面卸载或切离后绝不吞掉未读红点，也不触发僵尸闭包切页或 toast
  if (!pageMounted) return;
  currentPromptText.value = exam.generatingPromptText || currentPromptText.value;
  const persistedBannerCards = exam.lastAutoLoreCards.filter((card) =>
    exam.loreCards.some((live) => live.id === card.id)
  );
  if (persistedBannerCards.length > 0) {
    recentWebLoreCards.value = persistedBannerCards;
  }
  if (outcome.status === 'need_import') {
    importModalOpen.value = true;
    uni.showToast({
      title: '暂无可用 AI 引擎，已打开 Prompt 供外部出题导入',
      icon: 'none',
      duration: 2800
    });
    return;
  }
  if (outcome.status === 'done' && outcome.record) {
    exam.consumeLastGeneratedId();
    hasExplicitTarget = false;
    activePluginId.value = outcome.record.examType || 'reading_part_a';
    activeTab.value = 'practice';
    resetPassageViewState(outcome.record);
    uni.showToast({ title: `新${activePluginShortLabel.value}已生成`, icon: 'success' });
  }
}

async function retryLastGenerate() {
  if (exam.generating || !exam.lastGenMeta) return;
  const meta = exam.lastGenMeta;
  const outcome = await exam.startBackgroundGenerate({
    examType: meta.examType,
    config: meta.config
  });
  if (!pageMounted) return;
  currentPromptText.value = exam.generatingPromptText || currentPromptText.value;
  const retryBannerCards = exam.lastAutoLoreCards.filter((card) =>
    exam.loreCards.some((live) => live.id === card.id)
  );
  if (retryBannerCards.length > 0) {
    recentWebLoreCards.value = retryBannerCards;
  }
  if (outcome.status === 'need_import') {
    importModalOpen.value = true;
    uni.showToast({ title: '暂无可用 AI 引擎，已打开 Prompt 供外部出题导入', icon: 'none', duration: 2800 });
    return;
  }
  if (outcome.status === 'done' && outcome.record) {
    exam.consumeLastGeneratedId();
    hasExplicitTarget = false;
    activePluginId.value = outcome.record.examType || 'reading_part_a';
    activeTab.value = 'practice';
    resetPassageViewState(outcome.record);
    uni.showToast({ title: `新${activePluginShortLabel.value}已生成`, icon: 'success' });
  }
}

async function continueGenerate() {
  if (exam.generating || !exam.generatingRawOutput.trim() || !exam.lastGenMeta) return;
  const outcome = await exam.continueBackgroundGenerate();
  if (!pageMounted) return;
  if (outcome.status === 'need_import') {
    importModalOpen.value = true;
    uni.showToast({ title: '暂无可用 AI 引擎，已打开 Prompt 导入兜底', icon: 'none' });
    return;
  }
  if (outcome.status === 'done' && outcome.record) {
    exam.consumeLastGeneratedId();
    hasExplicitTarget = false;
    activePluginId.value = outcome.record.examType || 'reading_part_a';
    activeTab.value = 'practice';
    resetPassageViewState(outcome.record);
    uni.showToast({ title: '续写补全成功，新试卷已入库', icon: 'success' });
  }
}

function onOpenPendingReady() {
  hasExplicitTarget = false;
  const readyId = exam.consumeLastGeneratedId();
  if (readyId) {
    const readyRecord = exam.archive.find((item) => item.id === readyId);
    if (readyRecord) {
      exam.setActivePassage(readyRecord.id);
      activePluginId.value = readyRecord.examType || 'reading_part_a';
      activeTab.value = 'practice';
      resetPassageViewState(readyRecord);
      uni.showToast({ title: '已切换至新生成真题', icon: 'success' });
      return;
    }
  }
  const gradedId = exam.consumeLastGradedId();
  if (gradedId) {
    const gradedRecord = exam.archive.find((item) => item.id === gradedId);
    if (gradedRecord) {
      exam.setActivePassage(gradedRecord.id);
      activePluginId.value = gradedRecord.examType || 'reading_part_a';
      activeTab.value = 'practice';
      resetPassageViewState(gradedRecord);
      showHighlights.value = true;
      uni.showToast({ title: '已切换至精批报告', icon: 'success' });
      return;
    }
  }
  exam.clearUnreadReady();
  exam.clearUnreadGraded();
}

function dismissPendingReady() {
  exam.clearUnreadReady();
  exam.clearUnreadGraded();
}

/* ── 完形内联空位交互 ── */
function clozeBlankLabel(tok: ClozeToken): string {
  const num = tok.blankNumber ?? 1;
  const p = activePassage.value;
  if (!p) return `[${num}]`;
  const idx = tok.questionIndex ?? num - 1;
  const q = p.questions[idx];
  const picked = typeof p.userAnswers[idx] === 'number' ? p.userAnswers[idx] : null;
  if (q && picked !== null && q.options[picked]) {
    return `${num}. ${q.options[picked]}`;
  }
  return `[${num}]`;
}

function clozeBlankClasses(tok: ClozeToken): Record<string, boolean> {
  const p = activePassage.value;
  const idx = tok.questionIndex ?? ((tok.blankNumber ?? 1) - 1);
  const q = p?.questions[idx];
  const picked = p && typeof p.userAnswers[idx] === 'number' ? p.userAnswers[idx] : null;
  return {
    'is-filled': picked !== null,
    'is-active': Boolean(q && focusedQuestionId.value === q.id),
    'is-correct': Boolean(p?.submitted && q && picked === q.answer),
    'is-wrong': Boolean(p?.submitted && q && picked !== q.answer)
  };
}

function onClickClozeBlank(tok: ClozeToken) {
  const p = activePassage.value;
  if (!p) return;
  const idx = tok.questionIndex ?? ((tok.blankNumber ?? 1) - 1);
  const q = p.questions[idx];
  if (!q) return;
  focusedQuestionId.value = q.id;
  if (typeof uni !== 'undefined' && typeof uni.pageScrollTo === 'function') {
    uni.pageScrollTo({ selector: `#exam-q-${q.id}`, duration: 240 });
  }
}

/* ── 正文查词（支持 2192 核心词 + 动态自定义扩展词） ── */
function onClickToken(tok: ClozeToken) {
  if (!tok.isWord) return;
  selectedSurfaceWord.value = tok.text;
  selectedWordItem.value = lookupLexiconWord(tok.text);
  wordSheetOpen.value = true;
}

/* ── 做题、收藏、交卷与重做 ── */
function focusQuestion(q: ReadingQuestion) {
  focusedQuestionId.value = q.id;
}

function onPickOption(q: ReadingQuestion, oIdx: number) {
  const p = activePassage.value;
  if (!p) return;
  focusedQuestionId.value = q.id;
  if (retryWrongMode.value) {
    retryDraft[q.id] = oIdx;
    return;
  }
  if (p.submitted) return;
  exam.setAnswer(p.id, q.index, oIdx);
}

function onClickSubmitPassage() {
  const p = activePassage.value;
  if (!p || p.submitted) return;
  const missing = p.questions.length - answeredCount.value;
  if (missing > 0) {
    dialog.value = {
      title: '还有题目未作答',
      content: `当前还有 ${missing} 道题未选答案，未作答题目交卷后将按错题记入错题本。确定现在交卷评分吗？`,
      confirmText: '立即交卷',
      cancelText: '继续作答',
      danger: false,
      onConfirm: () => doSubmitPassage(p.id)
    };
    return;
  }
  doSubmitPassage(p.id);
}

function doSubmitPassage(passageId: string) {
  const res = exam.submitPassage(passageId);
  if (!res) return;
  // 交卷后自动开启精读高亮
  showHighlights.value = true;
  uni.showToast({
    title: `得分 ${res.score} / ${res.totalScore} 分`,
    icon: res.wrongQuestionIds.length === 0 ? 'success' : 'none',
    duration: 2400
  });
}

function enterRetryWrongMode() {
  clearRetryDraft();
  retryWrongMode.value = true;
}

function exitRetryWrongMode() {
  retryWrongMode.value = false;
  clearRetryDraft();
}

function submitRetryWrong() {
  const p = activePassage.value;
  if (!p) return;
  const answers: Record<string, number> = { ...retryDraft };
  const submittedIds = Object.keys(answers);
  if (!submittedIds.length) return;
  const beforeWrong = new Set(p.wrongQuestionIds);
  exam.retryWrongQuestions(p.id, answers);
  const updated = exam.archive.find((item) => item.id === p.id);
  const afterWrong = new Set(updated?.wrongQuestionIds ?? []);
  let cleared = 0;
  for (const qid of submittedIds) {
    if (beforeWrong.has(qid) && !afterWrong.has(qid)) cleared += 1;
  }
  exitRetryWrongMode();
  uni.showToast({
    title: cleared > 0 ? `已攻克 ${cleared} 道错题并销账` : '仍有错题待攻克，可定位原文复盘',
    icon: cleared > 0 ? 'success' : 'none',
    duration: 2400
  });
}

function onTogglePassageFavorite(passageId: string) {
  const nowFav = exam.togglePassageFavorite(passageId);
  uni.showToast({ title: nowFav ? '已收藏文章（永久保留）' : '已取消文章收藏', icon: 'none' });
}

function onToggleQuestionFavorite(passageId: string, qid: string) {
  const nowFav = exam.toggleQuestionFavorite(passageId, qid);
  uni.showToast({ title: nowFav ? '已收藏题目' : '已取消题目收藏', icon: 'none' });
}

function onRemoveWrongItem(passageId: string, qid: string) {
  exam.removeWrongQuestion(passageId, qid);
  uni.showToast({ title: '已移出错题本', icon: 'none' });
}

function locateEvidence(q: ReadingQuestion) {
  focusedQuestionId.value = q.id;
  activeEvidenceParagraph.value = q.evidenceParagraph;
  activeEvidenceSentence.value = q.evidenceSentence || '';
  if (!showHighlights.value) showHighlights.value = true;
  scrollToParagraph(q.evidenceParagraph);
}

function scrollToParagraph(paraIdx: number) {
  nextTick(() => {
    const id = `exam-para-${paraIdx}`;
    // #ifdef H5
    if (typeof document !== 'undefined') {
      const el = document.getElementById(id);
      if (el && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
    }
    // #endif
    uni.pageScrollTo({
      selector: `#${id}`,
      duration: 280
    });
  });
}

function askAiAboutQuestion(q: ReadingQuestion) {
  const p = activePassage.value;
  if (!p) return;
  focusedQuestionId.value = q.id;
  const userPick = currentAnswerOf(q);
  const pickStr = userPick !== null ? LETTERS[userPick] : '未作答';
  const prompt = `请精讲《${p.title}》第 ${q.index + 1} 题（${questionTypeLabel(q.type)}）：\n题干：${q.stem}\n我选了 ${pickStr}，正确答案是 ${LETTERS[q.answer]}。请分析定位句（第 ${q.evidenceParagraph + 1} 段）和其余干扰项的错因。`;
  aiContext.openOrbWithPrompt(prompt);
}

function jumpToPassageQuestion(passageId: string, qid: string) {
  exam.setActivePassage(passageId);
  const target = exam.archive.find((item) => item.id === passageId);
  activeTab.value = 'practice';
  resetPassageViewState(target ?? null);
  const q = target?.questions.find((item) => item.id === qid);
  if (q) {
    focusedQuestionId.value = q.id;
    activeEvidenceParagraph.value = q.evidenceParagraph;
    activeEvidenceSentence.value = q.evidenceSentence || '';
    showHighlights.value = true;
    scrollToParagraph(q.evidenceParagraph);
  }
}

function openArchivePassage(passageId: string) {
  exam.setActivePassage(passageId);
  const target = exam.archive.find((item) => item.id === passageId);
  if (target) activePluginId.value = target.examType || 'reading_part_a';
  activeTab.value = 'practice';
  resetPassageViewState(target ?? null);
}

function askDeletePassage(item: ReadingPassageRecord) {
  const protectedTip = item.favorite || item.wrongQuestionIds.length > 0 || item.favoriteQuestionIds.length > 0
    ? '该文章包含收藏或未攻克错题记录，删除后相关记录将一并移除。'
    : '删除后不可恢复。';
  dialog.value = {
    title: '删除这套真题？',
    content: `《${item.title}》${protectedTip}`,
    confirmText: '确认删除',
    cancelText: '取消',
    danger: true,
    onConfirm: () => {
      exam.deletePassage(item.id);
      uni.showToast({ title: '已删除', icon: 'none' });
    }
  };
}

function confirmDialog() {
  const action = dialog.value?.onConfirm;
  dialog.value = null;
  if (action) action();
}

/* ── AI 视野上下文实时同步 ── */
function syncAiContext() {
  const p = activePassage.value;
  const q = activeTab.value === 'practice' ? focusedQuestion.value : null;
  const tabLabels: Record<ExamViewTab, string> = {
    practice: p?.examType === 'translation'
      ? '真题工坊 · 英译汉'
      : p?.examType === 'writing'
        ? (p.writingSpec?.part === 'small' ? '真题工坊 · 小作文' : '真题工坊 · 大作文')
        : '真题工坊 · 阅读',
    wrong: '真题工坊 · 错题本',
    fav_q: '真题工坊 · 收藏题',
    archive: '真题工坊 · 存档'
  };
  aiContext.setContext({
    page: 'exam',
    label: tabLabels[activeTab.value],
    passageId: p?.id,
    passageTitle: p?.title,
    questionIndex: q?.index,
    questionStem: q?.stem,
    questionOptions: q ? [...q.options] : undefined,
    userPicked: q && p ? (typeof p.userAnswers[q.index] === 'number' ? p.userAnswers[q.index] : null) : null,
    submitted: p?.submitted,
    extraHint: q
      ? `题型：${questionTypeLabel(q.type)}；定位第 ${q.evidenceParagraph + 1} 段${q.evidenceSentence ? `；证据句：${q.evidenceSentence}` : ''}`
      : `当前共有 ${exam.archive.length} 篇存档、${exam.wrongQuestions.length} 道真题错题。`
  });
}

watch(
  [activeTab, () => activePassage.value?.id, () => activePassage.value?.submitted, focusedQuestionId, () => activePassage.value?.userAnswers.join(',')],
  () => {
    syncAiContext();
  },
  { immediate: true }
);

/* ── 生命周期与路由参数 ── */
function onPendingImportEvent() {
  tryConsumePendingPhotoImport();
}

onMounted(() => {
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('ky-exam-pending-import', onPendingImportEvent);
  }
});

onUnmounted(() => {
  pageMounted = false;
  if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
    window.removeEventListener('ky-exam-pending-import', onPendingImportEvent);
  }
});

onLoad((query) => {
  pageMounted = true;
  if (!exam.loaded) exam.init();
  if (!progress.loaded) progress.init();
  lab.init();

  const rawTab = String(query?.tab || '').trim();
  const validTab = rawTab === 'practice' || rawTab === 'wrong' || rawTab === 'fav_q' || rawTab === 'archive';
  if (validTab) {
    activeTab.value = rawTab;
  }

  const rawId = String(query?.id || '').trim();
  const rawQid = String(query?.qid || '').trim();
  hasExplicitTarget = Boolean(rawId || validTab);

  if (rawId && exam.archive.some((item) => item.id === rawId)) {
    exam.setActivePassage(rawId);
    const target = exam.archive.find((item) => item.id === rawId) ?? null;
    if (target) activePluginId.value = target.examType || 'reading_part_a';
    resetPassageViewState(target);
    if (rawQid && target) {
      const q = target.questions.find((item) => item.id === rawQid);
      if (q) {
        activeTab.value = 'practice';
        focusedQuestionId.value = q.id;
        activeEvidenceParagraph.value = q.evidenceParagraph;
        activeEvidenceSentence.value = q.evidenceSentence || '';
        showHighlights.value = true;
        scrollToParagraph(q.evidenceParagraph);
      }
    }
  } else {
    resetPassageViewState(exam.activePassage);
  }

  tryConsumePendingPhotoImport();

  syncAiContext();
});

onShow(() => {
  pageMounted = true;
  triggerChillBgm();
  if (!hasExplicitTarget) {
    const readyId = exam.consumeLastGeneratedId();
    if (readyId) {
      const readyRecord = exam.archive.find((item) => item.id === readyId);
      if (readyRecord) {
        exam.setActivePassage(readyRecord.id);
        activePluginId.value = readyRecord.examType || 'reading_part_a';
        activeTab.value = 'practice';
        resetPassageViewState(readyRecord);
        uni.showToast({ title: '后台新题已就绪', icon: 'success' });
      }
    } else {
      const gradedId = exam.consumeLastGradedId();
      if (gradedId) {
        const gradedRecord = exam.archive.find((item) => item.id === gradedId);
        if (gradedRecord) {
          exam.setActivePassage(gradedRecord.id);
          activePluginId.value = gradedRecord.examType || 'reading_part_a';
          activeTab.value = 'practice';
          resetPassageViewState(gradedRecord);
          showHighlights.value = true;
          uni.showToast({ title: '精批报告已就绪', icon: 'success' });
        }
      }
    }
  }
  tryConsumePendingPhotoImport();
  syncAiContext();
});

onHide(() => {
  pageMounted = false;
});

onUnload(() => {
  pageMounted = false;
  // 退出页面绝不中止 exam store 后台出题/精批任务
  if (speakingModel.value) {
    tts.stop();
    speakingModel.value = false;
  }
  aiContext.clearContext('exam');
});

onBeforeUnmount(() => {
  pageMounted = false;
  // 退出页面绝不中止 exam store 后台出题/精批任务
  if (speakingModel.value) {
    tts.stop();
    speakingModel.value = false;
  }
  aiContext.clearContext('exam');
});
</script>

<style scoped>
.exam-content {
  padding-bottom: calc(130rpx + max(var(--inset-bottom, 0px), env(safe-area-inset-bottom, 0px)));
}

/* 顶栏 */
.exam-topbar {
  gap: 12rpx;
  margin-bottom: 18rpx;
  flex-wrap: wrap;
}

.exam-back-btn {
  flex: 0 0 auto;
}

.exam-heading {
  flex: 1;
  min-width: 180rpx;
}

.exam-title-line {
  font-size: 34rpx;
  font-weight: 780;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.exam-subtitle {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.exam-head-actions {
  display: flex;
  align-items: center;
  gap: 8rpx;
  flex: 0 0 auto;
}

.exam-head-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5rpx;
  height: 64rpx;
  margin: 0;
  padding: 0 15rpx;
  border-radius: 20rpx;
  border: 1rpx solid var(--line);
  font-size: 22rpx;
  font-weight: 700;
  line-height: 1;
  transition: transform 120ms ease, opacity 120ms ease;
}
.exam-head-btn::after { border: 0; }
.exam-head-btn:active { transform: scale(0.95); }
.exam-head-btn[disabled] { opacity: 0.5; }
.exam-head-btn.is-ghost {
  background: var(--surface);
  color: var(--text);
}
.exam-head-btn.is-lore {
  background: rgba(var(--accent-rgb), 0.12);
  border-color: rgba(var(--accent-rgb), 0.34);
  color: var(--accent-ink);
}
.exam-head-badge {
  min-width: 28rpx;
  padding: 2rpx 8rpx;
  border-radius: 999rpx;
  background: rgba(var(--accent-rgb), 0.20);
  color: var(--accent-ink);
  font-size: 18rpx;
  font-weight: 780;
  font-variant-numeric: tabular-nums;
  text-align: center;
}
.exam-head-btn.is-primary {
  background: var(--accent-gradient);
  border-color: transparent;
  color: var(--accent-contrast);
  box-shadow: 4rpx 8rpx 18rpx var(--glow);
}
.exam-head-btn-text {
  white-space: nowrap;
}

/* 后台新题/精批就绪轻量条 */
.exam-ready-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10rpx;
  padding: 12rpx 16rpx;
  margin-bottom: 14rpx;
  border-color: rgba(22, 136, 95, 0.36);
  background: rgba(22, 136, 95, 0.10);
}
.exam-ready-main {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 10rpx;
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
  text-align: left;
}
.exam-ready-main::after { border: 0; }
.exam-ready-dot {
  width: 14rpx;
  height: 14rpx;
  border-radius: 50%;
  background: #ef4444;
  flex: 0 0 auto;
}
.exam-ready-text {
  font-size: 22rpx;
  font-weight: 720;
  line-height: 1.4;
  color: var(--success);
}

/* 联网新收录设定卡提示条 */
.exam-lore-toast-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10rpx;
  padding: 12rpx 16rpx;
  margin-bottom: 14rpx;
  border-color: rgba(var(--accent-rgb), 0.38);
  background: rgba(var(--accent-rgb), 0.10);
}
.exam-lore-toast-main {
  flex: 1;
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
  text-align: left;
}
.exam-lore-toast-main::after { border: 0; }
.exam-lore-toast-text {
  font-size: 22rpx;
  font-weight: 700;
  line-height: 1.4;
  color: var(--accent-ink);
}
.exam-lore-toast-close {
  flex: 0 0 auto;
  width: 44rpx;
  height: 44rpx;
  margin: 0;
  padding: 0;
  border-radius: 12rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text-secondary);
  display: flex;
  align-items: center;
  justify-content: center;
}
.exam-lore-toast-close::after { border: 0; }

/* 题型频道条 */
.exam-channel-scroll {
  width: 100%;
  white-space: nowrap;
  margin-bottom: 6rpx;
}

.exam-channel-note {
  display: block;
  margin: 0 4rpx 14rpx;
  color: var(--text-secondary);
  font-size: 21rpx;
  line-height: 1.38;
}

.exam-channel-row {
  display: inline-flex;
  align-items: center;
  gap: 10rpx;
  padding: 4rpx 2rpx;
}

.exam-channel-chip {
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
  margin: 0;
  padding: 10rpx 18rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text-secondary);
  font-size: 23rpx;
  font-weight: 680;
  line-height: 1.2;
  transition: transform 120ms ease, opacity 120ms ease;
}
.exam-channel-chip::after { border: 0; }
.exam-channel-chip:active { transform: scale(0.96); }
.exam-channel-chip.on {
  background: var(--accent-gradient-soft);
  border-color: rgba(var(--accent-rgb), 0.42);
  color: var(--accent-ink);
}
.exam-channel-chip.is-locked {
  opacity: 0.72;
}
.exam-channel-badge {
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  font-size: 18rpx;
  font-weight: 720;
}
.exam-channel-badge.is-live {
  background: rgba(var(--accent-rgb), 0.16);
  color: var(--accent-ink);
}
.exam-channel-badge.is-soon {
  background: var(--surface-soft);
  color: var(--text-secondary);
}

/* 4 个子视图切换胶囊 */
.exam-tabs {
  display: flex;
  align-items: center;
  gap: 10rpx;
  margin-bottom: 18rpx;
  flex-wrap: wrap;
}

.exam-tab-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6rpx;
  margin: 0;
  padding: 11rpx 20rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 23rpx;
  font-weight: 680;
  line-height: 1.2;
  transition: transform 120ms ease, opacity 120ms ease;
}
.exam-tab-pill::after { border: 0; }
.exam-tab-pill:active { transform: scale(0.95); }
.exam-tab-pill.on {
  background: var(--accent-gradient);
  border-color: transparent;
  color: var(--accent-contrast);
  box-shadow: 4rpx 8rpx 16rpx var(--glow);
}
.exam-tab-count {
  min-width: 30rpx;
  padding: 1rpx 8rpx;
  border-radius: 999rpx;
  background: rgba(255, 255, 255, 0.24);
  font-size: 19rpx;
  font-weight: 740;
  font-variant-numeric: tabular-nums;
  text-align: center;
}
.exam-tab-pill:not(.on) .exam-tab-count {
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
}

/* 生成状态条 & 错误条 */
.exam-gen-banner {
  padding: 18rpx 22rpx;
  margin-bottom: 18rpx;
  border-color: rgba(var(--accent-rgb), 0.34);
  display: flex;
  flex-direction: column;
  gap: 8rpx;
}
.exam-gen-top {
  display: flex;
  align-items: center;
  gap: 12rpx;
}
.exam-gen-dot {
  width: 14rpx;
  height: 14rpx;
  border-radius: 999rpx;
  background: var(--accent);
  animation: exam-pulse 1.1s ease-in-out infinite;
  will-change: transform, opacity;
}
@keyframes exam-pulse {
  0%, 100% { opacity: 0.45; transform: scale(0.85); }
  50% { opacity: 1; transform: scale(1.18); }
}
.exam-gen-title {
  flex: 1;
  min-width: 0;
  font-size: 25rpx;
  font-weight: 720;
  color: var(--text);
}
.exam-gen-cancel {
  margin: 0;
  padding: 6rpx 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 21rpx;
  font-weight: 660;
}
.exam-gen-cancel::after { border: 0; }
.exam-gen-meta {
  font-size: 21rpx;
  color: var(--text-secondary);
}

.exam-error-banner {
  padding: 18rpx 22rpx;
  margin-bottom: 18rpx;
  border-color: rgba(215, 76, 100, 0.38);
  display: flex;
  flex-direction: column;
  gap: 12rpx;
}
.exam-error-main {
  display: flex;
  flex-direction: column;
  gap: 4rpx;
}
.exam-error-title {
  font-size: 25rpx;
  font-weight: 740;
  color: var(--danger);
}
.exam-error-desc {
  font-size: 22rpx;
  line-height: 1.5;
  color: var(--text-secondary);
  word-break: break-word;
}
.exam-error-actions {
  display: flex;
  align-items: center;
  gap: 10rpx;
  flex-wrap: wrap;
}

/* 空状态 */
.exam-empty-card {
  padding: 46rpx 32rpx;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 16rpx;
}
.exam-empty-icon {
  width: 84rpx;
  height: 84rpx;
  border-radius: 26rpx;
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
  display: flex;
  align-items: center;
  justify-content: center;
}
.exam-empty-title {
  font-size: 31rpx;
  font-weight: 760;
  color: var(--text);
}
.exam-empty-desc {
  max-width: 560rpx;
  font-size: 23rpx;
  line-height: 1.65;
  color: var(--text-secondary);
}
.exam-empty-actions {
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: 440rpx;
  gap: 12rpx;
  margin-top: 8rpx;
}
.exam-empty-cta {
  width: 100%;
  font-size: 25rpx;
}

/* 分屏容器（移动端纵向堆叠，宽屏由非 scoped 样式切为双栏独立滚动） */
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

/* 文章头部卡 */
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
  transition: transform 120ms ease;
}
.exam-star-btn::after { border: 0; }
.exam-star-btn:active { transform: scale(0.9); }
.exam-star-btn.is-small {
  width: 50rpx;
  height: 50rpx;
  border-radius: 14rpx;
}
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
  transition: transform 120ms ease;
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

.exam-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 14rpx;
  padding-top: 6rpx;
  border-top: 1rpx solid var(--line);
}
.exam-legend-item {
  display: inline-flex;
  align-items: center;
  gap: 6rpx;
  font-size: 19rpx;
  color: var(--text-secondary);
}
.exam-legend-swatch {
  width: 18rpx;
  height: 6rpx;
  border-radius: 4rpx;
}
.exam-legend-swatch.is-nemesis { background: var(--danger); }
.exam-legend-swatch.is-rare { background: #d98e14; }
.exam-legend-swatch.is-embedded { background: var(--accent); }
.exam-legend-swatch.is-core { background: rgba(var(--accent-rgb), 0.42); }
.exam-legend-swatch.is-evidence {
  height: 12rpx;
  background: rgba(245, 179, 54, 0.36);
  border: 1rpx solid rgba(217, 142, 20, 0.5);
}

/* 正文容器 */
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
.exam-para-block.is-evidence-para {
  background: rgba(245, 179, 54, 0.08);
  border-color: rgba(217, 142, 20, 0.30);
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

/* 评分条 */
.exam-score-bar {
  padding: 18rpx 22rpx;
  display: flex;
  flex-direction: column;
  gap: 12rpx;
}

.exam-score-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
  flex-wrap: wrap;
}
.exam-score-copy {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4rpx;
}
.exam-score-title {
  font-size: 25rpx;
  font-weight: 740;
  color: var(--text);
}
.exam-score-sub {
  font-size: 21rpx;
  color: var(--text-secondary);
}
.exam-progress-badge {
  font-size: 24rpx;
  font-weight: 760;
  color: var(--accent-ink);
  font-variant-numeric: tabular-nums;
}

.exam-score-main {
  display: flex;
  align-items: baseline;
  gap: 8rpx;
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
.exam-score-meta {
  display: flex;
  align-items: center;
  gap: 8rpx;
  flex-wrap: wrap;
}
.exam-score-pill {
  padding: 4rpx 14rpx;
  border-radius: 999rpx;
  font-size: 20rpx;
  font-weight: 720;
}
.exam-score-pill.is-correct {
  background: rgba(22, 136, 95, 0.14);
  color: var(--success);
}
.exam-score-pill.is-wrong {
  background: rgba(215, 76, 100, 0.14);
  color: var(--danger);
}

.exam-progress-track {
  height: 10rpx;
  border-radius: 999rpx;
  background: rgba(120, 140, 170, 0.18);
  overflow: hidden;
}
.exam-progress-fill {
  height: 100%;
  width: 100%;
  border-radius: 999rpx;
  transform-origin: left center;
  background: linear-gradient(90deg, var(--accent), var(--success));
  transition: transform 280ms cubic-bezier(0.22, 1, 0.36, 1);
  will-change: transform;
}
.exam-progress-fill.is-accent {
  background: var(--accent-track);
}

.exam-score-actions {
  display: flex;
  justify-content: flex-start;
}
.exam-retry-btn {
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
  margin: 0;
  padding: 10rpx 22rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(215, 76, 100, 0.38);
  background: rgba(215, 76, 100, 0.12);
  color: var(--danger);
  font-size: 22rpx;
  font-weight: 720;
  transition: transform 120ms ease;
}
.exam-retry-btn::after { border: 0; }
.exam-retry-btn:active { transform: scale(0.95); }

/* 题目卡 */
.exam-q-list {
  display: flex;
  flex-direction: column;
  gap: 16rpx;
}

.exam-q-card {
  padding: 20rpx 22rpx;
  display: flex;
  flex-direction: column;
  gap: 14rpx;
  border-color: var(--line);
}
.exam-q-card.is-focused {
  border-color: rgba(var(--accent-rgb), 0.48);
}
.exam-q-card.is-q-wrong {
  border-color: rgba(215, 76, 100, 0.34);
}
.exam-q-card.is-q-right {
  border-color: rgba(22, 136, 95, 0.28);
}

.exam-q-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10rpx;
}
.exam-q-tags {
  display: flex;
  align-items: center;
  gap: 8rpx;
  flex-wrap: wrap;
}
.exam-q-num {
  padding: 3rpx 12rpx;
  border-radius: 10rpx;
  background: rgba(var(--accent-rgb), 0.16);
  color: var(--accent-ink);
  font-size: 21rpx;
  font-weight: 780;
}
.exam-q-type {
  padding: 3rpx 12rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 19rpx;
  font-weight: 660;
}
.exam-q-status {
  padding: 3rpx 12rpx;
  border-radius: 999rpx;
  font-size: 19rpx;
  font-weight: 720;
}
.exam-q-status.is-correct {
  background: rgba(22, 136, 95, 0.14);
  color: var(--success);
}
.exam-q-status.is-wrong {
  background: rgba(215, 76, 100, 0.14);
  color: var(--danger);
}

.exam-q-stem {
  font-size: 27rpx;
  font-weight: 680;
  line-height: 1.55;
  color: var(--text);
}

.exam-opt-list {
  display: flex;
  flex-direction: column;
  gap: 10rpx;
}

.exam-opt-btn {
  display: flex;
  align-items: flex-start;
  gap: 12rpx;
  width: 100%;
  margin: 0;
  padding: 15rpx 18rpx;
  border-radius: 18rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text);
  text-align: left;
  transition: transform 120ms ease, opacity 120ms ease;
}
.exam-opt-btn::after { border: 0; }
.exam-opt-btn:active { transform: scale(0.985); }
.exam-opt-btn.is-selected {
  border-color: rgba(var(--accent-rgb), 0.62);
  background: rgba(var(--accent-rgb), 0.14);
}
.exam-opt-btn.is-correct-opt {
  border-color: rgba(22, 136, 95, 0.56);
  background: rgba(22, 136, 95, 0.13);
}
.exam-opt-btn.is-wrong-opt {
  border-color: rgba(215, 76, 100, 0.56);
  background: rgba(215, 76, 100, 0.13);
}
.exam-opt-btn.is-dimmed {
  opacity: 0.72;
}

.exam-opt-letter {
  flex: 0 0 auto;
  width: 38rpx;
  height: 38rpx;
  border-radius: 12rpx;
  background: var(--surface);
  color: var(--text-secondary);
  font-size: 21rpx;
  font-weight: 760;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-top: 2rpx;
}
.exam-opt-btn.is-selected .exam-opt-letter {
  background: var(--accent);
  color: var(--accent-contrast);
}
.exam-opt-btn.is-correct-opt .exam-opt-letter {
  background: var(--success);
  color: #fff;
}
.exam-opt-btn.is-wrong-opt .exam-opt-letter {
  background: var(--danger);
  color: #fff;
}

.exam-opt-text {
  flex: 1;
  min-width: 0;
  font-size: 24rpx;
  line-height: 1.5;
  color: var(--text);
  overflow-wrap: break-word;
}
.exam-opt-mark {
  flex: 0 0 auto;
  margin-top: 6rpx;
}
.exam-opt-btn.is-correct-opt .exam-opt-mark { color: var(--success); }
.exam-opt-btn.is-wrong-opt .exam-opt-mark { color: var(--danger); }

/* 中文解析 */
.exam-explain-box {
  padding: 14rpx 16rpx;
  border-radius: 16rpx;
  background: var(--surface-soft);
  border: 1rpx solid var(--line);
  display: flex;
  flex-direction: column;
  gap: 10rpx;
}
.exam-explain-head {
  display: flex;
  align-items: center;
  gap: 16rpx;
  flex-wrap: wrap;
}
.exam-explain-ans {
  font-size: 22rpx;
  font-weight: 740;
  color: var(--success);
}
.exam-explain-user {
  font-size: 21rpx;
  color: var(--text-secondary);
}
.exam-explain-user.is-miss {
  color: var(--warning);
}

/* 题干与选项逐项中文译文 */
.exam-q-trans-block {
  display: flex;
  flex-direction: column;
  gap: 8rpx;
  padding: 12rpx 14rpx;
  border-radius: 14rpx;
  background: var(--surface);
  border: 1rpx solid var(--line);
}
.exam-q-trans-stem {
  display: flex;
  align-items: flex-start;
  gap: 8rpx;
}
.exam-q-trans-tag {
  flex: 0 0 auto;
  padding: 2rpx 9rpx;
  border-radius: 8rpx;
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
  font-size: 18rpx;
  font-weight: 740;
  margin-top: 2rpx;
}
.exam-q-trans-stem-text {
  flex: 1;
  min-width: 0;
  font-size: 22rpx;
  font-weight: 660;
  line-height: 1.5;
  color: var(--text);
  word-break: break-word;
}
.exam-q-trans-opts {
  display: flex;
  flex-direction: column;
  gap: 5rpx;
  padding-top: 6rpx;
  border-top: 1rpx dashed var(--line);
}
.exam-q-trans-opt {
  display: flex;
  align-items: flex-start;
  gap: 6rpx;
  padding: 4rpx 8rpx;
  border-radius: 9rpx;
  font-size: 21rpx;
  line-height: 1.48;
  color: var(--text-secondary);
}
.exam-q-trans-opt.is-ans {
  background: rgba(22, 136, 95, 0.10);
  color: var(--text);
  font-weight: 660;
}
.exam-q-trans-opt.is-picked-wrong {
  background: rgba(215, 76, 100, 0.08);
  color: var(--danger);
}
.exam-q-trans-letter {
  flex: 0 0 auto;
  font-weight: 760;
  color: var(--text);
}
.exam-q-trans-opt.is-ans .exam-q-trans-letter {
  color: var(--success);
}
.exam-q-trans-opt.is-picked-wrong .exam-q-trans-letter {
  color: var(--danger);
}
.exam-q-trans-opt-text {
  flex: 1;
  min-width: 0;
  word-break: break-word;
}
.exam-q-trans-ans-tag {
  flex: 0 0 auto;
  padding: 1rpx 8rpx;
  border-radius: 999rpx;
  background: rgba(22, 136, 95, 0.18);
  color: var(--success);
  font-size: 17rpx;
  font-weight: 760;
  margin-top: 2rpx;
}

.exam-explain-text {
  font-size: 23rpx;
  line-height: 1.65;
  color: var(--text);
  word-break: break-word;
}
.exam-explain-actions {
  display: flex;
  align-items: center;
  gap: 10rpx;
  flex-wrap: wrap;
}

.exam-locate-btn,
.exam-ask-btn,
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
  transition: transform 120ms ease;
}
.exam-locate-btn::after,
.exam-ask-btn::after,
.exam-mini-btn::after { border: 0; }
.exam-locate-btn:active,
.exam-ask-btn:active,
.exam-mini-btn:active { transform: scale(0.95); }

.exam-locate-btn {
  border-color: rgba(217, 142, 20, 0.36);
  background: rgba(245, 179, 54, 0.14);
  color: #a86406;
}
.exam-ask-btn,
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

.exam-submit-wrap {
  margin-top: 6rpx;
}
.exam-submit-btn {
  width: 100%;
  font-size: 26rpx;
}

/* 错题 / 收藏题 / 历史存档列表 */
.exam-list-wrap {
  display: flex;
  flex-direction: column;
  gap: 16rpx;
}

.exam-archive-filter {
  display: flex;
  align-items: center;
  gap: 10rpx;
}
.exam-filter-chip {
  margin: 0;
  padding: 8rpx 20rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 22rpx;
  font-weight: 680;
  transition: transform 120ms ease;
}
.exam-filter-chip::after { border: 0; }
.exam-filter-chip:active { transform: scale(0.95); }
.exam-filter-chip.on {
  border-color: rgba(var(--accent-rgb), 0.42);
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
}

.exam-card-list {
  display: flex;
  flex-direction: column;
  gap: 14rpx;
}

.exam-item-card {
  padding: 20rpx 22rpx;
  display: flex;
  flex-direction: column;
  gap: 10rpx;
  content-visibility: auto;
  contain-intrinsic-size: 180rpx;
}
.exam-item-card.is-archive-card {
  cursor: pointer;
  transition: transform 120ms ease;
}
.exam-item-card.is-archive-card:active {
  transform: scale(0.988);
}
.exam-item-card.is-active-archive {
  border-color: rgba(var(--accent-rgb), 0.52);
}

.exam-item-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12rpx;
}
.exam-item-passage,
.exam-archive-title {
  flex: 1;
  min-width: 0;
  font-size: 27rpx;
  font-weight: 740;
  color: var(--text);
  overflow-wrap: anywhere;
}
.exam-item-stem {
  font-size: 24rpx;
  font-weight: 660;
  line-height: 1.5;
  color: var(--text);
}
.exam-item-stem-zh {
  font-size: 21rpx;
  line-height: 1.48;
  color: var(--text-secondary);
}
.exam-item-opts-zh {
  display: flex;
  flex-direction: column;
  gap: 4rpx;
  padding: 8rpx 12rpx;
  border-radius: 12rpx;
  background: var(--surface-soft);
  border: 1rpx solid var(--line);
}
.exam-item-opt-zh {
  font-size: 20rpx;
  line-height: 1.45;
  color: var(--text-secondary);
  word-break: break-word;
}
.exam-item-opt-zh.is-ans {
  color: var(--success);
  font-weight: 700;
}
.exam-item-meta-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
  flex-wrap: wrap;
}
.exam-item-ans {
  font-size: 21rpx;
  color: var(--text-secondary);
}
.exam-item-para-tag {
  font-size: 20rpx;
  color: var(--accent-ink);
  font-weight: 660;
}
.exam-item-preview {
  font-size: 21rpx;
  line-height: 1.55;
  color: var(--text-secondary);
  padding: 10rpx 14rpx;
  border-radius: 12rpx;
  background: var(--surface-soft);
}
.exam-item-actions {
  display: flex;
  align-items: center;
  gap: 10rpx;
  flex-wrap: wrap;
  margin-top: 2rpx;
}

.exam-archive-icons {
  display: flex;
  align-items: center;
  gap: 8rpx;
  flex: 0 0 auto;
}
.exam-trash-btn {
  width: 50rpx;
  height: 50rpx;
  margin: 0;
  padding: 0;
  border-radius: 14rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 120ms ease;
}
.exam-trash-btn::after { border: 0; }
.exam-trash-btn:active { transform: scale(0.9); }

.exam-archive-foot {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8rpx;
  margin-top: 2rpx;
}

/* 角色设定卡管理抽屉/弹窗（z-index: 385，视觉对齐 StoryTheaterModal：柔和磨砂遮罩 + 高可读性近实底卡片，零透字叠影） */
.exam-lore-mask {
  position: fixed;
  inset: 0;
  z-index: 385;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: calc(30rpx + max(var(--inset-top, 0px), env(safe-area-inset-top, 0px)))
    24rpx
    calc(36rpx + max(var(--inset-bottom, 0px), env(safe-area-inset-bottom, 0px)));
  background: var(--dialog-mask);
  -webkit-backdrop-filter: blur(18px) saturate(150%);
  backdrop-filter: blur(18px) saturate(150%);
  animation: exam-lore-mask-in 180ms ease both;
  will-change: opacity;
}
@keyframes exam-lore-mask-in {
  from { opacity: 0; }
  to { opacity: 1; }
}

.exam-lore-card {
  position: relative;
  width: 100%;
  max-width: 680rpx;
  max-height: 86vh;
  display: flex;
  flex-direction: column;
  gap: 14rpx;
  padding: 30rpx 24rpx 24rpx;
  border-radius: 32rpx;
  border: 1rpx solid rgba(255, 255, 255, 0.94);
  background: linear-gradient(160deg, rgba(252, 253, 255, 0.97), rgba(244, 247, 253, 0.96));
  overflow: hidden;
  box-shadow: 0 32rpx 68rpx -28rpx var(--shadow-dark), inset 0 2rpx 0 rgba(255, 255, 255, 0.96);
  animation: exam-lore-card-in 240ms cubic-bezier(0.22, 1, 0.32, 1) both;
  will-change: transform, opacity;
}
@keyframes exam-lore-card-in {
  from {
    opacity: 0;
    transform: translate3d(0, 26rpx, 0) scale(0.95);
  }
  to {
    opacity: 1;
    transform: translate3d(0, 0, 0) scale(1);
  }
}

.exam-lore-glow-bar {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 8rpx;
  background: var(--accent-track);
  opacity: 0.92;
  pointer-events: none;
}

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
  border: 1rpx solid rgba(15, 23, 42, 0.10);
  background: #f1f4fa;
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
  border: 1rpx solid rgba(15, 23, 42, 0.10);
  background: #ffffff;
  color: var(--text);
  font-size: 23rpx;
}
.exam-lore-textarea {
  width: 100%;
  min-height: 112rpx;
  padding: 12rpx 16rpx;
  box-sizing: border-box;
  border-radius: 18rpx;
  border: 1rpx solid rgba(15, 23, 42, 0.10);
  background: #ffffff;
  color: var(--text);
  font-size: 23rpx;
  line-height: 1.5;
}

.exam-lore-editor {
  padding: 16rpx;
  border-radius: 20rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.30);
  background: #f2f5fb;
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
  border: 1rpx solid rgba(15, 23, 42, 0.08);
  background: #f3f6fb;
  display: flex;
  flex-direction: column;
  gap: 8rpx;
  content-visibility: auto;
  contain-intrinsic-size: 136rpx;
}
.exam-lore-item.is-highlighted {
  border-color: rgba(var(--accent-rgb), 0.56);
  background: #eef2ff;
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
.exam-mini-btn.is-danger-outline {
  border-color: rgba(215, 76, 100, 0.34);
  color: var(--danger);
}

@media (prefers-reduced-motion: reduce) {
  .exam-gen-dot,
  .exam-head-btn,
  .exam-channel-chip,
  .exam-tab-pill,
  .exam-star-btn,
  .exam-switch-chip,
  .exam-progress-fill,
  .exam-retry-btn,
  .exam-opt-btn,
  .exam-locate-btn,
  .exam-ask-btn,
  .exam-mini-btn,
  .exam-filter-chip,
  .exam-item-card.is-archive-card,
  .exam-trash-btn,
  .exam-lore-mask,
  .exam-lore-card,
  .exam-lore-close-btn {
    animation: none;
    transition: none;
  }
}
</style>

<style>
/* 非 scoped 全局覆盖：严禁在 scoped 内写 :global(html.*) */

/* 深色与深色壁纸适配 */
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
html[data-theme="dark"] .exam-page .exam-para-block.is-evidence-para,
html.has-photo.photo-dark .exam-page .exam-para-block.is-evidence-para {
  background: rgba(239, 189, 107, 0.10);
  border-color: rgba(239, 189, 107, 0.34);
}
html[data-theme="dark"] .exam-page .exam-locate-btn,
html[data-theme="dark"] .exam-page .exam-meta-pill.is-gold,
html[data-theme="dark"] .exam-page .exam-star-btn.is-fav,
html.has-photo.photo-dark .exam-page .exam-locate-btn,
html.has-photo.photo-dark .exam-page .exam-meta-pill.is-gold,
html.has-photo.photo-dark .exam-page .exam-star-btn.is-fav {
  color: #f4c977;
  border-color: rgba(239, 189, 107, 0.38);
  background: rgba(239, 189, 107, 0.14);
}

/* 玻璃关闭实底兼容 */
html.glass-off .exam-page .exam-article,
html.glass-off .exam-page .exam-passage-head,
html.glass-off .exam-page .exam-score-bar,
html.glass-off .exam-page .exam-q-card,
html.glass-off .exam-page .exam-item-card,
html.glass-off .exam-page .exam-empty-card,
html.glass-off .exam-lore-mask .exam-lore-card {
  background: var(--surface);
  border-color: var(--line);
}

html.is-wide .exam-lore-mask .exam-lore-card {
  max-width: 780rpx;
}

/* 宽屏 / 平板横屏：左右分屏独立滚动 */
html.is-wide .exam-page {
  height: 100vh;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}
html.is-wide .exam-page .exam-content {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  padding-bottom: calc(28rpx + max(var(--inset-bottom, 0px), env(safe-area-inset-bottom, 0px)));
}
html.is-wide .exam-page .exam-practice-wrap {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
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
html.is-wide .exam-page .exam-list-wrap {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior-y: contain;
  -webkit-overflow-scrolling: touch;
  padding-bottom: 80rpx;
}

/* ── 完形填空内联空位 & 新题型 Part B 选项池/7键速选 ── */
.exam-cloze-blank {
  display: inline-block;
  margin: 0 6rpx;
  padding: 2rpx 14rpx;
  border-radius: 10rpx;
  border: 1rpx dashed rgba(var(--accent-rgb), 0.55);
  background: rgba(var(--accent-rgb), 0.08);
  color: var(--accent-ink);
  font-size: 24rpx;
  font-weight: 720;
  line-height: 1.4;
  vertical-align: baseline;
}
.exam-cloze-blank.is-filled {
  border-style: solid;
  background: rgba(var(--accent-rgb), 0.16);
}
.exam-cloze-blank.is-active {
  border-color: var(--accent);
  box-shadow: 0 0 0 3rpx rgba(var(--accent-rgb), 0.22);
}
.exam-cloze-blank.is-correct {
  border-color: rgba(22, 136, 95, 0.72);
  background: rgba(22, 136, 95, 0.14);
  color: var(--success);
}
.exam-cloze-blank.is-wrong {
  border-color: rgba(215, 76, 100, 0.72);
  background: rgba(215, 76, 100, 0.14);
  color: var(--danger);
}
.exam-bank-card {
  margin-top: 18rpx;
  padding: 20rpx 22rpx;
  display: flex;
  flex-direction: column;
  gap: 12rpx;
}
.exam-bank-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
}
.exam-bank-title {
  font-size: 26rpx;
  font-weight: 760;
  color: var(--text);
}
.exam-bank-sub {
  font-size: 20rpx;
  color: var(--text-secondary);
}
.exam-bank-list {
  display: flex;
  flex-direction: column;
  gap: 10rpx;
}
.exam-bank-item {
  display: flex;
  align-items: flex-start;
  gap: 12rpx;
  padding: 12rpx 14rpx;
  border-radius: 14rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
}
.exam-bank-item.is-used {
  opacity: 0.74;
  border-color: rgba(var(--accent-rgb), 0.34);
}
.exam-bank-key {
  flex: 0 0 auto;
  width: 38rpx;
  height: 38rpx;
  border-radius: 10rpx;
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
  font-size: 22rpx;
  font-weight: 800;
  display: flex;
  align-items: center;
  justify-content: center;
}
.exam-bank-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4rpx;
}
.exam-bank-text {
  font-size: 23rpx;
  line-height: 1.48;
  color: var(--text);
}
.exam-bank-zh {
  font-size: 20rpx;
  line-height: 1.44;
  color: var(--text-secondary);
}
.exam-bank-used-tag {
  flex: 0 0 auto;
  font-size: 18rpx;
  font-weight: 720;
  color: var(--accent-ink);
}
.exam-newtype-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 10rpx;
  margin-top: 8rpx;
}
.exam-newtype-btn {
  flex: 1 0 11%;
  min-width: 68rpx;
  height: 64rpx;
  margin: 0;
  padding: 0;
  border-radius: 14rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text);
  font-size: 24rpx;
  font-weight: 760;
  display: flex;
  align-items: center;
  justify-content: center;
}
.exam-newtype-btn::after { border: 0; }
.exam-newtype-btn.is-selected {
  border-color: var(--accent);
  background: rgba(var(--accent-rgb), 0.18);
  color: var(--accent-ink);
}
.exam-newtype-btn.is-correct-opt {
  border-color: var(--success);
  background: rgba(22, 136, 95, 0.18);
  color: var(--success);
}
.exam-newtype-btn.is-wrong-opt {
  border-color: var(--danger);
  background: rgba(215, 76, 100, 0.18);
  color: var(--danger);
}
.exam-newtype-btn.is-dimmed {
  opacity: 0.45;
}

/* ── 主观题（英译汉 / 小作文 / 图表大作文）专属工作区与精批报告样式 ── */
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
  transition: transform 120ms ease, opacity 120ms ease;
}
.exam-page .exam-hw-primary-btn::after { border: 0; }
.exam-page .exam-hw-primary-btn:active { transform: scale(0.97); }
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
}
.exam-page .exam-hw-remove-btn::after { border: 0; }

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
  transition: transform 120ms ease;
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
  transition: transform 120ms ease;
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
html.glass-off .exam-page .exam-subj-composer,
html.glass-off .exam-page .exam-report-card {
  background: var(--surface);
  border-color: var(--line);
}
/* 角色设定卡管理弹窗暗色与深壁纸适配（高可读性不透底，对齐 StoryTheaterModal） */
html[data-theme="dark"] .exam-lore-mask .exam-lore-card,
html.has-photo.photo-dark .exam-lore-mask .exam-lore-card {
  background: linear-gradient(160deg, rgba(24, 34, 48, 0.97), rgba(18, 27, 40, 0.97));
  border-color: rgba(186, 210, 238, 0.22);
  box-shadow: 0 32rpx 68rpx -24rpx rgba(0, 0, 0, 0.58), inset 0 1rpx 0 rgba(210, 230, 255, 0.14);
}
html[data-theme="dark"] .exam-lore-mask .exam-lore-close-btn,
html.has-photo.photo-dark .exam-lore-mask .exam-lore-close-btn,
html[data-theme="dark"] .exam-lore-mask .exam-lore-editor,
html.has-photo.photo-dark .exam-lore-mask .exam-lore-editor,
html[data-theme="dark"] .exam-lore-mask .exam-lore-item,
html.has-photo.photo-dark .exam-lore-mask .exam-lore-item {
  background: #1f2c3f;
  border-color: rgba(176, 200, 230, 0.16);
}
html[data-theme="dark"] .exam-lore-mask .exam-lore-item.is-highlighted,
html.has-photo.photo-dark .exam-lore-mask .exam-lore-item.is-highlighted {
  background: #25344f;
  border-color: rgba(var(--accent-rgb), 0.56);
}
html[data-theme="dark"] .exam-lore-mask .exam-lore-input,
html.has-photo.photo-dark .exam-lore-mask .exam-lore-input,
html[data-theme="dark"] .exam-lore-mask .exam-lore-textarea,
html.has-photo.photo-dark .exam-lore-mask .exam-lore-textarea {
  background: #26354a;
  border-color: rgba(176, 200, 230, 0.20);
}
</style>
