import { defineStore } from 'pinia';

export type AiPageKind =
  | 'index'
  | 'study'
  | 'quiz'
  | 'exam'
  | 'words'
  | 'mistakes'
  | 'settings'
  | 'other';

export interface AiPageContext {
  page: AiPageKind;
  label: string;
  word?: {
    id: number;
    word: string;
    phonetic?: string;
    meaning?: string;
    unit?: number;
    lesson?: number;
  } | null;
  passageId?: string;
  passageTitle?: string;
  questionIndex?: number;
  questionStem?: string;
  questionOptions?: string[];
  userPicked?: number | null;
  submitted?: boolean;
  extraHint?: string;
  updatedAt: number;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

export const useAiContextStore = defineStore('aiContext', {
  state: () => ({
    current: null as AiPageContext | null,
    orbOpen: false,
    pendingPrompt: ''
  }),
  getters: {
    contextBadge(state): string {
      return state.current?.label?.trim() || '学情总览';
    }
  },
  actions: {
    setContext(ctx: Omit<AiPageContext, 'updatedAt'>) {
      this.current = {
        ...ctx,
        word: ctx.word ? { ...ctx.word } : ctx.word ?? null,
        questionOptions: ctx.questionOptions ? [...ctx.questionOptions] : undefined,
        updatedAt: Date.now()
      };
    },
    clearContext(page?: AiPageKind) {
      if (!page || this.current?.page === page) {
        this.current = null;
      }
    },
    openOrbWithPrompt(prompt?: string) {
      if (typeof prompt === 'string') {
        this.pendingPrompt = prompt;
      }
      this.orbOpen = true;
    },
    closeOrb() {
      this.orbOpen = false;
    },
    consumePendingPrompt(): string {
      const text = this.pendingPrompt;
      this.pendingPrompt = '';
      return text;
    },
    formatContextSummary(): string {
      const ctx = this.current;
      if (!ctx) {
        return '当前页面：学情总览（暂无特定单词或题目上下文）。';
      }
      const lines: string[] = [];
      lines.push(`当前页面：${ctx.label || ctx.page}（${ctx.page}）`);
      if (ctx.word) {
        const w = ctx.word;
        const meta: string[] = [];
        if (w.phonetic) meta.push(w.phonetic);
        if (w.unit && w.lesson) meta.push(`Unit ${w.unit} · Lesson ${w.lesson}`);
        else if (w.lesson) meta.push(`Lesson ${w.lesson}`);
        const header = meta.length ? `${w.word}（${meta.join('，')}）` : w.word;
        lines.push(`当前单词：${header}${w.meaning ? ` — ${w.meaning}` : ''}`);
      }
      if (ctx.passageTitle || ctx.passageId) {
        const title = ctx.passageTitle || ctx.passageId;
        lines.push(`当前文章：${title}${ctx.passageId && ctx.passageTitle ? `（ID: ${ctx.passageId}）` : ''}`);
      }
      if (typeof ctx.questionIndex === 'number' && Number.isFinite(ctx.questionIndex)) {
        lines.push(`当前题号：第 ${ctx.questionIndex + 1} 题`);
      }
      if (ctx.questionStem) {
        lines.push(`题干：${ctx.questionStem}`);
      }
      if (ctx.questionOptions?.length) {
        const formatted = ctx.questionOptions
          .map((opt, idx) => `${OPTION_LETTERS[idx] || String(idx + 1)}. ${opt}`)
          .join(' | ');
        lines.push(`选项：${formatted}`);
      }
      if (ctx.userPicked !== undefined && ctx.userPicked !== null && ctx.userPicked >= 0) {
        const pickedLabel = OPTION_LETTERS[ctx.userPicked] || String(ctx.userPicked + 1);
        lines.push(`用户作答：${pickedLabel}${ctx.submitted ? '（已提交）' : '（未提交）'}`);
      } else if (ctx.submitted === false && ctx.questionStem) {
        lines.push('用户作答：尚未作答（未提交）');
      }
      if (ctx.extraHint) {
        lines.push(`补充提示：${ctx.extraHint}`);
      }
      return lines.join('\n');
    }
  }
});
