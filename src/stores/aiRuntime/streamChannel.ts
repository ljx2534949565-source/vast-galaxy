import {
  isUnsupportedReasoningParamError,
  stripReasoningEffortParams
} from '@/utils/ai';
import {
  parseToolCallsFromResponse,
  type executeAiToolCall
} from '@/utils/aiAgentTools';
import { describeHttpError, translateNetworkError } from '@/utils/chat';
import type { StreamAgentResult } from '@/utils/cloudStream';
import { makeId } from './sessions';
import {
  CLOUD_JSON_TIMEOUT_MS,
  STREAM_RENDER_THROTTLE_MS,
  type AiChatReceiptItem,
  type ThrottledContentWriter
} from './types';

/** 按 sessionId 严格隔离的运行序列号、追问序列号与中止控制器（禁止全局单变量互相踩踏） */
const sessionRunSeqMap = new Map<string, number>();
const sessionFollowUpSeqMap = new Map<string, number>();
const sessionAbortMap = new Map<string, AbortController>();
const activeCloudStreamSessions = new Set<string>();

export function nextSessionRunSeq(sessionId: string): number {
  const next = (sessionRunSeqMap.get(sessionId) ?? 0) + 1;
  sessionRunSeqMap.set(sessionId, next);
  return next;
}

export function getSessionRunSeq(sessionId: string): number {
  return sessionRunSeqMap.get(sessionId) ?? 0;
}

export function nextSessionFollowUpSeq(sessionId: string): number {
  const next = (sessionFollowUpSeqMap.get(sessionId) ?? 0) + 1;
  sessionFollowUpSeqMap.set(sessionId, next);
  return next;
}

export function getSessionFollowUpSeq(sessionId: string): number {
  return sessionFollowUpSeqMap.get(sessionId) ?? 0;
}

export function clearSessionSeqs(sessionId: string): void {
  sessionRunSeqMap.delete(sessionId);
  sessionFollowUpSeqMap.delete(sessionId);
}

export function setSessionAbort(sessionId: string, controller: AbortController): void {
  sessionAbortMap.set(sessionId, controller);
}

export function clearSessionAbort(sessionId: string, controller: AbortController): void {
  if (sessionAbortMap.get(sessionId) === controller) {
    sessionAbortMap.delete(sessionId);
  }
}

export function abortSessionFetch(sessionId: string): void {
  const controller = sessionAbortMap.get(sessionId);
  if (controller) {
    sessionAbortMap.delete(sessionId);
    try {
      controller.abort();
    } catch {
      // 忽略已中止异常
    }
  }
}

export function markCloudStreamActive(sessionId: string): void {
  activeCloudStreamSessions.add(sessionId);
}

export function unmarkCloudStreamActive(sessionId: string): void {
  activeCloudStreamSessions.delete(sessionId);
}

export function consumeActiveCloudStream(sessionId: string): boolean {
  const had = activeCloudStreamSessions.has(sessionId);
  activeCloudStreamSessions.delete(sessionId);
  return had;
}

/** 32~50ms 批处理节流写回：首字零延迟落地，后续高频 token 按 40ms 合批，结束/出错时立即 flush */
export function createThrottledContentWriter(
  apply: (text: string) => void,
  intervalMs = STREAM_RENDER_THROTTLE_MS
): ThrottledContentWriter {
  let latest: string | null = null;
  let lastAppliedAt = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let disposed = false;

  const flushNow = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    if (disposed || latest === null) return;
    const text = latest;
    latest = null;
    lastAppliedAt = Date.now();
    apply(text);
  };

  return {
    push(text: string) {
      if (disposed) return;
      latest = text;
      const elapsed = Date.now() - lastAppliedAt;
      if (lastAppliedAt === 0 || elapsed >= intervalMs) {
        flushNow();
        return;
      }
      if (timer === null) {
        timer = setTimeout(flushNow, Math.max(16, intervalMs - elapsed));
      }
    },
    flush() {
      flushNow();
    },
    dispose() {
      disposed = true;
      latest = null;
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
    }
  };
}

interface NativeHttp {
  post: (options: Record<string, unknown>) => Promise<{ status?: number; data?: unknown }>;
}

function getNativeHttp(): NativeHttp | null {
  if (typeof window === 'undefined') return null;
  const cap = (window as unknown as {
    Capacitor?: { isNativePlatform?: () => boolean; Plugins?: { CapacitorHttp?: NativeHttp } };
  })?.Capacitor;
  if (!cap?.isNativePlatform?.()) return null;
  return cap.Plugins?.CapacitorHttp ?? null;
}

export async function postCloudJson(
  sessionId: string,
  url: string,
  headers: Record<string, string>,
  body: Record<string, unknown>,
  timeoutMs = CLOUD_JSON_TIMEOUT_MS
): Promise<{ ok: boolean; status?: number; payload?: unknown; error?: string }> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  if (controller) {
    sessionAbortMap.set(sessionId, controller);
  }
  let timedOut = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  try {
    const native = getNativeHttp();
    let status = 0;
    let rawData: unknown = null;
    let rawText = '';

    if (native) {
      const guardPromise = new Promise<never>((_, reject) => {
        const makeAbortError = (msg: string) => {
          const e = new Error(msg);
          e.name = 'AbortError';
          return e;
        };
        timer = setTimeout(() => {
          timedOut = true;
          reject(makeAbortError('请求超时，已自动中断，请点击重试。'));
        }, timeoutMs);
        if (controller) {
          controller.signal.addEventListener(
            'abort',
            () => {
              reject(makeAbortError('已停止生成'));
            },
            { once: true }
          );
        }
      });

      const res = await Promise.race([
        native.post({
          url,
          headers,
          data: body,
          connectTimeout: 15000,
          readTimeout: timeoutMs
        }),
        guardPromise
      ]);
      status = Number(res?.status) || 0;
      rawData = res?.data;
      rawText = typeof rawData === 'string' ? rawData : JSON.stringify(rawData ?? '');
    } else {
      if (controller) {
        timer = setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, timeoutMs);
      }
      const res = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        signal: controller?.signal
      });
      status = res.status;
      rawText = await res.text();
    }

    if (status < 200 || status >= 300) {
      return { ok: false, status, error: describeHttpError(status, rawText) };
    }

    if (rawData && typeof rawData === 'object') {
      return { ok: true, status, payload: rawData };
    }
    try {
      return { ok: true, status, payload: JSON.parse(rawText) };
    } catch {
      return { ok: true, status, payload: rawText };
    }
  } catch (err) {
    const name = (err as Error)?.name;
    if (name === 'AbortError') {
      return {
        ok: false,
        error: timedOut ? '请求超时，已自动中断，请点击重试。' : '请求已停止，请按需重试。'
      };
    }
    return {
      ok: false,
      error: translateNetworkError((err as Error)?.message ?? String(err), url)
    };
  } finally {
    if (timer !== null) clearTimeout(timer);
    if (controller && sessionAbortMap.get(sessionId) === controller) {
      sessionAbortMap.delete(sessionId);
    }
  }
}

export async function sendJsonWithReasoningFallback(
  sessionId: string,
  url: string,
  headers: Record<string, string>,
  body: Record<string, unknown>,
  timeoutMs: number
) {
  const res = await postCloudJson(sessionId, url, headers, body, timeoutMs);
  if (
    !res.ok
    && ('reasoning_effort' in body || 'thinking' in body)
    && isUnsupportedReasoningParamError(res.status ?? 0, res.error ?? '')
  ) {
    return postCloudJson(sessionId, url, headers, stripReasoningEffortParams(body), timeoutMs);
  }
  return res;
}

export function parseStreamAgentOutcome(res: StreamAgentResult) {
  return parseToolCallsFromResponse({
    choices: [{
      finish_reason: res.finishReason ?? (res.truncated ? 'length' : 'stop'),
      message: {
        role: 'assistant',
        content: res.text || '',
        ...(res.toolCalls && res.toolCalls.length > 0 ? { tool_calls: res.toolCalls } : {})
      }
    }]
  });
}

export function toUiReceiptItem(
  rc: Awaited<ReturnType<typeof executeAiToolCall>>
): AiChatReceiptItem {
  const rcData = rc.data && typeof rc.data === 'object' ? (rc.data as Record<string, unknown>) : null;
  const rcUndo = rc.undoPayload && typeof rc.undoPayload === 'object' ? rc.undoPayload : null;
  const targetWordRaw = typeof rcData?.word === 'string'
    ? rcData.word.trim()
    : (typeof rcUndo?.word === 'string' ? rcUndo.word.trim() : '');
  const targetWordIdRaw = Number(rcData?.wordId ?? rcUndo?.wordId);
  const targetTierRaw = rcData?.tier === 'extended' || rcData?.tier === 'beyond' ? rcData.tier : undefined;

  return {
    id: makeId('rc'),
    toolId: rc.toolId,
    group: rc.group,
    ok: rc.ok,
    summary: rc.summary,
    ...(rc.blocked ? { blocked: true } : {}),
    ...(rc.undoLabel ? { undoLabel: rc.undoLabel } : {}),
    ...(rc.undoPayload ? { undoPayload: rc.undoPayload } : {}),
    ...(targetWordRaw ? { targetWord: targetWordRaw } : {}),
    ...(Number.isFinite(targetWordIdRaw) && targetWordIdRaw > 0 ? { targetWordId: Math.floor(targetWordIdRaw) } : {}),
    ...(targetTierRaw ? { targetTier: targetTierRaw } : {}),
    undone: false
  };
}
