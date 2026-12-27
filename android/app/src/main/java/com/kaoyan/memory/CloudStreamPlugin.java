package com.kaoyan.memory;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Iterator;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicReference;

/**
 * 云端对话的 SSE 流式插件。
 *
 * 为什么单独做这个插件：Web 层的 CapacitorHttp 是一次性拿全文，读不到增量；
 * WebView 里的 fetch 又会被 CORS 拦。这个插件在原生层用 HttpURLConnection
 * 直接 POST（stream:true），逐行读 SSE 的 data 块，通过 notifyListeners 推给网页，
 * 于是云端也能像本地模型一样边生成边显示。
 *
 * 用系统自带的 HttpURLConnection，不引第三方依赖，避免版本冲突和额外下载。
 */
@CapacitorPlugin(name = "CloudStream")
public class CloudStreamPlugin extends Plugin {

    private static final int CONNECT_TIMEOUT_MS = 12000;
    // 流式期间只要持续有数据到达就不会超时；思考链模型首字等待可能较长，给足 90 秒
    private static final int READ_TIMEOUT_MS = 90000;
    private static final int FETCH_CONNECT_TIMEOUT_MS = 12000;
    private static final int FETCH_READ_TIMEOUT_MS = 20000;
    // 拉取模型列表响应体上限 2MB，防止异常大包导致 OOM
    private static final int MAX_MODELS_BODY_BYTES = 2 * 1024 * 1024;

    /** 流式推理单线程池，绝不占 WebView 主线程 */
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    /** 拉取模型列表等元数据请求使用独立线程池，避免与进行中的 stream() 互相阻塞 */
    private final ExecutorService metaWorker = Executors.newSingleThreadExecutor();
    /** 当前正在跑的连接，供 cancel() 中断 */
    private final AtomicReference<HttpURLConnection> current = new AtomicReference<>();

    /**
     * 发起一次流式请求。
     * 参数：url、headers（对象）、body（对象，会被序列化成 JSON）。
     * 每块通过 notifyListeners("cloudToken", {text, done, ...}) 推送：
     *   - 有文本：{text:"增量", done:false}
     *   - 正常结束：{text:"", done:true}
     *   - 出错：{text:"", done:true, error:"..."}
     * call.resolve({text: 全文}) 保持"拿完整文本"的语义；失败则 call.reject。
     */
    @PluginMethod
    public void stream(PluginCall call) {
        String url = call.getString("url", "");
        if (url == null || url.trim().isEmpty()) {
            call.reject("接口地址为空");
            return;
        }
        JSONObject headers = call.getObject("headers");
        JSONObject body = call.getObject("body");
        if (body == null) {
            call.reject("请求体为空");
            return;
        }

        // 同时只跑一路流：若上一路还没结束，先掐掉，避免事件串台
        HttpURLConnection prev = current.getAndSet(null);
        if (prev != null) prev.disconnect();

        final Map<String, String> headerMap = copyHeaders(headers);
        final String payloadText = body.toString();

        worker.execute(() -> {
            HttpURLConnection conn = null;
            StringBuilder full = new StringBuilder();
            String finishReason = null;
            try {
                URL target = new URL(url);
                conn = (HttpURLConnection) target.openConnection();
                current.set(conn);
                conn.setRequestMethod("POST");
                conn.setConnectTimeout(CONNECT_TIMEOUT_MS);
                conn.setReadTimeout(READ_TIMEOUT_MS);
                conn.setDoOutput(true);
                conn.setDoInput(true);
                conn.setRequestProperty("Content-Type", "application/json");
                conn.setRequestProperty("Accept", "text/event-stream");
                for (Map.Entry<String, String> entry : headerMap.entrySet()) {
                    conn.setRequestProperty(entry.getKey(), entry.getValue());
                }

                byte[] payload = payloadText.getBytes(StandardCharsets.UTF_8);
                conn.setFixedLengthStreamingMode(payload.length);
                try (OutputStream os = conn.getOutputStream()) {
                    os.write(payload);
                    os.flush();
                }

                int status = conn.getResponseCode();
                if (status < 200 || status >= 300) {
                    String errBody = readAll(conn.getErrorStream());
                    String message = "请求失败（" + status + "）" + (errBody.isEmpty() ? "" : "：" + clip(errBody, 120));
                    emitDoneWithError(message);
                    call.reject(message, "HTTP_" + status);
                    return;
                }

                try (InputStream in = conn.getInputStream();
                     BufferedReader reader = new BufferedReader(new InputStreamReader(in, StandardCharsets.UTF_8))) {
                    String line;
                    while ((line = reader.readLine()) != null) {
                        String trimmed = line.trim();
                        if (!trimmed.startsWith("data:")) continue;
                        String data = trimmed.substring(5).trim();
                        if (data.isEmpty() || "[DONE]".equals(data)) continue;

                        String fr = extractFinishReason(data);
                        if (fr != null) {
                            finishReason = fr;
                        }
                        String piece = extractDelta(data);
                        if (piece != null && !piece.isEmpty()) {
                            full.append(piece);
                            JSObject ev = new JSObject();
                            ev.put("text", piece);
                            ev.put("done", false);
                            notifyListeners("cloudToken", ev);
                        }
                    }
                }

                boolean truncated = "length".equalsIgnoreCase(finishReason);
                JSObject done = new JSObject();
                done.put("text", "");
                done.put("done", true);
                if (finishReason != null) done.put("finishReason", finishReason);
                done.put("truncated", truncated);
                notifyListeners("cloudToken", done);

                JSObject ret = new JSObject();
                ret.put("text", full.toString().trim());
                if (finishReason != null) ret.put("finishReason", finishReason);
                ret.put("truncated", truncated);
                call.resolve(ret);
            } catch (Exception e) {
                String message = translate(e);
                emitDoneWithError(message);
                call.reject(message, "STREAM_FAIL");
            } finally {
                current.compareAndSet(conn, null);
                if (conn != null) conn.disconnect();
            }
        });
    }

    /**
     * 拉取云端服务商可用模型列表（独立线程，不与 stream() 互相阻塞）。
     * 参数：url、headers（对象）。
     * 2xx 时 resolve({ status, body })（响应体上限 2MB）；非 2xx 时 reject。
     */
    @PluginMethod
    public void fetchModels(PluginCall call) {
        String url = call.getString("url", "");
        if (url == null || url.trim().isEmpty()) {
            call.reject("接口地址为空");
            return;
        }
        final String targetUrl = url.trim();
        final Map<String, String> headerMap = copyHeaders(call.getObject("headers"));

        metaWorker.execute(() -> {
            HttpURLConnection conn = null;
            try {
                URL target = new URL(targetUrl);
                conn = (HttpURLConnection) target.openConnection();
                conn.setRequestMethod("GET");
                conn.setConnectTimeout(FETCH_CONNECT_TIMEOUT_MS);
                conn.setReadTimeout(FETCH_READ_TIMEOUT_MS);
                conn.setDoInput(true);
                conn.setRequestProperty("Accept", "application/json");
                for (Map.Entry<String, String> entry : headerMap.entrySet()) {
                    conn.setRequestProperty(entry.getKey(), entry.getValue());
                }

                int status = conn.getResponseCode();
                if (status < 200 || status >= 300) {
                    String errBody = readAll(conn.getErrorStream());
                    String message = "拉取模型失败（" + status + "）" + (errBody.isEmpty() ? "" : "：" + clip(errBody, 120));
                    call.reject(message, "HTTP_" + status);
                    return;
                }

                String body = readLimitedUtf8(conn.getInputStream(), MAX_MODELS_BODY_BYTES);
                if (body == null) {
                    call.reject("拉取模型失败：响应内容超过 2MB 上限", "BODY_TOO_LARGE");
                    return;
                }

                JSObject ret = new JSObject();
                ret.put("status", status);
                ret.put("body", body);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("拉取模型失败：" + translate(e), "FETCH_MODELS_FAIL");
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }

    /** 主动取消当前流（用户切模型 / 清空对话时调用） */
    @PluginMethod
    public void cancel(PluginCall call) {
        HttpURLConnection conn = current.getAndSet(null);
        if (conn != null) {
            try { conn.disconnect(); } catch (Exception ignored) { }
        }
        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }

    /**
     * 从一行 SSE data 里抠出增量文本。
     * 兼容：choices[0].delta.content（主流）、choices[0].delta.text、choices[0].text，
     * 以及少数兼容层直接给 {content} / {reply}。
     */
    private static String extractDelta(String data) {
        try {
            JSONObject obj = new JSONObject(data);
            JSONArray choices = obj.optJSONArray("choices");
            if (choices != null && choices.length() > 0) {
                JSONObject first = choices.getJSONObject(0);
                JSONObject delta = first.optJSONObject("delta");
                if (delta != null) {
                    String c = optText(delta, "content");
                    if (c != null) return c;
                    String t = optText(delta, "text");
                    if (t != null) return t;
                }
                String text = optText(first, "text");
                if (text != null) return text;
            }
            String content = optText(obj, "content");
            if (content != null) return content;
            String reply = optText(obj, "reply");
            if (reply != null) return reply;
        } catch (Exception ignored) {
            // 非 JSON 的一行（如注释/心跳），忽略
        }
        return null;
    }

    /** 提取 choices[0].finish_reason；空串或 "null" 返回 null */
    private static String extractFinishReason(String data) {
        try {
            JSONObject obj = new JSONObject(data);
            JSONArray choices = obj.optJSONArray("choices");
            if (choices != null && choices.length() > 0) {
                JSONObject first = choices.getJSONObject(0);
                String fr = optText(first, "finish_reason");
                if (fr != null) {
                    String trimmed = fr.trim();
                    if (!trimmed.isEmpty() && !"null".equalsIgnoreCase(trimmed)) {
                        return trimmed;
                    }
                }
            }
        } catch (Exception ignored) {
            // 非 JSON 的一行（如注释/心跳），忽略
        }
        return null;
    }

    /** 将 JSONObject 请求头在调用线程安全拷贝为纯 Map */
    private static Map<String, String> copyHeaders(JSONObject headers) {
        Map<String, String> map = new HashMap<>();
        if (headers == null) return map;
        Iterator<String> keys = headers.keys();
        while (keys.hasNext()) {
            String key = keys.next();
            Object value = headers.opt(key);
            if (value != null && !JSONObject.NULL.equals(value)) {
                map.put(key, String.valueOf(value));
            }
        }
        return map;
    }

    /** 以 UTF-8 读取响应体并严格限制字节上限；超限返回 null（避免 API 33 专属 toString(Charset)） */
    private static String readLimitedUtf8(InputStream in, int maxBytes) throws Exception {
        if (in == null) return "";
        try (InputStream src = in; ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buf = new byte[8192];
            int total = 0;
            int n;
            while ((n = src.read(buf)) != -1) {
                total += n;
                if (total > maxBytes) {
                    return null;
                }
                out.write(buf, 0, n);
            }
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        }
    }

    /** 取字符串字段；值不是字符串（比如 null/数组）就返回 null */
    private static String optText(JSONObject obj, String key) {
        Object value = obj.opt(key);
        return value instanceof String ? (String) value : null;
    }

    private void emitDoneWithError(String message) {
        try {
            JSObject ev = new JSObject();
            ev.put("text", "");
            ev.put("done", true);
            ev.put("error", message);
            notifyListeners("cloudToken", ev);
        } catch (Exception ignored) { }
    }

    private static String readAll(InputStream in) {
        if (in == null) return "";
        StringBuilder sb = new StringBuilder();
        try (BufferedReader r = new BufferedReader(new InputStreamReader(in, StandardCharsets.UTF_8))) {
            String line;
            while ((line = r.readLine()) != null && sb.length() < 512) sb.append(line);
        } catch (Exception ignored) { }
        return sb.toString();
    }

    private static String clip(String s, int max) {
        String v = s.replaceAll("\\s+", " ").trim();
        return v.length() > max ? v.substring(0, max) : v;
    }

    private static String translate(Exception e) {
        String m = e.getMessage();
        if (m == null || m.isEmpty()) m = e.getClass().getSimpleName();
        String low = m.toLowerCase();
        if (low.contains("failed to connect") || low.contains("econnrefused") || low.contains("timeout")) {
            return "连不上接口服务器，检查网络和接口地址。";
        }
        if (low.contains("unreachable") || low.contains("enotfound") || low.contains("unknownhost")) {
            return "网络不可达，检查手机网络。";
        }
        return clip(m, 120);
    }

    @Override
    protected void handleOnDestroy() {
        HttpURLConnection conn = current.getAndSet(null);
        if (conn != null) {
            try { conn.disconnect(); } catch (Exception ignored) { }
        }
        worker.shutdownNow();
        metaWorker.shutdownNow();
        super.handleOnDestroy();
    }
}
