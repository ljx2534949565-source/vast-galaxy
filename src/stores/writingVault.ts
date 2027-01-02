/**
 * 考研英语（二）纯血「写作个人模板与语料库」Pinia Store（v6.7）
 * - 统一管理大作文三段式积木、小作文六大高频功能句、专属可替换槽位骨架
 * - 内置 SM-2 默写记忆队列与评分更新
 * - 支持全链路一键收库（真题工坊 AI 写作批改 / 180 分钟整卷模考 AI 写作批改 / 手动录入）
 */

import { defineStore } from 'pinia';
import { BUILTIN_WRITING_CORPUS, BUILTIN_WRITING_SKELETONS } from '@/data/writingVaultSeeds';
import type { Grade } from '@/utils/sm2';
import {
  buildDueWritingQueue,
  createWritingSm2Card,
  getWritingCardStatus,
  groupOfCategory,
  isWritingCardDue,
  reviewWritingSm2Card,
  type SmallWritingStage,
  type WritingCardStatus,
  type WritingCorpusCategory,
  type WritingCorpusItem,
  type WritingCorpusSource,
  type WritingRecallTarget,
  type WritingSkeletonItem,
  type WritingSm2Card,
  type WritingVaultGroup
} from '@/utils/writingVault';
import {
  WRITING_CORPUS_LIMIT,
  WRITING_SKELETON_LIMIT,
  getWritingVaultCorpus,
  getWritingVaultProgress,
  getWritingVaultSkeletons,
  saveWritingVaultCorpus,
  saveWritingVaultProgress,
  saveWritingVaultSkeletons
} from '@/utils/storage';

export interface SaveCorpusInput {
  id?: string;
  category: WritingCorpusCategory;
  stage?: SmallWritingStage;
  english: string;
  chinese?: string;
  sceneTag?: string;
  mustRecite?: boolean;
  source?: WritingCorpusSource;
}

export interface SaveSkeletonInput {
  id?: string;
  title: string;
  group: WritingVaultGroup;
  subLabel?: string;
  content: string;
  guideNote?: string;
  sampleSlots?: Record<string, string>;
  pinned?: boolean;
  mustRecite?: boolean;
}

export const useWritingVaultStore = defineStore('writingVault', {
  state: () => ({
    corpus: [] as WritingCorpusItem[],
    skeletons: [] as WritingSkeletonItem[],
    progress: {} as Record<string, WritingSm2Card>,
    loaded: false
  }),
  getters: {
    totalItemCount(state): number {
      return state.corpus.length + state.skeletons.length;
    },
    bigCorpus(state): WritingCorpusItem[] {
      return state.corpus.filter((item) => item.group === 'big');
    },
    smallCorpus(state): WritingCorpusItem[] {
      return state.corpus.filter((item) => item.group === 'small');
    },
    sortedSkeletons(state): WritingSkeletonItem[] {
      return [...state.skeletons].sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return (b.updatedAt || 0) - (a.updatedAt || 0);
      });
    },
    mustReciteCount(state): number {
      let c = 0;
      for (const item of state.corpus) if (item.mustRecite) c += 1;
      for (const sk of state.skeletons) if (sk.mustRecite) c += 1;
      return c;
    },
    dueQueue(state): WritingRecallTarget[] {
      return buildDueWritingQueue(state.corpus, state.skeletons, state.progress);
    },
    dueCount(): number {
      return this.dueQueue.length;
    },
    masteredCount(state): number {
      let count = 0;
      const validIds = new Set<string>([
        ...state.corpus.map((i) => i.id),
        ...state.skeletons.map((s) => s.id)
      ]);
      for (const id of validIds) {
        if (getWritingCardStatus(state.progress[id]) === 'mastered') count += 1;
      }
      return count;
    },
    statusOf: (state) => (targetId: string, now?: number | Date): WritingCardStatus => {
      return getWritingCardStatus(state.progress[targetId], now);
    },
    cardOf: (state) => (targetId: string): WritingSm2Card | undefined => {
      return state.progress[targetId];
    },
    isDueTarget: (state) => (targetId: string, now?: number | Date): boolean => {
      return isWritingCardDue(state.progress[targetId], now);
    }
  },
  actions: {
    init() {
      if (this.loaded) return;
      this.reload();
    },
    reload() {
      this.corpus = getWritingVaultCorpus();
      this.skeletons = getWritingVaultSkeletons();
      this.progress = getWritingVaultProgress();
      this.loaded = true;
    },
    _saveCorpus() {
      this.corpus = this.corpus.slice(0, WRITING_CORPUS_LIMIT);
      saveWritingVaultCorpus(this.corpus);
    },
    _saveSkeletons() {
      this.skeletons = this.skeletons.slice(0, WRITING_SKELETON_LIMIT);
      saveWritingVaultSkeletons(this.skeletons);
    },
    _saveProgress() {
      saveWritingVaultProgress(this.progress);
    },

    /* ── 语料增删改查与标星必背 ── */
    upsertCorpusItem(input: SaveCorpusInput, now = Date.now()): WritingCorpusItem | null {
      if (!this.loaded) this.init();
      const english = String(input.english ?? '').trim();
      if (!english) return null;

      const group = groupOfCategory(input.category);
      const stage = group === 'small' ? (input.stage ?? 'body') : undefined;
      const existingIdx = input.id ? this.corpus.findIndex((c) => c.id === input.id) : -1;

      let item: WritingCorpusItem;
      if (existingIdx >= 0) {
        const prev = this.corpus[existingIdx];
        item = {
          ...prev,
          group,
          category: input.category,
          ...(stage ? { stage } : { stage: undefined }),
          english,
          chinese: String(input.chinese ?? '').trim(),
          ...(input.sceneTag?.trim() ? { sceneTag: input.sceneTag.trim().slice(0, 48) } : { sceneTag: undefined }),
          mustRecite: input.mustRecite !== undefined ? input.mustRecite : prev.mustRecite,
          updatedAt: now
        };
        const next = [...this.corpus];
        next[existingIdx] = item;
        this.corpus = next;
      } else {
        const id = `wv_custom_${now}_${Math.random().toString(36).slice(2, 6)}`;
        item = {
          id,
          group,
          category: input.category,
          ...(stage ? { stage } : {}),
          english,
          chinese: String(input.chinese ?? '').trim(),
          ...(input.sceneTag?.trim() ? { sceneTag: input.sceneTag.trim().slice(0, 48) } : {}),
          mustRecite: input.mustRecite === true,
          source: input.source ?? 'custom',
          createdAt: now,
          updatedAt: now
        };
        this.corpus = [item, ...this.corpus].slice(0, WRITING_CORPUS_LIMIT);
        // 新收库语料自动加入 SM-2 队列（初始 dueDate=今日，立即可练）
        this.progress = {
          ...this.progress,
          [item.id]: createWritingSm2Card(item.id, 'corpus', now)
        };
        this._saveProgress();
      }
      this._saveCorpus();
      return item;
    },

    deleteCorpusItem(id: string) {
      if (!this.loaded) this.init();
      const before = this.corpus.length;
      this.corpus = this.corpus.filter((c) => c.id !== id);
      if (this.corpus.length === before) return;
      this._saveCorpus();
      if (this.progress[id]) {
        const next = { ...this.progress };
        delete next[id];
        this.progress = next;
        this._saveProgress();
      }
    },

    toggleCorpusMustRecite(id: string): boolean {
      if (!this.loaded) this.init();
      const idx = this.corpus.findIndex((c) => c.id === id);
      if (idx < 0) return false;
      const nextVal = !this.corpus[idx].mustRecite;
      const next = [...this.corpus];
      next[idx] = { ...next[idx], mustRecite: nextVal, updatedAt: Date.now() };
      this.corpus = next;
      this._saveCorpus();
      return nextVal;
    },

    /* ── 专属考场骨架增删改、置顶与必背 ── */
    upsertSkeletonItem(input: SaveSkeletonInput, now = Date.now()): WritingSkeletonItem | null {
      if (!this.loaded) this.init();
      const title = String(input.title ?? '').trim();
      const content = String(input.content ?? '').trim();
      if (!title || !content) return null;

      const existingIdx = input.id ? this.skeletons.findIndex((s) => s.id === input.id) : -1;
      let item: WritingSkeletonItem;

      if (existingIdx >= 0) {
        const prev = this.skeletons[existingIdx];
        item = {
          ...prev,
          title,
          group: input.group,
          subLabel: String(input.subLabel ?? '').trim() || prev.subLabel,
          content,
          guideNote: String(input.guideNote ?? '').trim(),
          ...(input.sampleSlots ? { sampleSlots: { ...input.sampleSlots } } : {}),
          pinned: input.pinned !== undefined ? input.pinned : prev.pinned,
          mustRecite: input.mustRecite !== undefined ? input.mustRecite : prev.mustRecite,
          updatedAt: now
        };
        const next = [...this.skeletons];
        next[existingIdx] = item;
        this.skeletons = next;
      } else {
        const id = `wv_skel_${now}_${Math.random().toString(36).slice(2, 6)}`;
        item = {
          id,
          title,
          group: input.group,
          subLabel: String(input.subLabel ?? '').trim() || (input.group === 'small' ? '应用文骨架' : '图表作文骨架'),
          content,
          guideNote: String(input.guideNote ?? '').trim(),
          ...(input.sampleSlots && Object.keys(input.sampleSlots).length > 0
            ? { sampleSlots: { ...input.sampleSlots } }
            : {}),
          pinned: input.pinned === true,
          mustRecite: input.mustRecite === true,
          source: 'custom',
          createdAt: now,
          updatedAt: now
        };
        this.skeletons = [item, ...this.skeletons].slice(0, WRITING_SKELETON_LIMIT);
        this.progress = {
          ...this.progress,
          [item.id]: createWritingSm2Card(item.id, 'skeleton', now)
        };
        this._saveProgress();
      }
      this._saveSkeletons();
      return item;
    },

    deleteSkeletonItem(id: string) {
      if (!this.loaded) this.init();
      const before = this.skeletons.length;
      this.skeletons = this.skeletons.filter((s) => s.id !== id);
      if (this.skeletons.length === before) return;
      this._saveSkeletons();
      if (this.progress[id]) {
        const next = { ...this.progress };
        delete next[id];
        this.progress = next;
        this._saveProgress();
      }
    },

    toggleSkeletonPin(id: string): boolean {
      if (!this.loaded) this.init();
      const idx = this.skeletons.findIndex((s) => s.id === id);
      if (idx < 0) return false;
      const nextVal = !this.skeletons[idx].pinned;
      const next = [...this.skeletons];
      next[idx] = { ...next[idx], pinned: nextVal, updatedAt: Date.now() };
      this.skeletons = next;
      this._saveSkeletons();
      return nextVal;
    },

    toggleSkeletonMustRecite(id: string): boolean {
      if (!this.loaded) this.init();
      const idx = this.skeletons.findIndex((s) => s.id === id);
      if (idx < 0) return false;
      const nextVal = !this.skeletons[idx].mustRecite;
      const next = [...this.skeletons];
      next[idx] = { ...next[idx], mustRecite: nextVal, updatedAt: Date.now() };
      this.skeletons = next;
      this._saveSkeletons();
      return nextVal;
    },

    /** 仅补回用户曾删除的内置种子条目，绝不覆盖现有修改与自定义内容 */
    restoreMissingBuiltinSeeds(): { corpusAdded: number; skeletonsAdded: number } {
      if (!this.loaded) this.init();
      const existingCorpusIds = new Set(this.corpus.map((c) => c.id));
      const missingCorpus = BUILTIN_WRITING_CORPUS.filter((s) => !existingCorpusIds.has(s.id));
      if (missingCorpus.length > 0) {
        this.corpus = [...this.corpus, ...missingCorpus.map((s) => ({ ...s }))];
        this._saveCorpus();
      }
      const existingSkelIds = new Set(this.skeletons.map((s) => s.id));
      const missingSkels = BUILTIN_WRITING_SKELETONS.filter((s) => !existingSkelIds.has(s.id));
      if (missingSkels.length > 0) {
        this.skeletons = [...this.skeletons, ...missingSkels.map((s) => ({ ...s }))];
        this._saveSkeletons();
      }
      return {
        corpusAdded: missingCorpus.length,
        skeletonsAdded: missingSkels.length
      };
    },

    /* ── SM-2 默写回想评分 ── */
    gradeTarget(
      targetId: string,
      targetKind: 'corpus' | 'skeleton',
      grade: Grade,
      now: number | Date = Date.now()
    ): WritingSm2Card {
      if (!this.loaded) this.init();
      const current = this.progress[targetId] ?? createWritingSm2Card(targetId, targetKind, now);
      const updated = reviewWritingSm2Card(current, grade, now);
      this.progress = {
        ...this.progress,
        [targetId]: updated
      };
      this._saveProgress();
      return updated;
    }
  }
});
