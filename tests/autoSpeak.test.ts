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

describe('useContentBounce lightweight container bounce', () => {
  function createMockStyle() {
    const props = new Map<string, string>();
    return {
      get transform() {
        return props.get('transform') || '';
      },
      set transform(v: string) {
        props.set('transform', v);
      },
      get transition() {
        return props.get('transition') || '';
      },
      set transition(v: string) {
        props.set('transition', v);
      },
      get willChange() {
        return props.get('will-change') || '';
      },
      set willChange(v: string) {
        props.set('will-change', v);
      },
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
    parentElement?: any;
  }) {
    const listeners = new Map<string, Array<(e: any) => void>>();
    const style = createMockStyle();
    const el: any = {
      nodeType: 1,
      tagName: opts.tagName || 'DIV',
      className: opts.className || '',
      scrollTop: opts.scrollTop ?? 0,
      scrollHeight: opts.scrollHeight ?? 600,
      clientHeight: opts.clientHeight ?? 600,
      overflowY: opts.overflowY ?? 'visible',
      parentElement: opts.parentElement ?? null,
      style,
      getBoundingClientRect: () => ({ width: 390, height: 600, left: 0, top: 0 }),
      closest: (selector: string) => {
        if (selector.includes('.page-content') && el.className.includes('page-content')) return el;
        return el.parentElement?.closest ? el.parentElement.closest(selector) : null;
      },
      addEventListener: (type: string, fn: (e: any) => void) => {
        const list = listeners.get(type) || [];
        list.push(fn);
        listeners.set(type, list);
      },
      removeEventListener: (type: string, fn: (e: any) => void) => {
        const list = listeners.get(type) || [];
        listeners.set(type, list.filter((item) => item !== fn));
      },
      dispatch: (type: string, event: any) => {
        for (const fn of listeners.get(type) || []) fn(event);
      }
    };
    return el;
  }

  it('uses sqrt * 4.4 damping capped at 64px', async () => {
    const { dampPull } = await import('@/composables/useContentBounce');
    expect(dampPull(0)).toBe(0);
    expect(dampPull(16)).toBeCloseTo(17.6, 2);
    expect(dampPull(-16)).toBeCloseTo(-17.6, 2);
    expect(dampPull(500)).toBe(64);
    expect(dampPull(-500)).toBe(-64);
  });

  it('clears legacy inline styles, installs passive-safe touch listeners idempotently, and respects exemptions', async () => {
    const originalWindow = (globalThis as any).window;
    const originalDoc = (globalThis as any).document;
    const addListener = vi.fn();
    const removeListener = vi.fn();
    const removeProperty = vi.fn();

    (globalThis as any).window = {};
    (globalThis as any).document = {
      documentElement: { classList: { contains: () => false }, scrollTop: 0, scrollHeight: 0, clientHeight: 800 },
      body: { scrollTop: 0, scrollHeight: 0 },
      addEventListener: addListener,
      removeEventListener: removeListener,
      querySelector: () => null,
      querySelectorAll: () => [{ style: { removeProperty } }],
      elementFromPoint: () => null
    };

    try {
      const { useContentBounce } = await import('@/composables/useContentBounce');
      useContentBounce();

      expect(removeProperty).toHaveBeenCalledWith('transition');
      expect(removeProperty).toHaveBeenCalledWith('will-change');
      expect(removeProperty).toHaveBeenCalledWith('transform');

      const registeredEvents = addListener.mock.calls.map((call) => call[0]);
      expect(registeredEvents).toEqual(['touchstart', 'touchmove', 'touchend', 'touchcancel']);
      expect(registeredEvents).not.toContain('scroll');
      expect(addListener.mock.calls[0][2]).toEqual({ passive: true });
      expect(addListener.mock.calls[1][2]).toEqual({ passive: false });
      expect((globalThis as any).window.__bounce?.mode).toBe('idle');

      // Re-invoking cleans up previous listeners before re-attaching (idempotent)
      useContentBounce();
      const removedEvents = removeListener.mock.calls.map((call) => call[0]);
      expect(removedEvents).toEqual(['touchstart', 'touchmove', 'touchend', 'touchcancel']);

      // Exempted targets (e.g. starmap viewport / floating orbs) never trigger pull styles
      const touchStartHandler = addListener.mock.calls[4][1];
      const touchMoveHandler = addListener.mock.calls[5][1];
      const exemptTarget = {
        nodeType: 1,
        closest: (sel: string) => (sel.includes('.starmap-viewport') ? exemptTarget : null)
      };
      const preventDefault = vi.fn();
      touchStartHandler({ touches: [{ clientX: 120, clientY: 200 }], target: exemptTarget });
      touchMoveHandler({
        touches: [{ clientX: 120, clientY: 260 }],
        cancelable: true,
        preventDefault
      });
      expect(preventDefault).not.toHaveBeenCalled();
      expect((globalThis as any).window.__bounce?.mode).toBe('idle');
    } finally {
      (globalThis as any).window = originalWindow;
      (globalThis as any).document = originalDoc;
    }
  });

  it('detects uni-page-body as scroll host, supports top/bottom bounce, rebounds and clears inline styles', async () => {
    const originalWindow = (globalThis as any).window;
    const originalDoc = (globalThis as any).document;
    const docListeners = new Map<string, (e: any) => void>();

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
      clientHeight: 1600,
      overflowY: 'visible',
      parentElement: uniPageBody
    });

    (globalThis as any).window = {
      scrollY: 0,
      innerHeight: 800,
      setTimeout: globalThis.setTimeout.bind(globalThis),
      clearTimeout: globalThis.clearTimeout.bind(globalThis),
      getComputedStyle: (el: any) => ({ overflowY: el?.overflowY || 'visible' })
    };
    (globalThis as any).document = {
      documentElement: { classList: { contains: () => false }, scrollTop: 0, scrollHeight: 800, clientHeight: 800 },
      body: { scrollTop: 0, scrollHeight: 800, clientHeight: 800 },
      addEventListener: (type: string, fn: (e: any) => void) => docListeners.set(type, fn),
      removeEventListener: (type: string) => docListeners.delete(type),
      querySelector: (sel: string) => (sel === '.tab-panel.is-on .page-content' ? content : null),
      querySelectorAll: (sel: string) => {
        if (sel === 'uni-page-body') return [uniPageBody];
        if (sel === '.page-content, .page' || sel === '.page-content') return [content];
        return [];
      },
      elementFromPoint: () => content
    };

    try {
      const { useContentBounce, readBestScrollState } = await import('@/composables/useContentBounce');
      useContentBounce();

      expect(readBestScrollState(null)).toEqual({
        scrollTop: 0,
        maxScroll: 800,
        host: 'uni-page-body'
      });

      const preventDefault = vi.fn();
      // Top pull down
      docListeners.get('touchstart')!({ touches: [{ clientX: 120, clientY: 200 }], target: content });
      docListeners.get('touchmove')!({
        touches: [{ clientX: 122, clientY: 240 }],
        cancelable: true,
        preventDefault
      });
      expect(preventDefault).toHaveBeenCalledTimes(1);
      expect((globalThis as any).window.__bounce?.edge).toBe('top');
      expect((globalThis as any).window.__bounce?.host).toBe('uni-page-body');
      expect((globalThis as any).window.__bounce?.offset).toBeGreaterThan(0);
      expect(content.style.transform).toContain('translate3d(0,');

      // Release -> spring rebound -> transitionend clears inline styles
      docListeners.get('touchend')!({});
      expect((globalThis as any).window.__bounce?.mode).toBe('rebound');
      expect(content.style.transition).toBe('transform 340ms cubic-bezier(.22, 1.12, .34, 1)');
      expect(content.style.transform).toBe('translate3d(0, 0, 0)');
      content.dispatch('transitionend', { target: content, propertyName: 'transform' });
      expect((globalThis as any).window.__bounce?.mode).toBe('idle');
      expect(content.style.removeProperty).toHaveBeenCalledWith('transform');
      expect(content.style.removeProperty).toHaveBeenCalledWith('transition');
      expect(content.style.removeProperty).toHaveBeenCalledWith('will-change');

      // Bottom pull up when uni-page-body reaches maxScroll (800)
      uniPageBody.scrollTop = 800;
      docListeners.get('touchstart')!({ touches: [{ clientX: 120, clientY: 500 }], target: content });
      docListeners.get('touchmove')!({
        touches: [{ clientX: 120, clientY: 450 }],
        cancelable: true,
        preventDefault
      });
      expect((globalThis as any).window.__bounce?.edge).toBe('bottom');
      expect((globalThis as any).window.__bounce?.offset).toBeLessThan(0);
      docListeners.get('touchend')!({});
      content.dispatch('transitionend', { target: content, propertyName: 'transform' });

      // Horizontal swipe yields immediately and never triggers bounce
      uniPageBody.scrollTop = 0;
      const beforeCalls = preventDefault.mock.calls.length;
      docListeners.get('touchstart')!({ touches: [{ clientX: 100, clientY: 300 }], target: content });
      docListeners.get('touchmove')!({
        touches: [{ clientX: 150, clientY: 305 }],
        cancelable: true,
        preventDefault
      });
      expect(preventDefault.mock.calls.length).toBe(beforeCalls);
      expect((globalThis as any).window.__bounce?.mode).toBe('idle');

      // Short page (maxScroll === 0): top pull works, bottom pull does not
      uniPageBody.scrollHeight = 800;
      uniPageBody.scrollTop = 0;
      docListeners.get('touchstart')!({ touches: [{ clientX: 120, clientY: 200 }], target: content });
      docListeners.get('touchmove')!({
        touches: [{ clientX: 120, clientY: 230 }],
        cancelable: true,
        preventDefault
      });
      expect((globalThis as any).window.__bounce?.edge).toBe('top');
      docListeners.get('touchend')!({});
      content.dispatch('transitionend', { target: content, propertyName: 'transform' });

      const beforeShortBottom = preventDefault.mock.calls.length;
      docListeners.get('touchstart')!({ touches: [{ clientX: 120, clientY: 400 }], target: content });
      docListeners.get('touchmove')!({
        touches: [{ clientX: 120, clientY: 350 }],
        cancelable: true,
        preventDefault
      });
      expect(preventDefault.mock.calls.length).toBe(beforeShortBottom);
      expect((globalThis as any).window.__bounce?.mode).toBe('idle');
    } finally {
      (globalThis as any).window = originalWindow;
      (globalThis as any).document = originalDoc;
    }
  });

  it('yields to nested inner scroller when inner still has room, and bounces at inner edge', async () => {
    const originalWindow = (globalThis as any).window;
    const originalDoc = (globalThis as any).document;
    const docListeners = new Map<string, (e: any) => void>();

    const content = createElement({
      className: 'page-content',
      scrollHeight: 800,
      clientHeight: 800,
      overflowY: 'visible'
    });
    const inner = createElement({
      className: 'inner-card',
      scrollTop: 120,
      scrollHeight: 600,
      clientHeight: 200,
      overflowY: 'auto',
      parentElement: content
    });

    (globalThis as any).window = {
      scrollY: 0,
      innerHeight: 800,
      setTimeout: globalThis.setTimeout.bind(globalThis),
      clearTimeout: globalThis.clearTimeout.bind(globalThis),
      getComputedStyle: (el: any) => ({ overflowY: el?.overflowY || 'visible' })
    };
    (globalThis as any).document = {
      documentElement: { classList: { contains: () => false }, scrollTop: 0, scrollHeight: 800, clientHeight: 800 },
      body: { scrollTop: 0, scrollHeight: 800, clientHeight: 800 },
      addEventListener: (type: string, fn: (e: any) => void) => docListeners.set(type, fn),
      removeEventListener: (type: string) => docListeners.delete(type),
      querySelector: (sel: string) => (sel === '.tab-panel.is-on .page-content' ? content : null),
      querySelectorAll: (sel: string) => (sel.includes('.page-content') ? [content] : []),
      elementFromPoint: () => inner
    };

    try {
      const { useContentBounce } = await import('@/composables/useContentBounce');
      useContentBounce();

      const preventDefault = vi.fn();
      // Inner not at top -> pulling down yields to inner scroll
      docListeners.get('touchstart')!({ touches: [{ clientX: 120, clientY: 200 }], target: inner });
      docListeners.get('touchmove')!({
        touches: [{ clientX: 120, clientY: 240 }],
        cancelable: true,
        preventDefault
      });
      expect(preventDefault).not.toHaveBeenCalled();
      expect((globalThis as any).window.__bounce?.mode).toBe('idle');

      // Inner at top -> pulling down bounces outer container
      inner.scrollTop = 0;
      docListeners.get('touchstart')!({ touches: [{ clientX: 120, clientY: 200 }], target: inner });
      docListeners.get('touchmove')!({
        touches: [{ clientX: 120, clientY: 240 }],
        cancelable: true,
        preventDefault
      });
      expect(preventDefault).toHaveBeenCalledTimes(1);
      expect((globalThis as any).window.__bounce?.edge).toBe('top');
    } finally {
      (globalThis as any).window = originalWindow;
      (globalThis as any).document = originalDoc;
    }
  });
});
