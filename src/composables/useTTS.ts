import { Capacitor, registerPlugin } from '@capacitor/core';

interface OfflineTTSPlugin {
  speak(options: {
    text: string;
    lang?: 'en' | 'zh';
    rate?: number;
    awaitEnd?: boolean;
  }): Promise<{ skipped?: boolean; interrupted?: boolean } | void>;
  stop(): Promise<void>;
}
const OfflineTTS = registerPlugin<OfflineTTSPlugin>('OfflineTTS');
let appTts: any = null;
let appReady = false;
let appInitializing: Promise<void> | null = null;
let resolvePendingH5: (() => void) | null = null;

function flushPendingH5(): void {
  if (resolvePendingH5) {
    const done = resolvePendingH5;
    resolvePendingH5 = null;
    done();
  }
}

function clampRate(rate?: number): number | undefined {
  if (typeof rate !== 'number' || !Number.isFinite(rate)) return undefined;
  return Math.min(1.8, Math.max(0.5, rate));
}

function languagePrompt(): void {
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
  else uni.showToast({ title: message ? `发音失败：${message}` : '发音失败，请检查系统 TTS', icon: 'none', duration: 3000 });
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

export interface SpeakOptions {
  silent?: boolean;
  lang?: 'en' | 'zh';
  rate?: number;
  awaitEnd?: boolean;
}

export function useTTS() {
  async function speak(rawText: string, options?: SpeakOptions): Promise<void> {
    const text = rawText.trim();
    if (!text) return;
    try {
      if (Capacitor.isNativePlatform()) {
        const rate = clampRate(options?.rate);
        const timeoutMs = options?.awaitEnd
          ? Math.max(10000, text.length * 450 + 4000)
          : 4000;
        await withTimeout(
          OfflineTTS.speak({
            text,
            ...(options?.lang ? { lang: options.lang } : {}),
            ...(rate !== undefined ? { rate } : {}),
            ...(options?.awaitEnd ? { awaitEnd: true } : {})
          }),
          timeoutMs,
          '系统语音引擎无响应，请在设置中安装英文离线语音'
        );
        return;
      }
      // #ifdef APP-PLUS
      await initAppTTS();
      const TextToSpeech = plus.android.importClass('android.speech.tts.TextToSpeech');
      const result = appTts.speak(text, TextToSpeech.QUEUE_FLUSH, null, `word-${Date.now()}`);
      if (result === -1) throw new Error('系统 TTS 无法播放');
      return;
      // #endif
      // #ifdef H5
      if (!('speechSynthesis' in window)) throw new Error('当前浏览器不支持系统语音');
      flushPendingH5();
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      const isZh = options?.lang === 'zh';
      utterance.lang = isZh ? 'zh-CN' : 'en-US';
      utterance.rate = clampRate(options?.rate) ?? 0.88;
      const voices = window.speechSynthesis.getVoices();
      const voice = isZh
        ? voices.find((item) => item.lang.toLowerCase() === 'zh-cn') || voices.find((item) => item.lang.toLowerCase().startsWith('zh'))
        : voices.find((item) => item.lang.toLowerCase() === 'en-us') || voices.find((item) => item.lang.toLowerCase().startsWith('en'));
      if (voice) utterance.voice = voice ?? null;
      if (options?.awaitEnd) {
        const timeoutMs = Math.max(10000, text.length * 450 + 4000);
        await new Promise<void>((resolve) => {
          let settled = false;
          const finish = () => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            if (resolvePendingH5 === finish) resolvePendingH5 = null;
            resolve();
          };
          const timer = setTimeout(finish, timeoutMs);
          resolvePendingH5 = finish;
          utterance.onend = () => finish();
          utterance.onerror = (event) => {
            if (!options?.silent) friendlyError(event.error || '语音播放被系统中断');
            finish();
          };
          try {
            window.speechSynthesis.speak(utterance);
          } catch (error) {
            if (!options?.silent) friendlyError(error);
            finish();
          }
        });
        return;
      }
      utterance.onerror = (event) => {
        if (!options?.silent) friendlyError(event.error || '语音播放被系统中断');
      };
      window.speechSynthesis.speak(utterance);
      return;
      // #endif
      throw new Error('当前平台不支持发音');
    } catch (error) {
      if (!options?.silent) friendlyError(error);
      throw error;
    }
  }

  function stop(): void {
    if (Capacitor.isNativePlatform()) {
      OfflineTTS.stop().catch(() => undefined);
      return;
    }
    // #ifdef APP-PLUS
    if (appTts) appTts.stop();
    // #endif
    // #ifdef H5
    flushPendingH5();
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    // #endif
  }

  return { speak, stop };
}
