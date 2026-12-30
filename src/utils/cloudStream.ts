/**
 * 云端流式对话封装。
 *
 * 原生（Capacitor）：走 CloudStreamPlugin，用 HttpURLConnection 逐行读 SSE，
 *   通过 cloudToken 事件把增量推回来，不受 CORS 限制。
 * H5 / 浏览器：走 fetch + ReadableStream 自己解析 SSE，便于本地调试；
 *   若接口不支持 CORS 会失败，由上层降级提示。
 */
import { Capacitor, registerPlugin } from '@capacitor/core';
import {
  isUnsupportedReasoningParamError,
  isValidApiBase,
  isValidApiKey,
  normalizeApiKey,
  resolveModelsEndpoint,
  stripReasoningEffortParams,
  type AiConfig
} from '@/utils/ai';
import { buildRequestBody, parseReply, resolveEndpoint } from '@/utils/chat';
import type { ChatTurn } from '@/utils/chat';

export const DEFAULT_STREAM_TIMEOUT_MS = 95000;
export const DEFAULT_VISION_STREAM_TIMEOUT_MS = 120000;

export interface StreamToolCall {
  id?: string;
  type?: string;
  function: {
    name: string;
    arguments: string;
  };
}

export interface StreamToolCallDelta {
  index: number;
  id?: string;
  type?: string;
  function?: {
    name?: string;
    arguments?: string;
  };
}

interface CloudTokenEvent {
  requestId?: string;
  text?: string;
  done?: boolean;
  error?: string;
  finishReason?: string;
  truncated?: boolean;
  hasToolCalls?: boolean;
}

interface CloudStreamPluginApi {
  stream(options: {
    url: string;
    headers: Record<string, string>;
    body: Record<string, unknown>;
    requestId?: string;
  }): Promise<{ text?: string; toolCalls?: StreamToolCall[]; finishReason?: string; truncated?: boolean }>;
  fetchModels(options: {
    url: string;
    headers: Record<string, string>;
  }): Promise<{ status?: number; body?: string }>;
  cancel(options?: { requestId?: string }): Promise<{ ok?: boolean }>;
  addListener(eventName: string, listener: (event: CloudTokenEvent) => void): { remove: () => void };
}

let nativeStreamIdSeq = 0;

const CloudStream = registerPlugin<CloudStreamPluginApi>('CloudStream');

function native(): boolean {
  return typeof window !== 'undefined' && !!Capacitor?.isNativePlatform?.();
}

/**
 * 从一段 SSE 文本块里抽所有增量文本、delta.tool_calls 分片与最新 finish_reason（H5 兜底用）。
 * 一个 chunk 里可能有多行 `data:`，也可能被网络切断成半行——
 * 调用方负责把半行缓存起来，下次拼上再解析。
 */
export function parseSseChunk(chunk: string): {
  text: string;
  done: boolean;
  finishReason?: string;
  toolCallDeltas?: StreamToolCallDelta[];
} {
  let text = '';
  let done = false;
  let finishReason: string | undefined;
  const toolCallDeltas: StreamToolCallDelta[] = [];
  for (const line of chunk.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('data:')) continue;
    const data = trimmed.substring(5).trim();
    if (data === '[DONE]') {
      done = true;
      continue;
    }
    if (!data) continue;
    try {
      const obj = JSON.parse(data) as Record<string, unknown>;
      const choices = obj.choices as Array<Record<string, unknown>> | undefined;
      let piece = '';
      if (Array.isArray(choices) && choices.length) {
        const first = choices[0];
        const rawReason = first?.finish_reason;
        if (typeof rawReason === 'string') {
          const reason = rawReason.trim();
          if (reason && reason.toLowerCase() !== 'null') {
            finishReason = reason;
          }
        }
        const delta = first?.delta as Record<string, unknown> | undefined;
        const message = first?.message as Record<string, unknown> | undefined;
        if (delta && typeof delta.content === 'string') piece = delta.content;
        else if (delta && typeof delta.text === 'string') piece = delta.text;
        else if (typeof first?.text === 'string') piece = first.text;

        const rawToolCalls = Array.isArray(delta?.tool_calls)
          ? delta.tool_calls
          : Array.isArray(message?.tool_calls)
            ? message.tool_calls
            : null;
        if (rawToolCalls) {
          rawToolCalls.forEach((rawItem, pos) => {
            if (!rawItem || typeof rawItem !== 'object') return;
            const tc = rawItem as Record<string, unknown>;
            const index = typeof tc.index === 'number' && Number.isInteger(tc.index) && tc.index >= 0
              ? tc.index
              : pos;
            const fnRaw = tc.function && typeof tc.function === 'object'
              ? (tc.function as Record<string, unknown>)
              : null;
            const fnName = typeof fnRaw?.name === 'string' ? fnRaw.name : undefined;
            let fnArgs: string | undefined;
            if (typeof fnRaw?.arguments === 'string') {
              fnArgs = fnRaw.arguments;
            } else if (fnRaw?.arguments && typeof fnRaw.arguments === 'object') {
              try {
                fnArgs = JSON.stringify(fnRaw.arguments);
              } catch {
                fnArgs = undefined;
              }
            }
            const deltaEntry: StreamToolCallDelta = {
              index,
              ...(typeof tc.id === 'string' && tc.id ? { id: tc.id } : {}),
              ...(typeof tc.type === 'string' && tc.type ? { type: tc.type } : {}),
              ...(fnName !== undefined || fnArgs !== undefined
                ? {
                  function: {
                    ...(fnName !== undefined ? { name: fnName } : {}),
                    ...(fnArgs !== undefined ? { arguments: fnArgs } : {})
                  }
                }
                : {})
            };
            toolCallDeltas.push(deltaEntry);
          });
        }
      }
      if (!piece && typeof obj.content === 'string') piece = obj.content;
      if (!piece && typeof obj.reply === 'string') piece = obj.reply;
      text += piece;
    } catch {
      // 半行或注释，忽略；调用方的缓存会处理跨 chunk 的半行
    }
  }
  return {
    text,
    done,
    ...(finishReason ? { finishReason } : {}),
    ...(toolCallDeltas.length ? { toolCallDeltas } : {})
  };
}

interface ToolCallAccumulator {
  id: string;
  type: string;
  name: string;
  arguments: string;
}

function mergeToolCallDeltas(
  accMap: Map<number, ToolCallAccumulator>,
  deltas: StreamToolCallDelta[] | undefined
): boolean {
  if (!deltas?.length) return false;
  let updated = false;
  for (const item of deltas) {
    const idx = Number.isInteger(item.index) && item.index >= 0 ? item.index : 0;
    let acc = accMap.get(idx);
    if (!acc) {
      acc = { id: '', type: 'function', name: '', arguments: '' };
      accMap.set(idx, acc);
    }
    if (typeof item.id === 'string' && item.id) {
      acc.id = item.id;
      updated = true;
    }
    if (typeof item.type === 'string' && item.type) {
      acc.type = item.type;
      updated = true;
    }
    if (item.function) {
      if (typeof item.function.name === 'string' && item.function.name) {
        acc.name += item.function.name;
        updated = true;
      }
      if (typeof item.function.arguments === 'string' && item.function.arguments) {
        acc.arguments += item.function.arguments;
        updated = true;
      }
    }
  }
  return updated;
}

function finalizeToolCalls(accMap: Map<number, ToolCallAccumulator>): StreamToolCall[] {
  if (!accMap.size) return [];
  const entries = [...accMap.entries()].sort((a, b) => a[0] - b[0]);
  const out: StreamToolCall[] = [];
  entries.forEach(([, acc], seq) => {
    const name = acc.name.trim();
    if (!name) return;
    out.push({
      id: acc.id.trim() || `call_${seq}`,
      type: acc.type.trim() || 'function',
      function: {
        name,
        arguments: acc.arguments
      }
    });
  });
  return out;
}

function normalizeRawToolCalls(raw: unknown): StreamToolCall[] {
  if (!Array.isArray(raw)) return [];
  const out: StreamToolCall[] = [];
  raw.forEach((entry, seq) => {
    if (!entry || typeof entry !== 'object') return;
    const item = entry as Record<string, unknown>;
    const fn = item.function && typeof item.function === 'object'
      ? (item.function as Record<string, unknown>)
      : null;
    const name = typeof fn?.name === 'string'
      ? fn.name.trim()
      : typeof item.name === 'string'
        ? item.name.trim()
        : '';
    if (!name) return;
    let argsStr = '';
    const rawArgs = fn ? fn.arguments : item.arguments;
    if (typeof rawArgs === 'string') {
      argsStr = rawArgs;
    } else if (rawArgs && typeof rawArgs === 'object') {
      try {
        argsStr = JSON.stringify(rawArgs);
      } catch {
        argsStr = '{}';
      }
    }
    out.push({
      id: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `call_${seq}`,
      type: typeof item.type === 'string' && item.type.trim() ? item.type.trim() : 'function',
      function: {
        name,
        arguments: argsStr
      }
    });
  });
  return out;
}

function extractToolCallsFromNonSse(payload: unknown): StreamToolCall[] {
  if (!payload || typeof payload !== 'object') return [];
  const choices = (payload as Record<string, unknown>).choices;
  if (!Array.isArray(choices) || !choices.length) return [];
  const first = choices[0] as Record<string, unknown> | undefined;
  const message = first?.message as Record<string, unknown> | undefined;
  return normalizeRawToolCalls(message?.tool_calls);
}

export interface StreamAgentResult {
  ok: boolean;
  text: string;
  toolCalls?: StreamToolCall[];
  finishReason?: string;
  truncated?: boolean;
  status?: number;
  error?: string;
}

export interface StreamAgentCallbacks {
  onChunk?: (piece: string, full: string) => void;
  onToolCallStart?: () => void;
}

export interface StreamAgentOptions {
  requestId?: string;
  timeoutMs?: number;
  signal?: AbortSignal;
}

export interface StreamResult {
  ok: boolean;
  text: string;
  finishReason?: string;
  truncated?: boolean;
  error?: string;
}

export interface StreamChatOptions {
  maxTokens?: number;
  /** 可选原生并发流槽位 ID（多会话并发续跑时按 sessionId 隔离，不互相掐断） */
  requestId?: string;
  /** 流式无首字/总超时硬熔断（毫秒），默认 95000（含图片多模态时默认放宽至 120000） */
  timeoutMs?: number;
  /** 是否允许发送多模态 image_url 载荷 */
  visionEnabled?: boolean;
  /** 图片 imageId -> dataUrl 映射表 */
  imageDataUrls?: ReadonlyMap<string, string> | Record<string, string>;
}

function bodyContainsImageUrl(body: Record<string, unknown>): boolean {
  const msgs = body.messages;
  if (!Array.isArray(msgs)) return false;
  return msgs.some((msg) => {
    const content = (msg as Record<string, unknown>)?.content;
    return Array.isArray(content) && content.some(
      (part) => part && typeof part === 'object' && (part as Record<string, unknown>).type === 'image_url'
    );
  });
}

/**
 * 发起云端流式请求，边收边回调 onChunk(piece, fullText)。
 * 原生与 H5 均加 JS 层硬超时熔断，超时主动 cancelCloudStream() 并明确返回可读错误，防止原生卡死。
 * @returns 全文、截断状态与成功状态；失败时 error 给上层显示。
 */
export async function streamChat(
  config: AiConfig,
  messages: ChatTurn[],
  systemPrompt: string,
  onChunk: (piece: string, full: string) => void,
  options?: StreamChatOptions
): Promise<StreamResult> {
  const endpoint = resolveEndpoint(config);
  if (!endpoint) {
    return { ok: false, text: '', error: '还没配置好：需要打开联网、填好接口地址和 Key。' };
  }
  const body = buildRequestBody(
    messages,
    config.model,
    systemPrompt,
    true,
    options?.maxTokens,
    { reasoningEffort: config.reasoningEffort, apiBase: config.apiBase },
    options?.visionEnabled !== undefined || options?.imageDataUrls !== undefined
      ? { visionEnabled: options.visionEnabled, imageDataUrls: options.imageDataUrls }
      : undefined
  );
  const hasImages = bodyContainsImageUrl(body);
  const defaultTimeout = hasImages ? DEFAULT_VISION_STREAM_TIMEOUT_MS : DEFAULT_STREAM_TIMEOUT_MS;
  const timeoutMs = Number.isFinite(Number(options?.timeoutMs)) && Number(options?.timeoutMs) > 0
    ? Number(options?.timeoutMs)
    : defaultTimeout;

  if (native()) {
    const requestId = (typeof options?.requestId === 'string' && options.requestId.trim())
      ? options.requestId.trim()
      : `stream_${Date.now()}_${++nativeStreamIdSeq}`;
    let full = '';
    let eventFinishReason: string | undefined;
    let eventTruncated = false;
    let handle: { remove: () => void } | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let timedOut = false;

    const cleanupTimer = () => {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
    };

    try {
      const timeoutPromise = new Promise<never>((_, reject) => {
        const arm = () => {
          cleanupTimer();
          timer = setTimeout(() => {
            timedOut = true;
            void cancelCloudStream(requestId);
            reject(new Error('流式请求超时，请检查网络后重试。'));
          }, timeoutMs);
        };
        arm();
        handle = CloudStream.addListener('cloudToken', (event: CloudTokenEvent) => {
          if (!event || timedOut) return;
          if (event.requestId && event.requestId !== requestId) return;
          if (typeof event.finishReason === 'string' && event.finishReason.trim() && event.finishReason.trim().toLowerCase() !== 'null') {
            eventFinishReason = event.finishReason.trim();
          }
          if (event.truncated === true) {
            eventTruncated = true;
          }
          if (event.text) {
            // 持续吐字时刷新空闲熔断计时，既防无首字/半路断流卡死，又不误杀正常长文
            arm();
            full += event.text;
            onChunk(event.text, full);
          }
        });
      });

      let res: { text?: string; finishReason?: string; truncated?: boolean };
      try {
        res = await Promise.race([
          CloudStream.stream({
            url: endpoint.url,
            headers: endpoint.headers,
            body: body as unknown as Record<string, unknown>,
            requestId
          }),
          timeoutPromise
        ]);
      } catch (firstErr) {
        const firstMsg = (firstErr as Error)?.message || '';
        const hasReasoningParam = 'reasoning_effort' in body || 'thinking' in body;
        if (
          !timedOut
          && !full
          && hasReasoningParam
          && isUnsupportedReasoningParamError(400, firstMsg)
        ) {
          res = await Promise.race([
            CloudStream.stream({
              url: endpoint.url,
              headers: endpoint.headers,
              body: stripReasoningEffortParams(body),
              requestId
            }),
            timeoutPromise
          ]);
        } else {
          throw firstErr;
        }
      }

      const final = typeof res?.text === 'string' && res.text ? res.text : full;
      const finishReason = (typeof res?.finishReason === 'string' && res.finishReason.trim() && res.finishReason.trim().toLowerCase() !== 'null')
        ? res.finishReason.trim()
        : eventFinishReason;
      const truncated = res?.truncated === true || eventTruncated || finishReason?.toLowerCase() === 'length';
      return {
        ok: true,
        text: final,
        ...(finishReason ? { finishReason } : {}),
        truncated
      };
    } catch (e) {
      if (timedOut) {
        return {
          ok: false,
          text: full,
          error: '流式请求超时，已自动中断，请点击重试。'
        };
      }
      const message = (e as Error)?.message || '流式请求失败';
      // 接口不支持流时给一个明确的降级提示
      const hint = /stream|sse|400|not support/i.test(message)
        ? `${message}（这个接口可能不支持流式，请换支持 stream 的服务）`
        : message;
      return { ok: false, text: full, error: hint };
    } finally {
      cleanupTimer();
      if (handle) {
        try { (handle as { remove: () => void }).remove(); } catch { /* 忽略 */ }
      }
    }
  }

  // ── H5 兜底：fetch 读 ReadableStream（同样受 JS 硬超时熔断 + 非 SSE JSON 兼容） ──
  let full = '';
  let finishReason: string | undefined;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const armH5Timer = () => {
    if (timer !== null) clearTimeout(timer);
    if (controller) {
      timer = setTimeout(() => controller.abort(), timeoutMs);
    }
  };
  armH5Timer();

  try {
    let response = await fetch(endpoint.url, {
      method: 'POST',
      headers: { ...endpoint.headers, Accept: 'text/event-stream, application/json' },
      body: JSON.stringify(body),
      signal: controller?.signal
    });
    if (!response.ok && ('reasoning_effort' in body || 'thinking' in body)) {
      const errText = await response.clone().text().catch(() => '');
      if (isUnsupportedReasoningParamError(response.status, errText)) {
        response = await fetch(endpoint.url, {
          method: 'POST',
          headers: { ...endpoint.headers, Accept: 'text/event-stream, application/json' },
          body: JSON.stringify(stripReasoningEffortParams(body)),
          signal: controller?.signal
        });
      }
    }
    if (!response.ok) {
      return { ok: false, text: '', error: `请求失败（${response.status}）` };
    }

    const contentType = (response.headers?.get?.('content-type') || '').toLowerCase();
    if (contentType.includes('application/json') && !contentType.includes('text/event-stream')) {
      const rawJson = await response.text();
      try {
        const parsedObj = JSON.parse(rawJson) as Record<string, unknown>;
        const choices = Array.isArray(parsedObj?.choices) ? parsedObj.choices : [];
        const rawFr = (choices[0] as Record<string, unknown> | undefined)?.finish_reason;
        if (typeof rawFr === 'string' && rawFr.trim() && rawFr.trim().toLowerCase() !== 'null') {
          finishReason = rawFr.trim();
        }
        const text = parseReply(parsedObj);
        if (text) {
          full = text;
          onChunk(text, full);
        }
      } catch {
        // 回落为空
      }
      return {
        ok: Boolean(full),
        text: full,
        ...(finishReason ? { finishReason } : {}),
        truncated: finishReason?.toLowerCase() === 'length',
        ...(!full ? { error: '接口返回了空内容，请重试。' } : {})
      };
    }

    if (!response.body) {
      return { ok: false, text: '', error: `请求失败（${response.status}）` };
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let rawFallback = '';
    let sawSseData = false;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      armH5Timer();
      const decoded = decoder.decode(value, { stream: true });
      buffer += decoded;
      if (!sawSseData && rawFallback.length < 512 * 1024) {
        rawFallback += decoded;
      }
      const cut = buffer.lastIndexOf('\n');
      if (cut < 0) continue;
      const complete = buffer.slice(0, cut + 1);
      buffer = buffer.slice(cut + 1);
      if (/^\s*data:/m.test(complete)) sawSseData = true;
      const parsed = parseSseChunk(complete);
      if (parsed.finishReason) finishReason = parsed.finishReason;
      if (parsed.text) {
        full += parsed.text;
        onChunk(parsed.text, full);
      }
      if (parsed.done) break;
    }
    // 处理尾部残留
    if (buffer.trim()) {
      if (/^\s*data:/m.test(buffer)) sawSseData = true;
      const parsed = parseSseChunk(buffer);
      if (parsed.finishReason) finishReason = parsed.finishReason;
      if (parsed.text) {
        full += parsed.text;
        onChunk(parsed.text, full);
      }
    }
    // 兼容非 SSE 代理响应：无 data: 行但返回整段 JSON
    if (!sawSseData && !full && rawFallback.trim()) {
      try {
        const parsedObj = JSON.parse(rawFallback.trim()) as Record<string, unknown>;
        const choices = Array.isArray(parsedObj?.choices) ? parsedObj.choices : [];
        const rawFr = (choices[0] as Record<string, unknown> | undefined)?.finish_reason;
        if (typeof rawFr === 'string' && rawFr.trim() && rawFr.trim().toLowerCase() !== 'null') {
          finishReason = rawFr.trim();
        }
        const text = parseReply(parsedObj);
        if (text) {
          full = text;
          onChunk(text, full);
        }
      } catch {
        // 忽略非 JSON
      }
    }
    const truncated = finishReason?.toLowerCase() === 'length';
    return {
      ok: true,
      text: full,
      ...(finishReason ? { finishReason } : {}),
      truncated
    };
  } catch (e) {
    const err = e as Error;
    if (err?.name === 'AbortError') {
      return { ok: false, text: full, error: '流式请求超时，已自动中断，请点击重试。' };
    }
    const message = err?.message || '流式请求失败';
    return {
      ok: false,
      text: full,
      error: /cors|failed to fetch|networkerror/i.test(message)
        ? '浏览器调试受跨域限制，装到手机上即可正常流式。'
        : message
    };
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
}

export interface FetchModelsResult {
  ok: boolean;
  models: string[];
  error?: string;
}

/** 兼容解析 OpenAI {data:[{id}]}、Gemini {models:[{name}]} 及纯字符串数组 */
export function parseModelsResponse(payload: unknown): string[] {
  let rawItems: unknown[] = [];
  if (Array.isArray(payload)) {
    rawItems = payload;
  } else if (payload && typeof payload === 'object') {
    const obj = payload as Record<string, unknown>;
    if (Array.isArray(obj.data)) rawItems = obj.data;
    else if (Array.isArray(obj.models)) rawItems = obj.models;
  }
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of rawItems) {
    let id = '';
    if (typeof item === 'string') {
      id = item.trim();
    } else if (item && typeof item === 'object') {
      const record = item as Record<string, unknown>;
      if (typeof record.id === 'string') id = record.id.trim();
      else if (typeof record.name === 'string') id = record.name.trim();
    }
    if (!id) continue;
    id = id.replace(/^models\//i, '');
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out.sort((a, b) => a.localeCompare(b));
}

/**
 * 拉取云端服务商可用模型列表。
 * 严守 networkEnabled === true 约束：联网开关关闭时绝不发起任何网络请求。
 */
export async function fetchCloudModels(
  apiBase: string,
  apiKey: string,
  networkEnabled: boolean
): Promise<FetchModelsResult> {
  if (networkEnabled !== true) {
    return { ok: false, models: [], error: '联网开关未开启，请先打开联网开关再拉取模型列表。' };
  }
  const baseCheck = isValidApiBase(apiBase);
  if (!baseCheck.ok) {
    return { ok: false, models: [], error: baseCheck.reason };
  }
  const keyCheck = isValidApiKey(apiKey);
  if (!keyCheck.ok) {
    return { ok: false, models: [], error: keyCheck.reason };
  }

  const url = resolveModelsEndpoint(apiBase);
  const headers: Record<string, string> = {
    Accept: 'application/json',
    Authorization: `Bearer ${normalizeApiKey(apiKey)}`
  };

  try {
    let rawBody = '';
    if (native()) {
      const res = await CloudStream.fetchModels({ url, headers });
      rawBody = typeof res?.body === 'string' ? res.body : '';
    } else {
      const response = await fetch(url, { method: 'GET', headers });
      if (!response.ok) {
        return { ok: false, models: [], error: `拉取模型失败（${response.status}）` };
      }
      rawBody = await response.text();
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawBody);
    } catch {
      return { ok: false, models: [], error: '模型列表接口返回了非 JSON 内容。' };
    }
    const models = parseModelsResponse(parsed);
    if (!models.length) {
      return { ok: false, models: [], error: '接口返回成功，但没有解析到可用模型。' };
    }
    return { ok: true, models };
  } catch (e) {
    const message = (e as Error)?.message || '拉取模型列表失败';
    return {
      ok: false,
      models: [],
      error: /cors|failed to fetch|networkerror/i.test(message)
        ? '浏览器调试受跨域限制，装到手机上即可拉取模型列表。'
        : message
    };
  }
}

/**
 * 面向 Agent 多轮工具循环的全线真流式通道：
 * - 强制以 stream: true 走原生 CloudStream.stream 或 H5 fetch + ReadableStream；
 * - 实时回调 onChunk(piece, full) 吐字，同时按 index 增量拼装 delta.tool_calls 并在首帧回调 onToolCallStart()；
 * - 支持 reasoning_effort/thinking 不支持时自动剥离重试、AbortSignal 主动取消、以及非 SSE JSON 兼容解析。
 */
export async function streamAgentRequest(
  config: AiConfig,
  rawBody: Record<string, unknown>,
  callbacks?: StreamAgentCallbacks,
  options?: StreamAgentOptions
): Promise<StreamAgentResult> {
  const endpoint = resolveEndpoint(config);
  if (!endpoint) {
    return { ok: false, text: '', error: '还没配置好：需要打开联网、填好接口地址和 Key。' };
  }
  if (options?.signal?.aborted) {
    return { ok: false, text: '', error: '已停止生成' };
  }

  const body: Record<string, unknown> = { ...rawBody, stream: true };
  const hasImages = bodyContainsImageUrl(body);
  const defaultTimeout = hasImages ? DEFAULT_VISION_STREAM_TIMEOUT_MS : DEFAULT_STREAM_TIMEOUT_MS;
  const timeoutMs = Number.isFinite(Number(options?.timeoutMs)) && Number(options?.timeoutMs) > 0
    ? Number(options?.timeoutMs)
    : defaultTimeout;

  const extractNativeHttpStatus = (err: unknown): number | undefined => {
    const rec = err as { code?: unknown; message?: unknown } | null;
    const code = typeof rec?.code === 'string' ? rec.code : '';
    const codeMatch = /^HTTP_(\d{3})$/.exec(code);
    if (codeMatch) return Number(codeMatch[1]);
    const msg = typeof rec?.message === 'string' ? rec.message : '';
    const msgMatch = /（(\d{3})）|\((\d{3})\)/.exec(msg);
    if (msgMatch) return Number(msgMatch[1] || msgMatch[2]);
    return undefined;
  };

  if (native()) {
    const requestId = (typeof options?.requestId === 'string' && options.requestId.trim())
      ? options.requestId.trim()
      : `agent_${Date.now()}_${++nativeStreamIdSeq}`;
    let full = '';
    let eventFinishReason: string | undefined;
    let eventTruncated = false;
    let toolCallNotified = false;
    let handle: { remove: () => void } | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let timedOut = false;
    let userAborted = false;
    let removeAbortListener: (() => void) | null = null;

    const cleanupTimer = () => {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
    };

    try {
      const controlPromise = new Promise<never>((_, reject) => {
        const arm = () => {
          cleanupTimer();
          timer = setTimeout(() => {
            timedOut = true;
            void cancelCloudStream(requestId);
            reject(new Error('流式请求超时，请检查网络后重试。'));
          }, timeoutMs);
        };
        arm();
        if (options?.signal) {
          const onAbort = () => {
            userAborted = true;
            cleanupTimer();
            void cancelCloudStream(requestId);
            reject(new Error('已停止生成'));
          };
          if (options.signal.aborted) {
            onAbort();
            return;
          }
          options.signal.addEventListener('abort', onAbort, { once: true });
          removeAbortListener = () => options.signal?.removeEventListener('abort', onAbort);
        }
        handle = CloudStream.addListener('cloudToken', (event: CloudTokenEvent) => {
          if (!event || timedOut || userAborted) return;
          if (event.requestId && event.requestId !== requestId) return;
          if (
            typeof event.finishReason === 'string'
            && event.finishReason.trim()
            && event.finishReason.trim().toLowerCase() !== 'null'
          ) {
            eventFinishReason = event.finishReason.trim();
          }
          if (event.truncated === true) {
            eventTruncated = true;
          }
          if (event.hasToolCalls === true && !toolCallNotified) {
            toolCallNotified = true;
            arm();
            callbacks?.onToolCallStart?.();
          }
          if (event.text) {
            arm();
            full += event.text;
            callbacks?.onChunk?.(event.text, full);
          }
        });
      });

      let res: { text?: string; toolCalls?: StreamToolCall[]; finishReason?: string; truncated?: boolean };
      try {
        res = await Promise.race([
          CloudStream.stream({
            url: endpoint.url,
            headers: endpoint.headers,
            body,
            requestId
          }),
          controlPromise
        ]);
      } catch (firstErr) {
        const firstMsg = (firstErr as Error)?.message || '';
        const status = extractNativeHttpStatus(firstErr) ?? 400;
        const hasReasoningParam = 'reasoning_effort' in body || 'thinking' in body;
        if (
          !timedOut
          && !userAborted
          && !full
          && !toolCallNotified
          && hasReasoningParam
          && isUnsupportedReasoningParamError(status, firstMsg)
        ) {
          res = await Promise.race([
            CloudStream.stream({
              url: endpoint.url,
              headers: endpoint.headers,
              body: stripReasoningEffortParams(body),
              requestId
            }),
            controlPromise
          ]);
        } else {
          throw firstErr;
        }
      }

      const finalText = typeof res?.text === 'string' && res.text ? res.text : full;
      const toolCalls = normalizeRawToolCalls(res?.toolCalls);
      if (toolCalls.length > 0 && !toolCallNotified) {
        toolCallNotified = true;
        callbacks?.onToolCallStart?.();
      }
      const finishReason = (
        typeof res?.finishReason === 'string'
        && res.finishReason.trim()
        && res.finishReason.trim().toLowerCase() !== 'null'
      )
        ? res.finishReason.trim()
        : eventFinishReason;
      const truncated = res?.truncated === true || eventTruncated || finishReason?.toLowerCase() === 'length';
      return {
        ok: true,
        text: finalText,
        ...(toolCalls.length ? { toolCalls } : {}),
        ...(finishReason ? { finishReason } : {}),
        truncated
      };
    } catch (e) {
      if (userAborted) {
        return { ok: false, text: full, error: '已停止生成' };
      }
      if (timedOut) {
        return {
          ok: false,
          text: full,
          error: '流式请求超时，已自动中断，请点击重试。'
        };
      }
      const status = extractNativeHttpStatus(e);
      const message = (e as Error)?.message || '流式请求失败';
      return {
        ok: false,
        text: full,
        ...(status ? { status } : {}),
        error: message
      };
    } finally {
      cleanupTimer();
      const detachAbort = removeAbortListener as (() => void) | null;
      if (detachAbort) {
        try { detachAbort(); } catch { /* 忽略 */ }
      }
      if (handle) {
        try { (handle as { remove: () => void }).remove(); } catch { /* 忽略 */ }
      }
    }
  }

  // ── H5 通道：fetch + ReadableStream，同时支持 delta.content 与 delta.tool_calls 增量拼装 ──
  let full = '';
  let finishReason: string | undefined;
  let toolCallNotified = false;
  const toolCallMap = new Map<number, ToolCallAccumulator>();
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let timedOut = false;
  let userAborted = false;

  const onExternalAbort = () => {
    userAborted = true;
    controller?.abort();
  };
  if (options?.signal) {
    options.signal.addEventListener('abort', onExternalAbort, { once: true });
  }

  const armH5Timer = () => {
    if (timer !== null) clearTimeout(timer);
    if (controller) {
      timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, timeoutMs);
    }
  };
  armH5Timer();

  const handleDeltas = (deltas: StreamToolCallDelta[] | undefined) => {
    if (mergeToolCallDeltas(toolCallMap, deltas) && !toolCallNotified) {
      toolCallNotified = true;
      callbacks?.onToolCallStart?.();
    }
  };

  try {
    let response = await fetch(endpoint.url, {
      method: 'POST',
      headers: { ...endpoint.headers, Accept: 'text/event-stream, application/json' },
      body: JSON.stringify(body),
      signal: controller?.signal
    });
    if (!response.ok && ('reasoning_effort' in body || 'thinking' in body)) {
      const errText = await response.clone().text().catch(() => '');
      if (isUnsupportedReasoningParamError(response.status, errText)) {
        response = await fetch(endpoint.url, {
          method: 'POST',
          headers: { ...endpoint.headers, Accept: 'text/event-stream, application/json' },
          body: JSON.stringify(stripReasoningEffortParams(body)),
          signal: controller?.signal
        });
      }
    }
    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      const snippet = errText.replace(/\s+/g, ' ').trim().slice(0, 120);
      return {
        ok: false,
        text: '',
        status: response.status,
        error: `请求失败（${response.status}）${snippet ? `：${snippet}` : ''}`
      };
    }

    const contentType = (response.headers?.get?.('content-type') || '').toLowerCase();
    if (contentType.includes('application/json') && !contentType.includes('text/event-stream')) {
      const rawJson = await response.text();
      let toolCalls: StreamToolCall[] = [];
      try {
        const parsedObj = JSON.parse(rawJson) as Record<string, unknown>;
        const choices = Array.isArray(parsedObj?.choices) ? parsedObj.choices : [];
        const rawFr = (choices[0] as Record<string, unknown> | undefined)?.finish_reason;
        if (typeof rawFr === 'string' && rawFr.trim() && rawFr.trim().toLowerCase() !== 'null') {
          finishReason = rawFr.trim();
        }
        const text = parseReply(parsedObj);
        if (text) {
          full = text;
          callbacks?.onChunk?.(text, full);
        }
        toolCalls = extractToolCallsFromNonSse(parsedObj);
        if (toolCalls.length > 0 && !toolCallNotified) {
          toolCallNotified = true;
          callbacks?.onToolCallStart?.();
        }
      } catch {
        // 回落为空
      }
      const ok = Boolean(full || toolCalls.length > 0);
      return {
        ok,
        text: full,
        ...(toolCalls.length ? { toolCalls } : {}),
        ...(finishReason ? { finishReason } : {}),
        truncated: finishReason?.toLowerCase() === 'length',
        status: response.status,
        ...(!ok ? { error: '接口返回了空内容，请重试。' } : {})
      };
    }

    if (!response.body) {
      return { ok: false, text: '', status: response.status, error: `请求失败（${response.status}）` };
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let rawFallback = '';
    let sawSseData = false;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      armH5Timer();
      const decoded = decoder.decode(value, { stream: true });
      buffer += decoded;
      if (!sawSseData && rawFallback.length < 512 * 1024) {
        rawFallback += decoded;
      }
      const cut = buffer.lastIndexOf('\n');
      if (cut < 0) continue;
      const complete = buffer.slice(0, cut + 1);
      buffer = buffer.slice(cut + 1);
      if (/^\s*data:/m.test(complete)) sawSseData = true;
      const parsed = parseSseChunk(complete);
      if (parsed.finishReason) finishReason = parsed.finishReason;
      handleDeltas(parsed.toolCallDeltas);
      if (parsed.text) {
        full += parsed.text;
        callbacks?.onChunk?.(parsed.text, full);
      }
      if (parsed.done) break;
    }
    if (buffer.trim()) {
      if (/^\s*data:/m.test(buffer)) sawSseData = true;
      const parsed = parseSseChunk(buffer);
      if (parsed.finishReason) finishReason = parsed.finishReason;
      handleDeltas(parsed.toolCallDeltas);
      if (parsed.text) {
        full += parsed.text;
        callbacks?.onChunk?.(parsed.text, full);
      }
    }

    let toolCalls = finalizeToolCalls(toolCallMap);
    // 兼容非 SSE 代理响应：无 data: 行但返回整段 JSON
    if (!sawSseData && !full && toolCalls.length === 0 && rawFallback.trim()) {
      try {
        const parsedObj = JSON.parse(rawFallback.trim()) as Record<string, unknown>;
        const choices = Array.isArray(parsedObj?.choices) ? parsedObj.choices : [];
        const rawFr = (choices[0] as Record<string, unknown> | undefined)?.finish_reason;
        if (typeof rawFr === 'string' && rawFr.trim() && rawFr.trim().toLowerCase() !== 'null') {
          finishReason = rawFr.trim();
        }
        const text = parseReply(parsedObj);
        if (text) {
          full = text;
          callbacks?.onChunk?.(text, full);
        }
        toolCalls = extractToolCallsFromNonSse(parsedObj);
        if (toolCalls.length > 0 && !toolCallNotified) {
          toolCallNotified = true;
          callbacks?.onToolCallStart?.();
        }
      } catch {
        // 忽略非 JSON
      }
    }

    const truncated = finishReason?.toLowerCase() === 'length';
    return {
      ok: true,
      text: full,
      ...(toolCalls.length ? { toolCalls } : {}),
      ...(finishReason ? { finishReason } : {}),
      truncated,
      status: response.status
    };
  } catch (e) {
    const err = e as Error;
    if (userAborted) {
      return { ok: false, text: full, error: '已停止生成' };
    }
    if (timedOut || err?.name === 'AbortError') {
      return { ok: false, text: full, error: '流式请求超时，已自动中断，请点击重试。' };
    }
    const message = err?.message || '流式请求失败';
    return {
      ok: false,
      text: full,
      error: /cors|failed to fetch|networkerror/i.test(message)
        ? '浏览器调试受跨域限制，装到手机上即可正常流式。'
        : message
    };
  } finally {
    if (timer !== null) clearTimeout(timer);
    if (options?.signal) {
      options.signal.removeEventListener('abort', onExternalAbort);
    }
  }
}

/** 取消指定槽位流或全部活跃流（切模型/清空对话/停止单会话时调用） */
export async function cancelCloudStream(requestId?: string): Promise<void> {
  if (!native()) return;
  try {
    await CloudStream.cancel(requestId ? { requestId } : undefined);
  } catch { /* 忽略 */ }
}
