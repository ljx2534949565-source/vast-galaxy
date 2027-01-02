<template>
  <view class="favorites-panel" :class="{ 'is-embedded': embedded, 'page-content': embedded }">
    <!-- 顶栏：升级为「个人备考金库」+ 设置页风格顶部双胶囊切换（生词与助记 | 写作语料） -->
    <view class="top-bar fav-top-bar">
      <button v-if="!embedded" class="icon-button" aria-label="返回" @click="goBack">
        <AppIcon name="back" :size="25" />
      </button>
      <view class="fav-heading">
        <view class="top-title">个人备考金库</view>
        <view class="top-subtitle">{{ vaultHeaderSubtitle }}</view>
      </view>
      <button
        v-if="vaultMode === 'vocab'"
        class="fav-study-btn"
        :class="{ 'is-empty': favoriteEntries.length === 0 }"
        aria-label="刷收藏词"
        @click="startFavoriteStudy"
      >
        <text class="fav-study-btn-text">刷收藏词</text>
      </button>
    </view>

    <!-- 顶部双胶囊主切换：生词与助记 | 写作语料 -->
    <view class="vault-seg" role="tablist" aria-label="个人备考金库频道切换">
      <button
        class="vault-seg-btn"
        :class="{ 'is-active': vaultMode === 'vocab' }"
        role="tab"
        :aria-selected="vaultMode === 'vocab' ? 'true' : 'false'"
        @click="switchVaultMode('vocab')"
      >
        <text>生词与助记</text>
      </button>
      <button
        class="vault-seg-btn"
        :class="{ 'is-active': vaultMode === 'writing' }"
        role="tab"
        :aria-selected="vaultMode === 'writing' ? 'true' : 'false'"
        @click="switchVaultMode('writing')"
      >
        <text>写作语料</text>
        <text v-if="writingVault.dueCount > 0" class="vault-seg-due serif">{{ writingVault.dueCount }}</text>
      </button>
    </view>

    <!-- 频道二：纯血英语二写作语料与骨架库 -->
    <WritingVaultView v-if="vaultMode === 'writing'" />

    <!-- 频道一：原「生词与助记」完整体系（零功能损失） -->
    <template v-else>
    <!-- 全局查词快捷入口 -->
    <view class="fav-search-wrap">
      <GlobalWordSearch
        compact
        placeholder="搜词并快速收藏 / 生成 AI 助记…"
      />
    </view>

    <!-- 6 类型统一分栏筛选胶囊 -->
    <view class="fav-tabs" data-horizontal-scroll role="tablist" aria-label="收藏夹类型切换">
      <button
        v-for="item in tabItems"
        :key="item.id"
        class="fav-tab"
        :class="{ on: activeTab === item.id }"
        role="tab"
        :aria-selected="activeTab === item.id"
        @click="activeTab = item.id"
      >
        <text class="fav-tab-label">{{ item.label }}</text>
        <text class="fav-tab-count serif">{{ item.count }}</text>
      </button>
    </view>

    <!-- ① 收藏单词 & ② AI 助记 -->
    <template v-if="activeTab === 'words' || activeTab === 'ai_notes'">
      <!-- 收藏单词来源/分类筛选胶囊：全部 / 2192核心 / 扩展词 / 超纲词 -->
      <view v-if="activeTab === 'words'" class="fav-source-filters" role="group" aria-label="收藏单词来源筛选">
        <button
          v-for="opt in wordSourceFilterOptions"
          :key="opt.id"
          class="fav-source-pill"
          :class="[`is-${opt.id}`, { on: wordSourceFilter === opt.id }]"
          :aria-pressed="wordSourceFilter === opt.id"
          @click="wordSourceFilter = opt.id"
        >
          <text class="fav-source-label">{{ opt.label }}</text>
          <text class="fav-source-count serif">{{ opt.count }}</text>
        </button>
      </view>

      <view v-if="activeWordEntries.length > 0" class="fav-list">
        <view
          v-for="item in activeWordEntries"
          :key="`${activeTab}-${item.word.id}`"
          class="fav-card glass-card"
          :class="[`is-temp-${item.temp.level}`, { 'is-known': item.known }]"
        >
          <view v-if="item.temp.level === 'burning' || item.temp.level === 'frozen'" class="fav-temp-rail" aria-hidden="true" />

          <view class="fav-card-head">
            <view class="fav-word-meta">
              <view class="fav-word-line">
                <text class="fav-word serif">{{ item.word.word }}</text>
                <text v-if="item.word.phonetic" class="fav-phonetic serif">{{ item.word.phonetic }}</text>
                <text v-if="item.known" class="fav-known-pill">已会</text>
              </view>
              <view class="fav-badges">
                <button
                  v-if="isCustomWord(item.word)"
                  class="fav-loc-badge is-clickable"
                  :class="wordTierClass(item.word)"
                  :aria-label="`当前分类：${formatLoc(item.word)}，点击切换扩展词或超纲词`"
                  @click.stop="toggleCustomTier(item.word)"
                >
                  <text>{{ formatLoc(item.word) }}</text>
                  <text class="fav-tier-swap-hint">⇄</text>
                </button>
                <text v-else class="fav-loc-badge">{{ formatLoc(item.word) }}</text>
                <text
                  class="fav-temp-badge"
                  :style="{
                    color: item.tempMeta.color,
                    background: item.tempMeta.bg,
                    borderColor: item.tempMeta.border
                  }"
                >
                  {{ item.temp.icon }} {{ item.temp.shortText }}
                </text>
                <text v-if="item.rare" class="fav-rare-pill">熟词僻义</text>
              </view>
            </view>

            <view class="fav-head-acts">
              <button
                class="fav-icon-btn is-sound"
                :class="{ 'is-speaking': speakingKey === `w-${item.word.id}` }"
                :aria-label="`朗读 ${item.word.word}`"
                @click.stop="speakWord(item.word, `w-${item.word.id}`)"
              >
                <AppIcon name="volume" :size="18" />
              </button>
              <button
                class="fav-icon-btn is-star"
                :class="{ on: item.favorite }"
                :aria-label="item.favorite ? `取消收藏 ${item.word.word}` : `收藏 ${item.word.word}`"
                :aria-pressed="item.favorite"
                @click.stop="toggleFav(item.word)"
              >
                <svg
                  width="17"
                  height="17"
                  viewBox="0 0 24 24"
                  :fill="item.favorite ? 'currentColor' : 'none'"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                </svg>
              </button>
            </view>
          </view>

          <view class="fav-meaning">
            <text v-if="item.word.pos" class="fav-pos">{{ item.word.pos }}</text>
            <text class="fav-meaning-text">{{ item.word.meaning }}</text>
          </view>

          <view v-if="item.rare" class="fav-rare-strip">
            <text class="fav-rare-tag">高频僻义</text>
            <text class="fav-rare-text">
              熟义「{{ item.rare.common }}」→ 考研「{{ item.rare.highlight }}」· {{ item.rare.tip }}
            </text>
          </view>

          <view v-if="item.userNote" class="fav-user-note">
            <text class="fav-user-note-tag">我的笔记</text>
            <text class="fav-user-note-text">{{ item.userNote }}</text>
          </view>

          <view v-if="item.aiNote" class="fav-ai-box">
            <view class="fav-ai-head">
              <view class="fav-ai-meta">
                <text class="fav-ai-tag">✨ AI 助记</text>
                <text class="fav-ai-source">
                  {{ item.aiNote.source === 'cloud' ? '云端生成' : '本地生成' }} · {{ formatTime(item.aiNote.updatedAt) }}
                </text>
              </view>
              <button
                v-if="item.isLongNote"
                class="fav-ai-expand-btn"
                @click.stop="toggleExpand(`note-${item.word.id}`)"
              >
                <text>{{ isExpanded(`note-${item.word.id}`) ? '收起' : '展开全文' }}</text>
              </button>
            </view>

            <view class="fav-ai-lines" :class="{ 'is-clamped': item.isLongNote && !isExpanded(`note-${item.word.id}`) }">
              <view
                v-for="(line, lIdx) in item.parsedNote"
                :key="lIdx"
                class="fav-ai-line"
                :class="{ 'is-heading': line.isHeading, 'is-empty': line.isEmpty, 'is-code': line.isCode }"
              >
                <template v-for="(seg, sIdx) in line.segments" :key="sIdx">
                  <text v-if="seg.bold" class="fav-seg-bold">{{ seg.text }}</text>
                  <text v-else-if="seg.code" class="fav-seg-code">{{ seg.text }}</text>
                  <text v-else class="fav-seg-text">{{ seg.text }}</text>
                </template>
              </view>
            </view>

            <view class="fav-ai-acts">
              <button class="fav-mini-btn is-regen" @click.stop="openAiHelper(item.word, true)">
                <AppIcon name="reset" :size="12" />
                <text>重新生成</text>
              </button>
              <button class="fav-mini-btn is-copy" @click.stop="copyContent(item.aiNote.content, '已复制助记')">
                <text>复制</text>
              </button>
              <button class="fav-mini-btn is-del" @click.stop="confirmDeleteAiNote(item.word)">
                <AppIcon name="trash" :size="12" />
                <text>删除助记</text>
              </button>
            </view>
          </view>

          <view v-else class="fav-no-ai">
            <text class="fav-no-ai-hint">暂无 AI 助记，生成后将永久保存在此</text>
            <button class="fav-gen-btn" @click.stop="openAiHelper(item.word, false)">
              <AppIcon name="sparkles" :size="13" />
              <text>生成 AI 助记</text>
            </button>
          </view>

          <view class="fav-footer">
            <view class="fav-footer-left">
              <button
                class="fav-known-toggle"
                :class="{ on: item.known }"
                @click.stop="toggleKnown(item.word)"
              >
                <AppIcon name="check" :size="13" />
                <text>{{ item.known ? '已标记会背' : '标为已会' }}</text>
              </button>
              <button
                v-if="isCustomWord(item.word)"
                class="fav-tier-toggle-btn"
                :aria-label="`将 ${item.word.word} 切换为${item.word.tier === 'beyond' ? '扩展词' : '超纲词'}`"
                @click.stop="toggleCustomTier(item.word)"
              >
                <text>{{ item.word.tier === 'beyond' ? '切为扩展词' : '切为超纲词' }}</text>
              </button>
            </view>
            <button class="fav-jump-btn" @click.stop="jumpToWord(item.word)">
              <text>{{ isCustomWord(item.word) ? '查看扩展词' : '直达该课' }}</text>
              <svg
                width="13"
                height="13"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.1"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="M7 17 17 7" />
                <path d="M8 7h9v9" />
              </svg>
            </button>
          </view>
        </view>
      </view>

      <view v-else class="fav-empty glass-card">
        <view class="fav-empty-icon">
          <AppIcon :name="activeTab === 'words' ? 'book' : 'sparkles'" :size="38" />
        </view>
        <view class="fav-empty-title">
          {{ activeTab === 'words'
            ? (wordSourceFilter === 'all' ? '还没有收藏单词' : `当前分类下暂无收藏单词`)
            : '还没有保存的 AI 助记' }}
        </view>
        <view class="fav-empty-copy">
          {{ activeTab === 'words'
            ? (wordSourceFilter === 'all'
              ? '用上方全局搜索条即可秒搜全库单词并点亮收藏星标，也可以在学习页、错题页和 AI 助记弹窗顶栏一键收藏。'
              : '可以切回「全部」查看已收藏单词，或前往扩展生词库 / 词表收藏新词。')
            : '在任意单词点开「AI 助记」，生成完成后都会自动永久保存在这里，哪怕未标星也不怕关闭丢失。' }}
        </view>
        <view class="fav-empty-acts">
          <button
            v-if="activeTab === 'words' && wordSourceFilter !== 'all'"
            class="primary-button fav-empty-btn"
            @click="wordSourceFilter = 'all'"
          >查看全部收藏单词</button>
          <button v-else class="primary-button fav-empty-btn" @click="goWords">去「看单词」逛逛</button>
        </view>
      </view>
    </template>

    <!-- ③ AI 回复 -->
    <template v-else-if="activeTab === 'ai_replies'">
      <view v-if="aiReplyEntries.length > 0" class="fav-list">
        <view
          v-for="entry in aiReplyEntries"
          :key="entry.item.id"
          class="fav-card glass-card fav-reply-card"
        >
          <view class="fav-rich-head">
            <view class="fav-badges">
              <text class="fav-reply-badge">{{ entry.sourceLabel }}</text>
              <text v-if="entry.item.contextLabel" class="fav-ctx-badge">{{ entry.item.contextLabel }}</text>
              <text v-if="entry.item.model" class="fav-model-badge">{{ entry.item.model }}</text>
              <text class="fav-time-text">{{ formatTime(entry.item.favoritedAt) }}</text>
            </view>
            <button
              v-if="entry.isLong"
              class="fav-ai-expand-btn"
              @click.stop="toggleExpand(`reply-${entry.item.id}`)"
            >
              <text>{{ isExpanded(`reply-${entry.item.id}`) ? '收起' : '展开全文' }}</text>
            </button>
          </view>

          <view class="fav-ai-lines fav-rich-body" :class="{ 'is-clamped-rich': entry.isLong && !isExpanded(`reply-${entry.item.id}`) }">
            <view
              v-for="(line, lIdx) in entry.parsed"
              :key="lIdx"
              class="fav-ai-line"
              :class="{ 'is-heading': line.isHeading, 'is-empty': line.isEmpty, 'is-code': line.isCode }"
            >
              <template v-for="(seg, sIdx) in line.segments" :key="sIdx">
                <text v-if="seg.bold" class="fav-seg-bold">{{ seg.text }}</text>
                <text v-else-if="seg.code" class="fav-seg-code">{{ seg.text }}</text>
                <text v-else class="fav-seg-text">{{ seg.text }}</text>
              </template>
            </view>
          </view>

          <view class="fav-footer fav-rich-footer">
            <view class="fav-rich-acts">
              <button
                class="fav-mini-btn is-speak"
                :class="{ 'is-speaking': speakingKey === `r-${entry.item.id}` }"
                @click.stop="toggleSpeakZh(`r-${entry.item.id}`, entry.plainText)"
              >
                <AppIcon name="volume" :size="12" />
                <text>{{ speakingKey === `r-${entry.item.id}` ? '停止朗读' : '朗读' }}</text>
              </button>
              <button class="fav-mini-btn is-copy" @click.stop="copyContent(entry.item.content, '已复制全文')">
                <text>复制全文</text>
              </button>
            </view>
            <button class="fav-mini-btn is-del" @click.stop="removeAiReply(entry.item.id)">
              <AppIcon name="trash" :size="12" />
              <text>取消收藏</text>
            </button>
          </view>
        </view>
      </view>

      <view v-else class="fav-empty glass-card">
        <view class="fav-empty-icon"><AppIcon name="spark" :size="38" /></view>
        <view class="fav-empty-title">还没有收藏的 AI 回复</view>
        <view class="fav-empty-copy">
          在 AI 对话或悬浮球里看到精彩的辨析、例句拆解或解题思路，点击回复上的星标即可收藏到这里随时回听和复制。
        </view>
      </view>
    </template>

    <!-- ④ 小剧场 -->
    <template v-else-if="activeTab === 'stories'">
      <view v-if="storyEntries.length > 0" class="fav-list">
        <view
          v-for="entry in storyEntries"
          :key="entry.item.id"
          class="fav-card glass-card fav-story-card"
        >
          <view class="fav-rich-head">
            <view class="fav-badges">
              <text class="fav-story-badge">{{ entry.styleLabel }}</text>
              <text
                v-for="roleName in (entry.item.loreNames || [])"
                :key="`${entry.item.id}-role-${roleName}`"
                class="fav-story-role-tag"
              >🎭 {{ roleName }}</text>
              <text class="fav-loc-badge">{{ entry.item.words.length || entry.targetWords.length }} 词</text>
              <text class="fav-time-text">{{ formatTime(entry.item.favoritedAt) }}</text>
            </view>
            <button
              v-if="entry.isLong"
              class="fav-ai-expand-btn"
              @click.stop="toggleExpand(`story-${entry.item.id}`)"
            >
              <text>{{ isExpanded(`story-${entry.item.id}`) ? '收起' : '展开全文' }}</text>
            </button>
          </view>

          <!-- 零 v-html 高亮词分词：点击高亮词可展开词卡查义与点读 -->
          <view class="fav-story-body" :class="{ 'is-clamped-rich': entry.isLong && !isExpanded(`story-${entry.item.id}`) }">
            <template v-for="(seg, sIdx) in entry.segments" :key="sIdx">
              <text
                v-if="seg.word"
                class="fav-story-word-hit"
                :class="{ 'is-selected': activeStoryWordKey(entry.item.id) === seg.word.id }"
                @click.stop="selectStoryWord(entry.item.id, seg.word)"
              >{{ seg.text }}</text>
              <text v-else class="fav-story-plain">{{ seg.text }}</text>
            </template>
          </view>

          <!-- 词条快捷点击条 -->
          <view v-if="entry.targetWords.length > 0" class="fav-story-chips">
            <button
              v-for="w in entry.targetWords"
              :key="`${entry.item.id}-chip-${w.id}`"
              class="fav-story-chip"
              :class="{ 'is-selected': activeStoryWordKey(entry.item.id) === w.id }"
              @click.stop="selectStoryWord(entry.item.id, w)"
            >
              <text class="serif">{{ w.word }}</text>
            </button>
          </view>

          <!-- 点词查义 & 点读小卡 -->
          <view v-if="activeStoryWord(entry.item.id)" class="fav-word-popover">
            <view class="fav-popover-head">
              <view class="fav-popover-word-line">
                <text class="fav-popover-word serif">{{ activeStoryWord(entry.item.id)!.word }}</text>
                <text v-if="activeStoryWord(entry.item.id)!.phonetic" class="fav-popover-phonetic serif">
                  {{ activeStoryWord(entry.item.id)!.phonetic }}
                </text>
              </view>
              <view class="fav-popover-acts">
                <button
                  class="fav-icon-btn is-sm is-sound"
                  :class="{ 'is-speaking': speakingKey === `sw-${entry.item.id}-${activeStoryWord(entry.item.id)!.id}` }"
                  :aria-label="`朗读 ${activeStoryWord(entry.item.id)!.word}`"
                  @click.stop="speakWord(activeStoryWord(entry.item.id)!, `sw-${entry.item.id}-${activeStoryWord(entry.item.id)!.id}`)"
                >
                  <AppIcon name="volume" :size="15" />
                </button>
                <button
                  class="fav-icon-btn is-sm is-star"
                  :class="{ on: progress.isWordFavorite(activeStoryWord(entry.item.id)!.id) }"
                  :aria-label="`收藏 ${activeStoryWord(entry.item.id)!.word}`"
                  @click.stop="toggleFav(activeStoryWord(entry.item.id)!)"
                >
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    :fill="progress.isWordFavorite(activeStoryWord(entry.item.id)!.id) ? 'currentColor' : 'none'"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                  >
                    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                  </svg>
                </button>
                <button
                  class="fav-mini-btn is-regen"
                  @click.stop="openAiHelper(activeStoryWord(entry.item.id)!, false)"
                >
                  <AppIcon name="sparkles" :size="11" />
                  <text>助记</text>
                </button>
                <button class="fav-icon-btn is-sm" aria-label="收起词卡" @click.stop="clearStoryWord(entry.item.id)">
                  <AppIcon name="close" :size="14" />
                </button>
              </view>
            </view>
            <view class="fav-popover-meaning">
              <text v-if="activeStoryWord(entry.item.id)!.pos" class="fav-pos">{{ activeStoryWord(entry.item.id)!.pos }}</text>
              <text class="fav-meaning-text">{{ activeStoryWord(entry.item.id)!.meaning }}</text>
            </view>
          </view>

          <view class="fav-footer fav-rich-footer">
            <view class="fav-rich-acts">
              <button
                class="fav-mini-btn is-speak"
                :class="{ 'is-speaking': speakingKey === `s-${entry.item.id}` }"
                @click.stop="toggleSpeakZh(`s-${entry.item.id}`, entry.plainText)"
              >
                <AppIcon name="volume" :size="12" />
                <text>{{ speakingKey === `s-${entry.item.id}` ? '停止朗读' : '朗读全文' }}</text>
              </button>
              <button class="fav-mini-btn is-copy" @click.stop="copyContent(entry.plainText, '已复制小剧场')">
                <text>复制全文</text>
              </button>
            </view>
            <button class="fav-mini-btn is-del" @click.stop="removeStory(entry.item.id)">
              <AppIcon name="trash" :size="12" />
              <text>取消收藏</text>
            </button>
          </view>
        </view>
      </view>

      <view v-else class="fav-empty glass-card">
        <view class="fav-empty-icon"><AppIcon name="sparkles" :size="38" /></view>
        <view class="fav-empty-title">还没有收藏的小剧场</view>
        <view class="fav-empty-copy">
          在「串词小剧场」生成有趣故事后点击收藏，就能随时回来点击高亮词查义、听英文发音并朗读全文。
        </view>
      </view>
    </template>

    <!-- ⑤ 真题单题 -->
    <template v-else-if="activeTab === 'exam_questions'">
      <view v-if="examFavoriteList.length > 0" class="fav-list">
        <view
          v-for="item in examFavoriteList"
          :key="`${item.passageId}-${item.question.id}`"
          class="fav-card glass-card fav-exam-card"
        >
          <view class="fav-exam-head">
            <view class="fav-exam-title-wrap">
              <text class="fav-exam-title">{{ item.passageTitle }}</text>
              <view class="fav-badges">
                <text class="fav-exam-type">{{ questionTypeLabel(item.question.type) }}</text>
                <text class="fav-loc-badge">第 {{ item.question.index + 1 }} 题</text>
              </view>
            </view>
          </view>

          <view class="fav-exam-stem">{{ item.question.stem }}</view>

          <view class="fav-exam-options">
            <view
              v-for="(opt, oIdx) in item.question.options"
              :key="oIdx"
              class="fav-exam-option"
              :class="{ 'is-answer': oIdx === item.question.answer }"
            >
              <text class="fav-exam-letter">{{ OPTION_LETTERS[oIdx] }}</text>
              <text class="fav-exam-opt-text">{{ opt }}</text>
              <text v-if="oIdx === item.question.answer" class="fav-exam-ans-tag">正确答案</text>
            </view>
          </view>

          <view v-if="item.evidenceParagraphText" class="fav-exam-evidence">
            <text class="fav-exam-sub-label">证据段（第 {{ item.question.evidenceParagraph + 1 }} 段）</text>
            <text class="fav-exam-evidence-text">{{ item.evidenceParagraphText }}</text>
          </view>

          <view v-if="item.question.explanation" class="fav-exam-explain">
            <view class="fav-ai-head">
              <text class="fav-exam-sub-label is-explain">解析</text>
              <button
                v-if="item.question.explanation.length > 140"
                class="fav-ai-expand-btn"
                @click.stop="toggleExpand(`ex-${item.passageId}-${item.question.id}`)"
              >
                <text>{{ isExpanded(`ex-${item.passageId}-${item.question.id}`) ? '收起' : '展开全文' }}</text>
              </button>
            </view>
            <text
              class="fav-exam-explain-text"
              :class="{ 'is-clamped': item.question.explanation.length > 140 && !isExpanded(`ex-${item.passageId}-${item.question.id}`) }"
            >{{ item.question.explanation }}</text>
          </view>

          <view class="fav-footer">
            <button class="fav-mini-btn is-del" @click.stop="removeExamFavorite(item.passageId, item.question.id)">
              <AppIcon name="trash" :size="12" />
              <text>取消收藏</text>
            </button>
            <button class="fav-jump-btn" @click.stop="jumpToExamPassage(item.passageId)">
              <text>去原文章查看</text>
              <svg
                width="13"
                height="13"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.1"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="M7 17 17 7" />
                <path d="M8 7h9v9" />
              </svg>
            </button>
          </view>
        </view>
      </view>

      <view v-else class="fav-empty glass-card">
        <view class="fav-empty-icon"><AppIcon name="quiz" :size="38" /></view>
        <view class="fav-empty-title">还没有收藏真题单题</view>
        <view class="fav-empty-copy">
          在「真题工坊」刷题时，点击题干旁的星标即可把典型好题、干扰项陷阱题收藏到这里反复回看。
        </view>
        <view class="fav-empty-acts">
          <button class="primary-button fav-empty-btn" @click="goExamStudio">去「真题工坊」看看</button>
        </view>
      </view>
    </template>

    <!-- ⑥ 写译精批 -->
    <template v-else-if="activeTab === 'exam_reports'">
      <view v-if="examReportList.length > 0" class="fav-list">
        <view
          v-for="report in examReportList"
          :key="report.id"
          class="fav-card glass-card fav-report-card"
        >
          <view class="fav-rich-head">
            <view class="fav-badges">
              <text class="fav-report-badge">{{ reportTypeLabel(report) }}</text>
              <text class="fav-report-score serif">{{ report.score }} / {{ report.maxScore }} 分</text>
              <text class="fav-loc-badge">{{ report.bandLabel }}</text>
              <text class="fav-time-text">{{ formatTime(report.favoritedAt) }}</text>
            </view>
          </view>

          <view class="fav-exam-title">{{ report.title }}</view>

          <view v-if="report.overallComment" class="fav-report-comment">
            <text class="fav-report-sub-tag">精批总评</text>
            <text class="fav-report-comment-text">{{ report.overallComment }}</text>
          </view>

          <view v-if="report.highlightSentences && report.highlightSentences.length > 0" class="fav-report-highlights">
            <text class="fav-report-sub-tag">⭐ 收藏高分范句</text>
            <view
              v-for="(sent, sIdx) in report.highlightSentences"
              :key="`hs-${report.id}-${sIdx}`"
              class="fav-report-sent"
            >
              <text class="serif">{{ sent }}</text>
            </view>
          </view>

          <view v-if="report.referenceModel" class="fav-report-model">
            <view class="fav-ai-head">
              <text class="fav-report-sub-tag">
                {{ report.examType === 'translation' ? '参考译文' : '高分范文' }}
              </text>
              <button
                v-if="report.referenceModel.length > 220"
                class="fav-ai-expand-btn"
                @click.stop="toggleExpand(`rep-${report.id}`)"
              >
                <text>{{ isExpanded(`rep-${report.id}`) ? '收起' : '展开全文' }}</text>
              </button>
            </view>
            <text
              class="fav-report-model-text serif"
              :class="{ 'is-clamped-rich': report.referenceModel.length > 220 && !isExpanded(`rep-${report.id}`) }"
            >{{ report.referenceModel }}</text>
          </view>

          <view v-if="report.vocabUpgrades && report.vocabUpgrades.length > 0" class="fav-report-upgrades">
            <text class="fav-report-sub-tag">✨ 已学词库升级词条</text>
            <view class="fav-upgrade-list">
              <view
                v-for="(up, uIdx) in report.vocabUpgrades"
                :key="`up-${report.id}-${uIdx}`"
                class="fav-upgrade-row"
              >
                <view class="fav-upgrade-pair">
                  <text class="fav-upgrade-old">{{ up.original }}</text>
                  <text class="fav-upgrade-arrow">→</text>
                  <text class="fav-upgrade-new serif">{{ up.upgraded }}</text>
                  <text v-if="up.unit && up.lesson" class="fav-loc-badge">U{{ up.unit }} · L{{ up.lesson }}</text>
                </view>
                <text v-if="up.meaning" class="fav-upgrade-meta">{{ up.meaning }}</text>
                <text v-if="up.example" class="fav-upgrade-ex serif">{{ up.example }}</text>
              </view>
            </view>
          </view>

          <view class="fav-footer fav-rich-footer">
            <view class="fav-rich-acts">
              <button
                v-if="report.referenceModel"
                class="fav-mini-btn is-speak"
                :class="{ 'is-speaking': speakingKey === `rep-${report.id}` }"
                @click.stop="toggleSpeakReport(report)"
              >
                <AppIcon name="volume" :size="12" />
                <text>{{ speakingKey === `rep-${report.id}` ? '停止朗读' : (report.examType === 'writing' ? '朗读范文' : '朗读译文') }}</text>
              </button>
              <button
                v-if="report.referenceModel"
                class="fav-mini-btn is-copy"
                @click.stop="copyContent(report.referenceModel, '已复制参考范本')"
              >
                <text>复制</text>
              </button>
              <button
                v-if="hasOriginalPassage(report.passageId)"
                class="fav-jump-btn"
                @click.stop="jumpToExamPassage(report.passageId)"
              >
                <text>回原题</text>
              </button>
            </view>
            <button class="fav-mini-btn is-del" @click.stop="removeExamReport(report.id)">
              <AppIcon name="trash" :size="12" />
              <text>取消收藏</text>
            </button>
          </view>
        </view>
      </view>

      <view v-else class="fav-empty glass-card">
        <view class="fav-empty-icon"><AppIcon name="pen" :size="38" /></view>
        <view class="fav-empty-title">还没有收藏写译精批</view>
        <view class="fav-empty-copy">
          在「真题工坊」完成英译汉、小作文或图表大作文精批后，点击星标即可收藏整篇精批报告或单句高分范句，随时朗读与背诵。
        </view>
        <view class="fav-empty-acts">
          <button class="primary-button fav-empty-btn" @click="goExamStudio">去「真题工坊」练写译</button>
        </view>
      </view>
    </template>
    </template>

    <WordAiHelperModal
      v-if="aiModalOpen"
      :open="aiModalOpen"
      :word="aiModalWord"
      :regenerate-on-open="aiRegenerate"
      @close="closeAiHelper"
    />
  </view>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import GlobalWordSearch from '@/components/GlobalWordSearch.vue';
import WordAiHelperModal from '@/components/WordAiHelperModal.vue';
import WritingVaultView from '@/components/writing/WritingVaultView.vue';
import { useTTS } from '@/composables/useTTS';
import { getRareMeaning, type RareMeaningInfo } from '@/data/rareMeanings';
import { useAiContextStore } from '@/stores/aiContext';
import { useExamStore } from '@/stores/exam';
import { useProgressStore } from '@/stores/progress';
import { useSettingsStore } from '@/stores/settings';
import { useWritingVaultStore } from '@/stores/writingVault';
import { playTapFeedback } from '@/utils/feedback';
import type { FavoriteExamReportItem, ReadingQuestionType } from '@/utils/examStudio';
import {
  computeWordTemperature,
  MEMORY_TEMP_META,
  type MemoryTempInfo,
  type MemoryTempLevel
} from '@/utils/memoryTemp';
import type { WordItem } from '@/utils/quiz';
import type { FavoriteAiReplyItem, FavoriteStoryItem, WordAiNoteItem } from '@/utils/storage';
import {
  parseStorySegments,
  STORY_STYLE_OPTIONS,
  type StorySegment,
  type StoryStyle
} from '@/utils/storyTheater';
import {
  customWordTierLabel,
  findAnyWordByText,
  formatWordLocation,
  getWordById,
  isCustomWord
} from '@/utils/wordLookup';

export type FavoritesTab = 'words' | 'ai_notes' | 'ai_replies' | 'stories' | 'exam_questions' | 'exam_reports';

interface TextSegment {
  text: string;
  bold?: boolean;
  code?: boolean;
}

interface ParsedLine {
  isHeading: boolean;
  isEmpty: boolean;
  isCode: boolean;
  segments: TextSegment[];
}

interface FavoriteCardEntry {
  word: WordItem;
  favorite: boolean;
  known: boolean;
  temp: MemoryTempInfo;
  tempMeta: (typeof MEMORY_TEMP_META)[MemoryTempLevel];
  rare: RareMeaningInfo | null;
  userNote: string;
  aiNote: WordAiNoteItem | null;
  parsedNote: ParsedLine[];
  isLongNote: boolean;
}

interface AiReplyCardEntry {
  item: FavoriteAiReplyItem;
  sourceLabel: string;
  parsed: ParsedLine[];
  plainText: string;
  isLong: boolean;
}

interface StoryCardEntry {
  item: FavoriteStoryItem;
  styleLabel: string;
  targetWords: WordItem[];
  segments: StorySegment[];
  plainText: string;
  isLong: boolean;
}

const props = withDefaults(defineProps<{
  embedded?: boolean;
  initialTab?: string;
}>(), {
  embedded: false,
  initialTab: 'words'
});

const LONG_NOTE_CHARS = 160;
const LONG_NOTE_LINES = 5;
const LONG_RICH_CHARS = 220;
const LONG_RICH_LINES = 6;
const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
const QUESTION_TYPE_LABELS: Partial<Record<ReadingQuestionType, string>> = {
  detail: '细节题',
  vocab: '词义题',
  inference: '推理题',
  attitude: '态度题',
  main_idea: '主旨题',
  cloze_vocab: '完形词义',
  cloze_logic: '完形逻辑',
  cloze_collocation: '固定搭配',
  new_headings: '小标题匹配',
  new_matching: '多项对应'
};
const STYLE_LABEL_MAP = STORY_STYLE_OPTIONS.reduce<Record<StoryStyle, string>>((acc, opt) => {
  acc[opt.value] = opt.label;
  return acc;
}, {} as Record<StoryStyle, string>);

const progress = useProgressStore();
const exam = useExamStore();
const settings = useSettingsStore();
const writingVault = useWritingVaultStore();
const aiContext = useAiContextStore();
const tts = useTTS();
if (!progress.loaded) progress.init();
if (!exam.loaded) exam.init();
if (!writingVault.loaded) writingVault.init();

type VaultMode = 'vocab' | 'writing';
const vaultMode = ref<VaultMode>(props.initialTab === 'writing_vault' ? 'writing' : 'vocab');

function switchVaultMode(mode: VaultMode) {
  if (vaultMode.value === mode) return;
  vaultMode.value = mode;
  if (settings.haptic) void playTapFeedback();
  if (mode === 'writing' && !writingVault.loaded) {
    writingVault.init();
  }
}

const vaultHeaderSubtitle = computed(() =>
  vaultMode.value === 'writing'
    ? `纯血英语二写作（10+15分） · ${writingVault.totalItemCount} 条语料与骨架`
    : headerSubtitle.value
);

function normalizeTab(raw?: string): FavoritesTab {
  if (raw === 'ai_notes') return 'ai_notes';
  if (raw === 'ai_replies' || raw === 'replies') return 'ai_replies';
  if (raw === 'stories' || raw === 'story') return 'stories';
  if (raw === 'exam_questions' || raw === 'exam') return 'exam_questions';
  if (raw === 'exam_reports' || raw === 'reports' || raw === 'writing') return 'exam_reports';
  return 'words';
}

type WordSourceFilter = 'all' | 'core' | 'extended' | 'beyond';
const activeTab = ref<FavoritesTab>(normalizeTab(props.initialTab));
const wordSourceFilter = ref<WordSourceFilter>('all');
const expandedKeys = ref<Set<string>>(new Set());
const speakingKey = ref<string | null>(null);
const selectedStoryWords = ref<Record<string, WordItem>>({});
const aiModalOpen = ref(false);
const aiModalWord = ref<WordItem | null>(null);
const aiRegenerate = ref(false);

watch(() => props.initialTab, (val) => {
  if (val === 'writing_vault') {
    vaultMode.value = 'writing';
  } else if (val) {
    vaultMode.value = 'vocab';
    activeTab.value = normalizeTab(val);
  }
});

/** 安全纯数组分段解析（严禁 v-html / innerHTML） */
function parseRichLines(raw: string): ParsedLine[] {
  const text = String(raw || '');
  if (!text) return [];
  const lines = text.split(/\r?\n/);
  const result: ParsedLine[] = [];
  let inFence = false;
  for (const line of lines) {
    const trimmed = line.trim();
    if (/^```/.test(trimmed)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) {
      result.push({ isHeading: false, isEmpty: false, isCode: true, segments: [{ text: line, code: true }] });
      continue;
    }
    if (!trimmed) {
      if (result.length > 0 && !result[result.length - 1].isEmpty) {
        result.push({ isHeading: false, isEmpty: true, isCode: false, segments: [] });
      }
      continue;
    }
    const isHeading = /^(?:#{1,4}\s+|[①②③④⑤]\s*)/.test(trimmed);
    const cleaned = trimmed.replace(/^#{1,4}\s+/, '').replace(/^[-*]\s+/, '• ');
    const segments: TextSegment[] = [];
    const tokenRe = /(\*\*[^*]+\*\*|`[^`]+`)/g;
    let cursor = 0;
    for (const m of cleaned.matchAll(tokenRe)) {
      const start = m.index ?? 0;
      if (start > cursor) {
        segments.push({ text: cleaned.slice(cursor, start) });
      }
      const token = m[0];
      if (token.startsWith('**') && token.endsWith('**')) {
        segments.push({ text: token.slice(2, -2), bold: true });
      } else if (token.startsWith('`') && token.endsWith('`')) {
        segments.push({ text: token.slice(1, -1), code: true });
      }
      cursor = start + token.length;
    }
    if (cursor < cleaned.length) {
      segments.push({ text: cleaned.slice(cursor) });
    }
    if (segments.length === 0) {
      segments.push({ text: cleaned });
    }
    result.push({ isHeading, isEmpty: false, isCode: false, segments });
  }
  while (result.length > 0 && result[result.length - 1].isEmpty) {
    result.pop();
  }
  return result;
}

function stripMarkdownForSpeech(raw: string): string {
  return String(raw || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^#{1,4}\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildWordEntry(word: WordItem, now: number, presetAiNote?: WordAiNoteItem | null): FavoriteCardEntry {
  const key = String(word.id);
  const temp = computeWordTemperature(word.id, progress.progress[key], {
    wrongCount: progress.wrongCountOf(word.id),
    now
  });
  const aiNote = presetAiNote !== undefined ? presetAiNote : progress.getWordAiNote(word.id);
  const parsedNote = aiNote ? parseRichLines(aiNote.content) : [];
  const isLongNote = aiNote
    ? aiNote.content.length > LONG_NOTE_CHARS || parsedNote.length > LONG_NOTE_LINES
    : false;
  return {
    word,
    favorite: progress.isWordFavorite(word.id),
    known: progress.isWordKnown(word.id),
    temp,
    tempMeta: MEMORY_TEMP_META[temp.level],
    rare: getRareMeaning(word.word),
    userNote: progress.getWordNote(word.id),
    aiNote,
    parsedNote,
    isLongNote
  };
}

const favoriteEntries = computed<FavoriteCardEntry[]>(() => {
  const now = Date.now();
  return progress.favoriteWords.map((word) => buildWordEntry(word, now));
});

const aiNoteEntries = computed<FavoriteCardEntry[]>(() => {
  const now = Date.now();
  return progress.aiNoteWords.map(({ word, note }) => buildWordEntry(word, now, note));
});

const wordSourceFilterOptions = computed<Array<{ id: WordSourceFilter; label: string; count: number }>>(() => {
  let core = 0;
  let extended = 0;
  let beyond = 0;
  for (const entry of favoriteEntries.value) {
    if (!isCustomWord(entry.word)) {
      core += 1;
    } else if (entry.word.tier === 'beyond') {
      beyond += 1;
    } else {
      extended += 1;
    }
  }
  return [
    { id: 'all', label: '全部', count: favoriteEntries.value.length },
    { id: 'core', label: '2192核心', count: core },
    { id: 'extended', label: '扩展词', count: extended },
    { id: 'beyond', label: '超纲词', count: beyond }
  ];
});

const filteredFavoriteEntries = computed<FavoriteCardEntry[]>(() => {
  if (wordSourceFilter.value === 'all') return favoriteEntries.value;
  if (wordSourceFilter.value === 'core') {
    return favoriteEntries.value.filter((entry) => !isCustomWord(entry.word));
  }
  if (wordSourceFilter.value === 'beyond') {
    return favoriteEntries.value.filter((entry) => isCustomWord(entry.word) && entry.word.tier === 'beyond');
  }
  return favoriteEntries.value.filter((entry) => isCustomWord(entry.word) && entry.word.tier !== 'beyond');
});

const activeWordEntries = computed<FavoriteCardEntry[]>(() =>
  activeTab.value === 'words' ? filteredFavoriteEntries.value : aiNoteEntries.value
);

const aiReplyEntries = computed<AiReplyCardEntry[]>(() =>
  progress.favoriteAiReplies.map((item) => {
    const parsed = parseRichLines(item.content);
    const plainText = stripMarkdownForSpeech(item.content);
    return {
      item,
      sourceLabel: item.source === 'orb' ? '悬浮球对话' : 'AI 回复',
      parsed,
      plainText,
      isLong: item.content.length > LONG_RICH_CHARS || parsed.length > LONG_RICH_LINES
    };
  })
);

function resolveStoryWords(story: FavoriteStoryItem): WordItem[] {
  const list: WordItem[] = [];
  const seen = new Set<number>();
  for (const id of story.wordIds || []) {
    const w = getWordById(id);
    if (w && !seen.has(w.id)) {
      seen.add(w.id);
      list.push(w);
    }
  }
  for (const rawWord of story.words || []) {
    const w = findAnyWordByText(String(rawWord || ''));
    if (w && !seen.has(w.id)) {
      seen.add(w.id);
      list.push(w);
    }
  }
  return list;
}

const storyEntries = computed<StoryCardEntry[]>(() =>
  progress.favoriteStories.map((item) => {
    const targetWords = resolveStoryWords(item);
    const segments = parseStorySegments(item.content, targetWords);
    const plainText = stripMarkdownForSpeech(item.content);
    return {
      item,
      styleLabel: STYLE_LABEL_MAP[item.style] || '串词小剧场',
      targetWords,
      segments,
      plainText,
      isLong: plainText.length > LONG_RICH_CHARS
    };
  })
);

const examFavoriteList = computed(() => exam.favoriteQuestions);
const examReportList = computed<FavoriteExamReportItem[]>(() => exam.favoriteExamReports);

const tabItems = computed<Array<{ id: FavoritesTab; label: string; count: number }>>(() => [
  { id: 'words', label: '收藏单词', count: favoriteEntries.value.length },
  { id: 'ai_notes', label: 'AI 助记', count: aiNoteEntries.value.length },
  { id: 'ai_replies', label: 'AI 回复', count: aiReplyEntries.value.length },
  { id: 'stories', label: '小剧场', count: storyEntries.value.length },
  { id: 'exam_questions', label: '真题单题', count: examFavoriteList.value.length },
  { id: 'exam_reports', label: '写译精批', count: examReportList.value.length }
]);

const totalSavedCount = computed(() =>
  favoriteEntries.value.length
  + aiNoteEntries.value.length
  + aiReplyEntries.value.length
  + storyEntries.value.length
  + examFavoriteList.value.length
  + examReportList.value.length
);

const headerSubtitle = computed(() =>
  `共 ${totalSavedCount.value} 项 · 单词 ${favoriteEntries.value.length} · 助记 ${aiNoteEntries.value.length} · 写译 ${examReportList.value.length}`
);

function formatLoc(word: WordItem): string {
  return formatWordLocation(word);
}

function wordTierClass(word: WordItem): string {
  if (!isCustomWord(word)) return '';
  return word.tier === 'beyond' ? 'is-tier-beyond' : 'is-tier-extended';
}

function toggleCustomTier(word: WordItem) {
  if (!isCustomWord(word)) return;
  const nextTier = word.tier === 'beyond' ? 'extended' : 'beyond';
  if (progress.setCustomWordTier(word.id, nextTier)) {
    uni.showToast({
      title: `已切换为「${customWordTierLabel(nextTier)}」`,
      icon: 'none',
      duration: 1200
    });
  }
}

function formatTime(ts: number): string {
  if (!ts || !Number.isFinite(ts)) return '已保存';
  const d = new Date(ts);
  const month = d.getMonth() + 1;
  const day = d.getDate();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${month}/${day} ${hh}:${mm}`;
}

function questionTypeLabel(type: ReadingQuestionType): string {
  return QUESTION_TYPE_LABELS[type] || '阅读题';
}

function isExpanded(key: string): boolean {
  return expandedKeys.value.has(key);
}

function toggleExpand(key: string) {
  const next = new Set(expandedKeys.value);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  expandedKeys.value = next;
}

function speakWord(word: WordItem, key: string) {
  speakingKey.value = key;
  tts
    .speak(word.word, { lang: 'en' })
    .catch(() => undefined)
    .finally(() => {
      if (speakingKey.value === key) speakingKey.value = null;
    });
}

function toggleSpeakZh(key: string, text: string) {
  if (speakingKey.value === key) {
    tts.stop();
    speakingKey.value = null;
    return;
  }
  const clean = text.trim();
  if (!clean) return;
  speakingKey.value = key;
  tts
    .speak(clean, { lang: 'zh' })
    .catch(() => undefined)
    .finally(() => {
      if (speakingKey.value === key) speakingKey.value = null;
    });
}

function copyContent(text: string, toastTitle = '已复制') {
  const value = String(text || '').trim();
  if (!value) return;
  if (typeof uni !== 'undefined' && typeof uni.setClipboardData === 'function') {
    uni.setClipboardData({
      data: value,
      success: () => {
        uni.showToast({ title: toastTitle, icon: 'none', duration: 1100 });
      },
      fail: () => {
        uni.showToast({ title: '复制失败', icon: 'none', duration: 1100 });
      }
    });
    return;
  }
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(value)
      .then(() => uni.showToast({ title: toastTitle, icon: 'none', duration: 1100 }))
      .catch(() => uni.showToast({ title: '复制失败', icon: 'none', duration: 1100 }));
  }
}

function selectStoryWord(storyId: string, word: WordItem) {
  const prev = selectedStoryWords.value[storyId];
  if (prev && prev.id === word.id) {
    clearStoryWord(storyId);
    return;
  }
  selectedStoryWords.value = { ...selectedStoryWords.value, [storyId]: word };
  speakWord(word, `sw-${storyId}-${word.id}`);
}

function clearStoryWord(storyId: string) {
  const next = { ...selectedStoryWords.value };
  delete next[storyId];
  selectedStoryWords.value = next;
}

function activeStoryWord(storyId: string): WordItem | null {
  return selectedStoryWords.value[storyId] || null;
}

function activeStoryWordKey(storyId: string): number | null {
  return selectedStoryWords.value[storyId]?.id ?? null;
}

function toggleFav(word: WordItem) {
  const next = progress.toggleWordFavorite(word.id);
  uni.showToast({
    title: next ? '已收藏单词' : '已取消收藏',
    icon: 'none',
    duration: 1100
  });
}

function toggleKnown(word: WordItem) {
  const next = progress.toggleWordKnown(word.id);
  uni.showToast({
    title: next ? '已标记为会背' : '已恢复待学习',
    icon: 'none',
    duration: 1100
  });
}

function openAiHelper(word: WordItem, regenerate: boolean) {
  aiModalWord.value = word;
  aiRegenerate.value = regenerate;
  aiModalOpen.value = true;
}

function closeAiHelper() {
  aiModalOpen.value = false;
  aiRegenerate.value = false;
}

function confirmDeleteAiNote(word: WordItem) {
  uni.showModal({
    title: `删除「${word.word}」的 AI 助记？`,
    content: '删除后不影响收藏状态与背诵进度，之后可随时重新生成。',
    success: (res) => {
      if (res.confirm) {
        progress.deleteWordAiNote(word.id);
        uni.showToast({ title: '已删除助记', icon: 'none', duration: 1100 });
      }
    }
  });
}

function removeAiReply(id: string) {
  if (speakingKey.value === `r-${id}`) {
    tts.stop();
    speakingKey.value = null;
  }
  progress.removeFavoriteAiReply(id);
  uni.showToast({ title: '已取消收藏', icon: 'none', duration: 1100 });
}

function removeStory(id: string) {
  if (speakingKey.value === `s-${id}`) {
    tts.stop();
    speakingKey.value = null;
  }
  clearStoryWord(id);
  progress.removeFavoriteStory(id);
  uni.showToast({ title: '已取消收藏', icon: 'none', duration: 1100 });
}

function removeExamFavorite(passageId: string, questionId: string) {
  exam.toggleQuestionFavorite(passageId, questionId);
  uni.showToast({ title: '已取消收藏', icon: 'none', duration: 1100 });
}

function reportTypeLabel(item: FavoriteExamReportItem): string {
  if (item.examType === 'translation') return '英译汉';
  return item.writingPart === 'small' ? '小作文' : '大作文';
}

function hasOriginalPassage(passageId: string): boolean {
  return exam.archive.some((p) => p.id === passageId);
}

function toggleSpeakReport(item: FavoriteExamReportItem) {
  const key = `rep-${item.id}`;
  if (speakingKey.value === key) {
    tts.stop();
    speakingKey.value = null;
    return;
  }
  const text = (item.referenceModel || '').trim();
  if (!text) return;
  speakingKey.value = key;
  const lang = item.examType === 'writing' ? 'en' : 'zh';
  tts
    .speak(text, { lang })
    .catch(() => undefined)
    .finally(() => {
      if (speakingKey.value === key) speakingKey.value = null;
    });
}

function removeExamReport(id: string) {
  if (speakingKey.value === `rep-${id}`) {
    tts.stop();
    speakingKey.value = null;
  }
  exam.removeFavoriteExamReport(id);
  uni.showToast({ title: '已取消收藏', icon: 'none', duration: 1100 });
}

function startFavoriteStudy() {
  if (progress.favoriteWords.length === 0) {
    uni.showToast({
      title: '请先收藏单词再开始专练',
      icon: 'none',
      duration: 1500
    });
    return;
  }
  uni.navigateTo({ url: '/pages/study/study?mode=favorites' });
}

function jumpToWord(word: WordItem) {
  if (isCustomWord(word)) {
    uni.navigateTo({
      url: `/pages/words/words?tab=custom&word=${encodeURIComponent(word.word)}`
    });
    return;
  }
  const unit = word.unit || Math.ceil((word.lesson || 1) / 4);
  const lesson = word.lesson || 1;
  uni.navigateTo({
    url: `/pages/words/words?unit=${unit}&lesson=${lesson}&word=${encodeURIComponent(word.word)}`
  });
}

function jumpToExamPassage(passageId: string) {
  uni.navigateTo({
    url: `/pages/exam/exam?tab=archive&id=${encodeURIComponent(passageId)}`
  });
}

function goWords() {
  uni.navigateTo({ url: '/pages/words/words' });
}

function goExamStudio() {
  uni.navigateTo({ url: '/pages/exam/exam' });
}

function goBack() {
  const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];
  if (pages.length > 1) {
    uni.navigateBack({ delta: 1 });
  } else {
    uni.reLaunch({ url: '/pages/index/index' });
  }
}

function syncAiContext() {
  if (props.embedded) return;
  const activeLabel = tabItems.value.find((t) => t.id === activeTab.value)?.label || '收藏单词';
  aiContext.setContext({
    page: 'other',
    label: `正在浏览：收藏夹 · ${activeLabel}`,
    word: null,
    extraHint: `单词 ${favoriteEntries.value.length} · 助记 ${aiNoteEntries.value.length} · 回复 ${aiReplyEntries.value.length} · 小剧场 ${storyEntries.value.length} · 单题 ${examFavoriteList.value.length} · 写译 ${examReportList.value.length}`
  });
}

watch(
  [activeTab, totalSavedCount],
  () => syncAiContext()
);

onMounted(() => {
  syncAiContext();
});

onBeforeUnmount(() => {
  if (speakingKey.value) {
    speakingKey.value = null;
    tts.stop();
  }
  if (!props.embedded) {
    aiContext.clearContext('other');
  }
});
</script>

<style scoped>
.favorites-panel {
  width: 100%;
}

.fav-top-bar {
  display: flex;
  align-items: center;
  gap: 16rpx;
}

.fav-heading {
  flex: 1;
  min-width: 0;
}

.fav-study-btn {
  flex: 0 0 auto;
  height: 62rpx;
  margin: 0;
  padding: 0 22rpx;
  border-radius: 999rpx;
  border: 0;
  background: var(--accent-gradient);
  color: var(--accent-contrast);
  box-shadow: 4rpx 8rpx 20rpx var(--glow), inset 0 1rpx 0 rgba(255, 255, 255, 0.28);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 120ms ease, opacity 120ms ease;
  -webkit-tap-highlight-color: transparent;
}
.fav-study-btn::after { border: 0; }
.fav-study-btn:active { transform: scale(0.95); }
.fav-study-btn.is-empty {
  opacity: 0.55;
  box-shadow: none;
}
.fav-study-btn-text {
  font-size: 22rpx;
  font-weight: 740;
  line-height: 1;
}

.fav-search-wrap {
  margin-bottom: 18rpx;
}

/* 顶部双胶囊主切换（对齐设置页 .settings-seg 星璃胶囊风格） */
.vault-seg {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6rpx;
  margin-bottom: 20rpx;
  padding: 6rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--glass-edge);
  background: var(--surface);
  box-shadow: 0 8rpx 20rpx -12rpx var(--shadow-dark), inset 0 1rpx 0 var(--glass-sheen);
}
.vault-seg-btn {
  margin: 0;
  height: 62rpx;
  padding: 0 18rpx;
  border: 0;
  border-radius: 999rpx;
  background: transparent;
  color: var(--text-secondary);
  font-size: 24rpx;
  font-weight: 730;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8rpx;
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), color 160ms ease, background 160ms ease;
}
.vault-seg-btn::after { border: 0; }
.vault-seg-btn:active { transform: scale(.96); }
.vault-seg-btn.is-active {
  background: var(--accent-gradient);
  color: var(--accent-contrast);
  box-shadow: 0 6rpx 16rpx var(--glow), inset 0 1rpx 0 rgba(255, 255, 255, .28);
}
.vault-seg-due {
  min-width: 32rpx;
  height: 32rpx;
  line-height: 32rpx;
  padding: 0 9rpx;
  border-radius: 999rpx;
  background: rgba(245, 158, 11, 0.22);
  color: #b45309;
  font-size: 18rpx;
  font-weight: 780;
  text-align: center;
}
.vault-seg-btn.is-active .vault-seg-due {
  background: rgba(255, 255, 255, 0.26);
  color: var(--accent-contrast);
}

/* 5 类型横滑筛选胶囊 */
.fav-tabs {
  display: flex;
  align-items: center;
  gap: 8rpx;
  margin-bottom: 22rpx;
  padding: 6rpx;
  border-radius: 26rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  overflow-x: auto;
  scrollbar-width: none;
  -webkit-overflow-scrolling: touch;
}
.fav-tabs::-webkit-scrollbar { display: none; }
.fav-tab {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8rpx;
  height: 66rpx;
  margin: 0;
  padding: 0 18rpx;
  border-radius: 20rpx;
  border: 1rpx solid transparent;
  background: transparent;
  color: var(--text-secondary);
  white-space: nowrap;
  transition: transform 120ms ease, opacity 120ms ease;
  -webkit-tap-highlight-color: transparent;
}
.fav-tab::after { border: 0; }
.fav-tab:active { transform: scale(0.96); }
.fav-tab.on {
  background: var(--surface-strong);
  border-color: rgba(var(--accent-rgb), 0.26);
  color: var(--text);
  box-shadow: 0 8rpx 20rpx -12rpx var(--shadow-dark), inset 0 1rpx 0 var(--glass-sheen);
}
.fav-tab-label {
  font-size: 22rpx;
  font-weight: 720;
}
.fav-tab-count {
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-ink);
  font-size: 19rpx;
  font-weight: 740;
  font-variant-numeric: tabular-nums;
}
.fav-tab.on .fav-tab-count {
  background: var(--accent-gradient);
  color: var(--accent-contrast);
}

/* 卡片列表 */
.fav-list {
  display: flex;
  flex-direction: column;
  gap: 16rpx;
  padding-bottom: 120rpx;
}
.favorites-panel.is-embedded .fav-list {
  padding-bottom: 36rpx;
}
/* 内嵌于首页横滑轨道时关闭 content-visibility 延迟绘制，避免滑切切入瞬间卡片闪空 */
.favorites-panel.is-embedded .fav-card {
  content-visibility: visible;
}

.fav-card {
  content-visibility: auto;
  contain-intrinsic-size: auto 320rpx;
  position: relative;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  gap: 14rpx;
  padding: 22rpx 22rpx 18rpx;
  border-radius: 26rpx;
  border: 1rpx solid var(--line);
}
.fav-card.is-temp-burning {
  border-color: rgba(249, 115, 22, 0.36);
  box-shadow: 0 14rpx 34rpx -22rpx rgba(249, 115, 22, 0.45), inset 0 1rpx 0 var(--glass-sheen);
}
.fav-card.is-temp-frozen {
  border-color: rgba(96, 165, 250, 0.42);
  box-shadow: 0 14rpx 34rpx -22rpx rgba(96, 165, 250, 0.48), inset 0 1rpx 0 var(--glass-sheen);
}
.fav-card.is-known {
  border-color: rgba(22, 136, 95, 0.30);
}

.fav-temp-rail {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 6rpx;
  pointer-events: none;
}
.fav-card.is-temp-burning .fav-temp-rail {
  background: linear-gradient(90deg, rgba(249, 115, 22, 0.92), rgba(251, 191, 36, 0.85), rgba(249, 115, 22, 0.25));
}
.fav-card.is-temp-frozen .fav-temp-rail {
  background: linear-gradient(90deg, rgba(96, 165, 250, 0.92), rgba(165, 243, 252, 0.85), rgba(96, 165, 250, 0.28));
}

.fav-card-head,
.fav-rich-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12rpx;
}
.fav-word-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 8rpx;
}
.fav-word-line {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 8rpx 12rpx;
}
.fav-word {
  color: var(--text);
  font-size: 38rpx;
  font-weight: 780;
  line-height: 1.15;
  word-break: break-word;
}
.fav-phonetic {
  color: var(--text-secondary);
  font-size: 22rpx;
}
.fav-known-pill {
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  background: rgba(22, 136, 95, 0.14);
  border: 1rpx solid rgba(22, 136, 95, 0.32);
  color: var(--success);
  font-size: 18rpx;
  font-weight: 720;
}

.fav-badges {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8rpx;
}
.fav-loc-badge,
.fav-ctx-badge,
.fav-model-badge {
  padding: 2rpx 12rpx;
  border-radius: 999rpx;
  border: 1rpx solid transparent;
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-ink);
  font-size: 19rpx;
  font-weight: 720;
  font-variant-numeric: tabular-nums;
}
.fav-loc-badge.is-clickable {
  display: inline-flex;
  align-items: center;
  gap: 5rpx;
  margin: 0;
  line-height: 1.35;
  transition: transform 120ms ease;
}
.fav-loc-badge.is-clickable::after { border: 0; }
.fav-loc-badge.is-clickable:active { transform: scale(0.94); }
.fav-tier-swap-hint {
  font-size: 17rpx;
  opacity: 0.78;
}
.fav-loc-badge.is-tier-extended {
  background: rgba(var(--accent-rgb), 0.14);
  border-color: rgba(var(--accent-rgb), 0.34);
  color: var(--accent-ink);
}
.fav-loc-badge.is-tier-beyond {
  background: rgba(217, 119, 6, 0.14);
  border-color: rgba(217, 119, 6, 0.36);
  color: #b45309;
}

.fav-source-filters {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8rpx;
  margin: -6rpx 0 18rpx;
}
.fav-source-pill {
  display: inline-flex;
  align-items: center;
  gap: 6rpx;
  height: 52rpx;
  margin: 0;
  padding: 0 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 20rpx;
  font-weight: 680;
  line-height: 1;
  transition: transform 120ms ease;
}
.fav-source-pill::after { border: 0; }
.fav-source-pill:active { transform: scale(0.95); }
.fav-source-pill.on {
  border-color: rgba(var(--accent-rgb), 0.36);
  background: rgba(var(--accent-rgb), 0.16);
  color: var(--accent-ink);
}
.fav-source-pill.is-extended.on {
  border-color: rgba(var(--accent-rgb), 0.44);
  background: rgba(var(--accent-rgb), 0.16);
  color: var(--accent-ink);
}
.fav-source-pill.is-beyond.on {
  border-color: rgba(217, 119, 6, 0.44);
  background: rgba(217, 119, 6, 0.16);
  color: #b45309;
}
.fav-source-count {
  font-size: 18rpx;
  font-weight: 740;
  opacity: 0.85;
  font-variant-numeric: tabular-nums;
}
.fav-footer-left {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8rpx;
}
.fav-tier-toggle-btn {
  display: inline-flex;
  align-items: center;
  margin: 0;
  padding: 8rpx 14rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 19rpx;
  font-weight: 680;
  line-height: 1.25;
  transition: transform 120ms ease;
}
.fav-tier-toggle-btn::after { border: 0; }
.fav-tier-toggle-btn:active { transform: scale(0.95); }
.fav-ctx-badge {
  background: rgba(127, 127, 150, 0.14);
  color: var(--text-secondary);
}
.fav-model-badge {
  background: rgba(16, 185, 129, 0.14);
  color: var(--success);
}
.fav-reply-badge {
  padding: 2rpx 12rpx;
  border-radius: 999rpx;
  background: rgba(var(--accent-rgb), 0.16);
  color: var(--accent-ink);
  font-size: 19rpx;
  font-weight: 740;
}
.fav-story-badge {
  padding: 2rpx 12rpx;
  border-radius: 999rpx;
  background: rgba(139, 92, 246, 0.16);
  color: #6d28d9;
  font-size: 19rpx;
  font-weight: 740;
}
.fav-story-role-tag {
  padding: 2rpx 12rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.30);
  background: rgba(var(--accent-rgb), 0.10);
  color: var(--accent-ink);
  font-size: 18rpx;
  font-weight: 680;
}
.fav-time-text {
  color: var(--text-secondary);
  font-size: 18rpx;
}
.fav-temp-badge {
  padding: 2rpx 12rpx;
  border-radius: 999rpx;
  border: 1rpx solid transparent;
  font-size: 19rpx;
  font-weight: 680;
  line-height: 1.35;
}
.fav-rare-pill {
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(217, 142, 20, 0.36);
  background: rgba(245, 179, 54, 0.14);
  color: #9e5d06;
  font-size: 18rpx;
  font-weight: 720;
}

.fav-head-acts {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 8rpx;
}
.fav-icon-btn {
  width: 56rpx;
  height: 56rpx;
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
  -webkit-tap-highlight-color: transparent;
}
.fav-icon-btn.is-sm {
  width: 44rpx;
  height: 44rpx;
  border-radius: 13rpx;
}
.fav-icon-btn::after { border: 0; }
.fav-icon-btn:active { transform: scale(0.9); }
.fav-icon-btn.is-sound {
  color: var(--accent-ink);
}
.fav-icon-btn.is-sound.is-speaking {
  background: var(--accent-gradient);
  border-color: transparent;
  color: var(--accent-contrast);
}
.fav-icon-btn.is-star.on {
  border-color: rgba(245, 158, 11, 0.48);
  background: rgba(245, 158, 11, 0.16);
  color: #d97706;
}

.fav-meaning {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 8rpx;
  font-size: 25rpx;
  line-height: 1.5;
}
.fav-pos {
  padding: 1rpx 8rpx;
  border-radius: 7rpx;
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
  font-size: 19rpx;
  font-weight: 700;
}
.fav-meaning-text {
  color: var(--text);
  word-break: break-word;
}

.fav-rare-strip {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 8rpx;
  padding: 10rpx 14rpx;
  border-radius: 15rpx;
  border: 1rpx solid rgba(183, 120, 34, 0.28);
  background: rgba(245, 179, 54, 0.10);
}
.fav-rare-tag {
  padding: 1rpx 8rpx;
  border-radius: 7rpx;
  background: rgba(183, 120, 34, 0.18);
  color: #9e5d06;
  font-size: 18rpx;
  font-weight: 740;
}
.fav-rare-text {
  flex: 1;
  min-width: 0;
  color: var(--text);
  font-size: 21rpx;
  line-height: 1.45;
}

.fav-user-note {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 8rpx;
  padding: 10rpx 14rpx;
  border-radius: 15rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.22);
  background: rgba(var(--accent-rgb), 0.08);
}
.fav-user-note-tag {
  padding: 1rpx 8rpx;
  border-radius: 6rpx;
  background: rgba(var(--accent-rgb), 0.16);
  color: var(--accent-ink);
  font-size: 18rpx;
  font-weight: 720;
}
.fav-user-note-text {
  flex: 1;
  min-width: 0;
  color: var(--text);
  font-size: 22rpx;
  line-height: 1.5;
  word-break: break-word;
}

/* AI 助记 & AI 回复纯分段排版 */
.fav-ai-box {
  padding: 16rpx;
  border-radius: 20rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  display: flex;
  flex-direction: column;
  gap: 10rpx;
}
.fav-ai-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10rpx;
}
.fav-ai-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8rpx;
}
.fav-ai-tag {
  padding: 2rpx 12rpx;
  border-radius: 999rpx;
  background: rgba(var(--accent-rgb), 0.15);
  color: var(--accent-ink);
  font-size: 19rpx;
  font-weight: 720;
}
.fav-ai-source {
  color: var(--text-secondary);
  font-size: 18rpx;
}
.fav-ai-expand-btn {
  flex: 0 0 auto;
  margin: 0;
  padding: 4rpx 12rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--accent-ink);
  font-size: 19rpx;
  font-weight: 680;
  line-height: 1.3;
}
.fav-ai-expand-btn::after { border: 0; }

.fav-ai-lines {
  display: flex;
  flex-direction: column;
  gap: 6rpx;
}
.fav-rich-body {
  padding: 14rpx 16rpx;
  border-radius: 18rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
}
.fav-ai-lines.is-clamped {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 4;
  overflow: hidden;
}
.fav-ai-lines.is-clamped-rich,
.fav-story-body.is-clamped-rich {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 6;
  overflow: hidden;
}
.fav-ai-line {
  color: var(--text);
  font-size: 23rpx;
  line-height: 1.65;
  word-break: break-word;
}
.fav-ai-line.is-heading {
  font-weight: 740;
  color: var(--text);
}
.fav-ai-line.is-code {
  padding: 4rpx 10rpx;
  border-radius: 8rpx;
  background: rgba(127, 127, 150, 0.12);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 20rpx;
}
.fav-ai-line.is-empty {
  height: 8rpx;
}
.fav-seg-bold {
  font-weight: 740;
  color: var(--accent-ink);
}
.fav-seg-code {
  padding: 0 6rpx;
  border-radius: 6rpx;
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-ink);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 21rpx;
}
.fav-seg-text {
  color: var(--text);
}

/* 小剧场正文与点词卡 */
.fav-story-body {
  padding: 16rpx;
  border-radius: 18rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text);
  font-size: 24rpx;
  line-height: 1.75;
  word-break: break-word;
  white-space: pre-wrap;
}
.fav-story-word-hit {
  padding: 1rpx 6rpx;
  margin: 0 2rpx;
  border-radius: 8rpx;
  background: rgba(139, 92, 246, 0.16);
  color: #6d28d9;
  font-weight: 740;
  cursor: pointer;
}
.fav-story-word-hit.is-selected {
  background: #7c3aed;
  color: #ffffff;
}
.fav-story-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8rpx;
}
.fav-story-chip {
  height: 44rpx;
  margin: 0;
  padding: 0 14rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(139, 92, 246, 0.30);
  background: rgba(139, 92, 246, 0.10);
  color: #6d28d9;
  font-size: 20rpx;
  font-weight: 680;
  line-height: 44rpx;
}
.fav-story-chip::after { border: 0; }
.fav-story-chip.is-selected {
  background: #7c3aed;
  border-color: #7c3aed;
  color: #ffffff;
}
.fav-word-popover {
  display: flex;
  flex-direction: column;
  gap: 8rpx;
  padding: 14rpx 16rpx;
  border-radius: 18rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.34);
  background: var(--surface-strong);
}
.fav-popover-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10rpx;
  flex-wrap: wrap;
}
.fav-popover-word-line {
  display: flex;
  align-items: baseline;
  gap: 8rpx;
  min-width: 0;
}
.fav-popover-word {
  color: var(--text);
  font-size: 28rpx;
  font-weight: 760;
}
.fav-popover-phonetic {
  color: var(--text-secondary);
  font-size: 20rpx;
}
.fav-popover-acts {
  display: inline-flex;
  align-items: center;
  gap: 6rpx;
}
.fav-popover-meaning {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 8rpx;
  font-size: 22rpx;
  line-height: 1.5;
}

/* 真题单题卡片 */
.fav-exam-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10rpx;
}
.fav-exam-title-wrap {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 8rpx;
}
.fav-exam-title {
  color: var(--text);
  font-size: 26rpx;
  font-weight: 750;
  line-height: 1.38;
  word-break: break-word;
}
.fav-exam-type {
  padding: 2rpx 12rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(79, 70, 229, 0.28);
  background: rgba(79, 70, 229, 0.12);
  color: #4338ca;
  font-size: 18rpx;
  font-weight: 720;
}
.fav-exam-stem {
  color: var(--text);
  font-size: 24rpx;
  font-weight: 640;
  line-height: 1.52;
  word-break: break-word;
}
.fav-exam-options {
  display: flex;
  flex-direction: column;
  gap: 8rpx;
}
.fav-exam-option {
  display: flex;
  align-items: flex-start;
  gap: 10rpx;
  padding: 10rpx 12rpx;
  border-radius: 14rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  font-size: 21rpx;
  line-height: 1.48;
  color: var(--text-secondary);
}
.fav-exam-option.is-answer {
  border-color: rgba(22, 136, 95, 0.42);
  background: rgba(22, 136, 95, 0.10);
  color: var(--text);
}
.fav-exam-letter {
  flex: 0 0 auto;
  font-weight: 760;
  color: var(--accent-ink);
}
.fav-exam-option.is-answer .fav-exam-letter {
  color: var(--success);
}
.fav-exam-opt-text {
  flex: 1;
  min-width: 0;
  word-break: break-word;
}
.fav-exam-ans-tag {
  flex: 0 0 auto;
  padding: 1rpx 8rpx;
  border-radius: 999rpx;
  background: rgba(22, 136, 95, 0.16);
  color: var(--success);
  font-size: 17rpx;
  font-weight: 740;
}
.fav-exam-evidence,
.fav-exam-explain {
  display: flex;
  flex-direction: column;
  gap: 6rpx;
  padding: 12rpx 14rpx;
  border-radius: 14rpx;
  background: var(--surface-soft);
  border-left: 4rpx solid rgba(79, 70, 229, 0.48);
}
.fav-exam-explain {
  border-left-color: rgba(22, 136, 95, 0.48);
}
.fav-exam-sub-label {
  font-size: 18rpx;
  font-weight: 740;
  color: var(--accent-ink);
}
.fav-exam-sub-label.is-explain {
  color: var(--success);
}
.fav-exam-evidence-text,
.fav-exam-explain-text {
  font-size: 21rpx;
  line-height: 1.56;
  color: var(--text-secondary);
  word-break: break-word;
}
.fav-exam-explain-text.is-clamped {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  overflow: hidden;
}

.fav-ai-acts,
.fav-rich-acts {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8rpx;
}
.fav-ai-acts {
  padding-top: 6rpx;
  border-top: 1rpx dashed var(--sheet-line);
}
.fav-mini-btn {
  display: inline-flex;
  align-items: center;
  gap: 6rpx;
  margin: 0;
  padding: 6rpx 14rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text-secondary);
  font-size: 19rpx;
  font-weight: 680;
  line-height: 1.25;
  white-space: nowrap;
  transition: transform 120ms ease;
}
.fav-mini-btn::after { border: 0; }
.fav-mini-btn:active { transform: scale(0.95); }
.fav-mini-btn.is-regen,
.fav-mini-btn.is-speak {
  color: var(--accent-ink);
}
.fav-mini-btn.is-speak.is-speaking {
  background: var(--accent-gradient);
  border-color: transparent;
  color: var(--accent-contrast);
}
.fav-mini-btn.is-copy {
  color: var(--text);
}
.fav-mini-btn.is-del {
  color: var(--danger);
  border-color: rgba(215, 76, 100, 0.28);
  background: rgba(215, 76, 100, 0.08);
}

.fav-no-ai {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
  padding: 12rpx 14rpx;
  border-radius: 16rpx;
  border: 1rpx dashed var(--line);
  background: var(--surface-soft);
}
.fav-no-ai-hint {
  flex: 1;
  min-width: 0;
  color: var(--text-secondary);
  font-size: 20rpx;
}
.fav-gen-btn {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  gap: 6rpx;
  margin: 0;
  padding: 8rpx 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.34);
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
  font-size: 20rpx;
  font-weight: 720;
  line-height: 1.25;
  transition: transform 120ms ease;
}
.fav-gen-btn::after { border: 0; }
.fav-gen-btn:active { transform: scale(0.94); }

.fav-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10rpx;
  padding-top: 8rpx;
  border-top: 1rpx solid var(--sheet-line);
}
.fav-known-toggle {
  display: inline-flex;
  align-items: center;
  gap: 6rpx;
  margin: 0;
  padding: 8rpx 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 20rpx;
  font-weight: 680;
  line-height: 1.25;
  transition: transform 120ms ease;
}
.fav-known-toggle::after { border: 0; }
.fav-known-toggle:active { transform: scale(0.95); }
.fav-known-toggle.on {
  border-color: rgba(22, 136, 95, 0.40);
  background: rgba(22, 136, 95, 0.14);
  color: var(--success);
}

.fav-jump-btn {
  display: inline-flex;
  align-items: center;
  gap: 6rpx;
  margin: 0;
  padding: 8rpx 18rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.28);
  background: rgba(var(--accent-rgb), 0.10);
  color: var(--accent-ink);
  font-size: 20rpx;
  font-weight: 720;
  line-height: 1.25;
  transition: transform 120ms ease;
}
.fav-jump-btn::after { border: 0; }
.fav-jump-btn:active { transform: scale(0.95); }

/* 写译精批收藏卡片 */
.fav-report-badge {
  padding: 4rpx 14rpx;
  border-radius: 999rpx;
  background: rgba(var(--accent-rgb), 0.16);
  border: 1rpx solid rgba(var(--accent-rgb), 0.34);
  color: var(--accent-ink);
  font-size: 19rpx;
  font-weight: 740;
}
.fav-report-score {
  padding: 4rpx 14rpx;
  border-radius: 999rpx;
  background: rgba(22, 136, 95, 0.14);
  border: 1rpx solid rgba(22, 136, 95, 0.34);
  color: var(--success);
  font-size: 20rpx;
  font-weight: 780;
}
.fav-report-sub-tag {
  display: inline-block;
  font-size: 20rpx;
  font-weight: 740;
  color: var(--accent-ink);
}
.fav-report-comment,
.fav-report-highlights,
.fav-report-model,
.fav-report-upgrades {
  display: flex;
  flex-direction: column;
  gap: 8rpx;
  padding: 14rpx 16rpx;
  border-radius: 16rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
}
.fav-report-comment-text,
.fav-report-model-text {
  font-size: 23rpx;
  line-height: 1.62;
  color: var(--text);
  white-space: pre-wrap;
  word-break: break-word;
}
.fav-report-sent {
  padding: 10rpx 12rpx;
  border-radius: 12rpx;
  background: var(--surface);
  border-left: 5rpx solid var(--accent);
  font-size: 23rpx;
  line-height: 1.55;
  color: var(--text);
}
.fav-upgrade-list {
  display: flex;
  flex-direction: column;
  gap: 10rpx;
}
.fav-upgrade-row {
  padding: 10rpx 12rpx;
  border-radius: 12rpx;
  background: var(--surface);
  border: 1rpx solid var(--line);
  display: flex;
  flex-direction: column;
  gap: 4rpx;
}
.fav-upgrade-pair {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8rpx;
}
.fav-upgrade-old {
  font-size: 21rpx;
  color: var(--text-secondary);
  text-decoration: line-through;
}
.fav-upgrade-arrow {
  font-size: 20rpx;
  color: var(--accent-ink);
  font-weight: 700;
}
.fav-upgrade-new {
  font-size: 24rpx;
  font-weight: 760;
  color: var(--accent-ink);
}
.fav-upgrade-meta {
  font-size: 20rpx;
  color: var(--text-secondary);
}
.fav-upgrade-ex {
  font-size: 21rpx;
  line-height: 1.48;
  color: var(--text);
}

/* 空状态 */
.fav-empty {
  margin-top: 28rpx;
  padding: 52rpx 34rpx;
  border-radius: 30rpx;
  border: 1rpx solid var(--line);
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 14rpx;
}
.fav-empty-icon {
  width: 84rpx;
  height: 84rpx;
  border-radius: 26rpx;
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-ink);
  display: flex;
  align-items: center;
  justify-content: center;
}
.fav-empty-title {
  color: var(--text);
  font-size: 30rpx;
  font-weight: 760;
}
.fav-empty-copy {
  color: var(--text-secondary);
  font-size: 23rpx;
  line-height: 1.6;
  max-width: 520rpx;
}
.fav-empty-acts {
  margin-top: 8rpx;
}
.fav-empty-btn {
  min-width: 280rpx;
}

@media (prefers-reduced-motion: reduce) {
  .fav-study-btn,
  .fav-tab,
  .fav-icon-btn,
  .fav-mini-btn,
  .fav-gen-btn,
  .fav-known-toggle,
  .fav-jump-btn {
    transition: none;
  }
}
</style>

<style>
html[data-theme="dark"] .favorites-panel .fav-rare-strip,
html.has-photo.photo-dark .favorites-panel .fav-rare-strip {
  border-color: rgba(245, 189, 86, 0.36);
  background: rgba(245, 189, 86, 0.14);
}
html[data-theme="dark"] .favorites-panel .fav-rare-tag,
html.has-photo.photo-dark .favorites-panel .fav-rare-tag,
html[data-theme="dark"] .favorites-panel .fav-rare-pill,
html.has-photo.photo-dark .favorites-panel .fav-rare-pill {
  background: rgba(245, 189, 86, 0.22);
  border-color: rgba(245, 189, 86, 0.42);
  color: #fcd88f;
}
html[data-theme="dark"] .favorites-panel .fav-icon-btn.is-star.on,
html.has-photo.photo-dark .favorites-panel .fav-icon-btn.is-star.on {
  color: #fbbf24;
  border-color: rgba(251, 191, 36, 0.50);
  background: rgba(251, 191, 36, 0.18);
}
html[data-theme="dark"] .favorites-panel .fav-known-toggle.on,
html.has-photo.photo-dark .favorites-panel .fav-known-toggle.on,
html[data-theme="dark"] .favorites-panel .fav-known-pill,
html.has-photo.photo-dark .favorites-panel .fav-known-pill {
  color: #5ce0a8;
  border-color: rgba(92, 224, 168, 0.42);
  background: rgba(92, 224, 168, 0.15);
}
html[data-theme="dark"] .favorites-panel .fav-mini-btn.is-del,
html.has-photo.photo-dark .favorites-panel .fav-mini-btn.is-del {
  color: #ff8ea1;
  border-color: rgba(255, 130, 149, 0.36);
  background: rgba(255, 130, 149, 0.14);
}
html[data-theme="dark"] .favorites-panel .fav-story-badge,
html.has-photo.photo-dark .favorites-panel .fav-story-badge,
html[data-theme="dark"] .favorites-panel .fav-story-role-tag,
html.has-photo.photo-dark .favorites-panel .fav-story-role-tag,
html[data-theme="dark"] .favorites-panel .fav-story-word-hit,
html.has-photo.photo-dark .favorites-panel .fav-story-word-hit,
html[data-theme="dark"] .favorites-panel .fav-story-chip,
html.has-photo.photo-dark .favorites-panel .fav-story-chip {
  color: #ddd6fe;
  background: rgba(139, 92, 246, 0.24);
  border-color: rgba(167, 139, 250, 0.40);
}
html[data-theme="dark"] .favorites-panel .fav-story-word-hit.is-selected,
html.has-photo.photo-dark .favorites-panel .fav-story-word-hit.is-selected,
html[data-theme="dark"] .favorites-panel .fav-story-chip.is-selected,
html.has-photo.photo-dark .favorites-panel .fav-story-chip.is-selected {
  background: #8b5cf6;
  color: #ffffff;
}
html[data-theme="dark"] .favorites-panel .fav-exam-type,
html.has-photo.photo-dark .favorites-panel .fav-exam-type {
  border-color: rgba(129, 140, 248, 0.38);
  background: rgba(99, 102, 241, 0.22);
  color: #c7d2fe;
}
html[data-theme="dark"] .favorites-panel .fav-report-score,
html.has-photo.photo-dark .favorites-panel .fav-report-score {
  color: #5ce0a8;
  border-color: rgba(92, 224, 168, 0.42);
  background: rgba(92, 224, 168, 0.16);
}
html[data-theme="dark"] .favorites-panel .fav-loc-badge.is-tier-extended,
html.has-photo.photo-dark .favorites-panel .fav-loc-badge.is-tier-extended,
html[data-theme="dark"] .favorites-panel .fav-source-pill.is-extended.on,
html.has-photo.photo-dark .favorites-panel .fav-source-pill.is-extended.on {
  background: rgba(var(--accent-rgb), 0.22);
  border-color: rgba(var(--accent-rgb), 0.44);
  color: var(--accent-ink);
}
html[data-theme="dark"] .favorites-panel .fav-loc-badge.is-tier-beyond,
html.has-photo.photo-dark .favorites-panel .fav-loc-badge.is-tier-beyond,
html[data-theme="dark"] .favorites-panel .fav-source-pill.is-beyond.on,
html.has-photo.photo-dark .favorites-panel .fav-source-pill.is-beyond.on {
  background: rgba(217, 119, 6, 0.24);
  border-color: rgba(251, 191, 36, 0.46);
  color: #fcd34d;
}
html.glass-liquid .favorites-panel .fav-card,
html.glass-liquid .favorites-panel .fav-tabs {
  border-color: var(--glass-edge);
}
html.glass-off .favorites-panel .fav-card,
html.glass-off .favorites-panel .fav-empty,
html.glass-off .favorites-panel .vault-seg {
  background: var(--dialog-fill);
  border-color: var(--line);
}
html[data-theme="dark"] .favorites-panel .vault-seg-due,
html.has-photo.photo-dark .favorites-panel .vault-seg-due {
  color: #fde68a;
  background: rgba(245, 158, 11, 0.28);
}
html.is-wide .favorites-panel .fav-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18rpx;
  align-items: start;
}
</style>
