package com.kaoyan.memory;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedOutputStream;
import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Iterator;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicLong;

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

    private static final int CONNECT_TIMEOUT_MS = 20000;
    // 流式期间只要持续有数据到达就不会超时；多模态大图上传与真题 16384 长文思考推理给足 180 秒
    private static final int READ_TIMEOUT_MS = 180000;
    // 多模态大体积 JSON 请求体分块缓冲写入（64KB），避免 HttpURLConnection 二次整包缓冲引发 OOM
    private static final int WRITE_BUFFER_BYTES = 64 * 1024;
    private static final int FETCH_CONNECT_TIMEOUT_MS = 12000;
    private static final int FETCH_READ_TIMEOUT_MS = 20000;
    // 拉取模型列表响应体上限 2MB，防止异常大包导致 OOM
    private static final int MAX_MODELS_BODY_BYTES = 2 * 1024 * 1024;
    // 非 SSE 代理整段 JSON 响应体上限 4MB
    private static final int MAX_NON_SSE_BODY_BYTES = 4 * 1024 * 1024;

    private static final String DEFAULT_SLOT_ID = "__default__";

    /** 单路流运行槽位：按 requestId 独立隔离连接与取消态，支持多会话并发后台续跑 */
    private static final class StreamSlot {
        final String requestId;
        final long seq;
        final AtomicBoolean cancelled = new AtomicBoolean(false);
        volatile HttpURLConnection conn;

        StreamSlot(String requestId, long seq) {
            this.requestId = requestId;
            this.seq = seq;
        }
    }

    /** 流式 delta.tool_calls 按 index 增量拼装槽位 */
    private static final class ToolCallAcc {
        String id = "";
        String type = "function";
        final StringBuilder name = new StringBuilder();
        final StringBuilder arguments = new StringBuilder();
    }

    /**
     * 流式推理弹性线程池：旧连接 disconnect() 后即便底层 Socket 慢退，
     * 也绝不阻塞后续新请求；按 requestId 槽位独立隔离，支持多会话并发后台流式生成。
     */
    private final ExecutorService worker = Executors.newCachedThreadPool();
    /** 拉取模型列表等元数据请求使用独立线程池，避免与进行中的 stream() 互相阻塞 */
    private final ExecutorService metaWorker = Executors.newSingleThreadExecutor();
    /** 全局单调递增代际号 */
    private final AtomicLong streamSeq = new AtomicLong(0);
    /** 活跃流槽位表（key = requestId，未传时用 DEFAULT_SLOT_ID） */
    private final ConcurrentHashMap<String, StreamSlot> activeSlots = new ConcurrentHashMap<>();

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

        // 按 requestId 分配独立并发槽位；同一槽位重入时才掐掉旧连接，不同会话互不干扰
        String rawReqId = call.getString("requestId", "");
        final String slotId = (rawReqId != null && !rawReqId.trim().isEmpty())
                ? rawReqId.trim()
                : DEFAULT_SLOT_ID;
        final boolean hasExplicitReqId = !DEFAULT_SLOT_ID.equals(slotId);
        final long mySeq = streamSeq.incrementAndGet();
        final StreamSlot slot = new StreamSlot(slotId, mySeq);
        final StreamSlot prev = activeSlots.put(slotId, slot);
        if (prev != null) {
            cancelSlot(prev);
        }

        final Map<String, String> headerMap = copyHeaders(headers);
        final String payloadText = body.toString();

        worker.execute(() -> {
            HttpURLConnection conn = null;
            StringBuilder full = new StringBuilder();
            TreeMap<Integer, ToolCallAcc> toolCallsMap = new TreeMap<>();
            boolean emittedToolCallStart = false;
            String finishReason = null;
            try {
                if (!isSlotActive(slot)) {
                    call.reject("请求已取消", "STREAM_CANCELLED");
                    return;
                }
                URL target = new URL(url);
                conn = (HttpURLConnection) target.openConnection();
                slot.conn = conn;
                if (!isSlotActive(slot)) {
                    call.reject("请求已取消", "STREAM_CANCELLED");
                    return;
                }
                conn.setRequestMethod("POST");
                conn.setConnectTimeout(CONNECT_TIMEOUT_MS);
                conn.setReadTimeout(READ_TIMEOUT_MS);
                conn.setDoOutput(true);
                conn.setDoInput(true);
                conn.setRequestProperty("Content-Type", "application/json");
                conn.setRequestProperty("Accept", "text/event-stream, application/json");
                for (Map.Entry<String, String> entry : headerMap.entrySet()) {
                    conn.setRequestProperty(entry.getKey(), entry.getValue());
                }

                byte[] bodyBytes = payloadText.getBytes(StandardCharsets.UTF_8);
                conn.setFixedLengthStreamingMode(bodyBytes.length);
                try (BufferedOutputStream bos = new BufferedOutputStream(conn.getOutputStream(), WRITE_BUFFER_BYTES)) {
                    int offset = 0;
                    while (offset < bodyBytes.length) {
                        if (!isSlotActive(slot)) {
                            break;
                        }
                        int chunk = Math.min(WRITE_BUFFER_BYTES, bodyBytes.length - offset);
                        bos.write(bodyBytes, offset, chunk);
                        offset += chunk;
                    }
                    bos.flush();
                }
                bodyBytes = null;

                if (!isSlotActive(slot)) {
                    call.reject("请求已取消", "STREAM_CANCELLED");
                    return;
                }

                int status = conn.getResponseCode();
                if (!isSlotActive(slot)) {
                    call.reject("请求已取消", "STREAM_CANCELLED");
                    return;
                }
                if (status < 200 || status >= 300) {
                    String errBody = readAll(conn.getErrorStream());
                    String message = "请求失败（" + status + "）" + (errBody.isEmpty() ? "" : "：" + clip(errBody, 120));
                    emitDoneWithError(slot, hasExplicitReqId, message);
                    call.reject(message, "HTTP_" + status);
                    return;
                }

                String contentType = conn.getContentType();
                String lowerCt = contentType != null ? contentType.toLowerCase(Locale.ROOT) : "";
                boolean isJsonResponse = lowerCt.contains("application/json") && !lowerCt.contains("text/event-stream");

                if (isJsonResponse) {
                    // 兼容非 SSE 代理响应：服务端忽略 stream:true 直接回普通 JSON
                    String rawJson = readLimitedUtf8(conn.getInputStream(), MAX_NON_SSE_BODY_BYTES);
                    if (rawJson == null) {
                        String message = "响应内容超过 4MB 上限";
                        emitDoneWithError(slot, hasExplicitReqId, message);
                        call.reject(message, "BODY_TOO_LARGE");
                        return;
                    }
                    String trimmedJson = rawJson.trim();
                    String fr = extractFinishReason(trimmedJson);
                    if (fr != null) finishReason = fr;
                    String content = extractNonSseContent(trimmedJson);
                    if (content != null && !content.isEmpty()) {
                        full.append(content);
                        emitToken(slot, hasExplicitReqId, content);
                    }
                    if (mergeToolCallsFromJson(trimmedJson, toolCallsMap) && !emittedToolCallStart) {
                        emittedToolCallStart = true;
                        emitToolCallStart(slot, hasExplicitReqId);
                    }
                } else {
                    boolean sawSseData = false;
                    StringBuilder rawFallback = new StringBuilder();
                    try (InputStream in = conn.getInputStream();
                         BufferedReader reader = new BufferedReader(new InputStreamReader(in, StandardCharsets.UTF_8))) {
                        String line;
                        while ((line = reader.readLine()) != null) {
                            if (!isSlotActive(slot)) break;
                            String trimmed = line.trim();
                            if (trimmed.startsWith("data:")) {
                                sawSseData = true;
                                String data = trimmed.substring(5).trim();
                                if (data.isEmpty() || "[DONE]".equals(data)) continue;

                                String fr = extractFinishReason(data);
                                if (fr != null) {
                                    finishReason = fr;
                                }
                                String piece = extractDelta(data);
                                if (piece != null && !piece.isEmpty()) {
                                    full.append(piece);
                                    emitToken(slot, hasExplicitReqId, piece);
                                }
                                if (mergeToolCallsFromJson(data, toolCallsMap) && !emittedToolCallStart) {
                                    emittedToolCallStart = true;
                                    emitToolCallStart(slot, hasExplicitReqId);
                                }
                            } else if (!sawSseData && rawFallback.length() < MAX_NON_SSE_BODY_BYTES) {
                                rawFallback.append(line).append('\n');
                            }
                        }
                    }

                    // 兜底：响应头未标 application/json 但实际吐出整段普通 JSON（无 data: 行）
                    if (isSlotActive(slot) && !sawSseData && full.length() == 0 && toolCallsMap.isEmpty() && rawFallback.length() > 0) {
                        String rawText = rawFallback.toString().trim();
                        String fr = extractFinishReason(rawText);
                        if (fr != null) finishReason = fr;
                        String content = extractNonSseContent(rawText);
                        if (content != null && !content.isEmpty()) {
                            full.append(content);
                            emitToken(slot, hasExplicitReqId, content);
                        }
                        if (mergeToolCallsFromJson(rawText, toolCallsMap) && !emittedToolCallStart) {
                            emittedToolCallStart = true;
                            emitToolCallStart(slot, hasExplicitReqId);
                        }
                    }
                }

                if (!isSlotActive(slot)) {
                    call.reject("请求已取消", "STREAM_CANCELLED");
                    return;
                }

                JSONArray assembledToolCalls = buildAssembledToolCalls(toolCallsMap);
                boolean truncated = "length".equalsIgnoreCase(finishReason);
                JSObject done = new JSObject();
                if (hasExplicitReqId) done.put("requestId", slotId);
                done.put("text", "");
                done.put("done", true);
                if (assembledToolCalls.length() > 0) done.put("hasToolCalls", true);
                if (finishReason != null) done.put("finishReason", finishReason);
                done.put("truncated", truncated);
                if (isSlotActive(slot)) {
                    notifyListeners("cloudToken", done);
                }

                JSObject ret = new JSObject();
                ret.put("text", full.toString().trim());
                if (assembledToolCalls.length() > 0) ret.put("toolCalls", assembledToolCalls);
                if (finishReason != null) ret.put("finishReason", finishReason);
                ret.put("truncated", truncated);
                call.resolve(ret);
            } catch (Exception e) {
                if (!isSlotActive(slot)) {
                    call.reject("请求已取消", "STREAM_CANCELLED");
                    return;
                }
                String message = translate(e);
                emitDoneWithError(slot, hasExplicitReqId, message);
                call.reject(message, "STREAM_FAIL");
            } finally {
                activeSlots.remove(slotId, slot);
                slot.conn = null;
                if (conn != null) {
                    try { conn.disconnect(); } catch (Exception ignored) { }
                }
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

    /** 主动取消指定 requestId 的流；未传 requestId 时取消全部活跃流 */
    @PluginMethod
    public void cancel(PluginCall call) {
        String rawReqId = call.getString("requestId", "");
        if (rawReqId != null && !rawReqId.trim().isEmpty()) {
            StreamSlot slot = activeSlots.remove(rawReqId.trim());
            if (slot != null) {
                cancelSlot(slot);
            }
        } else {
            for (String key : activeSlots.keySet()) {
                StreamSlot slot = activeSlots.remove(key);
                if (slot != null) {
                    cancelSlot(slot);
                }
            }
        }
        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }

    private boolean isSlotActive(StreamSlot slot) {
        return !slot.cancelled.get() && activeSlots.get(slot.requestId) == slot;
    }

    private void cancelSlot(StreamSlot slot) {
        slot.cancelled.set(true);
        HttpURLConnection conn = slot.conn;
        slot.conn = null;
        if (conn != null) {
            disconnectAsync(conn);
        }
    }

    private void disconnectAsync(HttpURLConnection conn) {
        try {
            worker.execute(() -> {
                try { conn.disconnect(); } catch (Exception ignored) { }
            });
        } catch (Exception ignored) {
            try { conn.disconnect(); } catch (Exception ignored2) { }
        }
    }

    private void emitToken(StreamSlot slot, boolean includeRequestId, String piece) {
        if (!isSlotActive(slot) || piece == null || piece.isEmpty()) return;
        JSObject ev = new JSObject();
        if (includeRequestId) ev.put("requestId", slot.requestId);
        ev.put("text", piece);
        ev.put("done", false);
        notifyListeners("cloudToken", ev);
    }

    /** 首次检测到 delta.tool_calls 时发一次轻量事件，便于前端即时切入工具执行态 */
    private void emitToolCallStart(StreamSlot slot, boolean includeRequestId) {
        if (!isSlotActive(slot)) return;
        JSObject ev = new JSObject();
        if (includeRequestId) ev.put("requestId", slot.requestId);
        ev.put("text", "");
        ev.put("done", false);
        ev.put("hasToolCalls", true);
        notifyListeners("cloudToken", ev);
    }

    /**
     * 按 index 增量拼装 SSE delta.tool_calls 或非 SSE message.tool_calls。
     * 返回本帧是否收集到有效工具调用片段。
     */
    private static boolean mergeToolCallsFromJson(String data, TreeMap<Integer, ToolCallAcc> toolCallsMap) {
        if (data == null || data.isEmpty() || toolCallsMap == null) return false;
        boolean updated = false;
        try {
            JSONObject obj = new JSONObject(data);
            JSONArray choices = obj.optJSONArray("choices");
            if (choices == null || choices.length() == 0) return false;
            JSONObject first = choices.optJSONObject(0);
            if (first == null) return false;

            JSONObject delta = first.optJSONObject("delta");
            JSONArray rawCalls = delta != null ? delta.optJSONArray("tool_calls") : null;
            if (rawCalls == null) {
                JSONObject message = first.optJSONObject("message");
                if (message != null) {
                    rawCalls = message.optJSONArray("tool_calls");
                }
            }
            if (rawCalls == null || rawCalls.length() == 0) return false;

            for (int i = 0; i < rawCalls.length(); i++) {
                JSONObject tc = rawCalls.optJSONObject(i);
                if (tc == null) continue;
                int idx = tc.has("index") ? tc.optInt("index", i) : i;
                if (idx < 0) idx = i;
                ToolCallAcc acc = toolCallsMap.get(idx);
                if (acc == null) {
                    acc = new ToolCallAcc();
                    toolCallsMap.put(idx, acc);
                }
                String id = optText(tc, "id");
                if (id != null && !id.isEmpty()) {
                    acc.id = id;
                    updated = true;
                }
                String type = optText(tc, "type");
                if (type != null && !type.isEmpty()) {
                    acc.type = type;
                    updated = true;
                }
                JSONObject fn = tc.optJSONObject("function");
                if (fn != null) {
                    String fnName = optText(fn, "name");
                    if (fnName != null && !fnName.isEmpty()) {
                        acc.name.append(fnName);
                        updated = true;
                    }
                    Object rawArgs = fn.opt("arguments");
                    if (rawArgs instanceof String) {
                        String fnArgs = (String) rawArgs;
                        if (!fnArgs.isEmpty()) {
                            acc.arguments.append(fnArgs);
                            updated = true;
                        }
                    } else if (rawArgs instanceof JSONObject || rawArgs instanceof JSONArray) {
                        acc.arguments.append(rawArgs.toString());
                        updated = true;
                    }
                }
            }
        } catch (Exception ignored) {
            // 非 JSON 的一行（如注释/心跳），忽略
        }
        return updated;
    }

    /** 将按 index 累加的槽位组装为标准 OpenAI tool_calls JSONArray */
    private static JSONArray buildAssembledToolCalls(TreeMap<Integer, ToolCallAcc> toolCallsMap) {
        JSONArray arr = new JSONArray();
        if (toolCallsMap == null || toolCallsMap.isEmpty()) return arr;
        int seq = 0;
        for (Map.Entry<Integer, ToolCallAcc> entry : toolCallsMap.entrySet()) {
            ToolCallAcc acc = entry.getValue();
            if (acc == null) continue;
            String fnName = acc.name.toString().trim();
            if (fnName.isEmpty()) continue;
            try {
                JSONObject fnObj = new JSONObject();
                fnObj.put("name", fnName);
                fnObj.put("arguments", acc.arguments.toString());

                JSONObject tcObj = new JSONObject();
                String tcId = (acc.id != null && !acc.id.trim().isEmpty())
                        ? acc.id.trim()
                        : ("call_" + seq);
                String tcType = (acc.type != null && !acc.type.trim().isEmpty())
                        ? acc.type.trim()
                        : "function";
                tcObj.put("id", tcId);
                tcObj.put("type", tcType);
                tcObj.put("function", fnObj);
                arr.put(tcObj);
                seq += 1;
            } catch (Exception ignored) { }
        }
        return arr;
    }

    /**
     * 从一行 SSE data 里抠出增量文本。
     * 兼容：choices[0].delta.content（主流）、choices[0].delta.text、choices[0].message.content、choices[0].text，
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
                JSONObject message = first.optJSONObject("message");
                if (message != null) {
                    String mc = extractMessageContent(message);
                    if (mc != null) return mc;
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

    /** 解析非 SSE 整段 JSON 响应（如 proxy 忽略 stream:true 返回普通 chat.completions JSON） */
    private static String extractNonSseContent(String raw) {
        if (raw == null || raw.isEmpty()) return null;
        try {
            JSONObject obj = new JSONObject(raw);
            JSONArray choices = obj.optJSONArray("choices");
            if (choices != null && choices.length() > 0) {
                JSONObject first = choices.getJSONObject(0);
                JSONObject message = first.optJSONObject("message");
                if (message != null) {
                    String mc = extractMessageContent(message);
                    if (mc != null && !mc.isEmpty()) return mc;
                }
                String text = optText(first, "text");
                if (text != null && !text.isEmpty()) return text;
            }
            String outputText = optText(obj, "output_text");
            if (outputText != null && !outputText.isEmpty()) return outputText;
            String content = optText(obj, "content");
            if (content != null && !content.isEmpty()) return content;
            String reply = optText(obj, "reply");
            if (reply != null && !reply.isEmpty()) return reply;
        } catch (Exception ignored) {
            // 非 JSON 内容
        }
        return null;
    }

    /** 提取 message.content（兼容纯字符串与多段 content 数组） */
    private static String extractMessageContent(JSONObject message) {
        String direct = optText(message, "content");
        if (direct != null) return direct;
        JSONArray parts = message.optJSONArray("content");
        if (parts != null && parts.length() > 0) {
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < parts.length(); i++) {
                Object part = parts.opt(i);
                if (part instanceof String) {
                    sb.append((String) part);
                } else if (part instanceof JSONObject) {
                    String t = optText((JSONObject) part, "text");
                    if (t != null) sb.append(t);
                }
            }
            if (sb.length() > 0) return sb.toString();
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

    private void emitDoneWithError(StreamSlot slot, boolean includeRequestId, String message) {
        if (!isSlotActive(slot)) return;
        try {
            JSObject ev = new JSObject();
            if (includeRequestId) ev.put("requestId", slot.requestId);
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
        String low = m.toLowerCase(Locale.ROOT);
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
        for (String key : activeSlots.keySet()) {
            StreamSlot slot = activeSlots.remove(key);
            if (slot != null) {
                slot.cancelled.set(true);
                HttpURLConnection conn = slot.conn;
                slot.conn = null;
                if (conn != null) {
                    try { conn.disconnect(); } catch (Exception ignored) { }
                }
            }
        }
        worker.shutdownNow();
        metaWorker.shutdownNow();
        super.handleOnDestroy();
    }
}
