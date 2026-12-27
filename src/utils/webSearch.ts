/**
 * 联网查设适配器：兼容 Tavily / Bocha / Serper / Custom 通用 JSON 端点。
 *
 * 硬约束：
 * - 严守 `networkEnabled && webSearchEnabled` 双重门控，任一关闭绝不发出网络请求。
 * - 优先复用本地 LoreCard 设定卡缓存，命中时零外部调用。
 * - 搜索失败优雅降级，不阻断出题流程。
 */

import type { WebSearchProvider } from '@/utils/aiComplexity';
import { findLoreCardByKeyword, type LoreCard } from '@/utils/examStudio';

export const DEFAULT_SEARCH_ENDPOINTS: Readonly<Record<WebSearchProvider, string>> = {
  tavily: 'https://api.tavily.com/search',
  bocha: 'https://api.bochaai.com/v1/web-search',
  serper: 'https://google.serper.dev/search',
  custom: ''
};

export interface WebSearchConfig {
  networkEnabled: boolean;
  webSearchEnabled: boolean;
  provider: WebSearchProvider;
  apiKey: string;
  endpoint?: string;
}

export interface WebSearchResultItem {
  title: string;
  snippet: string;
  url?: string;
}

export interface WebSearchFetcherRequest {
  url: string;
  method: 'POST';
  headers: Record<string, string>;
  body: string;
  timeoutMs: number;
}

export interface WebSearchFetcherResponse {
  status: number;
  text: string;
}

export type WebSearchFetcher = (req: WebSearchFetcherRequest) => Promise<WebSearchFetcherResponse>;

export interface SearchWebLoreResult {
  ok: boolean;
  keyword: string;
  summary: string;
  items: WebSearchResultItem[];
  provider: WebSearchProvider;
  error?: string;
}

export interface WebSearchResult {
  ok: boolean;
  query: string;
  summary: string;
  snippets: WebSearchResultItem[];
  provider: WebSearchProvider;
  error?: string;
}

const DEFAULT_TIMEOUT_MS = 12000;

export function resolveWebSearchEndpoint(provider: WebSearchProvider, endpoint?: string): string {
  const custom = typeof endpoint === 'string' ? endpoint.trim() : '';
  if (custom) return custom;
  return DEFAULT_SEARCH_ENDPOINTS[provider] ?? '';
}

function isHttpUrl(url: string): boolean {
  return /^https?:\/\/[^\s/]+/i.test(url);
}

/**
 * 双重总开关门控：必须同时开启应用 `network` 总开关与 `webSearchEnabled`，
 * 且端点地址合法（标准搜索商另需非空 apiKey）。
 */
export function canUseWebSearch(
  config: Pick<WebSearchConfig, 'networkEnabled' | 'webSearchEnabled' | 'provider' | 'apiKey' | 'endpoint'>
): boolean {
  if (!config || config.networkEnabled !== true || config.webSearchEnabled !== true) {
    return false;
  }
  const url = resolveWebSearchEndpoint(config.provider, config.endpoint);
  if (!isHttpUrl(url)) return false;
  if (config.provider !== 'custom' && !String(config.apiKey ?? '').trim()) {
    return false;
  }
  return true;
}

/**
 * 将搜索结果浓缩为 80–150 字以内的设定摘要，避免把整页杂讯塞进 Prompt。
 */
export function condenseLoreSummary(rawText: string, maxChars = 140): string {
  const cleaned = String(rawText ?? '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\[([^\]]+)\]\([^\)]+\)/g, '$1')
    .replace(/[#*_`>~]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  if (cleaned.length <= maxChars) return cleaned;

  const slice = cleaned.slice(0, maxChars);
  const lastBreak = Math.max(
    slice.lastIndexOf('。'),
    slice.lastIndexOf('；'),
    slice.lastIndexOf('. '),
    slice.lastIndexOf('!'),
    slice.lastIndexOf('?')
  );
  if (lastBreak >= Math.floor(maxChars * 0.55)) {
    return slice.slice(0, lastBreak + 1).trim();
  }
  return `${slice.trim()}…`;
}

export function buildSearchRequest(
  config: WebSearchConfig,
  keyword: string
): { url: string; headers: Record<string, string>; body: string } {
  const url = resolveWebSearchEndpoint(config.provider, config.endpoint);
  const key = String(config.apiKey ?? '').trim();
  const query = keyword.trim();

  if (config.provider === 'tavily') {
    return {
      url,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`
      },
      body: JSON.stringify({
        api_key: key,
        query,
        search_depth: 'basic',
        include_answer: true,
        max_results: 5
      })
    };
  }

  if (config.provider === 'bocha') {
    return {
      url,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`
      },
      body: JSON.stringify({
        query,
        summary: true,
        count: 5
      })
    };
  }

  if (config.provider === 'serper') {
    return {
      url,
      headers: {
        'Content-Type': 'application/json',
        'X-API-KEY': key
      },
      body: JSON.stringify({
        q: query,
        num: 5
      })
    };
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json'
  };
  if (key) {
    headers.Authorization = `Bearer ${key}`;
  }
  return {
    url,
    headers,
    body: JSON.stringify({
      query,
      keyword: query,
      max_results: 5
    })
  };
}

function asItemArray(value: unknown): Array<Record<string, unknown>> {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'));
}

export function parseSearchResponse(
  provider: WebSearchProvider,
  payload: unknown
): { answer?: string; items: WebSearchResultItem[] } {
  if (!payload || typeof payload !== 'object') {
    return { items: [] };
  }
  const data = payload as Record<string, unknown>;

  if (provider === 'tavily') {
    const answer = typeof data.answer === 'string' && data.answer.trim() ? data.answer.trim() : undefined;
    const items = asItemArray(data.results).map((entry) => ({
      title: String(entry.title ?? '').trim(),
      snippet: String(entry.content ?? entry.snippet ?? '').trim(),
      ...(typeof entry.url === 'string' && entry.url ? { url: entry.url } : {})
    })).filter((i) => i.title || i.snippet);
    return { answer, items };
  }

  if (provider === 'bocha') {
    const nested = (data.data as Record<string, unknown> | undefined) ?? data;
    const webPages = (nested?.webPages as Record<string, unknown> | undefined) ?? {};
    const list = asItemArray(webPages.value ?? nested?.results);
    const answer = typeof nested?.summary === 'string' && nested.summary.trim()
      ? nested.summary.trim()
      : typeof data.answer === 'string' && data.answer.trim()
        ? data.answer.trim()
        : undefined;
    const items = list.map((entry) => ({
      title: String(entry.name ?? entry.title ?? '').trim(),
      snippet: String(entry.summary ?? entry.snippet ?? entry.content ?? '').trim(),
      ...(typeof entry.url === 'string' && entry.url ? { url: entry.url } : {})
    })).filter((i) => i.title || i.snippet);
    return { answer, items };
  }

  if (provider === 'serper') {
    const kg = data.knowledgeGraph as Record<string, unknown> | undefined;
    const box = data.answerBox as Record<string, unknown> | undefined;
    const answerCandidate = kg?.description ?? box?.snippet ?? box?.answer;
    const answer = typeof answerCandidate === 'string' && answerCandidate.trim()
      ? answerCandidate.trim()
      : undefined;
    const items = asItemArray(data.organic).map((entry) => ({
      title: String(entry.title ?? '').trim(),
      snippet: String(entry.snippet ?? '').trim(),
      ...(typeof entry.link === 'string' && entry.link ? { url: entry.link } : {})
    })).filter((i) => i.title || i.snippet);
    return { answer, items };
  }

  // custom 通用端点：尽量兼容常见字段名
  const answerCandidate = data.summary ?? data.answer ?? data.content;
  const answer = typeof answerCandidate === 'string' && answerCandidate.trim()
    ? answerCandidate.trim()
    : undefined;
  const list = asItemArray(data.results ?? data.items ?? data.data);
  const items = list.map((entry) => ({
    title: String(entry.title ?? entry.name ?? '').trim(),
    snippet: String(entry.snippet ?? entry.summary ?? entry.content ?? '').trim(),
    ...(typeof entry.url === 'string' && entry.url ? { url: entry.url } : {})
  })).filter((i) => i.title || i.snippet);
  return { answer, items };
}

interface NativeHttp {
  post: (options: Record<string, unknown>) => Promise<{ status?: number; data?: unknown }>;
}

function nativeBridge(): NativeHttp | null {
  if (typeof window === 'undefined') return null;
  const capacitor = (window as unknown as {
    Capacitor?: { isNativePlatform?: () => boolean; Plugins?: { CapacitorHttp?: NativeHttp } };
  })?.Capacitor;
  if (!capacitor?.isNativePlatform?.()) return null;
  return capacitor.Plugins?.CapacitorHttp ?? null;
}

const defaultFetcher: WebSearchFetcher = async (req) => {
  const native = nativeBridge();
  if (native) {
    let timer: ReturnType<typeof setTimeout> | null = null;
    try {
      const timeoutPromise = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('联网搜索请求超时')), req.timeoutMs + 2000);
      });
      const response = await Promise.race([
        native.post({
          url: req.url,
          headers: req.headers,
          data: JSON.parse(req.body),
          connectTimeout: Math.min(8000, req.timeoutMs),
          readTimeout: req.timeoutMs
        }),
        timeoutPromise
      ]);
      return {
        status: Number(response?.status) || 0,
        text: typeof response?.data === 'string' ? response.data : JSON.stringify(response?.data ?? '')
      };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), req.timeoutMs) : null;
  try {
    const response = await fetch(req.url, {
      method: req.method,
      headers: req.headers,
      body: req.body,
      signal: controller?.signal
    });
    return {
      status: response.status,
      text: await response.text()
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
};

export async function searchWebLore(
  config: WebSearchConfig,
  keyword: string,
  options: { fetcher?: WebSearchFetcher; timeoutMs?: number } = {}
): Promise<SearchWebLoreResult> {
  const cleanKeyword = String(keyword ?? '').trim();
  const provider = config.provider;

  if (!config.networkEnabled) {
    return {
      ok: false,
      keyword: cleanKeyword,
      summary: '',
      items: [],
      provider,
      error: '联网总开关已关闭，已阻止外部搜索请求。'
    };
  }
  if (!config.webSearchEnabled) {
    return {
      ok: false,
      keyword: cleanKeyword,
      summary: '',
      items: [],
      provider,
      error: '联网查设功能未开启，已跳过外部搜索。'
    };
  }
  if (!canUseWebSearch(config)) {
    return {
      ok: false,
      keyword: cleanKeyword,
      summary: '',
      items: [],
      provider,
      error: '联网查设参数不完整，请检查接口地址与 API Key。'
    };
  }
  if (!cleanKeyword) {
    return {
      ok: false,
      keyword: '',
      summary: '',
      items: [],
      provider,
      error: '检索关键词不能为空。'
    };
  }

  const request = buildSearchRequest(config, cleanKeyword);
  const fetcher = options.fetcher ?? defaultFetcher;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  try {
    const response = await fetcher({
      url: request.url,
      method: 'POST',
      headers: request.headers,
      body: request.body,
      timeoutMs
    });

    if (response.status < 200 || response.status >= 300) {
      return {
        ok: false,
        keyword: cleanKeyword,
        summary: '',
        items: [],
        provider,
        error: `搜索接口返回异常状态（${response.status}）。`
      };
    }

    let payload: unknown;
    try {
      payload = JSON.parse(response.text);
    } catch {
      return {
        ok: false,
        keyword: cleanKeyword,
        summary: '',
        items: [],
        provider,
        error: '搜索接口返回的不是有效 JSON。'
      };
    }

    const parsed = parseSearchResponse(provider, payload);
    const mergedRaw = parsed.answer
      || parsed.items
        .slice(0, 3)
        .map((item) => item.snippet || item.title)
        .filter(Boolean)
        .join('；');
    const summary = condenseLoreSummary(mergedRaw, 140);

    if (!summary) {
      return {
        ok: false,
        keyword: cleanKeyword,
        summary: '',
        items: parsed.items,
        provider,
        error: '未检索到可用设定摘要。'
      };
    }

    return {
      ok: true,
      keyword: cleanKeyword,
      summary,
      items: parsed.items,
      provider
    };
  } catch (err) {
    return {
      ok: false,
      keyword: cleanKeyword,
      summary: '',
      items: [],
      provider,
      error: `联网检索失败：${(err as Error)?.message ?? String(err)}`
    };
  }
}

export interface ResolveLoreParams {
  keyword: string;
  cards: LoreCard[];
  config: WebSearchConfig;
  fetcher?: WebSearchFetcher;
  now?: number;
}

export interface ResolveLoreResult {
  card: LoreCard | null;
  fromCache: boolean;
  created: boolean;
  usedNetwork: boolean;
  error?: string;
}

/**
 * 优先命中本地设定卡缓存；未命中且联网搜索可用时才调用外部 API 并沉淀为 source: 'web' 卡片。
 * 任何失败均优雅降级返回 card: null，绝不抛错阻断出题。
 */
export async function resolveLoreWithCache(params: ResolveLoreParams): Promise<ResolveLoreResult> {
  const cleanKeyword = String(params.keyword ?? '').trim();
  if (!cleanKeyword) {
    return { card: null, fromCache: false, created: false, usedNetwork: false };
  }

  const cached = findLoreCardByKeyword(params.cards, cleanKeyword);
  if (cached) {
    return { card: cached, fromCache: true, created: false, usedNetwork: false };
  }

  if (!canUseWebSearch(params.config)) {
    return { card: null, fromCache: false, created: false, usedNetwork: false };
  }

  const result = await searchWebLore(params.config, cleanKeyword, { fetcher: params.fetcher });
  if (!result.ok || !result.summary) {
    return {
      card: null,
      fromCache: false,
      created: false,
      usedNetwork: true,
      error: result.error
    };
  }

  const updatedAt = params.now ?? Date.now();
  const slug = cleanKeyword.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5]+/gi, '_').slice(0, 32) || 'card';
  const card: LoreCard = {
    id: `lore_web_${slug}_${updatedAt}`,
    keyword: cleanKeyword,
    summary: result.summary,
    source: 'web',
    updatedAt
  };
  return {
    card,
    fromCache: false,
    created: true,
    usedNetwork: true
  };
}

/**
 * 通用联网检索（供全屏 AI / 悬浮球 `web_search` 工具共用）。
 * 严守 `networkEnabled && webSearchEnabled` 双门控，兼容 Tavily / Bocha / Serper / Custom。
 */
export async function searchWebGeneral(
  query: string,
  cfg: WebSearchConfig,
  fetcher?: WebSearchFetcher,
  options: { timeoutMs?: number } = {}
): Promise<WebSearchResult> {
  const cleanQuery = String(query ?? '').trim();
  const provider = cfg.provider;

  if (!cfg.networkEnabled) {
    return {
      ok: false,
      query: cleanQuery,
      summary: '',
      snippets: [],
      provider,
      error: '联网总开关已关闭，已阻止外部搜索请求。'
    };
  }
  if (!cfg.webSearchEnabled) {
    return {
      ok: false,
      query: cleanQuery,
      summary: '',
      snippets: [],
      provider,
      error: '联网搜索功能未开启，已跳过外部搜索。'
    };
  }
  if (!canUseWebSearch(cfg)) {
    return {
      ok: false,
      query: cleanQuery,
      summary: '',
      snippets: [],
      provider,
      error: '联网搜索参数不完整，请检查接口地址与 API Key。'
    };
  }
  if (!cleanQuery) {
    return {
      ok: false,
      query: '',
      summary: '',
      snippets: [],
      provider,
      error: '检索关键词不能为空。'
    };
  }

  const request = buildSearchRequest(cfg, cleanQuery);
  const runFetch = fetcher ?? defaultFetcher;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  try {
    const response = await runFetch({
      url: request.url,
      method: 'POST',
      headers: request.headers,
      body: request.body,
      timeoutMs
    });

    if (response.status < 200 || response.status >= 300) {
      return {
        ok: false,
        query: cleanQuery,
        summary: '',
        snippets: [],
        provider,
        error: `搜索接口返回异常状态（${response.status}）。`
      };
    }

    let payload: unknown;
    try {
      payload = JSON.parse(response.text);
    } catch {
      return {
        ok: false,
        query: cleanQuery,
        summary: '',
        snippets: [],
        provider,
        error: '搜索接口返回的不是有效 JSON。'
      };
    }

    const parsed = parseSearchResponse(provider, payload);
    const snippets = parsed.items.slice(0, 5);
    const mergedRaw = parsed.answer
      || snippets
        .slice(0, 4)
        .map((item) => [item.title, item.snippet].filter(Boolean).join('：'))
        .filter(Boolean)
        .join('；');
    const summary = condenseLoreSummary(mergedRaw, 360);

    if (!summary && snippets.length === 0) {
      return {
        ok: false,
        query: cleanQuery,
        summary: '',
        snippets: [],
        provider,
        error: '未检索到可用公开资料。'
      };
    }

    return {
      ok: true,
      query: cleanQuery,
      summary: summary || snippets.map((s) => s.title || s.snippet).filter(Boolean).slice(0, 3).join('；'),
      snippets,
      provider
    };
  } catch (err) {
    return {
      ok: false,
      query: cleanQuery,
      summary: '',
      snippets: [],
      provider,
      error: `联网检索失败：${(err as Error)?.message ?? String(err)}`
    };
  }
}

export async function testWebSearchConnection(
  config: WebSearchConfig,
  options: { fetcher?: WebSearchFetcher; keyword?: string; timeoutMs?: number } = {}
): Promise<SearchWebLoreResult> {
  return searchWebLore(config, options.keyword ?? 'Economist editorial style', {
    fetcher: options.fetcher,
    timeoutMs: options.timeoutMs
  });
}
