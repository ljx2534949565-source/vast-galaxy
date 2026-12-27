/**
 * 零 v-html 富 Markdown + 表格 + 列表 + 引用 + LaTeX 数学公式解析器
 * 专供 AI 对话面板、AI 伴读悬浮球与任意需要安全富文本渲染的组件使用。
 */

export type MathNode =
  | { kind: 'text'; text: string }
  | { kind: 'frac'; num: MathNode[]; den: MathNode[] }
  | { kind: 'sqrt'; inner: MathNode[]; index?: MathNode[] }
  | { kind: 'sup'; base: MathNode[]; exp: MathNode[] }
  | { kind: 'sub'; base: MathNode[]; sub: MathNode[] }
  | { kind: 'subsup'; base: MathNode[]; sub: MathNode[]; exp: MathNode[] }
  | { kind: 'overline'; inner: MathNode[] }
  | { kind: 'hat'; inner: MathNode[] }
  | { kind: 'vec'; inner: MathNode[] }
  | { kind: 'bold'; inner: MathNode[] };

export type SafeMdInline =
  | { kind: 'text'; text: string }
  | { kind: 'bold'; text: string }
  | { kind: 'italic'; text: string }
  | { kind: 'strike'; text: string }
  | { kind: 'code'; text: string }
  | { kind: 'br' }
  | { kind: 'math'; tex: string; nodes: MathNode[] };

export interface SafeMdListItem {
  indent: number;
  marker: string;
  inlines: SafeMdInline[];
}

export interface SafeMdTableCell {
  inlines: SafeMdInline[];
  align: 'left' | 'center' | 'right';
}

export type SafeMdBlock =
  | { kind: 'heading'; level: 1 | 2 | 3 | 4; inlines: SafeMdInline[] }
  | { kind: 'paragraph'; inlines: SafeMdInline[] }
  | { kind: 'blockquote'; lines: SafeMdInline[][] }
  | { kind: 'ul'; items: SafeMdListItem[] }
  | { kind: 'ol'; items: SafeMdListItem[] }
  | { kind: 'table'; headers: SafeMdTableCell[]; rows: SafeMdTableCell[][] }
  | { kind: 'code'; lang: string; text: string }
  | { kind: 'math_block'; tex: string; nodes: MathNode[] }
  | { kind: 'hr' };

/* ── LaTeX 符号字典 ── */

const LATEX_SYMBOLS: Record<string, string> = {
  // 希腊字母（小写）
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε',
  zeta: 'ζ', eta: 'η', theta: 'θ', vartheta: 'ϑ', iota: 'ι', kappa: 'κ',
  lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', varpi: 'ϖ', rho: 'ρ',
  sigma: 'σ', varsigma: 'ς', tau: 'τ', upsilon: 'υ', phi: 'φ', varphi: 'φ',
  chi: 'χ', psi: 'ψ', omega: 'ω',
  // 希腊字母（大写）
  Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π',
  Sigma: 'Σ', Upsilon: 'Υ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
  // 运算符与关系符
  times: '×', div: '÷', cdot: '·', pm: '±', mp: '∓',
  leq: '≤', le: '≤', geq: '≥', ge: '≥', neq: '≠', ne: '≠',
  approx: '≈', equiv: '≡', sim: '∼', simeq: '≃', propto: '∝',
  infty: '∞', partial: '∂', nabla: '∇',
  sum: '∑', prod: '∏', int: '∫', iint: '∬', oint: '∮',
  in: '∈', notin: '∉', subset: '⊂', subseteq: '⊆', supset: '⊃', supseteq: '⊇',
  cup: '∪', cap: '∩', emptyset: '∅', varnothing: '∅',
  forall: '∀', exists: '∃', nexists: '∄', neg: '¬', land: '∧', lor: '∨',
  to: '→', rightarrow: '→', leftarrow: '←', leftrightarrow: '↔',
  Rightarrow: '⇒', Leftarrow: '⇐', Leftrightarrow: '⇔', iff: '⇔',
  implies: '⇒', mapsto: '↦',
  perp: '⊥', parallel: '∥', angle: '∠', triangle: '△', degree: '°',
  circ: '∘', bullet: '•', star: '⋆', ldots: '…', cdots: '⋯', vdots: '⋮', ddots: '⋱',
  therefore: '∴', because: '∵',
  // 常用函数名
  sin: 'sin', cos: 'cos', tan: 'tan', cot: 'cot', sec: 'sec', csc: 'csc',
  arcsin: 'arcsin', arccos: 'arccos', arctan: 'arctan',
  sinh: 'sinh', cosh: 'cosh', tanh: 'tanh',
  log: 'log', ln: 'ln', lg: 'lg', exp: 'exp', lim: 'lim', max: 'max', min: 'min',
  sup: 'sup', inf: 'inf', det: 'det', dim: 'dim', arg: 'arg', mod: 'mod'
};

interface MathCursor {
  src: string;
  pos: number;
}

function skipSpaces(cur: MathCursor): void {
  while (cur.pos < cur.src.length && /\s/.test(cur.src[cur.pos])) {
    cur.pos += 1;
  }
}

function readBalancedGroup(cur: MathCursor, open: string, close: string): string {
  if (cur.src[cur.pos] !== open) return '';
  cur.pos += 1;
  let depth = 1;
  const start = cur.pos;
  while (cur.pos < cur.src.length && depth > 0) {
    const ch = cur.src[cur.pos];
    if (ch === '\\' && cur.pos + 1 < cur.src.length) {
      cur.pos += 2;
      continue;
    }
    if (ch === open) depth += 1;
    else if (ch === close) depth -= 1;
    cur.pos += 1;
  }
  return depth === 0 ? cur.src.slice(start, cur.pos - 1) : cur.src.slice(start);
}

function readMathArg(cur: MathCursor): MathNode[] {
  skipSpaces(cur);
  if (cur.pos >= cur.src.length) return [];
  if (cur.src[cur.pos] === '{') {
    const content = readBalancedGroup(cur, '{', '}');
    return parseMathNodes(content);
  }
  const single = readSingleMathAtom(cur);
  return single ? [single] : [];
}

function readCommandName(cur: MathCursor): string {
  const start = cur.pos;
  while (cur.pos < cur.src.length && /[A-Za-z]/.test(cur.src[cur.pos])) {
    cur.pos += 1;
  }
  if (cur.pos === start && cur.pos < cur.src.length) {
    cur.pos += 1;
  }
  return cur.src.slice(start, cur.pos);
}

function readSingleMathAtom(cur: MathCursor): MathNode | null {
  skipSpaces(cur);
  if (cur.pos >= cur.src.length) return null;
  const ch = cur.src[cur.pos];

  if (ch === '{') {
    const content = readBalancedGroup(cur, '{', '}');
    const inner = parseMathNodes(content);
    if (inner.length === 1) return inner[0];
    return { kind: 'text', text: flattenMathText(inner) };
  }

  if (ch === '\\') {
    cur.pos += 1;
    const cmd = readCommandName(cur);
    if (!cmd) return null;

    if (cmd === 'left' || cmd === 'right' || cmd === 'bigl' || cmd === 'bigr' || cmd === 'Bigl' || cmd === 'Bigr') {
      skipSpaces(cur);
      if (cur.src[cur.pos] === '.') {
        cur.pos += 1;
        return null;
      }
      return readSingleMathAtom(cur);
    }
    if (cmd === 'frac' || cmd === 'dfrac' || cmd === 'tfrac') {
      const num = readMathArg(cur);
      const den = readMathArg(cur);
      return { kind: 'frac', num, den };
    }
    if (cmd === 'sqrt') {
      skipSpaces(cur);
      let index: MathNode[] | undefined;
      if (cur.src[cur.pos] === '[') {
        const rawIdx = readBalancedGroup(cur, '[', ']');
        index = parseMathNodes(rawIdx);
      }
      const inner = readMathArg(cur);
      return index ? { kind: 'sqrt', inner, index } : { kind: 'sqrt', inner };
    }
    if (cmd === 'text' || cmd === 'textrm' || cmd === 'mathrm' || cmd === 'operatorname' || cmd === 'mbox') {
      skipSpaces(cur);
      if (cur.src[cur.pos] === '{') {
        return { kind: 'text', text: readBalancedGroup(cur, '{', '}') };
      }
      return { kind: 'text', text: '' };
    }
    if (cmd === 'mathbf' || cmd === 'boldsymbol' || cmd === 'bm') {
      return { kind: 'bold', inner: readMathArg(cur) };
    }
    if (cmd === 'overline' || cmd === 'bar') {
      return { kind: 'overline', inner: readMathArg(cur) };
    }
    if (cmd === 'hat' || cmd === 'widehat') {
      return { kind: 'hat', inner: readMathArg(cur) };
    }
    if (cmd === 'vec' || cmd === 'overrightarrow') {
      return { kind: 'vec', inner: readMathArg(cur) };
    }
    if (cmd === ',' || cmd === ';' || cmd === ':' || cmd === 'quad' || cmd === 'qquad') {
      return { kind: 'text', text: cmd === 'qquad' ? '  ' : ' ' };
    }
    if (cmd === '!') return null;
    if (cmd === '{' || cmd === '}' || cmd === '%' || cmd === '$' || cmd === '_' || cmd === '#') {
      return { kind: 'text', text: cmd };
    }
    if (cmd === '\\') return { kind: 'text', text: '\n' };
    if (cmd in LATEX_SYMBOLS) {
      return { kind: 'text', text: LATEX_SYMBOLS[cmd] };
    }
    return { kind: 'text', text: cmd };
  }

  cur.pos += 1;
  return { kind: 'text', text: ch };
}

function flattenMathText(nodes: MathNode[]): string {
  return nodes
    .map((n) => (n.kind === 'text' ? n.text : ''))
    .join('');
}

function mergeTextNodes(nodes: MathNode[]): MathNode[] {
  const out: MathNode[] = [];
  for (const node of nodes) {
    if (node.kind === 'text' && out.length > 0 && out[out.length - 1].kind === 'text') {
      (out[out.length - 1] as { kind: 'text'; text: string }).text += node.text;
    } else if (node.kind === 'text' && !node.text) {
      continue;
    } else {
      out.push(node);
    }
  }
  return out;
}

/** 将 LaTeX 公式字符串解析为结构化节点（零 v-html） */
export function parseMathNodes(rawTex: string): MathNode[] {
  const cur: MathCursor = { src: String(rawTex ?? '').trim(), pos: 0 };
  const nodes: MathNode[] = [];

  while (cur.pos < cur.src.length) {
    const ch = cur.src[cur.pos];
    if (/\s/.test(ch)) {
      cur.pos += 1;
      nodes.push({ kind: 'text', text: ' ' });
      skipSpaces(cur);
      continue;
    }

    if (ch === '^' || ch === '_') {
      // 处理独立的上下标（或上一个原子后的上下标）
      const prev = nodes.length > 0 ? nodes.pop()! : null;
      const baseNodes = prev ? [prev] : [];
      let supNodes: MathNode[] | undefined;
      let subNodes: MathNode[] | undefined;

      while (cur.pos < cur.src.length && (cur.src[cur.pos] === '^' || cur.src[cur.pos] === '_')) {
        const op = cur.src[cur.pos];
        cur.pos += 1;
        if (op === '^') supNodes = readMathArg(cur);
        else subNodes = readMathArg(cur);
        skipSpaces(cur);
      }

      if (subNodes && supNodes) {
        nodes.push({ kind: 'subsup', base: baseNodes, sub: subNodes, exp: supNodes });
      } else if (supNodes) {
        nodes.push({ kind: 'sup', base: baseNodes, exp: supNodes });
      } else if (subNodes) {
        nodes.push({ kind: 'sub', base: baseNodes, sub: subNodes });
      }
      continue;
    }

    const atom = readSingleMathAtom(cur);
    if (!atom) continue;

    // 紧跟在原子后面的 ^ / _ 组合绑定到该原子上
    skipSpaces(cur);
    if (cur.pos < cur.src.length && (cur.src[cur.pos] === '^' || cur.src[cur.pos] === '_')) {
      let supNodes: MathNode[] | undefined;
      let subNodes: MathNode[] | undefined;
      while (cur.pos < cur.src.length && (cur.src[cur.pos] === '^' || cur.src[cur.pos] === '_')) {
        const op = cur.src[cur.pos];
        cur.pos += 1;
        if (op === '^') supNodes = readMathArg(cur);
        else subNodes = readMathArg(cur);
        skipSpaces(cur);
      }
      if (subNodes && supNodes) {
        nodes.push({ kind: 'subsup', base: [atom], sub: subNodes, exp: supNodes });
      } else if (supNodes) {
        nodes.push({ kind: 'sup', base: [atom], exp: supNodes });
      } else if (subNodes) {
        nodes.push({ kind: 'sub', base: [atom], sub: subNodes });
      }
      continue;
    }

    nodes.push(atom);
  }

  return mergeTextNodes(nodes);
}

/* ── 行内 Markdown + 行内公式 + <br> 解析 ── */

function isLikelyInlineMath(inner: string): boolean {
  const s = inner.trim();
  if (!s) return false;
  // 排除纯货币数字如 "$100" "$100-$200" 或跨货币区间残留如 "100-"
  if (/^\d+(?:[.,]\d+)?(?:\s*[-–~]\s*\$?\d*(?:[.,]\d+)?)?$/.test(s)) return false;
  // 首尾有空格的通常不是行内公式（例如 "price is $5 and $10"）
  if (/^\s|\s$/.test(inner)) return false;
  // 排除 "$100 或 $200" 这类跨货币符号的普通中文段落
  if (/[\u4e00-\u9fff]/.test(s) && !/[\\^_=]/.test(s)) return false;
  return true;
}

export function parseSafeInline(input: string): SafeMdInline[] {
  const text = String(input ?? '');
  if (!text) return [];
  const out: SafeMdInline[] = [];
  let pos = 0;
  let buf = '';

  const flushBuf = () => {
    if (buf) {
      out.push({ kind: 'text', text: buf });
      buf = '';
    }
  };

  while (pos < text.length) {
    // 1. <br> / <br/> / <br />
    if (text[pos] === '<') {
      const brMatch = text.slice(pos).match(/^<br\s*\/?>/i);
      if (brMatch) {
        flushBuf();
        out.push({ kind: 'br' });
        pos += brMatch[0].length;
        continue;
      }
    }

    // 2. 行内代码 `...`
    if (text[pos] === '`') {
      const end = text.indexOf('`', pos + 1);
      if (end > pos + 1) {
        flushBuf();
        out.push({ kind: 'code', text: text.slice(pos + 1, end) });
        pos = end + 1;
        continue;
      }
    }

    // 3. \( ... \) 行内公式
    if (text[pos] === '\\' && text[pos + 1] === '(') {
      const end = text.indexOf('\\)', pos + 2);
      if (end > pos + 2) {
        const tex = text.slice(pos + 2, end).trim();
        if (tex) {
          flushBuf();
          out.push({ kind: 'math', tex, nodes: parseMathNodes(tex) });
          pos = end + 2;
          continue;
        }
      }
    }

    // 4. $...$ 行内公式（避开 $$ 与纯货币）
    if (text[pos] === '$' && text[pos + 1] !== '$' && text[pos - 1] !== '\\') {
      let end = -1;
      for (let j = pos + 1; j < text.length; j += 1) {
        if (text[j] === '\n') break;
        if (text[j] === '$' && text[j - 1] !== '\\') {
          end = j;
          break;
        }
      }
      if (end > pos + 1) {
        const inner = text.slice(pos + 1, end);
        if (isLikelyInlineMath(inner)) {
          flushBuf();
          out.push({ kind: 'math', tex: inner.trim(), nodes: parseMathNodes(inner) });
          pos = end + 1;
          continue;
        }
      }
    }

    // 5. **bold** 或 __bold__
    if ((text[pos] === '*' && text[pos + 1] === '*') || (text[pos] === '_' && text[pos + 1] === '_')) {
      const marker = text.slice(pos, pos + 2);
      const end = text.indexOf(marker, pos + 2);
      if (end > pos + 2 && text[end - 1] !== ' ') {
        flushBuf();
        out.push({ kind: 'bold', text: text.slice(pos + 2, end) });
        pos = end + 2;
        continue;
      }
    }

    // 6. ~~strike~~
    if (text[pos] === '~' && text[pos + 1] === '~') {
      const end = text.indexOf('~~', pos + 2);
      if (end > pos + 2) {
        flushBuf();
        out.push({ kind: 'strike', text: text.slice(pos + 2, end) });
        pos = end + 2;
        continue;
      }
    }

    // 7. *italic*
    if (text[pos] === '*' && text[pos + 1] !== '*' && text[pos + 1] !== ' ') {
      const end = text.indexOf('*', pos + 1);
      if (end > pos + 1 && text[end - 1] !== ' ' && text[end - 1] !== '*') {
        flushBuf();
        out.push({ kind: 'italic', text: text.slice(pos + 1, end) });
        pos = end + 1;
        continue;
      }
    }

    buf += text[pos];
    pos += 1;
  }

  flushBuf();
  return out;
}

/* ── 块级 Markdown 解析（表格 / 列表 / 引用 / 块公式 / 代码 / 标题） ── */

function isTableDividerLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|') || !trimmed.includes('-')) return false;
  const cells = splitTableRow(trimmed);
  if (!cells.length) return false;
  return cells.every((cell) => /^:?-{2,}:?$/.test(cell.trim()));
}

function splitTableRow(line: string): string[] {
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|')) s = s.slice(0, -1);
  const cells: string[] = [];
  let cur = '';
  for (let i = 0; i < s.length; i += 1) {
    if (s[i] === '\\' && s[i + 1] === '|') {
      cur += '|';
      i += 1;
      continue;
    }
    if (s[i] === '|') {
      cells.push(cur.trim());
      cur = '';
      continue;
    }
    cur += s[i];
  }
  cells.push(cur.trim());
  return cells;
}

function parseTableAligns(dividerLine: string): Array<'left' | 'center' | 'right'> {
  return splitTableRow(dividerLine).map((raw) => {
    const cell = raw.trim();
    const left = cell.startsWith(':');
    const right = cell.endsWith(':');
    if (left && right) return 'center';
    if (right) return 'right';
    return 'left';
  });
}

function normalizeIndent(rawSpaces: string): number {
  const width = rawSpaces.replace(/\t/g, '  ').length;
  return Math.min(3, Math.floor(width / 2));
}

export function parseSafeMarkdown(raw: string): SafeMdBlock[] {
  const source = String(raw ?? '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  if (!source.trim()) return [];
  const lines = source.split('\n');
  const blocks: SafeMdBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // 1. 围栏代码块
    const fenceMatch = trimmed.match(/^```([\w.+-]*)\s*$/);
    if (fenceMatch) {
      const lang = fenceMatch[1] || '';
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push({ kind: 'code', lang, text: codeLines.join('\n') });
      continue;
    }

    // 2. 块级数学公式 $$...$$
    if (trimmed.startsWith('$$')) {
      if (trimmed.length > 4 && trimmed.endsWith('$$')) {
        const tex = trimmed.slice(2, -2).trim();
        if (tex) blocks.push({ kind: 'math_block', tex, nodes: parseMathNodes(tex) });
        i += 1;
        continue;
      }
      const mathLines: string[] = [];
      const firstRest = trimmed.slice(2).trim();
      if (firstRest) mathLines.push(firstRest);
      i += 1;
      while (i < lines.length) {
        const curTrim = lines[i].trim();
        if (curTrim.endsWith('$$')) {
          const lastPart = curTrim.slice(0, -2).trim();
          if (lastPart) mathLines.push(lastPart);
          i += 1;
          break;
        }
        mathLines.push(lines[i]);
        i += 1;
      }
      const tex = mathLines.join('\n').trim();
      if (tex) blocks.push({ kind: 'math_block', tex, nodes: parseMathNodes(tex) });
      continue;
    }

    // 3. 块级数学公式 \[...\]
    if (trimmed.startsWith('\\[')) {
      if (trimmed.length > 4 && trimmed.endsWith('\\]')) {
        const tex = trimmed.slice(2, -2).trim();
        if (tex) blocks.push({ kind: 'math_block', tex, nodes: parseMathNodes(tex) });
        i += 1;
        continue;
      }
      const mathLines: string[] = [];
      const firstRest = trimmed.slice(2).trim();
      if (firstRest) mathLines.push(firstRest);
      i += 1;
      while (i < lines.length) {
        const curTrim = lines[i].trim();
        if (curTrim.endsWith('\\]')) {
          const lastPart = curTrim.slice(0, -2).trim();
          if (lastPart) mathLines.push(lastPart);
          i += 1;
          break;
        }
        mathLines.push(lines[i]);
        i += 1;
      }
      const tex = mathLines.join('\n').trim();
      if (tex) blocks.push({ kind: 'math_block', tex, nodes: parseMathNodes(tex) });
      continue;
    }

    // 4. 分隔线 --- / *** / ___
    if (/^(?:[-*_]\s*){3,}$/.test(trimmed)) {
      blocks.push({ kind: 'hr' });
      i += 1;
      continue;
    }

    // 5. 标题 #..####
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = Math.min(4, Math.max(1, headingMatch[1].length)) as 1 | 2 | 3 | 4;
      blocks.push({ kind: 'heading', level, inlines: parseSafeInline(headingMatch[2].trim()) });
      i += 1;
      continue;
    }

    // 6. Markdown 表格
    if (trimmed.includes('|') && i + 1 < lines.length && isTableDividerLine(lines[i + 1])) {
      const headerRaw = splitTableRow(trimmed);
      const aligns = parseTableAligns(lines[i + 1]);
      const headers: SafeMdTableCell[] = headerRaw.map((cell, idx) => ({
        inlines: parseSafeInline(cell),
        align: aligns[idx] || 'left'
      }));
      i += 2;
      const rows: SafeMdTableCell[][] = [];
      while (i < lines.length) {
        const rTrim = lines[i].trim();
        if (!rTrim || !rTrim.includes('|')) break;
        const cells = splitTableRow(rTrim);
        const row: SafeMdTableCell[] = headers.map((_, idx) => ({
          inlines: parseSafeInline(cells[idx] ?? ''),
          align: aligns[idx] || 'left'
        }));
        rows.push(row);
        i += 1;
      }
      blocks.push({ kind: 'table', headers, rows });
      continue;
    }

    // 7. 引用块 > ...
    if (/^>\s?/.test(trimmed)) {
      const quoteLines: SafeMdInline[][] = [];
      while (i < lines.length) {
        const qTrim = lines[i].trim();
        if (!/^>\s?/.test(qTrim)) break;
        quoteLines.push(parseSafeInline(qTrim.replace(/^>\s?/, '')));
        i += 1;
      }
      blocks.push({ kind: 'blockquote', lines: quoteLines });
      continue;
    }

    // 8. 无序列表 - / * / + / •
    const ulStart = line.match(/^(\s*)([-*+•])\s+(.+)$/);
    if (ulStart) {
      const items: SafeMdListItem[] = [];
      while (i < lines.length) {
        const m = lines[i].match(/^(\s*)([-*+•])\s+(.+)$/);
        if (!m) break;
        items.push({
          indent: normalizeIndent(m[1]),
          marker: '•',
          inlines: parseSafeInline(m[3].trim())
        });
        i += 1;
      }
      blocks.push({ kind: 'ul', items });
      continue;
    }

    // 9. 有序列表 1. / 2)
    const olStart = line.match(/^(\s*)(\d+[.)、])\s+(.+)$/);
    if (olStart) {
      const items: SafeMdListItem[] = [];
      while (i < lines.length) {
        const m = lines[i].match(/^(\s*)(\d+[.)、])\s+(.+)$/);
        if (!m) break;
        items.push({
          indent: normalizeIndent(m[1]),
          marker: m[2].replace('、', '.'),
          inlines: parseSafeInline(m[3].trim())
        });
        i += 1;
      }
      blocks.push({ kind: 'ol', items });
      continue;
    }

    // 10. 普通段落（遇到空行或其他块级语法停止）
    const paraLines: string[] = [trimmed];
    i += 1;
    while (i < lines.length) {
      const nextLine = lines[i];
      const nextTrim = nextLine.trim();
      if (!nextTrim) break;
      if (
        nextTrim.startsWith('```')
        || nextTrim.startsWith('$$')
        || nextTrim.startsWith('\\[')
        || /^#{1,4}\s+/.test(nextTrim)
        || /^>\s?/.test(nextTrim)
        || /^(?:[-*_]\s*){3,}$/.test(nextTrim)
        || /^(\s*)([-*+•])\s+/.test(nextLine)
        || /^(\s*)(\d+[.)、])\s+/.test(nextLine)
        || (nextTrim.includes('|') && i + 1 < lines.length && isTableDividerLine(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(nextTrim);
      i += 1;
    }

    const mergedInlines: SafeMdInline[] = [];
    paraLines.forEach((pLine, idx) => {
      if (idx > 0) mergedInlines.push({ kind: 'br' });
      mergedInlines.push(...parseSafeInline(pLine));
    });
    blocks.push({ kind: 'paragraph', inlines: mergedInlines });
  }

  return blocks;
}
