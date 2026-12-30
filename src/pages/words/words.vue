<template>
  <view class="page words-page">
    <view class="page-content">
      <view class="top-bar">
        <button class="icon-button" aria-label="返回" @click="goBack"><AppIcon name="back" :size="25" /></button>
        <view class="words-heading">
          <view class="top-title">看单词</view>
          <view class="top-subtitle">{{ headerSubtitle }}</view>
        </view>
        <view class="words-top-actions">
          <button
            class="fav-link-button"
            aria-label="打开收藏夹与 AI 助记本"
            @click="openFavoritesPage"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
            </svg>
            <text>收藏夹</text>
          </button>
          <button
            class="radio-link-button"
            aria-label="打开听词电台磨耳朵"
            @click="openRadio"
          >
            <AppIcon name="music" :size="15" />
            <text>磨耳朵</text>
          </button>
          <button
            v-if="!isSearching && learnTab === 'unlearned' && view === 'list'"
            class="shuffle-button"
            :class="{ on: shuffled }"
            :aria-label="shuffled ? '切回按顺序排列' : '随机打乱顺序'"
            @click="toggleShuffle"
          >
            <AppIcon name="shuffle" :size="15" />
            <text>{{ shuffled ? '随机中' : '乱序' }}</text>
          </button>
        </view>
      </view>

      <!-- 顶部主切换胶囊：未学会（默认） / 已学会 -->
      <view v-if="!isSearching" class="learn-tabs" role="tablist" aria-label="学习状态切换">
        <button
          class="learn-tab"
          :class="{ on: learnTab === 'unlearned' }"
          role="tab"
          :aria-selected="learnTab === 'unlearned'"
          @click="setLearnTab('unlearned')"
        >
          <text class="learn-tab-label">未学会</text>
          <text class="learn-tab-count serif">{{ unlearnedCount }}</text>
        </button>
        <button
          class="learn-tab is-known"
          :class="{ on: learnTab === 'known' }"
          role="tab"
          :aria-selected="learnTab === 'known'"
          @click="setLearnTab('known')"
        >
          <text class="learn-tab-label">已学会</text>
          <text class="learn-tab-count serif">{{ knownCount }}</text>
        </button>
      </view>

      <!-- 跨单元全局搜索框（支持英文前缀/子串或中文释义） -->
      <view class="search-bar glass-card">
        <view class="search-icon" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.8-3.8" />
          </svg>
        </view>
        <input
          v-model="searchQuery"
          class="search-input"
          type="text"
          confirm-type="search"
          :placeholder="`搜索英文或中文释义（全库 ${allSearchableWords.length} 词）`"
          aria-label="跨单元全局搜索单词"
        />
        <button
          v-if="searchQuery"
          class="search-clear"
          aria-label="清空搜索"
          @click="clearSearch"
        >
          <AppIcon name="close" :size="14" />
        </button>
      </view>

      <!-- 全局搜索结果视图 -->
      <view v-if="isSearching" class="word-browser search-browser">
        <view class="search-status glass-card">
          <view class="search-status-copy">
            <text class="search-status-title">全库匹配 {{ searchResults.length }} 词</text>
            <text class="search-status-sub">
              {{ maskMode !== 'none' ? '轻点词行临时揭晓，再点恢复遮挡' : `跨全部 ${allSearchableWords.length} 词实时匹配 · 按相关度排序` }}
            </text>
          </view>
          <button class="search-exit-btn" @click="clearSearch">返回词表</button>
        </view>

        <view class="words-controls search-controls">
          <view class="mask-pills" role="group" aria-label="遮挡自测模式">
            <button
              v-for="opt in MASK_MODE_OPTIONS"
              :key="opt.value"
              class="control-pill mask-pill"
              :class="{ on: maskMode === opt.value }"
              :aria-pressed="maskMode === opt.value"
              @click="setMaskMode(opt.value)"
            >
              {{ opt.label }}
            </button>
          </view>
        </view>

        <view class="word-sheet">
          <view
            v-for="(row, index) in searchRows"
            :key="row.word.id"
            class="word-row"
            :class="[
              `is-temp-${row.temp.level}`,
              {
                'has-temp': row.temp.level !== 'unlearned',
                'has-rare': !!row.rare,
                'is-expanded': row.rare && expandedRareId === row.word.id,
                'is-maskable': maskMode !== 'none',
                'is-revealed': isRowRevealed(row.word.id),
                'is-known-row': row.isKnown
              }
            ]"
            :style="rowTempStyle(row.temp)"
            @click="onRowTap(row)"
          >
            <text class="row-no serif">{{ index + 1 }}</text>
            <view class="row-copy">
              <view class="row-head">
                <view
                  class="row-mask-wrap row-en-wrap"
                  :class="{ 'is-masked': isEnMasked(row.word.id) }"
                >
                  <view class="row-mask-content row-en-content">
                    <text class="row-word serif">{{ row.word.word }}</text>
                    <text v-if="row.word.phonetic" class="row-phonetic serif">{{ row.word.phonetic }}</text>
                  </view>
                  <view v-if="maskMode === 'en'" class="mask-cover" aria-hidden="true">
                    <text class="mask-cover-text">轻点揭晓</text>
                  </view>
                </view>
                <text
                  class="row-loc-badge"
                  :class="wordTierClass(row.word)"
                >{{ formatWordLoc(row.word) }}</text>
                <text
                  v-if="row.temp.level !== 'unlearned'"
                  class="row-temp-badge"
                  :class="`is-${row.temp.level}`"
                  :style="{
                    color: row.temp.color,
                    background: row.temp.bgColor,
                    borderColor: row.temp.borderColor
                  }"
                >
                  {{ row.temp.icon }} {{ row.temp.score }}° {{ row.temp.label }}
                </text>
                <text v-if="row.rare" class="row-rare-badge">僻义</text>
                <text
                  v-if="row.badge.level !== 'none'"
                  class="row-wrong-badge"
                  :class="`is-${row.badge.level}`"
                >
                  {{ row.badge.label }}
                </text>
                <text v-if="row.isKnown" class="row-known-tag">已学会</text>
              </view>
              <view
                class="row-mask-wrap row-meaning-wrap"
                :class="{ 'is-masked': isZhMasked(row.word.id) }"
              >
                <view class="row-mask-content">
                  <view class="row-meaning">
                    <text v-if="row.word.pos" class="row-pos">{{ row.word.pos }}</text>{{ row.word.meaning }}
                  </view>
                  <view v-if="row.rare" class="row-rare-box">
                    <view class="row-rare-line" @click.stop="onRareLineTap(row.word.id)">
                      <text class="row-rare-label">考研常考：</text>
                      <text class="row-rare-highlight">{{ row.rare.highlight }}</text>
                      <text class="row-rare-toggle">{{ expandedRareId === row.word.id ? '收起' : '避坑' }}</text>
                    </view>
                    <view v-if="expandedRareId === row.word.id" class="row-rare-detail">
                      熟义：{{ row.rare.common }} → 考研常考：{{ row.rare.highlight }} · {{ row.rare.tip }}
                    </view>
                  </view>
                </view>
                <view v-if="maskMode === 'zh'" class="mask-cover" aria-hidden="true">
                  <text class="mask-cover-text">轻点揭晓</text>
                </view>
              </view>
              <view v-if="editingNoteWordId === row.word.id" class="row-note-editor" @click.stop>
                <input
                  v-model="noteDraft"
                  class="row-note-input"
                  type="text"
                  maxlength="200"
                  confirm-type="done"
                  placeholder="写一句助记笔记（最多 200 字）"
                  :aria-label="`${row.word.word} 助记笔记`"
                  @confirm="saveNote(row.word)"
                />
                <button class="row-note-act is-save" @click.stop="saveNote(row.word)">保存</button>
                <button class="row-note-act is-cancel" @click.stop="cancelNoteEditor">取消</button>
              </view>
              <view
                v-else-if="favoriteNoteOf(row.word.id)"
                class="row-note-preview"
                @click.stop="openNoteEditor(row.word)"
              >
                <text class="row-note-tag">笔记</text>
                <text class="row-note-text">{{ favoriteNoteOf(row.word.id) }}</text>
              </view>
              <button
                v-else-if="store.isWordFavorite(row.word.id)"
                class="row-note-add"
                @click.stop="openNoteEditor(row.word)"
              >
                + 添加助记笔记
              </button>
            </view>
            <view class="row-actions">
              <view class="row-actions-top">
                <button
                  class="row-fav"
                  :class="{ on: store.isWordFavorite(row.word.id) }"
                  :aria-label="store.isWordFavorite(row.word.id) ? `取消收藏 ${row.word.word}` : `收藏 ${row.word.word}`"
                  :aria-pressed="store.isWordFavorite(row.word.id)"
                  @click.stop="toggleFavorite(row.word)"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" :fill="store.isWordFavorite(row.word.id) ? 'currentColor' : 'none'" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                  </svg>
                </button>
                <button
                  class="row-sound"
                  :aria-label="`播放 ${row.word.word} 发音`"
                  @click.stop="playWord(row.word.word)"
                >
                  <AppIcon name="volume" :size="19" />
                </button>
              </view>
              <view class="row-actions-bottom">
                <button
                  v-if="!row.isKnown"
                  class="row-known-btn is-mark"
                  :aria-label="`将 ${row.word.word} 标为已学会`"
                  @click.stop="markKnown(row.word)"
                >
                  <text>✓ 已会</text>
                </button>
                <button
                  v-else
                  class="row-known-btn is-unmark"
                  :aria-label="`将 ${row.word.word} 移回未学会`"
                  @click.stop="unmarkKnown(row.word)"
                >
                  <text>↺ 移回</text>
                </button>
                <button
                  v-if="isCustomWord(row.word)"
                  class="row-tier-switch-btn"
                  :aria-label="`将 ${row.word.word} 切换为${row.word.tier === 'beyond' ? '扩展词' : '超纲词'}`"
                  @click.stop="toggleCustomTier(row.word)"
                >
                  <text>{{ row.word.tier === 'beyond' ? '→ 扩展词' : '→ 超纲词' }}</text>
                </button>
                <button
                  class="row-ai-btn"
                  :class="{ 'has-note': row.hasAiNote }"
                  :aria-label="`AI 助记 ${row.word.word}`"
                  @click.stop="openAiHelper(row.word)"
                >
                  <AppIcon name="sparkles" :size="13" />
                  <text class="row-ai-text">{{ row.hasAiNote ? '有助记' : 'AI 助记' }}</text>
                </button>
              </view>
            </view>
          </view>
          <view v-if="!searchRows.length" class="row-empty">全库未找到与「{{ trimmedQuery }}」匹配的单词</view>
        </view>
        <view class="footer-note">清空搜索框即可无缝回到原 Unit / Lesson 视图</view>
      </view>

      <!-- 已学会单词专属视图 -->
      <view v-else-if="learnTab === 'known'" class="word-browser known-browser">
        <view class="known-summary glass-card fade-up">
          <view class="summary-copy-wrap">
            <view class="summary-title">已学会单词 · {{ knownCount }} 词</view>
            <view class="summary-copy">
              {{ knownRows.length > 0
                ? `当前筛选展示 ${knownRows.length} 词；在学习/测验中若答错，会自动移回「未学会」。`
                : (knownCount > 0 ? '当前筛选下没有匹配的已学会词。' : '还没有标为已学会的单词；在「未学会」词卡点「✓ 已会」即可收拢于此。')
              }}
            </view>
          </view>
          <button
            class="known-fav-link"
            aria-label="打开收藏夹"
            @click="openFavoritesPage"
          >
            <text>⭐ 收藏夹</text>
          </button>
        </view>

        <view v-if="knownCount > 0" class="known-filter-box">
          <view class="known-search-bar glass-card">
            <input
              v-model="knownQuery"
              class="known-search-input"
              type="text"
              confirm-type="search"
              placeholder="在已学会词中筛选英文或释义…"
              aria-label="筛选已学会单词"
            />
            <button
              v-if="knownQuery"
              class="search-clear"
              aria-label="清空已学会筛选"
              @click="knownQuery = ''"
            >
              <AppIcon name="close" :size="14" />
            </button>
          </view>

          <scroll-view scroll-x class="unit-scroll known-unit-scroll" :show-scrollbar="false">
            <view class="unit-list">
              <button
                class="unit-chip known-unit-chip"
                :class="{ active: knownUnitFilter === 'all' }"
                @click="knownUnitFilter = 'all'"
              >
                全部 {{ knownCount }}
              </button>
              <button
                v-if="knownCustomCount > 0"
                class="unit-chip known-unit-chip"
                :class="{ active: knownUnitFilter === 'custom' }"
                @click="knownUnitFilter = 'custom'"
              >
                扩展 {{ knownCustomCount }}
              </button>
              <button
                v-for="unit in units"
                :key="`known-u-${unit}`"
                class="unit-chip known-unit-chip"
                :class="{ active: knownUnitFilter === unit, empty: !knownCountByUnit(unit) }"
                @click="knownUnitFilter = unit"
              >
                U{{ unit }} {{ knownCountByUnit(unit) }}
              </button>
            </view>
          </scroll-view>
        </view>

        <view v-if="knownRows.length" class="word-sheet fade-up">
          <view
            v-for="(row, index) in knownRows"
            :id="`word-row-${row.word.id}`"
            :key="`known-${row.word.id}`"
            class="word-row is-known-row"
            :class="[
              `is-temp-${row.temp.level}`,
              {
                'has-temp': row.temp.level !== 'unlearned',
                'has-rare': !!row.rare,
                'is-expanded': row.rare && expandedRareId === row.word.id,
                'is-highlighted': highlightedWordId === row.word.id
              }
            ]"
            :style="rowTempStyle(row.temp)"
            @click="row.rare ? toggleRareDetail(row.word.id) : undefined"
          >
            <text class="row-no serif">{{ index + 1 }}</text>
            <view class="row-copy">
              <view class="row-head">
                <text class="row-word serif">{{ row.word.word }}</text>
                <text v-if="row.word.phonetic" class="row-phonetic serif">{{ row.word.phonetic }}</text>
                <text
                  class="row-loc-badge"
                  :class="wordTierClass(row.word)"
                >{{ formatWordLoc(row.word) }}</text>
                <text
                  v-if="row.temp.level !== 'unlearned'"
                  class="row-temp-badge"
                  :class="`is-${row.temp.level}`"
                  :style="{
                    color: row.temp.color,
                    background: row.temp.bgColor,
                    borderColor: row.temp.borderColor
                  }"
                >
                  {{ row.temp.icon }} {{ row.temp.score }}° {{ row.temp.label }}
                </text>
                <text v-if="row.rare" class="row-rare-badge">僻义</text>
                <text
                  v-if="row.badge.level !== 'none'"
                  class="row-wrong-badge"
                  :class="`is-${row.badge.level}`"
                >
                  {{ row.badge.label }}
                </text>
              </view>
              <view class="row-meaning">
                <text v-if="row.word.pos" class="row-pos">{{ row.word.pos }}</text>{{ row.word.meaning }}
              </view>
              <view v-if="row.rare" class="row-rare-box">
                <view class="row-rare-line" @click.stop="toggleRareDetail(row.word.id)">
                  <text class="row-rare-label">考研常考：</text>
                  <text class="row-rare-highlight">{{ row.rare.highlight }}</text>
                  <text class="row-rare-toggle">{{ expandedRareId === row.word.id ? '收起' : '避坑' }}</text>
                </view>
                <view v-if="expandedRareId === row.word.id" class="row-rare-detail">
                  熟义：{{ row.rare.common }} → 考研常考：{{ row.rare.highlight }} · {{ row.rare.tip }}
                </view>
              </view>
            </view>
            <view class="row-actions">
              <view class="row-actions-top">
                <button
                  class="row-fav"
                  :class="{ on: store.isWordFavorite(row.word.id) }"
                  :aria-label="store.isWordFavorite(row.word.id) ? `取消收藏 ${row.word.word}` : `收藏 ${row.word.word}`"
                  :aria-pressed="store.isWordFavorite(row.word.id)"
                  @click.stop="toggleFavorite(row.word)"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" :fill="store.isWordFavorite(row.word.id) ? 'currentColor' : 'none'" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                  </svg>
                </button>
                <button
                  class="row-sound"
                  :aria-label="`播放 ${row.word.word} 发音`"
                  @click.stop="playWord(row.word.word)"
                >
                  <AppIcon name="volume" :size="19" />
                </button>
              </view>
              <view class="row-actions-bottom">
                <button
                  class="row-known-btn is-unmark"
                  :aria-label="`将 ${row.word.word} 移回未学会`"
                  @click.stop="unmarkKnown(row.word)"
                >
                  <text>↺ 移回未学会</text>
                </button>
                <button
                  class="row-ai-btn"
                  :class="{ 'has-note': row.hasAiNote }"
                  :aria-label="`AI 助记 ${row.word.word}`"
                  @click.stop="openAiHelper(row.word)"
                >
                  <AppIcon name="sparkles" :size="13" />
                  <text class="row-ai-text">{{ row.hasAiNote ? '有助记' : 'AI 助记' }}</text>
                </button>
              </view>
            </view>
          </view>
        </view>
        <view v-else class="known-empty glass-card fade-up">
          <view class="known-empty-title">{{ knownCount > 0 ? '没有匹配的已学会单词' : '还没有标为已学会的单词' }}</view>
          <view class="known-empty-copy">
            {{ knownCount > 0 ? '可以清空筛选词或切换回「全部」Unit 查看。' : '浏览「未学会」词表时，点右侧「✓ 已会」即可把熟词移到这里，答错会自动拉回。' }}
          </view>
          <button class="primary-button known-empty-btn" @click="setLearnTab('unlearned')">去「未学会」看看</button>
        </view>
      </view>

      <!-- 从首页进入先选范围；只保留 Lesson 粒度，一次查看一课 -->
      <template v-else-if="view === 'scope'">
        <view class="scope-card glass-card fade-up">
          <view class="scope-head">
            <view>
              <view class="scope-title">选择要看的课文</view>
              <view class="scope-copy">选择一课查看词义和发音，不写进背诵进度。</view>
            </view>
          </view>

          <view class="scope-actions">
            <text class="scope-picked">当前 Lesson {{ lesson }} · {{ pool.length }} 词</text>
          </view>

          <view class="scope-grid">
            <view v-for="unit in units" :key="unit" class="scope-row">
              <text class="scope-unit">U{{ unit }}</text>
              <view class="scope-lessons">
                <button
                  v-for="item in lessonsOf(unit)"
                  :key="item"
                  class="scope-chip"
                  :class="{ on: item === lesson, done: store.lessonStatus(item).left === 0 }"
                  :aria-pressed="item === lesson"
                  @click="selectLesson(item)"
                >
                  <text class="chip-name">L{{ item }}</text>
                  <text class="chip-sub">{{ store.lessonStatus(item).total }} 词</text>
                </button>
              </view>
            </view>
          </view>

          <button class="primary-button scope-next" @click="openWords">开始看单词 · {{ pool.length }} 词</button>
          <view class="hint">每次从首页进入都会先选范围；看单词不记录成绩，也不改动掌握状态。</view>
        </view>

        <!-- 扩展生词库独立入口卡（2192 核心库零污染） -->
        <view class="custom-lexicon-banner glass-card fade-up" role="button" @click="openCustomView">
          <view class="custom-banner-icon"><AppIcon name="book" :size="24" /></view>
          <view class="custom-banner-copy">
            <view class="custom-banner-title">
              <text>扩展生词库</text>
              <text class="custom-banner-total serif">{{ store.customWordsCount }} 词</text>
            </view>
            <view class="custom-banner-sub">
              <text class="custom-tier-chip is-tier-extended">扩展词 {{ store.extendedWordsCount }}</text>
              <text class="custom-tier-chip is-tier-beyond">超纲词 {{ store.beyondWordsCount }}</text>
              <text class="custom-banner-note">独立存放 · 不计入 2192 核心库</text>
            </view>
          </view>
          <view class="custom-banner-actions">
            <button
              v-if="store.customWordsCount > 0"
              class="custom-banner-study"
              aria-label="刷扩展生词"
              @click.stop="startCustomPractice()"
            >刷词</button>
            <text class="custom-banner-cta">查看 ›</text>
          </view>
        </view>

        <!-- 熟词僻义攻坚直达入口 -->
        <button class="rare-banner glass-card fade-up" @click="startRarePractice">
          <view class="rare-banner-icon"><AppIcon name="sparkles" :size="24" /></view>
          <view class="rare-banner-copy">
            <view class="rare-banner-title">
              <text>熟词僻义攻坚（{{ rareCount }} 词）</text>
              <text class="rare-banner-badge">真题高频</text>
            </view>
            <view class="rare-banner-sub">集中攻克阅读里最容易“认识却译错”的熟词生义与避坑提示。</view>
          </view>
          <text class="rare-banner-cta">去攻坚</text>
        </button>
      </template>

      <!-- 扩展生词库专属视图（支持全部/扩展词/超纲词筛选与一键手动切换分类） -->
      <view v-else-if="view === 'custom'" class="word-browser custom-browser">
        <view class="custom-summary glass-card fade-up">
          <view class="summary-copy-wrap">
            <view class="summary-title">扩展生词库 · {{ store.customWordsCount }} 词</view>
            <view class="summary-copy">
              扩展词 {{ store.extendedWordsCount }} · 超纲词 {{ store.beyondWordsCount }} · 独立于 2192 核心词库，可随时切换分类或专练。
            </view>
          </view>
          <view v-if="store.customWordsCount > 0" class="custom-summary-acts">
            <button class="custom-action-btn is-primary" @click="startCustomPractice(customTierFilter)">
              <AppIcon name="book" :size="14" />
              <text>刷{{ customTierFilter === 'extended' ? '扩展词' : customTierFilter === 'beyond' ? '超纲词' : '扩展生词' }}</text>
            </button>
            <button class="custom-action-btn is-radio" @click="openCustomRadio">
              <AppIcon name="music" :size="14" />
              <text>电台磨耳朵</text>
            </button>
          </view>
        </view>

        <view class="words-controls custom-controls">
          <view class="custom-tier-pills" role="group" aria-label="扩展词分类筛选">
            <button
              class="control-pill custom-filter-pill"
              :class="{ on: customTierFilter === 'all' }"
              :aria-pressed="customTierFilter === 'all'"
              @click="customTierFilter = 'all'"
            >
              <text>全部</text>
              <text class="fav-pill-count serif">{{ store.customWordsCount }}</text>
            </button>
            <button
              class="control-pill custom-filter-pill is-tier-extended"
              :class="{ on: customTierFilter === 'extended' }"
              :aria-pressed="customTierFilter === 'extended'"
              @click="customTierFilter = 'extended'"
            >
              <text>扩展词</text>
              <text class="fav-pill-count serif">{{ store.extendedWordsCount }}</text>
            </button>
            <button
              class="control-pill custom-filter-pill is-tier-beyond"
              :class="{ on: customTierFilter === 'beyond' }"
              :aria-pressed="customTierFilter === 'beyond'"
              @click="customTierFilter = 'beyond'"
            >
              <text>超纲词</text>
              <text class="fav-pill-count serif">{{ store.beyondWordsCount }}</text>
            </button>
          </view>
          <view class="mask-pills" role="group" aria-label="遮挡自测模式">
            <button
              v-for="opt in MASK_MODE_OPTIONS"
              :key="opt.value"
              class="control-pill mask-pill"
              :class="{ on: maskMode === opt.value }"
              :aria-pressed="maskMode === opt.value"
              @click="setMaskMode(opt.value)"
            >
              {{ opt.label }}
            </button>
          </view>
        </view>

        <view v-if="customRows.length" class="word-sheet fade-up">
          <view
            v-for="(row, index) in customRows"
            :id="`word-row-${row.word.id}`"
            :key="`custom-${row.word.id}`"
            class="word-row"
            :class="[
              `is-temp-${row.temp.level}`,
              {
                'has-temp': row.temp.level !== 'unlearned',
                'is-maskable': maskMode !== 'none',
                'is-revealed': isRowRevealed(row.word.id),
                'is-highlighted': highlightedWordId === row.word.id,
                'is-known-row': row.isKnown
              }
            ]"
            :style="rowTempStyle(row.temp)"
            @click="onRowTap(row)"
          >
            <text class="row-no serif">{{ index + 1 }}</text>
            <view class="row-copy">
              <view class="row-head">
                <view
                  class="row-mask-wrap row-en-wrap"
                  :class="{ 'is-masked': isEnMasked(row.word.id) }"
                >
                  <view class="row-mask-content row-en-content">
                    <text class="row-word serif">{{ row.word.word }}</text>
                    <text v-if="row.word.phonetic" class="row-phonetic serif">{{ row.word.phonetic }}</text>
                  </view>
                  <view v-if="maskMode === 'en'" class="mask-cover" aria-hidden="true">
                    <text class="mask-cover-text">轻点揭晓</text>
                  </view>
                </view>
                <text
                  class="row-loc-badge"
                  :class="wordTierClass(row.word)"
                >{{ formatWordLoc(row.word) }}</text>
                <text
                  v-if="row.temp.level !== 'unlearned'"
                  class="row-temp-badge"
                  :class="`is-${row.temp.level}`"
                  :style="{
                    color: row.temp.color,
                    background: row.temp.bgColor,
                    borderColor: row.temp.borderColor
                  }"
                >
                  {{ row.temp.icon }} {{ row.temp.score }}° {{ row.temp.label }}
                </text>
                <text
                  v-if="row.badge.level !== 'none'"
                  class="row-wrong-badge"
                  :class="`is-${row.badge.level}`"
                >
                  {{ row.badge.label }}
                </text>
                <text v-if="row.isKnown" class="row-known-tag">已学会</text>
              </view>
              <view
                class="row-mask-wrap row-meaning-wrap"
                :class="{ 'is-masked': isZhMasked(row.word.id) }"
              >
                <view class="row-mask-content">
                  <view class="row-meaning">
                    <text v-if="row.word.pos" class="row-pos">{{ row.word.pos }}</text>{{ row.word.meaning }}
                  </view>
                  <view v-if="row.word.example" class="row-custom-example">
                    <text class="row-custom-label">例句</text>
                    <text class="row-custom-text">{{ row.word.example }}</text>
                  </view>
                  <view v-if="row.word.note" class="row-custom-note">
                    <text class="row-custom-label is-note">备注</text>
                    <text class="row-custom-text">{{ row.word.note }}</text>
                  </view>
                </view>
                <view v-if="maskMode === 'zh'" class="mask-cover" aria-hidden="true">
                  <text class="mask-cover-text">轻点揭晓</text>
                </view>
              </view>
              <view v-if="editingNoteWordId === row.word.id" class="row-note-editor" @click.stop>
                <input
                  v-model="noteDraft"
                  class="row-note-input"
                  type="text"
                  maxlength="200"
                  confirm-type="done"
                  placeholder="写一句助记笔记（最多 200 字）"
                  :aria-label="`${row.word.word} 助记笔记`"
                  @confirm="saveNote(row.word)"
                />
                <button class="row-note-act is-save" @click.stop="saveNote(row.word)">保存</button>
                <button class="row-note-act is-cancel" @click.stop="cancelNoteEditor">取消</button>
              </view>
              <view
                v-else-if="favoriteNoteOf(row.word.id)"
                class="row-note-preview"
                @click.stop="openNoteEditor(row.word)"
              >
                <text class="row-note-tag">笔记</text>
                <text class="row-note-text">{{ favoriteNoteOf(row.word.id) }}</text>
              </view>
            </view>
            <view class="row-actions">
              <view class="row-actions-top">
                <button
                  class="row-fav"
                  :class="{ on: store.isWordFavorite(row.word.id) }"
                  :aria-label="store.isWordFavorite(row.word.id) ? `取消收藏 ${row.word.word}` : `收藏 ${row.word.word}`"
                  :aria-pressed="store.isWordFavorite(row.word.id)"
                  @click.stop="toggleFavorite(row.word)"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" :fill="store.isWordFavorite(row.word.id) ? 'currentColor' : 'none'" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                  </svg>
                </button>
                <button
                  class="row-sound"
                  :aria-label="`播放 ${row.word.word} 发音`"
                  @click.stop="playWord(row.word.word)"
                >
                  <AppIcon name="volume" :size="19" />
                </button>
                <button
                  class="row-del-btn"
                  :aria-label="`删除扩展词 ${row.word.word}`"
                  @click.stop="confirmDeleteCustomWord(row.word)"
                >
                  <AppIcon name="trash" :size="15" />
                </button>
              </view>
              <view class="row-actions-bottom">
                <button
                  class="row-tier-switch-btn"
                  :aria-label="`将 ${row.word.word} 切换为${row.word.tier === 'beyond' ? '扩展词' : '超纲词'}`"
                  @click.stop="toggleCustomTier(row.word)"
                >
                  <text>{{ row.word.tier === 'beyond' ? '切为扩展词' : '切为超纲词' }}</text>
                </button>
                <button
                  v-if="!row.isKnown"
                  class="row-known-btn is-mark"
                  :aria-label="`将 ${row.word.word} 标为已学会`"
                  @click.stop="markKnown(row.word)"
                >
                  <text>✓ 已会</text>
                </button>
                <button
                  v-else
                  class="row-known-btn is-unmark"
                  :aria-label="`将 ${row.word.word} 移回未学会`"
                  @click.stop="unmarkKnown(row.word)"
                >
                  <text>↺ 移回</text>
                </button>
                <button
                  class="row-ai-btn"
                  :class="{ 'has-note': row.hasAiNote }"
                  :aria-label="`AI 助记 ${row.word.word}`"
                  @click.stop="openAiHelper(row.word)"
                >
                  <AppIcon name="sparkles" :size="13" />
                  <text class="row-ai-text">{{ row.hasAiNote ? '有助记' : 'AI 助记' }}</text>
                </button>
              </view>
            </view>
          </view>
        </view>
        <view v-else class="known-empty glass-card fade-up">
          <view class="known-empty-title">
            {{ store.customWordsCount > 0 ? `暂无「${customTierFilter === 'beyond' ? '超纲词' : '扩展词'}」` : '还没有扩展生词' }}
          </view>
          <view class="known-empty-copy">
            {{ store.customWordsCount > 0
              ? '可切换上方筛选胶囊查看全部扩展生词，或点击任意词条上的切换按钮调整分类。'
              : '在 AI 助教查词或拍照扫词时，遇到不在 2192 核心词库中的生词可一键收录于此，独立巩固且零污染核心进度。' }}
          </view>
          <button
            v-if="store.customWordsCount > 0 && customTierFilter !== 'all'"
            class="primary-button known-empty-btn"
            @click="customTierFilter = 'all'"
          >查看全部扩展生词</button>
          <button v-else class="primary-button known-empty-btn" @click="backToScope">返回选课视图</button>
        </view>
      </view>

      <view v-else class="word-browser">
        <scroll-view scroll-x class="unit-scroll" :show-scrollbar="false">
          <view class="unit-list">
            <button v-for="unit in units" :key="unit" class="unit-chip" :class="{ active: unit === activeUnit }" @click="selectUnit(unit)">Unit {{ unit }}</button>
          </view>
        </scroll-view>

        <scroll-view scroll-x class="unit-scroll lesson-scroll" :show-scrollbar="false">
          <view class="unit-list">
            <button
              v-for="item in lessons"
              :key="item"
              class="unit-chip lesson-chip"
              :class="{ active: item === lesson, done: !!store.scopeTimes[`lesson:${item}`] }"
              @click="selectLesson(item)"
            >
              Lesson {{ item }}
              <text class="chip-left">{{ store.lessonStatus(item).left }}</text>
            </button>
          </view>
        </scroll-view>

        <view class="words-summary glass-card fade-up">
          <view class="summary-copy-wrap">
            <view class="summary-title">{{ onlyFavorite ? '收藏单词 · 跨课汇总' : '先看一遍，再去做题' }}</view>
            <view class="summary-copy">
              {{ onlyFavorite
                ? `当前共收藏 ${displayRows.length} 个词（${sortLabel}）；点星标取消收藏，点笔记可编辑助记。`
                : `未学会 ${displayRows.length} / 本课共 ${pool.length} 词（已会 ${lessonKnownCount} 词 · ${sortLabel}${filterSuffix}）；点「✓ 已会」可收拢熟词。`
              }}
            </view>
          </view>
          <view class="summary-side">
            <view class="summary-order" :class="{ on: sortMode !== 'order' }">{{ sortShortLabel }}</view>
            <button class="summary-rare-link" @click="startRarePractice">僻义攻坚 {{ rareCount }} 词</button>
          </view>
        </view>

        <view class="words-controls">
          <view class="sort-pills">
            <button
              class="control-pill"
              :class="{ on: sortMode === 'order' }"
              :aria-pressed="sortMode === 'order'"
              @click="setSortMode('order')"
            >
              顺序
            </button>
            <button
              class="control-pill"
              :class="{ on: sortMode === 'shuffle' }"
              :aria-pressed="sortMode === 'shuffle'"
              @click="setSortMode('shuffle')"
            >
              乱序
            </button>
            <button
              class="control-pill"
              :class="{ on: sortMode === 'wrong' }"
              :aria-pressed="sortMode === 'wrong'"
              @click="setSortMode('wrong')"
            >
              按错次
            </button>
          </view>
          <view class="filter-pills">
            <button
              class="control-pill filter-pill is-wrong"
              :class="{ on: onlyWrong }"
              :aria-pressed="onlyWrong"
              @click="toggleOnlyWrong"
            >
              只看曾错词
            </button>
            <button
              class="control-pill filter-pill is-rare"
              :class="{ on: onlyRare }"
              :aria-pressed="onlyRare"
              @click="toggleOnlyRare"
            >
              只看僻义词
            </button>
            <button
              class="control-pill filter-pill is-fav"
              :class="{ on: onlyFavorite }"
              :aria-pressed="onlyFavorite"
              @click="toggleOnlyFavorite"
            >
              <text>收藏单词</text>
              <text class="fav-pill-count serif">{{ favoriteCount }}</text>
            </button>
          </view>
          <view class="mask-pills" role="group" aria-label="遮挡自测模式">
            <button
              v-for="opt in MASK_MODE_OPTIONS"
              :key="opt.value"
              class="control-pill mask-pill"
              :class="{ on: maskMode === opt.value }"
              :aria-pressed="maskMode === opt.value"
              @click="setMaskMode(opt.value)"
            >
              {{ opt.label }}
            </button>
          </view>
        </view>

        <view class="word-sheet fade-up">
          <view
            v-for="(row, index) in displayRows"
            :id="`word-row-${row.word.id}`"
            :key="row.word.id"
            class="word-row"
            :class="[
              `is-temp-${row.temp.level}`,
              {
                'has-temp': row.temp.level !== 'unlearned',
                'has-rare': !!row.rare,
                'is-expanded': row.rare && expandedRareId === row.word.id,
                'is-maskable': maskMode !== 'none',
                'is-revealed': isRowRevealed(row.word.id),
                'is-highlighted': highlightedWordId === row.word.id,
                'is-known-row': row.isKnown
              }
            ]"
            :style="rowTempStyle(row.temp)"
            @click="onRowTap(row)"
          >
            <text class="row-no serif">{{ index + 1 }}</text>
            <view class="row-copy">
              <view class="row-head">
                <view
                  class="row-mask-wrap row-en-wrap"
                  :class="{ 'is-masked': isEnMasked(row.word.id) }"
                >
                  <view class="row-mask-content row-en-content">
                    <text class="row-word serif">{{ row.word.word }}</text>
                    <text v-if="row.word.phonetic" class="row-phonetic serif">{{ row.word.phonetic }}</text>
                  </view>
                  <view v-if="maskMode === 'en'" class="mask-cover" aria-hidden="true">
                    <text class="mask-cover-text">轻点揭晓</text>
                  </view>
                </view>
                <text
                  v-if="onlyFavorite || isCustomWord(row.word)"
                  class="row-loc-badge"
                  :class="wordTierClass(row.word)"
                >{{ formatWordLoc(row.word) }}</text>
                <text
                  v-if="row.temp.level !== 'unlearned'"
                  class="row-temp-badge"
                  :class="`is-${row.temp.level}`"
                  :style="{
                    color: row.temp.color,
                    background: row.temp.bgColor,
                    borderColor: row.temp.borderColor
                  }"
                >
                  {{ row.temp.icon }} {{ row.temp.score }}° {{ row.temp.label }}
                </text>
                <text v-if="row.rare" class="row-rare-badge">僻义</text>
                <text
                  v-if="row.badge.level !== 'none'"
                  class="row-wrong-badge"
                  :class="`is-${row.badge.level}`"
                >
                  {{ row.badge.label }}
                </text>
                <text v-if="onlyFavorite && row.isKnown" class="row-known-tag">已学会</text>
              </view>
              <view
                class="row-mask-wrap row-meaning-wrap"
                :class="{ 'is-masked': isZhMasked(row.word.id) }"
              >
                <view class="row-mask-content">
                  <view class="row-meaning">
                    <text v-if="row.word.pos" class="row-pos">{{ row.word.pos }}</text>{{ row.word.meaning }}
                  </view>
                  <view v-if="row.rare" class="row-rare-box">
                    <view class="row-rare-line" @click.stop="onRareLineTap(row.word.id)">
                      <text class="row-rare-label">考研常考：</text>
                      <text class="row-rare-highlight">{{ row.rare.highlight }}</text>
                      <text class="row-rare-toggle">{{ expandedRareId === row.word.id ? '收起' : '避坑' }}</text>
                    </view>
                    <view v-if="expandedRareId === row.word.id" class="row-rare-detail">
                      熟义：{{ row.rare.common }} → 考研常考：{{ row.rare.highlight }} · {{ row.rare.tip }}
                    </view>
                  </view>
                </view>
                <view v-if="maskMode === 'zh'" class="mask-cover" aria-hidden="true">
                  <text class="mask-cover-text">轻点揭晓</text>
                </view>
              </view>
              <view v-if="editingNoteWordId === row.word.id" class="row-note-editor" @click.stop>
                <input
                  v-model="noteDraft"
                  class="row-note-input"
                  type="text"
                  maxlength="200"
                  confirm-type="done"
                  placeholder="写一句助记笔记（最多 200 字）"
                  :aria-label="`${row.word.word} 助记笔记`"
                  @confirm="saveNote(row.word)"
                />
                <button class="row-note-act is-save" @click.stop="saveNote(row.word)">保存</button>
                <button class="row-note-act is-cancel" @click.stop="cancelNoteEditor">取消</button>
              </view>
              <view
                v-else-if="favoriteNoteOf(row.word.id)"
                class="row-note-preview"
                @click.stop="openNoteEditor(row.word)"
              >
                <text class="row-note-tag">笔记</text>
                <text class="row-note-text">{{ favoriteNoteOf(row.word.id) }}</text>
              </view>
              <button
                v-else-if="store.isWordFavorite(row.word.id)"
                class="row-note-add"
                @click.stop="openNoteEditor(row.word)"
              >
                + 添加助记笔记
              </button>
            </view>
            <view class="row-actions">
              <view class="row-actions-top">
                <button
                  class="row-fav"
                  :class="{ on: store.isWordFavorite(row.word.id) }"
                  :aria-label="store.isWordFavorite(row.word.id) ? `取消收藏 ${row.word.word}` : `收藏 ${row.word.word}`"
                  :aria-pressed="store.isWordFavorite(row.word.id)"
                  @click.stop="toggleFavorite(row.word)"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" :fill="store.isWordFavorite(row.word.id) ? 'currentColor' : 'none'" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                  </svg>
                </button>
                <button
                  class="row-sound"
                  :aria-label="`播放 ${row.word.word} 发音`"
                  @click.stop="playWord(row.word.word)"
                >
                  <AppIcon name="volume" :size="19" />
                </button>
              </view>
              <view class="row-actions-bottom">
                <button
                  v-if="!row.isKnown"
                  class="row-known-btn is-mark"
                  :aria-label="`将 ${row.word.word} 标为已学会`"
                  @click.stop="markKnown(row.word)"
                >
                  <text>✓ 已会</text>
                </button>
                <button
                  v-else
                  class="row-known-btn is-unmark"
                  :aria-label="`将 ${row.word.word} 移回未学会`"
                  @click.stop="unmarkKnown(row.word)"
                >
                  <text>↺ 移回</text>
                </button>
                <button
                  class="row-ai-btn"
                  :class="{ 'has-note': row.hasAiNote }"
                  :aria-label="`AI 助记 ${row.word.word}`"
                  @click.stop="openAiHelper(row.word)"
                >
                  <AppIcon name="sparkles" :size="13" />
                  <text class="row-ai-text">{{ row.hasAiNote ? '有助记' : 'AI 助记' }}</text>
                </button>
              </view>
            </view>
          </view>
          <view v-if="!displayRows.length" class="row-empty">{{ emptyText }}</view>
        </view>

        <view class="footer-note fade-up">支持按顺序 / 乱序 / 错次浏览；退出再进来会恢复默认顺序</view>
      </view>
    </view>

    <WordAiHelperModal
      :open="aiHelperOpen"
      :word="aiWord"
      @close="aiHelperOpen = false"
    />
  </view>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { onLoad, onShow, onUnload } from '@dcloudio/uni-app';
import AppIcon from '@/components/AppIcon.vue';
import WordAiHelperModal from '@/components/WordAiHelperModal.vue';
import { getRareMeaning, getRareMeaningWords, hasRareMeaning, type RareMeaningInfo } from '@/data/rareMeanings';
import wordsData from '@/data/wordsData';
import { useAiContextStore } from '@/stores/aiContext';
import { useLabStore } from '@/stores/lab';
import { useProgressStore } from '@/stores/progress';
import { useSettingsStore } from '@/stores/settings';
import { useTTS } from '@/composables/useTTS';
import { applyBgmMood } from '@/utils/musicPlayer';
import {
  computeWordTemperature,
  MEMORY_TEMP_META,
  type MemoryTempInfo,
  type MemoryTempLevel
} from '@/utils/memoryTemp';
import { shuffle, type CustomWordTier, type WordItem } from '@/utils/quiz';
import { LESSONS_PER_UNIT, UNIT_COUNT } from '@/utils/scopes';
import {
  customWordTierLabel,
  findAnyWordByText,
  formatWordLocation,
  getAllCoreWords,
  getAllWords,
  getWordById,
  isCustomWord
} from '@/utils/wordLookup';
import { MASK_MODE_OPTIONS, searchWords, type MaskMode } from '@/utils/wordSearch';
import { getStubbornBadge, sortByWrongCount, type StubbornBadge } from '@/utils/wrongStats';
import { useBackOverlay } from '@/utils/backNav';

const store = useProgressStore();
const settings = useSettingsStore();
const lab = useLabStore();
const aiContext = useAiContextStore();
const { speak, stop } = useTTS();
let bgmReqSeq = 0;
let skipNextShowBgm = false;
function triggerWordsBgm() {
  const seq = ++bgmReqSeq;
  lab.init();
  void applyBgmMood('chill', {
    enabled: settings.bgmAutoSwitch,
    chillIds: settings.bgmChillIds,
    hypeIds: settings.bgmHypeIds,
    availableTracks: lab.music.tracks
  }).then((res) => {
    if (seq !== bgmReqSeq || !res.switched) return;
    uni.showToast({
      title: '已切换至舒缓歌单',
      icon: 'none',
      duration: 1500
    });
  });
}
// 直接从 H5 深链进入时，应用启动初始化可能还没执行到这里
if (!store.loaded) store.init();
onShow(() => {
  store.reload();
  syncAiContext();
  if (skipNextShowBgm) {
    skipNextShowBgm = false;
    return;
  }
  triggerWordsBgm();
});

type SortMode = 'order' | 'shuffle' | 'wrong';
type LearnTab = 'unlearned' | 'known';

interface WordRowView {
  word: WordItem;
  badge: StubbornBadge;
  rare: RareMeaningInfo | null;
  temp: MemoryTempInfo;
  tempMeta: (typeof MEMORY_TEMP_META)[MemoryTempLevel];
  hasAiNote: boolean;
  isKnown: boolean;
}

const units = Array.from({ length: UNIT_COUNT }, (_, index) => index + 1);
const totalWordCount = wordsData.length;
const rareCount = getRareMeaningWords().length;
const learnTab = ref<LearnTab>('unlearned');
const knownUnitFilter = ref<'all' | 'custom' | number>('all');
const knownQuery = ref('');
const view = ref<'scope' | 'list' | 'custom'>('scope');
const customTierFilter = ref<'all' | CustomWordTier>('all');
const lesson = ref(1);
const sortMode = ref<SortMode>('order');
const onlyWrong = ref(false);
const onlyRare = ref(false);
const onlyFavorite = ref(false);
const expandedRareId = ref<number | null>(null);
const editingNoteWordId = ref<number | null>(null);
const noteDraft = ref('');
const highlightedWordId = ref<number | null>(null);
let highlightTimer: ReturnType<typeof setTimeout> | null = null;
const searchQuery = ref('');
const maskMode = ref<MaskMode>('none');
const revealedIds = ref<Set<number>>(new Set());
const aiHelperOpen = ref(false);
const aiWord = ref<WordItem | null>(null);
const shuffled = computed(() => sortMode.value === 'shuffle');
/** 乱序只在按下按钮时算一次，滚动、点喇叭都不会把顺序打乱 */
const shuffledPool = ref<WordItem[]>([]);
const favoriteCount = computed(() => store.favoriteWordIds.length);
const knownCount = computed(() => store.knownWordIds.length);
const unlearnedCount = computed(() => Math.max(0, totalWordCount - store.coreKnownCount));
const allSearchableWords = computed<WordItem[]>(() => {
  void store.customWords;
  const dynamic = getAllWords();
  return dynamic.length > 0 ? dynamic : [...getAllCoreWords(), ...store.customWords];
});

function rowTempStyle(temp: MemoryTempInfo): Record<string, string> | undefined {
  if (temp.level === 'unlearned') return undefined;
  return {
    '--temp-color': temp.color,
    '--temp-border': temp.borderColor,
    '--temp-bg': temp.bgColor,
    '--temp-glow': temp.glowColor
  };
}

function buildWordRow(word: WordItem, now: number): WordRowView {
  const temp = computeWordTemperature(word.id, store.progress[String(word.id)], {
    wrongCount: store.wrongCountOf(word.id),
    now
  });
  return {
    word,
    badge: getStubbornBadge(store.wrongCountOf(word.id)),
    rare: getRareMeaning(word.word),
    temp,
    tempMeta: MEMORY_TEMP_META[temp.level],
    hasAiNote: !!store.getWordAiNote(word.id),
    isKnown: store.isWordKnown(word.id)
  };
}

const trimmedQuery = computed(() => searchQuery.value.trim());
const isSearching = computed(() => trimmedQuery.value.length > 0);
const searchResults = computed<WordItem[]>(() => (
  isSearching.value ? searchWords(allSearchableWords.value, trimmedQuery.value) : []
));
const searchRows = computed<WordRowView[]>(() => {
  const now = Date.now();
  return searchResults.value.map((word) => buildWordRow(word, now));
});

const customFilteredWords = computed<WordItem[]>(() => {
  if (customTierFilter.value === 'extended') return store.extendedWords;
  if (customTierFilter.value === 'beyond') return store.beyondWords;
  return store.customWords;
});

const customRows = computed<WordRowView[]>(() => {
  const now = Date.now();
  return customFilteredWords.value.map((word) => buildWordRow(word, now));
});

const knownCustomCount = computed(() =>
  store.knownWordsList.filter((word) => isCustomWord(word)).length
);

const knownUnitCounts = computed(() => {
  const counts: Record<number, number> = {};
  for (const word of store.knownWordsList) {
    if (isCustomWord(word)) continue;
    const unit = word.unit || Math.ceil((word.lesson || 1) / LESSONS_PER_UNIT);
    counts[unit] = (counts[unit] || 0) + 1;
  }
  return counts;
});
function knownCountByUnit(unit: number): number {
  return knownUnitCounts.value[unit] || 0;
}

const knownFilteredWords = computed<WordItem[]>(() => {
  const base = knownUnitFilter.value === 'all'
    ? store.knownWordsList
    : knownUnitFilter.value === 'custom'
      ? store.knownWordsList.filter((word) => isCustomWord(word))
      : store.knownWordsList.filter((word) => {
        if (isCustomWord(word)) return false;
        const unit = word.unit || Math.ceil((word.lesson || 1) / LESSONS_PER_UNIT);
        return unit === knownUnitFilter.value;
      });
  const q = knownQuery.value.trim();
  if (!q) return base;
  return searchWords(base, q, 200);
});

const knownRows = computed<WordRowView[]>(() => {
  const now = Date.now();
  return knownFilteredWords.value.map((word) => buildWordRow(word, now));
});

const activeUnit = computed(() => Math.ceil(lesson.value / LESSONS_PER_UNIT));
const lessons = computed(() => lessonsOf(activeUnit.value));
const pool = computed(() => wordsData.filter((word) => word.lesson === lesson.value));
const unlearnedPool = computed(() => pool.value.filter((word) => !store.isWordKnown(word.id)));
const lessonKnownCount = computed(() => pool.value.length - unlearnedPool.value.length);
const headerSubtitle = computed(() => {
  if (isSearching.value) return `全库搜索 · 匹配 ${searchResults.value.length} 词`;
  if (learnTab.value === 'known') return `已学会 · ${knownCount.value} 词`;
  if (view.value === 'custom') return `扩展生词库 · ${store.customWordsCount} 词`;
  if (onlyFavorite.value && view.value === 'list') return `收藏单词 · ${favoriteCount.value} 词`;
  return view.value === 'scope'
    ? `未学会 ${unlearnedCount.value} · 已学会 ${knownCount.value}`
    : `Lesson ${lesson.value} · 待看 ${unlearnedPool.value.length}/${pool.value.length} 词`;
});
const mistakeIdSet = computed(() => new Set(store.mistakes.map((item) => item.wordId)));
const sortLabel = computed(() => {
  if (sortMode.value === 'shuffle') return '随机顺序';
  if (sortMode.value === 'wrong') return '按错次降序';
  return '词库顺序';
});
const sortShortLabel = computed(() => {
  if (sortMode.value === 'shuffle') return '乱序';
  if (sortMode.value === 'wrong') return '按错次';
  return '顺序';
});
const filterSuffix = computed(() => {
  if (onlyFavorite.value) return ' · 仅收藏';
  if (onlyRare.value) return ' · 仅僻义词';
  if (onlyWrong.value) return ' · 仅曾错词';
  return '';
});
const emptyText = computed(() => {
  if (onlyFavorite.value) return '还没有收藏任何单词，点右侧星标即可收藏';
  if (pool.value.length > 0 && unlearnedPool.value.length === 0) {
    return '这一课的词已全部标为「已学会」🎉，可在顶部「已学会」查看或移回';
  }
  if (onlyRare.value) return '这一课的未学会词里没有熟词僻义';
  if (onlyWrong.value) return '这一课的未学会词里没有出错记录';
  return '这一课还没有词。';
});

const list = computed(() => {
  if (onlyFavorite.value) {
    const favPool = store.favoriteWords;
    if (sortMode.value === 'shuffle') return shuffledPool.value.filter((word) => store.isWordFavorite(word.id));
    if (sortMode.value === 'wrong') return sortByWrongCount(favPool, store.wrongCounts, mistakeIdSet.value);
    return favPool;
  }
  let base: WordItem[];
  if (sortMode.value === 'shuffle') {
    base = shuffledPool.value.filter((word) => !store.isWordKnown(word.id));
  } else if (sortMode.value === 'wrong') {
    base = sortByWrongCount(unlearnedPool.value, store.wrongCounts, mistakeIdSet.value);
  } else {
    base = unlearnedPool.value;
  }
  if (onlyWrong.value) return base.filter((word) => store.wrongCountOf(word.id) >= 1);
  if (onlyRare.value) return base.filter((word) => hasRareMeaning(word.word));
  return base;
});

const displayRows = computed<WordRowView[]>(() => {
  const now = Date.now();
  return list.value.map((word) => buildWordRow(word, now));
});

function clearRevealed() {
  if (revealedIds.value.size > 0) {
    revealedIds.value = new Set();
  }
}

watch(searchQuery, () => {
  clearRevealed();
  expandedRareId.value = null;
  cancelNoteEditor();
});

function syncAiContext() {
  const hlWord = highlightedWordId.value
    ? (getWordById(highlightedWordId.value) ?? null)
    : null;
  if (isSearching.value) {
    aiContext.setContext({
      page: 'words',
      label: `看单词 · 搜索「${trimmedQuery.value}」`,
      word: hlWord
        ? { id: hlWord.id, word: hlWord.word, phonetic: hlWord.phonetic, meaning: hlWord.meaning, unit: hlWord.unit, lesson: hlWord.lesson }
        : null,
      extraHint: `全库匹配 ${searchResults.value.length} 词`
    });
    return;
  }
  if (learnTab.value === 'known') {
    aiContext.setContext({
      page: 'words',
      label: hlWord ? `已学会 · ${hlWord.word}` : `看单词 · 已学会（${knownCount.value} 词）`,
      word: hlWord
        ? { id: hlWord.id, word: hlWord.word, phonetic: hlWord.phonetic, meaning: hlWord.meaning, unit: hlWord.unit, lesson: hlWord.lesson }
        : null,
      extraHint: `已学会 ${knownCount.value} 词 · 未学会 ${unlearnedCount.value} 词`
    });
    return;
  }
  if (view.value === 'custom') {
    aiContext.setContext({
      page: 'words',
      label: hlWord ? `扩展生词库 · ${hlWord.word}` : `看单词 · 扩展生词库（${store.customWordsCount} 词）`,
      word: hlWord
        ? { id: hlWord.id, word: hlWord.word, phonetic: hlWord.phonetic, meaning: hlWord.meaning, unit: 0, lesson: 0 }
        : null,
      extraHint: `扩展词 ${store.extendedWordsCount} · 超纲词 ${store.beyondWordsCount}`
    });
    return;
  }
  if (onlyFavorite.value && view.value === 'list') {
    aiContext.setContext({
      page: 'words',
      label: hlWord ? `收藏单词 · ${hlWord.word}` : `看单词 · 收藏（${favoriteCount.value} 词）`,
      word: hlWord
        ? { id: hlWord.id, word: hlWord.word, phonetic: hlWord.phonetic, meaning: hlWord.meaning, unit: hlWord.unit, lesson: hlWord.lesson }
        : null
    });
    return;
  }
  if (view.value === 'list') {
    aiContext.setContext({
      page: 'words',
      label: hlWord
        ? `U${activeUnit.value}·L${lesson.value} · ${hlWord.word}`
        : `看单词 · U${activeUnit.value}·L${lesson.value}`,
      word: hlWord
        ? { id: hlWord.id, word: hlWord.word, phonetic: hlWord.phonetic, meaning: hlWord.meaning, unit: hlWord.unit, lesson: hlWord.lesson }
        : null,
      extraHint: `当前课次共 ${pool.value.length} 词（未学会 ${unlearnedPool.value.length} 词）`
    });
    return;
  }
  aiContext.setContext({
    page: 'words',
    label: `看单词 · 选课（U${activeUnit.value}·L${lesson.value}）`,
    word: null
  });
}

watch([learnTab, view, lesson, searchQuery, onlyFavorite, highlightedWordId, favoriteCount, knownCount], () => {
  syncAiContext();
});

function setLearnTab(next: LearnTab) {
  if (learnTab.value === next) return;
  learnTab.value = next;
  expandedRareId.value = null;
  cancelNoteEditor();
  clearRevealed();
}

function markKnown(word: WordItem) {
  store.markWordKnown(word.id);
  if (editingNoteWordId.value === word.id) {
    cancelNoteEditor();
  }
  uni.showToast({
    title: '已标为已学会，答错会自动拉回',
    icon: 'none',
    duration: 1500
  });
}

function unmarkKnown(word: WordItem) {
  const removed = store.unmarkWordKnown(word.id);
  if (removed) {
    uni.showToast({
      title: '已移回未学会',
      icon: 'none',
      duration: 1200
    });
  }
}

function openFavoritesPage() {
  uni.navigateTo({ url: '/pages/favorites/favorites' });
}

function clearSearch() {
  searchQuery.value = '';
  clearRevealed();
  expandedRareId.value = null;
}

function setMaskMode(next: MaskMode) {
  if (maskMode.value === next) return;
  maskMode.value = next;
  clearRevealed();
}

function isRowRevealed(wordId: number) {
  return revealedIds.value.has(wordId);
}

function isEnMasked(wordId: number) {
  return maskMode.value === 'en' && !revealedIds.value.has(wordId);
}

function isZhMasked(wordId: number) {
  return maskMode.value === 'zh' && !revealedIds.value.has(wordId);
}

function toggleReveal(wordId: number) {
  const next = new Set(revealedIds.value);
  if (next.has(wordId)) {
    next.delete(wordId);
  } else {
    next.add(wordId);
  }
  revealedIds.value = next;
}

function formatWordLoc(word: WordItem) {
  return formatWordLocation(word);
}

function wordTierClass(word: WordItem): string {
  if (!isCustomWord(word)) return '';
  return word.tier === 'beyond' ? 'is-tier-beyond' : 'is-tier-extended';
}

function toggleCustomTier(word: WordItem) {
  if (!isCustomWord(word)) return;
  const nextTier: CustomWordTier = word.tier === 'beyond' ? 'extended' : 'beyond';
  if (store.setCustomWordTier(word.id, nextTier)) {
    uni.showToast({
      title: `已切换为「${customWordTierLabel(nextTier)}」`,
      icon: 'none',
      duration: 1200
    });
  }
}

function confirmDeleteCustomWord(word: WordItem) {
  if (!isCustomWord(word)) return;
  uni.showModal({
    title: `删除扩展词「${word.word}」？`,
    content: '将从扩展生词库移除该词条（2192 核心词库不受任何影响）。',
    success: (res) => {
      if (res.confirm && store.removeCustomWord(word.id)) {
        uni.showToast({ title: '已删除扩展词', icon: 'none', duration: 1200 });
      }
    }
  });
}

function openCustomView() {
  resetBrowseState();
  customTierFilter.value = 'all';
  view.value = 'custom';
}

function startCustomPractice(tier: 'all' | CustomWordTier = 'all') {
  const suffix = tier === 'extended' || tier === 'beyond' ? `&tier=${tier}` : '';
  uni.navigateTo({ url: `/pages/study/study?mode=custom${suffix}` });
}

function openCustomRadio() {
  uni.navigateTo({ url: '/pages/radio/radio?source=custom' });
}

function onRowTap(row: WordRowView) {
  if (maskMode.value !== 'none') {
    toggleReveal(row.word.id);
    return;
  }
  if (row.rare) {
    toggleRareDetail(row.word.id);
  }
}

function onRareLineTap(wordId: number) {
  if (maskMode.value === 'zh' && !revealedIds.value.has(wordId)) {
    toggleReveal(wordId);
    return;
  }
  toggleRareDetail(wordId);
}

function favoriteNoteOf(wordId: number) {
  return store.getWordNote(wordId);
}

function toggleFavorite(word: WordItem) {
  const next = store.toggleWordFavorite(word.id);
  if (!next && editingNoteWordId.value === word.id) {
    cancelNoteEditor();
  }
  uni.showToast({
    title: next ? '已收藏' : '已取消收藏',
    icon: 'none',
    duration: 1100
  });
}

function openNoteEditor(word: WordItem) {
  editingNoteWordId.value = word.id;
  noteDraft.value = store.getWordNote(word.id);
}

function saveNote(word: WordItem) {
  store.setWordNote(word.id, noteDraft.value);
  cancelNoteEditor();
  uni.showToast({ title: '笔记已保存', icon: 'none', duration: 1100 });
}

function cancelNoteEditor() {
  editingNoteWordId.value = null;
  noteDraft.value = '';
}

function openAiHelper(word: WordItem) {
  aiWord.value = word;
  aiHelperOpen.value = true;
}

function lessonsOf(unit: number) {
  return Array.from({ length: LESSONS_PER_UNIT }, (_, offset) => (unit - 1) * LESSONS_PER_UNIT + offset + 1);
}

function selectUnit(unit: number) {
  clearRevealed();
  selectLesson((unit - 1) * LESSONS_PER_UNIT + 1);
}

function selectLesson(next: number) {
  lesson.value = next;
  onlyFavorite.value = false;
  expandedRareId.value = null;
  cancelNoteEditor();
  clearRevealed();
  if (sortMode.value === 'shuffle') shuffledPool.value = shuffle(pool.value);
}

function setSortMode(next: SortMode) {
  if (next === 'shuffle') {
    shuffledPool.value = shuffle(onlyFavorite.value ? store.favoriteWords : pool.value);
  } else {
    shuffledPool.value = [];
  }
  sortMode.value = next;
}

function toggleOnlyWrong() {
  onlyWrong.value = !onlyWrong.value;
  if (onlyWrong.value) {
    onlyRare.value = false;
    onlyFavorite.value = false;
  }
  expandedRareId.value = null;
  cancelNoteEditor();
}

function toggleOnlyRare() {
  onlyRare.value = !onlyRare.value;
  if (onlyRare.value) {
    onlyWrong.value = false;
    onlyFavorite.value = false;
  }
  expandedRareId.value = null;
  cancelNoteEditor();
}

function toggleOnlyFavorite() {
  onlyFavorite.value = !onlyFavorite.value;
  if (onlyFavorite.value) {
    onlyWrong.value = false;
    onlyRare.value = false;
    if (sortMode.value === 'shuffle') shuffledPool.value = shuffle(store.favoriteWords);
  } else if (sortMode.value === 'shuffle') {
    shuffledPool.value = shuffle(pool.value);
  }
  expandedRareId.value = null;
  cancelNoteEditor();
}

function toggleRareDetail(wordId: number) {
  expandedRareId.value = expandedRareId.value === wordId ? null : wordId;
}

function resetBrowseState() {
  sortMode.value = 'order';
  onlyWrong.value = false;
  onlyRare.value = false;
  onlyFavorite.value = false;
  expandedRareId.value = null;
  cancelNoteEditor();
  shuffledPool.value = [];
  clearRevealed();
}

function openWords() {
  // 每次从范围卡进入词表都恢复词库顺序；乱序与筛选只属于当前这次浏览
  resetBrowseState();
  view.value = 'list';
}

function backToScope() {
  stop();
  resetBrowseState();
  view.value = 'scope';
}

function toggleShuffle() {
  if (sortMode.value === 'shuffle') {
    setSortMode('order');
    return;
  }
  setSortMode('shuffle');
}

function playWord(word: string) {
  speak(word).catch(() => undefined);
}

function startRarePractice() {
  uni.navigateTo({ url: '/pages/study/study?mode=rare' });
}

function openRadio() {
  if (view.value === 'custom' && store.customWordsCount > 0) {
    uni.navigateTo({ url: '/pages/radio/radio?source=custom' });
    return;
  }
  if (onlyRare.value) {
    uni.navigateTo({ url: '/pages/radio/radio?source=rare' });
    return;
  }
  uni.navigateTo({ url: `/pages/radio/radio?source=lesson&lesson=${lesson.value}` });
}

function goBack() {
  if (isSearching.value) {
    clearSearch();
    return;
  }
  if (learnTab.value === 'known') {
    setLearnTab('unlearned');
    return;
  }
  if (view.value === 'list' || view.value === 'custom') {
    backToScope();
    return;
  }
  uni.navigateBack();
}

const hasSubView = computed(() =>
  isSearching.value || learnTab.value === 'known' || view.value === 'list' || view.value === 'custom'
);

useBackOverlay(
  hasSubView,
  () => {
    if (isSearching.value) {
      clearSearch();
      return;
    }
    if (learnTab.value === 'known') {
      setLearnTab('unlearned');
      return;
    }
    if (view.value === 'list' || view.value === 'custom') {
      backToScope();
    }
  },
  { id: 'words-page-subview', priority: 120, scope: 'page' }
);

function decodeQueryParam(raw: unknown): string {
  if (raw === undefined || raw === null) return '';
  const text = String(raw).trim();
  if (!text) return '';
  try {
    return decodeURIComponent(text).trim();
  } catch {
    return text;
  }
}

function resolveTargetLesson(rawUnit: string, rawLesson: string, matchedWord: WordItem | null): { lesson: number; hasExplicitScope: boolean } {
  const totalLessons = UNIT_COUNT * LESSONS_PER_UNIT;
  const unitNum = Number(rawUnit);
  const hasValidUnit = Number.isInteger(unitNum) && unitNum >= 1 && unitNum <= UNIT_COUNT;
  const lessonNum = Number(rawLesson);
  const hasRawLesson = Number.isInteger(lessonNum) && lessonNum >= 1;

  if (matchedWord && matchedWord.lesson && matchedWord.lesson >= 1 && matchedWord.lesson <= totalLessons) {
    return { lesson: matchedWord.lesson, hasExplicitScope: true };
  }

  if (hasValidUnit && hasRawLesson) {
    // 同时兼容单元内编号 1–4 与全局编号 1–40
    if (lessonNum <= LESSONS_PER_UNIT) {
      const unitStart = (unitNum - 1) * LESSONS_PER_UNIT + 1;
      return { lesson: unitStart + lessonNum - 1, hasExplicitScope: true };
    }
    if (lessonNum <= totalLessons) {
      return { lesson: lessonNum, hasExplicitScope: true };
    }
    return { lesson: (unitNum - 1) * LESSONS_PER_UNIT + 1, hasExplicitScope: true };
  }

  if (hasRawLesson && lessonNum <= totalLessons) {
    return { lesson: lessonNum, hasExplicitScope: true };
  }

  if (hasValidUnit) {
    return { lesson: (unitNum - 1) * LESSONS_PER_UNIT + 1, hasExplicitScope: true };
  }

  return { lesson: store.nextLessonToStudy() || 1, hasExplicitScope: false };
}

function triggerHighlightAndScroll(wordId: number) {
  if (highlightTimer) {
    clearTimeout(highlightTimer);
    highlightTimer = null;
  }
  highlightedWordId.value = wordId;
  nextTick(() => {
    setTimeout(() => {
      if (typeof document !== 'undefined') {
        const el = document.getElementById(`word-row-${wordId}`);
        if (el && typeof el.scrollIntoView === 'function') {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      } else {
        uni.pageScrollTo({
          selector: `#word-row-${wordId}`,
          duration: 280
        });
      }
    }, 120);
  });
  highlightTimer = setTimeout(() => {
    highlightTimer = null;
    if (highlightedWordId.value === wordId) {
      highlightedWordId.value = null;
    }
  }, 2800);
}

onLoad((query) => {
  const rawTab = decodeQueryParam(query?.tab);
  const rawUnit = decodeQueryParam(query?.unit);
  const rawLesson = decodeQueryParam(query?.lesson);
  const rawWord = decodeQueryParam(query?.word);
  const matchedWord = rawWord ? (findAnyWordByText(rawWord) ?? null) : null;

  searchQuery.value = '';
  knownQuery.value = '';
  knownUnitFilter.value = 'all';
  customTierFilter.value = 'all';
  resetBrowseState();

  if (rawTab === 'custom' || (matchedWord && isCustomWord(matchedWord))) {
    lesson.value = store.nextLessonToStudy() || 1;
    learnTab.value = 'unlearned';
    view.value = 'custom';
    if (matchedWord) {
      triggerHighlightAndScroll(matchedWord.id);
    }
  } else {
    const target = resolveTargetLesson(rawUnit, rawLesson, matchedWord);
    lesson.value = target.lesson;
    // 若目标定位词已在「已学会」中，自动切到「已学会」视图定位高亮，避免找不到词
    if (matchedWord && store.isWordKnown(matchedWord.id)) {
      learnTab.value = 'known';
      view.value = 'list';
      triggerHighlightAndScroll(matchedWord.id);
    } else {
      learnTab.value = 'unlearned';
      // 首页不带 unit/lesson/word 参数，因此一定先出现范围卡；显式深链直接打开对应一课
      view.value = target.hasExplicitScope ? 'list' : 'scope';
      if (matchedWord) {
        triggerHighlightAndScroll(matchedWord.id);
      }
    }
  }
  syncAiContext();
  skipNextShowBgm = true;
  triggerWordsBgm();
});

onUnload(() => {
  if (highlightTimer) {
    clearTimeout(highlightTimer);
    highlightTimer = null;
  }
  aiContext.clearContext('words');
  stop();
});
</script>

<style scoped>
.words-heading { flex: 1; min-width: 0; margin-left: 22rpx; }
.words-heading .top-title { font-size: 30rpx; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

/* 跨单元全局搜索栏（轻量玻璃） */
.search-bar {
  display: flex;
  align-items: center;
  gap: 12rpx;
  margin-bottom: 18rpx;
  padding: 0 18rpx 0 22rpx;
  height: 76rpx;
  border-radius: 22rpx;
}
.search-icon {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-secondary);
  opacity: .78;
}
.search-input {
  flex: 1;
  min-width: 0;
  height: 100%;
  background: transparent;
  color: var(--text);
  font-size: 24rpx;
  border: 0;
  outline: none;
}
.search-clear {
  flex: 0 0 auto;
  width: 44rpx;
  height: 44rpx;
  margin: 0;
  padding: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 999rpx;
  border: 0;
  background: var(--surface-soft);
  color: var(--text-secondary);
  transition: transform 120ms ease, opacity 140ms ease;
}
.search-clear::after { border: 0; }
.search-clear:active { transform: scale(.9); }

.search-status {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16rpx;
  margin-bottom: 16rpx;
  padding: 20rpx 24rpx;
}
.search-status-copy {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4rpx;
}
.search-status-title {
  color: var(--text);
  font-size: 26rpx;
  font-weight: 740;
}
.search-status-sub {
  color: var(--text-secondary);
  font-size: 20rpx;
  line-height: 1.4;
}
.search-exit-btn {
  flex: 0 0 auto;
  height: 52rpx;
  margin: 0;
  padding: 0 18rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), .32);
  background: rgba(var(--accent-rgb), .12);
  color: var(--accent-ink);
  font-size: 20rpx;
  font-weight: 700;
  line-height: 52rpx;
  transition: transform 120ms ease, opacity 140ms ease;
}
.search-exit-btn::after { border: 0; }
.search-exit-btn:active { transform: scale(.95); }
.search-controls { justify-content: flex-start; }

/* 范围选择：与快速测验同一套排版，但这里是单选，一课对应一张词表 */
.scope-card { padding: 28rpx 24rpx 24rpx; }
.scope-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16rpx; }
.scope-title { font-size: 33rpx; font-weight: 750; }
.scope-copy { margin-top: 8rpx; color: var(--text-secondary); font-size: 21rpx; line-height: 1.55; }
.scope-actions { display: flex; align-items: center; margin-top: 22rpx; }
.scope-picked { margin-left: auto; color: var(--accent-ink); font-size: 20rpx; font-weight: 650; }
.scope-grid { display: flex; flex-direction: column; gap: 12rpx; margin-top: 18rpx; }
.scope-row { display: flex; align-items: center; gap: 10rpx; }
.scope-unit { flex: 0 0 46rpx; color: var(--text-secondary); font-size: 19rpx; font-weight: 750; letter-spacing: .5rpx; }
.scope-lessons { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10rpx; flex: 1; min-width: 0; }
.scope-chip { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2rpx; height: 76rpx; margin: 0; padding: 0; border-radius: 16rpx; border: 1rpx solid var(--line); background: var(--surface-soft); color: var(--text-secondary); transition: transform 120ms ease, border-color 160ms ease, background 160ms ease; }
.scope-chip:active { transform: scale(.95); }
.scope-chip::after { border: 0; }
.scope-chip.on { border-color: var(--accent-ink); background: var(--accent-gradient-soft); color: var(--accent-ink); box-shadow: 0 0 0 2rpx var(--glow); }
.scope-chip.done:not(.on) { opacity: .55; }
.chip-name { font-size: 22rpx; font-weight: 750; }
.chip-sub { font-size: 15rpx; font-variant-numeric: tabular-nums; opacity: .78; }
.scope-next { width: 100%; margin-top: 24rpx; }
.hint { margin-top: 16rpx; color: var(--text-secondary); font-size: 20rpx; line-height: 1.6; }

/* 熟词僻义攻坚入口卡 */
.rare-banner {
  display: flex;
  align-items: center;
  gap: 18rpx;
  width: 100%;
  margin: 20rpx 0 0;
  padding: 24rpx;
  text-align: left;
  border-color: rgba(217, 142, 20, .34);
  background-image: linear-gradient(135deg, rgba(245, 179, 54, .14), rgba(217, 119, 6, .05) 68%, transparent);
  color: inherit;
  transition: transform 120ms ease, border-color 160ms ease;
}
.rare-banner::after { border: 0; }
.rare-banner:active { transform: scale(.985); }
.rare-banner-icon {
  flex: 0 0 auto;
  width: 64rpx;
  height: 64rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 20rpx;
  background: rgba(217, 142, 20, .18);
  color: #a96306;
}
.rare-banner-copy { flex: 1; min-width: 0; }
.rare-banner-title { display: flex; flex-wrap: wrap; align-items: center; gap: 10rpx; font-size: 27rpx; font-weight: 740; line-height: 1.3; }
.rare-banner-badge {
  padding: 2rpx 12rpx;
  border-radius: 999rpx;
  background: rgba(217, 142, 20, .18);
  color: #9b5b04;
  font-size: 18rpx;
  font-weight: 720;
}
.rare-banner-sub { margin-top: 6rpx; color: var(--text-secondary); font-size: 20rpx; line-height: 1.45; }
.rare-banner-cta {
  flex: 0 0 auto;
  padding: 10rpx 20rpx;
  border-radius: 999rpx;
  background: linear-gradient(135deg, #d98816, #e8a730);
  color: #ffffff;
  font-size: 21rpx;
  font-weight: 720;
  line-height: 1.35;
}

/* 顶栏右侧操作区：收藏夹 + 听词电台 + 乱序 */
.words-top-actions {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 8rpx;
}
.fav-link-button {
  display: flex; flex: 0 0 auto; align-items: center; justify-content: center; gap: 5rpx;
  height: 54rpx; margin: 0; padding: 0 13rpx; border-radius: 17rpx;
  border: 1rpx solid rgba(234, 179, 8, .40); background: rgba(250, 204, 21, .16);
  color: #a16207; font-size: 19rpx; font-weight: 700; line-height: 54rpx;
  white-space: nowrap;
  transition: opacity 150ms ease, transform 120ms ease;
}
.fav-link-button::after { border: 0; }
.fav-link-button:active { transform: scale(.96); }
.radio-link-button {
  display: flex; flex: 0 0 auto; align-items: center; justify-content: center; gap: 5rpx;
  height: 54rpx; margin: 0; padding: 0 13rpx; border-radius: 17rpx;
  border: 1rpx solid rgba(var(--accent-rgb), .32); background: rgba(var(--accent-rgb), .12);
  color: var(--accent-ink); font-size: 19rpx; font-weight: 660; line-height: 54rpx;
  white-space: nowrap;
  transition: opacity 150ms ease, transform 120ms ease;
}
.radio-link-button::after { border: 0; }
.radio-link-button:active { transform: scale(.96); }

/* 右上角那颗乱序按钮 */
.shuffle-button {
  display: flex; flex: 0 0 auto; align-items: center; justify-content: center; gap: 5rpx;
  height: 54rpx; margin: 0; padding: 0 13rpx; border-radius: 17rpx;
  border: 1rpx solid var(--line); background: var(--surface-soft);
  color: var(--text-secondary); font-size: 19rpx; line-height: 54rpx;
  white-space: nowrap;
  transition: background 180ms ease, color 180ms ease, transform 120ms ease;
}
.shuffle-button::after { border: 0; }
.shuffle-button:active { transform: scale(.96); }
.shuffle-button.on {
  background: linear-gradient(135deg, var(--accent), var(--accent-2));
  border-color: transparent; color: var(--accent-contrast); box-shadow: 5rpx 7rpx 18rpx var(--glow);
}

/* 顶部主切换胶囊：未学会 / 已学会 */
.learn-tabs {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8rpx;
  margin-bottom: 18rpx;
  padding: 6rpx;
  border-radius: 24rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
}
.learn-tab {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 10rpx;
  height: 66rpx;
  margin: 0;
  padding: 0 16rpx;
  border-radius: 19rpx;
  border: 0;
  background: transparent;
  color: var(--text-secondary);
  font-size: 24rpx;
  font-weight: 700;
  line-height: 1.2;
  transition: opacity 150ms ease, transform 120ms ease;
}
.learn-tab::after { border: 0; }
.learn-tab:active { transform: scale(.97); }
.learn-tab.on {
  background: var(--accent-gradient);
  color: var(--accent-contrast);
  box-shadow: 4rpx 6rpx 16rpx var(--glow);
}
.learn-tab.is-known.on {
  background: linear-gradient(135deg, #16885f, #10b981);
  color: #ffffff;
  box-shadow: 4rpx 6rpx 16rpx rgba(16, 185, 129, .28);
}
.learn-tab-count {
  min-width: 36rpx;
  padding: 0 10rpx;
  border-radius: 999rpx;
  background: rgba(127, 127, 150, .18);
  color: inherit;
  font-size: 19rpx;
  font-weight: 720;
  line-height: 30rpx;
  text-align: center;
  font-variant-numeric: tabular-nums;
}
.learn-tab.on .learn-tab-count {
  background: rgba(18, 22, 34, .22);
}

/* 已学会专属视图样式 */
.known-summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16rpx;
  margin-bottom: 18rpx;
  padding: 22rpx 24rpx;
  border-color: rgba(22, 136, 95, .28);
  background-image: linear-gradient(135deg, rgba(16, 185, 129, .10), transparent 65%);
}
.known-fav-link {
  flex: 0 0 auto;
  height: 54rpx;
  margin: 0;
  padding: 0 18rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(234, 179, 8, .38);
  background: rgba(250, 204, 21, .16);
  color: #a16207;
  font-size: 20rpx;
  font-weight: 700;
  line-height: 54rpx;
  white-space: nowrap;
}
.known-fav-link::after { border: 0; }
.known-fav-link:active { transform: scale(.95); }
.known-filter-box { margin-bottom: 14rpx; }
.known-search-bar {
  display: flex;
  align-items: center;
  gap: 10rpx;
  height: 68rpx;
  margin-bottom: 12rpx;
  padding: 0 14rpx 0 22rpx;
  border-radius: 20rpx;
}
.known-search-input {
  flex: 1;
  min-width: 0;
  height: 100%;
  background: transparent;
  color: var(--text);
  font-size: 23rpx;
  border: 0;
  outline: none;
}
.known-unit-scroll { margin-bottom: 8rpx; }
.known-unit-chip {
  min-width: 104rpx;
  height: 52rpx;
  line-height: 52rpx;
  padding: 0 14rpx;
  font-size: 20rpx;
}
.known-unit-chip.empty:not(.active) { opacity: .45; }
.known-empty {
  padding: 52rpx 32rpx;
  text-align: center;
}
.known-empty-title {
  color: var(--text);
  font-size: 30rpx;
  font-weight: 740;
}
.known-empty-copy {
  margin: 14rpx 0 26rpx;
  color: var(--text-secondary);
  font-size: 22rpx;
  line-height: 1.6;
}
.known-empty-btn {
  min-width: 240rpx;
}

.unit-scroll { width: 100%; margin-bottom: 20rpx; white-space: nowrap; }
.unit-list { display: inline-flex; gap: 14rpx; padding: 3rpx 3rpx 12rpx; }
.unit-chip { min-width: 126rpx; height: 62rpx; line-height: 62rpx; padding: 0 18rpx; border-radius: 20rpx; background: var(--surface); color: var(--text-secondary); font-size: 23rpx; border: 1rpx solid var(--line); }
.unit-chip::after { border: 0; }
.unit-chip.active { background: linear-gradient(135deg, var(--accent), var(--accent-2)); color: var(--accent-contrast); box-shadow: 5rpx 7rpx 18rpx var(--glow); }
.lesson-scroll { margin-top: -10rpx; }
.lesson-scroll .unit-list { gap: 10rpx; }
.lesson-chip { display: inline-flex; align-items: center; justify-content: center; gap: 6rpx; min-width: 156rpx; height: 56rpx; line-height: 56rpx; padding: 0 10rpx; font-size: 21rpx; }
.lesson-chip.done:not(.active) { opacity: .58; }
.chip-left { min-width: 30rpx; padding: 0 6rpx; border-radius: 12rpx; background: rgba(127, 127, 150, .18); color: inherit; font-size: 18rpx; line-height: 30rpx; text-align: center; }
.lesson-chip.active .chip-left { background: rgba(18, 22, 34, .28); }

.words-summary { display: flex; align-items: center; gap: 18rpx; margin-bottom: 20rpx; padding: 24rpx 26rpx; }
.summary-copy-wrap { flex: 1; min-width: 0; }
.summary-title { font-size: 26rpx; font-weight: 720; }
.summary-copy { margin-top: 6rpx; color: var(--text-secondary); font-size: 21rpx; line-height: 1.5; }
.summary-side { flex: 0 0 auto; display: flex; flex-direction: column; align-items: flex-end; gap: 10rpx; }
.summary-order { padding: 8rpx 16rpx; border-radius: 14rpx; background: var(--surface-soft); color: var(--text-secondary); font-size: 20rpx; font-weight: 700; }
.summary-order.on { background: linear-gradient(135deg, var(--accent), var(--accent-2)); color: var(--accent-contrast); }
.summary-rare-link {
  margin: 0;
  padding: 6rpx 14rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(217, 142, 20, .34);
  background: rgba(245, 179, 54, .14);
  color: #9e5d06;
  font-size: 18rpx;
  font-weight: 700;
  line-height: 1.35;
}
.summary-rare-link::after { border: 0; }
.summary-rare-link:active { transform: scale(.96); }

.words-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
  margin-bottom: 18rpx;
}
.sort-pills,
.filter-pills,
.mask-pills { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 10rpx; }
.mask-pill.on {
  border-color: transparent;
  background: linear-gradient(135deg, #4f6ef7, #7c5ce6);
  color: #ffffff;
  box-shadow: 4rpx 6rpx 16rpx rgba(79, 110, 247, .24);
}
.control-pill {
  height: 54rpx;
  margin: 0;
  padding: 0 20rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 21rpx;
  font-weight: 650;
  line-height: 54rpx;
  transition: background 160ms ease, color 160ms ease, border-color 160ms ease, transform 120ms ease;
}
.control-pill::after { border: 0; }
.control-pill:active { transform: scale(.96); }
.control-pill.on {
  border-color: transparent;
  background: var(--accent-gradient);
  color: var(--accent-contrast);
  box-shadow: 4rpx 6rpx 16rpx var(--glow);
}
.filter-pill.is-wrong.on {
  background: linear-gradient(135deg, #d74c64, #e5853b);
  color: #ffffff;
  box-shadow: 4rpx 6rpx 16rpx rgba(215, 76, 100, .24);
}
.filter-pill.is-rare.on {
  background: linear-gradient(135deg, #d98816, #e8a730);
  color: #ffffff;
  box-shadow: 4rpx 6rpx 16rpx rgba(217, 136, 22, .26);
}
.filter-pill.is-fav {
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
}
.filter-pill.is-fav.on {
  background: linear-gradient(135deg, #eab308, #f59e0b);
  color: #1f1600;
  box-shadow: 4rpx 6rpx 16rpx rgba(234, 179, 8, .28);
}
.fav-pill-count {
  min-width: 28rpx;
  padding: 0 8rpx;
  border-radius: 999rpx;
  background: rgba(127, 127, 150, .18);
  color: inherit;
  font-size: 18rpx;
  font-weight: 700;
  line-height: 28rpx;
  text-align: center;
}
.filter-pill.is-fav.on .fav-pill-count {
  background: rgba(31, 22, 0, .16);
}

/* 整张词表放在一块底板上，不做毛玻璃 */
.word-sheet {
  border: 1rpx solid var(--line);
  border-radius: 24rpx;
  background-color: var(--surface-strong);
  background-image: linear-gradient(var(--sheet-wash), var(--sheet-wash));
  box-shadow: 10rpx 14rpx 34rpx var(--shadow-dark), inset 0 1rpx 0 var(--line);
  overflow: hidden;
}
.word-row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 18rpx;
  padding: 20rpx 24rpx;
  border-top: 1rpx solid var(--sheet-line);
  content-visibility: auto;
  contain-intrinsic-size: auto 128rpx;
}
/* 记忆温度顶边连续微光（纯静态 CSS 变量，零过渡动画） */
.word-row.has-temp {
  box-shadow: inset 0 4rpx 0 var(--temp-border, transparent), inset 0 12rpx 22rpx -14rpx var(--temp-glow, transparent);
  background-image: linear-gradient(180deg, var(--temp-bg, transparent), transparent 44%);
}
.row-temp-badge {
  display: inline-flex;
  align-items: center;
  align-self: center;
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  border: 1rpx solid transparent;
  font-size: 17rpx;
  font-weight: 700;
  line-height: 1.35;
  font-variant-numeric: tabular-nums;
}
.row-known-tag {
  display: inline-flex;
  align-items: center;
  align-self: center;
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(22, 136, 95, .36);
  background: rgba(16, 185, 129, .14);
  color: #157a55;
  font-size: 17rpx;
  font-weight: 720;
  line-height: 1.35;
}
.word-row > * {
  position: relative;
  z-index: 1;
}
.word-row.is-highlighted::before {
  content: '';
  position: absolute;
  inset: 4rpx 8rpx;
  border-radius: 16rpx;
  border: 2rpx solid rgba(var(--accent-rgb), .78);
  background: rgba(var(--accent-rgb), .12);
  pointer-events: none;
  z-index: 0;
  animation: word-row-pulse 2.6s ease-out forwards;
}
@keyframes word-row-pulse {
  0% { opacity: 0; transform: scale(0.985); }
  10% { opacity: 1; transform: scale(1); }
  24% { opacity: 0.45; transform: scale(1.004); }
  38% { opacity: 0.96; transform: scale(1); }
  56% { opacity: 0.52; transform: scale(1); }
  74% { opacity: 0.85; transform: scale(1); }
  100% { opacity: 0; transform: scale(1); }
}
.word-row:first-child { border-top: 0; }
.word-row.has-rare { cursor: pointer; }
.word-row.has-rare:active { background: rgba(245, 179, 54, .06); }
.word-row.is-maskable { cursor: pointer; }
.word-row.is-maskable:active { background: rgba(var(--accent-rgb), .05); }
.row-no { flex: 0 0 48rpx; color: var(--text-secondary); font-size: 20rpx; opacity: .7; text-align: right; }
.row-copy { flex: 1; min-width: 0; }
.row-head { display: flex; align-items: center; gap: 8rpx 10rpx; flex-wrap: wrap; }
.row-en-content { display: inline-flex; align-items: baseline; flex-wrap: wrap; gap: 6rpx 10rpx; }
.row-word { font-size: 34rpx; font-weight: 640; }
.row-loc-badge {
  display: inline-flex;
  align-items: center;
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), .26);
  background: rgba(var(--accent-rgb), .10);
  color: var(--accent-ink);
  font-size: 17rpx;
  font-weight: 700;
  line-height: 1.35;
  font-variant-numeric: tabular-nums;
}

/* 静态半透明遮罩层：纯 GPU opacity 切换，无模糊补间动画 */
.row-mask-wrap {
  position: relative;
  display: inline-flex;
  max-width: 100%;
  min-width: 0;
}
.row-meaning-wrap {
  display: block;
  width: 100%;
  margin-top: 6rpx;
}
.row-mask-content {
  opacity: 1;
  transition: opacity 150ms ease;
  will-change: opacity;
}
.row-mask-wrap.is-masked .row-mask-content {
  opacity: 0;
  pointer-events: none;
}
.row-en-wrap.is-masked {
  min-width: 176rpx;
  min-height: 46rpx;
}
.row-meaning-wrap.is-masked {
  min-height: 48rpx;
}
.mask-cover {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0 16rpx;
  border-radius: 12rpx;
  border: 1rpx dashed rgba(var(--accent-rgb), .38);
  background: var(--surface-soft);
  color: var(--accent-ink);
  opacity: 0;
  pointer-events: none;
  transition: opacity 150ms ease;
  will-change: opacity;
}
.row-mask-wrap.is-masked .mask-cover {
  opacity: 1;
}
.mask-cover-text {
  font-size: 19rpx;
  font-weight: 680;
  letter-spacing: 1rpx;
  white-space: nowrap;
}
.row-rare-badge {
  display: inline-flex;
  align-items: center;
  align-self: center;
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(217, 142, 20, .40);
  background: rgba(245, 179, 54, .18);
  color: #9b5b04;
  font-size: 17rpx;
  font-weight: 740;
  line-height: 1.35;
}
.row-phonetic { color: var(--text-secondary); font-size: 21rpx; }
.row-wrong-badge {
  display: inline-flex;
  align-items: center;
  padding: 2rpx 12rpx;
  border-radius: 999rpx;
  font-size: 18rpx;
  font-weight: 700;
  line-height: 1.4;
  border: 1rpx solid transparent;
  align-self: center;
}
.row-wrong-badge.is-watch {
  background: rgba(217, 152, 42, .16);
  border-color: rgba(217, 152, 42, .30);
  color: #9e6508;
}
.row-wrong-badge.is-habitual {
  background: rgba(235, 118, 30, .18);
  border-color: rgba(235, 118, 30, .36);
  color: #b84f07;
}
.row-wrong-badge.is-nemesis {
  background: rgba(215, 76, 100, .18);
  border-color: rgba(215, 76, 100, .38);
  color: #b5243e;
}
.row-meaning { color: var(--text-secondary); font-size: 23rpx; line-height: 1.45; word-break: break-word; }
.row-pos { margin-right: 6rpx; color: var(--accent-ink); font-size: 20rpx; font-weight: 700; }

.row-rare-box { margin-top: 8rpx; }
.row-rare-line {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4rpx 8rpx;
  padding: 4rpx 12rpx;
  border-radius: 12rpx;
  background: rgba(245, 179, 54, .11);
  border: 1rpx solid rgba(217, 142, 20, .22);
  font-size: 19rpx;
  line-height: 1.4;
}
.row-rare-label { color: #a16207; font-weight: 720; }
.row-rare-highlight { color: var(--text); font-weight: 620; }
.row-rare-toggle {
  margin-left: 4rpx;
  padding: 0 8rpx;
  border-radius: 999rpx;
  background: rgba(217, 142, 20, .16);
  color: #9e5d06;
  font-size: 17rpx;
  font-weight: 700;
}
.row-rare-detail {
  margin-top: 8rpx;
  padding: 10rpx 14rpx;
  border-radius: 12rpx;
  border-left: 4rpx solid #d98816;
  background: rgba(245, 179, 54, .10);
  color: var(--text-secondary);
  font-size: 20rpx;
  line-height: 1.5;
  word-break: break-word;
}

.row-actions {
  flex: 0 0 auto;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8rpx;
}
.row-actions-top {
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
}
.row-actions-bottom {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8rpx;
}
.row-known-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 44rpx;
  margin: 0;
  padding: 0 12rpx;
  border-radius: 999rpx;
  font-size: 18rpx;
  font-weight: 720;
  line-height: 44rpx;
  white-space: nowrap;
  transition: transform 120ms ease, opacity 140ms ease;
}
.row-known-btn::after { border: 0; }
.row-known-btn:active { transform: scale(.93); }
.row-known-btn.is-mark {
  border: 1rpx solid rgba(22, 136, 95, .38);
  background: rgba(16, 185, 129, .14);
  color: #157a55;
}
.row-known-btn.is-unmark {
  border: 1rpx solid rgba(100, 116, 139, .34);
  background: var(--surface-soft);
  color: var(--text-secondary);
}
.row-fav {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 56rpx;
  height: 56rpx;
  margin: 0;
  padding: 0;
  border-radius: 16rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  transition: transform 120ms ease, opacity 140ms ease;
}
.row-fav::after { border: 0; }
.row-fav:active { transform: scale(.92); }
.row-fav.on {
  border-color: rgba(234, 179, 8, .48);
  background: rgba(250, 204, 21, .18);
  color: #b45309;
}
.row-note-preview {
  display: flex;
  align-items: flex-start;
  gap: 8rpx;
  margin-top: 8rpx;
  padding: 6rpx 12rpx;
  border-radius: 12rpx;
  border: 1rpx solid rgba(234, 179, 8, .26);
  background: rgba(250, 204, 21, .09);
  cursor: pointer;
}
.row-note-tag {
  flex: 0 0 auto;
  color: #a16207;
  font-size: 18rpx;
  font-weight: 720;
  line-height: 1.45;
}
.row-note-text {
  flex: 1;
  min-width: 0;
  color: var(--text-secondary);
  font-size: 19rpx;
  line-height: 1.45;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.row-note-add {
  display: inline-flex;
  align-items: center;
  height: 36rpx;
  margin: 6rpx 0 0;
  padding: 0 12rpx;
  border-radius: 999rpx;
  border: 1rpx dashed var(--line);
  background: transparent;
  color: var(--text-secondary);
  font-size: 18rpx;
  line-height: 36rpx;
}
.row-note-add::after { border: 0; }
.row-note-editor {
  display: flex;
  align-items: center;
  gap: 8rpx;
  margin-top: 10rpx;
}
.row-note-input {
  flex: 1;
  min-width: 0;
  height: 52rpx;
  padding: 0 14rpx;
  border-radius: 12rpx;
  border: 1rpx solid rgba(var(--accent-rgb), .38);
  background: var(--surface-soft);
  color: var(--text);
  font-size: 20rpx;
}
.row-note-act {
  flex: 0 0 auto;
  height: 52rpx;
  margin: 0;
  padding: 0 16rpx;
  border-radius: 12rpx;
  border: 0;
  font-size: 19rpx;
  font-weight: 700;
  line-height: 52rpx;
}
.row-note-act::after { border: 0; }
.row-note-act.is-save {
  background: var(--accent-gradient);
  color: var(--accent-contrast);
}
.row-note-act.is-cancel {
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
}
.row-sound { flex: 0 0 auto; display: flex; align-items: center; justify-content: center; width: 56rpx; height: 56rpx; margin: 0; padding: 0; border-radius: 16rpx; border: 1rpx solid var(--line); background: var(--surface-soft); color: var(--text-secondary); transition: transform 120ms ease; }
.row-sound::after { border: 0; }
.row-sound:active { transform: scale(.94); }
.row-ai-btn {
  display: inline-flex;
  align-items: center;
  gap: 4rpx;
  margin: 0;
  padding: 6rpx 12rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), .30);
  background: rgba(var(--accent-rgb), .12);
  color: var(--accent-ink);
  line-height: 1.2;
  transition: transform 120ms ease, opacity 140ms ease;
}
.row-ai-btn::after { border: 0; }
.row-ai-btn:active { transform: scale(.94); }
.row-ai-btn.has-note {
  border-color: rgba(139, 92, 246, .46);
  background: rgba(139, 92, 246, .18);
  color: #6d28d9;
}
.row-ai-text {
  font-size: 18rpx;
  font-weight: 700;
  white-space: nowrap;
}
.row-empty { padding: 40rpx; color: var(--text-secondary); font-size: 23rpx; text-align: center; }

.footer-note { margin-top: 24rpx; color: var(--text-secondary); font-size: 20rpx; text-align: center; }

/* ── 扩展生词库入口卡 & 视图样式（2192 核心库零污染） ── */
.custom-lexicon-banner {
  display: flex;
  align-items: center;
  gap: 18rpx;
  width: 100%;
  margin: 18rpx 0 0;
  padding: 22rpx 24rpx;
  border-color: rgba(99, 102, 241, .34);
  background-image: linear-gradient(135deg, rgba(99, 102, 241, .14), rgba(217, 119, 6, .06) 72%, transparent);
  transition: transform 120ms ease;
}
.custom-lexicon-banner:active { transform: scale(.985); }
.custom-banner-icon {
  flex: 0 0 auto;
  width: 68rpx;
  height: 68rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 20rpx;
  background: rgba(99, 102, 241, .18);
  color: #4f46e5;
}
.custom-banner-copy { flex: 1; min-width: 0; }
.custom-banner-title {
  display: flex;
  align-items: center;
  gap: 10rpx;
  font-size: 27rpx;
  font-weight: 760;
  color: var(--text);
}
.custom-banner-total {
  padding: 2rpx 12rpx;
  border-radius: 999rpx;
  background: rgba(99, 102, 241, .16);
  color: #4f46e5;
  font-size: 19rpx;
  font-weight: 760;
}
.custom-banner-sub {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8rpx;
  margin-top: 8rpx;
}
.custom-tier-chip {
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  border: 1rpx solid transparent;
  font-size: 18rpx;
  font-weight: 720;
  font-variant-numeric: tabular-nums;
}
.custom-tier-chip.is-tier-extended,
.row-loc-badge.is-tier-extended {
  background: rgba(99, 102, 241, .14);
  border-color: rgba(99, 102, 241, .34);
  color: #4f46e5;
}
.custom-tier-chip.is-tier-beyond,
.row-loc-badge.is-tier-beyond {
  background: rgba(217, 119, 6, .14);
  border-color: rgba(217, 119, 6, .36);
  color: #b45309;
}
.custom-banner-note {
  color: var(--text-secondary);
  font-size: 18rpx;
}
.custom-banner-actions {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 10rpx;
}
.custom-banner-study {
  margin: 0;
  padding: 8rpx 16rpx;
  border-radius: 999rpx;
  border: 0;
  background: linear-gradient(135deg, #6366f1, #8b5cf6);
  color: #ffffff;
  font-size: 19rpx;
  font-weight: 740;
  line-height: 1.3;
}
.custom-banner-study::after { border: 0; }
.custom-banner-cta {
  color: #4f46e5;
  font-size: 21rpx;
  font-weight: 740;
  white-space: nowrap;
}

.custom-summary {
  display: flex;
  flex-direction: column;
  gap: 14rpx;
  margin-bottom: 16rpx;
  padding: 22rpx 24rpx;
  border-color: rgba(99, 102, 241, .28);
  background-image: linear-gradient(135deg, rgba(99, 102, 241, .12), transparent 68%);
}
.custom-summary-acts {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10rpx;
}
.custom-action-btn {
  display: inline-flex;
  align-items: center;
  gap: 6rpx;
  height: 56rpx;
  margin: 0;
  padding: 0 20rpx;
  border-radius: 999rpx;
  border: 1rpx solid transparent;
  font-size: 20rpx;
  font-weight: 720;
  line-height: 1;
  transition: transform 120ms ease;
}
.custom-action-btn::after { border: 0; }
.custom-action-btn:active { transform: scale(.95); }
.custom-action-btn.is-primary {
  background: linear-gradient(135deg, #6366f1, #8b5cf6);
  color: #ffffff;
  box-shadow: 0 8rpx 18rpx -8rpx rgba(99, 102, 241, .52);
}
.custom-action-btn.is-radio {
  border-color: rgba(var(--accent-rgb), .32);
  background: rgba(var(--accent-rgb), .12);
  color: var(--accent-ink);
}
.custom-tier-pills {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8rpx;
}
.custom-filter-pill {
  display: inline-flex;
  align-items: center;
  gap: 6rpx;
}
.custom-filter-pill.is-tier-extended.on {
  background: linear-gradient(135deg, #6366f1, #818cf8);
  border-color: transparent;
  color: #ffffff;
}
.custom-filter-pill.is-tier-beyond.on {
  background: linear-gradient(135deg, #d97706, #f59e0b);
  border-color: transparent;
  color: #ffffff;
}
.row-custom-example,
.row-custom-note {
  display: flex;
  align-items: baseline;
  gap: 8rpx;
  margin-top: 8rpx;
  padding: 6rpx 12rpx;
  border-radius: 12rpx;
  background: var(--surface-soft);
  border: 1rpx solid var(--line);
  font-size: 19rpx;
  line-height: 1.45;
}
.row-custom-label {
  flex: 0 0 auto;
  padding: 1rpx 8rpx;
  border-radius: 6rpx;
  background: rgba(99, 102, 241, .14);
  color: #4f46e5;
  font-size: 17rpx;
  font-weight: 720;
}
.row-custom-label.is-note {
  background: rgba(217, 119, 6, .14);
  color: #b45309;
}
.row-custom-text {
  flex: 1;
  min-width: 0;
  color: var(--text-secondary);
  word-break: break-word;
}
.row-tier-switch-btn {
  display: inline-flex;
  align-items: center;
  height: 44rpx;
  margin: 0;
  padding: 0 12rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(99, 102, 241, .32);
  background: rgba(99, 102, 241, .10);
  color: #4f46e5;
  font-size: 18rpx;
  font-weight: 700;
  line-height: 44rpx;
  white-space: nowrap;
  transition: transform 120ms ease;
}
.row-tier-switch-btn::after { border: 0; }
.row-tier-switch-btn:active { transform: scale(.94); }
.row-del-btn {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 56rpx;
  height: 56rpx;
  margin: 0;
  padding: 0;
  border-radius: 16rpx;
  border: 1rpx solid rgba(215, 76, 100, .28);
  background: rgba(215, 76, 100, .08);
  color: var(--danger);
  transition: transform 120ms ease;
}
.row-del-btn::after { border: 0; }
.row-del-btn:active { transform: scale(.92); }
</style>

<style>
/* 全局主题 / 壁纸 / 玻璃关闭 / 平板覆盖：必须放在非 scoped 块，并用 .words-page 限定作用域 */
html[data-theme="dark"] .words-page .row-wrong-badge.is-watch,
html.has-photo.photo-dark .words-page .row-wrong-badge.is-watch {
  background: rgba(239, 189, 107, .20);
  border-color: rgba(239, 189, 107, .34);
  color: #f6cf8a;
}
html[data-theme="dark"] .words-page .row-wrong-badge.is-habitual,
html.has-photo.photo-dark .words-page .row-wrong-badge.is-habitual {
  background: rgba(251, 146, 60, .24);
  border-color: rgba(251, 146, 60, .42);
  color: #ffc085;
}
html[data-theme="dark"] .words-page .row-wrong-badge.is-nemesis,
html.has-photo.photo-dark .words-page .row-wrong-badge.is-nemesis {
  background: rgba(255, 112, 136, .26);
  border-color: rgba(255, 112, 136, .46);
  color: #ffb0be;
}
html[data-theme="dark"] .words-page .filter-pill.is-wrong.on,
html.has-photo.photo-dark .words-page .filter-pill.is-wrong.on {
  background: linear-gradient(135deg, #e05d74, #ee944d);
  color: #111827;
}
html[data-theme="dark"] .words-page .filter-pill.is-rare.on,
html.has-photo.photo-dark .words-page .filter-pill.is-rare.on {
  background: linear-gradient(135deg, #f2b441, #e8972c);
  color: #1c1917;
}
html[data-theme="dark"] .words-page .filter-pill.is-fav.on,
html.has-photo.photo-dark .words-page .filter-pill.is-fav.on {
  background: linear-gradient(135deg, #facc15, #f59e0b);
  color: #1c1917;
}
html[data-theme="dark"] .words-page .row-fav.on,
html.has-photo.photo-dark .words-page .row-fav.on {
  border-color: rgba(250, 204, 21, .48);
  background: rgba(250, 204, 21, .20);
  color: #fde047;
}
html[data-theme="dark"] .words-page .row-note-preview,
html.has-photo.photo-dark .words-page .row-note-preview {
  border-color: rgba(250, 204, 21, .30);
  background: rgba(250, 204, 21, .12);
}
html[data-theme="dark"] .words-page .row-note-tag,
html.has-photo.photo-dark .words-page .row-note-tag {
  color: #fde047;
}
html[data-theme="dark"] .words-page .word-row.is-highlighted::before,
html.has-photo.photo-dark .words-page .word-row.is-highlighted::before {
  border-color: rgba(var(--accent-rgb), .86);
  background: rgba(var(--accent-rgb), .18);
}
html[data-theme="dark"] .words-page .mask-pill.on,
html.has-photo.photo-dark .words-page .mask-pill.on {
  background: linear-gradient(135deg, #748ffc, #9775fa);
  color: #111827;
}
html[data-theme="dark"] .words-page .mask-cover,
html.has-photo.photo-dark .words-page .mask-cover {
  border-color: rgba(var(--accent-rgb), .46);
  background: rgba(30, 38, 56, .88);
  color: var(--accent-ink);
}
html[data-theme="dark"] .words-page .row-loc-badge,
html.has-photo.photo-dark .words-page .row-loc-badge,
html[data-theme="dark"] .words-page .row-ai-btn,
html.has-photo.photo-dark .words-page .row-ai-btn {
  border-color: rgba(var(--accent-rgb), .38);
  background: rgba(var(--accent-rgb), .18);
  color: var(--accent-ink);
}
html[data-theme="dark"] .words-page .row-loc-badge.is-tier-extended,
html.has-photo.photo-dark .words-page .row-loc-badge.is-tier-extended,
html[data-theme="dark"] .words-page .custom-tier-chip.is-tier-extended,
html.has-photo.photo-dark .words-page .custom-tier-chip.is-tier-extended,
html[data-theme="dark"] .words-page .row-custom-label,
html.has-photo.photo-dark .words-page .row-custom-label,
html[data-theme="dark"] .words-page .row-tier-switch-btn,
html.has-photo.photo-dark .words-page .row-tier-switch-btn {
  background: rgba(99, 102, 241, .24);
  border-color: rgba(129, 140, 248, .46);
  color: #a5b4fc;
}
html[data-theme="dark"] .words-page .row-loc-badge.is-tier-beyond,
html.has-photo.photo-dark .words-page .row-loc-badge.is-tier-beyond,
html[data-theme="dark"] .words-page .custom-tier-chip.is-tier-beyond,
html.has-photo.photo-dark .words-page .custom-tier-chip.is-tier-beyond,
html[data-theme="dark"] .words-page .row-custom-label.is-note,
html.has-photo.photo-dark .words-page .row-custom-label.is-note {
  background: rgba(217, 119, 6, .24);
  border-color: rgba(251, 191, 36, .46);
  color: #fcd34d;
}
html[data-theme="dark"] .words-page .custom-lexicon-banner,
html.has-photo.photo-dark .words-page .custom-lexicon-banner,
html[data-theme="dark"] .words-page .custom-summary,
html.has-photo.photo-dark .words-page .custom-summary {
  border-color: rgba(129, 140, 248, .36);
  background-image: linear-gradient(135deg, rgba(99, 102, 241, .20), rgba(217, 119, 6, .08) 72%, transparent);
}
html[data-theme="dark"] .words-page .custom-banner-icon,
html.has-photo.photo-dark .words-page .custom-banner-icon,
html[data-theme="dark"] .words-page .custom-banner-total,
html.has-photo.photo-dark .words-page .custom-banner-total {
  background: rgba(99, 102, 241, .26);
  color: #c7d2fe;
}
html[data-theme="dark"] .words-page .custom-banner-cta,
html.has-photo.photo-dark .words-page .custom-banner-cta {
  color: #a5b4fc;
}
html[data-theme="dark"] .words-page .row-del-btn,
html.has-photo.photo-dark .words-page .row-del-btn {
  border-color: rgba(255, 130, 149, .36);
  background: rgba(255, 130, 149, .16);
  color: #ff8ea1;
}
html[data-theme="dark"] .words-page .row-ai-btn.has-note,
html.has-photo.photo-dark .words-page .row-ai-btn.has-note {
  border-color: rgba(167, 139, 250, .52);
  background: rgba(139, 92, 246, .26);
  color: #ddd6fe;
}
html[data-theme="dark"] .words-page .fav-link-button,
html.has-photo.photo-dark .words-page .fav-link-button,
html[data-theme="dark"] .words-page .known-fav-link,
html.has-photo.photo-dark .words-page .known-fav-link {
  border-color: rgba(250, 204, 21, .44);
  background: rgba(250, 204, 21, .18);
  color: #fde047;
}
html[data-theme="dark"] .words-page .row-known-btn.is-mark,
html.has-photo.photo-dark .words-page .row-known-btn.is-mark,
html[data-theme="dark"] .words-page .row-known-tag,
html.has-photo.photo-dark .words-page .row-known-tag {
  border-color: rgba(52, 211, 153, .42);
  background: rgba(16, 185, 129, .22);
  color: #6ee7b7;
}
html[data-theme="dark"] .words-page .learn-tab.is-known.on,
html.has-photo.photo-dark .words-page .learn-tab.is-known.on {
  background: linear-gradient(135deg, #10b981, #059669);
  color: #052e1e;
}
html[data-theme="dark"] .words-page .known-summary,
html.has-photo.photo-dark .words-page .known-summary {
  border-color: rgba(52, 211, 153, .30);
  background-image: linear-gradient(135deg, rgba(16, 185, 129, .15), transparent 65%);
}
/* 词条连续线性温度边光由 --temp-border / --temp-glow / --temp-bg 动态变量提供 */

html[data-theme="dark"] .words-page .rare-banner,
html.has-photo.photo-dark .words-page .rare-banner {
  border-color: rgba(245, 189, 86, .34);
  background-image: linear-gradient(135deg, rgba(245, 189, 86, .16), rgba(217, 119, 6, .08) 68%, transparent);
}
html[data-theme="dark"] .words-page .rare-banner-icon,
html.has-photo.photo-dark .words-page .rare-banner-icon {
  background: rgba(245, 189, 86, .22);
  color: #fcd380;
}
html[data-theme="dark"] .words-page .rare-banner-badge,
html.has-photo.photo-dark .words-page .rare-banner-badge,
html[data-theme="dark"] .words-page .summary-rare-link,
html.has-photo.photo-dark .words-page .summary-rare-link,
html[data-theme="dark"] .words-page .row-rare-badge,
html.has-photo.photo-dark .words-page .row-rare-badge,
html[data-theme="dark"] .words-page .row-rare-toggle,
html.has-photo.photo-dark .words-page .row-rare-toggle {
  background: rgba(245, 189, 86, .22);
  border-color: rgba(245, 189, 86, .38);
  color: #fcd88f;
}
html[data-theme="dark"] .words-page .rare-banner-cta,
html.has-photo.photo-dark .words-page .rare-banner-cta {
  background: linear-gradient(135deg, #f2b441, #e8972c);
  color: #1c1917;
}
html[data-theme="dark"] .words-page .row-rare-line,
html.has-photo.photo-dark .words-page .row-rare-line,
html[data-theme="dark"] .words-page .row-rare-detail,
html.has-photo.photo-dark .words-page .row-rare-detail {
  background: rgba(245, 189, 86, .12);
  border-color: rgba(245, 189, 86, .28);
}
html[data-theme="dark"] .words-page .row-rare-label,
html.has-photo.photo-dark .words-page .row-rare-label {
  color: #fcd380;
}

html.glass-off .words-page .word-sheet,
html.glass-off .words-page .rare-banner,
html.glass-off .words-page .custom-lexicon-banner,
html.glass-off .words-page .custom-summary,
html.glass-off .words-page .search-bar,
html.glass-off .words-page .search-status,
html.glass-off .words-page .known-summary,
html.glass-off .words-page .known-search-bar {
  background-color: var(--surface);
  background-image: none;
}

html.is-wide .words-page .words-heading { margin-left: 28rpx; }
html.is-wide .words-page .words-heading .top-title { font-size: 38rpx; }
html.is-wide .words-page .learn-tabs,
html.is-wide .words-page .known-summary,
html.is-wide .words-page .known-search-bar,
html.is-wide .words-page .custom-summary,
html.is-wide .words-page .custom-lexicon-banner,
html.is-wide .words-page .search-bar,
html.is-wide .words-page .search-status,
html.is-wide .words-page .scope-card,
html.is-wide .words-page .rare-banner,
html.is-wide .words-page .words-controls,
html.is-wide .words-page .word-sheet { max-width: 1080px; }
html.is-wide .words-page .scope-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14rpx 28rpx;
}
html.is-wide .words-page .scope-row { min-width: 0; }
html.is-wide .words-page .word-sheet {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
html.is-wide .words-page .word-row { min-width: 0; padding: 18rpx 26rpx; }
html.is-wide .words-page .word-row:nth-child(-n+2) { border-top: 0; }
html.is-wide .words-page .word-row:nth-child(even) { border-left: 1rpx solid var(--sheet-line); }
html.is-wide .words-page .row-empty { grid-column: 1 / -1; }
html.is-wide .words-page .row-word { font-size: 36rpx; }
html.is-wide .words-page .row-meaning { font-size: 24rpx; }
</style>
