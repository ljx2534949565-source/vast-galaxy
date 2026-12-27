import { describe, expect, it, vi } from 'vitest';
import type { LoreCard } from '@/utils/examStudio';
import {
  DEFAULT_SEARCH_ENDPOINTS,
  buildSearchRequest,
  canUseWebSearch,
  condenseLoreSummary,
  parseSearchResponse,
  resolveLoreWithCache,
  searchWebGeneral,
  searchWebLore,
  testWebSearchConnection,
  type WebSearchConfig,
  type WebSearchFetcher
} from '@/utils/webSearch';

function baseConfig(overrides: Partial<WebSearchConfig> = {}): WebSearchConfig {
  return {
    networkEnabled: true,
    webSearchEnabled: true,
    provider: 'tavily',
    apiKey: 'tvly-test-key',
    ...overrides
  };
}

describe('webSearch gating', () => {
  it('blocks external requests when networkEnabled or webSearchEnabled is false', async () => {
    const spy = vi.fn<Parameters<WebSearchFetcher>, ReturnType<WebSearchFetcher>>();

    expect(canUseWebSearch(baseConfig({ networkEnabled: false }))).toBe(false);
    expect(canUseWebSearch(baseConfig({ webSearchEnabled: false }))).toBe(false);
    expect(canUseWebSearch(baseConfig({ apiKey: '' }))).toBe(false);
    expect(canUseWebSearch(baseConfig({ provider: 'custom', apiKey: '', endpoint: 'https://search.local/api' }))).toBe(true);

    const r1 = await searchWebLore(baseConfig({ networkEnabled: false }), '三体', { fetcher: spy });
    expect(r1.ok).toBe(false);
    expect(spy).not.toHaveBeenCalled();

    const r2 = await searchWebLore(baseConfig({ webSearchEnabled: false }), '三体', { fetcher: spy });
    expect(r2.ok).toBe(false);
    expect(spy).not.toHaveBeenCalled();
  });

  it('returns cached LoreCard with zero external calls', async () => {
    const spy = vi.fn<Parameters<WebSearchFetcher>, ReturnType<WebSearchFetcher>>();
    const cards: LoreCard[] = [
      { id: 'c1', keyword: '极乐迪斯科', summary: '硬汉侦探与意识形态解构叙事。', source: 'manual', updatedAt: 10 }
    ];
    const resolved = await resolveLoreWithCache({
      keyword: '极乐迪斯科',
      cards,
      config: baseConfig(),
      fetcher: spy
    });
    expect(resolved.fromCache).toBe(true);
    expect(resolved.usedNetwork).toBe(false);
    expect(resolved.card?.id).toBe('c1');
    expect(spy).not.toHaveBeenCalled();
  });
});

describe('webSearch providers & graceful degradation', () => {
  it('builds requests and parses responses for tavily / bocha / serper / custom', () => {
    // tavily
    const tReq = buildSearchRequest(baseConfig({ provider: 'tavily' }), 'AI audit');
    expect(tReq.url).toBe(DEFAULT_SEARCH_ENDPOINTS.tavily);
    expect(tReq.headers.Authorization).toBe('Bearer tvly-test-key');
    const tParsed = parseSearchResponse('tavily', {
      answer: 'Tavily direct summary.',
      results: [{ title: 'T1', content: 'Snippet 1', url: 'https://a.test' }]
    });
    expect(tParsed.answer).toBe('Tavily direct summary.');
    expect(tParsed.items).toHaveLength(1);

    // bocha
    const bReq = buildSearchRequest(baseConfig({ provider: 'bocha' }), 'AI 审计');
    expect(bReq.url).toBe(DEFAULT_SEARCH_ENDPOINTS.bocha);
    const bParsed = parseSearchResponse('bocha', {
      data: {
        webPages: {
          value: [{ name: 'B1', summary: '博查摘要', url: 'https://b.test' }]
        }
      }
    });
    expect(bParsed.items[0].title).toBe('B1');
    expect(bParsed.items[0].snippet).toBe('博查摘要');

    // serper
    const sReq = buildSearchRequest(baseConfig({ provider: 'serper' }), 'ESG policy');
    expect(sReq.url).toBe(DEFAULT_SEARCH_ENDPOINTS.serper);
    expect(sReq.headers['X-API-KEY']).toBe('tvly-test-key');
    const sParsed = parseSearchResponse('serper', {
      knowledgeGraph: { description: 'Knowledge summary.' },
      organic: [{ title: 'S1', snippet: 'Serper snippet', link: 'https://s.test' }]
    });
    expect(sParsed.answer).toBe('Knowledge summary.');
    expect(sParsed.items[0].url).toBe('https://s.test');

    // custom
    const cReq = buildSearchRequest(
      baseConfig({ provider: 'custom', apiKey: '', endpoint: 'https://custom.local/search' }),
      'Custom lore'
    );
    expect(cReq.url).toBe('https://custom.local/search');
    expect(cReq.headers.Authorization).toBeUndefined();
    const cParsed = parseSearchResponse('custom', {
      summary: 'Custom summary text.',
      items: [{ title: 'C1', content: 'Custom item' }]
    });
    expect(cParsed.answer).toBe('Custom summary text.');
    expect(cParsed.items).toHaveLength(1);
  });

  it('condenses long noisy text cleanly and creates source=web card on cache miss', async () => {
    const longText = `**Title** <p>${'这是一段用于测试浓缩长度的背景设定描述。'.repeat(12)}</p>`;
    const summary = condenseLoreSummary(longText, 120);
    expect(summary.length).toBeLessThanOrEqual(121);
    expect(summary).not.toContain('<p>');

    const fetcher: WebSearchFetcher = async () => ({
      status: 200,
      text: JSON.stringify({
        answer: '赛博朋克背景聚焦高科技与低生活的社会张力，适合切入算法治理议题。',
        results: []
      })
    });
    const res = await resolveLoreWithCache({
      keyword: 'Cyberpunk',
      cards: [],
      config: baseConfig(),
      fetcher,
      now: 1700000000000
    });
    expect(res.fromCache).toBe(false);
    expect(res.created).toBe(true);
    expect(res.usedNetwork).toBe(true);
    expect(res.card?.source).toBe('web');
    expect(res.card?.summary).toContain('赛博朋克');
  });

  it('degrades gracefully on network failure or HTTP error without throwing', async () => {
    const failingFetcher: WebSearchFetcher = async () => {
      throw new Error('timeout');
    };
    const res1 = await resolveLoreWithCache({
      keyword: 'Unknown World',
      cards: [],
      config: baseConfig(),
      fetcher: failingFetcher
    });
    expect(res1.card).toBeNull();
    expect(res1.usedNetwork).toBe(true);
    expect(res1.error).toContain('timeout');

    const httpErrFetcher: WebSearchFetcher = async () => ({ status: 502, text: 'bad gateway' });
    const res2 = await testWebSearchConnection(baseConfig(), { fetcher: httpErrFetcher });
    expect(res2.ok).toBe(false);
    expect(res2.error).toContain('502');
  });
});

describe('searchWebGeneral (全场景联网检索工具)', () => {
  it('enforces networkEnabled && webSearchEnabled double gating with zero network calls', async () => {
    const spy = vi.fn<Parameters<WebSearchFetcher>, ReturnType<WebSearchFetcher>>();
    const r1 = await searchWebGeneral('考研英语二新大纲', baseConfig({ networkEnabled: false }), spy);
    expect(r1.ok).toBe(false);
    expect(r1.snippets).toEqual([]);
    expect(spy).not.toHaveBeenCalled();

    const r2 = await searchWebGeneral('考研英语二新大纲', baseConfig({ webSearchEnabled: false }), spy);
    expect(r2.ok).toBe(false);
    expect(r2.snippets).toEqual([]);
    expect(spy).not.toHaveBeenCalled();
  });

  it('returns structured summary and snippets across tavily / bocha / serper / custom', async () => {
    const tavilyRes = await searchWebGeneral(
      'yield 熟词僻义',
      baseConfig({ provider: 'tavily' }),
      async () => ({
        status: 200,
        text: JSON.stringify({
          answer: 'yield 在考研阅读中常考「产生（收益/结果）」与「屈服」。',
          results: [
            { title: '考研高频熟词僻义', content: 'yield v. 产生；屈服', url: 'https://kaoyan.test/yield' }
          ]
        })
      })
    );
    expect(tavilyRes.ok).toBe(true);
    expect(tavilyRes.query).toBe('yield 熟词僻义');
    expect(tavilyRes.summary).toContain('yield');
    expect(tavilyRes.snippets).toHaveLength(1);
    expect(tavilyRes.snippets[0].url).toBe('https://kaoyan.test/yield');

    const bochaRes = await searchWebGeneral(
      '2026 考研时间',
      baseConfig({ provider: 'bocha' }),
      async () => ({
        status: 200,
        text: JSON.stringify({
          data: {
            webPages: {
              value: [{ name: '研招网公告', summary: '初试通常在 12 月下旬进行。', url: 'https://yz.chsi.test/news' }]
            }
          }
        })
      })
    );
    expect(bochaRes.ok).toBe(true);
    expect(bochaRes.snippets[0].title).toBe('研招网公告');

    const errRes = await searchWebGeneral(
      'bad json',
      baseConfig({ provider: 'custom', endpoint: 'https://custom.test/s', apiKey: '' }),
      async () => ({ status: 200, text: 'not-json' })
    );
    expect(errRes.ok).toBe(false);
    expect(errRes.error).toContain('JSON');
  });
});
