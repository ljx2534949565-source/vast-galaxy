/**
 * 软键盘高度单一真源 → 全局 CSS 变量 + <html> 状态类。
 *
 * 背景：边到边（setDecorFitsSystemWindows(false) + adjustNothing）模式下，
 * SystemBarsPlugin 直接上报从屏幕物理底边到软键盘顶边的完整 CSS 像素高度（ime.bottom）。
 * - 原生平台：一旦收到 nativekeyboard 事件，严格信任原生上报值（不再与 visualViewport
 *   盲目 Math.max，彻底消除 visualViewport 滞留值把输入框锁死在半空的缺陷）；
 * - H5 / 未收到原生信号时：回退到 window.visualViewport 测量。
 * 另外暴露 getKeyboardHeight() 供组件查询，以及 window.__setKeyboardHeight(n) 供端到端测试模拟。
 */
import { Capacitor } from '@capacitor/core';

const VAR = '--keyboard-height';
const OPEN_CLASS = 'keyboard-open';
/** 只有聊天输入条（全屏 AI 面板或打开的悬浮球抽屉）可见时才锁窗，不误伤设置页/备份框 */
const CHAT_CLASS = 'keyboard-chat';
/** 全屏 AI 聊天输入条可见时的专属类：用于通顶无界滚动与外层绝对锁死，不误伤半屏悬浮球背后的首页 */
const FULL_AI_CLASS = 'keyboard-ai-full';
/** 小于这个高度多半是地址栏收放或手势条，不是键盘 */
const MIN_KEYBOARD = 80;

let installed = false;
let currentKeyboardHeight = 0;

function isElementVisible(el: Element | null): boolean {
  if (!el) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
}

/** 全屏 AI 聊天输入条是否可见 */
function fullAiComposerVisible(): boolean {
  if (typeof document === 'undefined') return false;
  return isElementVisible(document.querySelector('.ai-page .composer'));
}

/** 聊天输入条当前是否真的可见：识别全屏 .ai-page .composer 与打开的 .aao-drawer */
function chatComposerVisible(): boolean {
  if (typeof document === 'undefined') return false;
  if (fullAiComposerVisible()) return true;
  if (isElementVisible(document.querySelector('.aao-drawer.is-open'))) return true;
  return false;
}

/** 获取当前生效的软键盘高度（CSS px，未展开时为 0） */
export function getKeyboardHeight(): number {
  return currentKeyboardHeight;
}

export function useKeyboard(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;

  const isNative = Capacitor.isNativePlatform();
  let hasNativeSignal = false;
  let nativeHeight = 0;
  let viewportHeight = 0;
  let wasOpen = false;

  const render = () => {
    const rawHeight = hasNativeSignal ? nativeHeight : viewportHeight;
    const shown = rawHeight >= MIN_KEYBOARD ? rawHeight : 0;
    currentKeyboardHeight = shown;

    // 必须在挂 keyboard-chat 之前读：body 一变 fixed，window.scrollY 立刻被清成 0。
    const scrollBefore = window.scrollY;
    const root = document.documentElement;
    root.style.setProperty(VAR, `${shown}px`);
    const open = shown > 0;
    const isFullAi = open && fullAiComposerVisible();
    root.classList.toggle(OPEN_CLASS, open);
    root.classList.toggle(CHAT_CLASS, open && chatComposerVisible());
    root.classList.toggle(FULL_AI_CLASS, isFullAi);
    if (isFullAi) {
      // 全屏 AI 键盘态严禁根视口或 uni-page-body 产生任何纵向漂移
      if (window.scrollY !== 0) window.scrollTo(0, 0);
      const pageBody = document.querySelector<HTMLElement>('uni-page-body');
      if (pageBody && pageBody.scrollTop !== 0) pageBody.scrollTop = 0;
    }

    if (open !== wasOpen) {
      wasOpen = open;
      window.dispatchEvent(
        new CustomEvent('keyboardchange', {
          detail: {
            open,
            height: shown,
            chat: root.classList.contains(CHAT_CLASS),
            scrollBefore
          }
        })
      );
    }
  };

  // 通道一：原生 IME inset（单一真源）
  window.addEventListener('nativekeyboard', (event) => {
    const detail = (event as CustomEvent<{ height?: number }>).detail;
    hasNativeSignal = true;
    nativeHeight = Math.max(0, Math.round(Number(detail?.height) || 0));
    render();
  });

  // 通道二：visualViewport（仅在非原生或尚未收到原生信号时回退）
  const measure = () => {
    const vv = window.visualViewport;
    if (!vv) return;
    viewportHeight = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
    if (isNative && hasNativeSignal) return;
    render();
  };
  window.visualViewport?.addEventListener('resize', measure);
  window.visualViewport?.addEventListener('scroll', measure);
  window.addEventListener('resize', measure);

  // 端到端测试用的手动注入口：浏览器里没法真的弹键盘
  (window as unknown as { __setKeyboardHeight?: (px: number) => void }).__setKeyboardHeight = (px) => {
    hasNativeSignal = true;
    nativeHeight = Math.max(0, Math.round(Number(px) || 0));
    render();
  };

  render();
}
