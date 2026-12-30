import { afterEach, describe, expect, it, vi } from 'vitest';
import { useChatScroll } from '@/composables/useChatScroll';
import {
  buildReceiptWordUrl,
  formatDisplayContent,
  formatSessionTime,
  formatSourceHost,
  isReceiptClickable,
  resolveReceiptWordTarget,
  stripMarkdownForSpeech
} from '@/utils/chatHelpers';
import type { AiChatReceiptItem } from '@/stores/aiRuntime';

describe('useChatScroll shared streaming scroll state machine', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('immediately locks autoFollow=false when user drags upward during streaming (zero jitter)', async () => {
    let dist = 0;
    const scrollCalls: boolean[] = [];
    const scroller = useChatScroll({
      isActive: () => true,
      getDistanceFromBottom: () => dist,
      scrollHostToBottom: (smooth) => { scrollCalls.push(smooth); }
    });

    expect(scroller.autoFollow.value).toBe(true);
    scroller.onTouchStart({ touches: [{ clientY: 300 }] });
    // 手指向下拉画面 (dy > 4) = 向上翻看历史消息
    scroller.onTouchMove({ touches: [{ clientY: 308 }] });

    expect(scroller.autoFollow.value).toBe(false);
    expect(scroller.isDraggingUp()).toBe(true);

    // 流式输出继续到来，scrollToEnd(false) 绝不能把用户拽回底部
    await scroller.scrollToEnd(false);
    expect(scrollCalls).toHaveLength(0);

    // 即使距离还小于 24px，拖动期间也不能自动回吸
    dist = 10;
    scroller.updateFromScroll();
    expect(scroller.autoFollow.value).toBe(false);

    scroller.onTouchEnd();
    expect(scroller.isDraggingUp()).toBe(false);
  });

  it('detaches on wheel up and re-attaches when scrolled back near bottom', () => {
    let dist = 120;
    const scroller = useChatScroll({
      isActive: () => true,
      getDistanceFromBottom: () => dist,
      scrollHostToBottom: () => undefined
    });

    scroller.onWheel({ deltaY: -40 });
    expect(scroller.autoFollow.value).toBe(false);

    scroller.onWheel({ deltaY: 40 });
    scroller.updateFromScroll();
    expect(scroller.autoFollow.value).toBe(false);

    dist = 16;
    scroller.updateFromScroll();
    expect(scroller.autoFollow.value).toBe(true);
  });

  it('smoothly scrolls on tap bottom, debounces double taps, and holds smoothLock window', () => {
    let now = 1000;
    let dist = 300;
    const scrollCalls: boolean[] = [];
    const scroller = useChatScroll({
      isActive: () => true,
      getDistanceFromBottom: () => dist,
      scrollHostToBottom: (smooth) => { scrollCalls.push(smooth); },
      now: () => now
    });

    scroller.autoFollow.value = false;
    scroller.onTapScrollBottom();
    expect(scroller.autoFollow.value).toBe(true);
    expect(scrollCalls).toEqual([true]);

    // 260ms 内防抖：忽略重复触发（例如 touchstart + click）
    now = 1120;
    scroller.onTapScrollBottom();
    expect(scrollCalls).toEqual([true]);

    // 450ms smoothLock 期间中间帧距离仍大于 48px，不误判回落
    now = 1300;
    scroller.updateFromScroll();
    expect(scroller.autoFollow.value).toBe(true);

    // smoothLock 过期后恢复正常判定
    now = 1500;
    scroller.updateFromScroll();
    expect(scroller.autoFollow.value).toBe(false);
  });

  it('blocks all scroll operations when inactive and guards collapsed ResizeObserver heights', async () => {
    let active = false;
    const scrollCalls: boolean[] = [];
    let observedCb: ((entries: Array<{ contentRect: { height: number } }>) => void) | null = null;

    class FakeResizeObserver {
      constructor(cb: (entries: Array<{ contentRect: { height: number } }>) => void) {
        observedCb = cb;
      }
      observe() {}
      disconnect() {
        observedCb = null;
      }
    }
    vi.stubGlobal('ResizeObserver', FakeResizeObserver);

    const scroller = useChatScroll({
      isActive: () => active,
      getDistanceFromBottom: () => 0,
      scrollHostToBottom: (smooth) => { scrollCalls.push(smooth); },
      requireHeightDelta: true
    });

    await scroller.scrollToEnd(true);
    expect(scrollCalls).toHaveLength(0);

    active = true;
    const fakeEl = {
      getBoundingClientRect: () => ({ height: 200 })
    } as unknown as HTMLElement;
    scroller.bindResizeObserver([fakeEl]);
    expect(observedCb).not.toBeNull();

    // 隐藏坍缩到 0 绝不滚底
    observedCb!([{ contentRect: { height: 0 } }]);
    expect(scrollCalls).toHaveLength(0);

    // 重新出现（prevHeight === 0）首次记录高度但不跳底
    observedCb!([{ contentRect: { height: 200 } }]);
    expect(scrollCalls).toHaveLength(0);

    // 真实流式增高才跟随滚底
    observedCb!([{ contentRect: { height: 260 } }]);
    expect(scrollCalls).toEqual([false]);

    scroller.disconnectResizeObserver();
    expect(observedCb).toBeNull();
  });
});

describe('chatHelpers shared receipt/source/format helpers', () => {
  it('resolves clickable word receipt targets and builds accurate URLs', () => {
    const customReceipt: AiChatReceiptItem = {
      id: 'rc_1',
      toolId: 'add_custom_word',
      group: 'write',
      ok: true,
      summary: '已加入扩展词「serendipity」',
      targetWord: 'serendipity'
    };
    expect(isReceiptClickable(customReceipt)).toBe(true);
    const customTarget = resolveReceiptWordTarget(customReceipt);
    expect(customTarget).toEqual({ word: 'serendipity', custom: true });
    expect(buildReceiptWordUrl(customTarget!)).toBe('/pages/words/words?tab=custom&word=serendipity');

    const coreReceipt: AiChatReceiptItem = {
      id: 'rc_2',
      toolId: 'favorite_word',
      group: 'write',
      ok: true,
      summary: '已收藏「abandon」'
    };
    const coreTarget = resolveReceiptWordTarget(coreReceipt);
    expect(coreTarget?.word.toLowerCase()).toBe('abandon');
    expect(coreTarget?.custom).toBe(false);
    expect(buildReceiptWordUrl(coreTarget!)).toContain('/pages/words/words?word=');

    expect(resolveReceiptWordTarget({ ...customReceipt, undone: true })).toBeNull();
    expect(resolveReceiptWordTarget({ ...customReceipt, ok: false })).toBeNull();
    expect(resolveReceiptWordTarget({ ...customReceipt, toolId: 'get_study_summary' })).toBeNull();
  });

  it('formats source hosts, session timestamps, and strips markdown/exam blocks cleanly', () => {
    expect(formatSourceHost('https://www.cambridge.org/dictionary')).toBe('cambridge.org');
    expect(formatSourceHost('not-a-url')).toBe('not-a-url');

    const baseNow = new Date(2026, 5, 15, 14, 30, 0).getTime();
    const sameDay = new Date(2026, 5, 15, 9, 5, 0).getTime();
    const prevDay = new Date(2026, 5, 14, 21, 8, 0).getTime();
    expect(formatSessionTime(sameDay, baseNow)).toBe('09:05');
    expect(formatSessionTime(prevDay, baseNow)).toBe('6/14 21:08');

    expect(stripMarkdownForSpeech('**Hello** [world](https://a.com)\n- `code`')).toBe('Hello world\ncode');
    expect(formatDisplayContent('正文内容')).toBe('正文内容');
  });
});
