import { beforeEach, describe, expect, it, vi } from 'vitest';

const bucket = new Map<string, unknown>();
vi.stubGlobal('uni', {
  getStorageSync: (key: string) => (bucket.has(key) ? bucket.get(key) : ''),
  setStorageSync: (key: string, value: unknown) => void bucket.set(key, value),
  removeStorageSync: (key: string) => void bucket.delete(key)
});

const {
  AI_STORAGE_KEY,
  DEFAULT_API_BASE,
  canUseCloud,
  defaultAiConfig,
  isValidApiBase,
  isValidApiKey,
  maskApiKey,
  normalizeApiBase,
  normalizeApiKey,
  normalizeModel,
  normalizeProvider,
  providerLabel,
  readAiConfig,
  saveAiConfig,
  switchProvider,
  AI_PRESETS,
  configMismatch,
  matchPreset,
  migrateAiConfig,
  upsertCloudProfile,
  selectCloudProfile,
  duplicateCloudProfile,
  removeCloudProfile,
  resolveModelsEndpoint,
  isNonChatModel,
  filterChatModels,
  normalizeReasoningEffort,
  applyReasoningEffort,
  isUnsupportedReasoningParamError,
  stripReasoningEffortParams
} = await import('@/utils/ai');

const {
  AI_OUTPUT_LENGTH_PRESETS,
  DEFAULT_AI_MAX_TOKENS,
  DEFAULT_AI_OUTPUT_LENGTH,
  normalizeAiOutputLength,
  normalizeAiMaxTokens,
  resolveCloudMaxTokens,
  resolveLocalPredict
} = await import('@/utils/aiComplexity');

const { LOCAL_MODEL_RECOMMENDATIONS } = await import('@/utils/localModel');

const KEY = 'sk-proj-abcdefghijklmnopqrstuvwxyz0123456789';

describe('AI 接入配置', () => {
  beforeEach(() => bucket.clear());

  it('认不出的方案一律回到「未选择」，不会把脏值当成云端', () => {
    expect(normalizeProvider('local')).toBe('local');
    expect(normalizeProvider('cloud')).toBe('cloud');
    expect(normalizeProvider('')).toBeNull();
    expect(normalizeProvider('remote')).toBeNull();
    expect(normalizeProvider(undefined)).toBeNull();
    expect(normalizeProvider({ provider: 'cloud' })).toBeNull();
  });

  it('Key 会去掉 Bearer 前缀和所有空白（从网页复制常带换行）', () => {
    expect(normalizeApiKey('  Bearer sk-abc  ')).toBe('sk-abc');
    expect(normalizeApiKey('sk-a\nb\tc d')).toBe('sk-abcd');
    expect(normalizeApiKey(123)).toBe('');
    expect(normalizeApiKey(null)).toBe('');
  });

  it('Key 只要求有内容：短口令、符号都放行，自建服务不受 16 位限制', () => {
    expect(isValidApiKey('')).toEqual({ ok: false, reason: '还没有填 Key' });
    expect(isValidApiKey('  ')).toEqual({ ok: false, reason: '还没有填 Key' });
    // 自建服务常常不要正经 Key，或只是很短的一串口令：一律通过
    expect(isValidApiKey('x').ok).toBe(true);
    expect(isValidApiKey('123').ok).toBe(true);
    expect(isValidApiKey('my-local-token!@#').ok).toBe(true);
    expect(isValidApiKey(KEY).ok).toBe(true);
  });

  it('接口地址 http 和 https 都行（自建局域网服务用 http），末尾斜杠会抹掉', () => {
    expect(isValidApiBase('')).toEqual({ ok: true, reason: '' });
    expect(normalizeApiBase('  https://api.example.com/v1///  ')).toBe('https://api.example.com/v1');
    expect(normalizeApiBase('')).toBe(DEFAULT_API_BASE);
    // 局域网自建服务的 http 地址现在放行
    expect(isValidApiBase('http://192.168.0.106:8080').ok).toBe(true);
    expect(isValidApiBase('http://api.example.com/v1').ok).toBe(true);
    expect(isValidApiBase('https://api.example.com/v1').ok).toBe(true);
    // 没有协议头、纯文字仍要拦住
    expect(isValidApiBase('192.168.0.106:8080').ok).toBe(false);
    expect(isValidApiBase('随便写的地址').reason).toContain('http');
  });

  it('界面上只露头尾，截图录屏带不走整串 Key', () => {
    expect(maskApiKey('')).toBe('');
    expect(maskApiKey('sk-short')).toBe('••••••');
    expect(maskApiKey(KEY)).toBe('sk-pr…6789');
  });

  it('云端可用要三件事同时成立：选了云端、开了联网、Key 合法', () => {
    const base = defaultAiConfig();
    expect(canUseCloud({ ...base, provider: 'cloud', network: true, apiKey: KEY })).toBe(true);
    expect(canUseCloud({ ...base, provider: 'cloud', network: false, apiKey: KEY })).toBe(false);
    expect(canUseCloud({ ...base, provider: 'cloud', network: true, apiKey: '' })).toBe(false);
    expect(canUseCloud({ ...base, provider: 'local', network: true, apiKey: KEY })).toBe(false);
  });

  it('没存过时给默认值：没选方案、联网关闭、地址用官方兼容地址', () => {
    const config = readAiConfig();
    expect(config.provider).toBeNull();
    expect(config.network).toBe(false);
    expect(config.apiKey).toBe('');
    expect(config.apiBase).toBe(DEFAULT_API_BASE);
  });

  it('存档里的脏数据会被逐项清洗，network 只有明确的 true 才算开', () => {
    bucket.set(AI_STORAGE_KEY, {
      provider: 'cloud',
      network: 'yes',
      apiKey: ' Bearer sk-abcdefghijklmnop ',
      apiBase: 'http://insecure.example.com',
      guideAt: 'abc',
      decidedAt: 1700000000000
    });
    const config = readAiConfig();
    expect(config.provider).toBe('cloud');
    expect(config.network).toBe(false);
    expect(config.apiKey).toBe('sk-abcdefghijklmnop');
    expect(config.apiBase).toBe('http://insecure.example.com');
    expect(config.guideAt).toBe(0);
    expect(config.decidedAt).toBe(1700000000000);
  });

  it('写进去再读出来是同一份配置（含 profiles 与 activeProfileId）', () => {
    const seeded = upsertCloudProfile(
      { ...defaultAiConfig(), provider: 'cloud', network: true },
      { name: 'OpenAI 主力', apiBase: DEFAULT_API_BASE, apiKey: KEY, model: 'gpt-4o-mini', modelsCache: ['gpt-4o-mini'] },
      1700000000000
    ).config;
    saveAiConfig(seeded);
    expect(readAiConfig()).toEqual(seeded);
  });

  it('老单配置没有 profiles 时会自动无损迁移为第一条配置', () => {
    bucket.set(AI_STORAGE_KEY, {
      provider: 'cloud',
      network: true,
      apiKey: KEY,
      apiBase: 'https://api.deepseek.com',
      model: 'deepseek-flash',
      decidedAt: 1700000001234
    });
    const migrated = readAiConfig();
    expect(migrated.profiles).toHaveLength(1);
    expect(migrated.activeProfileId).toBe(migrated.profiles[0].id);
    expect(migrated.profiles[0].name).toBe('DeepSeek 主力');
    expect(migrated.profiles[0].providerId).toBe('deepseek');
    expect(migrated.profiles[0].apiKey).toBe(KEY);
    expect(migrated.apiKey).toBe(KEY);
    expect(migrated.model).toBe('deepseek-flash');
  });

  it('换成本地时把云端参数清干净，避免「切回本地了 Key 还留着」', () => {
    const cloud = { ...defaultAiConfig(), provider: 'cloud' as const, network: true, apiKey: KEY };
    const local = switchProvider(cloud, 'local', 42);
    expect(local.provider).toBe('local');
    expect(local.network).toBe(false);
    expect(local.apiKey).toBe('');
    expect(local.decidedAt).toBe(42);
    // 反过来切云端不清 Key、也不偷偷把联网打开
    const back = switchProvider({ ...local, apiKey: KEY }, 'cloud', 43);
    expect(back.network).toBe(false);
    expect(back.apiKey).toBe(KEY);
  });

  it('三个状态的中文标签固定，模板直接拿来当 chip 文案', () => {
    expect(providerLabel(null)).toBe('未接入');
    expect(providerLabel('local')).toBe('本地模型');
    expect(providerLabel('cloud')).toBe('云端模型');
  });
});

describe('服务商预设与错配提醒', () => {
  const gemini = AI_PRESETS.find((preset) => preset.id === 'gemini')!;
  const deepseek = AI_PRESETS.find((preset) => preset.id === 'deepseek')!;

  it('Google Gemini 预设位于顶部且使用官方 OpenAI 兼容端点', () => {
    expect(AI_PRESETS[0].id).toBe('gemini');
    expect(gemini.apiBase).toBe('https://generativelanguage.googleapis.com/v1beta/openai');
    expect(gemini.model).toBe('gemini-3.5-flash-lite');
    expect(matchPreset(gemini.apiBase, gemini.model)).toBe('gemini');
    expect(matchPreset(gemini.apiBase, 'gemini-2.5-flash')).toBe('gemini');
    expect(configMismatch(gemini.apiBase, 'deepseek-flash')).toContain('Google Gemini');
    expect(configMismatch(DEFAULT_API_BASE, 'gemini-2.5-flash')).toContain('OpenAI');
    expect(configMismatch(gemini.apiBase, 'gemini-3.5-flash-lite')).toBe('');
  });

  it('预设里 DeepSeek 的地址不带 /v1，拼上 /chat/completions 正是官方路径', () => {
    expect(deepseek.apiBase).toBe('https://api.deepseek.com');
    expect(`${deepseek.apiBase}/chat/completions`).toBe('https://api.deepseek.com/chat/completions');
    expect(deepseek.model).toBe('deepseek-flash');
  });

  it('每家预设的地址都是 https 且模型名不为空', () => {
    expect(AI_PRESETS.length).toBeGreaterThanOrEqual(5);
    for (const preset of AI_PRESETS) {
      expect(isValidApiBase(preset.apiBase).ok).toBe(true);
      expect(normalizeModel(preset.model)).toBe(preset.model);
    }
  });

  it('地址与模型名一致时认出服务商，自定义地址就是 custom', () => {
    expect(matchPreset(deepseek.apiBase, deepseek.model)).toBe('deepseek');
    expect(matchPreset(DEFAULT_API_BASE, 'gpt-4o-mini')).toBe('openai');
    expect(matchPreset('https://my-proxy.example.com/v1', 'gpt-4o-mini')).toBe('custom');
  });

  it('用户那种「模型名 deepseek、地址还是 OpenAI」要报出来', () => {
    const message = configMismatch(DEFAULT_API_BASE, 'deepseek');
    expect(message).toContain('另一家');
    expect(message).toContain('401');
  });

  it('同一家的组合不误报，第三方中转也不误报', () => {
    expect(configMismatch(deepseek.apiBase, 'deepseek-flash')).toBe('');
    expect(configMismatch('https://api.deepseek.com/v1', 'deepseek-chat')).toBe('');
    expect(configMismatch('https://api.siliconflow.cn/v1', 'deepseek-ai/DeepSeek-V3')).toBe('');
    expect(configMismatch('https://my-proxy.example.com/v1', 'gpt-4o-mini')).toBe('');
  });
});

describe('模型名', () => {
  beforeEach(() => bucket.clear());

  it('默认是 gpt-4o-mini，空值和空白都回落到它', () => {
    expect(defaultAiConfig().model).toBe('gpt-4o-mini');
    expect(normalizeModel('')).toBe('gpt-4o-mini');
    expect(normalizeModel('   ')).toBe('gpt-4o-mini');
    expect(normalizeModel(undefined)).toBe('gpt-4o-mini');
  });

  it('第三方模型名原样保留，带斜杠也行', () => {
    expect(normalizeModel('deepseek-chat')).toBe('deepseek-chat');
    expect(normalizeModel('openai/gpt-4o-mini')).toBe('openai/gpt-4o-mini');
    expect(normalizeModel('gpt-4o ')).toBe('gpt-4o');
  });

  it('中间带空格或超长的名字按默认处理，避免拼出非法请求', () => {
    expect(normalizeModel('gpt 4o')).toBe('gpt-4o-mini');
    expect(normalizeModel('a'.repeat(80))).toBe('gpt-4o-mini');
  });

  it('老存档没有 model 字段时补上默认值', () => {
    bucket.set('ky_v1_ai', { provider: 'cloud', network: true, apiKey: KEY, apiBase: 'https://api.openai.com/v1' });
    expect(readAiConfig().model).toBe('gpt-4o-mini');
  });
});

describe('多套云端配置与模型过滤', () => {
  it('支持新增、更新、切换、复制与删除，且顶层字段实时镜像激活项', () => {
    let cfg = { ...defaultAiConfig(), provider: 'cloud' as const, network: true } as ReturnType<typeof defaultAiConfig>;
    const first = upsertCloudProfile(cfg, {
      name: 'Gemini 备选',
      apiBase: 'https://generativelanguage.googleapis.com/v1beta/openai',
      apiKey: 'AIza-key-1',
      model: 'gemini-3.5-flash-lite',
      modelsCache: ['gemini-3.5-flash-lite', 'gemini-2.5-pro']
    }, 100);
    cfg = first.config;
    expect(cfg.profiles).toHaveLength(1);
    expect(cfg.activeProfileId).toBe(first.profile.id);
    expect(cfg.model).toBe('gemini-3.5-flash-lite');

    // 更新同一条时未传 modelsCache 则保留原有缓存
    const updated = upsertCloudProfile(cfg, {
      id: first.profile.id,
      apiBase: 'https://generativelanguage.googleapis.com/v1beta/openai',
      apiKey: 'AIza-key-1-new',
      model: 'gemini-2.5-pro'
    }, 101);
    cfg = updated.config;
    expect(cfg.profiles[0].modelsCache).toEqual(['gemini-3.5-flash-lite', 'gemini-2.5-pro']);
    expect(cfg.apiKey).toBe('AIza-key-1-new');

    const second = upsertCloudProfile(cfg, {
      name: 'DeepSeek 主力',
      apiBase: 'https://api.deepseek.com',
      apiKey: 'sk-ds-1',
      model: 'deepseek-flash'
    }, 102);
    cfg = second.config;
    expect(cfg.profiles).toHaveLength(2);
    expect(cfg.activeProfileId).toBe(second.profile.id);
    expect(cfg.apiBase).toBe('https://api.deepseek.com');

    cfg = selectCloudProfile(cfg, first.profile.id);
    expect(cfg.activeProfileId).toBe(first.profile.id);
    expect(cfg.model).toBe('gemini-2.5-pro');

    const dup1 = duplicateCloudProfile(cfg, first.profile.id, 103);
    expect(dup1.profile?.name).toBe('Gemini 备选 (副本)');
    const dup2 = duplicateCloudProfile(dup1.config, first.profile.id, 104);
    expect(dup2.profile?.name).toBe('Gemini 备选 (副本 2)');
    cfg = dup2.config;
    expect(cfg.profiles).toHaveLength(4);

    // 删除当前激活项后自动切到剩余第一条
    cfg = removeCloudProfile(cfg, first.profile.id);
    expect(cfg.profiles).toHaveLength(3);
    expect(cfg.activeProfileId).toBe(second.profile.id);

    // 全部删空回到安全默认值
    for (const p of [...cfg.profiles]) {
      cfg = removeCloudProfile(cfg, p.id);
    }
    expect(cfg.profiles).toEqual([]);
    expect(cfg.activeProfileId).toBe('');
    expect(cfg.apiKey).toBe('');
    expect(cfg.apiBase).toBe(DEFAULT_API_BASE);
  });

  it('local 模式下迁移不会把已保存 profile 的 apiKey 泄漏到顶层', () => {
    const cfg = migrateAiConfig({
      provider: 'local',
      network: false,
      activeProfileId: 'p1',
      profiles: [{
        id: 'p1',
        name: 'DeepSeek 主力',
        providerId: 'deepseek',
        apiBase: 'https://api.deepseek.com',
        apiKey: KEY,
        model: 'deepseek-flash',
        updatedAt: 10
      }]
    });
    expect(cfg.profiles).toHaveLength(1);
    expect(cfg.apiKey).toBe('');
    expect(canUseCloud(cfg)).toBe(false);
  });

  it('resolveModelsEndpoint 支持多种 apiBase 形态', () => {
    expect(resolveModelsEndpoint('https://generativelanguage.googleapis.com/v1beta/openai'))
      .toBe('https://generativelanguage.googleapis.com/v1beta/openai/models');
    expect(resolveModelsEndpoint('https://api.openai.com/v1/'))
      .toBe('https://api.openai.com/v1/models');
    expect(resolveModelsEndpoint('https://api.deepseek.com/chat/completions'))
      .toBe('https://api.deepseek.com/models');
    expect(resolveModelsEndpoint('https://api.deepseek.com/models'))
      .toBe('https://api.deepseek.com/models');
  });

  it('默认过滤非对话模型，同时保留主流对话模型族', () => {
    const raw = [
      'gemini-3.5-flash-lite',
      'gemini-embedding-exp-03-07',
      'text-embedding-3-small',
      'gpt-4o-mini',
      'tts-1-hd',
      'whisper-1',
      'imagen-3.0-generate-002',
      'omni-moderation-latest',
      'gpt-4o-audio-preview',
      'dall-e-3',
      'bge-reranker-large',
      'gpt-4o-realtime-preview',
      'gpt-4o-transcribe',
      'veo-2.0-generate-001',
      'lyria-realtime-exp',
      'aqa',
      'chat-bison-001',
      'deepseek-flash',
      'glm-4-flash',
      'moonshot-v1-8k',
      'kimi-k2-0711-preview',
      'claude-sonnet-4-20250514',
      'qwen-plus',
      'gpt-4o-mini'
    ];
    expect(isNonChatModel('text-embedding-3-small')).toBe(true);
    expect(isNonChatModel('gemini-3.5-flash-lite')).toBe(false);
    const filtered = filterChatModels(raw, false);
    expect(filtered).toEqual([
      'claude-sonnet-4-20250514',
      'deepseek-flash',
      'gemini-3.5-flash-lite',
      'glm-4-flash',
      'gpt-4o-mini',
      'kimi-k2-0711-preview',
      'moonshot-v1-8k',
      'qwen-plus'
    ]);
    expect(filterChatModels(raw, true).length).toBeGreaterThan(filtered.length);
  });
});

describe('输出长度档位与本地模型换代瘦身', () => {
  it('aiComplexity 输出长度档位与钳制规则正确', () => {
    expect(DEFAULT_AI_OUTPUT_LENGTH).toBe('standard');
    expect(DEFAULT_AI_MAX_TOKENS).toBe(4096);
    expect(AI_OUTPUT_LENGTH_PRESETS.map((p) => p.id)).toEqual(['concise', 'standard', 'long']);
    expect(normalizeAiOutputLength('bad')).toBe('standard');
    expect(normalizeAiOutputLength('long')).toBe('long');
    expect(normalizeAiMaxTokens(100)).toBe(512);
    expect(normalizeAiMaxTokens(99999)).toBe(16384);
    expect(normalizeAiMaxTokens('nan', 2048)).toBe(2048);

    expect(resolveCloudMaxTokens('concise', undefined, 'chat')).toBe(1536);
    expect(resolveCloudMaxTokens('standard', undefined, 'chat')).toBe(4096);
    expect(resolveCloudMaxTokens('long', undefined, 'chat')).toBe(8192);
    expect(resolveCloudMaxTokens('custom', 12000, 'chat')).toBe(12000);

    // exam 场景保障下限 >= 4096，标准 6144，长文 8192，custom 保留更大值
    expect(resolveCloudMaxTokens('concise', undefined, 'exam')).toBe(4096);
    expect(resolveCloudMaxTokens('standard', undefined, 'exam')).toBe(6144);
    expect(resolveCloudMaxTokens('long', undefined, 'exam')).toBe(8192);
    expect(resolveCloudMaxTokens('custom', 2048, 'exam')).toBe(4096);
    expect(resolveCloudMaxTokens('custom', 10240, 'exam')).toBe(10240);

    expect(resolveLocalPredict('concise')).toBe(512);
    expect(resolveLocalPredict('standard')).toBe(1024);
    expect(resolveLocalPredict('long')).toBe(2048);
    expect(resolveLocalPredict('custom', 1536)).toBe(1536);
    expect(resolveLocalPredict('custom', 8192)).toBe(2048);
    expect(resolveLocalPredict('custom', 256)).toBe(512);
  });

  it('LOCAL_MODEL_RECOMMENDATIONS 精简保留 3 款 Q4_K_M 稳定轻量模型', () => {
    expect(LOCAL_MODEL_RECOMMENDATIONS).toHaveLength(3);
    expect(LOCAL_MODEL_RECOMMENDATIONS.map((m) => m.file)).toEqual([
      'qwen2.5-1.5b-instruct-q4_k_m.gguf',
      'qwen2.5-3b-instruct-q4_k_m.gguf',
      'Qwen3-4B-Instruct-2507-Q4_K_M.gguf'
    ]);
    for (const item of LOCAL_MODEL_RECOMMENDATIONS) {
      expect(item.url).toMatch(/^https:\/\/www\.modelscope\.cn\//);
      expect(item.url).toContain(item.file);
    }
  });
});

describe('reasoningEffort 思考强度参数映射与兼容', () => {
  it('auto 不注入任何额外字段；DeepSeek 映射 thinking；其他端点映射 reasoning_effort', () => {
    expect(normalizeReasoningEffort('unknown')).toBe('auto');
    expect(normalizeReasoningEffort('high')).toBe('high');

    const autoBody: Record<string, unknown> = { model: 'gpt-4o-mini' };
    applyReasoningEffort(autoBody, { reasoningEffort: 'auto', apiBase: 'https://api.openai.com/v1' });
    expect('reasoning_effort' in autoBody).toBe(false);
    expect('thinking' in autoBody).toBe(false);

    const dsOff: Record<string, unknown> = { model: 'deepseek-flash' };
    applyReasoningEffort(dsOff, { reasoningEffort: 'none', apiBase: 'https://api.deepseek.com' });
    expect(dsOff.thinking).toEqual({ type: 'disabled' });
    expect('reasoning_effort' in dsOff).toBe(false);

    const dsOn: Record<string, unknown> = { model: 'deepseek-flash' };
    applyReasoningEffort(dsOn, { reasoningEffort: 'high', apiBase: 'https://api.deepseek.com' });
    expect(dsOn.thinking).toEqual({ type: 'enabled' });

    const geminiBody: Record<string, unknown> = { model: 'gemini-3.5-flash-lite' };
    applyReasoningEffort(geminiBody, {
      reasoningEffort: 'low',
      apiBase: 'https://generativelanguage.googleapis.com/v1beta/openai'
    });
    expect(geminiBody.reasoning_effort).toBe('low');

    expect(isUnsupportedReasoningParamError(400, 'Unknown parameter: reasoning_effort')).toBe(true);
    expect(isUnsupportedReasoningParamError(401, 'Invalid API key')).toBe(false);
    expect(stripReasoningEffortParams({ model: 'x', reasoning_effort: 'high', thinking: { type: 'enabled' } }))
      .toEqual({ model: 'x' });
  });
});
