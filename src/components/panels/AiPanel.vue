<template>
  <view class="ai-page" :class="{ 'has-pending-images': view === 'chat' && pendingImages.length > 0 }">
    <!-- 顶部一行固定在屏幕上：聊天从它下面滚过去，它不会跟着消失 -->
    <view class="ai-head" :class="{ 'is-solid': scrolled, 'is-chat': view === 'chat' }">
      <view class="top-bar">
        <button v-if="view === 'chat'" class="icon-button back-button" aria-label="返回模型页" @click="backToModels">
          <AppIcon name="back" :size="22" />
        </button>
        <view class="top-heading">
          <view class="top-title">{{ view === 'chat' ? (aiRuntime.activeSession?.title || 'AI 对话') : 'AI' }}</view>
          <view class="top-subtitle" :class="{ 'is-alert': headStatus.tone === 'alert', 'is-ok': headStatus.tone === 'ok' }">{{ headStatus.text }}</view>
        </view>
        <view class="top-actions">
          <button
            v-if="view === 'chat'"
            class="icon-button session-trigger-btn"
            aria-label="切换对话或新建话题"
            @click="openSessionDrawer"
          >
            <AppIcon name="list" :size="20" />
            <view
              v-if="otherSessionsUnreadCount > 0 || otherSessionsRunningCount > 0"
              class="session-head-dot"
              :class="{ 'is-running': otherSessionsRunningCount > 0 && otherSessionsUnreadCount === 0 }"
              aria-hidden="true"
            />
          </button>
          <button
            v-if="view === 'chat'"
            class="icon-button"
            aria-label="新建话题"
            @click="onCreateSession"
          >
            <AppIcon name="plus" :size="20" />
          </button>
          <button v-if="view === 'chat' && aiRuntime.messages.length" class="icon-button" aria-label="清空当前会话" @click="askClear">
            <AppIcon name="trash" :size="20" />
          </button>
          <button class="icon-button" aria-label="设置" @click="openSettings">
            <AppIcon name="gear" :size="21" />
          </button>
        </view>
      </view>
    </view>

    <!-- ═══ 一级：模型页 ═══
         v3.9.12：不再按"已选哪套方案"只显示一张卡，而是云端 / 本地两张平级卡片
         常驻同屏。每张卡片自己管状态、自己带「开始对话」按钮，点谁就进谁的对话。 -->
    <view v-if="view === 'models'" class="page-content model-home">

      <!-- ── 魔性串词小剧场 快捷启动卡 ── -->
      <view
        class="glass-card ai-story-card fade-up"
        role="button"
        tabindex="0"
        aria-label="打开魔性串词小剧场"
        @click="openStoryTheater"
        @keydown.enter.prevent="openStoryTheater"
        @keydown.space.prevent="openStoryTheater"
      >
        <view class="ai-story-icon">
          <AppIcon name="sparkles" :size="20" />
        </view>
        <view class="ai-story-body">
          <view class="ai-story-head">
            <text class="ai-story-title">魔性串词小剧场</text>
            <text class="ai-story-count" :class="{ 'is-zero': storyWrongCount === 0 }">
              {{ storyWrongCount > 0 ? `可串 ${storyWrongCount} 个错词` : '暂无错词 · 可随机串记' }}
            </text>
          </view>
          <text class="ai-story-desc">把易错词编成上头短剧，点词查义点读</text>
        </view>
        <view class="ai-story-cta">
          <text>开演</text>
          <AppIcon name="send" :size="14" />
        </view>
      </view>

      <!-- ── 上：云端模型卡片 ── -->
      <view class="glass-card provider-card cloud-provider fade-up">
        <view class="provider-head">
          <view class="provider-badge is-cloud">
            <AppIcon name="cloud" :size="18" />
            <text>云端模型</text>
          </view>
          <text class="provider-status" :class="cloudStatus.tone ? 'is-' + cloudStatus.tone : ''">{{ cloudStatus.short }}</text>
        </view>
        <view class="provider-title">{{ cloudStatus.title }}</view>
        <view class="provider-copy">{{ cloudStatus.hint }}</view>

        <!-- 多套云端配置快捷秒切胶囊 -->
        <view v-if="lab.ai.provider === 'cloud' && lab.cloudProfiles.length > 0" class="profile-quick-bar">
          <view class="profile-quick-head">
            <text class="profile-quick-label">快捷切换配置</text>
            <button class="profile-quick-manage" @click="openKey">管理配置</button>
          </view>
          <view class="profile-quick-list">
            <button
              v-for="profile in lab.cloudProfiles"
              :key="profile.id"
              class="profile-quick-chip"
              :class="{ 'is-active': lab.ai.activeProfileId === profile.id }"
              @click="quickSwitchProfile(profile.id, profile.name)"
            >
              <text class="profile-quick-name">{{ profile.name }}</text>
              <text class="profile-quick-model">{{ profile.model }}</text>
            </button>
          </view>
        </view>

        <!-- 云端配置入口：没连通时给一个明确的设置入口，随时可点 -->
        <button class="provider-config" @click="openKey">
          <AppIcon name="gear" :size="16" />
          <text>{{ cloudConfigured ? (lab.cloudProfiles.length > 0 ? `管理配置（${lab.cloudProfiles.length} 套）` : '修改云端配置') : '填写 API Key / 联网' }}</text>
        </button>

        <button class="primary-button enter-chat-btn" :disabled="!cloudStatus.ready" @click="startChat('cloud')">
          <text>{{ cloudStatus.ready ? '开始对话' : '未就绪' }}</text>
          <AppIcon name="send" :size="17" />
        </button>
      </view>

      <!-- ── 下：本地模型卡片 ── -->
      <view class="glass-card provider-card local-provider fade-up">
        <view class="provider-head">
          <view class="provider-badge is-local">
            <AppIcon name="cpu" :size="18" />
            <text>本地模型</text>
          </view>
          <text class="provider-status" :class="localStatus.tone ? 'is-' + localStatus.tone : ''">{{ localStatus.short }}</text>
        </view>
        <view class="provider-title">{{ localStatus.title }}</view>
        <view class="provider-copy">{{ localStatus.hint }}</view>

        <!-- 本地卡片自带电源开关：关掉就卸模型省性能 -->
        <view class="provider-switch-row">
          <view class="switch-label">
            <text class="switch-name">本地引擎</text>
            <text class="switch-state" :class="{ 'is-on': lab.localLoaded }">
              {{ lab.localLoaded ? '运行中 · 占运行内存' : '已关闭 · 不占性能' }}
            </text>
          </view>
          <button
            class="engine-toggle"
            :class="{ 'is-on': lab.localLoaded, 'is-busy': loadingModel }"
            :disabled="loadingModel"
            role="switch"
            :aria-checked="lab.localLoaded ? 'true' : 'false'"
            aria-label="本地模型开关"
            @click="toggleEngine"
          >
            <view class="engine-knob" />
          </button>
        </view>

        <!-- 离线应急推荐速览（需求 3） -->
        <view class="local-rec-box">
          <view class="local-rec-head">
            <text class="local-rec-title">离线 / 断网应急备胎</text>
            <text class="local-rec-sub">仅精选 3 款 Qwen Q4_K_M 稳定轻量模型</text>
          </view>
          <view class="local-rec-list">
            <view v-for="rec in LOCAL_MODEL_RECOMMENDATIONS" :key="rec.id" class="local-rec-item">
              <view class="local-rec-row">
                <text class="local-rec-name">{{ rec.title }}</text>
                <text class="local-rec-tier" :class="rec.recommendedComplexity === 'lite' ? 'is-lite' : 'is-std'">{{ rec.complexityLabel }}</text>
              </view>
              <text class="local-rec-meta">{{ rec.sizeLabel }} · {{ rec.ramRequirement }}</text>
            </view>
          </view>
        </view>

        <!-- 本地还没加载时的动作区：选文件 / 看教程 -->
        <template v-if="!lab.localLoaded">
          <button class="provider-config" :disabled="loadingModel" @click="pickFromFile">
            <AppIcon name="folder" :size="16" />
            <text>{{ loadingModel ? '正在加载，请稍候…' : (lab.localModelPath ? '重新选择模型文件' : '选择本地模型文件 .gguf') }}</text>
          </button>
          <view v-if="loadError" class="load-error">{{ loadError }}</view>
          <button class="provider-config is-quiet" @click="openGuide">
            <AppIcon name="book" :size="16" />
            <text>看部署教程</text>
          </button>
        </template>

        <!-- 已存模型副本管理 -->
        <view class="stored-section">
          <view class="stored-head">
            <text class="stored-title">手机里已存的模型</text>
            <text v-if="storedTotal" class="stored-total">共 {{ storedTotal }}</text>
            <button class="stored-refresh" :disabled="storedLoading" @click="refreshStored">刷新</button>
          </view>
          <template v-if="stored.length">
            <view v-for="file in stored" :key="file.path" class="stored-item" :class="{ 'is-active': file.active }">
              <view class="stored-meta">
                <text class="stored-name">{{ file.name }}</text>
                <text class="stored-sub">{{ formatModelSize(file.size) }}<text v-if="file.active" class="stored-active-tag"> · 当前使用中</text></text>
              </view>
              <button
                v-if="!file.active"
                class="stored-use"
                :disabled="loadingModel || !!switchingTo"
                @click="switchToStored(file)"
              >
                {{ switchingTo === file.name ? '切换中' : '用这个' }}
              </button>
              <button class="stored-del" :disabled="deleting" @click="askDeleteStored(file)">
                <AppIcon name="trash" :size="16" />
              </button>
            </view>
            <view class="stored-hint">点「用这个」就能换一个模型开启（不用先关引擎，也不用重新选文件）。卸载只是关掉引擎不删文件；这里删除才会真正腾出空间。源文件在「下载」目录里的不受影响。</view>
          </template>
          <view v-else class="stored-empty">
            {{ storedLoading ? '正在读取…' : '还没有存过模型副本' }}
          </view>
        </view>

        <button class="primary-button enter-chat-btn" :disabled="!localStatus.ready" @click="startChat('local')">
          <text>{{ localStatus.ready ? '开始对话' : '未加载模型' }}</text>
          <AppIcon name="send" :size="17" />
        </button>
      </view>
    </view>

    <!-- ═══ 二级：对话页（只聊天，不放模型开关） ═══ -->
    <view v-else ref="chatContentEl" class="page-content chat-view" @scroll="onInnerChatScroll">
      <!-- 多会话轻巧切换条（与悬浮球严格同脑） -->
      <view class="chat-session-bar glass-card">
        <button class="chat-session-pill" @click="openSessionDrawer">
          <AppIcon name="list" :size="15" />
          <text class="chat-session-pill-title">{{ aiRuntime.activeSession?.title || '新话题' }}</text>
          <text v-if="aiRuntime.sessions.length > 1" class="chat-session-pill-count">{{ aiRuntime.sessions.length }}</text>
          <text v-if="otherSessionsRunningCount > 0" class="chat-session-pill-running">后台 {{ otherSessionsRunningCount }} 生成中</text>
          <view v-if="otherSessionsUnreadCount > 0" class="chat-session-pill-dot" aria-hidden="true" />
        </button>
        <button class="chat-session-new-btn" @click="onCreateSession">
          <AppIcon name="plus" :size="14" />
          <text>新话题</text>
        </button>
      </view>

      <!-- 对话顶栏多配置秒切胶囊 -->
      <view v-if="activeProvider === 'cloud' && lab.ai.provider === 'cloud' && lab.cloudProfiles.length > 0" class="chat-profile-bar glass-card">
        <scroll-view scroll-x class="chat-profile-scroll" :show-scrollbar="false">
          <view class="chat-profile-track">
            <button
              v-for="profile in lab.cloudProfiles"
              :key="profile.id"
              class="chat-profile-chip"
              :class="{ 'is-active': lab.ai.activeProfileId === profile.id }"
              @click="quickSwitchProfile(profile.id, profile.name)"
            >
              <text class="chat-profile-name">{{ profile.name }}</text>
            </button>
          </view>
        </scroll-view>
        <button class="chat-profile-manage" @click="openKey">管理配置</button>
      </view>

      <view v-if="!aiRuntime.messages.length" class="suggest fade-up">
        <view class="suggest-title">可以这样问</view>
        <button v-for="item in suggestions" :key="item" class="suggest-item" @click="ask(item)">
          <text class="suggest-text">{{ item }}</text>
          <AppIcon name="send" :size="15" />
        </button>
      </view>

      <view ref="threadEl" class="thread">
        <view v-for="(turn, index) in aiRuntime.messages" :key="turn.id" class="turn" :class="turn.role">
          <view class="turn-avatar" :class="turn.role">
            <AppIcon :name="turn.role === 'user' ? 'pen' : 'spark'" :size="15" />
          </view>
          <view
            class="bubble"
            :class="[turn.role, { 'is-failed': turn.failed }]"
            @touchstart="onBubblePressStart"
            @touchmove="onBubblePressMove"
            @touchend="onBubblePressEnd"
            @touchcancel="onBubblePressEnd"
          >
            <text v-if="turn.role === 'user' && turn.contextLabel" class="bubble-ctx-tag">{{ turn.contextLabel }}</text>
            <ChatImageThumbnails v-if="turn.images && turn.images.length" :images="turn.images" />
            <!-- 助教回答纯模板安全渲染（零 v-html / innerHTML；自动净化 <<<EXAM_IMPORT>>> 协议块） -->
            <view v-if="turn.role === 'assistant' && turn.pending && !turn.content" class="bubble-thinking">
              <text class="thinking-text">{{ aiRuntime.chatStatusText || '正在思考…' }}</text>
              <view class="dot" /><view class="dot" /><view class="dot" />
            </view>
            <view v-else-if="turn.role === 'assistant'" class="bubble-text md-safe">
              <SafeMarkdownView :content="formatDisplayContent(turn.content)" />
            </view>
            <text v-else-if="turn.content" class="bubble-text">{{ turn.content }}</text>
            <view v-if="turn.failed" class="bubble-actions">
              <button class="retry" @click="retry">重发</button>
              <button class="retry is-ghost" @click="openKey">改接入参数</button>
            </view>
          </view>

          <!-- 工具执行回执卡（零重复动词前缀；写入操作带一键撤销） -->
          <view
            v-if="turn.role === 'assistant' && turn.receipts && turn.receipts.length"
            class="receipt-list"
          >
            <view
              v-for="rc in turn.receipts"
              :key="rc.id"
              class="receipt-card"
              :class="{
                'is-write': rc.group === 'write' && rc.ok,
                'is-fail': !rc.ok,
                'is-undone': rc.undone,
                'is-clickable': isReceiptClickable(rc)
              }"
              @click="onClickReceipt(rc)"
            >
              <view class="receipt-main">
                <AppIcon
                  v-if="receiptDisplay(rc).showReadIcon"
                  class="receipt-icon"
                  name="check"
                  :size="13"
                />
                <text v-if="receiptDisplay(rc).tag" class="receipt-tag">{{ receiptDisplay(rc).tag }}</text>
                <text class="receipt-text">{{ receiptDisplay(rc).text }}</text>
                <text v-if="isReceiptClickable(rc)" class="receipt-jump" aria-hidden="true">›</text>
              </view>
              <button
                v-if="rc.group === 'write' && rc.ok && rc.undoPayload"
                class="receipt-undo-btn"
                :disabled="rc.undone"
                @click.stop="undoReceipt(turn.id, rc.id)"
              >{{ rc.undone ? '已撤销' : '撤销' }}</button>
            </view>
          </view>

          <!-- 联网搜索参考来源卡片（零 v-html） -->
          <view
            v-if="turn.role === 'assistant' && turn.sources && turn.sources.length"
            class="sources-box"
          >
            <text class="sources-head">参考来源（{{ turn.sources.length }}）</text>
            <view class="sources-list">
              <button
                v-for="(src, sIdx) in turn.sources"
                :key="`${turn.id}_src_${sIdx}`"
                class="source-chip"
                @click.stop="openOrCopySource(src)"
                @touchstart.stop
              >
                <text class="source-title">{{ src.title || src.url || '参考链接' }}</text>
                <text v-if="src.url" class="source-host">{{ formatSourceHost(src.url) }}</text>
              </button>
            </view>
          </view>

          <!-- 回答操作栏：收藏 / 朗读 / 复制 / 截断续写 -->
          <view v-if="turn.role === 'assistant' && !turn.pending && !turn.failed && turn.content.trim()" class="assistant-actions">
            <button
              class="speak-btn fav-btn"
              :class="{ 'is-fav': isReplyFavorited(turn) }"
              :aria-label="isReplyFavorited(turn) ? '取消收藏这条回复' : '收藏这条回复'"
              @click.stop="toggleFavoriteReply(turn)"
              @touchstart.stop
            >
              <text>{{ isReplyFavorited(turn) ? '★ 已收藏' : '☆ 收藏' }}</text>
            </button>
            <button
              class="speak-btn"
              :class="{ 'is-speaking': speakingMsgId === turn.id }"
              :aria-label="speakingMsgId === turn.id ? '停止朗读' : '朗读这条回答'"
              @click.stop="toggleSpeak(turn)"
              @touchstart.stop
            >
              <AppIcon name="volume" :size="15" />
              <text>{{ speakingMsgId === turn.id ? '停止' : '朗读' }}</text>
            </button>
            <button
              class="speak-btn"
              aria-label="复制这条回答"
              @click.stop="copyBubble(turn.content)"
              @touchstart.stop
            >
              <text>复制</text>
            </button>
            <button
              v-if="hasTranscribedReading(turn.content)"
              class="import-exam-btn"
              aria-label="一键导入真题工坊"
              @click.stop="importReadingToExam(turn.content)"
              @touchstart.stop
            >
              <text>📄 一键导入真题工坊</text>
            </button>
            <button
              v-if="turn.truncated && !waiting && index === aiRuntime.messages.length - 1"
              class="continue-btn"
              @click.stop="continueReply(turn.id)"
              @touchstart.stop
            >
              <AppIcon name="sparkles" :size="14" />
              <text>继续生成 / 续写</text>
            </button>
          </view>
          <view
            v-if="turn.role === 'assistant' && !turn.failed && turn.truncated && (waiting || index !== aiRuntime.messages.length - 1)"
            class="truncated-tip"
          >
            内容达到当前输出长度上限，已截断
          </view>
          <!-- 模型生成的「你可能还想问」：只在最新一条 AI 回复下显示 -->
          <view
            v-if="lab.followUpsEnabled && index === aiRuntime.messages.length - 1 && turn.role === 'assistant' && !turn.pending && !turn.failed && turn.followUps && turn.followUps.length"
            class="followups"
          >
            <view class="followups-title">你可能还想问</view>
            <button
              v-for="q in turn.followUps"
              :key="q"
              class="followup-item"
              @click.stop="useFollowUp(q)"
              @touchstart.stop
            >
              <text class="followup-text">{{ q }}</text>
              <AppIcon name="send" :size="13" />
            </button>
          </view>
        </view>
      </view>
    </view>

    <!-- 输入条：只在二级对话页显示 -->
    <view v-if="view === 'chat' && status.ready" class="composer">
      <!-- 脱离底部时在输入栏上方独立行显示「回到底部 ↓」，几何上永不与下方工具栏重叠且防抢焦点 -->
      <view v-if="!autoFollow && aiRuntime.messages.length > 0" class="composer-float-row">
        <button
          class="chat-scroll-bottom-btn"
          aria-label="回到底部"
          @touchstart.prevent="onTapScrollBottom"
          @mousedown.prevent
          @click.prevent="onTapScrollBottom"
        >回到底部 ↓</button>
      </view>
      <view class="composer-toolbar">
        <button
          class="web-search-pill"
          :class="{ 'is-on': webSearchActive, 'is-unready': !webSearchConfigured }"
          :aria-pressed="webSearchActive"
          @click="toggleWebSearch"
        >
          <text class="web-pill-dot" aria-hidden="true" />
          <text>🌐 联网搜索</text>
          <text class="web-pill-state">{{ webSearchActive ? '开' : (webSearchConfigured ? '关' : '未配') }}</text>
        </button>
        <button
          v-if="lab.ai.provider === 'cloud'"
          class="web-search-pill"
          :class="{ 'is-on': currentEffort !== 'auto' }"
          :aria-label="`切换思考强度，当前${currentEffortLabel}`"
          @click="cycleReasoningEffort"
        >
          <text>🧠 思考</text>
          <text class="web-pill-state">{{ currentEffortLabel }}</text>
        </button>
        <text v-if="!waiting" class="composer-tool-badge" :class="{ 'is-lite': activeToolCount === 0 }">
          {{ activeToolCount === 0 ? '零工具极简' : `工具箱 ${activeToolCount}/${AI_ALL_TOOL_IDS.length}` }}
        </text>
        <button
          v-else
          class="composer-stop-pill"
          aria-label="停止生成"
          @click="stopGeneration"
        >停止生成</button>
      </view>
      <view v-if="pendingImages.length > 0" class="composer-image-bar-wrap">
        <ChatImageBar
          :images="pendingImages"
          :disabled="waiting || uploadingImage"
          @remove="removePendingImage"
          @quick-send="onQuickImageSend"
        />
      </view>
      <view v-if="imageMenuOpen" class="composer-image-menu glass-card">
        <button class="composer-image-menu-item" :disabled="uploadingImage" @click="pickImages('camera')">
          <text>📷 拍照识图</text>
        </button>
        <button class="composer-image-menu-item" :disabled="uploadingImage" @click="pickImages('album')">
          <text>🖼️ 相册选图</text>
        </button>
      </view>
      <view class="composer-inner glass-card">
        <button
          class="composer-img-btn"
          :class="{ 'is-has': pendingImages.length > 0, 'is-off': !panelVisionSupported }"
          :disabled="waiting || uploadingImage"
          aria-label="添加图片"
          @click="onClickImageBtn"
        >
          <AppIcon name="image" :size="20" />
          <text v-if="pendingImages.length > 0" class="composer-img-count">{{ pendingImages.length }}</text>
        </button>
        <textarea
          v-model="draft"
          class="composer-input"
          :maxlength="MAX_INPUT"
          :disabled="waiting"
          :focus="composerFocused"
          auto-height
          :show-confirm-bar="false"
          placeholder="问词、问句子，或贴图拍题…"
          placeholder-class="composer-ph"
          confirm-type="send"
          @blur="composerFocused = false"
          @confirm="submit"
        />
        <button
          v-if="waiting"
          class="send is-stop"
          aria-label="停止生成"
          @click="stopGeneration"
        >
          <text class="stop-square" />
        </button>
        <button v-else class="send" :class="{ 'is-ready': canSend }" :disabled="!canSend" aria-label="发送" @click="submit">
          <AppIcon name="send" :size="19" />
        </button>
      </view>
      <view class="composer-hint">{{ composerHint }}</view>
    </view>

    <!-- 多会话切换抽屉（纯 transform/opacity 动效） -->
    <view
      v-if="sessionDrawerOpen"
      class="session-drawer-mask"
      role="dialog"
      aria-modal="true"
      aria-label="对话会话列表"
      @click="closeSessionDrawer"
    >
      <view class="session-drawer glass-card" @click.stop>
        <view class="sd-head">
          <text class="sd-title">全部话题（{{ aiRuntime.sessions.length }}）</text>
          <view class="sd-head-acts">
            <button class="sd-new-btn" @click="onCreateSession">
              <AppIcon name="plus" :size="14" />
              <text>新话题</text>
            </button>
            <button class="sd-close-btn" aria-label="关闭话题列表" @click="closeSessionDrawer">
              <AppIcon name="close" :size="17" />
            </button>
          </view>
        </view>
        <scroll-view scroll-y class="sd-list">
          <view
            v-for="sess in aiRuntime.sortedSessions"
            :key="sess.id"
            class="sd-item"
            :class="{ 'is-active': sess.id === aiRuntime.activeSessionId }"
            @click="onSelectSession(sess.id)"
          >
            <view class="sd-item-main">
              <view v-if="renamingSessionId === sess.id" class="sd-rename-row" @click.stop>
                <input
                  v-model="renameDraft"
                  class="sd-rename-input"
                  :maxlength="40"
                  placeholder="输入话题名称"
                  @confirm="confirmRenameSession"
                />
                <button class="sd-mini-btn is-primary" @click="confirmRenameSession">保存</button>
                <button class="sd-mini-btn" @click="cancelRenameSession">取消</button>
              </view>
              <template v-else>
                <view class="sd-item-title-row">
                  <text v-if="sess.pinned" class="sd-pin-tag">📌</text>
                  <text class="sd-item-title">{{ sess.title || '新话题' }}</text>
                  <text v-if="aiRuntime.isSessionRunning(sess.id)" class="sd-running-badge">生成中</text>
                  <view
                    v-else-if="sess.unread && sess.id !== aiRuntime.activeSessionId"
                    class="sd-unread-dot"
                    aria-hidden="true"
                  />
                </view>
                <text class="sd-item-meta">{{ sess.messages.length }} 条消息 · {{ formatSessionTime(sess.updatedAt) }}</text>
              </template>
            </view>
            <view v-if="renamingSessionId !== sess.id" class="sd-item-acts" @click.stop>
              <button class="sd-mini-btn" @click="startRenameSession(sess)">改名</button>
              <button class="sd-mini-btn" @click="aiRuntime.togglePinSession(sess.id)">{{ sess.pinned ? '取消置顶' : '置顶' }}</button>
              <button class="sd-mini-btn is-danger" @click="onDeleteSession(sess.id)">删除</button>
            </view>
          </view>
        </scroll-view>
      </view>
    </view>

    <AiSetupDialog v-model="setupOpen" :start="setupStart" @local="onLocal" @saved="onSaved" />

    <ConfirmDialog
      v-if="clearOpen"
      :model-value="true"
      title="清空对话"
      content="这台手机上的对话记录会被删掉，API Key 和接入方案不受影响。"
      confirm-text="清空"
      cancel-text="留着"
      :danger="true"
      @confirm="doClear"
      @cancel="clearOpen = false"
    />

    <ConfirmDialog
      v-if="unloadOpen"
      :model-value="true"
      title="关闭本地模型"
      :content="`关闭 ${lab.localModelName || '本地模型'}，释放它占用的运行内存。只是关掉引擎，模型文件仍留在手机里、不会删除，下次打开开关就能重新加载。`"
      confirm-text="关闭模型"
      cancel-text="继续用"
      :danger="true"
      @confirm="doUnload"
      @cancel="unloadOpen = false"
    />

    <ConfirmDialog
      v-if="deleteTarget"
      :model-value="true"
      title="删除本地模型"
      :content="`把 ${deleteTarget.name} 从手机里彻底删除，腾出 ${formatModelSize(deleteTarget.size)} 空间。你在「下载」目录里自己放的源文件不会被删，下次还能重新选。`"
      confirm-text="删除释放空间"
      cancel-text="留着"
      :danger="true"
      @confirm="doDeleteStored"
      @cancel="deleteTarget = null"
    />
  </view>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import AiSetupDialog from '@/components/AiSetupDialog.vue';
import ChatImageBar from '@/components/ChatImageBar.vue';
import ChatImageThumbnails from '@/components/ChatImageThumbnails.vue';
import ConfirmDialog from '@/components/ConfirmDialog.vue';
import SafeMarkdownView from '@/components/SafeMarkdownView.vue';
import {
  useAiRuntimeStore,
  type AiChatReceiptItem,
  type AiChatSession,
  type AiRuntimeMessage,
  type AiRuntimeSource
} from '@/stores/aiRuntime';
import { useLabStore } from '@/stores/lab';
import { useProgressStore } from '@/stores/progress';
import { useSettingsStore } from '@/stores/settings';
import { findAnyWordByText, getWordById, isCustomWord } from '@/utils/wordLookup';
import { useTTS } from '@/composables/useTTS';
import { REASONING_EFFORT_OPTIONS, getVisionStatus, isValidApiKey, maskApiKey, normalizeReasoningEffort } from '@/utils/ai';
import { formatToolReceiptDisplay } from '@/utils/aiAgentTools';
import { AI_ALL_TOOL_IDS, getActiveAiToolIds } from '@/utils/aiComplexity';
import { resolveWebSearchEndpoint } from '@/utils/webSearch';
import { setChatActive, useBackOverlay } from '@/utils/backNav';
import { MAX_INPUT } from '@/utils/chat';
import {
  MAX_CHAT_ATTACHMENTS,
  extractTranscribedReading,
  savePendingExamImport,
  stripExamImportBlock,
  type ChatImageRef
} from '@/utils/chatContracts';
import { playTapFeedback } from '@/utils/feedback';
import { localDateKey } from '@/utils/heatmap';
import { deleteImage, deleteImages, saveImage } from '@/utils/imageStore';
import { compressChatImageFile, extractClipboardImageFiles, pickChatImageFiles } from '@/utils/photo';
import { useScrollLock } from '@/utils/scrollLock';
import {
  LOCAL_MODEL_RECOMMENDATIONS,
  deleteStoredModel,
  formatModelSize,
  listStoredModels,
  loadModel,
  pickModel as pickModelFile,
  modelStatus,
  unloadModel,
  type StoredModel
} from '@/utils/localModel';

const lab = useLabStore();
const progress = useProgressStore();
const settings = useSettingsStore();
const aiRuntime = useAiRuntimeStore();

const activeToolCount = computed(() => getActiveAiToolIds(settings.aiFeatures).length);
const webSearchConfigured = computed(() => {
  if (!lab.ai.network) return false;
  const endpoint = resolveWebSearchEndpoint(settings.webSearchProvider, settings.webSearchEndpoint);
  if (!/^https?:\/\/[^\s/]+/i.test(endpoint)) return false;
  if (settings.webSearchProvider !== 'custom' && !settings.webSearchKey.trim()) return false;
  return true;
});
const webSearchActive = computed(() => settings.webSearchEnabled && webSearchConfigured.value);

const currentEffort = computed(() => normalizeReasoningEffort(lab.ai.reasoningEffort));
const currentEffortLabel = computed(
  () => REASONING_EFFORT_OPTIONS.find((item) => item.value === currentEffort.value)?.shortLabel || '自动'
);

function cycleReasoningEffort() {
  const idx = REASONING_EFFORT_OPTIONS.findIndex((item) => item.value === currentEffort.value);
  const next = REASONING_EFFORT_OPTIONS[(idx + 1) % REASONING_EFFORT_OPTIONS.length];
  lab.setReasoningEffort(next.value);
  uni.showToast({ title: `思考强度：${next.label}`, icon: 'none', duration: 1100 });
}

function toggleWebSearch() {
  void playTapFeedback();
  if (!lab.ai.network) {
    uni.showToast({ title: '请先在设置中开启「联网」总开关', icon: 'none', duration: 1800 });
    return;
  }
  if (!webSearchConfigured.value) {
    uni.showToast({ title: '请先前往「设置 → AI 私教 → 联网搜索 API」填写密钥', icon: 'none', duration: 2200 });
    return;
  }
  const next = !settings.webSearchEnabled;
  settings.setWebSearchConfig({ webSearchEnabled: next });
  uni.showToast({ title: next ? '已开启联网搜索' : '已关闭联网搜索', icon: 'none', duration: 1200 });
}

function formatSourceHost(url?: string): string {
  if (!url) return '';
  try {
    return new URL(url).host.replace(/^www\./i, '');
  } catch {
    return url.slice(0, 28);
  }
}

function openOrCopySource(src: AiRuntimeSource) {
  const target = src.url || src.title;
  if (!target) return;
  void playTapFeedback();
  uni.setClipboardData({
    data: target,
    success: () => uni.showToast({ title: src.url ? '已复制来源链接' : '已复制来源标题', icon: 'none', duration: 1300 })
  });
}

/** 两级界面：models=一级（云端/本地两张卡片各自进入对话），chat=二级（只对话） */
const view = ref<'models' | 'chat'>('models');
/** 当前这一轮对话用哪个模型：点哪张卡片的「开始对话」就设为谁。 */
const activeProvider = ref<'cloud' | 'local'>(lab.ai.provider === 'local' ? 'local' : 'cloud');

const draft = ref('');
const composerFocused = ref(false);
const waiting = computed(() => aiRuntime.sending);
const chatContentEl = ref<HTMLElement | null>(null);
const threadEl = ref<HTMLElement | null>(null);
const autoFollow = ref(true);

const panelVisionStatus = computed(() =>
  getVisionStatus(lab.ai, {
    preferCloud: activeProvider.value === 'cloud' || (lab.ai.network === true && isValidApiKey(lab.ai.apiKey).ok)
  })
);
const panelVisionSupported = computed(() => panelVisionStatus.value.supported);

function formatDisplayContent(raw: string): string {
  return stripExamImportBlock(raw);
}

/* ── 多会话切换抽屉与重命名 ── */
const sessionDrawerOpen = ref(false);
const renamingSessionId = ref('');
const renameDraft = ref('');

const otherSessionsUnreadCount = computed(() =>
  aiRuntime.sessions.filter((s) => s.id !== aiRuntime.activeSessionId && s.unread).length
);
const otherSessionsRunningCount = computed(() =>
  aiRuntime.sessions.filter((s) => s.id !== aiRuntime.activeSessionId && aiRuntime.isSessionRunning(s.id)).length
);

function openSessionDrawer() {
  void playTapFeedback();
  imageMenuOpen.value = false;
  renamingSessionId.value = '';
  sessionDrawerOpen.value = true;
}

function closeSessionDrawer() {
  renamingSessionId.value = '';
  sessionDrawerOpen.value = false;
}

function onCreateSession() {
  void playTapFeedback();
  stopSpeaking();
  aiRuntime.createSession();
  closeSessionDrawer();
  void scrollToEnd(true);
}

function onSelectSession(sessionId: string) {
  void playTapFeedback();
  stopSpeaking();
  aiRuntime.switchSession(sessionId);
  closeSessionDrawer();
  void scrollToEnd(true);
}

function startRenameSession(sess: AiChatSession) {
  renamingSessionId.value = sess.id;
  renameDraft.value = sess.title || '';
}

function confirmRenameSession() {
  if (!renamingSessionId.value) return;
  const trimmed = renameDraft.value.trim();
  if (trimmed) {
    aiRuntime.renameSession(renamingSessionId.value, trimmed);
  }
  renamingSessionId.value = '';
  renameDraft.value = '';
}

function cancelRenameSession() {
  renamingSessionId.value = '';
  renameDraft.value = '';
}

async function onDeleteSession(sessionId: string) {
  void playTapFeedback();
  stopSpeaking();
  await aiRuntime.deleteSession(sessionId);
}

function formatSessionTime(ts: number): string {
  if (!Number.isFinite(ts) || ts <= 0) return '';
  const d = new Date(ts);
  const now = new Date();
  const sameDay = d.getFullYear() === now.getFullYear()
    && d.getMonth() === now.getMonth()
    && d.getDate() === now.getDate();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  if (sameDay) return `${hh}:${mm}`;
  return `${d.getMonth() + 1}/${d.getDate()} ${hh}:${mm}`;
}

/* ── 多模态图片输入（拍照 / 相册 / 剪贴板粘贴） ── */
const pendingImages = ref<ChatImageRef[]>([]);
const imageMenuOpen = ref(false);
const uploadingImage = ref(false);

function promptVisionUnsupported() {
  const reason = panelVisionStatus.value.reason || lab.visionReason || '当前模型配置不支持识图，请先切换支持识图的云端模型或在配置中开启识图。';
  uni.showModal({
    title: '当前配置暂不支持识图',
    content: reason,
    confirmText: '去配置',
    cancelText: '知道了',
    success: (res) => {
      if (res.confirm) openKey();
    }
  });
}

function onClickImageBtn() {
  void playTapFeedback();
  if (!panelVisionSupported.value) {
    imageMenuOpen.value = false;
    promptVisionUnsupported();
    return;
  }
  if (pendingImages.value.length >= MAX_CHAT_ATTACHMENTS) {
    uni.showToast({ title: `最多附带 ${MAX_CHAT_ATTACHMENTS} 张图片`, icon: 'none' });
    return;
  }
  imageMenuOpen.value = !imageMenuOpen.value;
}

async function appendCompressedImageFiles(files: File[]) {
  if (!files.length) return;
  if (!panelVisionSupported.value) {
    promptVisionUnsupported();
    return;
  }
  const remain = MAX_CHAT_ATTACHMENTS - pendingImages.value.length;
  if (remain <= 0) {
    uni.showToast({ title: `最多附带 ${MAX_CHAT_ATTACHMENTS} 张图片`, icon: 'none' });
    return;
  }
  uploadingImage.value = true;
  let added = 0;
  try {
    for (const file of files.slice(0, remain)) {
      const compressed = await compressChatImageFile(file);
      const refItem = await saveImage({
        dataUrl: compressed.dataUrl,
        thumbDataUrl: compressed.thumbDataUrl,
        width: compressed.width,
        height: compressed.height,
        mimeType: compressed.mimeType,
        sizeBytes: compressed.sizeBytes,
        label: file.name ? file.name.replace(/\.[^.]+$/, '').slice(0, 40) : undefined
      });
      pendingImages.value = [...pendingImages.value, refItem];
      added += 1;
    }
  } catch (err) {
    uni.showToast({ title: (err as Error)?.message || '图片处理失败，请重试', icon: 'none' });
  } finally {
    uploadingImage.value = false;
  }
  if (added > 0 && files.length > remain) {
    uni.showToast({ title: `最多附带 ${MAX_CHAT_ATTACHMENTS} 张，已添加前 ${added} 张`, icon: 'none' });
  }
}

async function pickImages(mode: 'camera' | 'album') {
  imageMenuOpen.value = false;
  if (!panelVisionSupported.value) {
    promptVisionUnsupported();
    return;
  }
  const remain = MAX_CHAT_ATTACHMENTS - pendingImages.value.length;
  if (remain <= 0) {
    uni.showToast({ title: `最多附带 ${MAX_CHAT_ATTACHMENTS} 张图片`, icon: 'none' });
    return;
  }
  const files = await pickChatImageFiles({
    ...(mode === 'camera' ? { capture: 'environment' as const, multiple: false, maxCount: 1 } : { multiple: true, maxCount: remain })
  });
  if (files.length > 0) {
    await appendCompressedImageFiles(files);
  }
}

function removePendingImage(imageId: string) {
  pendingImages.value = pendingImages.value.filter((item) => item.imageId !== imageId);
  void deleteImage(imageId);
}

async function onQuickImageSend(promptText: string) {
  if (waiting.value || uploadingImage.value || pendingImages.value.length === 0) return;
  imageMenuOpen.value = false;
  const imgs = [...pendingImages.value];
  await ask(promptText, imgs, () => {
    pendingImages.value = [];
    draft.value = '';
  });
}

function onPasteEvent(event: ClipboardEvent) {
  if (view.value !== 'chat') return;
  const files = extractClipboardImageFiles(event);
  if (!files.length) return;
  event.preventDefault();
  void appendCompressedImageFiles(files);
}

/* ── 纸质阅读转录稿一键导入真题工坊 ── */
function hasTranscribedReading(content: string): boolean {
  return extractTranscribedReading(content) !== null;
}

function importReadingToExam(content: string) {
  const parsed = extractTranscribedReading(content);
  if (!parsed) {
    uni.showToast({ title: '未识别到可导入的英文阅读段落', icon: 'none' });
    return;
  }
  const ok = savePendingExamImport({
    title: parsed.title,
    paragraphs: parsed.paragraphs,
    source: 'photo_transcribe',
    createdAt: Date.now()
  });
  if (!ok) {
    uni.showToast({ title: '暂存转录稿失败，请稍后重试', icon: 'none' });
    return;
  }
  void playTapFeedback();
  uni.navigateTo({ url: '/pages/exam/exam?autoImport=1' });
}

/* ── 回答朗读（本地系统 TTS）── */
const { speak, stop: stopTTS } = useTTS();
const speakingMsgId = ref<string>('');

const setupOpen = ref(false);
const setupStart = ref<'plan' | 'key' | 'warn'>('plan');
const clearOpen = ref(false);
const unloadOpen = ref(false);

interface SafeSeg {
  kind: 'text' | 'bold' | 'code';
  text: string;
}

interface SafeBlock {
  kind: 'line' | 'heading' | 'quote' | 'list' | 'code' | 'hr' | 'empty';
  text?: string;
  segments?: SafeSeg[];
}

function parseSafeInline(line: string): SafeSeg[] {
  const segs: SafeSeg[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let last = 0;
  let match: RegExpExecArray | null = pattern.exec(line);
  while (match !== null) {
    if (match.index > last) {
      segs.push({ kind: 'text', text: line.slice(last, match.index) });
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      segs.push({ kind: 'bold', text: token.slice(2, -2) });
    } else if (token.startsWith('`') && token.endsWith('`')) {
      segs.push({ kind: 'code', text: token.slice(1, -1) });
    }
    last = match.index + token.length;
    match = pattern.exec(line);
  }
  if (last < line.length) {
    segs.push({ kind: 'text', text: line.slice(last) });
  }
  return segs.length ? segs : [{ kind: 'text', text: line }];
}

function parseSafeBlocks(raw: string): SafeBlock[] {
  const text = String(raw || '');
  if (!text) return [];
  const blocks: SafeBlock[] = [];
  const lines = text.split(/\r?\n/);
  let inCode = false;
  let codeLines: string[] = [];

  for (const line of lines) {
    if (/^\s*```/.test(line)) {
      if (inCode) {
        blocks.push({ kind: 'code', text: codeLines.join('\n') });
        codeLines = [];
        inCode = false;
      } else {
        inCode = true;
      }
      continue;
    }
    if (inCode) {
      codeLines.push(line);
      continue;
    }
    const trimmed = line.trim();
    if (!trimmed) {
      if (blocks.length > 0 && blocks[blocks.length - 1].kind !== 'empty') {
        blocks.push({ kind: 'empty' });
      }
      continue;
    }
    if (/^-{3,}$|^\*{3,}$/.test(trimmed)) {
      blocks.push({ kind: 'hr' });
      continue;
    }
    const hMatch = trimmed.match(/^#{1,6}\s+(.*)$/);
    if (hMatch) {
      blocks.push({ kind: 'heading', segments: parseSafeInline(hMatch[1]) });
      continue;
    }
    const qMatch = trimmed.match(/^>\s?(.*)$/);
    if (qMatch) {
      blocks.push({ kind: 'quote', segments: parseSafeInline(qMatch[1]) });
      continue;
    }
    const lMatch = trimmed.match(/^[-*+•]\s+(.*)$/);
    if (lMatch) {
      blocks.push({ kind: 'list', segments: parseSafeInline(`• ${lMatch[1]}`) });
      continue;
    }
    blocks.push({ kind: 'line', segments: parseSafeInline(line) });
  }
  if (inCode && codeLines.length > 0) {
    blocks.push({ kind: 'code', text: codeLines.join('\n') });
  }
  return blocks;
}

function receiptDisplay(rc: AiChatReceiptItem) {
  return formatToolReceiptDisplay(rc);
}

function resolveReceiptWordTarget(rc: AiChatReceiptItem): { word: string; custom: boolean; lesson?: number } | null {
  if (!rc.ok || rc.undone) return null;
  const wordToolIds = new Set(['add_custom_word', 'favorite_word', 'add_word_mistake', 'lookup_word_location']);
  if (!wordToolIds.has(rc.toolId)) return null;
  const rawWord = (
    (typeof rc.targetWord === 'string' && rc.targetWord.trim())
    || (typeof rc.undoPayload?.word === 'string' && String(rc.undoPayload.word).trim())
    || (() => {
      const m = /「([A-Za-z][A-Za-z\s'-]{0,40})」/.exec(rc.summary || '');
      return m ? m[1].trim() : '';
    })()
  );
  if (!rawWord) return null;
  const hit = findAnyWordByText(rawWord);
  if (hit) {
    return {
      word: hit.word,
      custom: isCustomWord(hit),
      lesson: hit.lesson > 0 ? hit.lesson : undefined
    };
  }
  return {
    word: rawWord,
    custom: rc.toolId === 'add_custom_word'
  };
}

function isReceiptClickable(rc: AiChatReceiptItem): boolean {
  return resolveReceiptWordTarget(rc) !== null;
}

function onClickReceipt(rc: AiChatReceiptItem) {
  const target = resolveReceiptWordTarget(rc);
  if (!target) return;
  if (target.custom) {
    uni.navigateTo({
      url: `/pages/words/words?tab=custom&word=${encodeURIComponent(target.word)}`
    });
    return;
  }
  const lessonParam = target.lesson ? `&scope=lesson:${target.lesson}` : '';
  uni.navigateTo({
    url: `/pages/words/words?word=${encodeURIComponent(target.word)}${lessonParam}`
  });
}

function undoReceipt(msgId: string, receiptId: string) {
  aiRuntime.undoReceipt(msgId, receiptId);
}

function isReplyFavorited(msg: AiRuntimeMessage): boolean {
  return progress.isAiReplyFavorite(msg.id) || progress.isAiReplyFavorite(msg.content);
}

function toggleFavoriteReply(msg: AiRuntimeMessage) {
  if (!progress.loaded) progress.init();
  const added = progress.toggleFavoriteAiReply({
    id: msg.id,
    content: msg.content,
    createdAt: msg.at,
    contextLabel: msg.contextLabel,
    model: msg.model,
    source: 'panel'
  });
  uni.showToast({ title: added ? '已收藏回复' : '已取消收藏', icon: 'none', duration: 1200 });
}

const storyWrongCount = computed(() => {
  const ids = new Set<string>();
  const todayWrong = progress.dailyLog[localDateKey()]?.wrongWords;
  if (todayWrong && typeof todayWrong === 'object') {
    for (const [id, count] of Object.entries(todayWrong)) {
      if (Number(count) > 0 && id) ids.add(String(id));
    }
  }
  for (const item of progress.mistakes) {
    if (item && item.wordId != null) ids.add(String(item.wordId));
  }
  for (const [id, count] of Object.entries(progress.wrongCounts)) {
    if (Number(count) > 0 && id) ids.add(String(id));
  }
  return ids.size;
});

function openStoryTheater() {
  void playTapFeedback();
  stopSpeaking();
  aiRuntime.openStoryModal();
}

/* ── 本地模型：加载 / 开关 / 状态 ── */
const loadingModel = ref(false);
const loadError = ref('');

/* ── 已存模型副本管理（释放存储空间） ── */
const stored = ref<StoredModel[]>([]);
const storedLoading = ref(false);
const deleting = ref(false);
const deleteTarget = ref<StoredModel | null>(null);
const storedTotal = computed(() => {
  const bytes = stored.value.reduce((sum, f) => sum + f.size, 0);
  return formatModelSize(bytes);
});

async function refreshStored() {
  storedLoading.value = true;
  stored.value = await listStoredModels();
  storedLoading.value = false;
}

function askDeleteStored(file: StoredModel) {
  deleteTarget.value = file;
}

async function doDeleteStored() {
  const file = deleteTarget.value;
  deleteTarget.value = null;
  if (!file) return;
  deleting.value = true;
  const ok = await deleteStoredModel(file.name);
  deleting.value = false;
  if (!ok) {
    uni.showToast({ title: '删除失败，稍后再试', icon: 'none' });
    return;
  }
  // 删的是当前选中的模型：清掉内存态，让开关引导重新选文件
  if (file.name === lab.localModelName) {
    lab.setLocalModel('', '');
    lab.setLocalLoaded(false);
  }
  await refreshStored();
  uni.showToast({ title: '已删除，空间已释放', icon: 'success' });
}

async function loadFromPath(path: string, name: string, alreadyLoading = false) {
  // v3.9.9 修复：pickFromFile 已提前置 loading（覆盖复制阶段），
  // 若这里再因 loadingModel=true 直接 return，就永远走不到加载 → 卡在「正在加载」。
  // alreadyLoading=true 表示调用方已经管了 loading，跳过这个并发守卫。
  if ((!alreadyLoading && loadingModel.value) || !path) return;
  loadingModel.value = true;
  loadError.value = '';
  lab.setLocalModel(path, name);
  const res = await loadModel(path);
  loadingModel.value = false;
  if (res.ok) {
    lab.setLocalLoaded(true);
    void refreshStored();
    await scrollToEnd();
    uni.showToast({ title: '本地模型已就绪', icon: 'success' });
  } else {
    lab.setLocalLoaded(false);
    loadError.value = res.error || '加载失败，确认选中的是 Q4_K_M 量化的 .gguf 模型，且手机内存够用';
  }
}

/** 从「手机里已存的模型」里点选一个切换过去：直接用它的私有真实路径加载，原生会先卸掉旧的 */
const switchingTo = ref('');
async function switchToStored(file: StoredModel) {
  if (loadingModel.value || switchingTo.value) return;
  if (file.active) return; // 已经在使用，不用切
  void playTapFeedback();
  switchingTo.value = file.name;
  await loadFromPath(file.path, file.name);
  switchingTo.value = '';
}

/** 打开系统文件选择器，让用户自己挑 gguf（唯一入口，不再自动扫描文件夹） */
async function pickFromFile() {
  if (loadingModel.value) return;
  // v3.9.9：选文件后原生会把模型复制进私有目录（几 GB 可能要好几秒），
  // 提前置 loading，选完文件到加载完成的整段时间都显示加载态，避免误以为卡死。
  loadingModel.value = true;
  loadError.value = '';
  let res: { cancelled?: boolean; path?: string; name?: string };
  try {
    res = await pickModelFile();
  } catch (e) {
    loadingModel.value = false;
    loadError.value = (e as Error)?.message || '读取文件失败';
    return;
  }
  if (res.cancelled || !res.path) {
    loadingModel.value = false;
    return;
  }
  const name = res.name || '本地模型';
  // 复制已在原生完成，path 是私有真实路径。传 alreadyLoading=true，
  // 否则 loadFromPath 的并发守卫会看到 loadingModel=true 而直接 return，卡在「正在加载」。
  await loadFromPath(res.path, name, true);
}

/** 顶部电源开关：已开启→弹卸载确认；已关闭→重新加载上次文件或去选文件 */
function toggleEngine() {
  if (loadingModel.value) return;
  void playTapFeedback();
  if (lab.localLoaded) {
    unloadOpen.value = true;
    return;
  }
  if (lab.localModelPath) {
    void loadFromPath(lab.localModelPath, lab.localModelName || '本地模型');
  } else {
    void pickFromFile();
  }
}

async function doUnload() {
  unloadOpen.value = false;
  await unloadModel();
  lab.setLocalLoaded(false);
  uni.showToast({ title: '已关闭本地模型', icon: 'none' });
}

/** 云端是否已配好（联网 + Key 有效）——和 lab.ai.provider 无关，独立判断 */
const cloudConfigured = computed(() => lab.ai.network && isValidApiKey(lab.ai.apiKey).ok);

/** 云端卡片状态：联网 + Key 即可用；连通结论由真实请求喂出来 */
const cloudStatus = computed(() => {
  const ai = lab.ai;
  if (!ai.network) {
    return { ready: false, tone: '', short: '待联网', title: '联网还没打开', hint: '云端要把你问的那句话发到接口，得先联网。点下面的配置按钮填 Key 时会引导你打开。', head: '联网开关关着' };
  }
  if (!isValidApiKey(ai.apiKey).ok) {
    return { ready: false, tone: '', short: '待配置', title: '还差一个 API Key', hint: '填一次就存在本机，之后不用再输。支持 DeepSeek 等 OpenAI 兼容接口。', head: '还没填 API Key' };
  }
  const health = lab.aiHealthState;
  if (health === 'ok') return { ready: true, tone: 'ok', short: '已连通', title: '云端模型已就绪', hint: `${ai.model} · 已连通。点开始对话，问词问句都行。`, head: `${ai.model} · 已连通` };
  if (health === 'failed') return { ready: true, tone: 'alert', short: '上次没连上', title: '云端模型已就绪', hint: `${ai.model} · 上次没连上，可以直接重试。`, head: `${ai.model} · 上次没连上` };
  return { ready: true, tone: '', short: '未验证连通', title: '云端模型已就绪', hint: `${ai.model} · 未验证连通。点开始对话试一句。`, head: `${ai.model} · 未验证连通` };
});

/** 本地卡片状态：只看引擎有没有加载起来 */
const localStatus = computed(() => {
  if (lab.localLoaded) {
    return { ready: true, tone: 'ok', short: '已加载', title: '本地模型已就绪', hint: `${lab.localModelName || '已加载'} · 离线可用。点开始对话，不用联网。`, head: `${lab.localModelName || '本地模型'} · 离线可用` };
  }
  if (lab.localModelPath) {
    return { ready: false, tone: '', short: '待加载', title: '模型还没加载', hint: '点下面的按钮重新加载你上次选的模型。', head: '本地模型未加载' };
  }
  return { ready: false, tone: '', short: '未导入', title: '还没选模型文件', hint: '点下面的按钮，在文件管理里选 .gguf 模型。模型只在你手机里跑，不联网、不上传。', head: '本地模型未导入' };
});

/** 当前这一轮对话所用模型的状态：输入条显隐、自动退回守卫都看它 */
const status = computed(() => (activeProvider.value === 'local' ? localStatus.value : cloudStatus.value));

/** 顶部副标题：对话页显示当前模型的一句话状态，模型页给两卡总览 */
const headStatus = computed(() => {
  if (view.value === 'chat') {
    const s = activeProvider.value === 'local' ? localStatus.value : cloudStatus.value;
    return { tone: s.tone, text: s.head };
  }
  const c = cloudStatus.value.ready ? '云端可用' : '云端待配置';
  const l = localStatus.value.ready ? '本地已加载' : '本地未加载';
  return { tone: '', text: `${c} · ${l}` };
});

// 对话页期间若当前模型被关掉/Key 被清（比如在设置里改了），自动退回模型页，
// 免得停在一个没法输入的空对话页。
watch(
  () => status.value.ready,
  (ready) => {
    if (!ready && view.value === 'chat') view.value = 'models';
  }
);

/** 截断续写：统一交给 aiRuntime 后台引擎 */
async function continueReply(msgId: string) {
  if (waiting.value) return;
  stopSpeaking();
  void playTapFeedback();
  await aiRuntime.continueMessage(msgId, {
    engine: activeProvider.value,
    source: 'panel'
  });
  await scrollToEnd();
}

function quickSwitchProfile(profileId: string, name: string) {
  if (waiting.value) {
    uni.showToast({ title: '回答生成中，请稍候再切换配置', icon: 'none', duration: 1200 });
    return;
  }
  if (lab.ai.activeProfileId === profileId) return;
  if (!lab.selectCloudProfile(profileId)) return;
  void playTapFeedback();
  uni.showToast({ title: `已切换至 ${name}`, icon: 'none', duration: 1200 });
}

const canSend = computed(() => !waiting.value && !uploadingImage.value && (draft.value.trim().length > 0 || pendingImages.value.length > 0));
const composerHint = computed(() =>
  waiting.value
    ? (aiRuntime.chatStatusText || '正在生成… 切话题或最小化不会中断')
    : (panelVisionSupported.value ? `Enter 发送 · 支持拍照/粘贴最多 ${MAX_CHAT_ATTACHMENTS} 张图 · 与悬浮球同脑` : `Enter 发送 · 最多 ${MAX_INPUT} 字 · 与悬浮球实时同步`)
);

/** 空状态的四条示例：最后一条会跟着错题本变 */
const suggestions = computed(() => {
  const list = [
    '帮我区分 affect 和 effect，各给一个例句',
    '用 abandon 写一个考研阅读风格的句子',
    'principle 老是记不住，给个记得住的办法'
  ];
  const wrong = progress.mistakes
    .slice(-3)
    .map((item) => getWordById(item.wordId)?.word ?? '')
    .filter(Boolean);
  if (wrong.length) list.push(`讲讲我错过的这几个词：${wrong.join('、')}`);
  return list;
});

/** 点某张卡片的「开始对话」：记住用哪个模型，再进对话页接着上次聊 */
async function startChat(which: 'cloud' | 'local') {
  void playTapFeedback();
  const ok = which === 'local' ? localStatus.value.ready : cloudStatus.value.ready;
  if (!ok) return;
  activeProvider.value = which;
  aiRuntime.setPreferredEngine(which);
  view.value = 'chat';
  aiRuntime.setFullScreenChatVisible(true);
  await scrollToEnd(true);
  bindThreadResizeObserver();
}

/** 二级 → 一级：返回模型页（绝不中断后台任务；保留 fullScreenAiActive 以隐藏悬浮球，仅关 fullScreenChatVisible） */
function backToModels() {
  if (view.value !== 'chat') return;
  stopSpeaking();
  void playTapFeedback();
  imageMenuOpen.value = false;
  closeSessionDrawer();
  view.value = 'models';
  aiRuntime.setFullScreenChatVisible(false);
}

/* ── 回答朗读：点喇叭用本地系统 TTS 读，再点一次停 ── */
function stripMarkdown(text: string): string {
  return text
    .replace(/```[a-zA-Z]*\n?/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_~`#>`]/g, '')
    .replace(/^\s*[-+]\s+/gm, '')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

async function toggleSpeak(msg: AiRuntimeMessage) {
  void playTapFeedback();
  if (speakingMsgId.value === msg.id) {
    stopSpeaking();
    return;
  }
  if (!msg || msg.role !== 'assistant' || msg.failed) return;
  const text = stripMarkdown(msg.content);
  if (!text) return;
  speakingMsgId.value = msg.id;
  try {
    await speak(text);
  } catch {
    speakingMsgId.value = '';
  }
}

function stopSpeaking() {
  if (!speakingMsgId.value) return;
  stopTTS();
  speakingMsgId.value = '';
}

function stopGeneration() {
  void playTapFeedback();
  aiRuntime.stopChat();
}

// 精确同步 fullScreenChatVisible（仅 tab === 1 && view === 'chat' 时为 true，防 models 页误吞未读）
watch(
  [() => view.value, () => aiRuntime.fullScreenAiActive],
  ([v, active]) => {
    const chatVisible = Boolean(active && v === 'chat');
    setChatActive(chatVisible);
    aiRuntime.setFullScreenChatVisible(chatVisible);
    if (v === 'chat') {
      void nextTick(() => bindThreadResizeObserver());
    } else {
      disconnectThreadResizeObserver();
    }
  },
  { immediate: true }
);

// 从悬浮球点「全屏展开」时自动切入 chat 视图并粘性贴底
watch(
  () => aiRuntime.pendingOpenChatView,
  (pending) => {
    if (!pending) return;
    aiRuntime.consumePendingOpenChatView();
    if (cloudStatus.value.ready || localStatus.value.ready) {
      activeProvider.value = aiRuntime.activeChatEngine;
    }
    view.value = 'chat';
    aiRuntime.setFullScreenChatVisible(true);
    autoFollow.value = true;
    void nextTick(() => {
      bindThreadResizeObserver();
      void scrollToEnd(true);
      if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
        window.requestAnimationFrame(() => {
          if (autoFollow.value && view.value === 'chat') scrollChatToBottom(false);
        });
      }
    });
  },
  { immediate: true }
);

// 实时流式/回执/来源/追问更新时自动滚底（严格受 autoFollow 门控）
watch(
  () => {
    const last = aiRuntime.messages[aiRuntime.messages.length - 1];
    return `${aiRuntime.activeSessionId}:${aiRuntime.messages.length}:${last?.content?.length ?? 0}:${last?.receipts?.length ?? 0}:${last?.sources?.length ?? 0}:${last?.followUps?.length ?? 0}:${last?.truncated ? 1 : 0}:${last?.pending ? 1 : 0}`;
  },
  () => {
    if (view.value === 'chat' && autoFollow.value) {
      void scrollToEnd(false);
    }
  }
);

// 统一接入全局返回键拦截栈与底层滚动锁
useBackOverlay(
  () => sessionDrawerOpen.value,
  closeSessionDrawer,
  { id: 'ai-panel-session-drawer', priority: 460, scope: 'page' }
);
useScrollLock(() => sessionDrawerOpen.value, 'ai-panel-session-drawer');
useBackOverlay(
  () => view.value === 'chat' && imageMenuOpen.value,
  () => { imageMenuOpen.value = false; },
  { id: 'ai-panel-image-menu', priority: 260, scope: 'page' }
);
useBackOverlay(
  () => view.value === 'chat' && aiRuntime.fullScreenAiActive,
  backToModels,
  { id: 'ai-panel-chat-view', priority: 150, scope: 'page' }
);

/** 面板右上角齿轮：与主页齿轮一致，直接进入总设置 */
function openSettings() {
  void playTapFeedback();
  uni.navigateTo({ url: '/pages/settings/settings' });
}

/** 首次还没选方案时，从引导卡弹出方案列表 */
function openSetup() {
  void playTapFeedback();
  setupStart.value = 'plan';
  setupOpen.value = true;
}

function openKey() {
  setupStart.value = 'key';
  setupOpen.value = true;
}

/** 看部署教程：第一次先弹性能警告（带「以后不再显示」），勾选过就直接进教程 */
function openGuide() {
  void playTapFeedback();
  if (lab.localWarnHidden) {
    uni.navigateTo({ url: '/pages/ai-guide/ai-guide' });
    return;
  }
  setupStart.value = 'warn';
  setupOpen.value = true;
}

function turnOnNetwork() {
  lab.setNetwork(true);
  void playTapFeedback();
}

function onLocal(dontShow: boolean) {
  if (dontShow) lab.hideLocalWarn();
  uni.navigateTo({ url: '/pages/ai-guide/ai-guide' });
}

function onSaved() {
  uni.showToast({ title: `已保存 ${maskApiKey(lab.ai.apiKey)}`, icon: 'none' });
}

async function submit() {
  const text = draft.value.trim();
  const imgs = [...pendingImages.value];
  if ((!text && imgs.length === 0) || waiting.value || uploadingImage.value) return;
  imageMenuOpen.value = false;
  await ask(text, imgs, () => {
    draft.value = '';
    pendingImages.value = [];
  });
}

async function ask(text: string, images?: ChatImageRef[], onAccepted?: () => void) {
  if (waiting.value) return;
  stopSpeaking();
  const prevCount = aiRuntime.messages.length;
  void scrollToEnd(true);
  const sendTask = aiRuntime.sendMessage(text, {
    engine: activeProvider.value,
    source: 'panel',
    ...(images && images.length > 0 ? { images } : {})
  });
  if (aiRuntime.sending || aiRuntime.messages.length > prevCount) {
    onAccepted?.();
  }
  await sendTask;
  await scrollToEnd(false);
}

/** 让输入框拿到焦点（uni-app 的 focus 是受控属性，先降后升才能重复触发） */
async function focusComposer() {
  composerFocused.value = false;
  await nextTick();
  composerFocused.value = true;
}

/** 点追问：把文字填进输入框并聚焦，用户自己决定发不发 */
function useFollowUp(text: string) {
  if (waiting.value) return;
  void playTapFeedback();
  stopSpeaking();
  draft.value = text;
  void focusComposer();
}

/** 失败的那条退回去，重发上一条用户消息 */
async function retry() {
  await aiRuntime.retryLastFailed({
    engine: activeProvider.value,
    source: 'panel'
  });
  await scrollToEnd();
}

function askClear() {
  clearOpen.value = true;
}

async function doClear() {
  clearOpen.value = false;
  stopSpeaking();
  await aiRuntime.clearChat(aiRuntime.activeSessionId);
  void playTapFeedback();
}

/** 聊天滚动宿主：只有 keyboard-chat（AI 聊天锁窗）时是 .page-content 内部容器，
 *  平时是 window。设置页弹窗虽然也会弹键盘，但不锁窗，仍走 window。 */
function chatScrollHost(): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  const chat = document.documentElement.classList.contains('keyboard-chat');
  return chat ? document.querySelector<HTMLElement>('.ai-page .page-content') : null;
}

function chatDistanceFromBottom(): number {
  if (typeof window === 'undefined' || typeof document === 'undefined') return 0;
  const host = chatScrollHost();
  if (host) {
    return Math.max(0, host.scrollHeight - host.scrollTop - host.clientHeight);
  }
  const doc = document.documentElement;
  const scrollTop = window.scrollY || doc.scrollTop || 0;
  return Math.max(0, doc.scrollHeight - scrollTop - window.innerHeight);
}

let panelTouchStartY = 0;
let panelDraggingUp = false;
let panelSmoothLockUntil = 0;
let lastPanelScrollBottomTapAt = 0;

function onPanelTouchStart(ev: TouchEvent) {
  if (view.value !== 'chat') return;
  const t = ev.touches?.[0];
  if (!t) return;
  panelTouchStartY = t.clientY;
  panelDraggingUp = false;
}

function onPanelTouchMove(ev: TouchEvent) {
  if (view.value !== 'chat') return;
  const t = ev.touches?.[0];
  if (!t) return;
  const dy = t.clientY - panelTouchStartY;
  // 手指向下拉动画面 = 向上翻看历史消息：立即同步关闭自动滚底，彻底阻断流式拽回与抖动
  if (dy > 4) {
    panelDraggingUp = true;
    autoFollow.value = false;
  } else if (dy < -6) {
    panelDraggingUp = false;
  }
}

function onPanelTouchEnd() {
  panelDraggingUp = false;
}

function onPanelWheel(ev: WheelEvent) {
  if (view.value !== 'chat') return;
  if (ev.deltaY < 0) {
    panelDraggingUp = true;
    autoFollow.value = false;
  } else if (ev.deltaY > 0) {
    panelDraggingUp = false;
  }
}

function updateAutoFollowFromScroll() {
  if (view.value !== 'chat') return;
  if (Date.now() < panelSmoothLockUntil) return;
  const dist = chatDistanceFromBottom();
  if (panelDraggingUp || dist > 48) {
    autoFollow.value = false;
  } else if (dist <= 24 && !panelDraggingUp) {
    autoFollow.value = true;
  }
}

function onInnerChatScroll() {
  const host = chatScrollHost();
  if (host) {
    scrolled.value = host.scrollTop > 6;
  }
  updateAutoFollowFromScroll();
}

let threadResizeObserver: ResizeObserver | null = null;
function resolveThreadEl(): HTMLElement | null {
  const raw = threadEl.value as unknown as { $el?: unknown } | null;
  if (raw instanceof HTMLElement) return raw;
  if (raw?.$el instanceof HTMLElement) return raw.$el;
  return typeof document !== 'undefined' ? document.querySelector<HTMLElement>('.ai-page .thread') : null;
}
function disconnectThreadResizeObserver() {
  if (threadResizeObserver) {
    threadResizeObserver.disconnect();
    threadResizeObserver = null;
  }
}
function bindThreadResizeObserver() {
  disconnectThreadResizeObserver();
  if (typeof ResizeObserver === 'undefined' || view.value !== 'chat') return;
  const el = resolveThreadEl();
  if (!el) return;
  threadResizeObserver = new ResizeObserver(() => {
    if (view.value !== 'chat' || !autoFollow.value || panelDraggingUp) return;
    scrollChatToBottom(false);
  });
  threadResizeObserver.observe(el);
}

function scrollChatToBottom(smooth: boolean) {
  const host = chatScrollHost();
  if (smooth) panelSmoothLockUntil = Date.now() + 450;
  if (host) {
    host.scrollTo({ top: host.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
  } else {
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
  }
}

function onTapScrollBottom() {
  const now = Date.now();
  if (now - lastPanelScrollBottomTapAt < 260) return;
  lastPanelScrollBottomTapAt = now;
  panelDraggingUp = false;
  autoFollow.value = true;
  scrollChatToBottom(true);
}

async function scrollToEnd(force = true, smooth = false) {
  if (force) {
    panelDraggingUp = false;
    autoFollow.value = true;
  }
  if (!autoFollow.value || panelDraggingUp) return;
  await nextTick();
  if (typeof window === 'undefined' || !autoFollow.value || panelDraggingUp) return;
  scrollChatToBottom(smooth);
}

/* ── 长按气泡复制 ──
   WebView 自己弹不弹选择菜单由系统决定，网页这边只能把「可选中」打开（见
   .bubble-text 的 user-select）。万一某些机型仍然不给选，长按 900ms 且
   一个字符都没选中时，退一步把整条复制下来 —— 两条路都走通，用户总能拿到文字。 */
let pressTimer = 0;
let pressX = 0;
let pressY = 0;

function bubbleOf(target: EventTarget | null): HTMLElement | null {
  const element = target as HTMLElement | null;
  if (!element || typeof element.closest !== 'function') return null;
  return element.closest<HTMLElement>('.bubble-text');
}

function onBubblePressStart(event: TouchEvent) {
  const bubble = bubbleOf(event.target);
  const touch = event.touches?.[0];
  if (!bubble || !touch) return;
  pressX = touch.clientX;
  pressY = touch.clientY;
  window.clearTimeout(pressTimer);
  pressTimer = window.setTimeout(() => {
    pressTimer = 0;
    // 系统已经选中了文字：菜单是它的，别插手
    const selected = window.getSelection?.()?.toString().trim() ?? '';
    if (selected) return;
    const text = bubble.textContent?.trim() ?? '';
    if (text) void copyBubble(text);
  }, 900);
}

/** 手指一动就当成滚动/选择，撤销兜底，免得滚页面时误弹「已复制」 */
function onBubblePressMove(event: TouchEvent) {
  if (!pressTimer) return;
  const touch = event.touches?.[0];
  if (!touch) return;
  if (Math.abs(touch.clientX - pressX) > 8 || Math.abs(touch.clientY - pressY) > 8) {
    window.clearTimeout(pressTimer);
    pressTimer = 0;
  }
}

function onBubblePressEnd() {
  if (!pressTimer) return;
  window.clearTimeout(pressTimer);
  pressTimer = 0;
}

async function copyBubble(text: string) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      uni.showToast({ title: '已复制这条回答', icon: 'none', duration: 1200 });
      return;
    }
  } catch {
    // 浏览器不给写剪贴板时退回 uni 的实现
  }
  uni.setClipboardData({
    data: text,
    success: () => uni.showToast({ title: '已复制这条回答', icon: 'none', duration: 1200 })
  });
}

/** 键盘弹出前用户看到的窗口滚动位置。v3.5.4 起不再一弹键盘就跳到最底部：
 *  点输入框之前在看哪一段，弹出后就把内部容器滚到同一段；收起后把窗口滚回去。 */
let restoreScrollY = 0;
function onKeyboardChange(event: Event) {
  const detail = (event as CustomEvent<{ open?: boolean; chat?: boolean; scrollBefore?: number }>).detail ?? {};
  if (detail.open) {
    // 只在聊天锁窗切换时接管滚动；设置页弹窗不碰 window，免得把首页滚走
    if (!detail.chat) return;
    restoreScrollY = Math.max(0, Math.round(Number(detail.scrollBefore) || 0));
    requestAnimationFrame(() => {
      const host = chatScrollHost();
      if (host) {
        host.scrollTop = restoreScrollY;
        scrolled.value = host.scrollTop > 6;
      }
    });
    return;
  }
  // 收起：浏览器会把 window.scrollY 清成 0，还回弹出前那一段
  if (restoreScrollY > 0) {
    const y = restoreScrollY;
    restoreScrollY = 0;
    requestAnimationFrame(() => {
      window.scrollTo(0, y);
      scrolled.value = y > 6;
    });
  } else {
    requestAnimationFrame(() => readScroll());
  }
}

/* 顶栏静止时完全开放；一滚动才给标题垫一块圆角小玻璃，挡住滚上来的内容。
   用 rAF 合并，滚动时每帧最多判断一次，不碰布局。 */
const scrolled = ref(false);
let scrollTick = 0;
function readScroll() {
  scrollTick = 0;
  const host = chatScrollHost();
  scrolled.value = host
    ? host.scrollTop > 6
    : (window.scrollY > 6 || document.documentElement.scrollTop > 6);
  updateAutoFollowFromScroll();
}
function onScroll() {
  if (scrollTick) return;
  scrollTick = window.requestAnimationFrame(readScroll);
}

onMounted(() => {
  if (!progress.loaded) progress.init();
  aiRuntime.initFromLab();
  window.addEventListener('keyboardchange', onKeyboardChange);
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('touchstart', onPanelTouchStart, { passive: true });
  window.addEventListener('touchmove', onPanelTouchMove, { passive: true });
  window.addEventListener('touchend', onPanelTouchEnd, { passive: true });
  window.addEventListener('touchcancel', onPanelTouchEnd, { passive: true });
  window.addEventListener('wheel', onPanelWheel, { passive: true });
  window.addEventListener('paste', onPasteEvent);
  readScroll();
  if (view.value === 'chat') {
    void nextTick(() => bindThreadResizeObserver());
  }
  void modelStatus().then((s) => {
    lab.setLocalLoaded(s.loaded === true);
  });
  void refreshStored();
});
onUnmounted(() => {
  window.removeEventListener('keyboardchange', onKeyboardChange);
  window.removeEventListener('scroll', onScroll);
  window.removeEventListener('touchstart', onPanelTouchStart);
  window.removeEventListener('touchmove', onPanelTouchMove);
  window.removeEventListener('touchend', onPanelTouchEnd);
  window.removeEventListener('touchcancel', onPanelTouchEnd);
  window.removeEventListener('wheel', onPanelWheel);
  window.removeEventListener('paste', onPasteEvent);
  disconnectThreadResizeObserver();
  if (pendingImages.value.length > 0) {
    const orphanIds = pendingImages.value.map((item) => item.imageId);
    pendingImages.value = [];
    void deleteImages(orphanIds);
  }
  setChatActive(false);
  aiRuntime.setFullScreenChatVisible(false);
  stopTTS();
  // 严禁在此调用 cancelCloudStream()：离开/切页绝不中断后台 AI 对话或小剧场任务
  if (scrollTick) window.cancelAnimationFrame(scrollTick);
  scrollTick = 0;
});
</script>

<style scoped>
.ai-page { padding-bottom: 320rpx; }
.ai-page.has-pending-images { padding-bottom: 430rpx; }
.composer-float-row {
  width: 100%;
  max-width: 820px;
  display: flex;
  justify-content: flex-end;
  margin-bottom: 10rpx;
  pointer-events: none;
}
.chat-scroll-bottom-btn {
  pointer-events: auto;
  margin: 0;
  padding: 10rpx 22rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), 0.44);
  background: var(--surface-strong);
  color: var(--accent-ink);
  font-size: 20rpx;
  font-weight: 740;
  line-height: 1.25;
  box-shadow: 0 10rpx 26rpx -10rpx var(--shadow-dark);
  transition: transform 120ms ease, opacity 140ms ease;
}
.chat-scroll-bottom-btn::after { border: 0; }
.chat-scroll-bottom-btn:active { transform: scale(0.95); }

/* ── 固定顶栏 ──
   放在 .page-content 外面：橡皮筋给 .page-content 挂 transform 时它不跟着走，
   position:fixed 也不会被降级成相对「会滚的祖先」定位。 */
.ai-head {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 45;
  padding: calc(max(var(--inset-top, 0px), env(safe-area-inset-top, 0px)) + 18rpx) 28rpx 26rpx;
  /* 整条只有按钮可点，空白处让手指穿透去滚聊天 */
  pointer-events: none;
}
/* 顶栏是开放式的（v3.6.3）：静止时从头到脚没有任何背板。
   v3.5.7~v3.6.2 那条"雾"之所以怎么调都有一条大直角，是因为
   backdrop-filter 的模糊区域永远是一个矩形，而 mask 在安卓 WebView 上
   不裁剪模糊结果 —— 用户看到的"边"其实是「清晰 → 模糊」的交界线，
   把白色从 0.94 降到 0.62 只是让板子变淡，线还在。
   现在完全不模糊：只在滚动之后，才在顶部淡入一条纯色渐变（两端同色不同
   透明度，画到底边时已经是全透明，结构上不存在"边"），用来压一压滚上去
   的内容。静止时它 opacity: 0，用户第一眼看过去就是纯壁纸。 */
.ai-head::before {
  content: '';
  position: absolute;
  /* 铺到顶栏底边之外 45px：前 60% 基本是实的（把字下面的内容压住），
     后 40% 一路化到全透明 —— 有遮挡但不存在"边" */
  inset: 0 0 -45px 0;
  z-index: 0;
  background: var(--head-veil);
  pointer-events: none;
  opacity: 0;
  transition: opacity 220ms ease;
}
.ai-head.is-solid::before { opacity: 1; }
.ai-head.is-chat {
  background: var(--surface);
  -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-sat)) brightness(var(--glass-bright));
  backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-sat)) brightness(var(--glass-bright));
  border-bottom: 1rpx solid var(--line);
  padding: calc(max(var(--inset-top, 0px), env(safe-area-inset-top, 0px)) + 14rpx) 22rpx 16rpx;
}
.ai-head.is-chat::before { display: none; }
.ai-head .top-title,
.ai-head .top-subtitle {
  /* 字直接压在壁纸上；一层极轻的光晕让它和照片分得开 */
  text-shadow: 0 1rpx 2rpx var(--head-glow), 0 0 18rpx var(--head-glow);
}
.ai-head .top-bar {
  position: relative;
  z-index: 1;
  width: 100%;
  max-width: 820px;
  margin: 0 auto !important;
  display: flex;
  align-items: center;
  gap: 12rpx;
  pointer-events: none;
}
.ai-head .top-actions {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 8rpx;
  margin-left: auto;
  pointer-events: auto;
}
/* 二级对话页标准三栏 Flex 顶栏：左返回 / 中标题与模型状态单行省略 / 右侧精简图标，彻底杜绝重叠 */
.top-heading {
  flex: 1;
  min-width: 0;
}
.ai-head.is-chat .top-heading {
  flex: 1;
  min-width: 0;
  text-align: left;
  pointer-events: none;
}
.ai-head.is-chat .top-title,
.ai-head.is-chat .top-subtitle {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ai-head.is-chat .top-title {
  font-size: 32rpx;
  line-height: 1.25;
}
.ai-head.is-chat .top-subtitle {
  margin-top: 2rpx;
  font-size: 19rpx;
  line-height: 1.25;
}
.ai-head .back-button {
  flex: 0 0 auto;
  align-self: center;
  /* 顶栏整条为了滚动穿透设成 none，返回键必须单独开回来，否则点了没反应（摆设） */
  pointer-events: auto;
}
/* 内容从顶栏下面开始，第一条不会被压住 */
.ai-page .page-content { padding-top: 176rpx; }

/* ── 一级模型页：云端 / 本地 两张平级卡片（v3.9.12） ── */
.model-home { display: flex; flex-direction: column; gap: 22rpx; }
.provider-card { padding: 30rpx; }
.provider-head { display: flex; align-items: center; justify-content: space-between; gap: 12rpx; }
.provider-badge {
  display: inline-flex; align-items: center; gap: 8rpx;
  padding: 6rpx 16rpx; border-radius: 999rpx;
  font-size: 19rpx; font-weight: 750; letter-spacing: 1rpx;
}
.provider-badge.is-local { background: rgba(var(--accent-rgb), .14); color: var(--accent-ink); }
.provider-badge.is-cloud { background: rgba(56, 178, 172, .16); color: #2f9c96; }
.provider-status { flex: none; font-size: 19rpx; font-weight: 700; color: var(--text-secondary); }
.provider-status.is-ok { color: #3aa675; }
.provider-status.is-alert { color: #d9556d; }
.provider-title { margin-top: 16rpx; color: var(--text); font-size: 34rpx; font-weight: 780; line-height: 1.35; }
.provider-copy { margin-top: 10rpx; color: var(--text-secondary); font-size: 22rpx; line-height: 1.65; }
.provider-config {
  display: flex; align-items: center; justify-content: center; gap: 10rpx;
  width: 100%; margin-top: 20rpx; padding: 16rpx 0;
  border-radius: 14rpx; border: 1rpx solid var(--line);
  background: var(--surface-soft); color: var(--accent-ink);
  font-size: 22rpx; font-weight: 700; line-height: 1.4;
}
.provider-config::after { border: 0; }
.provider-config:active { opacity: .75; }
/* 原生 button 在 disabled 时会被套一层灰白底/灰字，显式覆盖回主题色，只降透明度 */
.provider-config[disabled] { opacity: .65; background: var(--surface-soft) !important; color: var(--accent-ink) !important; border-color: var(--line) !important; -webkit-text-fill-color: var(--accent-ink) !important; }
.provider-config.is-quiet { margin-top: 10rpx; color: var(--text-secondary); font-weight: 600; }
.provider-card .enter-chat-btn { margin-top: 20rpx; }
.provider-card .enter-chat-btn[disabled] { opacity: .5; }
.provider-switch-row { display: flex; align-items: center; gap: 16rpx; margin-top: 20rpx; padding: 16rpx 18rpx; border-radius: 16rpx; background: var(--surface-soft); }
.switch-label { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4rpx; }
.switch-name { color: var(--text); font-size: 23rpx; font-weight: 700; }
.switch-state { color: var(--text-secondary); font-size: 19rpx; }
.switch-state.is-on { color: #3aa675; }

/* ── 一级模型页：就绪入口卡（保留兼容，当前版本未用） ── */
.ready-card { padding: 32rpx 30rpx; }
.ready-badge {
  display: inline-flex; align-items: center; gap: 8rpx;
  padding: 6rpx 16rpx; border-radius: 999rpx;
  font-size: 19rpx; font-weight: 750; letter-spacing: 1rpx;
}
.ready-badge.is-local { background: rgba(var(--accent-rgb), .14); color: var(--accent-ink); }
.ready-badge.is-cloud { background: rgba(56, 178, 172, .16); color: #2f9c96; }
.ready-title { margin-top: 18rpx; color: var(--text); font-size: 36rpx; font-weight: 780; line-height: 1.35; }
.ready-copy { margin-top: 12rpx; color: var(--text-secondary); font-size: 23rpx; line-height: 1.65; }
.enter-chat-btn {
  display: flex; align-items: center; justify-content: center; gap: 10rpx;
  width: 100%; margin-top: 28rpx;
}
.ready-resume,
.ready-switch {
  display: block; width: 100%; margin: 16rpx 0 0; padding: 14rpx 0;
  border: 0; background: transparent; color: var(--text-secondary);
  font-size: 21rpx; line-height: 1.5; text-align: center;
}
.ready-resume::after,
.ready-switch::after { border: 0; }
.ready-resume { color: var(--accent-ink); font-weight: 650; }
.ready-resume:active,
.ready-switch:active { opacity: .7; }

.ai-page .top-bar .icon-button {
  width: 66rpx;
  height: 66rpx;
  margin: 0;
  border-radius: 50%;
  border-color: transparent;
  background: var(--surface-soft);
  box-shadow: none;
  color: var(--text-secondary);
}
.ai-page .top-bar .icon-button::before { display: none; }
.top-actions { display: flex; align-items: center; gap: 10rpx; margin-left: auto; }

/* ── 引导卡：三种「还不能聊」的状态共用一套排版 ── */
.intro { padding: 30rpx; }
.intro-badge {
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
  padding: 6rpx 16rpx;
  border-radius: 999rpx;
  background: rgba(var(--accent-rgb), .14);
  color: var(--accent-ink);
  font-size: 19rpx;
  font-weight: 750;
  letter-spacing: 1rpx;
}
.intro-badge.is-local { background: rgba(var(--accent-rgb), .14); color: var(--accent-ink); }
.intro-badge.is-cloud { background: rgba(56, 178, 172, .16); color: #2f9c96; }
.intro-title { margin-top: 16rpx; color: var(--text); font-size: 32rpx; font-weight: 760; line-height: 1.4; }
.intro-copy { margin-top: 12rpx; color: var(--text-secondary); font-size: 23rpx; line-height: 1.68; }
.intro-cta { margin-top: 24rpx; }

.option-list { display: flex; flex-direction: column; gap: 12rpx; margin-top: 22rpx; }
.option { display: flex; align-items: center; gap: 14rpx; padding: 16rpx 18rpx; border-radius: 20rpx; background: var(--surface-soft); }
.option-icon { flex: none; width: 56rpx; height: 56rpx; display: flex; align-items: center; justify-content: center; border-radius: 16rpx; background: var(--surface-strong); }
.option-icon.is-local { color: var(--accent-ink); }
.option-icon.is-cloud { color: #2f9c96; }
.option-body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3rpx; }
.option-name { color: var(--text); font-size: 23rpx; font-weight: 700; }
.option-desc { color: var(--text-secondary); font-size: 20rpx; line-height: 1.5; }

.action-row { display: flex; gap: 12rpx; margin-top: 24rpx; }
.action-row .primary-button, .action-row .secondary-button { flex: 1; min-height: 84rpx; font-size: 24rpx; }

/* ── 本地模型选择 ── */
.inline-em { color: var(--text); font-weight: 700; }
.pick-file-models { display: flex; align-items: center; justify-content: center; gap: 10rpx; width: 100%; margin-top: 22rpx; padding: 20rpx 0; border-radius: 16rpx; background: linear-gradient(135deg, var(--accent), var(--accent-2)); border: 0; color: var(--accent-contrast); font-size: 24rpx; font-weight: 700; line-height: 1.4; box-shadow: 6rpx 10rpx 22rpx var(--glow); }
.pick-file-models::after { border: 0; }
.pick-file-models:active { transform: scale(.985); }
.pick-file-models[disabled] { opacity: .6; }
.load-error { margin-top: 14rpx; padding: 14rpx 16rpx; border-radius: 12rpx; background: rgba(217, 85, 109, .12); color: #d9556d; font-size: 20rpx; line-height: 1.6; }

/* ── 已存模型副本管理 ── */
.stored-section { margin-top: 26rpx; padding-top: 22rpx; border-top: 1rpx solid var(--line); }
.stored-head { display: flex; align-items: center; gap: 12rpx; }
.stored-title { color: var(--text); font-size: 22rpx; font-weight: 700; }
.stored-total { color: var(--text-secondary); font-size: 19rpx; }
.stored-refresh { margin: 0 0 0 auto; padding: 6rpx 18rpx; border-radius: 999rpx; border: 1rpx solid var(--line); background: var(--surface-soft); color: var(--accent-ink); font-size: 19rpx; font-weight: 700; line-height: 1.5; }
.stored-refresh::after { border: 0; }
.stored-refresh[disabled] { opacity: .5; }
.stored-item { display: flex; align-items: center; gap: 12rpx; margin-top: 14rpx; padding: 14rpx 16rpx; border-radius: 14rpx; background: var(--surface-soft); border: 1rpx solid transparent; }
.stored-item.is-active { border-color: rgba(var(--accent-rgb), .5); }
.stored-meta { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4rpx; }
.stored-name { color: var(--text); font-size: 20rpx; font-weight: 650; word-break: break-all; }
.stored-sub { color: var(--text-secondary); font-size: 18rpx; }
.stored-active-tag { color: var(--accent-ink); font-weight: 700; }
.stored-use { flex: none; display: flex; align-items: center; justify-content: center; height: 60rpx; margin: 0; padding: 0 18rpx; border-radius: 14rpx; border: 1rpx solid rgba(var(--accent-rgb), .55); background: rgba(var(--accent-rgb), .14); color: var(--accent-ink); font-size: 19rpx; font-weight: 650; line-height: 1; }
.stored-use::after { border: 0; }
/* disabled 保持主题色，只降透明度，避免原生灰白 */
.stored-use[disabled] { opacity: .55; background: rgba(var(--accent-rgb), .14) !important; color: var(--accent-ink) !important; border-color: rgba(var(--accent-rgb), .55) !important; -webkit-text-fill-color: var(--accent-ink) !important; }
.stored-del { flex: none; display: flex; align-items: center; justify-content: center; width: 60rpx; height: 60rpx; margin: 0; border-radius: 14rpx; border: 0; background: rgba(217, 85, 109, .12); color: #d9556d; }
.stored-del::after { border: 0; }
.stored-del[disabled] { opacity: .5; }
.stored-hint { margin-top: 14rpx; color: var(--text-secondary); font-size: 18rpx; line-height: 1.6; }
.stored-empty { margin-top: 16rpx; color: var(--text-secondary); font-size: 19rpx; text-align: center; padding: 16rpx 0; }

/* ── 云端配置入口：独立的平级卡片 ── */
.cloud-card { margin-top: 18rpx; padding: 8rpx 12rpx; }
.alt-provider { display: flex; align-items: center; gap: 16rpx; padding: 16rpx 12rpx; }
.alt-provider:active { opacity: .8; }
.alt-icon { flex: none; width: 60rpx; height: 60rpx; display: flex; align-items: center; justify-content: center; border-radius: 18rpx; background: var(--surface-strong); color: #2f9c96; }
.alt-body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 6rpx; }
.alt-head { display: flex; align-items: center; gap: 12rpx; }
.alt-title { color: var(--text); font-size: 25rpx; font-weight: 750; }
.alt-tag { padding: 2rpx 12rpx; border-radius: 999rpx; background: rgba(56, 178, 172, .16); color: #2f9c96; font-size: 17rpx; font-weight: 700; }
.alt-desc { color: var(--text-secondary); font-size: 19rpx; line-height: 1.5; }
.alt-arrow { flex: none; color: var(--text-secondary); font-size: 40rpx; line-height: 1; }

/* ── 顶部本地模型电源开关 ── */
.engine-switch { display: flex; align-items: center; gap: 16rpx; margin-bottom: 18rpx; padding: 20rpx 22rpx; }
.engine-icon { flex: none; width: 60rpx; height: 60rpx; display: flex; align-items: center; justify-content: center; border-radius: 18rpx; background: rgba(var(--accent-rgb), .16); color: var(--accent-ink); }
.engine-info { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 5rpx; }
.engine-name { color: var(--text); font-size: 25rpx; font-weight: 750; }
.engine-state { color: var(--text-secondary); font-size: 19rpx; }
.engine-state.is-on { color: #3aa675; }
.engine-toggle { flex: none; width: 96rpx; height: 56rpx; margin: 0; padding: 4rpx; box-sizing: border-box; border: 0; border-radius: 999rpx; background: var(--surface-strong); box-shadow: inset 0 0 0 1rpx var(--line); display: flex; align-items: center; transition: background 200ms ease; }
.engine-toggle::after { border: 0; }
.engine-toggle.is-on { background: linear-gradient(135deg, var(--accent), var(--accent-2)); }
.engine-toggle.is-busy { opacity: .6; }
.engine-knob { width: 48rpx; height: 48rpx; border-radius: 50%; background: #fff; box-shadow: 0 2rpx 8rpx rgba(0, 0, 0, .28); transition: transform 200ms cubic-bezier(.22, 1, .32, 1); }
.engine-toggle.is-on .engine-knob { transform: translateX(40rpx); }

/* ── 快捷提问 ── */
.suggest { display: flex; flex-direction: column; gap: 12rpx; margin-top: 8rpx; }
.suggest-title { padding-left: 6rpx; color: var(--text-secondary); font-size: 20rpx; font-weight: 700; letter-spacing: 2rpx; }
.suggest-item {
  display: flex;
  align-items: center;
  gap: 12rpx;
  width: 100%;
  margin: 0;
  padding: 20rpx 22rpx;
  border-radius: 20rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text);
  text-align: left;
  line-height: 1.5;
}
.suggest-item::after { border: 0; }
.suggest-item:active { transform: scale(.988); border-color: var(--accent-ink); }
.suggest-text { flex: 1; font-size: 23rpx; }
.suggest-item .app-icon { color: var(--accent-ink); opacity: .7; }

/* ── 对话 ── */
.thread { display: flex; flex-direction: column; gap: 18rpx; margin-top: 10rpx; }
.turn { display: flex; gap: 12rpx; align-items: flex-start; }
.turn.user { flex-direction: row-reverse; }
/* 助教消息允许换行，好把「朗读 / 续写」按钮放到气泡下面（对齐气泡左边缘：48rpx 头像 + 12rpx 间距） */
.turn.assistant { flex-wrap: wrap; }
.assistant-actions {
  width: calc(100% - 60rpx);
  margin: 2rpx 0 0 60rpx;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10rpx;
}
.speak-btn {
  flex: none;
  display: flex;
  align-items: center;
  gap: 6rpx;
  margin: 0;
  padding: 8rpx 16rpx;
  border: 1rpx solid var(--line);
  border-radius: 999rpx;
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 19rpx;
  font-weight: 650;
  line-height: 1.3;
}
.speak-btn::after { border: 0; }
.speak-btn:active { opacity: .7; }
.speak-btn.is-speaking { color: #d9556d; border-color: rgba(217, 85, 109, .4); }
.continue-btn {
  flex: none;
  display: flex;
  align-items: center;
  gap: 6rpx;
  margin: 0;
  padding: 8rpx 18rpx;
  border: 1rpx solid rgba(var(--accent-rgb), .52);
  border-radius: 999rpx;
  background: linear-gradient(135deg, rgba(var(--accent-rgb), .18), rgba(56, 178, 172, .14));
  color: var(--accent-ink);
  font-size: 19rpx;
  font-weight: 740;
  line-height: 1.3;
  transition: transform 120ms ease, opacity 140ms ease;
}
.continue-btn::after { border: 0; }
.continue-btn:active { transform: scale(.96); opacity: .82; }
.truncated-tip {
  width: calc(100% - 60rpx);
  margin: 4rpx 0 0 60rpx;
  color: #c97a2c;
  font-size: 18rpx;
  font-weight: 650;
}

/* 云端卡片多配置秒切胶囊 */
.profile-quick-bar {
  margin-top: 18rpx;
  padding: 14rpx 16rpx;
  border-radius: 16rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
}
.profile-quick-head { display: flex; align-items: center; justify-content: space-between; gap: 10rpx; margin-bottom: 10rpx; }
.profile-quick-label { color: var(--text-secondary); font-size: 19rpx; font-weight: 700; }
.profile-quick-manage {
  margin: 0;
  padding: 2rpx 12rpx;
  border: 0;
  background: transparent;
  color: var(--accent-ink);
  font-size: 19rpx;
  font-weight: 700;
  line-height: 1.3;
}
.profile-quick-manage::after { border: 0; }
.profile-quick-list { display: flex; flex-wrap: wrap; gap: 8rpx; }
.profile-quick-chip {
  display: inline-flex;
  flex-direction: column;
  align-items: flex-start;
  margin: 0;
  padding: 8rpx 16rpx;
  border-radius: 14rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text);
  text-align: left;
  line-height: 1.3;
  transition: transform 120ms ease, opacity 140ms ease;
}
.profile-quick-chip::after { border: 0; }
.profile-quick-chip:active { transform: scale(.96); }
.profile-quick-chip.is-active {
  border-color: var(--accent-ink);
  background: rgba(var(--accent-rgb), .14);
  color: var(--accent-ink);
}
.profile-quick-name { font-size: 20rpx; font-weight: 720; }
.profile-quick-model { font-size: 16rpx; color: var(--text-secondary); opacity: .9; max-width: 240rpx; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

/* 对话页顶部多配置秒切条 */
.chat-profile-bar {
  display: flex;
  align-items: center;
  gap: 10rpx;
  margin-bottom: 14rpx;
  padding: 10rpx 14rpx;
  border-radius: 18rpx;
}
.chat-profile-scroll { flex: 1; min-width: 0; white-space: nowrap; }
.chat-profile-track { display: inline-flex; align-items: center; gap: 8rpx; }
.chat-profile-chip {
  flex: none;
  margin: 0;
  padding: 7rpx 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 19rpx;
  font-weight: 680;
  line-height: 1.3;
  transition: transform 120ms ease, opacity 140ms ease;
}
.chat-profile-chip::after { border: 0; }
.chat-profile-chip:active { transform: scale(.96); }
.chat-profile-chip.is-active {
  border-color: var(--accent-ink);
  background: rgba(var(--accent-rgb), .16);
  color: var(--accent-ink);
  font-weight: 740;
}
.chat-profile-name { white-space: nowrap; }
.chat-profile-manage {
  flex: none;
  margin: 0;
  padding: 7rpx 14rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--accent-ink);
  font-size: 18rpx;
  font-weight: 700;
  line-height: 1.3;
}
.chat-profile-manage::after { border: 0; }

/* 本地模型卡片离线应急推荐速览 */
.local-rec-box {
  margin-top: 18rpx;
  padding: 16rpx;
  border-radius: 16rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
}
.local-rec-head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 6rpx; }
.local-rec-title { color: var(--text); font-size: 21rpx; font-weight: 740; }
.local-rec-sub { color: var(--text-secondary); font-size: 17rpx; }
.local-rec-list { display: flex; flex-direction: column; gap: 8rpx; margin-top: 12rpx; }
.local-rec-item { padding: 10rpx 12rpx; border-radius: 12rpx; border: 1rpx solid var(--line); background: var(--surface); }
.local-rec-row { display: flex; align-items: center; justify-content: space-between; gap: 8rpx; flex-wrap: wrap; }
.local-rec-name { color: var(--text); font-size: 19rpx; font-weight: 700; }
.local-rec-tier { padding: 2rpx 10rpx; border-radius: 999rpx; font-size: 16rpx; font-weight: 700; white-space: nowrap; }
.local-rec-tier.is-lite { background: rgba(58, 166, 117, .14); color: #248462; }
.local-rec-tier.is-std { background: rgba(var(--accent-rgb), .14); color: var(--accent-ink); }
.local-rec-meta { display: block; margin-top: 4rpx; color: var(--text-secondary); font-size: 17rpx; }

/* 模型生成的「你可能还想问」：跟喇叭一样对齐气泡左边缘，占满整行 */
.followups {
  width: calc(100% - 60rpx);
  margin: 10rpx 0 6rpx 60rpx;
  display: flex;
  flex-direction: column;
  gap: 10rpx;
  animation: fade-up-in 240ms ease-out both;
}
.followups-title {
  padding-left: 4rpx;
  color: var(--text-secondary);
  font-size: 19rpx;
  font-weight: 700;
  letter-spacing: 1rpx;
}
.followup-item {
  display: flex;
  align-items: center;
  gap: 10rpx;
  width: 100%;
  margin: 0;
  padding: 16rpx 20rpx;
  border-radius: 16rpx;
  border: 1rpx solid rgba(var(--accent-rgb), .38);
  background: var(--surface);
  color: var(--text);
  text-align: left;
  line-height: 1.5;
}
.followup-item::after { border: 0; }
.followup-item:active { transform: scale(.99); border-color: var(--accent-ink); }
.followup-text { flex: 1; font-size: 22rpx; color: var(--accent-ink); }
.followup-item .app-icon { color: var(--accent-ink); opacity: .8; }
@keyframes fade-up-in {
  from { opacity: 0; transform: translateY(8rpx); }
  to { opacity: 1; transform: translateY(0); }
}
.turn-avatar {
  flex: none;
  width: 48rpx;
  height: 48rpx;
  margin-top: 4rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 14rpx;
  background: var(--surface-strong);
  color: var(--text-secondary);
}
.turn-avatar.assistant { color: var(--accent-ink); }
.bubble {
  max-width: 78%;
  padding: 18rpx 22rpx;
  border-radius: 22rpx;
  font-size: 24rpx;
  line-height: 1.7;
  white-space: pre-wrap;
  word-break: break-word;
}
.bubble.user {
  border-top-right-radius: 8rpx;
  background: linear-gradient(135deg, var(--accent), var(--accent-2));
  color: var(--accent-contrast);
  box-shadow: 6rpx 10rpx 22rpx var(--glow);
}
.bubble.assistant {
  border-top-left-radius: 8rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text);
}
.bubble.is-failed { border-color: rgba(217, 85, 109, .4); }
/* 气泡正文必须可选：长按能选中一段再复制。uni-app 的 text 默认继承到的
   是不可选，长按只会触发滚动，选不中也复制不了（v3.5.6 修）。
   touch-callout 也一并放开，否则部分 WebView 连选择手柄都不给。 */
.bubble-text {
  display: block;
  -webkit-user-select: text;
  user-select: text;
  -webkit-touch-callout: default;
}
.retry {
  margin: 12rpx 0 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--accent-ink);
  font-size: 20rpx;
  font-weight: 700;
  line-height: 1.4;
}
.retry::after { border: 0; }
.bubble-actions { display: flex; align-items: center; gap: 20rpx; margin-top: 12rpx; }
.bubble-actions .retry { margin-top: 0; }
.retry.is-ghost { color: var(--text-secondary); font-weight: 600; }
.bubble.is-waiting { display: flex; align-items: center; gap: 8rpx; padding: 22rpx; }
.thinking-text { font-size: 26rpx; color: var(--text-secondary); letter-spacing: 1rpx; }
.dot { width: 10rpx; height: 10rpx; border-radius: 50%; background: var(--text-secondary); opacity: .4; animation: blink 1.1s infinite; }
.dot:nth-child(2) { animation-delay: .16s; }
.dot:nth-child(3) { animation-delay: .32s; }
@keyframes blink { 0%, 70%, 100% { opacity: .25; transform: translateY(0); } 35% { opacity: .9; transform: translateY(-3rpx); } }

/* ── 输入条 ── */
.composer {
  position: fixed;
  left: 0;
  right: 0;
  bottom: calc(152rpx + max(var(--inset-bottom, 0px), env(safe-area-inset-bottom, 0px)));
  /* 键盘弹出/收起时输入条平滑跟到键盘上沿（键盘态由全局规则改写 bottom） */
  transition: bottom 180ms ease;
  z-index: 55;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 0 28rpx;
  pointer-events: none;
}
.composer-inner {
  pointer-events: auto;
  overflow: visible;
  display: flex;
  align-items: flex-end;
  gap: 10rpx;
  width: 100%;
  max-width: 820px;
  padding: 10rpx 10rpx 10rpx 22rpx;
  border-radius: 26rpx;
}
.composer-input {
  width: 0;
  min-width: 0;
  flex: 1 1 0%;
  min-height: 60rpx;
  max-height: 220rpx;
  padding: 14rpx 0;
  color: var(--text);
  font-size: 24rpx;
  line-height: 1.6;
}
.composer-ph { color: var(--text-secondary); opacity: .6; }
.composer .send {
  flex: none;
  width: 70rpx;
  height: 70rpx;
  margin: 0;
  padding: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 0;
  border-radius: 20rpx;
  background: var(--surface-strong);
  color: var(--text-secondary);
  line-height: 1;
  transition: background 160ms ease, color 160ms ease, transform 120ms ease;
}
.composer .send::after { border: 0; }
.composer .send.is-ready { background: linear-gradient(135deg, var(--accent), var(--accent-2)); color: var(--accent-contrast); box-shadow: 6rpx 8rpx 18rpx var(--glow); }
.composer .send:disabled { opacity: .55; }
.composer .send:active { transform: scale(.94); }
.composer-hint { margin-top: 8rpx; color: var(--text-secondary); font-size: 18rpx; opacity: .7; }

/* ── 助教回答的 Markdown 排版（v-html 注入，需用 :deep 命中） ── */
.md-body :deep(.md-p) { margin: 0 0 12rpx; line-height: 1.7; }
.md-body :deep(.md-p:last-child) { margin-bottom: 0; }
.md-body :deep(strong) { font-weight: 800; color: var(--accent-ink); }
.md-body :deep(em) { font-style: italic; }
.md-body :deep(.md-inline-code) {
  padding: 2rpx 8rpx; margin: 0 2rpx; border-radius: 6rpx;
  background: var(--surface-soft); color: var(--accent-ink);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 22rpx;
}
.md-body :deep(.md-pre) {
  margin: 12rpx 0; padding: 16rpx 18rpx; border-radius: 14rpx;
  background: var(--surface-soft); overflow-x: auto;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 21rpx; line-height: 1.6;
}
.md-body :deep(.md-pre code) { white-space: pre; }
.md-body :deep(ul), .md-body :deep(ol) { margin: 8rpx 0; padding-left: 40rpx; }
.md-body :deep(li) { margin: 6rpx 0; line-height: 1.65; }
.md-body :deep(.md-h) { margin: 12rpx 0 8rpx; font-weight: 800; line-height: 1.4; }
.md-body :deep(h1) { font-size: 32rpx; }
.md-body :deep(h2) { font-size: 29rpx; }
.md-body :deep(h3) { font-size: 26rpx; }
.md-body :deep(.md-quote) {
  margin: 10rpx 0; padding: 10rpx 18rpx; border-left: 5rpx solid var(--accent);
  background: var(--surface-soft); color: var(--text-secondary); border-radius: 0 10rpx 10rpx 0;
}
.md-body :deep(.md-hr) { margin: 16rpx 0; border: 0; border-top: 1rpx solid var(--line); }
.md-body :deep(a) { color: var(--accent-ink); text-decoration: underline; }
/* 表格：横向可滚，表头带底色，列间加分隔线 */
.md-body :deep(.md-table) {
  width: 100%; max-width: 100%; margin: 12rpx 0; border-collapse: collapse;
  font-size: 22rpx; line-height: 1.5; display: block; overflow-x: auto;
  overscroll-behavior-x: contain; -webkit-overflow-scrolling: touch;
  touch-action: pan-x pan-y;
}
.md-body :deep(.md-table th), .md-body :deep(.md-table td) {
  padding: 10rpx 14rpx; border: 1rpx solid var(--line);
  text-align: left; white-space: nowrap;
}
.md-body :deep(.md-table th) { background: var(--surface-strong); color: var(--accent-ink); font-weight: 750; }
.md-body :deep(.md-table tbody tr:nth-child(even)) { background: var(--surface-soft); }

@media (max-width: 360px) {
  .bubble { max-width: 82%; }
}

/* ── 魔性串词小剧场 快捷启动卡 ── */
.ai-story-card {
  display: flex;
  align-items: center;
  gap: 18rpx;
  padding: 24rpx 26rpx;
  cursor: pointer;
  border-color: rgba(var(--accent-rgb), .28);
  background: linear-gradient(135deg, rgba(var(--accent-rgb), .12), var(--surface) 64%);
  transition: transform 120ms ease, opacity 120ms ease;
}
.ai-story-card:active {
  transform: scale(.988);
  opacity: .92;
}
.ai-story-icon {
  flex: none;
  width: 68rpx;
  height: 68rpx;
  border-radius: 20rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--accent-gradient);
  color: var(--accent-contrast);
  box-shadow: 0 8rpx 20rpx var(--glow);
}
.ai-story-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6rpx;
}
.ai-story-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10rpx;
}
.ai-story-title {
  color: var(--text);
  font-size: 27rpx;
  font-weight: 780;
  line-height: 1.3;
}
.ai-story-count {
  padding: 3rpx 12rpx;
  border-radius: 999rpx;
  background: rgba(var(--accent-rgb), .16);
  color: var(--accent-ink);
  font-size: 18rpx;
  font-weight: 700;
  line-height: 1.35;
}
.ai-story-count.is-zero {
  background: var(--surface-soft);
  color: var(--text-secondary);
}
.ai-story-desc {
  color: var(--text-secondary);
  font-size: 20rpx;
  line-height: 1.45;
}
.ai-story-cta {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 6rpx;
  padding: 12rpx 20rpx;
  border-radius: 999rpx;
  background: var(--surface-strong);
  border: 1rpx solid rgba(var(--accent-rgb), .32);
  color: var(--accent-ink);
  font-size: 21rpx;
  font-weight: 750;
  line-height: 1.2;
}
/* ── 英语二真题工坊快捷入口已按 v6.1.2 精简移除 ── */
.min-orb-line {
  width: 22rpx;
  height: 3rpx;
  border-radius: 999rpx;
  background: currentColor;
  display: block;
}
.bubble-ctx-tag {
  display: inline-block;
  margin-bottom: 6rpx;
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  background: rgba(255, 255, 255, 0.22);
  font-size: 17rpx;
  font-weight: 660;
}
.bubble-thinking {
  display: flex;
  align-items: center;
  gap: 8rpx;
}
.md-safe {
  display: flex;
  flex-direction: column;
  gap: 6rpx;
  white-space: normal;
}
.md-safe-line {
  font-size: 24rpx;
  line-height: 1.68;
  word-break: break-word;
}
.md-safe-line.is-heading {
  font-size: 26rpx;
  font-weight: 780;
  color: var(--accent-ink);
  margin-top: 6rpx;
}
.md-safe-line.is-quote {
  padding: 8rpx 14rpx;
  border-left: 4rpx solid var(--accent);
  background: var(--surface-soft);
  color: var(--text-secondary);
  border-radius: 0 10rpx 10rpx 0;
}
.md-safe-line.is-list {
  padding-left: 6rpx;
}
.md-safe-bold {
  font-weight: 780;
  color: var(--accent-ink);
}
.md-safe-inline-code {
  padding: 1rpx 8rpx;
  border-radius: 6rpx;
  background: var(--surface-soft);
  color: var(--accent-ink);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 22rpx;
}
.md-safe-pre {
  margin: 6rpx 0;
  padding: 12rpx 16rpx;
  border-radius: 12rpx;
  background: var(--surface-soft);
  border: 1rpx solid var(--line);
  overflow-x: auto;
}
.md-safe-code-block {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 21rpx;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-word;
}
.md-safe-hr {
  height: 1rpx;
  margin: 8rpx 0;
  background: var(--line);
}
.md-safe-gap {
  height: 6rpx;
}
.receipt-list {
  width: calc(100% - 60rpx);
  margin: 2rpx 0 0 60rpx;
  display: flex;
  flex-direction: column;
  gap: 8rpx;
}
.receipt-card {
  max-width: 92%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
  padding: 10rpx 14rpx;
  border-radius: 14rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
}
.receipt-card.is-write {
  border-color: rgba(22, 136, 95, 0.34);
  background: rgba(22, 136, 95, 0.10);
}
.receipt-card.is-fail {
  border-color: rgba(215, 76, 100, 0.34);
  background: rgba(215, 76, 100, 0.08);
}
.receipt-card.is-undone {
  opacity: 0.68;
  border-color: var(--line);
  background: var(--surface-soft);
}
.receipt-card.is-clickable {
  cursor: pointer;
}
.receipt-card.is-clickable:active {
  transform: scale(0.985);
}
.receipt-jump {
  color: var(--success);
  font-size: 24rpx;
  font-weight: 760;
  margin-left: 2rpx;
  opacity: 0.85;
}
.receipt-main {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6rpx;
}
.receipt-icon {
  color: var(--accent-ink);
  flex: 0 0 auto;
}
.receipt-tag {
  padding: 1rpx 8rpx;
  border-radius: 6rpx;
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 18rpx;
  font-weight: 740;
}
.receipt-card.is-write .receipt-tag {
  background: rgba(22, 136, 95, 0.20);
  color: var(--success);
}
.receipt-card.is-fail .receipt-tag {
  background: rgba(215, 76, 100, 0.18);
  color: var(--danger);
}
.receipt-text {
  color: var(--text);
  font-size: 20rpx;
  line-height: 1.4;
}
.receipt-undo-btn {
  flex: 0 0 auto;
  margin: 0;
  padding: 6rpx 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(22, 136, 95, 0.42);
  background: var(--surface);
  color: var(--success);
  font-size: 19rpx;
  font-weight: 720;
  line-height: 1.25;
}
.receipt-undo-btn::after { border: 0; }
.receipt-undo-btn[disabled] {
  opacity: 0.52;
  border-color: var(--line);
  color: var(--text-secondary);
}
.fav-btn.is-fav {
  border-color: rgba(245, 166, 35, 0.52);
  background: rgba(245, 166, 35, 0.14);
  color: #b77505;
}
.composer .send.is-stop {
  background: rgba(215, 76, 100, 0.16);
  border: 1rpx solid rgba(215, 76, 100, 0.40);
}
.stop-square {
  width: 20rpx;
  height: 20rpx;
  border-radius: 5rpx;
  background: var(--danger);
}
.composer-toolbar {
  pointer-events: auto;
  width: 100%;
  max-width: 820px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10rpx;
  margin-bottom: 8rpx;
  padding: 0 4rpx;
}
.web-search-pill {
  display: inline-flex;
  align-items: center;
  gap: 6rpx;
  margin: 0;
  padding: 6rpx 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text-secondary);
  font-size: 19rpx;
  font-weight: 680;
  line-height: 1.3;
  transition: transform 120ms ease, opacity 140ms ease;
}
.web-search-pill::after { border: 0; }
.web-search-pill:active { transform: scale(.96); }
.web-search-pill.is-on {
  border-color: rgba(var(--accent-rgb), .52);
  background: rgba(var(--accent-rgb), .16);
  color: var(--accent-ink);
}
.web-search-pill.is-unready {
  opacity: .78;
}
.web-pill-dot {
  width: 10rpx;
  height: 10rpx;
  border-radius: 50%;
  background: var(--text-secondary);
  opacity: .45;
}
.web-search-pill.is-on .web-pill-dot {
  background: #22c55e;
  opacity: 1;
}
.web-pill-state {
  font-size: 17rpx;
  opacity: .85;
}
.composer-tool-badge {
  padding: 5rpx 14rpx;
  border-radius: 999rpx;
  background: rgba(22, 136, 95, .14);
  color: var(--success);
  font-size: 18rpx;
  font-weight: 700;
}
.composer-tool-badge.is-lite {
  background: var(--surface);
  border: 1rpx solid var(--line);
  color: var(--text-secondary);
}
.composer-stop-pill {
  margin: 0;
  padding: 5rpx 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(215, 76, 100, .42);
  background: rgba(215, 76, 100, .14);
  color: var(--danger);
  font-size: 18rpx;
  font-weight: 720;
  line-height: 1.3;
}
.composer-stop-pill::after { border: 0; }
.sources-box {
  width: calc(100% - 60rpx);
  margin: 4rpx 0 0 60rpx;
  padding: 12rpx 14rpx;
  border-radius: 16rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  display: flex;
  flex-direction: column;
  gap: 8rpx;
}
.sources-head {
  color: var(--text-secondary);
  font-size: 18rpx;
  font-weight: 720;
}
.sources-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8rpx;
}
.source-chip {
  display: inline-flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2rpx;
  max-width: 100%;
  margin: 0;
  padding: 8rpx 14rpx;
  border-radius: 12rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text);
  text-align: left;
  line-height: 1.35;
}
.source-chip::after { border: 0; }
.source-chip:active { opacity: .8; }
.source-title {
  font-size: 19rpx;
  font-weight: 660;
  max-width: 420rpx;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.source-host {
  font-size: 16rpx;
  color: var(--accent-ink);
  opacity: .88;
}

/* ── 多会话顶栏指示与轻巧切换条 ── */
.session-trigger-btn {
  position: relative;
}
.session-head-dot {
  position: absolute;
  top: 8rpx;
  right: 8rpx;
  width: 12rpx;
  height: 12rpx;
  border-radius: 50%;
  background: #22c55e;
  border: 2rpx solid var(--surface);
}
.session-head-dot.is-running {
  background: #f59e0b;
}

.chat-session-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10rpx;
  margin-bottom: 14rpx;
  padding: 10rpx 14rpx;
  border-radius: 18rpx;
}
.chat-session-pill {
  flex: 1;
  min-width: 0;
  margin: 0;
  padding: 6rpx 12rpx;
  border: 0;
  border-radius: 12rpx;
  background: var(--surface-soft);
  color: var(--text);
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
  line-height: 1.3;
}
.chat-session-pill::after { border: 0; }
.chat-session-pill-title {
  font-size: 21rpx;
  font-weight: 720;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.chat-session-pill-count {
  flex: 0 0 auto;
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  background: rgba(var(--accent-rgb), .14);
  color: var(--accent-ink);
  font-size: 17rpx;
  font-weight: 720;
}
.chat-session-pill-running {
  flex: 0 0 auto;
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  background: rgba(245, 158, 11, .16);
  color: #b77505;
  font-size: 17rpx;
  font-weight: 700;
}
.chat-session-pill-dot {
  flex: 0 0 auto;
  width: 12rpx;
  height: 12rpx;
  border-radius: 50%;
  background: #22c55e;
}
.chat-session-new-btn {
  flex: 0 0 auto;
  margin: 0;
  padding: 8rpx 16rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(var(--accent-rgb), .42);
  background: rgba(var(--accent-rgb), .14);
  color: var(--accent-ink);
  font-size: 19rpx;
  font-weight: 720;
  line-height: 1.25;
  display: inline-flex;
  align-items: center;
  gap: 4rpx;
  transition: transform 120ms ease, opacity 120ms ease;
}
.chat-session-new-btn::after { border: 0; }
.chat-session-new-btn:active { transform: scale(.96); opacity: .85; }

/* ── 多模态图片输入按钮与弹出菜单 ── */
.composer-image-bar-wrap {
  pointer-events: auto;
  width: 100%;
  max-width: 820px;
}
.composer-image-menu {
  pointer-events: auto;
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  gap: 10rpx;
  margin-bottom: 8rpx;
  padding: 8rpx 12rpx;
  border-radius: 18rpx;
}
.composer-image-menu-item {
  margin: 0;
  padding: 8rpx 18rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text);
  font-size: 20rpx;
  font-weight: 700;
  line-height: 1.3;
  transition: transform 120ms ease, opacity 120ms ease;
}
.composer-image-menu-item::after { border: 0; }
.composer-image-menu-item:active { transform: scale(.96); }
.composer-img-btn {
  position: relative;
  overflow: visible;
  flex: none;
  width: 64rpx;
  height: 64rpx;
  margin: 0 0 3rpx 0;
  padding: 0;
  border-radius: 18rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 120ms ease, opacity 120ms ease;
}
.composer-img-btn::after { border: 0; }
.composer-img-btn:active { transform: scale(.94); }
.composer-img-btn.is-has {
  border-color: rgba(var(--accent-rgb), .52);
  background: rgba(var(--accent-rgb), .14);
  color: var(--accent-ink);
}
.composer-img-btn.is-off {
  opacity: .56;
}
.composer-img-count {
  position: absolute;
  top: -6rpx;
  right: -6rpx;
  min-width: 26rpx;
  height: 26rpx;
  padding: 0 6rpx;
  border-radius: 999rpx;
  background: var(--accent);
  color: var(--accent-contrast);
  font-size: 16rpx;
  font-weight: 760;
  display: flex;
  align-items: center;
  justify-content: center;
}

/* ── 一键导入真题工坊按钮 ── */
.import-exam-btn {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 6rpx;
  margin: 0;
  padding: 8rpx 18rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(56, 178, 172, .48);
  background: rgba(56, 178, 172, .14);
  color: #1f8a84;
  font-size: 19rpx;
  font-weight: 740;
  line-height: 1.3;
  transition: transform 120ms ease, opacity 120ms ease;
}
.import-exam-btn::after { border: 0; }
.import-exam-btn:active { transform: scale(.96); opacity: .84; }

/* ── 会话切换抽屉 ── */
.session-drawer-mask {
  position: fixed;
  inset: 0;
  z-index: 460;
  overscroll-behavior: contain;
  background: rgba(10, 17, 27, .34);
  display: flex;
  align-items: flex-end;
  justify-content: center;
  padding: 20rpx;
  box-sizing: border-box;
}
.session-drawer {
  width: 100%;
  max-width: 780rpx;
  max-height: 76vh;
  display: flex;
  flex-direction: column;
  padding: 24rpx;
  border-radius: 28rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-strong);
  box-sizing: border-box;
}
.sd-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
  padding-bottom: 16rpx;
  border-bottom: 1rpx solid var(--line);
}
.sd-title {
  color: var(--text);
  font-size: 27rpx;
  font-weight: 780;
}
.sd-head-acts {
  display: flex;
  align-items: center;
  gap: 10rpx;
}
.sd-new-btn {
  margin: 0;
  padding: 8rpx 18rpx;
  border-radius: 999rpx;
  border: 0;
  background: var(--accent-gradient);
  color: var(--accent-contrast);
  font-size: 20rpx;
  font-weight: 720;
  line-height: 1.3;
  display: inline-flex;
  align-items: center;
  gap: 5rpx;
}
.sd-new-btn::after { border: 0; }
.sd-close-btn {
  width: 56rpx;
  height: 56rpx;
  margin: 0;
  padding: 0;
  border-radius: 16rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
  color: var(--text-secondary);
  display: flex;
  align-items: center;
  justify-content: center;
}
.sd-close-btn::after { border: 0; }
.sd-list {
  flex: 1;
  min-height: 0;
  max-height: 58vh;
  margin-top: 14rpx;
}
.sd-item {
  display: flex;
  flex-direction: column;
  gap: 10rpx;
  padding: 16rpx 18rpx;
  margin-bottom: 12rpx;
  border-radius: 18rpx;
  border: 1rpx solid var(--line);
  background: var(--surface-soft);
}
.sd-item.is-active {
  border-color: rgba(var(--accent-rgb), .52);
  background: rgba(var(--accent-rgb), .12);
}
.sd-item-main {
  display: flex;
  flex-direction: column;
  gap: 6rpx;
}
.sd-item-title-row {
  display: flex;
  align-items: center;
  gap: 8rpx;
}
.sd-pin-tag {
  font-size: 20rpx;
  flex: 0 0 auto;
}
.sd-item-title {
  flex: 1;
  min-width: 0;
  color: var(--text);
  font-size: 24rpx;
  font-weight: 740;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.sd-running-badge {
  flex: 0 0 auto;
  padding: 2rpx 12rpx;
  border-radius: 999rpx;
  background: rgba(245, 158, 11, .18);
  color: #b77505;
  font-size: 18rpx;
  font-weight: 720;
}
.sd-unread-dot {
  flex: 0 0 auto;
  width: 14rpx;
  height: 14rpx;
  border-radius: 50%;
  background: #22c55e;
}
.sd-item-meta {
  color: var(--text-secondary);
  font-size: 19rpx;
}
.sd-item-acts {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8rpx;
}
.sd-rename-row {
  display: flex;
  align-items: center;
  gap: 8rpx;
}
.sd-rename-input {
  flex: 1;
  min-width: 0;
  height: 58rpx;
  padding: 0 14rpx;
  border-radius: 12rpx;
  border: 1rpx solid rgba(var(--accent-rgb), .5);
  background: var(--surface);
  color: var(--text);
  font-size: 22rpx;
}
.sd-mini-btn {
  margin: 0;
  padding: 6rpx 14rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  background: var(--surface);
  color: var(--text-secondary);
  font-size: 18rpx;
  font-weight: 680;
  line-height: 1.3;
}
.sd-mini-btn::after { border: 0; }
.sd-mini-btn.is-primary {
  border-color: rgba(var(--accent-rgb), .5);
  background: rgba(var(--accent-rgb), .16);
  color: var(--accent-ink);
}
.sd-mini-btn.is-danger {
  border-color: rgba(215, 76, 100, .38);
  color: var(--danger);
}
</style>

<style>
html.glass-off .ai-page .ai-head.is-chat {
  background: var(--surface-strong);
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
}
html.is-tablet .ai-page .composer-float-row {
  max-width: 1040px;
}
html.is-tablet.is-wide .ai-page .composer-float-row {
  max-width: 1120px;
}
html[data-theme="dark"] .ai-story-card,
html.has-photo.photo-dark .ai-story-card {
  border-color: rgba(var(--accent-rgb), .4);
  background: linear-gradient(135deg, rgba(var(--accent-rgb), .22), var(--surface) 66%);
}
html[data-theme="dark"] .ai-story-cta,
html.has-photo.photo-dark .ai-story-cta {
  background: rgba(var(--accent-rgb), .2);
  border-color: rgba(var(--accent-rgb), .45);
}
html.glass-off .ai-story-card {
  background: var(--surface-strong);
  border-color: var(--line);
}
html.is-wide .ai-story-card {
  padding: 28rpx 32rpx;
}
html[data-theme="dark"] .ai-page .fav-btn.is-fav,
html.has-photo.photo-dark .ai-page .fav-btn.is-fav {
  border-color: rgba(245, 189, 86, 0.52);
  background: rgba(245, 189, 86, 0.18);
  color: #fcd88f;
}
html[data-theme="dark"] .ai-page .continue-btn,
html.has-photo.photo-dark .ai-page .continue-btn {
  background: linear-gradient(135deg, rgba(var(--accent-rgb), .26), rgba(56, 178, 172, .22));
  border-color: rgba(var(--accent-rgb), .56);
}
html[data-theme="dark"] .ai-page .truncated-tip,
html.has-photo.photo-dark .ai-page .truncated-tip {
  color: #ffc57c;
}
html[data-theme="dark"] .ai-page .local-rec-tier.is-lite,
html.has-photo.photo-dark .ai-page .local-rec-tier.is-lite {
  background: rgba(67, 182, 141, .22);
  color: #8ee8c6;
}
html.glass-off .ai-page .chat-profile-bar {
  background: var(--surface-strong);
  border-color: var(--line);
}
html.is-tablet .ai-page .composer-toolbar {
  max-width: 1040px;
}
html.is-tablet.is-wide .ai-page .composer-toolbar {
  max-width: 1120px;
}
html.glass-off .ai-page .web-search-pill,
html.glass-off .ai-page .sources-box,
html.glass-off .ai-page .chat-session-bar,
html.glass-off .ai-page .session-drawer {
  background: var(--surface-strong);
}
html.is-tablet .ai-page .composer-image-bar-wrap {
  max-width: 1040px;
}
html.is-tablet.is-wide .ai-page .composer-image-bar-wrap {
  max-width: 1120px;
}
html[data-theme="dark"] .ai-page .import-exam-btn,
html.has-photo.photo-dark .ai-page .import-exam-btn {
  border-color: rgba(86, 212, 206, .48);
  background: rgba(56, 178, 172, .22);
  color: #8ceae5;
}
html[data-theme="dark"] .ai-page .chat-session-pill-running,
html.has-photo.photo-dark .ai-page .chat-session-pill-running,
html[data-theme="dark"] .ai-page .sd-running-badge,
html.has-photo.photo-dark .ai-page .sd-running-badge {
  background: rgba(245, 189, 86, .2);
  color: #fcd88f;
}
html .ai-page .page-content { max-width: 820px; }
html.is-tablet .ai-page .page-content { max-width: 1040px; }
html.is-tablet.is-wide .ai-page .page-content { max-width: 1120px; }
html.is-tablet .ai-page .ai-head .top-bar { max-width: 1040px; }
html.is-tablet.is-wide .ai-page .ai-head .top-bar { max-width: 1120px; }
html.is-tablet .ai-page .composer-inner { max-width: 1040px; }
html.is-tablet.is-wide .ai-page .composer-inner { max-width: 1120px; }
html.is-tablet .ai-page .bubble { max-width: 82%; }
html.is-wide .ai-page .suggest { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14rpx; }
html.is-wide .ai-page .suggest-title { grid-column: 1 / -1; }
</style>
