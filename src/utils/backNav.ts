/**
 * 全局四级安卓系统返回键拦截栈 ↔ 原生 BackNavPlugin 桥接。
 *
 * 优先级约定（供全局与页面组件遵循，数值越高越先消费）：
 * - L4（~350）：全局顶层弹窗 / 确认对话框 / 图片灯箱预览
 * - L3（~250）：悬浮球抽屉 / 底部抽屉 / 会话与配置弹层
 * - L2（~150）：页面内部二级视图（如 AI 对话页）
 * - L1（原生）：子页路由 WebView.goBack() 与首页 2 秒二次确认退出
 */
import { Capacitor, registerPlugin } from '@capacitor/core';
import { getCurrentInstance, onBeforeUnmount, onUnmounted, watch, type Ref } from 'vue';

interface BackNavPluginApi {
  setChat(options: { active: boolean }): Promise<void>;
  setStackDepth(options: { depth: number }): Promise<void>;
  addListener(
    eventName: string,
    listenerFunc: (event: { source?: string }) => void
  ): Promise<{ remove: () => Promise<void> | void }> | { remove: () => void };
}

export interface BackOverlayEntry {
  id: string;
  priority: number;
  pushedAt: number;
  scope: 'global' | 'page';
  onBack: () => boolean | void;
}

export interface RegisterBackOverlayInput {
  id: string;
  priority: number;
  scope?: 'global' | 'page';
  onBack: () => boolean | void;
}

export interface UseBackOverlayOptions {
  id: string;
  priority: number;
  scope?: 'global' | 'page';
}

export const BACK_OVERLAY_PRIORITY = {
  SUB_VIEW: 150,
  DRAWER: 250,
  MODAL: 350
} as const;

const BackNav = registerPlugin<BackNavPluginApi>('BackNav');

const overlayStack: BackOverlayEntry[] = [];
const legacyHandlers = new Set<() => void>();

let lastPushedAt = 0;
let bridgeInstalled = false;
let routeWatcherInstalled = false;

function nextPushedAt(): number {
  const now = Date.now();
  lastPushedAt = now > lastPushedAt ? now : lastPushedAt + 1;
  return lastPushedAt;
}

function compareEntriesDesc(a: BackOverlayEntry, b: BackOverlayEntry): number {
  if (b.priority !== a.priority) return b.priority - a.priority;
  return b.pushedAt - a.pushedAt;
}

function syncNativeStackDepth(): void {
  if (!Capacitor.isNativePlatform()) return;
  try {
    void BackNav.setStackDepth({ depth: overlayStack.length }).catch(() => {
      // 原生桥未就绪或非真机环境忽略
    });
  } catch {
    // 忽略测试环境异常
  }
}

function handleIncomingSystemBack(): void {
  if (dispatchTopBackOverlay()) return;
  if (legacyHandlers.size === 0) return;
  for (const handler of [...legacyHandlers]) {
    handler();
  }
}

function ensureBridgeListeners(): void {
  if (bridgeInstalled) return;
  bridgeInstalled = true;

  if (Capacitor.isNativePlatform()) {
    try {
      void BackNav.addListener('nativeBack', () => {
        handleIncomingSystemBack();
      });
    } catch {
      // 忽略原生桥未就绪异常
    }
  }

  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('ky-native-back', handleIncomingSystemBack);
  }
}

function ensureRouteWatcher(): void {
  if (routeWatcherInstalled) return;
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
  routeWatcherInstalled = true;
  const onRouteChange = () => {
    clearPageBackOverlays();
  };
  window.addEventListener('hashchange', onRouteChange);
  window.addEventListener('popstate', onRouteChange);
}

// 浏览器/WebView 环境下初始化模块级单一监听与路由泄漏保护
if (typeof window !== 'undefined') {
  ensureBridgeListeners();
  ensureRouteWatcher();
}

/**
 * 注册或更新一个具名返回键拦截节点：
 * - 按 id 去重更新，不会产生重复栈条目；
 * - 立即向原生同步栈深度；
 * - 返回幂等注销函数，多次调用安全。
 */
export function registerBackOverlay(entry: RegisterBackOverlayInput): () => void {
  ensureBridgeListeners();
  ensureRouteWatcher();

  const cleanId = String(entry.id ?? '').trim();
  if (!cleanId) return () => {};

  const priority = Number.isFinite(entry.priority) ? entry.priority : 0;
  const scope: 'global' | 'page' = entry.scope === 'global' ? 'global' : 'page';
  const pushedAt = nextPushedAt();

  const existingIndex = overlayStack.findIndex((item) => item.id === cleanId);
  const nextEntry: BackOverlayEntry = {
    id: cleanId,
    priority,
    pushedAt,
    scope,
    onBack: entry.onBack
  };

  if (existingIndex >= 0) {
    overlayStack[existingIndex] = nextEntry;
  } else {
    overlayStack.push(nextEntry);
  }
  syncNativeStackDepth();

  let disposed = false;
  return () => {
    if (disposed) return;
    disposed = true;
    unregisterBackOverlay(cleanId);
  };
}

/** 注销指定 id 的返回键拦截节点并立即同步原生栈深度 */
export function unregisterBackOverlay(id: string): void {
  const cleanId = String(id ?? '').trim();
  if (!cleanId) return;
  const idx = overlayStack.findIndex((item) => item.id === cleanId);
  if (idx < 0) return;
  overlayStack.splice(idx, 1);
  syncNativeStackDepth();
}

/** 清理全部页面级（scope === 'page'）拦截节点，防止路由切换时计数泄漏 */
export function clearPageBackOverlays(): void {
  let removed = false;
  for (let i = overlayStack.length - 1; i >= 0; i -= 1) {
    if (overlayStack[i].scope === 'page') {
      overlayStack.splice(i, 1);
      removed = true;
    }
  }
  if (removed) {
    syncNativeStackDepth();
  }
}

/**
 * 按 priority DESC, pushedAt DESC 依次派发栈顶拦截器：
 * - 若回调返回 false，则继续向下穿透至下一层；
 * - 若回调返回 true 或 void，则视为已消费并返回 true；
 * - 若栈空或所有项均返回 false，返回 false。
 */
export function dispatchTopBackOverlay(): boolean {
  if (overlayStack.length === 0) return false;
  const ordered = [...overlayStack].sort(compareEntriesDesc);
  for (const candidate of ordered) {
    const current = overlayStack.find((item) => item.id === candidate.id);
    if (!current) continue;
    const result = current.onBack();
    if (result !== false) {
      return true;
    }
  }
  return false;
}

/** 获取当前拦截栈深度（便于单测与调试） */
export function getBackOverlayDepth(): number {
  return overlayStack.length;
}

/** 获取当前拦截栈全部 id（按 priority DESC, pushedAt DESC 排序） */
export function getBackOverlayIds(): string[] {
  return [...overlayStack].sort(compareEntriesDesc).map((item) => item.id);
}

/**
 * Vue 组合式封装：监听开关状态自动注册/注销返回键拦截项，
 * 并在组件卸载（onBeforeUnmount + onUnmounted）时兜底回收，保证零泄漏。
 */
export function useBackOverlay(
  isOpen: Ref<boolean> | (() => boolean),
  onClose: () => void,
  options: UseBackOverlayOptions
): void {
  const cleanId = String(options.id ?? '').trim();
  if (!cleanId) return;

  const stopWatch = watch(
    isOpen,
    (open) => {
      if (open) {
        registerBackOverlay({
          id: cleanId,
          priority: options.priority,
          scope: options.scope ?? 'page',
          onBack: () => {
            onClose();
            return true;
          }
        });
      } else {
        unregisterBackOverlay(cleanId);
      }
    },
    { immediate: true }
  );

  const cleanup = () => {
    stopWatch();
    unregisterBackOverlay(cleanId);
  };

  if (getCurrentInstance()) {
    onBeforeUnmount(cleanup);
    onUnmounted(cleanup);
  }
}

/** 兼容旧版调用：告诉原生当前是否停在 AI 二级对话页 */
export function setChatActive(active: boolean): void {
  if (!Capacitor.isNativePlatform()) return;
  try {
    void BackNav.setChat({ active: Boolean(active) }).catch(() => {
      // 原生桥没就绪时忽略
    });
  } catch {
    // 忽略异常
  }
}

/**
 * 兼容旧版调用：注册系统返回键监听（模块级单一原生监听分发，优先让位给拦截栈）。
 * 返回幂等注销函数。
 */
export function onSystemBack(handler: () => void): () => void {
  ensureBridgeListeners();
  ensureRouteWatcher();
  legacyHandlers.add(handler);
  let removed = false;
  return () => {
    if (removed) return;
    removed = true;
    legacyHandlers.delete(handler);
  };
}

/** 兼容别名：同 onSystemBack */
export const onNativeBack = onSystemBack;
