<template>
  <view class="page mistakes-page">
    <view class="page-content">
      <view class="top-bar">
        <button class="icon-button" aria-label="返回" @click="goBack"><AppIcon name="back" :size="25" /></button>
        <view class="mistake-heading">
          <view class="top-title">{{ headerTitle }}</view>
          <view class="top-subtitle">{{ headerSubtitle }}</view>
        </view>
        <view class="mistake-top-right">
          <button
            class="fav-hub-btn"
            aria-label="打开收藏夹 & 助记本"
            @click="goFavorites"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
            </svg>
            <text>收藏夹 & 助记本</text>
          </button>
          <view class="mistake-total serif" :class="`is-${activeTab}`">
            {{ headerCount }}
          </view>
        </view>
      </view>

      <!-- 顶部四频道整合胶囊 -->
      <view class="mistakes-tabs" role="tablist" aria-label="错题与收藏频道切换">
        <button
          class="mistakes-tab"
          :class="{ on: activeTab === 'mistakes' }"
          role="tab"
          :aria-selected="activeTab === 'mistakes'"
          @click="activeTab = 'mistakes'"
        >
          <text class="tab-label">词汇错题</text>
          <text class="tab-count serif">{{ items.length }}</text>
        </button>
        <button
          class="mistakes-tab"
          :class="{ on: activeTab === 'confusables' }"
          role="tab"
          :aria-selected="activeTab === 'confusables'"
          @click="activeTab = 'confusables'"
        >
          <text class="tab-label">易混词对</text>
          <text class="tab-count serif">{{ confusableList.length }}</text>
        </button>
        <button
          class="mistakes-tab"
          :class="{ on: activeTab === 'favorites' }"
          role="tab"
          :aria-selected="activeTab === 'favorites'"
          @click="activeTab = 'favorites'"
        >
          <text class="tab-label">收藏单词</text>
          <text class="tab-count serif">{{ favoriteList.length }}</text>
        </button>
        <button
          class="mistakes-tab"
          :class="{ on: activeTab === 'exam' }"
          role="tab"
          :aria-selected="activeTab === 'exam'"
          @click="activeTab = 'exam'"
        >
          <text class="tab-label">阅读错题</text>
          <text class="tab-count serif">{{ examWrongList.length }}</text>
        </button>
      </view>

      <!-- 全局查词条 -->
      <view class="mistakes-global-search">
        <GlobalWordSearch compact placeholder="全局查词 · 快速收藏 / 标已会 / 开助记…" />
      </view>

      <!-- 错题本视图 -->
      <view v-if="activeTab === 'mistakes'" class="tab-view">
        <!-- 悬赏通缉榜独立于活跃错题本：只要历史永久账本有错词就展示 -->
        <view v-if="wantedSummary.totalWrongWords > 0" class="wanted-card glass-card fade-up">
          <view class="wanted-head">
            <view class="wanted-badge">
              <AppIcon name="target" :size="18" />
              <text>悬赏通缉榜 · 清剿宿敌</text>
            </view>
            <text class="wanted-cap serif">Top {{ nemesisPoolCount }}</text>
          </view>
          <view class="wanted-copy">
            永久记录所有曾错词，移出错题本或重置课程都不会清零。本次将抽出最顽固的 {{ nemesisPoolCount }} 词集中清剿（上限 30 词）。
          </view>
          <view class="wanted-stats">
            <view class="wanted-stat is-nemesis">
              <text class="stat-num serif">{{ wantedSummary.nemesisCount }}</text>
              <text class="stat-label">宿敌 (≥5次)</text>
            </view>
            <view class="wanted-stat is-habitual">
              <text class="stat-num serif">{{ wantedSummary.habitualCount }}</text>
              <text class="stat-label">惯犯 (3-4次)</text>
            </view>
            <view class="wanted-stat is-pool">
              <text class="stat-num serif">{{ nemesisPoolCount }}</text>
              <text class="stat-label">本次清剿词</text>
            </view>
          </view>
          <button class="primary-button wanted-button" @click="startNemesis">清剿宿敌</button>
        </view>

        <!-- 轻量直达入口：熟词僻义攻坚 -->
        <button class="rare-entry glass-card fade-up" @click="startRare">
          <view class="rare-entry-icon"><AppIcon name="sparkles" :size="20" /></view>
          <view class="rare-entry-copy">
            <view class="rare-entry-title">
              <text>熟词僻义攻坚</text>
              <text class="rare-entry-count serif">{{ rareCount }} 词</text>
            </view>
            <view class="rare-entry-sub">专练真题高频“熟词生义”，避免望文生义丢分</view>
          </view>
          <text class="rare-entry-cta">去攻坚</text>
        </button>

        <!-- 轻量直达工具条：错题磨耳朵 + 魔性串词小剧场 -->
        <view class="mistake-tools fade-up" :class="{ 'is-single': !canOpenStoryTheater }">
          <button class="mistake-tool-btn is-radio" @click="openRadioMistakes">
            <AppIcon name="music" :size="18" />
            <text class="mistake-tool-text">错题磨耳朵</text>
          </button>
          <button
            v-if="canOpenStoryTheater"
            class="mistake-tool-btn is-story"
            @click="showStoryTheater = true"
          >
            <AppIcon name="sparkles" :size="18" />
            <text class="mistake-tool-text">用错词编小剧场</text>
          </button>
        </view>

        <view v-if="items.length" class="mistakes-content">
          <view class="practice-card glass-card">
            <view>
              <view class="practice-title">把薄弱点变成得分点</view>
              <view class="top-subtitle">答“认识”后自动移出错题本</view>
            </view>
            <button class="primary-button practice-button" @click="startPractice">开始专练</button>
          </view>

          <view class="sort-bar">
            <text class="sort-label">排序</text>
            <view class="sort-pills">
              <button
                class="sort-pill"
                :class="{ on: sortMode === 'recent' }"
                :aria-pressed="sortMode === 'recent'"
                @click="sortMode = 'recent'"
              >
                最近出错
              </button>
              <button
                class="sort-pill"
                :class="{ on: sortMode === 'stubborn' }"
                :aria-pressed="sortMode === 'stubborn'"
                @click="sortMode = 'stubborn'"
              >
                按顽固度
              </button>
            </view>
          </view>

          <view class="mistake-list">
            <view
              v-for="item in items"
              :key="item.word.id"
              class="mistake-card glass-card"
              :class="`is-temp-${item.temp.level}`"
            >
              <view class="word-row">
                <view class="word-copy">
                  <view class="word-line">
                    <text class="word serif">{{ item.word.word }}</text>
                    <text
                      v-if="item.temp.level !== 'unlearned'"
                      class="temp-badge"
                      :class="`is-${item.temp.level}`"
                      :style="{
                        color: item.tempMeta.color,
                        background: item.tempMeta.bg,
                        borderColor: item.tempMeta.border
                      }"
                    >
                      {{ item.temp.icon }} {{ item.temp.label }}
                    </text>
                    <text v-if="item.rare" class="rare-badge">僻义</text>
                  </view>
                  <view class="phonetic serif">{{ item.word.phonetic }} · {{ item.word.pos }}</view>
                </view>
                <view class="word-row-actions">
                  <button
                    class="icon-button mistake-fav-btn"
                    :class="{ on: item.isFavorite }"
                    :aria-label="item.isFavorite ? `取消收藏 ${item.word.word}` : `收藏 ${item.word.word}`"
                    :aria-pressed="item.isFavorite"
                    @click.stop="toggleFavorite(item.word)"
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" :fill="item.isFavorite ? 'currentColor' : 'none'" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                    </svg>
                  </button>
                  <button class="icon-button sound" aria-label="播放发音" @click="speak(item.word.word).catch(() => undefined)">
                    <AppIcon name="volume" :size="23" />
                  </button>
                </view>
              </view>
              <view class="meaning">{{ item.word.meaning }}</view>
              <view v-if="item.rare" class="mistake-rare-hint">
                <text class="rare-hint-tag">考研常考</text>
                <text class="rare-hint-text">{{ item.rare.highlight }}</text>
              </view>
              <view class="card-footer">
                <view class="mistake-meta">
                  <text v-if="item.badge.level !== 'none'" class="stubborn-badge" :class="`is-${item.badge.level}`">{{ item.badge.label }}</text>
                  <text
                    class="loc-tag"
                    :class="wordTierClass(item.word)"
                  >{{ formatWordLocation(item.word) }}</text>
                  <text>{{ sourceLabel(item.record.sources) }}</text>
                </view>
                <view class="card-footer-actions">
                  <button
                    class="mistake-ai-btn"
                    :class="{ 'has-note': item.hasAiNote }"
                    :aria-label="`AI 助记 ${item.word.word}`"
                    @click.stop="openAiHelper(item.word)"
                  >
                    <AppIcon name="sparkles" :size="13" />
                    <text class="mistake-ai-text">{{ item.hasAiNote ? '有助记' : 'AI 助记' }}</text>
                  </button>
                  <button class="remove-button" aria-label="移出错题本" @click="confirmRemove(item.word.id)">
                    <AppIcon name="trash" :size="20" />
                  </button>
                </view>
              </view>
            </view>
          </view>
        </view>

        <view v-else class="empty glass-card fade-up" :class="{ 'has-wanted': wantedSummary.totalWrongWords > 0 }">
          <view class="empty-icon"><AppIcon name="sparkles" :size="44" /></view>
          <view class="empty-title">{{ wantedSummary.totalWrongWords > 0 ? '当前错题已清空' : '这里没有负担' }}</view>
          <view class="empty-copy">
            {{ wantedSummary.totalWrongWords > 0
              ? '活跃错题本暂时没有待攻克词；你仍可从上方「悬赏通缉榜」随时清剿历史顽固词。'
              : '学习和测验中的错误会自动出现在这里。' }}
          </view>
          <view class="empty-actions">
            <button class="primary-button" @click="goBack">返回首页</button>
          </view>
        </view>
      </view>

      <!-- 易混词对视图 -->
      <view v-else-if="activeTab === 'confusables'" class="tab-view">
        <template v-if="confusableList.length">
          <view class="confusable-hero glass-card fade-up">
            <view class="hero-copy-wrap">
              <view class="hero-badge">
                <AppIcon name="review" :size="18" />
                <text>成对辨析专练</text>
              </view>
              <view class="hero-copy">
                仅收录真实形近/易混词对，自动标出差异字符。先消灭你曾混淆过的词对，再顺手过一遍下方考研高频形近词库。
              </view>
            </view>
            <view class="hero-stats">
              <view class="hero-stat is-twin">
                <text class="stat-num serif">{{ visualTwinCount }}</text>
                <text class="stat-label">曾混淆词对</text>
              </view>
              <view class="hero-stat is-total">
                <text class="stat-num serif">{{ curatedGroupCount }}</text>
                <text class="stat-label">高频词库组</text>
              </view>
            </view>
            <button class="primary-button hero-button" @click="startConfusables">成对辨析专练</button>
          </view>

          <view class="confusable-section-head">
            <text class="confusable-section-title">你曾混淆过的真实形近词对</text>
            <text class="confusable-section-count serif">{{ confusableList.length }} 组</text>
          </view>

          <view class="confusable-list">
            <view v-for="pair in confusableList" :key="pair.key" class="confusable-card glass-card">
              <view class="confusable-head">
                <view class="confusable-tags">
                  <text class="twin-badge is-twin">形近双胞胎</text>
                  <text class="confuse-count">混淆 {{ pair.count }} 次</text>
                </view>
                <button
                  class="remove-button"
                  aria-label="删除易混词对"
                  @click="confirmRemovePair(pair.key)"
                >
                  <AppIcon name="trash" :size="18" />
                </button>
              </view>

              <view class="pair-grid">
                <view class="pair-side">
                  <view class="pair-word-row">
                    <view class="diff-word serif">
                      <text
                        v-for="(seg, idx) in pair.diff.targetSegments"
                        :key="`a-${idx}`"
                        :class="seg.same ? 'diff-same' : 'diff-diff'"
                      >{{ seg.text }}</text>
                    </view>
                    <view class="pair-word-acts">
                      <button
                        class="pair-ai-btn"
                        :class="{ 'has-note': !!store.getWordAiNote(pair.wordA.id) }"
                        :aria-label="`AI 助记 ${pair.wordA.word}`"
                        @click.stop="openAiHelper(pair.wordA)"
                      >
                        <AppIcon name="sparkles" :size="14" />
                      </button>
                      <button
                        class="pair-sound"
                        :aria-label="`播放 ${pair.wordA.word} 发音`"
                        @click.stop="speak(pair.wordA.word).catch(() => undefined)"
                      >
                        <AppIcon name="volume" :size="18" />
                      </button>
                    </view>
                  </view>
                  <view class="pair-meaning">
                    <text v-if="pair.wordA.pos" class="pair-pos">{{ pair.wordA.pos }}</text>
                    <text>{{ pair.wordA.meaning }}</text>
                  </view>
                </view>

                <view class="pair-divider" aria-hidden="true">
                  <text class="pair-vs serif">VS</text>
                </view>

                <view class="pair-side">
                  <view class="pair-word-row">
                    <view class="diff-word serif">
                      <text
                        v-for="(seg, idx) in pair.diff.otherSegments"
                        :key="`b-${idx}`"
                        :class="seg.same ? 'diff-same' : 'diff-diff'"
                      >{{ seg.text }}</text>
                    </view>
                    <view class="pair-word-acts">
                      <button
                        class="pair-ai-btn"
                        :class="{ 'has-note': !!store.getWordAiNote(pair.wordB.id) }"
                        :aria-label="`AI 助记 ${pair.wordB.word}`"
                        @click.stop="openAiHelper(pair.wordB)"
                      >
                        <AppIcon name="sparkles" :size="14" />
                      </button>
                      <button
                        class="pair-sound"
                        :aria-label="`播放 ${pair.wordB.word} 发音`"
                        @click.stop="speak(pair.wordB.word).catch(() => undefined)"
                      >
                        <AppIcon name="volume" :size="18" />
                      </button>
                    </view>
                  </view>
                  <view class="pair-meaning">
                    <text v-if="pair.wordB.pos" class="pair-pos">{{ pair.wordB.pos }}</text>
                    <text>{{ pair.wordB.meaning }}</text>
                  </view>
                </view>
              </view>

              <view class="confusable-footer">
                <button
                  class="pair-compare-ai-btn"
                  :aria-label="`AI 辨析助记 ${pair.wordA.word} 与 ${pair.wordB.word}`"
                  @click.stop="openPairAiCompare([pair.wordA, pair.wordB])"
                >
                  <AppIcon name="sparkles" :size="13" />
                  <text>AI 辨析助记</text>
                </button>
              </view>
            </view>
          </view>
        </template>

        <view v-else class="confusable-empty-banner glass-card fade-up">
          <view class="empty-banner-icon"><AppIcon name="review" :size="26" /></view>
          <view class="empty-banner-body">
            <view class="empty-banner-title">暂无个人混淆记录</view>
            <view class="empty-banner-copy">
              刷题选错真实形近词时会自动置顶于此；现在也可以先浏览下方「考研高频形近词库」，点读对比差异。
            </view>
          </view>
        </view>

        <!-- 考研高频形近词库 -->
        <view class="curated-section">
          <view class="curated-header">
            <view class="curated-title-wrap">
              <view class="curated-title-row">
                <text class="confusable-section-title">考研高频形近词库</text>
                <text class="confusable-section-count serif">{{ filteredCuratedGroups.length }} / {{ curatedGroupCount }} 组</text>
              </view>
              <text class="curated-subtitle">100% 源自当前 2192 词库 · 含真题辨析与差异高亮</text>
            </view>
            <button class="curated-practice-btn" @click="startCuratedConfusables">
              <AppIcon name="review" :size="14" />
              <text>成对辨析专练</text>
            </button>
          </view>

          <view class="curated-search">
            <input
              v-model="curatedQuery"
              class="curated-search-input"
              type="text"
              confirm-type="search"
              placeholder="筛选单词、中文释义或辨析提示…"
              aria-label="筛选考研高频形近词库"
            />
            <button
              v-if="curatedQuery.trim()"
              class="curated-search-clear"
              aria-label="清空筛选"
              @click="curatedQuery = ''"
            >
              清空
            </button>
          </view>

          <view v-if="filteredCuratedGroups.length" class="curated-list">
            <view v-for="group in filteredCuratedGroups" :key="group.id" class="curated-card glass-card">
              <view class="curated-card-head">
                <text class="curated-group-label">{{ group.label }}</text>
                <text class="curated-word-count serif">{{ group.items.length }} 词</text>
              </view>

              <view class="curated-items">
                <view v-for="entry in group.items" :key="`${group.id}-${entry.word.id}`" class="curated-item">
                  <view class="curated-item-main">
                    <view class="curated-word serif">
                      <text
                        v-for="(seg, idx) in entry.segments"
                        :key="`c-${group.id}-${entry.word.id}-${idx}`"
                        :class="seg.same ? 'diff-same' : 'diff-diff'"
                      >{{ seg.text }}</text>
                    </view>
                    <view class="curated-meaning">
                      <text v-if="entry.word.pos" class="pair-pos">{{ entry.word.pos }}</text>
                      <text>{{ entry.word.meaning }}</text>
                    </view>
                  </view>
                  <view class="pair-word-acts">
                    <button
                      class="pair-ai-btn is-labeled"
                      :class="{ 'has-note': !!store.getWordAiNote(entry.word.id) }"
                      :aria-label="`AI 助记 ${entry.word.word}`"
                      @click.stop="openAiHelper(entry.word)"
                    >
                      <AppIcon name="sparkles" :size="13" />
                      <text class="pair-ai-label">{{ store.getWordAiNote(entry.word.id) ? '有助记' : 'AI 助记' }}</text>
                    </button>
                    <button
                      class="pair-sound"
                      :aria-label="`播放 ${entry.word.word} 发音`"
                      @click.stop="speak(entry.word.word).catch(() => undefined)"
                    >
                      <AppIcon name="volume" :size="18" />
                    </button>
                  </view>
                </view>
              </view>

              <view class="curated-tip">
                <text class="curated-tip-tag">真题辨析</text>
                <text class="curated-tip-text">{{ group.tip }}</text>
              </view>

              <view class="confusable-footer">
                <button
                  class="pair-compare-ai-btn"
                  :aria-label="`AI 辨析助记 ${group.label}`"
                  @click.stop="openPairAiCompare(group.items.map((entry) => entry.word), group.tip)"
                >
                  <AppIcon name="sparkles" :size="13" />
                  <text>AI 辨析助记</text>
                </button>
              </view>
            </view>
          </view>

          <view v-else class="curated-no-match glass-card">
            <text class="curated-no-match-text">未找到包含「{{ curatedQuery.trim() }}」的形近词组</text>
            <button class="curated-search-clear is-inline" @click="curatedQuery = ''">显示全部</button>
          </view>
        </view>
      </view>

      <!-- 收藏单词视图 -->
      <view v-else-if="activeTab === 'favorites'" class="tab-view">
        <button class="fav-hub-banner glass-card fade-up" @click="goFavorites">
          <view class="fav-hub-banner-icon" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
            </svg>
          </view>
          <view class="fav-hub-banner-copy">
            <view class="fav-hub-banner-title">打开收藏夹 & AI 助记本</view>
            <view class="fav-hub-banner-sub">含内联助记编辑、已存 AI 助记总览与刷收藏词</view>
          </view>
          <text class="fav-hub-banner-cta">去打开</text>
        </button>

        <view v-if="favoriteList.length" class="mistake-list fav-list">
          <view
            v-for="item in favoriteList"
            :key="item.word.id"
            class="mistake-card fav-card glass-card"
            :class="`is-temp-${item.temp.level}`"
          >
            <view class="word-row">
              <view class="word-copy">
                <view class="word-line">
                  <text class="word serif">{{ item.word.word }}</text>
                  <text
                    v-if="item.temp.level !== 'unlearned'"
                    class="temp-badge"
                    :class="`is-${item.temp.level}`"
                    :style="{
                      color: item.tempMeta.color,
                      background: item.tempMeta.bg,
                      borderColor: item.tempMeta.border
                    }"
                  >
                    {{ item.temp.icon }} {{ item.temp.label }}
                  </text>
                  <text v-if="item.rare" class="rare-badge">僻义</text>
                </view>
                <view class="phonetic serif">{{ item.word.phonetic }} · {{ item.word.pos }}</view>
              </view>
              <button class="icon-button sound" :aria-label="`播放 ${item.word.word} 发音`" @click="speak(item.word.word).catch(() => undefined)">
                <AppIcon name="volume" :size="23" />
              </button>
            </view>
            <view class="meaning">{{ item.word.meaning }}</view>
            <view v-if="item.note" class="fav-note-box">
              <text class="fav-note-tag">助记笔记</text>
              <text class="fav-note-text">{{ item.note }}</text>
            </view>
            <view class="card-footer">
              <view class="mistake-meta">
                <text
                  class="loc-tag"
                  :class="wordTierClass(item.word)"
                >{{ formatWordLocation(item.word) }}</text>
                <text v-if="item.badge.level !== 'none'" class="stubborn-badge" :class="`is-${item.badge.level}`">{{ item.badge.label }}</text>
              </view>
              <view class="card-footer-actions">
                <button
                  class="jump-word-btn"
                  :aria-label="isCustomWord(item.word) ? `查看扩展词 ${item.word.word}` : `直达看单词定位 ${item.word.word}`"
                  @click.stop="jumpToWord(item.word)"
                >
                  <text>{{ isCustomWord(item.word) ? '查看扩展词' : '直达看单词' }}</text>
                </button>
                <button
                  class="mistake-ai-btn"
                  :class="{ 'has-note': item.hasAiNote }"
                  :aria-label="`AI 助记 ${item.word.word}`"
                  @click.stop="openAiHelper(item.word)"
                >
                  <AppIcon name="sparkles" :size="13" />
                  <text class="mistake-ai-text">{{ item.hasAiNote ? '有助记' : 'AI 助记' }}</text>
                </button>
                <button
                  class="remove-button is-unfav"
                  :aria-label="`取消收藏 ${item.word.word}`"
                  @click.stop="confirmRemoveFavorite(item.word.id, item.word.word)"
                >
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                  </svg>
                </button>
              </view>
            </view>
          </view>
        </view>

        <view v-else class="empty glass-card fade-up">
          <view class="empty-icon">
            <svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
            </svg>
          </view>
          <view class="empty-title">还没有收藏单词</view>
          <view class="empty-copy">
            在「看单词」页点击词条右侧的星标即可收藏并记录助记笔记，也可以让 AI 助教帮你一键收藏重点词。
          </view>
          <view class="empty-actions">
            <button class="primary-button" @click="goWords">去「看单词」逛逛</button>
          </view>
        </view>
      </view>

      <!-- 阅读错题视图 -->
      <view v-else class="tab-view">
        <view v-if="examWrongList.length" class="mistake-list exam-wrong-list">
          <view
            v-for="item in examWrongList"
            :key="`${item.passageId}-${item.question.id}`"
            class="mistake-card exam-wrong-card glass-card"
          >
            <view class="exam-wrong-head">
              <text class="exam-passage-title">{{ item.passageTitle }}</text>
              <text class="exam-type-badge">{{ questionTypeLabel(item.question.type) }}</text>
            </view>
            <view class="exam-stem">{{ item.question.stem }}</view>
            <view v-if="item.evidenceParagraphText" class="exam-evidence">
              <text class="exam-evidence-label">证据段（第 {{ item.question.evidenceParagraph + 1 }} 段）</text>
              <text class="exam-evidence-text">{{ item.evidenceParagraphText }}</text>
            </view>
            <view class="card-footer">
              <view class="mistake-meta">
                <text>第 {{ item.question.index + 1 }} 题</text>
                <text v-if="item.userAnswer !== null">曾选 {{ OPTION_LETTERS[item.userAnswer] || '' }}</text>
              </view>
              <view class="card-footer-actions">
                <button
                  class="jump-exam-btn"
                  @click.stop="goExamWrong(item.passageId, item.question.id)"
                >
                  去重做 / 查看解析
                </button>
                <button
                  class="remove-button"
                  aria-label="移出阅读错题"
                  @click.stop="confirmRemoveExamWrong(item.passageId, item.question.id)"
                >
                  <AppIcon name="trash" :size="18" />
                </button>
              </view>
            </view>
          </view>
        </view>

        <view v-else class="empty glass-card fade-up">
          <view class="empty-icon"><AppIcon name="book" :size="44" /></view>
          <view class="empty-title">暂无阅读错题</view>
          <view class="empty-copy">
            在「真题工坊」完成阅读理解并交卷后，答错的题目会自动汇总到这里，方便定点重做与回看证据段解析。
          </view>
          <view class="empty-actions">
            <button class="primary-button" @click="goExamStudio">去「真题工坊」刷题</button>
          </view>
        </view>
      </view>
    </view>

    <StoryTheaterModal
      :open="showStoryTheater"
      @close="showStoryTheater = false"
    />

    <WordAiHelperModal
      :open="aiHelperOpen"
      :word="aiWord"
      @close="aiHelperOpen = false"
    />
  </view>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { onLoad, onShow, onUnload } from '@dcloudio/uni-app';
import AppIcon from '@/components/AppIcon.vue';
import GlobalWordSearch from '@/components/GlobalWordSearch.vue';
import StoryTheaterModal from '@/components/StoryTheaterModal.vue';
import WordAiHelperModal from '@/components/WordAiHelperModal.vue';
import { CONFUSABLE_GROUPS } from '@/data/confusableGroups';
import { getRareMeaning, getRareMeaningWords, type RareMeaningInfo } from '@/data/rareMeanings';
import { useAiContextStore } from '@/stores/aiContext';
import { useAiRuntimeStore } from '@/stores/aiRuntime';
import { useExamStore } from '@/stores/exam';
import { useProgressStore } from '@/stores/progress';
import { useTTS } from '@/composables/useTTS';
import { diffWordChars, type ConfusablePairRecord, type WordDiffSegment } from '@/utils/confusables';
import type { ReadingQuestionType } from '@/utils/examStudio';
import {
  computeWordTemperature,
  MEMORY_TEMP_META,
  type MemoryTempInfo,
  type MemoryTempLevel
} from '@/utils/memoryTemp';
import type { WordItem } from '@/utils/quiz';
import type { MistakeItem, MistakeSource } from '@/utils/storage';
import { formatWordLocation, getWordById, isCustomWord, wordById } from '@/utils/wordLookup';
import { getStubbornBadge, summarizeWanted, type StubbornBadge } from '@/utils/wrongStats';

type MistakeTab = 'mistakes' | 'confusables' | 'favorites' | 'exam';

interface MistakeEntry {
  record: MistakeItem;
  word: WordItem;
  totalWrong: number;
  badge: StubbornBadge;
  rare: RareMeaningInfo | null;
  temp: MemoryTempInfo;
  tempMeta: (typeof MEMORY_TEMP_META)[MemoryTempLevel];
  isFavorite: boolean;
  hasAiNote: boolean;
}

interface FavoriteEntry {
  word: WordItem;
  note: string;
  badge: StubbornBadge;
  rare: RareMeaningInfo | null;
  temp: MemoryTempInfo;
  tempMeta: (typeof MEMORY_TEMP_META)[MemoryTempLevel];
  hasAiNote: boolean;
}

interface ConfusableEntry extends ConfusablePairRecord {
  wordA: WordItem;
  wordB: WordItem;
  diff: {
    targetSegments: WordDiffSegment[];
    otherSegments: WordDiffSegment[];
  };
}

interface CuratedGroupView {
  id: string;
  label: string;
  tip: string;
  items: Array<{
    word: WordItem;
    segments: WordDiffSegment[];
  }>;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];
const QUESTION_TYPE_LABELS: Record<ReadingQuestionType, string> = {
  detail: '细节题',
  vocab: '词义题',
  inference: '推理题',
  attitude: '态度题',
  main_idea: '主旨题'
};

const store = useProgressStore();
const exam = useExamStore();
const aiContext = useAiContextStore();
const aiRuntime = useAiRuntimeStore();
const { speak } = useTTS();
if (!store.loaded) store.init();
if (!exam.loaded) exam.init();

const activeTab = ref<MistakeTab>('mistakes');
const sortMode = ref<'recent' | 'stubborn'>('recent');
const showStoryTheater = ref(false);
const aiHelperOpen = ref(false);
const aiWord = ref<WordItem | null>(null);
const curatedQuery = ref('');
const rareCount = getRareMeaningWords().length;

const wordByLower = new Map<string, WordItem>();
for (const w of wordById.values()) {
  wordByLower.set(w.word.trim().toLowerCase(), w);
}

const curatedGroups: CuratedGroupView[] = CONFUSABLE_GROUPS.map((group) => {
  const resolved: WordItem[] = [];
  for (const raw of group.words) {
    const hit = wordByLower.get(raw.trim().toLowerCase());
    if (hit) resolved.push(hit);
  }
  const items = resolved.map((word, idx) => {
    const peer = idx === 0 ? resolved[1] : resolved[0];
    const segments = peer
      ? diffWordChars(word.word, peer.word).targetSegments
      : [{ text: word.word, same: true }];
    return { word, segments };
  });
  return {
    id: group.id,
    label: group.label,
    tip: group.tip,
    items
  };
}).filter((group) => group.items.length >= 2);

const curatedGroupCount = curatedGroups.length;

const filteredCuratedGroups = computed<CuratedGroupView[]>(() => {
  const q = curatedQuery.value.trim().toLowerCase();
  if (!q) return curatedGroups;
  return curatedGroups.filter((group) => (
    group.label.toLowerCase().includes(q)
    || group.tip.toLowerCase().includes(q)
    || group.items.some((entry) => (
      entry.word.word.toLowerCase().includes(q)
      || entry.word.meaning.toLowerCase().includes(q)
    ))
  ));
});

onLoad((query) => {
  const tab = String(query?.tab || '').trim();
  if (tab === 'confusables') {
    activeTab.value = 'confusables';
  } else if (tab === 'favorites' || tab === 'fav') {
    activeTab.value = 'favorites';
  } else if (tab === 'exam' || tab === 'wrong') {
    activeTab.value = 'exam';
  } else {
    activeTab.value = 'mistakes';
  }
  syncAiContext();
});

onShow(() => {
  store.reload();
  exam.reload();
  syncAiContext();
});

onUnload(() => {
  aiContext.clearContext('mistakes');
});

const wantedSummary = computed(() => summarizeWanted(store.wrongCounts));
const nemesisPoolCount = computed(() => store.nemesisPool.length);
const canOpenStoryTheater = computed(() => items.value.length > 0 || wantedSummary.value.totalWrongWords > 0);

const items = computed<MistakeEntry[]>(() => {
  const entries: MistakeEntry[] = [];
  const now = Date.now();
  for (const record of store.mistakes) {
    const word = getWordById(record.wordId);
    if (!word) continue;
    const totalWrong = Math.max(store.wrongCountOf(word.id), record.wrongCount);
    const temp = computeWordTemperature(word.id, store.progress[String(word.id)], {
      wrongCount: totalWrong,
      now
    });
    entries.push({
      record,
      word,
      totalWrong,
      badge: getStubbornBadge(totalWrong),
      rare: getRareMeaning(word.word),
      temp,
      tempMeta: MEMORY_TEMP_META[temp.level],
      isFavorite: store.isWordFavorite(word.id),
      hasAiNote: !!store.getWordAiNote(word.id)
    });
  }
  if (sortMode.value === 'stubborn') {
    return entries.sort((a, b) => (
      b.totalWrong - a.totalWrong
      || b.record.lastWrongAt - a.record.lastWrongAt
      || a.word.id - b.word.id
    ));
  }
  return entries.sort((a, b) => (
    b.record.lastWrongAt - a.record.lastWrongAt
    || b.totalWrong - a.totalWrong
    || a.word.id - b.word.id
  ));
});

const confusableList = computed<ConfusableEntry[]>(() => (
  store.confusableWords.map((item) => ({
    ...item,
    diff: diffWordChars(item.wordA.word, item.wordB.word)
  }))
));

const favoriteList = computed<FavoriteEntry[]>(() => {
  const now = Date.now();
  return store.favoriteWords.map((word) => {
    const wrongCount = store.wrongCountOf(word.id);
    const temp = computeWordTemperature(word.id, store.progress[String(word.id)], {
      wrongCount,
      now
    });
    return {
      word,
      note: store.getWordNote(word.id),
      badge: getStubbornBadge(wrongCount),
      rare: getRareMeaning(word.word),
      temp,
      tempMeta: MEMORY_TEMP_META[temp.level],
      hasAiNote: !!store.getWordAiNote(word.id)
    };
  });
});

const examWrongList = computed(() => exam.wrongQuestions);

const headerTitle = computed(() => ({
  mistakes: '错题本',
  confusables: '易混词对',
  favorites: '收藏单词',
  exam: '阅读错题'
}[activeTab.value]));

const headerSubtitle = computed(() => ({
  mistakes: `${items.value.length} 个词等待攻克`,
  confusables: `${confusableList.value.length} 组易混词对`,
  favorites: `${favoriteList.value.length} 个已收藏单词`,
  exam: `${examWrongList.value.length} 道阅读错题待重做`
}[activeTab.value]));

const headerCount = computed(() => ({
  mistakes: items.value.length,
  confusables: confusableList.value.length,
  favorites: favoriteList.value.length,
  exam: examWrongList.value.length
}[activeTab.value]));

function syncAiContext() {
  aiContext.setContext({
    page: 'mistakes',
    label: `错题本 · ${headerTitle.value}`,
    word: null,
    extraHint: `词汇错题 ${items.value.length} · 易混 ${confusableList.value.length} · 收藏 ${favoriteList.value.length} · 阅读错题 ${examWrongList.value.length}`
  });
}

watch([activeTab, () => items.value.length, () => confusableList.value.length, () => favoriteList.value.length, () => examWrongList.value.length], () => {
  syncAiContext();
});

const visualTwinCount = computed(() => (
  confusableList.value.reduce((count, pair) => count + (pair.visualTwin ? 1 : 0), 0)
));

const sourceNames: Record<MistakeSource, string> = { study: '学习', quiz: '测验', spelling: '拼写' };
function sourceLabel(sources: MistakeSource[]) { return sources.map((source) => sourceNames[source]).join(' / '); }
function questionTypeLabel(type: ReadingQuestionType) { return QUESTION_TYPE_LABELS[type] || '阅读题'; }
function startPractice() { uni.navigateTo({ url: '/pages/study/study?mode=mistakes' }); }
function startNemesis() { uni.navigateTo({ url: '/pages/study/study?mode=nemesis' }); }
function startConfusables() { uni.navigateTo({ url: '/pages/study/study?mode=confusables' }); }
function startCuratedConfusables() { uni.navigateTo({ url: '/pages/study/study?mode=confusables&source=curated' }); }
function startRare() { uni.navigateTo({ url: '/pages/study/study?mode=rare' }); }
function openRadioMistakes() { uni.navigateTo({ url: '/pages/radio/radio?source=mistakes' }); }
function goWords() { uni.navigateTo({ url: '/pages/words/words' }); }
function goFavorites() { uni.navigateTo({ url: '/pages/favorites/favorites' }); }
function goExamStudio() { uni.navigateTo({ url: '/pages/exam/exam' }); }
function toggleFavorite(word: WordItem) {
  const next = store.toggleWordFavorite(word.id);
  uni.showToast({
    title: next ? '已加入收藏夹' : '已取消收藏',
    icon: 'none',
    duration: 1100
  });
}
function wordTierClass(word: WordItem): string {
  if (!isCustomWord(word)) return '';
  return word.tier === 'beyond' ? 'is-tier-beyond' : 'is-tier-extended';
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
function goExamWrong(passageId: string, questionId: string) {
  uni.navigateTo({
    url: `/pages/exam/exam?tab=wrong&id=${encodeURIComponent(passageId)}&qid=${encodeURIComponent(questionId)}`
  });
}

function openAiHelper(word: WordItem) {
  aiWord.value = word;
  aiHelperOpen.value = true;
}

function openPairAiCompare(words: WordItem[], tip?: string) {
  if (!words.length) return;
  const wordSummary = words.map((w) => `\`${w.word}\`（${w.meaning}）`).join('、');
  const tipSuffix = tip ? `\n补充参考提示：${tip}` : '';
  const prompt = `请用考研英语视角精炼对比辨析 ${wordSummary} 的词根差异、核心释义、真题高频考点与防混淆口诀。${tipSuffix}`;
  aiRuntime.openOrb('chat', prompt);
}

function confirmRemove(wordId: number) {
  uni.showModal({
    title: '移出错题本？',
    content: '学习进度与历史错次记录不会受到影响。',
    success: (result) => { if (result.confirm) store.removeMistake(wordId); }
  });
}

function confirmRemovePair(key: string) {
  uni.showModal({
    title: '删除这组易混词对？',
    content: '删除后不影响单词本的背诵进度与历史错次记录。',
    success: (result) => { if (result.confirm) store.removeConfusablePair(key); }
  });
}

function confirmRemoveFavorite(wordId: number, wordText: string) {
  uni.showModal({
    title: `取消收藏「${wordText}」？`,
    content: '取消后其助记笔记也会一并移除，不影响背诵进度。',
    success: (result) => {
      if (result.confirm) store.setWordFavorite(wordId, false);
    }
  });
}

function confirmRemoveExamWrong(passageId: string, questionId: string) {
  uni.showModal({
    title: '移出阅读错题？',
    content: '原真题试卷与解析仍会保留在「真题工坊」。',
    success: (result) => {
      if (result.confirm) exam.removeWrongQuestion(passageId, questionId);
    }
  });
}

function goBack() { uni.navigateBack({ delta: 1, fail: () => uni.reLaunch({ url: '/pages/index/index' }) }); }
</script>

<style scoped>
.mistake-heading { flex: 1; min-width: 0; margin-left: 18rpx; }
.mistake-heading .top-title { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.mistake-top-right {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  gap: 12rpx;
}
.fav-hub-btn {
  display: inline-flex;
  align-items: center;
  gap: 6rpx;
  height: 52rpx;
  margin: 0;
  padding: 0 14rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(234, 179, 8, .42);
  background: rgba(250, 204, 21, .16);
  color: #a16207;
  font-size: 18rpx;
  font-weight: 720;
  line-height: 52rpx;
  white-space: nowrap;
  transition: transform 120ms ease, opacity 140ms ease;
}
.fav-hub-btn::after { border: 0; }
.fav-hub-btn:active { transform: scale(.95); }
.mistake-total { color: var(--danger); font-size: 35rpx; min-width: 34rpx; text-align: right; }
.mistake-total.is-confusables { color: var(--accent-ink); }
.mistake-total.is-favorites { color: #d97706; }
.mistake-total.is-exam { color: #4f46e5; }
.mistakes-global-search {
  margin-bottom: 20rpx;
}

/* 顶部四频道整合胶囊 */
.mistakes-tabs {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 6rpx;
  margin-bottom: 22rpx;
  padding: 6rpx;
  border-radius: 26rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
}
.mistakes-tab {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4rpx;
  min-width: 0;
  height: 76rpx;
  margin: 0;
  padding: 6rpx 4rpx;
  border-radius: 20rpx;
  border: 0;
  background: transparent;
  color: var(--text-secondary);
  font-size: 20rpx;
  font-weight: 680;
  line-height: 1.15;
  transition: opacity 160ms ease, transform 120ms ease;
}
.mistakes-tab::after { border: 0; }
.mistakes-tab:active { transform: scale(.96); }
.mistakes-tab.on {
  background: var(--accent-gradient);
  color: var(--accent-contrast);
  box-shadow: 4rpx 6rpx 16rpx var(--glow);
}
.tab-label {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
}
.tab-count {
  min-width: 30rpx;
  padding: 0 8rpx;
  border-radius: 999rpx;
  background: rgba(127, 127, 150, .16);
  color: inherit;
  font-size: 17rpx;
  font-weight: 700;
  line-height: 26rpx;
  text-align: center;
}
.mistakes-tab.on .tab-count {
  background: rgba(18, 22, 34, .22);
}

/* 悬赏通缉榜卡片 */
.wanted-card {
  margin-bottom: 20rpx;
  padding: 28rpx;
  border-color: rgba(215, 76, 100, .28);
  background-image: linear-gradient(135deg, rgba(215, 76, 100, .10), rgba(235, 134, 42, .06) 58%, transparent);
}
.wanted-head { display: flex; align-items: center; justify-content: space-between; gap: 16rpx; }
.wanted-badge {
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
  padding: 7rpx 16rpx;
  border-radius: 999rpx;
  background: rgba(215, 76, 100, .14);
  color: #be2f49;
  font-size: 21rpx;
  font-weight: 760;
}
.wanted-cap { color: var(--danger); font-size: 28rpx; font-weight: 700; }
.wanted-copy { margin-top: 14rpx; color: var(--text-secondary); font-size: 22rpx; line-height: 1.55; }
.wanted-stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12rpx;
  margin-top: 20rpx;
}
.wanted-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4rpx;
  padding: 14rpx 10rpx;
  border-radius: 18rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
}
.stat-num { font-size: 34rpx; font-weight: 750; font-variant-numeric: tabular-nums; line-height: 1.15; }
.stat-label { color: var(--text-secondary); font-size: 18rpx; font-weight: 600; }
.wanted-stat.is-nemesis .stat-num { color: #c72e49; }
.wanted-stat.is-habitual .stat-num { color: #c96214; }
.wanted-stat.is-pool .stat-num { color: var(--accent-ink); }
.wanted-button { width: 100%; margin-top: 20rpx; }

/* 熟词僻义轻量直达条 */
.rare-entry {
  display: flex;
  align-items: center;
  gap: 16rpx;
  width: 100%;
  margin: 0 0 20rpx;
  padding: 20rpx 24rpx;
  text-align: left;
  border-color: rgba(217, 142, 20, .30);
  background-image: linear-gradient(135deg, rgba(245, 179, 54, .12), rgba(217, 119, 6, .04) 68%, transparent);
  color: inherit;
  transition: transform 120ms ease, border-color 160ms ease;
}
.rare-entry::after { border: 0; }
.rare-entry:active { transform: scale(.985); }
.rare-entry-icon {
  flex: 0 0 auto;
  width: 56rpx;
  height: 56rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 18rpx;
  background: rgba(217, 142, 20, .18);
  color: #a96306;
}
.rare-entry-copy { flex: 1; min-width: 0; }
.rare-entry-title { display: flex; align-items: center; gap: 10rpx; font-size: 25rpx; font-weight: 720; line-height: 1.3; }
.rare-entry-count {
  padding: 2rpx 12rpx;
  border-radius: 999rpx;
  background: rgba(217, 142, 20, .16);
  color: #9e5d06;
  font-size: 18rpx;
  font-weight: 700;
}
.rare-entry-sub { margin-top: 4rpx; color: var(--text-secondary); font-size: 20rpx; line-height: 1.4; }
.rare-entry-cta {
  flex: 0 0 auto;
  padding: 8rpx 18rpx;
  border-radius: 999rpx;
  background: linear-gradient(135deg, #d98816, #e8a730);
  color: #ffffff;
  font-size: 20rpx;
  font-weight: 700;
  line-height: 1.35;
}

/* 错题磨耳朵 & 魔性串词小剧场工具条 */
.mistake-tools {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14rpx;
  margin-bottom: 20rpx;
}
.mistake-tools.is-single {
  grid-template-columns: minmax(0, 1fr);
}
.mistake-tool-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10rpx;
  height: 76rpx;
  margin: 0;
  padding: 0 20rpx;
  border-radius: 22rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text);
  font-size: 23rpx;
  font-weight: 700;
  line-height: 1.2;
  transition: transform 120ms ease, opacity 160ms ease;
}
.mistake-tool-btn::after { border: 0; }
.mistake-tool-btn:active { transform: scale(.97); }
.mistake-tool-btn.is-radio {
  border-color: rgba(var(--accent-rgb), .32);
  background: rgba(var(--accent-rgb), .12);
  color: var(--accent-ink);
}
.mistake-tool-btn.is-story {
  border-color: rgba(139, 92, 246, .34);
  background: rgba(139, 92, 246, .12);
  color: #6d28d9;
}
.mistake-tool-text {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.practice-card { padding: 28rpx; }
.practice-title { margin-bottom: 8rpx; font-size: 29rpx; font-weight: 720; }
.practice-button { width: 100%; margin-top: 22rpx; }

/* 排序切换胶囊 */
.sort-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16rpx;
  margin-top: 24rpx;
}
.sort-label { color: var(--text-secondary); font-size: 21rpx; font-weight: 680; }
.sort-pills { display: inline-flex; align-items: center; gap: 10rpx; }
.sort-pill {
  height: 54rpx;
  margin: 0;
  padding: 0 22rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 21rpx;
  font-weight: 650;
  line-height: 54rpx;
  transition: background 160ms ease, color 160ms ease, border-color 160ms ease, transform 120ms ease;
}
.sort-pill::after { border: 0; }
.sort-pill:active { transform: scale(.96); }
.sort-pill.on {
  border-color: transparent;
  background: var(--accent-gradient);
  color: var(--accent-contrast);
  box-shadow: 4rpx 6rpx 16rpx var(--glow);
}

.mistake-list { display: flex; flex-direction: column; gap: 20rpx; margin-top: 18rpx; }
.mistake-card {
  padding: 28rpx;
  content-visibility: auto;
  contain-intrinsic-size: auto 240rpx;
}
/* 记忆温度顶边微光（纯静态 CSS，零过渡动画） */
.mistake-card.is-temp-burning {
  box-shadow: inset 0 4rpx 0 rgba(249, 115, 22, 0.72), inset 0 12rpx 26rpx -16rpx rgba(249, 115, 22, 0.34);
  background-image: linear-gradient(180deg, rgba(249, 115, 22, 0.08), transparent 44%);
}
.mistake-card.is-temp-frozen {
  box-shadow: inset 0 4rpx 0 rgba(96, 165, 250, 0.78), inset 0 12rpx 26rpx -16rpx rgba(96, 165, 250, 0.38);
  background-image: linear-gradient(180deg, rgba(96, 165, 250, 0.10), transparent 44%);
}
.temp-badge {
  display: inline-flex;
  align-items: center;
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  border: 1rpx solid transparent;
  font-size: 17rpx;
  font-weight: 700;
  line-height: 1.35;
}
.word-row { display: flex; align-items: center; justify-content: space-between; gap: 14rpx; }
.word-row-actions {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  gap: 10rpx;
}
.mistake-fav-btn {
  width: 60rpx;
  height: 60rpx;
  color: var(--text-secondary);
}
.mistake-fav-btn.on {
  border-color: rgba(234, 179, 8, .48);
  background: rgba(250, 204, 21, .18);
  color: #b45309;
}
.word-copy { flex: 1; min-width: 0; }
.word-line { display: flex; align-items: center; flex-wrap: wrap; gap: 10rpx 14rpx; }
.word {
  font-size: clamp(19px, 5.6vw, 24px);
  font-weight: 700;
  word-break: normal;
  overflow-wrap: normal;
  white-space: nowrap;
  overflow-x: auto;
  scrollbar-width: none;
}
.word::-webkit-scrollbar { display: none; }
.rare-badge {
  display: inline-flex;
  align-items: center;
  padding: 3rpx 12rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(217, 142, 20, .38);
  background: rgba(245, 179, 54, .18);
  color: #9b5b04;
  font-size: 18rpx;
  font-weight: 740;
  line-height: 1.35;
}
.phonetic { margin-top: 10rpx; color: var(--text-secondary); font-size: 24rpx; }
.sound { width: 68rpx; height: 68rpx; color: var(--accent-ink); }
.meaning { margin-top: 24rpx; font-size: 30rpx; line-height: 1.5; }
.mistake-rare-hint {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 8rpx;
  margin-top: 12rpx;
  padding: 8rpx 14rpx;
  border-radius: 14rpx;
  background: rgba(245, 179, 54, .10);
  border: 1rpx solid rgba(217, 142, 20, .20);
  font-size: 21rpx;
  line-height: 1.45;
}
.rare-hint-tag { color: #a16207; font-weight: 720; }
.rare-hint-text { color: var(--text-secondary); }
.card-footer { display: flex; align-items: center; justify-content: space-between; gap: 14rpx; margin-top: 24rpx; padding-top: 20rpx; border-top: 1rpx solid var(--line); }
.mistake-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 12rpx 16rpx; color: var(--text-secondary); font-size: 20rpx; }

/* 顽固度分级标签：watch 浅琥珀 / habitual 醒目橙 / nemesis 警示红 */
.stubborn-badge {
  display: inline-flex;
  align-items: center;
  padding: 4rpx 14rpx;
  border-radius: 999rpx;
  font-size: 19rpx;
  font-weight: 720;
  line-height: 1.35;
  border: 1rpx solid transparent;
}
.stubborn-badge.is-watch {
  background: rgba(217, 152, 42, .16);
  border-color: rgba(217, 152, 42, .30);
  color: #9e6508;
}
.stubborn-badge.is-habitual {
  background: rgba(235, 118, 30, .18);
  border-color: rgba(235, 118, 30, .36);
  color: #b84f07;
}
.stubborn-badge.is-nemesis {
  background: rgba(215, 76, 100, .18);
  border-color: rgba(215, 76, 100, .38);
  color: #b5243e;
}

.card-footer-actions {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  gap: 10rpx;
}
.mistake-ai-btn {
  display: inline-flex;
  align-items: center;
  gap: 5rpx;
  height: 52rpx;
  margin: 0;
  padding: 0 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), .28);
  background: rgba(var(--accent-rgb), .10);
  color: var(--accent-ink);
  line-height: 52rpx;
  transition: transform 120ms ease, opacity 140ms ease;
}
.mistake-ai-btn::after { border: 0; }
.mistake-ai-btn:active { transform: scale(.94); }
.mistake-ai-btn.has-note {
  border-color: rgba(139, 92, 246, .46);
  background: rgba(139, 92, 246, .18);
  color: #6d28d9;
}
.mistake-ai-text {
  font-size: 19rpx;
  font-weight: 700;
  white-space: nowrap;
}

.remove-button {
  flex: 0 0 auto;
  width: 58rpx;
  height: 58rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  margin: 0;
  padding: 0;
  border-radius: 18rpx;
  border: 0;
  background: var(--surface-soft);
  color: var(--text-secondary);
}
.remove-button::after { border: 0; }
.remove-button:active { transform: scale(.94); }

/* 易混词对顶部卡片 */
.confusable-hero {
  margin-bottom: 22rpx;
  padding: 28rpx;
  border-color: rgba(91, 134, 229, .26);
  background-image: linear-gradient(135deg, rgba(91, 134, 229, .10), rgba(139, 92, 246, .06) 60%, transparent);
}
.hero-badge {
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
  padding: 7rpx 16rpx;
  border-radius: 999rpx;
  background: rgba(91, 134, 229, .14);
  color: var(--accent-ink);
  font-size: 21rpx;
  font-weight: 760;
}
.hero-copy { margin-top: 14rpx; color: var(--text-secondary); font-size: 22rpx; line-height: 1.55; }
.hero-stats {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12rpx;
  margin-top: 20rpx;
}
.hero-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4rpx;
  padding: 14rpx 10rpx;
  border-radius: 18rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
}
.hero-stat.is-twin .stat-num { color: #c05621; }
.hero-stat.is-total .stat-num { color: var(--accent-ink); }
.hero-button { width: 100%; margin-top: 20rpx; }

/* 易混词对卡片列表 */
.confusable-list { display: flex; flex-direction: column; gap: 20rpx; }
.confusable-card {
  padding: 24rpx;
  content-visibility: auto;
  contain-intrinsic-size: auto 260rpx;
}
.confusable-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14rpx;
  padding-bottom: 18rpx;
  border-bottom: 1rpx solid var(--line);
}
.confusable-tags { display: flex; flex-wrap: wrap; align-items: center; gap: 10rpx 14rpx; }
.twin-badge {
  display: inline-flex;
  align-items: center;
  padding: 4rpx 14rpx;
  border-radius: 999rpx;
  font-size: 19rpx;
  font-weight: 740;
  line-height: 1.35;
  border: 1rpx solid transparent;
}
.twin-badge.is-twin {
  background: rgba(235, 118, 30, .16);
  border-color: rgba(235, 118, 30, .36);
  color: #b45309;
}
.twin-badge.is-record {
  background: rgba(127, 127, 150, .14);
  border-color: var(--line);
  color: var(--text-secondary);
}
.confuse-count { color: var(--text-secondary); font-size: 20rpx; font-weight: 650; }

.pair-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: stretch;
  gap: 14rpx;
  margin-top: 18rpx;
}
.pair-side {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 10rpx;
  padding: 16rpx;
  border-radius: 18rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
}
.pair-word-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8rpx;
  min-width: 0;
}
.diff-word {
  flex: 1;
  min-width: 0;
  font-size: clamp(13px, 3.8vw, 17px);
  font-weight: 720;
  line-height: 1.28;
  word-break: normal;
  overflow-wrap: normal;
  white-space: nowrap;
  overflow-x: auto;
  scrollbar-width: none;
}
.diff-word::-webkit-scrollbar { display: none; }
.diff-same { opacity: .88; }
.diff-diff {
  padding: 0 3rpx;
  border-radius: 6rpx;
  background: rgba(235, 118, 30, .20);
  color: #b84208;
  font-weight: 800;
  text-decoration: underline;
  text-decoration-thickness: 3rpx;
  text-underline-offset: 4rpx;
}
.pair-sound {
  flex: 0 0 auto;
  width: 48rpx;
  height: 48rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  margin: 0;
  padding: 0;
  border-radius: 14rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--accent-ink);
}
.pair-sound::after { border: 0; }
.pair-sound:active { transform: scale(.93); }
.pair-word-acts {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
}
.pair-ai-btn {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4rpx;
  width: 46rpx;
  height: 46rpx;
  margin: 0;
  padding: 0;
  border-radius: 14rpx;
  border: 1rpx solid rgba(var(--accent-rgb), .28);
  background: rgba(var(--accent-rgb), .10);
  color: var(--accent-ink);
  transition: transform 120ms ease;
}
.pair-ai-btn.is-labeled {
  width: auto;
  height: 48rpx;
  padding: 0 12rpx;
  border-radius: 999rpx;
}
.pair-ai-btn::after { border: 0; }
.pair-ai-btn:active { transform: scale(.92); }
.pair-ai-btn.has-note {
  border-color: rgba(139, 92, 246, .46);
  background: rgba(139, 92, 246, .18);
  color: #6d28d9;
}
.pair-ai-label {
  font-size: 18rpx;
  font-weight: 700;
  white-space: nowrap;
}
.confusable-footer {
  display: flex;
  justify-content: flex-end;
  margin-top: 14rpx;
  padding-top: 12rpx;
  border-top: 1rpx dashed var(--line);
}
.pair-compare-ai-btn {
  display: inline-flex;
  align-items: center;
  gap: 6rpx;
  height: 50rpx;
  margin: 0;
  padding: 0 18rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), .32);
  background: rgba(var(--accent-rgb), .12);
  color: var(--accent-ink);
  font-size: 20rpx;
  font-weight: 720;
  line-height: 1;
  white-space: nowrap;
  transition: transform 120ms ease;
}
.pair-compare-ai-btn::after { border: 0; }
.pair-compare-ai-btn:active { transform: scale(.95); }
.pair-meaning {
  color: var(--text-secondary);
  font-size: 21rpx;
  line-height: 1.48;
  word-break: break-word;
}
.pair-pos { margin-right: 6rpx; color: var(--accent-ink); font-size: 19rpx; font-weight: 700; }
.pair-divider {
  display: flex;
  align-items: center;
  justify-content: center;
}
.pair-vs {
  padding: 6rpx 8rpx;
  border-radius: 999rpx;
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 17rpx;
  font-weight: 750;
  letter-spacing: .8rpx;
  opacity: .78;
}

/* 易混词分区头 & 空态轻提示 */
.confusable-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
  margin: 4rpx 4rpx 14rpx;
}
.confusable-section-title {
  color: var(--text);
  font-size: 27rpx;
  font-weight: 750;
  line-height: 1.3;
}
.confusable-section-count {
  padding: 2rpx 14rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), .24);
  background: rgba(var(--accent-rgb), .10);
  color: var(--accent-ink);
  font-size: 19rpx;
  font-weight: 720;
  white-space: nowrap;
}
.confusable-empty-banner {
  display: flex;
  align-items: center;
  gap: 16rpx;
  padding: 22rpx 24rpx;
  border-color: rgba(91, 134, 229, .24);
  background-image: linear-gradient(135deg, rgba(91, 134, 229, .08), rgba(139, 92, 246, .04) 65%, transparent);
}
.empty-banner-icon {
  flex: 0 0 auto;
  width: 58rpx;
  height: 58rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 18rpx;
  background: rgba(91, 134, 229, .14);
  color: var(--accent-ink);
}
.empty-banner-body { flex: 1; min-width: 0; }
.empty-banner-title { font-size: 25rpx; font-weight: 740; color: var(--text); }
.empty-banner-copy { margin-top: 6rpx; font-size: 20rpx; line-height: 1.48; color: var(--text-secondary); }

/* 考研高频形近词库 */
.curated-section {
  margin-top: 28rpx;
  padding-top: 22rpx;
  border-top: 1rpx solid var(--line);
}
.curated-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14rpx;
}
.curated-title-wrap { flex: 1; min-width: 0; }
.curated-title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8rpx 12rpx;
}
.curated-subtitle {
  display: block;
  margin-top: 6rpx;
  color: var(--text-secondary);
  font-size: 20rpx;
  line-height: 1.4;
}
.curated-practice-btn {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  gap: 6rpx;
  height: 56rpx;
  margin: 0;
  padding: 0 20rpx;
  border-radius: 999rpx;
  border: 0;
  background: var(--accent-gradient);
  color: var(--accent-contrast);
  font-size: 20rpx;
  font-weight: 720;
  line-height: 56rpx;
  white-space: nowrap;
  box-shadow: 4rpx 6rpx 16rpx var(--glow);
}
.curated-practice-btn::after { border: 0; }
.curated-practice-btn:active { transform: scale(.96); }

.curated-search {
  display: flex;
  align-items: center;
  gap: 10rpx;
  margin-top: 18rpx;
  padding: 0 14rpx 0 22rpx;
  height: 70rpx;
  border-radius: 22rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
}
.curated-search-input {
  flex: 1;
  min-width: 0;
  height: 100%;
  font-size: 23rpx;
  color: var(--text);
}
.curated-search-clear {
  flex: 0 0 auto;
  height: 46rpx;
  margin: 0;
  padding: 0 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text-secondary);
  font-size: 19rpx;
  font-weight: 680;
  line-height: 46rpx;
}
.curated-search-clear::after { border: 0; }
.curated-search-clear.is-inline { margin-top: 12rpx; }

.curated-list {
  display: flex;
  flex-direction: column;
  gap: 18rpx;
  margin-top: 18rpx;
}
.curated-card {
  padding: 22rpx 22rpx 18rpx;
  content-visibility: auto;
  contain-intrinsic-size: auto 250rpx;
}
.curated-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
  padding-bottom: 12rpx;
  border-bottom: 1rpx solid var(--line);
}
.curated-group-label {
  flex: 1;
  min-width: 0;
  color: var(--text);
  font-size: 25rpx;
  font-weight: 740;
  line-height: 1.35;
}
.curated-word-count {
  flex: 0 0 auto;
  padding: 2rpx 12rpx;
  border-radius: 999rpx;
  background: rgba(127, 127, 150, .14);
  color: var(--text-secondary);
  font-size: 18rpx;
  font-weight: 700;
}
.curated-items {
  display: flex;
  flex-direction: column;
  gap: 10rpx;
  margin-top: 14rpx;
}
.curated-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
  padding: 12rpx 14rpx;
  border-radius: 16rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
}
.curated-item-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4rpx;
}
.curated-word {
  font-size: clamp(15px, 4.3vw, 18px);
  font-weight: 740;
  line-height: 1.28;
  color: var(--text);
  word-break: normal;
  overflow-wrap: normal;
  white-space: nowrap;
  overflow-x: auto;
  scrollbar-width: none;
}
.curated-word::-webkit-scrollbar { display: none; }
.curated-meaning {
  color: var(--text-secondary);
  font-size: 21rpx;
  line-height: 1.44;
  word-break: break-word;
}
.curated-tip {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 6rpx 10rpx;
  margin-top: 14rpx;
  padding: 10rpx 14rpx;
  border-radius: 14rpx;
  border: 1rpx solid rgba(91, 134, 229, .22);
  background: rgba(91, 134, 229, .08);
  font-size: 20rpx;
  line-height: 1.48;
}
.curated-tip-tag {
  flex: 0 0 auto;
  color: var(--accent-ink);
  font-weight: 740;
}
.curated-tip-text {
  flex: 1;
  min-width: 0;
  color: var(--text-secondary);
  word-break: break-word;
}
.curated-no-match {
  margin-top: 18rpx;
  padding: 36rpx 24rpx;
  text-align: center;
}
.curated-no-match-text {
  display: block;
  color: var(--text-secondary);
  font-size: 23rpx;
}

.empty { margin-top: 12vh; padding: 48rpx 34rpx; text-align: center; }
.empty.has-wanted { margin-top: 28rpx; }
.empty-icon { width: 106rpx; height: 106rpx; display: flex; align-items: center; justify-content: center; margin: 0 auto 24rpx; border-radius: 34rpx; background: var(--surface-soft); color: var(--accent-ink); }
.empty-title { font-size: 38rpx; font-weight: 750; }
.empty-copy { margin: 20rpx 0 30rpx; color: var(--text-secondary); font-size: 24rpx; line-height: 1.6; }
.empty-actions { display: flex; flex-direction: column; gap: 14rpx; align-items: center; }
.empty-actions .primary-button,
.empty-actions .ghost-button { width: 100%; max-width: 420rpx; }
.ghost-button {
  height: 82rpx;
  margin: 0;
  padding: 0 28rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(217, 142, 20, .36);
  background: rgba(245, 179, 54, .12);
  color: #9e5d06;
  font-size: 24rpx;
  font-weight: 680;
  line-height: 82rpx;
}
.ghost-button::after { border: 0; }
.ghost-button:active { transform: scale(.97); }

/* 收藏单词 & 阅读错题卡片 */
.fav-hub-banner {
  display: flex;
  align-items: center;
  gap: 16rpx;
  width: 100%;
  margin: 0 0 20rpx;
  padding: 20rpx 24rpx;
  text-align: left;
  border-color: rgba(234, 179, 8, .36);
  background-image: linear-gradient(135deg, rgba(250, 204, 21, .14), rgba(245, 158, 11, .05) 68%, transparent);
  color: inherit;
  transition: transform 120ms ease, opacity 140ms ease;
}
.fav-hub-banner::after { border: 0; }
.fav-hub-banner:active { transform: scale(.985); }
.fav-hub-banner-icon {
  flex: 0 0 auto;
  width: 56rpx;
  height: 56rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 18rpx;
  background: rgba(250, 204, 21, .22);
  color: #b45309;
}
.fav-hub-banner-copy { flex: 1; min-width: 0; }
.fav-hub-banner-title { font-size: 25rpx; font-weight: 740; color: var(--text); line-height: 1.3; }
.fav-hub-banner-sub { margin-top: 4rpx; font-size: 20rpx; color: var(--text-secondary); line-height: 1.4; }
.fav-hub-banner-cta {
  flex: 0 0 auto;
  padding: 8rpx 18rpx;
  border-radius: 999rpx;
  background: linear-gradient(135deg, #eab308, #f59e0b);
  color: #1f1600;
  font-size: 20rpx;
  font-weight: 720;
  line-height: 1.35;
}
.loc-tag {
  display: inline-flex;
  align-items: center;
  padding: 3rpx 12rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), .26);
  background: rgba(var(--accent-rgb), .10);
  color: var(--accent-ink);
  font-size: 18rpx;
  font-weight: 700;
  line-height: 1.35;
}
.fav-note-box {
  display: flex;
  align-items: flex-start;
  gap: 10rpx;
  margin-top: 14rpx;
  padding: 10rpx 14rpx;
  border-radius: 14rpx;
  border: 1rpx solid rgba(234, 179, 8, .28);
  background: rgba(250, 204, 21, .10);
  font-size: 21rpx;
  line-height: 1.48;
}
.fav-note-tag {
  flex: 0 0 auto;
  color: #a16207;
  font-weight: 740;
}
.fav-note-text {
  flex: 1;
  min-width: 0;
  color: var(--text-secondary);
  word-break: break-word;
}
.jump-word-btn,
.jump-exam-btn {
  display: inline-flex;
  align-items: center;
  height: 52rpx;
  margin: 0;
  padding: 0 18rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), .32);
  background: rgba(var(--accent-rgb), .12);
  color: var(--accent-ink);
  font-size: 19rpx;
  font-weight: 700;
  line-height: 52rpx;
  white-space: nowrap;
  transition: transform 120ms ease, opacity 140ms ease;
}
.jump-word-btn::after,
.jump-exam-btn::after { border: 0; }
.jump-word-btn:active,
.jump-exam-btn:active { transform: scale(.94); }
.remove-button.is-unfav {
  color: #d97706;
  background: rgba(250, 204, 21, .16);
}
.exam-wrong-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14rpx;
}
.exam-passage-title {
  flex: 1;
  min-width: 0;
  color: var(--text);
  font-size: 27rpx;
  font-weight: 740;
  line-height: 1.38;
  word-break: break-word;
}
.exam-type-badge {
  flex: 0 0 auto;
  padding: 4rpx 14rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(79, 70, 229, .28);
  background: rgba(79, 70, 229, .12);
  color: #4338ca;
  font-size: 18rpx;
  font-weight: 720;
  line-height: 1.35;
}
.exam-stem {
  margin-top: 14rpx;
  color: var(--text);
  font-size: 25rpx;
  font-weight: 600;
  line-height: 1.5;
  word-break: break-word;
}
.exam-evidence {
  display: flex;
  flex-direction: column;
  gap: 6rpx;
  margin-top: 14rpx;
  padding: 12rpx 16rpx;
  border-radius: 14rpx;
  border-left: 4rpx solid rgba(79, 70, 229, .55);
  background: var(--surface-soft);
}
.exam-evidence-label {
  color: var(--text-secondary);
  font-size: 18rpx;
  font-weight: 720;
}
.exam-evidence-text {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  overflow: hidden;
  color: var(--text-secondary);
  font-size: 21rpx;
  line-height: 1.52;
  word-break: break-word;
}
</style>

<style>
/* 全局主题 / 壁纸 / 玻璃关闭 / 平板覆盖：必须放在非 scoped 块，并用 .mistakes-page 限定作用域 */
html[data-theme="dark"] .mistakes-page .wanted-card,
html.has-photo.photo-dark .mistakes-page .wanted-card {
  border-color: rgba(255, 130, 149, .30);
  background-image: linear-gradient(135deg, rgba(255, 110, 136, .16), rgba(245, 152, 66, .10) 58%, transparent);
}
html[data-theme="dark"] .mistakes-page .wanted-badge,
html.has-photo.photo-dark .mistakes-page .wanted-badge {
  background: rgba(255, 118, 142, .22);
  color: #ffb2bf;
}
html[data-theme="dark"] .mistakes-page .wanted-stat.is-nemesis .stat-num,
html.has-photo.photo-dark .mistakes-page .wanted-stat.is-nemesis .stat-num { color: #ff8ea1; }
html[data-theme="dark"] .mistakes-page .wanted-stat.is-habitual .stat-num,
html.has-photo.photo-dark .mistakes-page .wanted-stat.is-habitual .stat-num { color: #ffb36b; }
html[data-theme="dark"] .mistakes-page .stubborn-badge.is-watch,
html.has-photo.photo-dark .mistakes-page .stubborn-badge.is-watch {
  background: rgba(239, 189, 107, .20);
  border-color: rgba(239, 189, 107, .34);
  color: #f6cf8a;
}
html[data-theme="dark"] .mistakes-page .stubborn-badge.is-habitual,
html.has-photo.photo-dark .mistakes-page .stubborn-badge.is-habitual {
  background: rgba(251, 146, 60, .24);
  border-color: rgba(251, 146, 60, .42);
  color: #ffc085;
}
html[data-theme="dark"] .mistakes-page .stubborn-badge.is-nemesis,
html.has-photo.photo-dark .mistakes-page .stubborn-badge.is-nemesis {
  background: rgba(255, 112, 136, .26);
  border-color: rgba(255, 112, 136, .46);
  color: #ffb0be;
}

html[data-theme="dark"] .mistakes-page .rare-entry,
html.has-photo.photo-dark .mistakes-page .rare-entry {
  border-color: rgba(245, 189, 86, .34);
  background-image: linear-gradient(135deg, rgba(245, 189, 86, .16), rgba(217, 119, 6, .08) 68%, transparent);
}
html[data-theme="dark"] .mistakes-page .rare-entry-icon,
html.has-photo.photo-dark .mistakes-page .rare-entry-icon {
  background: rgba(245, 189, 86, .22);
  color: #fcd380;
}
html[data-theme="dark"] .mistakes-page .rare-entry-count,
html.has-photo.photo-dark .mistakes-page .rare-entry-count,
html[data-theme="dark"] .mistakes-page .rare-badge,
html.has-photo.photo-dark .mistakes-page .rare-badge {
  background: rgba(245, 189, 86, .22);
  border-color: rgba(245, 189, 86, .38);
  color: #fcd88f;
}
html[data-theme="dark"] .mistakes-page .rare-entry-cta,
html.has-photo.photo-dark .mistakes-page .rare-entry-cta {
  background: linear-gradient(135deg, #f2b441, #e8972c);
  color: #1c1917;
}
html[data-theme="dark"] .mistakes-page .mistake-rare-hint,
html.has-photo.photo-dark .mistakes-page .mistake-rare-hint {
  background: rgba(245, 189, 86, .12);
  border-color: rgba(245, 189, 86, .26);
}
html[data-theme="dark"] .mistakes-page .rare-hint-tag,
html.has-photo.photo-dark .mistakes-page .rare-hint-tag {
  color: #fcd380;
}
html[data-theme="dark"] .mistakes-page .ghost-button,
html.has-photo.photo-dark .mistakes-page .ghost-button {
  border-color: rgba(245, 189, 86, .36);
  background: rgba(245, 189, 86, .14);
  color: #fcd88f;
}
html[data-theme="dark"] .mistakes-page .mistake-tool-btn.is-story,
html.has-photo.photo-dark .mistakes-page .mistake-tool-btn.is-story {
  border-color: rgba(167, 139, 250, .40);
  background: rgba(139, 92, 246, .20);
  color: #ddd6fe;
}
html[data-theme="dark"] .mistakes-page .mistake-ai-btn,
html.has-photo.photo-dark .mistakes-page .mistake-ai-btn {
  border-color: rgba(var(--accent-rgb), .38);
  background: rgba(var(--accent-rgb), .18);
  color: var(--accent-ink);
}
html[data-theme="dark"] .mistakes-page .mistake-ai-btn.has-note,
html.has-photo.photo-dark .mistakes-page .mistake-ai-btn.has-note,
html[data-theme="dark"] .mistakes-page .pair-ai-btn.has-note,
html.has-photo.photo-dark .mistakes-page .pair-ai-btn.has-note {
  border-color: rgba(167, 139, 250, .52);
  background: rgba(139, 92, 246, .26);
  color: #ddd6fe;
}
html[data-theme="dark"] .mistakes-page .pair-ai-btn,
html.has-photo.photo-dark .mistakes-page .pair-ai-btn,
html[data-theme="dark"] .mistakes-page .pair-compare-ai-btn,
html.has-photo.photo-dark .mistakes-page .pair-compare-ai-btn {
  border-color: rgba(var(--accent-rgb), .40);
  background: rgba(var(--accent-rgb), .18);
  color: var(--accent-ink);
}
html[data-theme="dark"] .mistakes-page .fav-hub-btn,
html.has-photo.photo-dark .mistakes-page .fav-hub-btn {
  border-color: rgba(250, 204, 21, .44);
  background: rgba(250, 204, 21, .18);
  color: #fde047;
}
html[data-theme="dark"] .mistakes-page .mistake-fav-btn.on,
html.has-photo.photo-dark .mistakes-page .mistake-fav-btn.on {
  border-color: rgba(250, 204, 21, .48);
  background: rgba(250, 204, 21, .20);
  color: #fde047;
}
html[data-theme="dark"] .mistakes-page .fav-hub-banner,
html.has-photo.photo-dark .mistakes-page .fav-hub-banner {
  border-color: rgba(250, 204, 21, .34);
  background-image: linear-gradient(135deg, rgba(250, 204, 21, .16), rgba(245, 158, 11, .07) 68%, transparent);
}
html[data-theme="dark"] .mistakes-page .fav-hub-banner-icon,
html.has-photo.photo-dark .mistakes-page .fav-hub-banner-icon {
  background: rgba(250, 204, 21, .24);
  color: #fde047;
}
html[data-theme="dark"] .mistakes-page .fav-hub-banner-cta,
html.has-photo.photo-dark .mistakes-page .fav-hub-banner-cta {
  background: linear-gradient(135deg, #facc15, #f59e0b);
  color: #1c1917;
}
html[data-theme="dark"] .mistakes-page .mistake-card.is-temp-burning,
html.has-photo.photo-dark .mistakes-page .mistake-card.is-temp-burning {
  box-shadow: inset 0 4rpx 0 rgba(251, 146, 60, 0.78), inset 0 12rpx 26rpx -16rpx rgba(249, 115, 22, 0.42);
  background-image: linear-gradient(180deg, rgba(249, 115, 22, 0.14), transparent 46%);
}
html[data-theme="dark"] .mistakes-page .mistake-card.is-temp-frozen,
html.has-photo.photo-dark .mistakes-page .mistake-card.is-temp-frozen {
  box-shadow: inset 0 4rpx 0 rgba(96, 165, 250, 0.84), inset 0 12rpx 26rpx -16rpx rgba(96, 165, 250, 0.46);
  background-image: linear-gradient(180deg, rgba(96, 165, 250, 0.16), transparent 46%);
}

html[data-theme="dark"] .mistakes-page .confusable-hero,
html.has-photo.photo-dark .mistakes-page .confusable-hero {
  border-color: rgba(130, 166, 255, .32);
  background-image: linear-gradient(135deg, rgba(96, 140, 245, .16), rgba(160, 118, 250, .10) 60%, transparent);
}
html[data-theme="dark"] .mistakes-page .hero-stat.is-twin .stat-num,
html.has-photo.photo-dark .mistakes-page .hero-stat.is-twin .stat-num {
  color: #ffb878;
}
html[data-theme="dark"] .mistakes-page .twin-badge.is-twin,
html.has-photo.photo-dark .mistakes-page .twin-badge.is-twin {
  background: rgba(251, 146, 60, .24);
  border-color: rgba(251, 146, 60, .42);
  color: #ffc890;
}
html[data-theme="dark"] .mistakes-page .diff-diff,
html.has-photo.photo-dark .mistakes-page .diff-diff {
  background: rgba(251, 146, 60, .26);
  color: #ffd09a;
}
html[data-theme="dark"] .mistakes-page .confusable-empty-banner,
html.has-photo.photo-dark .mistakes-page .confusable-empty-banner {
  border-color: rgba(130, 166, 255, .30);
  background-image: linear-gradient(135deg, rgba(96, 140, 245, .14), rgba(160, 118, 250, .08) 65%, transparent);
}
html[data-theme="dark"] .mistakes-page .curated-tip,
html.has-photo.photo-dark .mistakes-page .curated-tip {
  border-color: rgba(130, 166, 255, .28);
  background: rgba(96, 140, 245, .14);
}
html.glass-off .mistakes-page .confusable-empty-banner {
  background-color: var(--surface);
  background-image: none;
}
html.is-wide .mistakes-page .curated-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18rpx;
  align-items: start;
}
html.is-wide .mistakes-page .curated-card { min-width: 0; }
html[data-theme="dark"] .mistakes-page .mistake-total.is-favorites,
html.has-photo.photo-dark .mistakes-page .mistake-total.is-favorites {
  color: #fde047;
}
html[data-theme="dark"] .mistakes-page .mistake-total.is-exam,
html.has-photo.photo-dark .mistakes-page .mistake-total.is-exam {
  color: #a5b4fc;
}
html[data-theme="dark"] .mistakes-page .fav-note-box,
html.has-photo.photo-dark .mistakes-page .fav-note-box {
  border-color: rgba(250, 204, 21, .30);
  background: rgba(250, 204, 21, .12);
}
html[data-theme="dark"] .mistakes-page .fav-note-tag,
html.has-photo.photo-dark .mistakes-page .fav-note-tag {
  color: #fde047;
}
html[data-theme="dark"] .mistakes-page .remove-button.is-unfav,
html.has-photo.photo-dark .mistakes-page .remove-button.is-unfav {
  color: #fde047;
  background: rgba(250, 204, 21, .18);
}
html[data-theme="dark"] .mistakes-page .exam-type-badge,
html.has-photo.photo-dark .mistakes-page .exam-type-badge {
  border-color: rgba(129, 140, 248, .38);
  background: rgba(99, 102, 241, .22);
  color: #c7d2fe;
}
html[data-theme="dark"] .mistakes-page .jump-word-btn,
html.has-photo.photo-dark .mistakes-page .jump-word-btn,
html[data-theme="dark"] .mistakes-page .jump-exam-btn,
html.has-photo.photo-dark .mistakes-page .jump-exam-btn {
  border-color: rgba(var(--accent-rgb), .38);
  background: rgba(var(--accent-rgb), .18);
  color: var(--accent-ink);
}
.mistakes-page .loc-tag.is-tier-extended {
  padding: 2rpx 12rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(99, 102, 241, .34);
  background: rgba(99, 102, 241, .14);
  color: #4f46e5;
  font-weight: 720;
}
.mistakes-page .loc-tag.is-tier-beyond {
  padding: 2rpx 12rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(217, 119, 6, .36);
  background: rgba(217, 119, 6, .14);
  color: #b45309;
  font-weight: 720;
}
html[data-theme="dark"] .mistakes-page .loc-tag.is-tier-extended,
html.has-photo.photo-dark .mistakes-page .loc-tag.is-tier-extended {
  background: rgba(99, 102, 241, .24);
  border-color: rgba(129, 140, 248, .46);
  color: #a5b4fc;
}
html[data-theme="dark"] .mistakes-page .loc-tag.is-tier-beyond,
html.has-photo.photo-dark .mistakes-page .loc-tag.is-tier-beyond {
  background: rgba(217, 119, 6, .24);
  border-color: rgba(251, 191, 36, .46);
  color: #fcd34d;
}

/* 关闭玻璃质感：保留实底卡片可读性 */
html.glass-off .mistakes-page .wanted-card,
html.glass-off .mistakes-page .rare-entry,
html.glass-off .mistakes-page .confusable-hero,
html.glass-off .mistakes-page .fav-hub-banner {
  background-color: var(--surface);
  background-image: none;
}

/* 平板布局 */
html.is-wide .mistakes-page .mistakes-tabs,
html.is-wide .mistakes-page .mistakes-global-search { max-width: 680px; }
html.is-wide .mistakes-page .mistakes-tab {
  flex-direction: row;
  gap: 8rpx;
  height: 64rpx;
  font-size: 22rpx;
}
html.is-wide .mistakes-page .mistake-list,
html.is-wide .mistakes-page .confusable-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 20rpx;
  align-items: start;
}
html.is-wide .mistakes-page .mistake-card,
html.is-wide .mistakes-page .confusable-card { min-width: 0; }
html.is-wide .mistakes-page .practice-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24rpx;
}
html.is-wide .mistakes-page .practice-button {
  width: auto;
  min-width: 220rpx;
  margin-top: 0;
  padding-left: 32rpx;
  padding-right: 32rpx;
}
html.is-wide .mistakes-page .wanted-card {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  grid-template-areas:
    "head stats"
    "copy stats"
    "btn btn";
  align-items: center;
  gap: 12rpx 28rpx;
}
html.is-wide .mistakes-page .wanted-head { grid-area: head; }
html.is-wide .mistakes-page .wanted-copy { grid-area: copy; margin-top: 0; }
html.is-wide .mistakes-page .wanted-stats { grid-area: stats; min-width: 340px; margin-top: 0; }
html.is-wide .mistakes-page .wanted-button { grid-area: btn; width: auto; justify-self: end; min-width: 220rpx; margin-top: 6rpx; }
html.is-wide .mistakes-page .confusable-hero {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  grid-template-areas:
    "copy stats"
    "btn btn";
  align-items: center;
  gap: 14rpx 28rpx;
}
html.is-wide .mistakes-page .hero-copy-wrap { grid-area: copy; }
html.is-wide .mistakes-page .hero-stats { grid-area: stats; min-width: 260px; margin-top: 0; }
html.is-wide .mistakes-page .hero-button { grid-area: btn; width: auto; justify-self: end; min-width: 220rpx; margin-top: 4rpx; }
</style>
