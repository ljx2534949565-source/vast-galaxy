package com.kaoyan.memory;

import android.os.Bundle;
import android.os.SystemClock;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

@CapacitorPlugin(name = "OfflineTTS")
public class OfflineTTSPlugin extends Plugin implements TextToSpeech.OnInitListener {
    private TextToSpeech textToSpeech;
    private boolean ready = false;
    private boolean initFailed = false;
    private PluginCall pendingCall;
    private PluginCall awaitingCall;
    private String awaitingUtteranceId;
    private long utteranceSeq = 0L;
    private Locale currentLocale = null;
    private Locale fallbackEnglishLocale = Locale.US;
    private float currentSpeechRate = DEFAULT_RATE;
    private static final float DEFAULT_RATE = 1.0f;
    private static final float MIN_RATE = 0.5f;
    private static final float MAX_RATE = 1.8f;
    /**
     * 距离上次播放超过这么久，就认为音频通道已经被系统收回去了。
     *
     * 「每个界面第一次点喇叭都被截掉半句」就是这个原因：闲置后 AudioTrack 与
     * 音频焦点都释放了，第一句的开头几百毫秒花在重建通道上，直接被吞掉。
     * 连续点的时候通道还热着，所以第二句起总是完整的。
     */
    private static final long IDLE_GAP_MS = 1200;
    /** 先排一段静音把通道推开，正文跟在后面排队，开头就不会被吃 */
    private static final long WARMUP_MS = 240;
    /** 单次 speak 的文本上限：过长部分系统直接拒播或截断，按标点切段排队 */
    private static final int MAX_UTTERANCE = 180;
    private long lastSpeakAt = 0;

    @Override
    public void load() {
        initialize();
    }

    private synchronized void initialize() {
        if (textToSpeech == null) {
            if (getContext() == null) {
                initFailed = true;
                rejectPending("系统文字转语音引擎初始化失败", "NOT_AVAILABLE");
                return;
            }
            textToSpeech = new TextToSpeech(getContext(), this);
        }
    }

    private Locale resolveEnglishLocale(TextToSpeech tts) {
        Locale[] candidates = { Locale.US, Locale.UK, Locale.ENGLISH };
        for (Locale candidate : candidates) {
            try {
                if (tts.isLanguageAvailable(candidate) >= 0) {
                    return candidate;
                }
            } catch (Throwable ignored) { }
        }
        return null;
    }

    @Override
    public void onInit(int status) {
        PluginCall callToRun = null;
        PluginCall pendingToReject = null;
        String rejectMessage = null;
        String rejectCode = null;
        synchronized (this) {
            if (status != TextToSpeech.SUCCESS || textToSpeech == null) {
                initFailed = true;
                ready = false;
                currentLocale = null;
                pendingToReject = pendingCall;
                pendingCall = null;
                rejectMessage = "系统文字转语音引擎初始化失败";
                rejectCode = "NOT_AVAILABLE";
                if (textToSpeech != null) {
                    try {
                        textToSpeech.shutdown();
                    } catch (Throwable ignored) { }
                    textToSpeech = null;
                }
            } else {
                // v3.9.14：不再锁死英文。初始化只看引擎本身可用；具体语言在朗读时按文本选。
                // 但至少要能读一种英文变体，否则英文单词这项核心功能就没了。
                Locale englishLocale = resolveEnglishLocale(textToSpeech);
                if (englishLocale == null) {
                    initFailed = true;
                    ready = false;
                    currentLocale = null;
                    pendingToReject = pendingCall;
                    pendingCall = null;
                    rejectMessage = "请在系统设置中安装英文离线语音";
                    rejectCode = "ERROR_LANGUAGE_MISSING";
                    try {
                        textToSpeech.shutdown();
                    } catch (Throwable ignored) { }
                    textToSpeech = null;
                } else {
                    fallbackEnglishLocale = englishLocale;
                    try {
                        int setResult = textToSpeech.setLanguage(englishLocale);
                        if (setResult != TextToSpeech.LANG_MISSING_DATA && setResult != TextToSpeech.LANG_NOT_SUPPORTED) {
                            currentLocale = englishLocale;
                        } else {
                            currentLocale = null;
                        }
                    } catch (Throwable ignored) {
                        currentLocale = null;
                    }
                    textToSpeech.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                        @Override
                        public void onStart(String utteranceId) { }

                        @Override
                        public void onDone(String utteranceId) {
                            resolveAwaitingById(false, utteranceId);
                        }

                        @Override
                        @Deprecated
                        public void onError(String utteranceId) {
                            resolveAwaitingById(true, utteranceId);
                        }

                        @Override
                        public void onError(String utteranceId, int errorCode) {
                            resolveAwaitingById(true, utteranceId);
                        }

                        @Override
                        public void onStop(String utteranceId, boolean interrupted) {
                            resolveAwaitingById(true, utteranceId);
                        }
                    });
                    currentSpeechRate = DEFAULT_RATE;
                    initFailed = false;
                    ready = true;
                    if (pendingCall != null) {
                        callToRun = pendingCall;
                        pendingCall = null;
                    }
                }
            }
        }
        if (pendingToReject != null) {
            try {
                pendingToReject.reject(rejectMessage, rejectCode);
            } catch (Throwable ignored) { }
        }
        if (callToRun != null) {
            boolean skipped = false;
            synchronized (this) {
                if (ready && textToSpeech != null) {
                    performSpeak(callToRun);
                } else {
                    skipped = true;
                }
            }
            if (skipped) {
                resolveSkipped(callToRun, true);
            }
        }
    }

    private void resolveAwaitingById(boolean interrupted, String utteranceId) {
        if (utteranceId == null || utteranceId.isEmpty()) return;
        PluginCall call;
        JSObject res;
        synchronized (this) {
            call = awaitingCall;
            if (call == null || !utteranceId.equals(awaitingUtteranceId)) return;
            awaitingCall = null;
            awaitingUtteranceId = null;
            res = new JSObject();
            if (interrupted) res.put("interrupted", true);
        }
        try {
            call.resolve(res);
        } catch (Throwable ignored) { }
    }

    private PluginCall takeAwaitingLocked() {
        PluginCall call = awaitingCall;
        awaitingCall = null;
        awaitingUtteranceId = null;
        return call;
    }

    private PluginCall takePendingLocked() {
        PluginCall call = pendingCall;
        pendingCall = null;
        return call;
    }

    private void resolveInterrupted(PluginCall call) {
        if (call == null) return;
        JSObject res = new JSObject();
        res.put("interrupted", true);
        try {
            call.resolve(res);
        } catch (Throwable ignored) { }
    }

    private void resolveSkipped(PluginCall call, boolean interrupted) {
        if (call == null) return;
        JSObject res = new JSObject();
        res.put("skipped", true);
        if (interrupted) res.put("interrupted", true);
        try {
            call.resolve(res);
        } catch (Throwable ignored) { }
    }

    private void rejectPending(String message, String code) {
        PluginCall call = takePendingLocked();
        if (call != null) {
            try {
                call.reject(message, code);
            } catch (Throwable ignored) { }
        }
    }

    private static Bundle buildSpeakParams(String utteranceId) {
        Bundle params = new Bundle();
        params.putString(TextToSpeech.Engine.KEY_PARAM_UTTERANCE_ID, utteranceId);
        return params;
    }

    @PluginMethod
    public void speak(PluginCall call) {
        PluginCall oldAwaiting;
        PluginCall oldPending = null;
        boolean runNow = false;
        synchronized (this) {
            oldAwaiting = takeAwaitingLocked();
            if (initFailed) {
                initFailed = false;
                ready = false;
                currentLocale = null;
                oldPending = takePendingLocked();
                pendingCall = call;
                initialize();
            } else if (!ready || textToSpeech == null) {
                ready = false;
                oldPending = takePendingLocked();
                pendingCall = call;
                initialize();
            } else {
                runNow = true;
            }
            if (runNow) {
                performSpeak(call);
            }
        }
        resolveInterrupted(oldAwaiting);
        resolveSkipped(oldPending, true);
    }

    /** 文本里有没有中日韩表意文字：决定用中文语音读还是英文语音读 */
    private static boolean hasCJK(String text) {
        for (int i = 0; i < text.length(); i++) {
            char c = text.charAt(i);
            if (c >= 0x4e00 && c <= 0x9fff) return true;   // CJK 统一汉字
            if (c >= 0x3400 && c <= 0x4dbf) return true;   // 扩展 A
        }
        return false;
    }

    /**
     * 按标点把长文本切成多段，每段不超过 MAX_UTTERANCE。
     * 中英都按句读标点切；找不到标点时按长度硬切，绝不丢字。
     */
    private static List<String> splitText(String text) {
        List<String> parts = new ArrayList<>();
        String remaining = text.trim();
        while (remaining.length() > MAX_UTTERANCE) {
            // 在窗口内从后往前找一个合适的断点，优先句号/问号/叹号/分号，其次逗号/换行/空格
            int window = MAX_UTTERANCE;
            int cut = -1;
            char[] strong = { '。', '！', '？', '!', '?', '；', ';', '\n' };
            char[] weak = { '，', ',', '、', ' ' };
            for (char p : strong) {
                cut = remaining.lastIndexOf(p, window - 1);
                if (cut > MAX_UTTERANCE / 2) break;
            }
            if (cut <= MAX_UTTERANCE / 2) {
                for (char p : weak) {
                    cut = remaining.lastIndexOf(p, window - 1);
                    if (cut > MAX_UTTERANCE / 2) break;
                }
            }
            if (cut <= MAX_UTTERANCE / 2) cut = window; // 没标点就硬切
            String piece = remaining.substring(0, cut + 1).trim();
            if (!piece.isEmpty()) parts.add(piece);
            remaining = remaining.substring(cut + 1).trim();
        }
        if (!remaining.isEmpty()) parts.add(remaining);
        if (parts.isEmpty()) parts.add(text);
        return parts;
    }

    private boolean applyLanguageIfNeeded(Locale target) {
        if (target == null || textToSpeech == null) return false;
        if (target.equals(currentLocale)) return true;
        try {
            int langResult = textToSpeech.setLanguage(target);
            if (langResult == TextToSpeech.LANG_MISSING_DATA || langResult == TextToSpeech.LANG_NOT_SUPPORTED) {
                return false;
            }
            currentLocale = target;
            return true;
        } catch (Throwable ignored) {
            return false;
        }
    }

    private void performSpeak(PluginCall call) {
        String rawText = call.getString("text", "");
        String text = rawText == null ? "" : rawText.trim();
        if (text.isEmpty()) {
            call.reject("发音文本不能为空");
            return;
        }

        String rawLang = call.getString("lang", "");
        String lang = rawLang == null ? "" : rawLang.trim().toLowerCase(Locale.ROOT);
        boolean awaitEnd = Boolean.TRUE.equals(call.getBoolean("awaitEnd", false));

        float speechRate = DEFAULT_RATE;
        Object rawRateObj = call.getData() != null ? call.getData().opt("rate") : null;
        if (rawRateObj instanceof Number) {
            double rawRate = ((Number) rawRateObj).doubleValue();
            if (!Double.isNaN(rawRate) && !Double.isInfinite(rawRate)) {
                speechRate = (float) Math.max(MIN_RATE, Math.min(MAX_RATE, rawRate));
            }
        }
        if (Math.abs(speechRate - currentSpeechRate) > 0.001f) {
            try {
                textToSpeech.setSpeechRate(speechRate);
                currentSpeechRate = speechRate;
            } catch (Throwable ignored) { }
        }

        // 选语言：显式 "zh" 强用简体中文（缺失时静默跳过）；"en" 强用英文；空串保持自动识别。
        if ("zh".equals(lang)) {
            int zhAvailability;
            try {
                zhAvailability = textToSpeech.isLanguageAvailable(Locale.SIMPLIFIED_CHINESE);
            } catch (Throwable ignored) {
                zhAvailability = TextToSpeech.LANG_NOT_SUPPORTED;
            }
            if (zhAvailability < 0 || !applyLanguageIfNeeded(Locale.SIMPLIFIED_CHINESE)) {
                resolveSkipped(call, false);
                return;
            }
        } else if ("en".equals(lang)) {
            applyLanguageIfNeeded(fallbackEnglishLocale);
        } else {
            Locale chosen = fallbackEnglishLocale;
            if (hasCJK(text)) {
                try {
                    if (textToSpeech.isLanguageAvailable(Locale.CHINA) >= 0) {
                        chosen = Locale.CHINA;
                    }
                } catch (Throwable ignored) {
                    // 拿不到中文可用性就退回英文，不让朗读整体失败
                }
            }
            if (!applyLanguageIfNeeded(chosen)) {
                applyLanguageIfNeeded(fallbackEnglishLocale);
            }
        }

        // v4.2.0：背景音乐正在播时，发音前先把音乐压低，读完由 MusicPlayerPlugin 自动恢复。
        // 用 try-catch 包住，duck 出任何问题都不影响单词发音这条核心链路。
        try {
            MusicPlayerPlugin.duckForTts();
        } catch (Throwable ignored) { }

        long now = SystemClock.elapsedRealtime();
        boolean cold = lastSpeakAt == 0 || now - lastSpeakAt > IDLE_GAP_MS;
        List<String> parts = splitText(text);
        long seq = ++utteranceSeq;
        String lastUtteranceId = null;

        int result = TextToSpeech.SUCCESS;
        try {
            if (cold) {
                // 冷通道：先尝试静音 240ms 打通音频流，正文用 QUEUE_ADD 跟在后面。
                // 若部分 Android TTS 引擎对 playSilentUtterance 或随后的 QUEUE_ADD 返回 ERROR，
                // 立即退回 QUEUE_FLUSH 直播，绝不吞掉首词。
                int warmupResult = textToSpeech.playSilentUtterance(
                    WARMUP_MS,
                    TextToSpeech.QUEUE_FLUSH,
                    "kaoyan-warmup-" + seq
                );
                boolean warmupQueued = warmupResult == TextToSpeech.SUCCESS;
                for (int i = 0; i < parts.size(); i++) {
                    String id = "kaoyan-u-" + seq + "-" + i;
                    Bundle params = buildSpeakParams(id);
                    int queue = (i == 0 && !warmupQueued) ? TextToSpeech.QUEUE_FLUSH : TextToSpeech.QUEUE_ADD;
                    result = textToSpeech.speak(parts.get(i), queue, params, id);
                    if (result == TextToSpeech.ERROR && i == 0 && warmupQueued) {
                        warmupQueued = false;
                        result = textToSpeech.speak(parts.get(i), TextToSpeech.QUEUE_FLUSH, params, id);
                    }
                    if (result == TextToSpeech.ERROR) break;
                    lastUtteranceId = id;
                }
            } else {
                // 通道还热着：第一句 FLUSH 打断上一句，其余排队，保持连续点击跟手感
                for (int i = 0; i < parts.size(); i++) {
                    int queue = i == 0 ? TextToSpeech.QUEUE_FLUSH : TextToSpeech.QUEUE_ADD;
                    String id = "kaoyan-u-" + seq + "-" + i;
                    Bundle params = buildSpeakParams(id);
                    result = textToSpeech.speak(parts.get(i), queue, params, id);
                    if (result == TextToSpeech.ERROR) break;
                    lastUtteranceId = id;
                }
            }
        } catch (Throwable ignored) {
            result = TextToSpeech.ERROR;
        }
        if (result == TextToSpeech.ERROR || lastUtteranceId == null) {
            try {
                MusicPlayerPlugin.restoreVolumeNow();
            } catch (Throwable ignored) { }
            call.reject("系统 TTS 无法播放", "NOT_AVAILABLE");
        } else {
            lastSpeakAt = now;
            if (awaitEnd) {
                awaitingCall = call;
                awaitingUtteranceId = lastUtteranceId;
            } else {
                call.resolve(new JSObject());
            }
        }
    }

    @PluginMethod
    public void stop(PluginCall call) {
        PluginCall oldPending;
        PluginCall oldAwaiting;
        synchronized (this) {
            if (textToSpeech != null) {
                try {
                    textToSpeech.stop();
                } catch (Throwable ignored) { }
            }
            // 主动停过就别假设通道还热着，下一句重新预热
            lastSpeakAt = 0;
            oldPending = takePendingLocked();
            oldAwaiting = takeAwaitingLocked();
        }
        resolveSkipped(oldPending, true);
        resolveInterrupted(oldAwaiting);
        // v4.2.0：发音被打断，立刻把背景音乐音量恢复正常
        try {
            MusicPlayerPlugin.restoreVolumeNow();
        } catch (Throwable ignored) { }
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        PluginCall oldPending;
        PluginCall oldAwaiting;
        synchronized (this) {
            ready = false;
            initFailed = false;
            currentLocale = null;
            currentSpeechRate = DEFAULT_RATE;
            lastSpeakAt = 0;
            oldPending = takePendingLocked();
            oldAwaiting = takeAwaitingLocked();
            if (textToSpeech != null) {
                try {
                    textToSpeech.stop();
                } catch (Throwable ignored) { }
                try {
                    textToSpeech.shutdown();
                } catch (Throwable ignored) { }
                textToSpeech = null;
            }
        }
        if (oldPending != null) {
            try {
                oldPending.reject("页面已关闭", "CANCELLED");
            } catch (Throwable ignored) { }
        }
        resolveInterrupted(oldAwaiting);
        super.handleOnDestroy();
    }
}
