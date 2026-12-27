import { describe, expect, it } from 'vitest';
import { parseMathNodes, parseSafeInline, parseSafeMarkdown } from '@/utils/safeMarkdown';

describe('safeMarkdown', () => {
  it('parses headings, tables with <br>, bold/code cells, and alignments', () => {
    const md = [
      '## 二、核心释义与用法',
      '',
      '| 项目 | adapt | adopt |',
      '| :--- | :---: | ---: |',
      '| 词性 | v. | v. |',
      '| 搭配 | **adapt to** 新环境<br>adapt A for B | `adopt a plan`<br>adopt a child |'
    ].join('\n');

    const blocks = parseSafeMarkdown(md);
    expect(blocks).toHaveLength(2);
    expect(blocks[0].kind).toBe('heading');
    expect(blocks[1].kind).toBe('table');
    if (blocks[1].kind !== 'table') return;
    expect(blocks[1].headers.map((h) => h.align)).toEqual(['left', 'center', 'right']);
    expect(blocks[1].rows).toHaveLength(2);
    const cellInlines = blocks[1].rows[1][1].inlines;
    expect(cellInlines.some((s) => s.kind === 'bold' && s.text === 'adapt to')).toBe(true);
    expect(cellInlines.some((s) => s.kind === 'br')).toBe(true);
  });

  it('parses unordered lists, ordered lists, blockquotes, hr, and code blocks', () => {
    const md = [
      '- 第一项',
      '  - 子项',
      '1. 步骤一',
      '2) 步骤二',
      '> 引用第一行',
      '> 引用第二行',
      '---',
      '```ts',
      'const a = 1;',
      '```'
    ].join('\n');

    const blocks = parseSafeMarkdown(md);
    expect(blocks.map((b) => b.kind)).toEqual(['ul', 'ol', 'blockquote', 'hr', 'code']);
    if (blocks[0].kind === 'ul') {
      expect(blocks[0].items[1].indent).toBe(1);
    }
    if (blocks[1].kind === 'ol') {
      expect(blocks[1].items.map((i) => i.marker)).toEqual(['1.', '2)']);
    }
    if (blocks[2].kind === 'blockquote') {
      expect(blocks[2].lines).toHaveLength(2);
    }
  });

  it('parses inline and block LaTeX math while ignoring currency values', () => {
    const currency = parseSafeInline('价格是 $100 或 $100-$200');
    expect(currency.some((s) => s.kind === 'math')).toBe(false);

    const inline = parseSafeInline('二次公式为 $x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$ 结束');
    const mathSeg = inline.find((s) => s.kind === 'math');
    expect(mathSeg?.kind).toBe('math');
    if (mathSeg?.kind === 'math') {
      expect(mathSeg.nodes.some((n) => n.kind === 'frac')).toBe(true);
    }

    const blockMd = parseSafeMarkdown('$$\n\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}\n$$');
    expect(blockMd).toHaveLength(1);
    expect(blockMd[0].kind).toBe('math_block');

    const nodes = parseMathNodes('\\alpha + \\beta \\leq \\infty');
    expect(nodes.map((n) => (n.kind === 'text' ? n.text : '')).join('')).toContain('α+β≤∞');
  });
});
