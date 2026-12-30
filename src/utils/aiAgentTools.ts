/**
 * AI 可卸载工具箱：
 * - 8 个工具的 OpenAI Function Calling schema。
 * - 彻底卸载铁律：激活工具数为 0 时，请求体绝不含 tools / tool_choice，系统提示绝不含工具指令或工具名。
 * - 双轨响应解析：兼容标准 OpenAI tool_calls 与轻量文本块（```tool_call ...``` / [[TOOL_CALL:...]]）。
 * - 执行层强门控与写入工具撤销回执。
 */

import { applyReasoningEffort, normalizeModel, type ReasoningEffort } from '@/utils/ai';
import {
  AI_ALL_TOOL_IDS,
  AI_TOOL_META,
  getActiveAiToolIds,
  type AiFeatureFlags,
  type AiToolId
} from '@/utils/aiComplexity';
import { normalizeCustomWordTier, type CustomWordTier } from '@/utils/quiz';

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
  web_search: {
    type: 'function',
    function: {
      name: 'web_search',
      description: '按需联网检索考情政策、词源辨析、现实百科或最新资讯（仅当需要外部或实时事实时调用）。',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: '简洁明确的检索关键词' }
        },
        required: ['query'],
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
  add_custom_word: {
    type: 'function',
    function: {
      name: 'add_custom_word',
      description: '将不在 2192 核心词库中的英文生词收入扩展生词库（区分考研大纲「扩展词」与「超纲词」），并按需同步收藏或加入错词本。',
      parameters: {
        type: 'object',
        properties: {
          word: { type: 'string', description: '英文单词或短语' },
          meaning: { type: 'string', description: '简洁准确的中文释义' },
          tier: {
            type: 'string',
            enum: ['extended', 'beyond'],
            description: '结合考研英语大纲判定层级：属于考研英语大纲或真题常考但不在 2192 核心词库中的填 "extended"（扩展词）；真正超纲生僻或低频专业词填 "beyond"（超纲词）。'
          },
          phonetic: { type: 'string', description: '可选音标' },
          pos: { type: 'string', description: '可选词性，如 n. / v. / adj.' },
          example: { type: 'string', description: '可选例句' },
          note: { type: 'string', description: '可选助记或备注' },
          favorite: { type: 'boolean', description: '是否同时加入生词收藏本，默认 false；仅当用户明确要求顺带收藏时设为 true' },
          mistake: { type: 'boolean', description: '是否同时加入错词本，默认 false' }
        },
        required: ['word', 'meaning'],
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

export interface ActiveAiToolsOptions {
  webSearchReady?: boolean;
}

export interface AgentPromptOptions extends ActiveAiToolsOptions {
  protocol?: 'openai' | 'text';
  /** 当前会话/消息是否包含图片附件：为 true 时即使处于零工具 lite 模式也注入纯文本 <<<EXAM_IMPORT>>> 转录协议指引（绝不提及任何工具名） */
  hasImages?: boolean;
}

function getEffectiveActiveToolIds(
  features: AiFeatureFlags,
  options?: ActiveAiToolsOptions
): AiToolId[] {
  const ids = getActiveAiToolIds(features);
  if (options?.webSearchReady === false) {
    return ids.filter((id) => id !== 'web_search');
  }
  return ids;
}

export function getActiveAiTools(
  features: AiFeatureFlags,
  options?: ActiveAiToolsOptions
): OpenAiToolDefinition[] {
  return getEffectiveActiveToolIds(features, options).map((id) => AI_TOOL_DEFINITIONS[id]);
}

const EXAM_IMPORT_PROTOCOL_GUIDANCE = [
  '拍照转录阅读：当用户拍摄纸质英语阅读文章要求转录时，请提取规整的英文段落，并用如下协议块输出以便一键导入真题工坊：',
  '<<<EXAM_IMPORT>>>',
  '{"title":"文章标题","paragraphs":["第一段...","第二段..."]}',
  '<<<END_EXAM_IMPORT>>>'
].join('\n');

/**
 * 构建系统提示词：
 * 1. 当激活工具数为 0 且无图片附件（!hasImages）时，原样返回基础提示词，绝不注入任何工具指令或冗余说明！
 * 2. 当激活工具数为 0 但 hasImages === true 时，按需注入纯文本 <<<EXAM_IMPORT>>> 纸质阅读转录协议指引（绝不提及任何工具名）。
 * 3. 云端原生 function calling 模式（protocol: 'openai'，默认）绝不混入 ```tool_call``` 文本块模板，
 *    避免诱使代理/模型在正文中吐出裸 JSON 与控制符号；仅离线本地模型模式（protocol: 'text'）注入轻量文本块协议。
 */
export function buildAgentSystemPrompt(
  basePrompt: string,
  features: AiFeatureFlags,
  contextText?: string,
  options?: AgentPromptOptions
): string {
  const sections: string[] = [String(basePrompt ?? '').trim()].filter(Boolean);
  if (contextText && contextText.trim()) {
    sections.push(contextText.trim());
  }

  const activeIds = getEffectiveActiveToolIds(features, options);
  if (activeIds.length > 0) {
    const protocol = options?.protocol ?? 'openai';
    const toolLines = activeIds.map((id) => `- ${id}：${AI_TOOL_META[id].description}`);
    const baseGuard =
      '重要原则：普通闲聊、打招呼（如「你好」「在吗」）或可直接回答的问题，严禁调用任何工具，直接用简体中文自然回复；仅当用户明确查询学情、查词定位、收藏/加错题/录入扩展生词或需要实时联网检索时才按需调用工具。';

    const visionGuidanceLines: string[] = [];
    const hasLookup = activeIds.includes('lookup_word_location');
    const hasAddCustom = activeIds.includes('add_custom_word');
    const enabledWordWriteTools = (['favorite_word', 'add_word_mistake'] as const).filter((id) =>
      activeIds.includes(id)
    );
    if (hasLookup || enabledWordWriteTools.length > 0 || hasAddCustom) {
      const steps: string[] = [];
      if (hasLookup) {
        steps.push('属于 2192 核心词库的词调用 lookup_word_location 定位 Unit·Lesson 坐标');
      }
      if (enabledWordWriteTools.length > 0) {
        steps.push(`按需调用 ${enabledWordWriteTools.join(' / ')}（均走可撤销回执机制）`);
      }
      if (hasAddCustom) {
        steps.push(
          '未在 2192 核心词库中的生词，结合考研英语大纲自动判定 tier（大纲/真题常考填 extended 扩展词，真正超纲生僻词填 beyond 超纲词）并调用 add_custom_word 真正入库（仅写入扩展生词库，默认不自动收藏，除非用户明确要求收藏）'
        );
      }
      visionGuidanceLines.push(
        `拍照扫词联动：当用户上传词表或书页照片要求扫词时，先识别图片中的考研重点英文词汇，${steps.join('；')}，同时在一次回复中清晰列出词库坐标/层级与核心释义。`
      );
    }
    visionGuidanceLines.push(EXAM_IMPORT_PROTOCOL_GUIDANCE);

    if (protocol === 'text') {
      sections.push(
        [
          baseGuard,
          ...visionGuidanceLines,
          '仅在确实需要时调用以下已启用工具（仅限下列工具）：',
          ...toolLines,
          '调用工具时请输出独立代码块：',
          '```tool_call',
          '{"name":"<tool_name>","arguments":{}}',
          '```'
        ].join('\n')
      );
    } else {
      sections.push(
        [
          baseGuard,
          ...visionGuidanceLines,
          '你可以按需通过标准 function calling 调用以下已启用工具（仅限下列工具）：',
          ...toolLines,
          '严禁在回复正文中输出任何 JSON 工具调用代码、tool_call 标记或特殊控制符号。'
        ].join('\n')
      );
    }
  } else if (options?.hasImages === true) {
    sections.push(EXAM_IMPORT_PROTOCOL_GUIDANCE);
  }

  return sections.join('\n\n');
}

export type AgentMessageContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } };

export interface AgentMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | AgentMessageContentPart[] | null;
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
  protocol?: 'openai' | 'text';
  webSearchReady?: boolean;
  hasImages?: boolean;
  reasoningEffort?: ReasoningEffort;
  apiBase?: string;
}

/**
 * 构建请求载荷：
 * - 当 getActiveAiTools(features, options).length === 0 时，返回对象中绝不包含 `tools` 或 `tool_choice` 字段。
 * - 发送历史对话前，用 sanitizeAssistantOutput 清理历史助手气泡，防止脏 JSON 诱导模型模仿。
 */
export function buildAgentRequestBody(params: BuildAgentRequestBodyParams): Record<string, unknown> {
  const toolOptions: ActiveAiToolsOptions = {
    ...(params.webSearchReady !== undefined ? { webSearchReady: params.webSearchReady } : {})
  };
  const tools = getActiveAiTools(params.features, toolOptions);
  const hasImages = params.hasImages ?? params.messages.some(
    (msg) => Array.isArray(msg.content) && msg.content.some(
      (part) => part && typeof part === 'object' && part.type === 'image_url'
    )
  );
  const sys = buildAgentSystemPrompt(params.systemPrompt ?? '', params.features, params.contextText, {
    protocol: params.protocol ?? 'openai',
    hasImages,
    ...toolOptions
  });
  const messages: AgentMessage[] = [];
  if (sys) {
    messages.push({ role: 'system', content: sys });
  }
  for (const msg of params.messages) {
    if (msg.role === 'assistant' && typeof msg.content === 'string') {
      const cleaned = sanitizeAssistantOutput(msg.content);
      messages.push({
        ...msg,
        content: cleaned || (msg.tool_calls?.length ? null : '')
      });
    } else {
      messages.push(msg);
    }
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
  applyReasoningEffort(body, {
    reasoningEffort: params.reasoningEffort,
    apiBase: params.apiBase,
    model: params.model
  });

  return body;
}

/* ── 强力输出清洗与双轨 tool_call 解析 ── */

export interface ParsedToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
  rawArguments?: string;
  source: 'openai' | 'fence' | 'tag' | 'dsml' | 'bare';
}

export interface ParsedAgentResponse {
  content: string;
  toolCalls: ParsedToolCall[];
}

const KNOWN_TOOL_NAME_SET = new Set<string>(AI_ALL_TOOL_IDS);
const TOOL_OBJECT_KEYS = new Set<string>([
  'id',
  'type',
  'name',
  'tool',
  'function',
  'arguments',
  'args',
  'params',
  'parameters'
]);
const TOOL_NAME_SHAPE_RE = /^[a-z][a-z0-9_]{2,48}$/;

function isLikelySingleToolCallObject(value: unknown): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj);
  if (keys.length === 0) return false;
  if (!keys.every((k) => TOOL_OBJECT_KEYS.has(k))) return false;

  const rawName = typeof obj.name === 'string'
    ? obj.name.trim()
    : typeof obj.tool === 'string'
      ? obj.tool.trim()
      : (obj.function && typeof obj.function === 'object' && typeof (obj.function as Record<string, unknown>).name === 'string')
        ? String((obj.function as Record<string, unknown>).name).trim()
        : '';
  if (!rawName) return false;

  if (KNOWN_TOOL_NAME_SET.has(rawName)) return true;

  const hasArgsField = 'arguments' in obj || 'args' in obj || 'params' in obj || 'parameters' in obj
    || (obj.function && typeof obj.function === 'object' && 'arguments' in (obj.function as Record<string, unknown>));
  return Boolean(hasArgsField && TOOL_NAME_SHAPE_RE.test(rawName));
}

function isLikelyToolCallPayload(value: unknown): boolean {
  if (Array.isArray(value)) {
    return value.length > 0 && value.every((item) => isLikelySingleToolCallObject(item));
  }
  return isLikelySingleToolCallObject(value);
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
  source: 'fence' | 'tag' | 'bare',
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
    const fnObj = obj.function && typeof obj.function === 'object'
      ? (obj.function as Record<string, unknown>)
      : null;
    const name = typeof obj.name === 'string'
      ? obj.name.trim()
      : typeof obj.tool === 'string'
        ? obj.tool.trim()
        : typeof fnObj?.name === 'string'
          ? fnObj.name.trim()
          : '';
    if (!name) return;
    const argsRaw = obj.arguments ?? obj.args ?? obj.params ?? obj.parameters ?? fnObj?.arguments ?? {};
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

/**
 * 使用括号配平扫描器定位并提取/剥离正文中裸露的 JSON 工具调用对象（支持嵌套 arguments，
 * 并一并吞掉紧随其后的 `◇}` / `◇` / `◆}` 等异常控制尾缀）。
 */
function stripAndExtractBareToolJson(
  text: string,
  startIndex: number
): { cleaned: string; calls: ParsedToolCall[] } {
  const calls: ParsedToolCall[] = [];
  const out: string[] = [];
  let cursor = 0;
  let i = 0;

  while (i < text.length) {
    const ch = text[i];
    if (ch !== '{') {
      i += 1;
      continue;
    }

    let depth = 0;
    let inString = false;
    let escaped = false;
    let end = -1;

    for (let j = i; j < text.length; j += 1) {
      const c = text[j];
      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (c === '\\') {
          escaped = true;
        } else if (c === '"') {
          inString = false;
        }
        continue;
      }
      if (c === '"') {
        inString = true;
      } else if (c === '{') {
        depth += 1;
      } else if (c === '}') {
        depth -= 1;
        if (depth === 0) {
          end = j;
          break;
        }
      }
    }

    if (end < 0) {
      i += 1;
      continue;
    }

    const candidate = text.slice(i, end + 1);
    let parsed: unknown = null;
    try {
      parsed = JSON.parse(candidate);
    } catch {
      parsed = null;
    }

    if (parsed && isLikelyToolCallPayload(parsed)) {
      const extracted = normalizeParsedBlock(candidate, 'bare', startIndex + calls.length);
      if (extracted.length > 0) {
        calls.push(...extracted);
      }
      out.push(text.slice(cursor, i));
      let nextPos = end + 1;
      // 吞掉紧跟在裸 JSON 后的异常控制符号（如 ` ◇}` / ` ◇` / ` ◆}`）
      const tailMatch = text.slice(nextPos).match(/^(?:\s*[◇◆]+\s*\}?)+/);
      if (tailMatch) {
        nextPos += tailMatch[0].length;
      }
      cursor = nextPos;
      i = nextPos;
      continue;
    }

    i += 1;
  }

  out.push(text.slice(cursor));
  return { cleaned: out.join(''), calls };
}

/* ── DeepSeek DSML / Anthropic-style <function_calls> 解析与剥离 ── */

const DSML_TAG_PREFIX = '<\\s*(?:[｜|]\\s*){1,2}DSML\\s*(?:[｜|]\\s*){1,2}';
const DSML_CLOSE_PREFIX = '<\\s*\\/\\s*(?:[｜|]\\s*){1,2}DSML\\s*(?:[｜|]\\s*){1,2}';
const DSML_CALLS_BLOCK_RE = new RegExp(
  `${DSML_TAG_PREFIX}(?:calls|function_calls)\\b[^>]*>([\\s\\S]*?)${DSML_CLOSE_PREFIX}(?:calls|function_calls)\\s*>`,
  'gi'
);
const DSML_INVOKE_BLOCK_RE = new RegExp(
  `${DSML_TAG_PREFIX}invoke\\s+name\\s*=\\s*["']([^"']+)["'][^>]*>([\\s\\S]*?)${DSML_CLOSE_PREFIX}invoke\\s*>`,
  'gi'
);
const DSML_PARAM_BLOCK_RE = new RegExp(
  `${DSML_TAG_PREFIX}parameter\\s+name\\s*=\\s*["']([^"']+)["']([^>]*)>([\\s\\S]*?)${DSML_CLOSE_PREFIX}parameter\\s*>`,
  'gi'
);
const DSML_PARTIAL_TAIL_RE = /<\s*\/?\s*(?:[｜|]\s*){1,2}DSML\b[\s\S]*$/i;
const DSML_STRAY_TAG_RE = /<\s*\/?\s*(?:[｜|]\s*){1,2}DSML\s*(?:[｜|]\s*){1,2}[^>]*>/gi;
const FUNCTION_CALLS_BLOCK_RE = /<function_calls\b[^>]*>([\s\S]*?)<\/function_calls>/gi;
const STD_INVOKE_BLOCK_RE = /<invoke\s+name\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/invoke>/gi;
const STD_PARAM_BLOCK_RE = /<parameter\s+name\s*=\s*["']([^"']+)["']([^>]*)>([\s\S]*?)<\/parameter>/gi;
const FULLWIDTH_SPECIAL_TOKEN_RE = /<[｜|]{1,2}[^｜|>]{1,40}[｜|]{1,2}>/g;

function parseInvokeParams(body: string, paramRe: RegExp): Record<string, unknown> {
  const args: Record<string, unknown> = {};
  paramRe.lastIndex = 0;
  let pm: RegExpExecArray | null = paramRe.exec(body);
  while (pm !== null) {
    const paramName = pm[1].trim();
    const attrs = pm[2] || '';
    const rawVal = pm[3].trim();
    const isNonString = /string\s*=\s*["']false["']/i.test(attrs);
    if (isNonString) {
      try {
        args[paramName] = JSON.parse(rawVal);
      } catch {
        args[paramName] = rawVal;
      }
    } else {
      args[paramName] = rawVal;
    }
    pm = paramRe.exec(body);
  }
  return args;
}

/**
 * 解析 DeepSeek `<｜DSML｜calls>...</｜DSML｜calls>`（兼容全角｜、半角|、多空格变体）
 * 以及标准 `<function_calls><invoke>...</invoke></function_calls>` 文本工具调用。
 */
export function parseDsmlToolCalls(
  text: string,
  startIndex = 0
): { cleaned: string; calls: ParsedToolCall[] } {
  const calls: ParsedToolCall[] = [];
  let cleaned = String(text ?? '');
  if (!cleaned) return { cleaned: '', calls };

  const extractInvokes = (block: string, invokeRe: RegExp, paramRe: RegExp) => {
    invokeRe.lastIndex = 0;
    let im: RegExpExecArray | null = invokeRe.exec(block);
    while (im !== null) {
      const name = im[1].trim();
      const body = im[2] || '';
      if (name) {
        calls.push({
          id: `dsml_${startIndex + calls.length}`,
          name,
          arguments: parseInvokeParams(body, paramRe),
          source: 'dsml'
        });
      }
      im = invokeRe.exec(block);
    }
  };

  cleaned = cleaned.replace(DSML_CALLS_BLOCK_RE, (_, inner: string) => {
    extractInvokes(inner, DSML_INVOKE_BLOCK_RE, DSML_PARAM_BLOCK_RE);
    return '';
  });
  cleaned = cleaned.replace(DSML_INVOKE_BLOCK_RE, (_, name: string, body: string) => {
    const cleanName = String(name || '').trim();
    if (cleanName) {
      calls.push({
        id: `dsml_${startIndex + calls.length}`,
        name: cleanName,
        arguments: parseInvokeParams(body || '', DSML_PARAM_BLOCK_RE),
        source: 'dsml'
      });
    }
    return '';
  });
  cleaned = cleaned.replace(FUNCTION_CALLS_BLOCK_RE, (_, inner: string) => {
    extractInvokes(inner, STD_INVOKE_BLOCK_RE, STD_PARAM_BLOCK_RE);
    return '';
  });
  cleaned = cleaned.replace(STD_INVOKE_BLOCK_RE, (_, name: string, body: string) => {
    const cleanName = String(name || '').trim();
    if (cleanName && KNOWN_TOOL_NAME_SET.has(cleanName)) {
      calls.push({
        id: `dsml_${startIndex + calls.length}`,
        name: cleanName,
        arguments: parseInvokeParams(body || '', STD_PARAM_BLOCK_RE),
        source: 'dsml'
      });
      return '';
    }
    return _;
  });

  return { cleaned, calls };
}

const CONTROL_TOKEN_RE = /<\|(?:eot_id|endoftext|im_end|im_start|end|assistant|user|system|tool_call|\/tool_call|tool_calls_section_begin|tool_calls_section_end|tool_call_begin|tool_call_end|tool_call_argument_begin|tool_call_argument_end|call|\/call|plugin|\/plugin)\|>|<\/?tool_call>|<\/s>/gi;
const STRAY_DIAMOND_RE = /[◇◆]+\s*\}?/g;
const STREAM_PARTIAL_TAIL_RE = /(?:<tool_call\b[\s\S]*$|<function_calls\b[\s\S]*$|\[\[TOOL_CALL\b[\s\S]*$|```(?:tool_call|tool-call|toolcall)\b[\s\S]*$)/i;

/**
 * 强力清洗助手输出，彻底断绝原始工具调用 JSON、DeepSeek DSML 标签与模型控制符泄漏到气泡中：
 * - ```tool_call ... ``` / ```tool-call ... ``` / ```toolcall ... ```
 * - 含工具调用对象的 ```json ... ``` 围栏块
 * - DeepSeek `<｜DSML｜calls>...</｜DSML｜calls>`（全角｜/半角|/空格变体）与 `<function_calls>`
 * - 流式尚未闭合的半截 DSML / `<tool_call` / `<function_calls` / `[[TOOL_CALL` 尾巴
 * - [[TOOL_CALL:...]] / <tool_call>...</tool_call> / <|tool_call|>...<|/tool_call|>
 * - 裸露的 JSON 工具调用对象（含嵌套参数）及尾随 `◇}` / `◇` / `<|eot_id|>` / `<|endoftext|>` 等控制符
 */
export function sanitizeAssistantOutput(raw: string): string {
  let text = String(raw ?? '');
  if (!text) return '';

  // 1. 剥离 DeepSeek DSML 与 <function_calls> 完整块
  text = parseDsmlToolCalls(text, 0).cleaned;

  // 2. 剥离显式 tool_call 代码块
  text = text.replace(/```(?:tool_call|tool-call|toolcall)\s*[\s\S]*?```/gi, '');

  // 3. 剥离普通 ```json ... ``` 代码块中实际为工具调用对象的块（保留正常示例代码块）
  text = text.replace(/```(?:json)?\s*([\s\S]*?)\s*```/gi, (full, body: string) => {
    try {
      const parsed = JSON.parse(body.trim());
      if (isLikelyToolCallPayload(parsed)) return '';
    } catch {
      // 普通代码块保持原样
    }
    return full;
  });

  // 4. 剥离标签包裹的工具调用
  text = text.replace(/\[\[TOOL_CALL\s*:\s*[\s\S]*?\]\]/gi, '');
  text = text.replace(/<tool_call>[\s\S]*?<\/tool_call>/gi, '');
  text = text.replace(/<\|tool_call\|>[\s\S]*?<\|\/tool_call\|>/gi, '');
  text = text.replace(/<\|tool_calls_section_begin\|>[\s\S]*?<\|tool_calls_section_end\|>/gi, '');

  // 5. 剥离正文中裸露的 JSON 工具调用对象及紧随的 `◇}`
  text = stripAndExtractBareToolJson(text, 0).cleaned;

  // 6. 剥离流式未闭合的半截 DSML / tool_call / function_calls 尾块
  text = text.replace(DSML_PARTIAL_TAIL_RE, '');
  text = text.replace(STREAM_PARTIAL_TAIL_RE, '');

  // 7. 剥离残留的 DSML 孤立标签、全角特殊 token、控制符与孤立 `◇}` / `◇`
  text = text.replace(DSML_STRAY_TAG_RE, '');
  text = text.replace(CONTROL_TOKEN_RE, '');
  text = text.replace(FULLWIDTH_SPECIAL_TOKEN_RE, '');
  text = text.replace(STRAY_DIAMOND_RE, '');

  // 8. 收敛多余空行与首尾空白
  return text.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

function appendUniqueCalls(target: ParsedToolCall[], incoming: ParsedToolCall[]): void {
  const seen = new Set(target.map((c) => `${c.name}::${JSON.stringify(c.arguments || {})}`));
  for (const call of incoming) {
    const key = `${call.name}::${JSON.stringify(call.arguments || {})}`;
    if (seen.has(key)) continue;
    seen.add(key);
    target.push(call);
  }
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

  // 优先解析 DeepSeek DSML / <function_calls> 文本块调用
  const dsmlScan = parseDsmlToolCalls(text, toolCalls.length);
  appendUniqueCalls(toolCalls, dsmlScan.calls);

  // 解析 ```tool_call ... ``` 围栏块并从正文剔除
  let cleanedText = dsmlScan.cleaned.replace(/```(?:tool_call|tool-call|toolcall)\s*([\s\S]*?)\s*```/gi, (_, jsonBody: string) => {
    const extracted = normalizeParsedBlock(jsonBody, 'fence', toolCalls.length);
    appendUniqueCalls(toolCalls, extracted);
    return '';
  });

  // 解析 ```json ... ``` 围栏中伪装成普通代码块的合法工具调用
  cleanedText = cleanedText.replace(/```(?:json)?\s*([\s\S]*?)\s*```/gi, (full, jsonBody: string) => {
    try {
      const parsed = JSON.parse(jsonBody.trim());
      if (isLikelyToolCallPayload(parsed)) {
        const extracted = normalizeParsedBlock(jsonBody, 'fence', toolCalls.length);
        appendUniqueCalls(toolCalls, extracted);
        return '';
      }
    } catch {
      // 普通代码块保留
    }
    return full;
  });

  // 解析 [[TOOL_CALL:...]] / <tool_call>...</tool_call> / <|tool_call|>...<|/tool_call|> 标签块
  cleanedText = cleanedText.replace(/\[\[TOOL_CALL\s*:\s*([\s\S]*?)\]\]/gi, (_, jsonBody: string) => {
    const extracted = normalizeParsedBlock(jsonBody, 'tag', toolCalls.length);
    appendUniqueCalls(toolCalls, extracted);
    return '';
  });
  cleanedText = cleanedText.replace(/<tool_call>\s*([\s\S]*?)\s*<\/tool_call>/gi, (_, jsonBody: string) => {
    const extracted = normalizeParsedBlock(jsonBody, 'tag', toolCalls.length);
    appendUniqueCalls(toolCalls, extracted);
    return '';
  });
  cleanedText = cleanedText.replace(/<\|tool_call\|>\s*([\s\S]*?)\s*<\|\/tool_call\|>/gi, (_, jsonBody: string) => {
    const extracted = normalizeParsedBlock(jsonBody, 'tag', toolCalls.length);
    appendUniqueCalls(toolCalls, extracted);
    return '';
  });

  // 解析正文中裸露的 JSON 工具调用对象（如 `{"name":"get_study_summary","arguments":{}} ◇}`）
  const bareScan = stripAndExtractBareToolJson(cleanedText, toolCalls.length);
  appendUniqueCalls(toolCalls, bareScan.calls);
  cleanedText = sanitizeAssistantOutput(bareScan.cleaned);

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
  webSearch?: (args: { query: string }) => unknown | Promise<unknown>;
  favoriteWord?: (args: { word: string; note?: string }) => ToolWriteCallbackResult | void | Promise<ToolWriteCallbackResult | void>;
  addWordMistake?: (args: { word: string; reason?: string }) => ToolWriteCallbackResult | void | Promise<ToolWriteCallbackResult | void>;
  addCustomWord?: (args: {
    word: string;
    meaning: string;
    tier?: CustomWordTier;
    phonetic?: string;
    pos?: string;
    example?: string;
    note?: string;
    favorite?: boolean;
    mistake?: boolean;
  }) => ToolWriteCallbackResult | void | Promise<ToolWriteCallbackResult | void>;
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
  if (toolId === 'add_custom_word') {
    const word = String(args.word ?? '').trim();
    return {
      undoLabel: `撤回扩展生词「${word || '单词'}」`,
      undoPayload: { action: 'remove_custom_word', word }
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
    if (name === 'web_search') {
      const query = String(args.query ?? args.q ?? args.keyword ?? '').trim();
      if (!query) throw new Error('缺少 query 参数');
      if (!runtime.webSearch) throw new Error('未挂载 webSearch 回调');
      const raw = await runtime.webSearch({ query });
      if (raw && typeof raw === 'object') {
        const res = raw as Record<string, unknown>;
        if (res.ok === false) {
          const errMsg = typeof res.error === 'string' && res.error.trim()
            ? res.error.trim()
            : '联网搜索失败';
          return {
            ok: false,
            toolId: name,
            group: 'read',
            summary: `联网检索「${query}」失败：${errMsg}`,
            error: errMsg
          };
        }
        const rawList = Array.isArray(res.sources)
          ? res.sources
          : Array.isArray(res.snippets)
            ? res.snippets
            : Array.isArray(res.items)
              ? res.items
              : [];
        const sources = rawList
          .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
          .map((item) => ({
            title: String(item.title ?? '').trim(),
            ...(typeof item.url === 'string' && item.url.trim() ? { url: item.url.trim() } : {}),
            ...(typeof item.snippet === 'string' && item.snippet.trim() ? { snippet: item.snippet.trim() } : {})
          }))
          .filter((item) => item.title || item.snippet || item.url);
        const searchSummary = typeof res.summary === 'string' ? res.summary.trim() : '';
        return {
          ok: true,
          toolId: name,
          group: 'read',
          summary: sources.length > 0
            ? `已联网检索「${query}」（${sources.length} 条参考来源）。`
            : `已联网检索「${query}」。`,
          data: {
            query,
            ...(searchSummary ? { summary: searchSummary } : {}),
            sources
          }
        };
      }
      return {
        ok: true,
        toolId: name,
        group: 'read',
        summary: `已联网检索「${query}」。`,
        data: { query, sources: [], result: raw }
      };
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
    } else if (name === 'add_custom_word') {
      const word = String(args.word ?? '').trim();
      if (!word) throw new Error('缺少 word 参数');
      const meaning = String(args.meaning ?? '').trim();
      if (!meaning) throw new Error('缺少 meaning 参数');
      if (!runtime.addCustomWord) throw new Error('未挂载 addCustomWord 回调');
      const tier = normalizeCustomWordTier(args.tier);
      const phonetic = typeof args.phonetic === 'string' ? args.phonetic.trim() : undefined;
      const pos = typeof args.pos === 'string' ? args.pos.trim() : undefined;
      const example = typeof args.example === 'string' ? args.example.trim() : undefined;
      const note = typeof args.note === 'string' ? args.note.trim() : undefined;
      const favorite = args.favorite === true;
      const mistake = args.mistake === true;
      writeResult = await runtime.addCustomWord({
        word,
        meaning,
        tier,
        ...(phonetic ? { phonetic } : {}),
        ...(pos ? { pos } : {}),
        ...(example ? { example } : {}),
        ...(note ? { note } : {}),
        favorite,
        mistake
      });
    } else if (name === 'favorite_question') {
      const questionId = String(args.questionId ?? '').trim();
      if (!questionId) throw new Error('缺少 questionId 参数');
      if (!runtime.favoriteQuestion) throw new Error('未挂载 favoriteQuestion 回调');
      const passageId = typeof args.passageId === 'string' ? args.passageId.trim() : undefined;
      writeResult = await runtime.favoriteQuestion({ passageId, questionId });
    } else if (name === 'favorite_passage') {
      const passageId = String(args.passageId ?? '').trim();
      if (!passageId) throw new Error('缺少 passageId 参数');
      if (!runtime.favoritePassage) throw new Error('未挂载 favoritePassage 回调');
      writeResult = await runtime.favoritePassage({ passageId });
    } else {
      throw new Error(`未实现的写入工具：${name}`);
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

/* ── 工具回执展示去重（避免出现「已读取 已读取学情总览。」） ── */

const READ_PREFIX_RE = /^(?:已读取|已查询|已获取|已检索)\s*/;
const WRITE_PREFIX_RE = /^(?:已执行|已完成)\s*/;
const ANY_DONE_VERB_RE = /^(?:已读取|已查询|已获取|已检索|已收藏|已加入|已记入|已执行|已完成|已将|已撤销|已撤回)/;

export interface ToolReceiptDisplay {
  tag: string;
  text: string;
  showReadIcon: boolean;
}

export function formatToolReceiptDisplay(receipt: {
  group: 'read' | 'write';
  ok: boolean;
  summary: string;
  blocked?: boolean;
  undone?: boolean;
}): ToolReceiptDisplay {
  const rawSummary = String(receipt?.summary ?? '').trim();

  if (receipt.undone) {
    return {
      tag: '已撤销',
      text: rawSummary.replace(/^已撤销\s*/, '') || rawSummary,
      showReadIcon: false
    };
  }

  if (!receipt.ok) {
    return {
      tag: receipt.blocked ? '已拦截' : '失败',
      text: rawSummary,
      showReadIcon: false
    };
  }

  if (receipt.group === 'read') {
    if (READ_PREFIX_RE.test(rawSummary) || ANY_DONE_VERB_RE.test(rawSummary)) {
      return {
        tag: '',
        text: rawSummary,
        showReadIcon: true
      };
    }
    return {
      tag: '学情查询',
      text: rawSummary,
      showReadIcon: true
    };
  }

  // write && ok
  const cleanedWrite = rawSummary.replace(WRITE_PREFIX_RE, '').trim();
  return {
    tag: '已执行',
    text: cleanedWrite || rawSummary,
    showReadIcon: false
  };
}

/* ── 工具二轮回传与厂商不兼容自动降级 ── */

export interface ToolFollowUpRequest {
  apiMessages: AgentMessage[];
  assistantContent: string;
  toolCalls: ParsedToolCall[];
  receipts: ToolExecutionReceipt[];
  model: string;
  features: AiFeatureFlags;
  systemPrompt: string;
  contextText?: string;
  maxTokens?: number;
  reasoningEffort?: ReasoningEffort;
  apiBase?: string;
}

export interface ToolFollowUpOutcome {
  ok: boolean;
  content: string;
  truncated: boolean;
  usedFallback: boolean;
  error?: string;
}

export interface ToolFollowUpDeps {
  postStandardFollowUp: (body: Record<string, unknown>) => Promise<{ ok: boolean; status?: number; payload?: unknown; error?: string }>;
  streamFallback: (
    messages: Array<{ role: 'user' | 'assistant'; content: string }>,
    systemPrompt: string
  ) => Promise<{ ok: boolean; text: string; truncated?: boolean; error?: string }>;
  isCancelled?: () => boolean;
}

export function buildToolFallbackUserPrompt(receipts: ToolExecutionReceipt[]): string {
  const payload = receipts.map((r) => ({
    tool: r.toolId,
    ok: r.ok,
    summary: r.summary,
    ...(r.data !== undefined ? { data: r.data } : {}),
    ...(r.error ? { error: r.error } : {})
  }));
  return [
    '以下是刚才为你查询/执行工具得到的结构化结果，请直接基于这些真实数据用简体中文给出清晰、有用的分析与建议（不要输出工具调用语法，也不要重复工具回执前缀）：',
    '```json',
    JSON.stringify(payload, null, 2),
    '```'
  ].join('\n');
}

function checkTruncatedPayload(payload: unknown): boolean {
  if (!payload || typeof payload !== 'object') return false;
  const choices = (payload as Record<string, unknown>).choices;
  if (!Array.isArray(choices) || !choices.length) return false;
  const raw = (choices[0] as Record<string, unknown>)?.finish_reason;
  return typeof raw === 'string' && raw.trim().toLowerCase() === 'length';
}

/**
 * 稳健的工具调用二轮汇总：
 * 1. 先按标准 OpenAI `assistant(tool_calls) + role: 'tool'` 发送不带 tools 的请求，防止无限递归；
 * 2. 若返回 HTTP 错误、空正文或厂商不兼容 `role: 'tool'`，立刻降级用标准 user 消息携带结构化数据走流式吐字；
 * 3. 若降级仍失败，回落到第一轮正文或回执摘要，确保永不卡死在空正文/思考中。
 */
export async function runToolFollowUp(
  req: ToolFollowUpRequest,
  deps: ToolFollowUpDeps
): Promise<ToolFollowUpOutcome> {
  const cappedCalls = req.toolCalls.slice(0, 6);
  const cappedReceipts = req.receipts.slice(0, 6);

  const openaiCalls = cappedCalls.map((c, idx) => ({
    id: c.id || `call_${idx}`,
    type: 'function',
    function: {
      name: c.name,
      arguments: typeof c.rawArguments === 'string' && c.rawArguments.trim()
        ? c.rawArguments
        : JSON.stringify(c.arguments || {})
    }
  }));

  const toolReplyMessages: AgentMessage[] = cappedCalls.map((call, idx) => {
    const receipt = cappedReceipts[idx];
    return {
      role: 'tool',
      tool_call_id: call.id || `call_${idx}`,
      name: call.name,
      content: JSON.stringify({
        ok: receipt?.ok ?? false,
        summary: receipt?.summary ?? '',
        ...(receipt?.data !== undefined ? { data: receipt.data } : {}),
        ...(receipt?.error ? { error: receipt.error } : {})
      })
    };
  });

  const followUpBody = buildAgentRequestBody({
    messages: [
      ...req.apiMessages,
      {
        role: 'assistant',
        content: req.assistantContent || null,
        tool_calls: openaiCalls
      },
      ...toolReplyMessages
    ],
    model: req.model,
    features: req.features,
    systemPrompt: req.systemPrompt,
    contextText: req.contextText,
    stream: false,
    reasoningEffort: req.reasoningEffort,
    apiBase: req.apiBase
  });
  if (Number.isFinite(req.maxTokens)) {
    followUpBody.max_tokens = req.maxTokens;
  }
  // 禁止递归再调工具，避免死循环与 Gemini 无 tools 时带 tool_choice 报 400
  delete followUpBody.tools;
  delete followUpBody.tool_choice;

  const firstAttempt = await deps.postStandardFollowUp(followUpBody);
  if (deps.isCancelled?.()) {
    return { ok: false, content: '', truncated: false, usedFallback: false, error: '已停止生成' };
  }

  if (firstAttempt.ok) {
    const parsed = parseToolCallsFromResponse(firstAttempt.payload);
    const cleanFinal = sanitizeAssistantOutput(parsed.content || '');
    if (cleanFinal) {
      return {
        ok: true,
        content: cleanFinal,
        truncated: checkTruncatedPayload(firstAttempt.payload),
        usedFallback: false
      };
    }
  }

  // 双保险降级：不带 tools，把工具返回的结构化数据作为 user 消息喂给流式对话
  const flattenContent = (content: AgentMessage['content']): string => {
    if (typeof content === 'string') return content;
    if (!Array.isArray(content)) return '';
    const texts: string[] = [];
    let imageCount = 0;
    for (const part of content) {
      if (!part || typeof part !== 'object') continue;
      if (part.type === 'text' && typeof part.text === 'string' && part.text.trim()) {
        texts.push(part.text.trim());
      } else if (part.type === 'image_url') {
        imageCount += 1;
      }
    }
    const joined = texts.join('\n');
    if (imageCount > 0) {
      const prefix = `[附带 ${imageCount} 张图片]`;
      return joined ? `${prefix}\n${joined}` : prefix;
    }
    return joined;
  };
  const fallbackSys = buildAgentSystemPrompt(
    req.systemPrompt,
    { ...req.features, aiReadToolsEnabled: false, aiWriteToolsEnabled: false },
    req.contextText
  );
  const fallbackMessages: Array<{ role: 'user' | 'assistant'; content: string }> = [
    ...req.apiMessages
      .filter((m): m is AgentMessage & { role: 'user' | 'assistant' } => m.role === 'user' || m.role === 'assistant')
      .map((m) => {
        const plain = flattenContent(m.content);
        return {
          role: m.role,
          content: m.role === 'assistant' ? sanitizeAssistantOutput(plain) : plain
        };
      })
      .filter((m) => m.content.trim().length > 0),
    {
      role: 'user',
      content: buildToolFallbackUserPrompt(cappedReceipts)
    }
  ];

  const fallbackRes = await deps.streamFallback(fallbackMessages, fallbackSys);
  if (deps.isCancelled?.()) {
    return { ok: false, content: '', truncated: false, usedFallback: true, error: '已停止生成' };
  }

  const fallbackText = sanitizeAssistantOutput(fallbackRes.text || '');
  if (fallbackRes.ok && fallbackText) {
    return {
      ok: true,
      content: fallbackText,
      truncated: fallbackRes.truncated === true,
      usedFallback: true
    };
  }
  if (fallbackText) {
    return {
      ok: true,
      content: fallbackText,
      truncated: fallbackRes.truncated === true,
      usedFallback: true,
      error: fallbackRes.error
    };
  }

  const emergency = sanitizeAssistantOutput(req.assistantContent || '')
    || cappedReceipts.map((r) => r.summary).filter(Boolean).join('\n');
  return {
    ok: Boolean(emergency),
    content: emergency || '工具已执行，但汇总回复暂时不可用，请重试。',
    truncated: false,
    usedFallback: true,
    error: fallbackRes.error || firstAttempt.error
  };
}
