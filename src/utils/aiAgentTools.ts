/**
 * AI 可卸载工具箱：
 * - 8 个工具的 OpenAI Function Calling schema。
 * - 彻底卸载铁律：激活工具数为 0 时，请求体绝不含 tools / tool_choice，系统提示绝不含工具指令或工具名。
 * - 双轨响应解析：兼容标准 OpenAI tool_calls 与轻量文本块（```tool_call ...``` / [[TOOL_CALL:...]]）。
 * - 执行层强门控与写入工具撤销回执。
 */

import { normalizeModel } from '@/utils/ai';
import {
  AI_TOOL_META,
  getActiveAiToolIds,
  type AiFeatureFlags,
  type AiToolId
} from '@/utils/aiComplexity';

export interface OpenAiToolDefinition {
  type: 'function';
  function: {
    name: AiToolId;
    description: string;
    parameters: Record<string, unknown>;
  };
}

export const AI_TOOL_DEFINITIONS: Readonly<Record<AiToolId, OpenAiToolDefinition>> = {
  get_study_summary: {
    type: 'function',
    function: {
      name: 'get_study_summary',
      description: '读取用户当前学情总览（今日进度、打卡天数、错词数与薄弱单元）。',
      parameters: {
        type: 'object',
        properties: {},
        additionalProperties: false
      }
    }
  },
  get_current_context: {
    type: 'function',
    function: {
      name: 'get_current_context',
      description: '读取用户当前正在查看的真题篇章、题目或单词上下文。',
      parameters: {
        type: 'object',
        properties: {},
        additionalProperties: false
      }
    }
  },
  lookup_word_location: {
    type: 'function',
    function: {
      name: 'lookup_word_location',
      description: '在本地核心词库中定位单词所属的单元、课次、音标与释义。',
      parameters: {
        type: 'object',
        properties: {
          word: { type: 'string', description: '待查询的英文单词' }
        },
        required: ['word'],
        additionalProperties: false
      }
    }
  },
  get_exam_mistakes: {
    type: 'function',
    function: {
      name: 'get_exam_mistakes',
      description: '读取用户最近的英语二阅读错题记录与证据句。',
      parameters: {
        type: 'object',
        properties: {
          limit: { type: 'number', description: '最多返回条数，默认 5' }
        },
        additionalProperties: false
      }
    }
  },
  favorite_word: {
    type: 'function',
    function: {
      name: 'favorite_word',
      description: '将指定英文单词加入用户收藏本。',
      parameters: {
        type: 'object',
        properties: {
          word: { type: 'string', description: '英文单词' },
          note: { type: 'string', description: '可选备注' }
        },
        required: ['word'],
        additionalProperties: false
      }
    }
  },
  add_word_mistake: {
    type: 'function',
    function: {
      name: 'add_word_mistake',
      description: '将指定英文单词加入错词/宿敌队列。',
      parameters: {
        type: 'object',
        properties: {
          word: { type: 'string', description: '英文单词' },
          reason: { type: 'string', description: '可选错因' }
        },
        required: ['word'],
        additionalProperties: false
      }
    }
  },
  favorite_question: {
    type: 'function',
    function: {
      name: 'favorite_question',
      description: '收藏指定真题阅读题目。',
      parameters: {
        type: 'object',
        properties: {
          passageId: { type: 'string', description: '篇章 ID（省略时使用当前篇章）' },
          questionId: { type: 'string', description: '题目 ID' }
        },
        required: ['questionId'],
        additionalProperties: false
      }
    }
  },
  favorite_passage: {
    type: 'function',
    function: {
      name: 'favorite_passage',
      description: '收藏整篇真题阅读文章，防止因存档上限被淘汰。',
      parameters: {
        type: 'object',
        properties: {
          passageId: { type: 'string', description: '篇章 ID' }
        },
        required: ['passageId'],
        additionalProperties: false
      }
    }
  }
};

export function getActiveAiTools(features: AiFeatureFlags): OpenAiToolDefinition[] {
  return getActiveAiToolIds(features).map((id) => AI_TOOL_DEFINITIONS[id]);
}

/**
 * 构建系统提示词：
 * 当激活工具数为 0 时，绝不注入任何工具调用说明、协议标签或工具名！
 */
export function buildAgentSystemPrompt(
  basePrompt: string,
  features: AiFeatureFlags,
  contextText?: string
): string {
  const sections: string[] = [String(basePrompt ?? '').trim()].filter(Boolean);
  if (contextText && contextText.trim()) {
    sections.push(contextText.trim());
  }

  const activeIds = getActiveAiToolIds(features);
  if (activeIds.length > 0) {
    const toolLines = activeIds.map((id) => `- ${id}：${AI_TOOL_META[id].description}`);
    sections.push(
      [
        '你可以按需调用以下已启用工具（仅限下列工具）：',
        ...toolLines,
        '若接口不支持原生 function calling，可输出代码块：',
        '```tool_call',
        '{"name":"<tool_name>","arguments":{}}',
        '```'
      ].join('\n')
    );
  }

  return sections.join('\n\n');
}

export interface AgentMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  tool_call_id?: string;
  name?: string;
  tool_calls?: unknown[];
}

export interface BuildAgentRequestBodyParams {
  messages: AgentMessage[];
  model: string;
  features: AiFeatureFlags;
  systemPrompt?: string;
  contextText?: string;
  stream?: boolean;
  temperature?: number;
}

/**
 * 构建请求载荷：
 * 当 getActiveAiTools(features).length === 0 时，返回对象中绝不包含 `tools` 或 `tool_choice` 字段。
 */
export function buildAgentRequestBody(params: BuildAgentRequestBodyParams): Record<string, unknown> {
  const tools = getActiveAiTools(params.features);
  const sys = buildAgentSystemPrompt(params.systemPrompt ?? '', params.features, params.contextText);
  const messages: AgentMessage[] = [];
  if (sys) {
    messages.push({ role: 'system', content: sys });
  }
  for (const msg of params.messages) {
    messages.push(msg);
  }

  const body: Record<string, unknown> = {
    model: normalizeModel(params.model),
    stream: Boolean(params.stream),
    temperature: params.temperature ?? 0.6,
    messages
  };

  if (tools.length > 0) {
    body.tools = tools;
    body.tool_choice = 'auto';
  }

  return body;
}

/* ── 双轨 tool_call 解析 ── */

export interface ParsedToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
  rawArguments?: string;
  source: 'openai' | 'fence' | 'tag';
}

export interface ParsedAgentResponse {
  content: string;
  toolCalls: ParsedToolCall[];
}

function safeParseArgs(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  if (typeof raw !== 'string' || !raw.trim()) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function normalizeParsedBlock(
  rawJson: string,
  source: 'fence' | 'tag',
  startIndex: number
): ParsedToolCall[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson.trim());
  } catch {
    return [];
  }
  const items = Array.isArray(parsed) ? parsed : [parsed];
  const calls: ParsedToolCall[] = [];
  items.forEach((entry, offset) => {
    if (!entry || typeof entry !== 'object') return;
    const obj = entry as Record<string, unknown>;
    const name = typeof obj.name === 'string'
      ? obj.name.trim()
      : typeof obj.tool === 'string'
        ? obj.tool.trim()
        : '';
    if (!name) return;
    const argsRaw = obj.arguments ?? obj.args ?? obj.params ?? {};
    calls.push({
      id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : `${source}_${startIndex + offset}`,
      name,
      arguments: safeParseArgs(argsRaw),
      ...(typeof argsRaw === 'string' ? { rawArguments: argsRaw } : {}),
      source
    });
  });
  return calls;
}

export function parseToolCallsFromResponse(payloadOrText: unknown): ParsedAgentResponse {
  const toolCalls: ParsedToolCall[] = [];
  let text = '';

  if (typeof payloadOrText === 'string') {
    text = payloadOrText;
  } else if (payloadOrText && typeof payloadOrText === 'object') {
    const data = payloadOrText as Record<string, unknown>;
    const choices = Array.isArray(data.choices) ? data.choices : [];
    const first = choices[0] as Record<string, unknown> | undefined;
    const message = (first?.message as Record<string, unknown> | undefined) ?? data;

    if (typeof message?.content === 'string') {
      text = message.content;
    } else if (Array.isArray(message?.content)) {
      text = message.content
        .map((part) => (typeof part === 'string' ? part : String((part as Record<string, unknown>)?.text ?? '')))
        .join('');
    } else if (typeof first?.text === 'string') {
      text = first.text;
    }

    const rawCalls = Array.isArray(message?.tool_calls) ? message.tool_calls : [];
    rawCalls.forEach((entry, idx) => {
      if (!entry || typeof entry !== 'object') return;
      const item = entry as Record<string, unknown>;
      const fn = (item.function as Record<string, unknown> | undefined) ?? item;
      const name = typeof fn?.name === 'string' ? fn.name.trim() : '';
      if (!name) return;
      const rawArgs = fn?.arguments;
      toolCalls.push({
        id: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `call_${idx}`,
        name,
        arguments: safeParseArgs(rawArgs),
        ...(typeof rawArgs === 'string' ? { rawArguments: rawArgs } : {}),
        source: 'openai'
      });
    });
  }

  // 解析 ```tool_call ... ``` 围栏块并从正文剔除
  let cleanedText = text.replace(/```(?:tool_call|tool-call|toolcall)\s*([\s\S]*?)\s*```/gi, (_, jsonBody: string) => {
    const extracted = normalizeParsedBlock(jsonBody, 'fence', toolCalls.length);
    toolCalls.push(...extracted);
    return extracted.length > 0 ? '' : _;
  });

  // 解析 [[TOOL_CALL:...]] 标签块并从正文剔除
  cleanedText = cleanedText.replace(/\[\[TOOL_CALL\s*:\s*([\s\S]*?)\]\]/gi, (full, jsonBody: string) => {
    const extracted = normalizeParsedBlock(jsonBody, 'tag', toolCalls.length);
    toolCalls.push(...extracted);
    return extracted.length > 0 ? '' : full;
  });

  cleanedText = cleanedText.replace(/\n{3,}/g, '\n\n').trim();

  return {
    content: cleanedText,
    toolCalls
  };
}

/* ── 执行层强门控与撤销回执 ── */

export interface ToolExecutionReceipt {
  ok: boolean;
  toolId: AiToolId;
  group: 'read' | 'write';
  summary: string;
  data?: unknown;
  error?: string;
  blocked?: boolean;
  undoLabel?: string;
  undoPayload?: Record<string, unknown>;
}

export interface ToolWriteCallbackResult {
  summary?: string;
  data?: unknown;
  undoLabel?: string;
  undoPayload?: Record<string, unknown>;
}

export interface AiToolRuntime {
  getStudySummary?: () => unknown | Promise<unknown>;
  getCurrentContext?: () => unknown | Promise<unknown>;
  lookupWordLocation?: (args: { word: string }) => unknown | Promise<unknown>;
  getExamMistakes?: (args: { limit?: number }) => unknown | Promise<unknown>;
  favoriteWord?: (args: { word: string; note?: string }) => ToolWriteCallbackResult | void | Promise<ToolWriteCallbackResult | void>;
  addWordMistake?: (args: { word: string; reason?: string }) => ToolWriteCallbackResult | void | Promise<ToolWriteCallbackResult | void>;
  favoriteQuestion?: (args: { passageId?: string; questionId: string }) => ToolWriteCallbackResult | void | Promise<ToolWriteCallbackResult | void>;
  favoritePassage?: (args: { passageId: string }) => ToolWriteCallbackResult | void | Promise<ToolWriteCallbackResult | void>;
}

function defaultUndo(toolId: AiToolId, args: Record<string, unknown>): { undoLabel: string; undoPayload: Record<string, unknown> } {
  if (toolId === 'favorite_word') {
    const word = String(args.word ?? '').trim();
    return {
      undoLabel: `撤销收藏「${word || '单词'}」`,
      undoPayload: { action: 'unfavorite_word', word }
    };
  }
  if (toolId === 'add_word_mistake') {
    const word = String(args.word ?? '').trim();
    return {
      undoLabel: `撤回错词「${word || '单词'}」`,
      undoPayload: { action: 'remove_word_mistake', word }
    };
  }
  if (toolId === 'favorite_question') {
    const questionId = String(args.questionId ?? '').trim();
    const passageId = typeof args.passageId === 'string' ? args.passageId.trim() : undefined;
    return {
      undoLabel: '撤销收藏题目',
      undoPayload: { action: 'unfavorite_question', questionId, ...(passageId ? { passageId } : {}) }
    };
  }
  const passageId = String(args.passageId ?? '').trim();
  return {
    undoLabel: '撤销收藏篇章',
    undoPayload: { action: 'unfavorite_passage', passageId }
  };
}

export async function executeAiToolCall(
  call: { name: string; arguments?: Record<string, unknown> },
  features: AiFeatureFlags,
  runtime: AiToolRuntime
): Promise<ToolExecutionReceipt> {
  const name = String(call?.name ?? '').trim() as AiToolId;
  const meta = AI_TOOL_META[name];
  if (!meta) {
    return {
      ok: false,
      toolId: name,
      group: 'read',
      blocked: true,
      summary: `未知工具：${name || '(空)'}`,
      error: `未知工具：${name || '(空)'}`
    };
  }

  const activeSet = new Set(getActiveAiToolIds(features));
  if (!activeSet.has(name)) {
    return {
      ok: false,
      toolId: name,
      group: meta.group,
      blocked: true,
      summary: `工具「${meta.label}」未启用，已拦截执行。`,
      error: `工具未启用或已卸载：${name}`
    };
  }

  const args = call.arguments && typeof call.arguments === 'object' ? call.arguments : {};

  try {
    if (name === 'get_study_summary') {
      if (!runtime.getStudySummary) throw new Error('未挂载 getStudySummary 回调');
      const data = await runtime.getStudySummary();
      return { ok: true, toolId: name, group: 'read', summary: '已读取学情总览。', data };
    }
    if (name === 'get_current_context') {
      if (!runtime.getCurrentContext) throw new Error('未挂载 getCurrentContext 回调');
      const data = await runtime.getCurrentContext();
      return { ok: true, toolId: name, group: 'read', summary: '已读取当前视野上下文。', data };
    }
    if (name === 'lookup_word_location') {
      const word = String(args.word ?? '').trim();
      if (!word) throw new Error('缺少 word 参数');
      if (!runtime.lookupWordLocation) throw new Error('未挂载 lookupWordLocation 回调');
      const data = await runtime.lookupWordLocation({ word });
      return { ok: true, toolId: name, group: 'read', summary: `已查询单词「${word}」。`, data };
    }
    if (name === 'get_exam_mistakes') {
      if (!runtime.getExamMistakes) throw new Error('未挂载 getExamMistakes 回调');
      const limit = Number.isFinite(Number(args.limit)) ? Number(args.limit) : undefined;
      const data = await runtime.getExamMistakes({ limit });
      return { ok: true, toolId: name, group: 'read', summary: '已读取真题错题记录。', data };
    }

    const fallbackUndo = defaultUndo(name, args);
    let writeResult: ToolWriteCallbackResult | void;

    if (name === 'favorite_word') {
      const word = String(args.word ?? '').trim();
      if (!word) throw new Error('缺少 word 参数');
      if (!runtime.favoriteWord) throw new Error('未挂载 favoriteWord 回调');
      const note = typeof args.note === 'string' ? args.note.trim() : undefined;
      writeResult = await runtime.favoriteWord({ word, note });
    } else if (name === 'add_word_mistake') {
      const word = String(args.word ?? '').trim();
      if (!word) throw new Error('缺少 word 参数');
      if (!runtime.addWordMistake) throw new Error('未挂载 addWordMistake 回调');
      const reason = typeof args.reason === 'string' ? args.reason.trim() : undefined;
      writeResult = await runtime.addWordMistake({ word, reason });
    } else if (name === 'favorite_question') {
      const questionId = String(args.questionId ?? '').trim();
      if (!questionId) throw new Error('缺少 questionId 参数');
      if (!runtime.favoriteQuestion) throw new Error('未挂载 favoriteQuestion 回调');
      const passageId = typeof args.passageId === 'string' ? args.passageId.trim() : undefined;
      writeResult = await runtime.favoriteQuestion({ passageId, questionId });
    } else {
      const passageId = String(args.passageId ?? '').trim();
      if (!passageId) throw new Error('缺少 passageId 参数');
      if (!runtime.favoritePassage) throw new Error('未挂载 favoritePassage 回调');
      writeResult = await runtime.favoritePassage({ passageId });
    }

    const resObj = writeResult && typeof writeResult === 'object' ? writeResult : {};
    return {
      ok: true,
      toolId: name,
      group: 'write',
      summary: resObj.summary || `已执行「${meta.label}」。`,
      ...(resObj.data !== undefined ? { data: resObj.data } : {}),
      undoLabel: resObj.undoLabel || fallbackUndo.undoLabel,
      undoPayload: resObj.undoPayload || fallbackUndo.undoPayload
    };
  } catch (err) {
    const message = (err as Error)?.message ?? String(err);
    return {
      ok: false,
      toolId: name,
      group: meta.group,
      summary: `执行「${meta.label}」失败：${message}`,
      error: message
    };
  }
}
