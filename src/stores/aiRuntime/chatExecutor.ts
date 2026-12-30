import type { AiConfig } from '@/utils/ai';
import {
  buildAgentRequestBody,
  buildAgentSystemPrompt,
  executeAiToolCall,
  parseToolCallsFromResponse,
  runToolFollowUp,
  sanitizeAssistantOutput,
  type AgentMessage
} from '@/utils/aiAgentTools';
import type { AiFeatureFlags } from '@/utils/aiComplexity';
import { formatTurnContentForApi, resolveEndpoint, type ChatTurn } from '@/utils/chat';
import { streamAgentRequest, streamChat, type StreamAgentResult } from '@/utils/cloudStream';
import { generateStream as localGenerateStream, runLocalExclusive } from '@/utils/localModel';
import {
  clearSessionAbort,
  createThrottledContentWriter,
  getSessionRunSeq,
  markCloudStreamActive,
  parseStreamAgentOutcome,
  sendJsonWithReasoningFallback,
  setSessionAbort,
  toUiReceiptItem,
  unmarkCloudStreamActive
} from './streamChannel';
import { buildToolRuntime } from './toolRuntime';
import {
  MAX_TOOLS_PER_ROUND,
  type AiChatReceiptItem,
  type AiRuntimeMessage,
  type AiRuntimeSource,
  type SessionRunState
} from './types';

export interface ChatTurnResult {
  succeeded: boolean;
  shouldGenerateFollowUps: boolean;
}

export interface ChatExecutionContext {
  targetSessionId: string;
  currentRun: number;
  targetMsg: AiRuntimeMessage;
  runState: SessionRunState;
  cloudConfig: AiConfig;
  allContextTurns: ChatTurn[];
  apiMessages: AgentMessage[];
  basePrompt: string;
  contextText: string;
  aiFeatures: AiFeatureFlags;
  webSearchReady: boolean;
  visionEnabled: boolean;
  imageDataUrls: Map<string, string>;
  maxTokens: number;
  resolvedLocalPredict: number;
  streamTimeoutMs?: number;
  followUpTimeoutMs: number;
  activeToolsCount: number;
  mergeSources: (incoming: AiRuntimeSource[]) => void;
  markAiOk: () => void;
  markAiFail: (msg: string) => void;
}

const MAX_TOOL_ROUNDS = 4;

/** 分支 A：云端 + 零工具极简（严格不发 tools 与工具说明；原生多模态流式 + 40ms 节流） */
export async function runCloudMinimalChat(ctx: ChatExecutionContext): Promise<ChatTurnResult> {
  const {
    targetSessionId,
    currentRun,
    targetMsg,
    runState,
    cloudConfig,
    allContextTurns,
    basePrompt,
    contextText,
    aiFeatures,
    webSearchReady,
    visionEnabled,
    imageDataUrls,
    maxTokens,
    streamTimeoutMs
  } = ctx;

  const sysPrompt = buildAgentSystemPrompt(basePrompt, aiFeatures, contextText, {
    protocol: 'openai',
    webSearchReady,
    hasImages: imageDataUrls.size > 0
  });
  markCloudStreamActive(targetSessionId);
  const writer = createThrottledContentWriter((text) => {
    if (currentRun !== getSessionRunSeq(targetSessionId)) return;
    targetMsg.content = text;
  });

  let res: Awaited<ReturnType<typeof streamChat>>;
  try {
    res = await streamChat(
      cloudConfig,
      allContextTurns,
      sysPrompt,
      (_piece, full) => {
        if (currentRun !== getSessionRunSeq(targetSessionId)) return;
        runState.phase = 'streaming';
        runState.activeToolName = '';
        runState.statusText = '正在回复…';
        writer.push(sanitizeAssistantOutput(full));
      },
      {
        maxTokens,
        requestId: targetSessionId,
        visionEnabled,
        ...(imageDataUrls.size > 0 ? { imageDataUrls } : {}),
        ...(streamTimeoutMs ? { timeoutMs: streamTimeoutMs } : {})
      }
    );
  } finally {
    writer.flush();
    writer.dispose();
    unmarkCloudStreamActive(targetSessionId);
  }

  if (currentRun !== getSessionRunSeq(targetSessionId)) {
    return { succeeded: false, shouldGenerateFollowUps: false };
  }

  const cleanText = sanitizeAssistantOutput(res.text || targetMsg.content || '');
  if (!res.ok && !cleanText) {
    targetMsg.failed = true;
    targetMsg.content = res.error || '云端请求失败，请检查网络或配置。';
    runState.lastError = targetMsg.content;
    ctx.markAiFail('');
    return { succeeded: false, shouldGenerateFollowUps: false };
  }

  targetMsg.content = cleanText || '模型返回了空内容，请点击重试。';
  targetMsg.failed = !cleanText;
  targetMsg.truncated = res.truncated === true;
  if (cleanText) {
    ctx.markAiOk();
    return { succeeded: true, shouldGenerateFollowUps: !targetMsg.truncated };
  }
  runState.lastError = targetMsg.content;
  return { succeeded: false, shouldGenerateFollowUps: false };
}

/** 分支 B：云端 + 已启用工具（全线真流式 streamAgentRequest + 4 轮工具循环 + 400/422 降级） */
export async function runCloudAgentChat(ctx: ChatExecutionContext): Promise<ChatTurnResult> {
  const {
    targetSessionId,
    currentRun,
    targetMsg,
    runState,
    cloudConfig,
    apiMessages,
    basePrompt,
    contextText,
    aiFeatures,
    webSearchReady,
    imageDataUrls,
    maxTokens,
    streamTimeoutMs,
    followUpTimeoutMs
  } = ctx;

  const endpoint = resolveEndpoint(cloudConfig);
  if (!endpoint) {
    targetMsg.failed = true;
    targetMsg.content = '还没配置好：请确认联网总开关已打开、接口地址与 Key 有效。';
    runState.lastError = targetMsg.content;
    return { succeeded: false, shouldGenerateFollowUps: false };
  }

  const hasImagesInRequest = imageDataUrls.size > 0;

  const runStreamingAgentTurn = async (
    body: Record<string, unknown>,
    timeoutMs?: number
  ): Promise<StreamAgentResult> => {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    if (controller) setSessionAbort(targetSessionId, controller);
    markCloudStreamActive(targetSessionId);
    const writer = createThrottledContentWriter((text) => {
      if (currentRun !== getSessionRunSeq(targetSessionId)) return;
      targetMsg.content = text;
    });
    try {
      return await streamAgentRequest(
        cloudConfig,
        body,
        {
          onChunk: (_piece, full) => {
            if (currentRun !== getSessionRunSeq(targetSessionId)) return;
            runState.phase = 'streaming';
            runState.activeToolName = '';
            runState.statusText = '正在回复…';
            const clean = sanitizeAssistantOutput(full);
            if (clean) writer.push(clean);
          },
          onToolCallStart: () => {
            if (currentRun !== getSessionRunSeq(targetSessionId)) return;
            runState.phase = 'tool';
            runState.statusText = '准备调用工具…';
          }
        },
        {
          requestId: targetSessionId,
          ...(timeoutMs ? { timeoutMs } : {}),
          ...(controller ? { signal: controller.signal } : {})
        }
      );
    } finally {
      writer.flush();
      writer.dispose();
      unmarkCloudStreamActive(targetSessionId);
      if (controller) clearSessionAbort(targetSessionId, controller);
    }
  };

  const reqBody = buildAgentRequestBody({
    messages: apiMessages,
    model: cloudConfig.model,
    features: aiFeatures,
    systemPrompt: basePrompt,
    contextText,
    stream: true,
    protocol: 'openai',
    webSearchReady,
    hasImages: hasImagesInRequest,
    reasoningEffort: cloudConfig.reasoningEffort,
    apiBase: cloudConfig.apiBase
  });
  reqBody.max_tokens = maxTokens;

  const firstRes = await runStreamingAgentTurn(reqBody, streamTimeoutMs);
  if (currentRun !== getSessionRunSeq(targetSessionId)) {
    return { succeeded: false, shouldGenerateFollowUps: false };
  }
  if (!firstRes.ok && !firstRes.text && !(firstRes.toolCalls && firstRes.toolCalls.length)) {
    targetMsg.failed = true;
    targetMsg.content = firstRes.error || '云端请求失败，请稍后重试。';
    runState.lastError = targetMsg.content;
    ctx.markAiFail('');
    return { succeeded: false, shouldGenerateFollowUps: false };
  }

  const parsed = parseStreamAgentOutcome(firstRes);
  if (parsed.toolCalls.length === 0) {
    const cleanReply = sanitizeAssistantOutput(parsed.content || firstRes.text || targetMsg.content || '');
    targetMsg.content = cleanReply || '模型返回了空内容，请换个问法或点击重试。';
    targetMsg.failed = !cleanReply;
    targetMsg.truncated = firstRes.truncated === true;
    if (cleanReply) {
      ctx.markAiOk();
      return { succeeded: true, shouldGenerateFollowUps: !targetMsg.truncated };
    }
    runState.lastError = targetMsg.content;
    return { succeeded: false, shouldGenerateFollowUps: false };
  }

  const runtime = buildToolRuntime(ctx.mergeSources, { hasImages: hasImagesInRequest });
  const uiReceipts: AiChatReceiptItem[] = [];
  let latestParsed = parsed;
  let conversationMessages: AgentMessage[] = [...apiMessages];
  let lastRoundCalls = parsed.toolCalls.slice(0, MAX_TOOLS_PER_ROUND);
  let lastRoundReceipts: Array<Awaited<ReturnType<typeof executeAiToolCall>>> = [];
  let lastRoundAssistantContent = sanitizeAssistantOutput(parsed.content || '');
  let lastStreamStatus: number | undefined;
  let lastStreamError = '';
  let finishedInLoop = false;
  let finalLoopText = '';
  let finalLoopTruncated = false;

  for (let round = 0; round < MAX_TOOL_ROUNDS; round += 1) {
    const roundCalls = latestParsed.toolCalls.slice(0, MAX_TOOLS_PER_ROUND);
    if (!roundCalls.length) break;

    runState.phase = 'tool';
    runState.statusText = round > 0 ? `正在执行第 ${round + 1} 轮工具…` : '正在执行工具…';
    const roundReceipts: Array<Awaited<ReturnType<typeof executeAiToolCall>>> = [];
    for (const call of roundCalls) {
      runState.activeToolName = call.name;
      const rc = await executeAiToolCall(
        { name: call.name, arguments: call.arguments },
        aiFeatures,
        runtime
      );
      roundReceipts.push(rc);
      uiReceipts.push(toUiReceiptItem(rc));
      if (currentRun !== getSessionRunSeq(targetSessionId)) {
        return { succeeded: false, shouldGenerateFollowUps: false };
      }
      targetMsg.receipts = [...uiReceipts];
    }

    lastRoundCalls = roundCalls;
    lastRoundReceipts = roundReceipts;
    lastRoundAssistantContent = sanitizeAssistantOutput(latestParsed.content || '');

    runState.phase = 'thinking';
    runState.activeToolName = '';
    runState.statusText = '正在整理分析…';

    const openaiCalls = roundCalls.map((c, idx) => ({
      id: c.id || `call_${round}_${idx}`,
      type: 'function',
      function: {
        name: c.name,
        arguments: typeof c.rawArguments === 'string' && c.rawArguments.trim()
          ? c.rawArguments
          : JSON.stringify(c.arguments || {})
      }
    }));
    const toolReplyMessages: AgentMessage[] = roundCalls.map((call, idx) => {
      const rc = roundReceipts[idx];
      return {
        role: 'tool',
        tool_call_id: call.id || `call_${round}_${idx}`,
        name: call.name,
        content: JSON.stringify({
          ok: rc?.ok ?? false,
          summary: rc?.summary ?? '',
          ...(rc?.data !== undefined ? { data: rc.data } : {}),
          ...(rc?.error ? { error: rc.error } : {})
        })
      };
    });
    const nextMessages: AgentMessage[] = [
      ...conversationMessages,
      {
        role: 'assistant',
        content: lastRoundAssistantContent || null,
        tool_calls: openaiCalls
      },
      ...toolReplyMessages
    ];
    const nextBody = buildAgentRequestBody({
      messages: nextMessages,
      model: cloudConfig.model,
      features: aiFeatures,
      systemPrompt: basePrompt,
      contextText,
      stream: true,
      protocol: 'openai',
      webSearchReady,
      hasImages: hasImagesInRequest,
      reasoningEffort: cloudConfig.reasoningEffort,
      apiBase: cloudConfig.apiBase
    });
    nextBody.max_tokens = maxTokens;
    if (round === MAX_TOOL_ROUNDS - 1) {
      delete nextBody.tools;
      delete nextBody.tool_choice;
    }

    const nextRes = await runStreamingAgentTurn(nextBody, streamTimeoutMs ?? followUpTimeoutMs);
    if (currentRun !== getSessionRunSeq(targetSessionId)) {
      return { succeeded: false, shouldGenerateFollowUps: false };
    }

    if (!nextRes.ok && !nextRes.text && !(nextRes.toolCalls && nextRes.toolCalls.length)) {
      lastStreamStatus = nextRes.status;
      lastStreamError = nextRes.error || '';
      break;
    }

    const nextParsed = parseStreamAgentOutcome(nextRes);
    if (round < MAX_TOOL_ROUNDS - 1 && nextParsed.toolCalls.length > 0) {
      conversationMessages = nextMessages;
      latestParsed = nextParsed;
      continue;
    }

    const cleanFinal = sanitizeAssistantOutput(nextParsed.content || nextRes.text || '');
    if (cleanFinal) {
      finalLoopText = cleanFinal;
      finalLoopTruncated = nextRes.truncated === true;
      finishedInLoop = true;
    } else {
      lastStreamStatus = nextRes.status;
      lastStreamError = nextRes.error || '汇总流式返回空内容';
    }
    break;
  }

  if (finishedInLoop) {
    targetMsg.content = finalLoopText;
    targetMsg.truncated = finalLoopTruncated;
    ctx.markAiOk();
    return { succeeded: true, shouldGenerateFollowUps: !targetMsg.truncated };
  }

  runState.phase = 'thinking';
  runState.activeToolName = '';
  runState.statusText = '正在整理分析…';
  const rejectedToolRole = lastStreamStatus === 400 || lastStreamStatus === 422;
  const outcome = await runToolFollowUp(
    {
      apiMessages: conversationMessages,
      assistantContent: lastRoundAssistantContent,
      toolCalls: lastRoundCalls,
      receipts: lastRoundReceipts,
      model: cloudConfig.model,
      features: aiFeatures,
      systemPrompt: basePrompt,
      contextText,
      maxTokens,
      reasoningEffort: cloudConfig.reasoningEffort,
      apiBase: cloudConfig.apiBase
    },
    {
      isCancelled: () => currentRun !== getSessionRunSeq(targetSessionId),
      postStandardFollowUp: (body) => {
        if (rejectedToolRole) {
          return Promise.resolve({
            ok: false,
            status: lastStreamStatus,
            error: lastStreamError || '服务端不支持流式 role: tool，自动切流式降级总结'
          });
        }
        return sendJsonWithReasoningFallback(targetSessionId, endpoint.url, endpoint.headers, body, followUpTimeoutMs);
      },
      streamFallback: async (messages, fallbackSys) => {
        markCloudStreamActive(targetSessionId);
        const writer = createThrottledContentWriter((text) => {
          if (currentRun !== getSessionRunSeq(targetSessionId)) return;
          targetMsg.content = text;
        });
        try {
          return await streamChat(
            cloudConfig,
            messages.map((m) => ({
              role: m.role,
              content: m.content,
              at: Date.now()
            })),
            fallbackSys,
            (_piece, full) => {
              if (currentRun !== getSessionRunSeq(targetSessionId)) return;
              runState.phase = 'streaming';
              runState.activeToolName = '';
              runState.statusText = '正在回复…';
              writer.push(sanitizeAssistantOutput(full));
            },
            { maxTokens, requestId: targetSessionId, ...(streamTimeoutMs ? { timeoutMs: streamTimeoutMs } : {}) }
          );
        } finally {
          writer.flush();
          writer.dispose();
          unmarkCloudStreamActive(targetSessionId);
        }
      }
    }
  );

  if (currentRun !== getSessionRunSeq(targetSessionId)) {
    return { succeeded: false, shouldGenerateFollowUps: false };
  }
  const cleanOutcome = sanitizeAssistantOutput(outcome.content || '');
  targetMsg.content = cleanOutcome || '工具已执行，但汇总回复为空，请点击重试。';
  targetMsg.truncated = outcome.truncated;
  if (outcome.ok && cleanOutcome) {
    ctx.markAiOk();
    return { succeeded: true, shouldGenerateFollowUps: !targetMsg.truncated };
  }
  targetMsg.failed = !cleanOutcome;
  if (targetMsg.failed) runState.lastError = targetMsg.content;
  ctx.markAiFail('');
  return { succeeded: false, shouldGenerateFollowUps: false };
}

/** 分支 C：本地 GGUF 模型（严守 runLocalExclusive；带图历史自动降级为纯文本占位） */
export async function runLocalModelChat(ctx: ChatExecutionContext): Promise<ChatTurnResult> {
  const {
    targetSessionId,
    currentRun,
    targetMsg,
    runState,
    allContextTurns,
    basePrompt,
    contextText,
    aiFeatures,
    webSearchReady,
    resolvedLocalPredict,
    activeToolsCount
  } = ctx;

  const sysPrompt = buildAgentSystemPrompt(basePrompt, aiFeatures, contextText, {
    protocol: 'text',
    webSearchReady,
    hasImages: false
  });
  const flatPrompt = [
    sysPrompt,
    ...allContextTurns.map((turn) => {
      const textContent = formatTurnContentForApi(turn, { visionEnabled: false });
      return `${turn.role === 'user' ? '用户' : '助教'}：${typeof textContent === 'string' ? textContent : ''}`;
    }),
    '助教：'
  ].join('\n\n');

  const localWriter = createThrottledContentWriter((text) => {
    if (currentRun !== getSessionRunSeq(targetSessionId)) return;
    targetMsg.content = text;
  });
  let res: Awaited<ReturnType<typeof localGenerateStream>>;
  try {
    res = await runLocalExclusive(() =>
      localGenerateStream(
        flatPrompt,
        (_piece, full) => {
          if (currentRun !== getSessionRunSeq(targetSessionId)) return;
          runState.phase = 'streaming';
          runState.activeToolName = '';
          runState.statusText = '本地生成中…';
          localWriter.push(sanitizeAssistantOutput(full));
        },
        { maxTokens: resolvedLocalPredict }
      )
    );
  } finally {
    localWriter.flush();
    localWriter.dispose();
  }

  if (currentRun !== getSessionRunSeq(targetSessionId)) {
    return { succeeded: false, shouldGenerateFollowUps: false };
  }

  const finalText = (res.text || targetMsg.content || '').trim();
  if (!res.ok && !finalText) {
    targetMsg.failed = true;
    targetMsg.content = res.error || '本地模型推理失败，请重试。';
    runState.lastError = targetMsg.content;
    return { succeeded: false, shouldGenerateFollowUps: false };
  }

  if (activeToolsCount > 0) {
    const parsed = parseToolCallsFromResponse(finalText);
    if (parsed.toolCalls.length > 0) {
      runState.phase = 'tool';
      runState.statusText = '正在执行工具…';
      const runtime = buildToolRuntime(ctx.mergeSources, { hasImages: false });
      const uiReceipts: AiChatReceiptItem[] = [];
      for (const call of parsed.toolCalls.slice(0, MAX_TOOLS_PER_ROUND)) {
        runState.activeToolName = call.name;
        const rc = await executeAiToolCall(
          { name: call.name, arguments: call.arguments },
          aiFeatures,
          runtime
        );
        uiReceipts.push(toUiReceiptItem(rc));
      }
      if (currentRun !== getSessionRunSeq(targetSessionId)) {
        return { succeeded: false, shouldGenerateFollowUps: false };
      }
      targetMsg.receipts = uiReceipts;
      targetMsg.content = sanitizeAssistantOutput(parsed.content) || uiReceipts.map((r) => r.summary).join('\n');
      targetMsg.truncated = false;
      return { succeeded: true, shouldGenerateFollowUps: false };
    }
  }

  targetMsg.content = sanitizeAssistantOutput(finalText) || finalText;
  targetMsg.truncated = res.truncated === true;
  return { succeeded: true, shouldGenerateFollowUps: !targetMsg.truncated };
}
