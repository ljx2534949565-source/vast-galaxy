import { computed, ref } from 'vue';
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
import {
  REASONING_EFFORT_OPTIONS,
  getVisionStatus,
  isValidApiKey,
  normalizeReasoningEffort
} from '@/utils/ai';
import { AI_ALL_TOOL_IDS, getActiveAiToolIds } from '@/utils/aiComplexity';
import {
  MAX_CHAT_ATTACHMENTS,
  extractTranscribedReading,
  savePendingExamImport,
  type ChatImageRef
} from '@/utils/chatContracts';
import {
  buildReceiptWordUrl,
  formatDisplayContent,
  formatSessionTime,
  formatSourceHost,
  hasTranscribedReading,
  isReceiptClickable,
  receiptDisplay,
  resolveReceiptWordTarget
} from '@/utils/chatHelpers';
import { playTapFeedback } from '@/utils/feedback';
import { deleteImage, deleteImages, saveImage } from '@/utils/imageStore';
import { compressChatImageFile, extractClipboardImageFiles, pickChatImageFiles } from '@/utils/photo';
import { resolveWebSearchEndpoint } from '@/utils/webSearch';

export interface UseChatSharedOptions {
  source: 'panel' | 'orb';
  getEngine: () => 'cloud' | 'local';
  isPasteActive: () => boolean;
  onOpenKey?: () => void;
  onBeforeNavigate?: () => void;
  onExamPendingImportInPlace?: () => boolean;
  withTapFeedback?: boolean;
}

/**
 * 全屏 AiPanel 与半屏 AiAgentOrb 共享的对话业务逻辑：
 * - 联网搜索 / 思考强度 / 工具箱计数
 * - 多模态图片附件（拍照 / 相册 / 剪贴板粘贴 / 压缩入库 / 孤立图回收）
 * - 工具回执点击跳转与一键撤销
 * - 联网来源复制、AI 回复收藏、转录稿一键导入真题工坊
 * - 多会话未读/运行中汇总与重命名状态
 */
export function useChatShared(options: UseChatSharedOptions) {
  const lab = useLabStore();
  const progress = useProgressStore();
  const settings = useSettingsStore();
  const aiRuntime = useAiRuntimeStore();

  const tap = () => {
    if (options.withTapFeedback) void playTapFeedback();
  };

  /* ── 工具箱 / 联网搜索 / 思考强度 ── */
  const totalToolCount = AI_ALL_TOOL_IDS.length;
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
    tap();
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

  /* ── 视觉识图与待发图片 ── */
  const pendingImages = ref<ChatImageRef[]>([]);
  const imageMenuOpen = ref(false);
  const uploadingImage = ref(false);

  const visionStatus = computed(() =>
    getVisionStatus(lab.ai, {
      preferCloud: options.getEngine() === 'cloud' || (lab.ai.network === true && isValidApiKey(lab.ai.apiKey).ok)
    })
  );
  const visionSupported = computed(() => visionStatus.value.supported);

  function promptVisionUnsupported() {
    const reason = visionStatus.value.reason || lab.visionReason || '当前模型配置不支持识图，请先切换支持识图的云端模型或在配置中开启识图。';
    if (options.onOpenKey) {
      uni.showModal({
        title: '当前配置暂不支持识图',
        content: reason,
        confirmText: '去配置',
        cancelText: '知道了',
        success: (res) => {
          if (res.confirm) options.onOpenKey?.();
        }
      });
    } else {
      uni.showModal({
        title: '当前配置暂不支持识图',
        content: reason,
        showCancel: false,
        confirmText: '知道了'
      });
    }
  }

  function onClickImageBtn() {
    tap();
    if (!visionSupported.value) {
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
    if (!visionSupported.value) {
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
    if (!visionSupported.value) {
      promptVisionUnsupported();
      return;
    }
    const remain = MAX_CHAT_ATTACHMENTS - pendingImages.value.length;
    if (remain <= 0) {
      uni.showToast({ title: `最多附带 ${MAX_CHAT_ATTACHMENTS} 张图片`, icon: 'none' });
      return;
    }
    const files = await pickChatImageFiles({
      ...(mode === 'camera'
        ? { capture: 'environment' as const, multiple: false, maxCount: 1 }
        : { multiple: true, maxCount: remain })
    });
    if (files.length > 0) {
      await appendCompressedImageFiles(files);
    }
  }

  function removePendingImage(imageId: string) {
    pendingImages.value = pendingImages.value.filter((item) => item.imageId !== imageId);
    void deleteImage(imageId);
  }

  function onPasteEvent(event: ClipboardEvent) {
    if (!options.isPasteActive()) return;
    const files = extractClipboardImageFiles(event);
    if (!files.length) return;
    event.preventDefault();
    void appendCompressedImageFiles(files);
  }

  function cleanupOrphanImages() {
    if (pendingImages.value.length === 0) return;
    const orphanIds = pendingImages.value.map((item) => item.imageId);
    pendingImages.value = [];
    void deleteImages(orphanIds);
  }

  /* ── 多会话派生统计与重命名 ── */
  const otherSessionsUnreadCount = computed(() =>
    aiRuntime.sessions.filter((s) => s.id !== aiRuntime.activeSessionId && s.unread).length
  );
  const otherSessionsRunningCount = computed(() =>
    aiRuntime.sessions.filter((s) => s.id !== aiRuntime.activeSessionId && aiRuntime.isSessionRunning(s.id)).length
  );

  const renamingSessionId = ref('');
  const renameDraft = ref('');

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

  /* ── 复制 / 来源 / 收藏 / 回执 / 真题转录导入 ── */
  async function copyPlainText(text: string, toastTitle = '已复制') {
    if (!text) return;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        uni.showToast({ title: toastTitle, icon: 'none', duration: 1200 });
        return;
      }
    } catch {
      // 浏览器不允许 clipboard API 时退回 uni.setClipboardData
    }
    uni.setClipboardData({
      data: text,
      success: () => uni.showToast({ title: toastTitle, icon: 'none', duration: 1200 })
    });
  }

  function openOrCopySource(src: AiRuntimeSource) {
    const target = src.url || src.title;
    if (!target) return;
    tap();
    void copyPlainText(target, src.url ? '已复制来源链接' : '已复制来源标题');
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
      source: options.source
    });
    uni.showToast({ title: added ? '已收藏回复' : '已取消收藏', icon: 'none', duration: 1200 });
  }

  function onClickReceipt(rc: AiChatReceiptItem) {
    const target = resolveReceiptWordTarget(rc);
    if (!target) return;
    options.onBeforeNavigate?.();
    uni.navigateTo({ url: buildReceiptWordUrl(target) });
  }

  function undoReceipt(msgId: string, receiptId: string) {
    aiRuntime.undoReceipt(msgId, receiptId);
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
    tap();
    options.onBeforeNavigate?.();
    if (options.onExamPendingImportInPlace?.()) return;
    uni.navigateTo({ url: '/pages/exam/exam?autoImport=1' });
  }

  return {
    totalToolCount,
    activeToolCount,
    webSearchConfigured,
    webSearchActive,
    toggleWebSearch,
    currentEffort,
    currentEffortLabel,
    cycleReasoningEffort,
    pendingImages,
    imageMenuOpen,
    uploadingImage,
    visionStatus,
    visionSupported,
    onClickImageBtn,
    appendCompressedImageFiles,
    pickImages,
    removePendingImage,
    onPasteEvent,
    cleanupOrphanImages,
    otherSessionsUnreadCount,
    otherSessionsRunningCount,
    renamingSessionId,
    renameDraft,
    startRenameSession,
    confirmRenameSession,
    cancelRenameSession,
    copyPlainText,
    openOrCopySource,
    isReplyFavorited,
    toggleFavoriteReply,
    onClickReceipt,
    undoReceipt,
    importReadingToExam,
    receiptDisplay,
    isReceiptClickable,
    formatSourceHost,
    formatSessionTime,
    formatDisplayContent,
    hasTranscribedReading
  };
}
