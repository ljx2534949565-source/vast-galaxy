import { afterEach, describe, expect, it } from 'vitest';
import {
  BACK_OVERLAY_PRIORITY,
  clearPageBackOverlays,
  dispatchTopBackOverlay,
  getBackOverlayDepth,
  getBackOverlayIds,
  registerBackOverlay,
  unregisterBackOverlay
} from '@/utils/backNav';
import {
  acquireScrollLock,
  canScrollInsideOverlay,
  isScrollLocked,
  releaseScrollLock
} from '@/utils/scrollLock';
import {
  extractTranscribedReading,
  stripExamImportBlock
} from '@/utils/chatContracts';
import {
  EXAM_PLUGINS,
  formatLoreContextBlock,
  getExamPlugin,
  normalizeExamCustomConfig,
  resolveSelectedLoreCards,
  type LoreCard
} from '@/utils/examStudio';

function clearAllOverlays(): void {
  for (const id of getBackOverlayIds()) {
    unregisterBackOverlay(id);
  }
}

describe('backNav four-level overlay stack', () => {
  afterEach(() => {
    clearAllOverlays();
  });

  it('dispatches overlays by priority DESC (L4 > L3 > L2) and LIFO within the same priority', () => {
    const order: string[] = [];

    registerBackOverlay({
      id: 'l2-chat',
      priority: BACK_OVERLAY_PRIORITY.SUB_VIEW,
      scope: 'page',
      onBack: () => {
        order.push('l2-chat');
        unregisterBackOverlay('l2-chat');
      }
    });
    registerBackOverlay({
      id: 'l3-drawer-first',
      priority: BACK_OVERLAY_PRIORITY.DRAWER,
      scope: 'page',
      onBack: () => {
        order.push('l3-drawer-first');
        unregisterBackOverlay('l3-drawer-first');
      }
    });
    registerBackOverlay({
      id: 'l3-drawer-second',
      priority: BACK_OVERLAY_PRIORITY.DRAWER,
      scope: 'page',
      onBack: () => {
        order.push('l3-drawer-second');
        unregisterBackOverlay('l3-drawer-second');
      }
    });
    registerBackOverlay({
      id: 'l4-modal',
      priority: BACK_OVERLAY_PRIORITY.MODAL,
      scope: 'global',
      onBack: () => {
        order.push('l4-modal');
        unregisterBackOverlay('l4-modal');
      }
    });

    expect(getBackOverlayDepth()).toBe(4);
    expect(getBackOverlayIds()).toEqual([
      'l4-modal',
      'l3-drawer-second',
      'l3-drawer-first',
      'l2-chat'
    ]);

    expect(dispatchTopBackOverlay()).toBe(true);
    expect(dispatchTopBackOverlay()).toBe(true);
    expect(dispatchTopBackOverlay()).toBe(true);
    expect(dispatchTopBackOverlay()).toBe(true);
    expect(dispatchTopBackOverlay()).toBe(false);

    expect(order).toEqual([
      'l4-modal',
      'l3-drawer-second',
      'l3-drawer-first',
      'l2-chat'
    ]);
    expect(getBackOverlayDepth()).toBe(0);
  });

  it('passes through to lower overlays when top handler returns false', () => {
    const called: string[] = [];

    registerBackOverlay({
      id: 'lower',
      priority: 150,
      onBack: () => {
        called.push('lower');
        return true;
      }
    });
    registerBackOverlay({
      id: 'upper-passthrough',
      priority: 350,
      onBack: () => {
        called.push('upper-passthrough');
        return false;
      }
    });

    expect(dispatchTopBackOverlay()).toBe(true);
    expect(called).toEqual(['upper-passthrough', 'lower']);
  });

  it('clears only page-scoped overlays via clearPageBackOverlays while preserving global overlays', () => {
    registerBackOverlay({ id: 'page-drawer', priority: 250, scope: 'page', onBack: () => {} });
    registerBackOverlay({ id: 'page-chat', priority: 150, onBack: () => {} });
    registerBackOverlay({ id: 'global-confirm', priority: 350, scope: 'global', onBack: () => {} });

    expect(getBackOverlayDepth()).toBe(3);
    clearPageBackOverlays();
    expect(getBackOverlayDepth()).toBe(1);
    expect(getBackOverlayIds()).toEqual(['global-confirm']);
  });

  it('keeps duplicate registration idempotent and disposer idempotent', () => {
    let hit = 0;
    const off1 = registerBackOverlay({
      id: 'dup-modal',
      priority: 350,
      onBack: () => {
        hit = 1;
      }
    });
    const off2 = registerBackOverlay({
      id: 'dup-modal',
      priority: 350,
      onBack: () => {
        hit = 2;
      }
    });

    expect(getBackOverlayDepth()).toBe(1);
    expect(dispatchTopBackOverlay()).toBe(true);
    expect(hit).toBe(2);

    off2();
    expect(getBackOverlayDepth()).toBe(0);
    // 幂等重复注销不影响状态
    off2();
    off1();
    expect(getBackOverlayDepth()).toBe(0);
  });
});

describe('scrollLock reference counting', () => {
  afterEach(() => {
    releaseScrollLock('lock-a');
    releaseScrollLock('lock-b');
  });

  it('maintains reference-counted lock set idempotently', () => {
    expect(isScrollLocked()).toBe(false);
    const relA1 = acquireScrollLock('lock-a');
    const relA2 = acquireScrollLock('lock-a');
    const relB = acquireScrollLock('lock-b');
    expect(isScrollLocked()).toBe(true);

    relA1();
    // lock-b 仍在，不能提前解锁
    expect(isScrollLocked()).toBe(true);
    relA2();
    expect(isScrollLocked()).toBe(true);

    relB();
    expect(isScrollLocked()).toBe(false);
  });

  it('locks background scroll without mutating html/body overflow or resetting window.scrollY', () => {
    const addedClasses = new Set<string>();
    const listeners = new Map<string, Array<(ev: unknown) => void>>();
    const scrollToCalls: unknown[] = [];

    const mockBody = {
      tagName: 'BODY',
      id: '',
      classList: { contains: () => false },
      parentElement: null
    };
    const mockRoot = {
      tagName: 'HTML',
      scrollTop: 520,
      style: {
        position: '',
        overflow: '',
        setProperty: () => {},
        removeProperty: () => {}
      },
      classList: {
        add: (cls: string) => addedClasses.add(cls),
        remove: (cls: string) => addedClasses.delete(cls),
        contains: (cls: string) => addedClasses.has(cls)
      }
    };
    const prevWindow = globalThis.window;
    const prevDocument = globalThis.document;

    (globalThis as unknown as { window: unknown }).window = {
      scrollY: 520,
      scrollTo: (...args: unknown[]) => scrollToCalls.push(args),
      getComputedStyle: (el: { __overflowY?: string; __overflowX?: string }) => ({
        overflowY: el.__overflowY ?? 'visible',
        overflowX: el.__overflowX ?? 'visible'
      })
    };
    (globalThis as unknown as { document: unknown }).document = {
      documentElement: mockRoot,
      body: mockBody,
      addEventListener: (type: string, fn: (ev: unknown) => void) => {
        const list = listeners.get(type) ?? [];
        list.push(fn);
        listeners.set(type, list);
      },
      removeEventListener: (type: string, fn: (ev: unknown) => void) => {
        const list = listeners.get(type) ?? [];
        listeners.set(type, list.filter((item) => item !== fn));
      }
    };

    try {
      const release = acquireScrollLock('reading-word-sheet');
      expect(addedClasses.has('overlay-scroll-locked')).toBe(true);
      // 严禁改写 position/overflow 导致跳顶，也不主动调用 window.scrollTo(0, 0)
      expect(mockRoot.style.position).toBe('');
      expect(mockRoot.style.overflow).toBe('');
      expect(scrollToCalls).toHaveLength(0);
      expect(listeners.get('touchmove')?.length).toBe(1);
      expect(listeners.get('wheel')?.length).toBe(1);

      // 浮层外部背景节点拦截滚动穿透
      const bgNode = {
        nodeType: 1,
        tagName: 'VIEW',
        id: '',
        classList: { contains: (c: string) => c === 'reading-word-sheet-mask' },
        scrollHeight: 800,
        clientHeight: 800,
        scrollTop: 0,
        scrollWidth: 400,
        clientWidth: 400,
        scrollLeft: 0,
        parentElement: mockBody
      };
      expect(canScrollInsideOverlay(bgNode as unknown as EventTarget, 40)).toBe(false);

      // 浮层内部 .rws-scroll 有滚动余量时放行，抵顶/抵底时拦截
      const innerScroll = {
        nodeType: 1,
        tagName: 'VIEW',
        id: '',
        classList: { contains: (c: string) => c === 'rws-scroll' },
        __overflowY: 'auto',
        scrollHeight: 600,
        clientHeight: 300,
        scrollTop: 80,
        scrollWidth: 360,
        clientWidth: 360,
        scrollLeft: 0,
        parentElement: bgNode
      };
      expect(canScrollInsideOverlay(innerScroll as unknown as EventTarget, 24)).toBe(true);
      expect(canScrollInsideOverlay(innerScroll as unknown as EventTarget, -24)).toBe(true);
      innerScroll.scrollTop = 0;
      expect(canScrollInsideOverlay(innerScroll as unknown as EventTarget, -24)).toBe(false);
      innerScroll.scrollTop = 300;
      expect(canScrollInsideOverlay(innerScroll as unknown as EventTarget, 24)).toBe(false);

      release();
      expect(addedClasses.has('overlay-scroll-locked')).toBe(false);
      expect(listeners.get('touchmove')?.length).toBe(0);
      expect(listeners.get('wheel')?.length).toBe(0);
      expect(scrollToCalls).toHaveLength(0);
    } finally {
      (globalThis as unknown as { window: unknown }).window = prevWindow;
      (globalThis as unknown as { document: unknown }).document = prevDocument;
    }
  });
});

describe('chatContracts paper transcription parsing & stripping', () => {
  it('parses <<<EXAM_IMPORT>>> containing ```json fence and trailing commas', () => {
    const raw = [
      '以下是拍照识别后的阅读原文：',
      '<<<EXAM_IMPORT>>>',
      '```json',
      '{',
      '  "title": "Public Libraries as Third Places",',
      '  "paragraphs": [',
      '    "Urban libraries have quietly become essential spaces for remote workers and older residents alike.",',
      '    "Unlike commercial cafes, they impose no purchase threshold on visitors seeking quiet focus.",',
      '  ],',
      '}',
      '```',
      '<<<END_EXAM_IMPORT>>>'
    ].join('\n');

    const draft = extractTranscribedReading(raw);
    expect(draft).not.toBeNull();
    expect(draft?.title).toBe('Public Libraries as Third Places');
    expect(draft?.paragraphs).toHaveLength(2);
    expect(draft?.paragraphs[0]).toContain('Urban libraries');
    expect(draft?.paragraphs[1]).toContain('Unlike commercial cafes');
  });

  it('supports paragraphs as a newline-delimited string and handles truncated closing marker', () => {
    const raw = [
      '<<<EXAM_IMPORT>>>',
      '```json',
      '{"title": "Green Transit", "paragraphs": "Paragraph one explores municipal bus scheduling.\\n\\nParagraph two evaluates fare subsidies."}',
      '```'
    ].join('\n');

    const draft = extractTranscribedReading(raw);
    expect(draft).not.toBeNull();
    expect(draft?.title).toBe('Green Transit');
    expect(draft?.paragraphs).toEqual([
      'Paragraph one explores municipal bus scheduling.',
      'Paragraph two evaluates fare subsidies.'
    ]);
  });

  it('rescues string items from broken/truncated JSON without importing JSON syntax as paragraphs', () => {
    const broken = [
      '<<<EXAM_IMPORT>>>',
      '{',
      '  "title": "Attention Economy",',
      '  "paragraphs": [',
      '    "Minimalist phones promise to restore concentration by stripping away endless notification feeds.",',
      '    "Yet critics note that luxury pricing turns digital restraint into another status symbol.",',
      '    "This final paragraph was cut off mid-sentence before the closing quote'
    ].join('\n');

    const draft = extractTranscribedReading(broken);
    expect(draft).not.toBeNull();
    expect(draft?.title).toBe('Attention Economy');
    expect(draft?.paragraphs).toEqual([
      'Minimalist phones promise to restore concentration by stripping away endless notification feeds.',
      'Yet critics note that luxury pricing turns digital restraint into another status symbol.'
    ]);
    for (const para of draft?.paragraphs ?? []) {
      expect(para).not.toContain('"paragraphs"');
      expect(para).not.toContain('{');
    }
  });

  it('returns null instead of importing raw JSON syntax when broken JSON has no complete paragraphs', () => {
    const garbage = [
      '<<<EXAM_IMPORT>>>',
      '{"title": "Broken Payload With Many English Words To Trigger Fallback", "paragraphs": ["Incomplete string without closing quote and lots of english words to exceed forty five words easily if fallback mistakenly runs across raw json syntax here and keeps going on and on for several clauses'
    ].join('\n');

    expect(extractTranscribedReading(garbage)).toBeNull();
  });

  it('replaces complete and truncated <<<EXAM_IMPORT>>> blocks with clean bubble hint', () => {
    const full = '已转录完毕。\n<<<EXAM_IMPORT>>>\n{"title":"T","paragraphs":["A"]}\n<<<END_EXAM_IMPORT>>>\n如需解析请告诉我。';
    const stripped = stripExamImportBlock(full);
    expect(stripped).toContain('📄 已生成可导入真题工坊的规范阅读稿');
    expect(stripped).not.toContain('<<<EXAM_IMPORT>>>');
    expect(stripped).not.toContain('"paragraphs"');

    const truncated = '已转录完毕。\n<<<EXAM_IMPORT>>>\n{"title":"T","paragraphs":["A"';
    const strippedTruncated = stripExamImportBlock(truncated);
    expect(strippedTruncated).toContain('📄 已生成可导入真题工坊的规范阅读稿');
    expect(strippedTruncated).not.toContain('<<<EXAM_IMPORT>>>');
  });
});

describe('examStudio multi-lore selection, budget formatting & English II score consistency', () => {
  const sampleCards: LoreCard[] = [
    {
      id: 'c1',
      keyword: '林然',
      summary: '公共政策研究员，长期跟踪大都市公交预测调度与算法审计听证。主张效率与社区公平并重。',
      source: 'manual',
      updatedAt: 100
    },
    {
      id: 'c2',
      keyword: '下北泽 Livehouse',
      summary: '东京独立音乐聚集地，以小型演出空间和乐迷口碑传播著称。流媒体分账争议频发。',
      source: 'web',
      updatedAt: 200
    },
    {
      id: 'c3',
      keyword: '时间银行',
      summary: '社区互助养老机制，低龄老人通过陪伴高龄邻居累计志愿时长。跨区折算规则仍在探索。',
      source: 'manual',
      updatedAt: 300
    }
  ];

  it('normalizes selectedLoreCardIds with deduplication and max 12 items', () => {
    const manyIds = Array.from({ length: 16 }, (_, i) => `id_${i}`);
    const normalized = normalizeExamCustomConfig({
      selectedLoreCardIds: [' id_0 ', '', 'id_1', 'id_0', ...manyIds]
    });
    expect(normalized.selectedLoreCardIds).toHaveLength(12);
    expect(normalized.selectedLoreCardIds?.[0]).toBe('id_0');
    expect(normalized.selectedLoreCardIds?.[1]).toBe('id_1');
  });

  it('resolves selected lore cards preserving explicit order, dropping missing IDs, and deduplicating auto-matches', () => {
    const resolved = resolveSelectedLoreCards(sampleCards, normalizeExamCustomConfig({
      selectedLoreCardIds: ['c3', 'deleted_id', 'c1', 'c3'],
      protagonist: '公共政策研究员林然',
      worldview: '东京下北泽 Livehouse 生态'
    }));

    // 显式选择顺序 c3 -> c1 在前，protagonist 已命中 c1 不重复，worldview 自动补齐 c2
    expect(resolved.map((c) => c.id)).toEqual(['c3', 'c1', 'c2']);
  });

  it('formats lore context within default 5-card / 600-char / 160-item budget with sentence trimming and omission note', () => {
    const longCards: LoreCard[] = Array.from({ length: 7 }, (_, i) => ({
      id: `lc_${i + 1}`,
      keyword: `设定卡${i + 1}`,
      summary:
        `第一句介绍了设定卡${i + 1}的核心背景与制度设计。第二句进一步补充其在学术评述与真实案例中的关键冲突点与观察视角。第三句故意写得很长用于触发单条一百六十字符上限并验证系统会在句末标点处优雅裁剪而不会在词中硬切导致语义残缺，同时继续追加更多冗余说明文字确保总字数超过六百字符预算。`,
      source: 'manual',
      updatedAt: i + 1
    }));

    const result = formatLoreContextBlock(longCards);
    expect(result.usedCount).toBeGreaterThan(0);
    expect(result.usedCount).toBeLessThanOrEqual(5);
    expect(result.omittedCount).toBe(longCards.length - result.usedCount);
    expect(result.totalChars).toBe(result.text.length);
    expect(result.totalChars).toBeLessThanOrEqual(600);
    expect(result.text).toContain(`（另有 ${result.omittedCount} 张设定卡因长度预算略去）`);

    // 每条设定行均不超过 160 字，且按句末标点裁剪
    const itemLines = result.text.split('\n').filter((l) => l.startsWith('- '));
    expect(itemLines).toHaveLength(result.usedCount);
    for (const line of itemLines) {
      expect(line.length).toBeLessThanOrEqual(160);
      expect(/[。！？；…]$/.test(line)).toBe(true);
    }
  });

  it('provides compact English II score labels consistent with 100-point full exam', () => {
    expect(EXAM_PLUGINS).toHaveLength(5);

    const reading = getExamPlugin('reading_part_a');
    const newType = getExamPlugin('new_type');
    const cloze = getExamPlugin('cloze');
    const translation = getExamPlugin('translation');
    const writing = getExamPlugin('writing');

    expect(reading.shortLabel).toBe('阅读');
    expect(reading.practiceScoreLabel).toBe('10分/篇');
    expect(reading.paperScoreNote).toBe('单篇 10 分（英语二卷面 4 篇共 40 分）');

    expect(newType.shortLabel).toBe('新题型');
    expect(newType.practiceScoreLabel).toBe('10分');
    expect(newType.paperScoreNote).toBe('5 题 × 2 分 = 10 分');

    expect(cloze.shortLabel).toBe('完形');
    expect(cloze.practiceScoreLabel).toBe('10分');
    expect(cloze.paperScoreNote).toBe('20 空 × 0.5 分（速刷 10 空 × 1 分）共 10 分');

    expect(translation.shortLabel).toBe('翻译');
    expect(translation.practiceScoreLabel).toBe('15分');
    expect(translation.paperScoreNote).toBe('英译汉 Part C 共 15 分');

    expect(writing.shortLabel).toBe('写作');
    expect(writing.practiceScoreLabel).toBe('10+15分');
    expect(writing.paperScoreNote).toBe('小作文 10 分 + 图表大作文 15 分（共 25 分）');

    // 英语二卷面 100 分自洽：阅读 4×10(40) + 新题型 10 + 完形 10 + 翻译 15 + 写作(10+15=25) = 100
    const paperScoreSum =
      reading.totalScore * 4 +
      newType.totalScore +
      cloze.totalScore +
      translation.totalScore +
      (10 + 15);
    expect(paperScoreSum).toBe(100);
  });
});
