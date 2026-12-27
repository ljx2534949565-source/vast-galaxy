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

    // study.vue covers all 7 modes via buildQueue -> setupOptions -> syncAutoSpeakForCurrent
    for (const mode of ['new', 'review', 'mistakes', 'nemesis', 'confusables', 'rare', 'emergency']) {
      expect(studySource).toContain(`'${mode}'`);
    }
    expect(studySource).toMatch(/setupOptions\(\);\s*\n\s*syncAutoSpeakForCurrent\(\);/g);
    expect((studySource.match(/syncAutoSpeakForCurrent\(\);/g) || []).length).toBeGreaterThanOrEqual(3);
    expect(studySource).toContain("speak(action.word, { silent: true, lang: 'en' })");
    expect(studySource).toContain('isGenuineConfusable(word.word, option.word)');

    // quiz.vue covers startQuiz (including emergency) and nextQuestion
    expect(quizSource).toMatch(/setupQuestion\(\);\s*\n\s*syncAutoSpeakForCurrent\(\);/g);
    expect((quizSource.match(/syncAutoSpeakForCurrent\(\);/g) || []).length).toBeGreaterThanOrEqual(3);
    expect(quizSource).toContain("speak(action.word, { silent: true, lang: 'en' })");
    expect(quizSource).toContain('isGenuineConfusable(current.word.word, pickedWord.word)');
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
});

describe('useContentBounce lightweight container bounce', () => {
  it('clears legacy inline styles, installs passive-safe touch listeners idempotently, and sets idle debug state', async () => {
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
});
