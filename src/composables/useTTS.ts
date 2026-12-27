import { Capacitor, registerPlugin } from '@capacitor/core';
import type { QuizDirection } from '@/utils/direction';

interface OfflineTTSPlugin {
  speak(options: {
    text: string;
    lang?: 'en' | 'zh';
    rate?: number;
    awaitEnd?: boolean;
    skipWarmup?: boolean;
  }): Promise<{ skipped?: boolean; interrupted?: boolean } | void>;
  stop(): Promise<void>;
}

const OfflineTTS = registerPlugin<OfflineTTSPlugin>('OfflineTTS');
const H5_CANCEL_SETTLE_MS = 60;

let appTts: any = null;
let appReady = false;
let appInitializing: Promise<void> | null = null;
let resolvePendingH5: (() => void) | null = null;
let h5SpeakTimer: ReturnType<typeof setTimeout> | null = null;
/** 最近一次调用 speechSynthesis.cancel() 的时间戳：连续快速切题时即使 speaking 已置 false 仍让出短拍 */
let lastH5CancelAt = 0;
/** 全局单调递增播放令牌：切题/快速连点/stop() 时让旧播报自动失效，绝不覆盖新词 */
let speakSeq = 0;

function clearH5SpeakTimer(): void {
  if (h5SpeakTimer !== null) {
    clearTimeout(h5SpeakTimer);
    h5SpeakTimer = null;
  }
}

function flushPendingH5(): void {
  clearH5SpeakTimer();
  if (resolvePendingH5) {
    const done = resolvePendingH5;
    resolvePendingH5 = null;
    done();
  }
}

function isH5InterruptError(error: unknown): boolean {
  const name = String(error || '').toLowerCase();
  return name === 'canceled' || name === 'cancelled' || name === 'interrupted';
}

function clampRate(rate?: number): number | undefined {
  if (typeof rate !== 'number' || !Number.isFinite(rate)) return undefined;
  return Math.min(1.8, Math.max(0.5, rate));
}

function languagePrompt(): void {
  if (typeof uni === 'undefined' || !uni.showModal) return;
  uni.showModal({
    title: '英文离线语音不可用',
    content: '请在系统设置中安装英文离线语音，并将系统文字转语音引擎设为可用。',
    showCancel: false,
    confirmText: '知道了'
  });
}

function friendlyError(error: any): void {
  const message = String(error?.message || error || '');
  if (/LANG|language|语音|available|NOT_AVAILABLE/i.test(message)) languagePrompt();
  else if (typeof uni !== 'undefined' && uni.showToast) {
    uni.showToast({ title: message ? `发音失败：${message}` : '发音失败，请检查系统 TTS', icon: 'none', duration: 3000 });
  }
}

function initAppTTS(): Promise<void> {
  if (appReady) return Promise.resolve();
  if (appInitializing) return appInitializing;
  appInitializing = new Promise<void>((resolve, reject) => {
    try {
      const TextToSpeech = plus.android.importClass('android.speech.tts.TextToSpeech');
      const Locale = plus.android.importClass('java.util.Locale');
      const activity = plus.android.runtimeMainActivity();
      const listener = plus.android.implements('android.speech.tts.TextToSpeech$OnInitListener', {
        onInit: (status: number) => {
          if (status !== 0 || !appTts) {
            appInitializing = null;
            reject(new Error('NOT_AVAILABLE'));
            return;
          }
          const availability = appTts.isLanguageAvailable(Locale.US);
          if (availability < 0) {
            appInitializing = null;
            reject(new Error('ERROR_LANGUAGE_MISSING'));
            return;
          }
          appTts.setLanguage(Locale.US);
          appReady = true;
          resolve();
        }
      });
      appTts = new TextToSpeech(activity, listener);
    } catch (error) {
      appInitializing = null;
      reject(error);
    }
  });
  return appInitializing;
}

function withTimeout<T>(task: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), ms);
    task.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}

function pickH5Voice(synth: SpeechSynthesis, isZh: boolean): SpeechSynthesisVoice | null {
  const voices = synth.getVoices ? synth.getVoices() : [];
  if (!voices.length) return null;
  if (isZh) {
    return voices.find((item) => item.lang.toLowerCase() === 'zh-cn')
      || voices.find((item) => item.lang.toLowerCase().startsWith('zh'))
      || null;
  }
  return voices.find((item) => item.lang.toLowerCase() === 'en-us')
    || voices.find((item) => item.lang.toLowerCase().startsWith('en'))
    || null;
}

export interface AutoSpeakDecisionInput {
  autoSpeak: boolean;
  word?: string | null;
  direction: QuizDirection;
}

export type AutoSpeakAction =
  | { type: 'speak'; word: string }
  | { type: 'stop' }
  | { type: 'noop' };

/**
 * 纯函数：判断当前题目是否应该触发自动朗读。
 * 规则：
 * - 必须开启 settings.autoSpeak；
 * - 必须存在非空单词；
 * - 中→英（zh2en）题面只展示中文释义，绝不自动朗读以免剧透答案。
 */
export function shouldAutoSpeak(input: AutoSpeakDecisionInput): boolean {
  if (!input.autoSpeak) return false;
  if (input.direction === 'zh2en') return false;
  return typeof input.word === 'string' && input.word.trim().length > 0;
}

/**
 * 纯函数：决定切题/开题时该执行 speak、stop 还是 noop。
 * - 若有当前英文题且允许朗读：直接 speak（不预先异步 stop，避免原生竞态吞词）；
 * - 若已到本轮末尾（无当前题）或当前题为 zh2en 防剧透：仅在开启 autoSpeak 或刚切入防剧透题时 stop；
 * - 其他情况 noop。
 */
export function resolveAutoSpeakAction(input: AutoSpeakDecisionInput): AutoSpeakAction {
  const word = typeof input.word === 'string' ? input.word.trim() : '';
  if (!word) return { type: 'stop' };
  if (input.direction === 'zh2en') return { type: 'stop' };
  if (input.autoSpeak) return { type: 'speak', word };
  return { type: 'noop' };
}

export interface SpeakOptions {
  silent?: boolean;
  lang?: 'en' | 'zh';
  rate?: number;
  awaitEnd?: boolean;
  skipWarmup?: boolean;
}

export function useTTS(): {
  speak(rawText: string, options?: SpeakOptions): Promise<void>;
  stop(): void;
} {
  async function speak(rawText: string, options?: SpeakOptions): Promise<void> {
    const text = rawText.trim();
    if (!text) return;
    const seq = ++speakSeq;
    clearH5SpeakTimer();

    try {
      if (Capacitor.isNativePlatform()) {
        const rate = clampRate(options?.rate);
        const timeoutMs = options?.awaitEnd
          ? Math.max(10000, text.length * 450 + 4000)
          : 5000;
        await withTimeout(
          OfflineTTS.speak({
            text,
            ...(options?.lang ? { lang: options.lang } : {}),
            ...(rate !== undefined ? { rate } : {}),
            ...(options?.awaitEnd ? { awaitEnd: true } : {}),
            ...(options?.skipWarmup ? { skipWarmup: true } : {})
          }),
          timeoutMs,
          '系统语音引擎无响应，请在设置中安装英文离线语音'
        );
        return;
      }
      // #ifdef APP-PLUS
      if (typeof plus !== 'undefined' && plus.android) {
        await initAppTTS();
        if (seq !== speakSeq) return;
        const TextToSpeech = plus.android.importClass('android.speech.tts.TextToSpeech');
        const result = appTts.speak(text, (TextToSpeech as any).QUEUE_FLUSH, null, `word-${seq}-${Date.now()}`);
        if (result === -1) throw new Error('系统 TTS 无法播放');
        return;
      }
      // #endif
      // #ifdef H5
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        throw new Error('当前浏览器不支持系统语音');
      }
      const synth = window.speechSynthesis;
      flushPendingH5();
      const hadActive = Boolean(synth.speaking || synth.pending);
      if (hadActive) {
        synth.cancel();
        lastH5CancelAt = Date.now();
      }
      const cancelElapsed = Date.now() - lastH5CancelAt;
      const needsCancelSettle = hadActive || (lastH5CancelAt > 0 && cancelElapsed >= 0 && cancelElapsed < H5_CANCEL_SETTLE_MS);
      const utterance = new SpeechSynthesisUtterance(text);
      const isZh = options?.lang === 'zh';
      utterance.lang = isZh ? 'zh-CN' : 'en-US';
      utterance.rate = clampRate(options?.rate) ?? 0.88;
      const voice = pickH5Voice(synth, isZh);
      if (voice) utterance.voice = voice;

      const enqueue = (onDone?: () => void) => {
        if (seq !== speakSeq) {
          onDone?.();
          return;
        }
        try {
          if (synth.paused && typeof synth.resume === 'function') {
            synth.resume();
          }
          synth.speak(utterance);
        } catch (error) {
          if (seq === speakSeq && !options?.silent) friendlyError(error);
          onDone?.();
        }
      };

      if (options?.awaitEnd) {
        const timeoutMs = Math.max(10000, text.length * 450 + 4000);
        await new Promise<void>((resolve) => {
          let settled = false;
          const finish = () => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            clearH5SpeakTimer();
            if (resolvePendingH5 === finish) resolvePendingH5 = null;
            resolve();
          };
          const timer = setTimeout(finish, timeoutMs);
          resolvePendingH5 = finish;
          utterance.onend = () => finish();
          utterance.onerror = (event) => {
            if (seq === speakSeq && !options?.silent && !isH5InterruptError(event?.error)) {
              friendlyError(event?.error || '语音播放被系统中断');
            }
            finish();
          };
          if (needsCancelSettle) {
            // Chromium / Android WebView 下 cancel() 后紧接同步 speak() 易吞音，让出短拍再入队
            h5SpeakTimer = setTimeout(() => {
              h5SpeakTimer = null;
              enqueue(finish);
            }, H5_CANCEL_SETTLE_MS);
          } else {
            enqueue(finish);
          }
        });
        return;
      }

      utterance.onerror = (event) => {
        if (seq === speakSeq && !options?.silent && !isH5InterruptError(event?.error)) {
          friendlyError(event?.error || '语音播放被系统中断');
        }
      };

      if (needsCancelSettle) {
        await new Promise<void>((resolve) => {
          const finish = () => {
            if (resolvePendingH5 === finish) resolvePendingH5 = null;
            resolve();
          };
          resolvePendingH5 = finish;
          h5SpeakTimer = setTimeout(() => {
            h5SpeakTimer = null;
            if (resolvePendingH5 === finish) resolvePendingH5 = null;
            enqueue();
            resolve();
          }, H5_CANCEL_SETTLE_MS);
        });
        return;
      }

      enqueue();
      return;
      // #endif
      throw new Error('当前平台不支持发音');
    } catch (error) {
      // 已被新一次 speak() 或 stop() 抢占时，丢弃过期报错，不干扰新词朗读
      if (seq !== speakSeq) return;
      if (options?.silent && typeof console !== 'undefined' && typeof console.warn === 'function') {
        console.warn('[TTS] silent speak failed:', error);
      }
      if (!options?.silent) friendlyError(error);
      throw error;
    }
  }

  function stop(): void {
    speakSeq += 1;
    if (Capacitor.isNativePlatform()) {
      OfflineTTS.stop().catch(() => undefined);
      return;
    }
    // #ifdef APP-PLUS
    if (typeof plus !== 'undefined' && appTts) {
      appTts.stop();
      return;
    }
    // #endif
    // #ifdef H5
    flushPendingH5();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      lastH5CancelAt = Date.now();
    }
    // #endif
  }

  return { speak, stop };
}
