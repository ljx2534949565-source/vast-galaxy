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
  isValidApiBase,
  isValidApiKey,
  normalizeApiKey,
  resolveModelsEndpoint,
  type AiConfig
} from '@/utils/ai';
import { buildRequestBody, resolveEndpoint } from '@/utils/chat';
import type { ChatTurn } from '@/utils/chat';

interface CloudTokenEvent {
  text?: string;
  done?: boolean;
  error?: string;
  finishReason?: string;
  truncated?: boolean;
}

interface CloudStreamPluginApi {
  stream(options: {
    url: string;
    headers: Record<string, string>;
    body: Record<string, unknown>;
  }): Promise<{ text?: string; finishReason?: string; truncated?: boolean }>;
  fetchModels(options: {
    url: string;
    headers: Record<string, string>;
  }): Promise<{ status?: number; body?: string }>;
  cancel(): Promise<{ ok?: boolean }>;
  addListener(eventName: string, listener: (event: CloudTokenEvent) => void): { remove: () => void };
}

const CloudStream = registerPlugin<CloudStreamPluginApi>('CloudStream');

function native(): boolean {
  return typeof window !== 'undefined' && !!Capacitor?.isNativePlatform?.();
}

/**
 * 从一段 SSE 文本块里抽所有增量文本与最新 finish_reason（H5 兜底用）。
 * 一个 chunk 里可能有多行 `data:`，也可能被网络切断成半行——
 * 调用方负责把半行缓存起来，下次拼上再解析。
 */
export function parseSseChunk(chunk: string): { text: string; done: boolean; finishReason?: string } {
  let text = '';
  let done = false;
  let finishReason: string | undefined;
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
        if (delta && typeof delta.content === 'string') piece = delta.content;
        else if (delta && typeof delta.text === 'string') piece = delta.text;
        else if (typeof first?.text === 'string') piece = first.text;
      }
      if (!piece && typeof obj.content === 'string') piece = obj.content;
      if (!piece && typeof obj.reply === 'string') piece = obj.reply;
      text += piece;
    } catch {
      // 半行或注释，忽略；调用方的缓存会处理跨 chunk 的半行
    }
  }
  return finishReason ? { text, done, finishReason } : { text, done };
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
}

/**
 * 发起云端流式请求，边收边回调 onChunk(piece, fullText)。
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
  const body = buildRequestBody(messages, config.model, systemPrompt, true, options?.maxTokens);

  if (native()) {
    let full = '';
    let eventFinishReason: string | undefined;
    let eventTruncated = false;
    let handle: { remove: () => void } | null = null;
    try {
      handle = CloudStream.addListener('cloudToken', (event: CloudTokenEvent) => {
        if (!event) return;
        if (typeof event.finishReason === 'string' && event.finishReason.trim() && event.finishReason.trim().toLowerCase() !== 'null') {
          eventFinishReason = event.finishReason.trim();
        }
        if (event.truncated === true) {
          eventTruncated = true;
        }
        if (event.text) {
          full += event.text;
          onChunk(event.text, full);
        }
      });
      const res = await CloudStream.stream({
        url: endpoint.url,
        headers: endpoint.headers,
        body: body as unknown as Record<string, unknown>
      });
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
      const message = (e as Error)?.message || '流式请求失败';
      // 接口不支持流时给一个明确的降级提示
      const hint = /stream|sse|400|not support/i.test(message)
        ? `${message}（这个接口可能不支持流式，请换支持 stream 的服务）`
        : message;
      return { ok: false, text: full, error: hint };
    } finally {
      if (handle) {
        try { handle.remove(); } catch { /* 忽略 */ }
      }
    }
  }

  // ── H5 兜底：fetch 读 ReadableStream ──
  let full = '';
  let finishReason: string | undefined;
  try {
    const response = await fetch(endpoint.url, {
      method: 'POST',
      headers: { ...endpoint.headers, Accept: 'text/event-stream' },
      body: JSON.stringify(body)
    });
    if (!response.ok || !response.body) {
      return { ok: false, text: '', error: `请求失败（${response.status}）` };
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const cut = buffer.lastIndexOf('\n');
      if (cut < 0) continue;
      const complete = buffer.slice(0, cut + 1);
      buffer = buffer.slice(cut + 1);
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
      const parsed = parseSseChunk(buffer);
      if (parsed.finishReason) finishReason = parsed.finishReason;
      if (parsed.text) {
        full += parsed.text;
        onChunk(parsed.text, full);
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
    const message = (e as Error)?.message || '流式请求失败';
    return {
      ok: false,
      text: full,
      error: /cors|failed to fetch|networkerror/i.test(message)
        ? '浏览器调试受跨域限制，装到手机上即可正常流式。'
        : message
    };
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

/** 取消当前流（切模型/清空对话时调用） */
export async function cancelCloudStream(): Promise<void> {
  if (!native()) return;
  try { await CloudStream.cancel(); } catch { /* 忽略 */ }
}
