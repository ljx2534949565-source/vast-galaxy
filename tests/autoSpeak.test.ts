import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const nativeSpeakMock = vi.fn();
const nativeStopMock = vi.fn();
let isNative = false;

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => isNative
  },
  registerPlugin: () => ({
    speak: (...args: any[]) => nativeSpeakMock(...args),
    stop: (...args: any[]) => nativeStopMock(...args)
  })
}));

class FakeSpeechSynthesisUtterance {
  text: string;
  lang = '';
  rate = 1;
  voice: any = null;
  onend: (() => void) | null = null;
  onerror: ((event: any) => void) | null = null;

  constructor(text: string) {
    this.text = text;
  }
}

describe('autoSpeak decision helpers', () => {
  it('allows autoSpeak only when enabled, non-empty word, and not zh2en', async () => {
    const { shouldAutoSpeak, resolveAutoSpeakAction } = await import('@/composables/useTTS');

    expect(shouldAutoSpeak({ autoSpeak: true, word: 'abandon', direction: 'en2zh' })).toBe(true);
    expect(shouldAutoSpeak({ autoSpeak: false, word: 'abandon', direction: 'en2zh' })).toBe(false);
    expect(shouldAutoSpeak({ autoSpeak: true, word: 'abandon', direction: 'zh2en' })).toBe(false);
    expect(shouldAutoSpeak({ autoSpeak: true, word: '   ', direction: 'en2zh' })).toBe(false);
    expect(shouldAutoSpeak({ autoSpeak: true, word: null, direction: 'en2zh' })).toBe(false);

    expect(resolveAutoSpeakAction({ autoSpeak: true, word: '  adapt  ', direction: 'en2zh' })).toEqual({
      type: 'speak',
      word: 'adapt'
    });
    expect(resolveAutoSpeakAction({ autoSpeak: true, word: 'adapt', direction: 'zh2en' })).toEqual({
      type: 'stop'
    });
    expect(resolveAutoSpeakAction({ autoSpeak: false, word: 'adapt', direction: 'zh2en' })).toEqual({
      type: 'stop'
    });
    expect(resolveAutoSpeakAction({ autoSpeak: true, word: '', direction: 'en2zh' })).toEqual({
      type: 'stop'
    });
    expect(resolveAutoSpeakAction({ autoSpeak: false, word: 'adapt', direction: 'en2zh' })).toEqual({
      type: 'noop'
    });
  });

  it('wires first-question, next-question, and anti-spoiler autoSpeak across study.vue and quiz.vue', () => {
    const studySource = readFileSync(resolve('src/pages/study/study.vue'), 'utf8');
    const quizSource = readFileSync(resolve('src/pages/quiz/quiz.vue'), 'utf8');
    const javaSource = readFileSync(
      resolve('android/app/src/main/java/com/kaoyan/memory/OfflineTTSPlugin.java'),
      'utf8'
    );

    // study.vue covers all 7 modes via buildQueue -> setupOptions -> syncAutoSpeakForCurrent
    for (const mode of ['new', 'review', 'mistakes', 'nemesis', 'confusables', 'rare', 'emergency']) {
      expect(studySource).toContain(`'${mode}'`);
    }
    expect(studySource).toMatch(/setupOptions\(\);\s*\n\s*syncAutoSpeakForCurrent\(\);/g);
    expect((studySource.match(/syncAutoSpeakForCurrent\(\);/g) || []).length).toBeGreaterThanOrEqual(3);
    expect(studySource).toContain("speak(action.word, { silent: true, lang: 'en' })");
    expect(studySource).toContain('clearAutoSpeakTimer()');
    expect(studySource).toContain("activeDirection.value === 'zh2en'");
    expect(studySource).toContain('isGenuineConfusable(word.word, option.word)');

    // quiz.vue covers startQuiz (including emergency) and nextQuestion
    expect(quizSource).toMatch(/setupQuestion\(\);\s*\n\s*syncAutoSpeakForCurrent\(\);/g);
    expect((quizSource.match(/syncAutoSpeakForCurrent\(\);/g) || []).length).toBeGreaterThanOrEqual(3);
    expect(quizSource).toContain("speak(action.word, { silent: true, lang: 'en' })");
    expect(quizSource).toContain('clearAutoSpeakTimer()');
    expect(quizSource).toContain('playQuestionWord');
    expect(quizSource).toContain('isGenuineConfusable(current.word.word, pickedWord.word)');

    // OfflineTTSPlugin.java skips fragile playSilentUtterance+QUEUE_ADD for short words/skipWarmup,
    // configures media speech AudioAttributes + STREAM_MUSIC, and resets engine on ERROR.
    expect(javaSource).toContain('SHORT_DIRECT_FLUSH_MAX_LEN');
    expect(javaSource).toContain('skipWarmup');
    expect(javaSource).toContain('AudioAttributes.USAGE_MEDIA');
    expect(javaSource).toContain('AudioAttributes.CONTENT_TYPE_SPEECH');
    expect(javaSource).toContain('AudioManager.STREAM_MUSIC');
    expect(javaSource).toContain('initFailed = true;');
  });

  it('handles full question-switch sequence (first -> autoNext -> manual -> zh2en -> random)', async () => {
    const { resolveAutoSpeakAction } = await import('@/composables/useTTS');
    const sequence = [
      // 首题 en2zh -> 朗读
      { autoSpeak: true, word: 'abandon', direction: 'en2zh' as const, expected: { type: 'speak', word: 'abandon' } },
      // 答对 autoNext 切第 2 题 en2zh -> 朗读
      { autoSpeak: true, word: 'benevolent', direction: 'en2zh' as const, expected: { type: 'speak', word: 'benevolent' } },
      // 手动切第 3 题 en2zh -> 朗读
      { autoSpeak: true, word: 'candid', direction: 'en2zh' as const, expected: { type: 'speak', word: 'candid' } },
      // 切到中→英 -> 立即 stop 防剧透
      { autoSpeak: true, word: 'dilemma', direction: 'zh2en' as const, expected: { type: 'stop' } },
      // random 模式掷出 en2zh -> 朗读
      { autoSpeak: true, word: 'elaborate', direction: 'en2zh' as const, expected: { type: 'speak', word: 'elaborate' } },
      // 关掉开关且在 en2zh -> noop
      { autoSpeak: false, word: 'fragile', direction: 'en2zh' as const, expected: { type: 'noop' } },
      // 结算无当前题 -> stop
      { autoSpeak: true, word: undefined, direction: 'en2zh' as const, expected: { type: 'stop' } }
    ];

    for (const step of sequence) {
      expect(resolveAutoSpeakAction(step)).toEqual(step.expected);
    }
  });
});

describe('useTTS H5 & Native race protection', () => {
  const originalWindow = (globalThis as any).window;
  const originalUtterance = (globalThis as any).SpeechSynthesisUtterance;
  const originalUni = (globalThis as any).uni;
  const toastMock = vi.fn();

  let spoken: FakeSpeechSynthesisUtterance[];
  let cancelCount: number;
  let resumeCount: number;
  let synthState: {
    speaking: boolean;
    pending: boolean;
    paused: boolean;
    cancel: () => void;
    speak: (u: FakeSpeechSynthesisUtterance) => void;
    resume: () => void;
    getVoices: () => Array<{ lang: string }>;
  };

  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
    isNative = false;
    spoken = [];
    cancelCount = 0;
    resumeCount = 0;
    nativeSpeakMock.mockReset();
    nativeStopMock.mockReset();
    toastMock.mockReset();

    synthState = {
      speaking: false,
      pending: false,
      paused: false,
      cancel: () => {
        cancelCount += 1;
        synthState.speaking = false;
        synthState.pending = false;
      },
      speak: (u: FakeSpeechSynthesisUtterance) => {
        spoken.push(u);
        synthState.speaking = true;
      },
      resume: () => {
        resumeCount += 1;
        synthState.paused = false;
      },
      getVoices: () => [{ lang: 'en-US' }, { lang: 'zh-CN' }]
    };

    (globalThis as any).window = { speechSynthesis: synthState };
    (globalThis as any).SpeechSynthesisUtterance = FakeSpeechSynthesisUtterance;
    (globalThis as any).uni = {
      showToast: toastMock,
      showModal: vi.fn()
    };
  });

  afterEach(() => {
    vi.useRealTimers();
    (globalThis as any).window = originalWindow;
    (globalThis as any).SpeechSynthesisUtterance = originalUtterance;
    (globalThis as any).uni = originalUni;
  });

  it('speaks immediately on idle H5 queue without unnecessary cancel()', async () => {
    const { useTTS } = await import('@/composables/useTTS');
    const tts = useTTS();

    await tts.speak('alpha', { silent: true, lang: 'en' });

    expect(cancelCount).toBe(0);
    expect(spoken.map((u) => u.text)).toEqual(['alpha']);
    expect(spoken[0].lang).toBe('en-US');
  });

  it('yields after cancel() and drops stale words during rapid switching', async () => {
    const { useTTS } = await import('@/composables/useTTS');
    const tts = useTTS();

    await tts.speak('first', { silent: true, lang: 'en' });
    expect(spoken.map((u) => u.text)).toEqual(['first']);

    // Queue is now active; rapidly switch second -> third
    const p2 = tts.speak('second', { silent: true, lang: 'en' });
    const p3 = tts.speak('third', { silent: true, lang: 'en' });

    // Only cancel fired synchronously; new utterance waits briefly to avoid Chromium swallow bug
    expect(cancelCount).toBe(1);
    expect(spoken.map((u) => u.text)).toEqual(['first']);

    await vi.advanceTimersByTimeAsync(70);
    await Promise.all([p2, p3]);

    // Stale 'second' was evicted by speakSeq; only 'third' is spoken
    expect(spoken.map((u) => u.text)).toEqual(['first', 'third']);
  });

  it('resumes paused speechSynthesis and cancels pending speech on stop()', async () => {
    const { useTTS } = await import('@/composables/useTTS');
    const tts = useTTS();

    synthState.paused = true;
    await tts.speak('resume-me', { silent: true, lang: 'en' });
    expect(resumeCount).toBe(1);
    expect(spoken.map((u) => u.text)).toEqual(['resume-me']);

    const pNext = tts.speak('cancelled-word', { silent: true, lang: 'en' });
    tts.stop();
    await vi.advanceTimersByTimeAsync(80);
    await pNext;

    expect(spoken.map((u) => u.text)).toEqual(['resume-me']);
  });

  it('ignores stale native errors superseded by newer speak()', async () => {
    isNative = true;
    let rejectFirst!: (err: Error) => void;
    nativeSpeakMock
      .mockImplementationOnce(() => new Promise((_, reject) => { rejectFirst = reject; }))
      .mockImplementationOnce(() => Promise.resolve({}));

    const { useTTS } = await import('@/composables/useTTS');
    const tts = useTTS();

    const p1 = tts.speak('old-word', { lang: 'en' });
    const p2 = tts.speak('new-word', { lang: 'en' });

    expect(nativeStopMock).not.toHaveBeenCalled();
    expect(nativeSpeakMock).toHaveBeenNthCalledWith(1, { text: 'old-word', lang: 'en' });
    expect(nativeSpeakMock).toHaveBeenNthCalledWith(2, { text: 'new-word', lang: 'en' });

    rejectFirst(new Error('old failure'));
    await expect(p1).resolves.toBeUndefined();
    await expect(p2).resolves.toBeUndefined();
    expect(toastMock).not.toHaveBeenCalled();
  });

  it('forwards optional skipWarmup to OfflineTTS.speak without polluting default args', async () => {
    isNative = true;
    nativeSpeakMock.mockResolvedValue({});
    const { useTTS } = await import('@/composables/useTTS');
    const tts = useTTS();

    await tts.speak('concise', { silent: true, lang: 'en', skipWarmup: true });
    expect(nativeSpeakMock).toHaveBeenCalledWith({
      text: 'concise',
      lang: 'en',
      skipWarmup: true
    });
  });
});

describe('useContentBounce modern asymptotic bounce engine', () => {
  function createMockStyle() {
    const props = new Map<string, string>();
    return {
      get transform() {
        return props.get('transform') || '';
      },
      get transition() {
        return props.get('transition') || '';
      },
      get willChange() {
        return props.get('will-change') || '';
      },
      setProperty: vi.fn((key: string, val: string) => {
        if (val === '') props.delete(key);
        else props.set(key, val);
      }),
      removeProperty: vi.fn((key: string) => {
        props.delete(key);
      }),
      snapshot: () => Object.fromEntries(props.entries())
    };
  }

  function createElement(opts: {
    className?: string;
    tagName?: string;
    scrollTop?: number;
    scrollHeight?: number;
    clientHeight?: number;
    overflowY?: string;
    top?: number;
    parentElement?: any;
  }) {
    const style = createMockStyle();
    const classes = new Set((opts.className || '').split(/\s+/).filter(Boolean));
    const el: any = {
      nodeType: 1,
      tagName: opts.tagName || 'DIV',
      className: opts.className || '',
      classList: { contains: (c: string) => classes.has(c) },
      scrollTop: opts.scrollTop ?? 0,
      scrollHeight: opts.scrollHeight ?? 600,
      clientHeight: opts.clientHeight ?? 600,
      overflowY: opts.overflowY ?? 'visible',
      parentElement: opts.parentElement ?? null,
      style,
      getClientRects: () => [{ width: 390, height: opts.clientHeight ?? 600 }],
      closest: (selector: string) => {
        const parts = selector.split(',').map((s) => s.trim());
        for (const p of parts) {
          if (p.startsWith('.') && classes.has(p.slice(1))) return el;
        }
        return el.parentElement?.closest ? el.parentElement.closest(selector) : null;
      }
    };
    return el;
  }

  it('uses smooth asymptotic hyperbolic damping capped within 64–84px', async () => {
    const { resistPull } = await import('@/composables/useContentBounce');
    expect(resistPull(0)).toBe(0);
    expect(resistPull(-20)).toBe(0);
    const p100 = resistPull(100);
    const p500 = resistPull(500);
    expect(p100).toBeGreaterThan(20);
    expect(p500).toBeGreaterThan(p100);
    expect(p500).toBeLessThanOrEqual(84);
  });

  it('installs listeners idempotently, clears stale styles, and exempts orbs/modals/horizontal-scroll/turning', async () => {
    const originalWindow = (globalThis as any).window;
    const originalDoc = (globalThis as any).document;
    const addListener = vi.fn();
    const removeListener = vi.fn();
    const winAdd = vi.fn();
    const winRemove = vi.fn();
    const removeProperty = vi.fn();

    let isTurning = false;
    (globalThis as any).window = {
      innerHeight: 800,
      scrollY: 0,
      addEventListener: winAdd,
      removeEventListener: winRemove,
      setTimeout: globalThis.setTimeout.bind(globalThis),
      clearTimeout: globalThis.clearTimeout.bind(globalThis)
    };
    (globalThis as any).document = {
      documentElement: { classList: { contains: () => false }, scrollTop: 0, scrollHeight: 1600, clientHeight: 800 },
      body: { scrollTop: 0, scrollHeight: 1600, clientHeight: 800 },
      addEventListener: addListener,
      removeEventListener: removeListener,
      querySelector: (sel: string) => (sel.includes('.page.is-turning') && isTurning ? {} : null),
      querySelectorAll: () => [{ style: { removeProperty } }],
      elementFromPoint: () => null
    };

    try {
      const { useContentBounce } = await import('@/composables/useContentBounce');
      const dispose1 = useContentBounce();

      expect(removeProperty).toHaveBeenCalledWith('transition');
      expect(removeProperty).toHaveBeenCalledWith('will-change');
      expect(removeProperty).toHaveBeenCalledWith('transform');

      const registeredEvents = addListener.mock.calls.map((call) => call[0]);
      expect(registeredEvents).toEqual([
        'touchstart',
        'touchmove',
        'touchend',
        'touchcancel',
        'scroll',
        'visibilitychange'
      ]);
      expect(addListener.mock.calls[0][2]).toEqual({ passive: true, capture: true });
      expect(addListener.mock.calls[1][2]).toEqual({ passive: false, capture: true });
      expect(addListener.mock.calls[2][2]).toEqual({ passive: true, capture: true });
      expect(addListener.mock.calls[4][2]).toEqual({ passive: true, capture: true });
      expect((globalThis as any).window.__bounce?.mode).toBe('none');

      // Re-invoking cleans up previous listeners before re-attaching (idempotent)
      const dispose2 = useContentBounce();
      const removedEvents = removeListener.mock.calls.map((call) => call[0]);
      expect(removedEvents).toEqual([
        'touchstart',
        'touchmove',
        'touchend',
        'touchcancel',
        'scroll',
        'visibilitychange'
      ]);

      const touchStartHandler = addListener.mock.calls[6][1];
      const touchMoveHandler = addListener.mock.calls[7][1];

      // Exempted targets (starmap, AI orb, horizontal scroll bar, exam lore modal) never preventDefault
      for (const exemptClass of ['.starmap-viewport', '.ai-agent-orb-root', '[data-horizontal-scroll]', '.exam-lore-mask']) {
        const exemptTarget = {
          nodeType: 1,
          closest: (sel: string) => (sel.includes(exemptClass) ? exemptTarget : null)
        };
        const preventDefault = vi.fn();
        touchStartHandler({ touches: [{ clientX: 120, clientY: 200 }], target: exemptTarget, timeStamp: 10 });
        touchMoveHandler({ touches: [{ clientX: 120, clientY: 260 }], cancelable: true, preventDefault, timeStamp: 26 });
        expect(preventDefault).not.toHaveBeenCalled();
      }

      // When .page.is-turning is active, bounce stays out of the way
      isTurning = true;
      const normalTarget = createElement({ className: 'page-content', scrollHeight: 1600, clientHeight: 800 });
      const preventDefaultTurn = vi.fn();
      touchStartHandler({ touches: [{ clientX: 120, clientY: 200 }], target: normalTarget, timeStamp: 30 });
      touchMoveHandler({ touches: [{ clientX: 120, clientY: 260 }], cancelable: true, preventDefault: preventDefaultTurn, timeStamp: 46 });
      expect(preventDefaultTurn).not.toHaveBeenCalled();

      dispose1();
      dispose2();
    } finally {
      (globalThis as any).window = originalWindow;
      (globalThis as any).document = originalDoc;
    }
  });

  it('pulls content on top edge, rebounds via rAF clearing styles completely, and yields to nested scrollers', async () => {
    const originalWindow = (globalThis as any).window;
    const originalDoc = (globalThis as any).document;
    const originalRaf = globalThis.requestAnimationFrame;
    const originalCancelRaf = globalThis.cancelAnimationFrame;

    const listeners: Array<{ type: string; fn: (e: any) => void }> = [];
    const rafQueue: Array<(ts: number) => void> = [];

    const uniPageBody = createElement({
      tagName: 'UNI-PAGE-BODY',
      scrollTop: 0,
      scrollHeight: 1600,
      clientHeight: 800,
      overflowY: 'auto'
    });
    const content = createElement({
      className: 'page-content',
      scrollHeight: 1600,
      clientHeight: 800,
      overflowY: 'visible',
      parentElement: uniPageBody
    });
    const inner = createElement({
      className: 'inner-list',
      scrollTop: 80,
      scrollHeight: 600,
      clientHeight: 200,
      overflowY: 'auto',
      parentElement: content
    });

    let now = 1000;
    globalThis.requestAnimationFrame = ((cb: FrameRequestCallback) => {
      rafQueue.push((ts: number) => cb(ts));
      return rafQueue.length;
    }) as any;
    globalThis.cancelAnimationFrame = vi.fn();

    (globalThis as any).window = {
      scrollY: 0,
      innerHeight: 800,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      getComputedStyle: (el: any) => ({ overflowY: el?.overflowY || 'visible' })
    };
    (globalThis as any).document = {
      documentElement: { classList: { contains: () => false }, scrollTop: 0, scrollHeight: 800, clientHeight: 800 },
      body: { scrollTop: 0, scrollHeight: 800, clientHeight: 800 },
      addEventListener: (type: string, fn: (e: any) => void) => {
        listeners.push({ type, fn });
      },
      removeEventListener: (type: string, fn: (e: any) => void) => {
        const idx = listeners.findIndex((l) => l.type === type && l.fn === fn);
        if (idx >= 0) listeners.splice(idx, 1);
      },
      querySelector: (sel: string) => {
        if (sel === 'uni-page-body') return uniPageBody;
        return null;
      },
      querySelectorAll: (sel: string) => {
        if (sel.includes('.page-content')) return [content];
        return [];
      },
      elementFromPoint: () => content
    };

    const fire = (type: string, event: any) => {
      for (const l of [...listeners]) {
        if (l.type === type) l.fn(event);
      }
    };
    const flushRaf = (stepMs = 16) => {
      let guard = 0;
      while (rafQueue.length && guard < 40) {
        now += stepMs;
        rafQueue.shift()!(now);
        guard++;
      }
    };

    try {
      const { useContentBounce } = await import('@/composables/useContentBounce');
      const dispose = useContentBounce();

      // Nested vertical scroller with remaining scroll room yields immediately
      const preventInner = vi.fn();
      fire('touchstart', { touches: [{ clientX: 120, clientY: 200 }], target: inner, timeStamp: 10 });
      fire('touchmove', { touches: [{ clientX: 120, clientY: 250 }], cancelable: true, preventDefault: preventInner, timeStamp: 26 });
      flushRaf();
      expect(preventInner).not.toHaveBeenCalled();

      // Top edge pull on main page content engages asymptotic pull + GPU translate3d
      const preventTop = vi.fn();
      fire('touchstart', { touches: [{ clientX: 120, clientY: 200 }], target: content, timeStamp: 100 });
      fire('touchmove', { touches: [{ clientX: 120, clientY: 220 }], cancelable: true, preventDefault: preventTop, timeStamp: 116 });
      flushRaf();
      fire('touchmove', { touches: [{ clientX: 120, clientY: 280 }], cancelable: true, preventDefault: preventTop, timeStamp: 132 });
      flushRaf();
      expect(preventTop).toHaveBeenCalled();
      expect((globalThis as any).window.__bounce?.edge).toBe('top');
      expect((globalThis as any).window.__bounce?.offset).toBeGreaterThan(0);
      expect(content.style.transform).toContain('translate3d(0,');
      expect(content.style.willChange).toBe('transform');

      // Release rebounds via rAF and clears transform & will-change completely once settled
      fire('touchend', {});
      flushRaf(120);
      expect(content.style.transform).toBe('');
      expect(content.style.transition).toBe('');
      expect(content.style.willChange).toBe('');
      expect((globalThis as any).window.__bounce?.mode).toBe('none');
      dispose();
    } finally {
      globalThis.requestAnimationFrame = originalRaf;
      globalThis.cancelAnimationFrame = originalCancelRaf;
      (globalThis as any).window = originalWindow;
      (globalThis as any).document = originalDoc;
    }
  });
});
