import { defineStore } from 'pinia';
import words from '@/data/wordsData';
import {
  CUSTOM_WORD_ID_START,
  isCustomWordId,
  normalizeCustomWordTier,
  type CustomWordItem,
  type CustomWordSource,
  type CustomWordTier,
  type WordItem
} from '@/utils/quiz';
import { localDateKey, type DailyStudyLog } from '@/utils/heatmap';
import { addLocalDays, createCard, isDue, reviewByGrade, type Grade, type Sm2Card } from '@/utils/sm2';
import { buildBoard, scopeKey, type ScopeCell, type ScopeMode } from '@/utils/scopes';
import {
  findCoreWordByText,
  getWordById,
  isCoreWordId,
  syncCustomWordsToLookup
} from '@/utils/wordLookup';
import { getWantedWords } from '@/utils/wrongStats';
import {
  confusablePairKey,
  isGenuineConfusable,
  recordConfusablePair,
  type ConfusablePairRecord
} from '@/utils/confusables';
import {
  getConfusables,
  getCustomWords,
  getDailyLog,
  getFavoriteAiReplies,
  getFavoriteStories,
  getKnownWords,
  getLessonTimes,
  getMistakes,
  getProgress,
  getWordAiNotes,
  getWordFavorites,
  getWrongCounts,
  saveConfusables,
  saveCustomWords,
  saveDailyLog,
  saveFavoriteAiReplies,
  saveFavoriteStories,
  saveKnownWords,
  saveLessonTimes,
  saveMistakes,
  saveProgress,
  saveWordAiNotes,
  saveWordFavorites,
  saveWrongCounts,
  sanitizeCustomWords,
  seedWrongCountsFromLegacy,
  type FavoriteAiReplyItem,
  type FavoriteStoryItem,
  type LessonTimeRecord,
  type MistakeItem,
  type MistakeSource,
  type ScopeRank,
  type ScopeRound,
  type WordAiNoteItem
} from '@/utils/storage';
import type { WordFavoriteItem } from '@/utils/examStudio';
import type { StoryStyle } from '@/utils/storyTheater';

type StampedSm2Card = Sm2Card & { lastReviewedAt?: number; recentReviews?: number[] };

export interface AddCustomWordInput {
  word: string;
  meaning: string;
  phonetic?: string;
  pos?: string;
  example?: string;
  note?: string;
  tier?: CustomWordTier;
  source?: CustomWordSource;
  favorite?: boolean;
  mistake?: boolean;
}

export interface AddCustomWordResult {
  status: 'core_hit' | 'updated' | 'created';
  word: WordItem;
  prevSnapshot?: CustomWordItem;
  addedFavorite?: boolean;
  addedMistake?: boolean;
}

const DATA_IMAGE_STRIP_RE = /data:image\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/=]+|data:image\/[^\s"'<>]*/gi;
const cleanCustomText = (value: unknown, maxLen: number): string =>
  typeof value === 'string' ? value.replace(DATA_IMAGE_STRIP_RE, '').trim().slice(0, maxLen) : '';

const normalizeFavoriteText = (text: string): string => text.replace(/\s+/g, ' ').trim();

const RECENT_REVIEWS_LIMIT = 5;
const RECENT_REVIEWS_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

function withReviewStamp(prev: Sm2Card | undefined, next: Sm2Card, now = Date.now()): StampedSm2Card {
  const prevRecent = Array.isArray((prev as StampedSm2Card | undefined)?.recentReviews)
    ? ((prev as StampedSm2Card).recentReviews as number[])
    : [];
  const cutoff = now - RECENT_REVIEWS_WINDOW_MS;
  const recentReviews = [
    ...prevRecent.filter((ts) => typeof ts === 'number' && Number.isFinite(ts) && ts >= cutoff && ts <= now),
    now
  ].slice(-RECENT_REVIEWS_LIMIT);
  return {
    ...next,
    lastReviewedAt: now,
    recentReviews
  };
}

export const useProgressStore = defineStore('progress', {
  state: () => ({
    progress: {} as Record<string, Sm2Card>,
    mistakes: [] as MistakeItem[],
    /** 永久错次账本：移出错题本或重置范围都不会清零 */
    wrongCounts: {} as Record<string, number>,
    /** 按本地 YYYY-MM-DD 聚合的每日学习日志 */
    dailyLog: {} as Record<string, DailyStudyLog>,
    /** 易混词对账本（无向唯一 key `${minId}:${maxId}`） */
    confusables: [] as ConfusablePairRecord[],
    /** 单词收藏本（与错题本完全独立） */
    wordFavorites: {} as Record<string, WordFavoriteItem>,
    /** 用户手动/闭环标记的「已学会」词表（key: 词 ID 字符串，value: 标记毫秒时间戳） */
    knownWords: {} as Record<string, number>,
    /** AI 助记持久化词表（key: 词 ID 字符串） */
    wordAiNotes: {} as Record<string, WordAiNoteItem>,
    /** 收藏的 AI 回复（按 favoritedAt 倒序，保留最新 200 条） */
    favoriteAiReplies: [] as FavoriteAiReplyItem[],
    /** 收藏的小剧场故事（按 favoritedAt 倒序，保留最新 200 条） */
    favoriteStories: [] as FavoriteStoryItem[],
    /** 用户扩展生词库（含 extended 扩展词 / beyond 超纲词，ID >= 100_001，与核心 2192 零污染隔离） */
    customWords: [] as CustomWordItem[],
    /** 每个背诵块的历史最快平均用时（秒/题），key 是 lesson:1 / unit:3 / chunk:2 / epic:1 / astra:1 */
    scopeTimes: {} as Record<string, LessonTimeRecord>,
    /**
     * 被用户手动点过「重置」、需要用整块词从第 1 题重新走一轮的块。
     * key 同上；只做内存标记，study.scopePool 读到即消费（清掉）。
     * 这样学了半截、还没结算出成绩的块也能真正从头重来。
     */
    restartScopes: {} as Record<string, boolean>,
    loaded: false
  }),
  getters: {
    total: () => words.length,
    cards: (state) => Object.values(state.progress),
    mastered(): number { return this.cards.filter((card) => isCoreWordId(card.wordId) && card.status === 'mastered').length; },
    learning(): number { return this.cards.filter((card) => isCoreWordId(card.wordId) && card.status === 'learning').length; },
    dueCards(): Sm2Card[] { return this.cards.filter((card) => isDue(card)); },
    dueCount(): number { return this.dueCards.length; },
    newCount(): number { return words.filter((word) => !this.progress[String(word.id)]).length; },
    customWordsCount(state): number { return state.customWords.length; },
    extendedWords(state): CustomWordItem[] { return state.customWords.filter((item) => item.tier !== 'beyond'); },
    beyondWords(state): CustomWordItem[] { return state.customWords.filter((item) => item.tier === 'beyond'); },
    extendedWordsCount(): number { return this.extendedWords.length; },
    beyondWordsCount(): number { return this.beyondWords.length; },
    customMasteredCount(state): number {
      return state.customWords.filter((item) => state.progress[String(item.id)]?.status === 'mastered').length;
    },
    finishedLessons(): number {
      let count = 0;
      for (const cell of this.lessonBoard) if (cell.done) count += 1;
      return count;
    },
    nextLessonPoint(): { unit: number; lesson: number } {
      const next = this.nextLessonToStudy();
      const unit = Math.ceil(next / 4);
      // 课号一律用全局编号（1–40），不要再折回单元内的 1–4，免得和选择器里的 L5 对不上
      return { unit, lesson: next };
    },
    masteredPercent(): number { return this.total > 0 ? Math.round((this.mastered / this.total) * 100) : 0; },
    /**
     * 某个粒度下的全部格子（课 40 / Unit 10 / Chunk N / Epic 2 / Astra 1）。
     * 统计在 buildBoard 里只遍历一遍词库，主页每次渲染按需调用。
     */
    boardOf(): (mode: ScopeMode) => ScopeCell[] {
      return (mode: ScopeMode) => buildBoard(mode, this.progress, this.scopeTimes);
    },
    /** 这一块是否按整块完整学过一轮（不是「里面的词都学过」） */
    scopeDone(): (key: string) => boolean {
      return (key: string) => !!this.scopeTimes[key];
    },
    /** 主页课程板的 40 格数据（按课模式） */
    lessonBoard(): ScopeCell[] {
      return this.boardOf('lesson');
    },
    /** 所有已完成课程里最快的一课，用于卡片头部一句话总结 */
    bestLessonAvg(): number | null {
      const values = this.lessonBoard.filter((item) => item.done && item.best).map((item) => item.best as number);
      return values.length ? Math.min(...values) : null;
    },
    wrongCountOf(): (wordId: number) => number {
      return (wordId: number) => this.wrongCounts[String(wordId)] || 0;
    },
    wantedWords(): (limit?: number) => WordItem[] {
      return (limit = 30) => {
        const mistakeIds = new Set(this.mistakes.map((item) => item.wordId));
        const pool: WordItem[] = [...(words as WordItem[]), ...this.customWords];
        return getWantedWords(pool, this.wrongCounts, limit, mistakeIds);
      };
    },
    nemesisPool(): WordItem[] {
      return this.wantedWords(30);
    },
    confusablePairs(): ConfusablePairRecord[] {
      return [...this.confusables].sort(
        (a, b) => (b.count - a.count) || (b.lastConfusedAt - a.lastConfusedAt)
      );
    },
    confusableWords(): Array<ConfusablePairRecord & { wordA: WordItem; wordB: WordItem }> {
      void this.customWords.length;
      const result: Array<ConfusablePairRecord & { wordA: WordItem; wordB: WordItem }> = [];
      for (const pair of this.confusablePairs) {
        const wordA = getWordById(pair.wordIdA);
        const wordB = getWordById(pair.wordIdB);
        if (!wordA || !wordB) continue;
        if (!isGenuineConfusable(wordA.word, wordB.word)) continue;
        result.push({ ...pair, wordA, wordB });
      }
      return result;
    },
    favoriteWordIds(state): number[] {
      return Object.entries(state.wordFavorites)
        .filter(([key]) => /^[1-9]\d*$/.test(key))
        .map(([key, item]) => ({ id: Number(key), addedAt: item?.addedAt || 0 }))
        .sort((a, b) => (b.addedAt - a.addedAt) || (b.id - a.id))
        .map((entry) => entry.id);
    },
    favoriteWords(): WordItem[] {
      void this.customWords.length;
      const list: WordItem[] = [];
      for (const id of this.favoriteWordIds) {
        const word = getWordById(id);
        if (word) list.push(word);
      }
      return list;
    },
    isWordFavorite(state): (wordId: number) => boolean {
      return (wordId: number) => {
        if (!Number.isInteger(wordId) || wordId < 1) return false;
        return !!state.wordFavorites[String(wordId)];
      };
    },
    getWordNote(state): (wordId: number) => string {
      return (wordId: number) => {
        if (!Number.isInteger(wordId) || wordId < 1) return '';
        return state.wordFavorites[String(wordId)]?.note || '';
      };
    },
    knownWordIds(state): number[] {
      return Object.entries(state.knownWords)
        .filter(([key]) => /^[1-9]\d*$/.test(key))
        .map(([key, markedAt]) => ({ id: Number(key), markedAt: markedAt || 0 }))
        .sort((a, b) => (b.markedAt - a.markedAt) || (b.id - a.id))
        .map((entry) => entry.id);
    },
    knownWordCount(): number {
      return this.knownWordIds.length;
    },
    coreKnownCount(): number {
      return this.knownWordIds.filter((id) => isCoreWordId(id)).length;
    },
    knownWordsList(): WordItem[] {
      void this.customWords.length;
      const list: WordItem[] = [];
      for (const id of this.knownWordIds) {
        const word = getWordById(id);
        if (word) list.push(word);
      }
      return list;
    },
    isWordKnown(state): (wordId: number) => boolean {
      return (wordId: number) => {
        if (!Number.isInteger(wordId) || wordId < 1) return false;
        return String(wordId) in state.knownWords;
      };
    },
    getWordAiNote(state): (wordId: number) => WordAiNoteItem | null {
      return (wordId: number) => {
        if (!Number.isInteger(wordId) || wordId < 1) return null;
        return state.wordAiNotes[String(wordId)] || null;
      };
    },
    allAiNoteWordIds(state): number[] {
      return Object.entries(state.wordAiNotes)
        .filter(([key]) => /^[1-9]\d*$/.test(key))
        .map(([key, note]) => ({ id: Number(key), updatedAt: note?.updatedAt || 0 }))
        .sort((a, b) => (b.updatedAt - a.updatedAt) || (b.id - a.id))
        .map((entry) => entry.id);
    },
    aiNoteWords(): Array<{ word: WordItem; note: WordAiNoteItem }> {
      void this.customWords.length;
      const list: Array<{ word: WordItem; note: WordAiNoteItem }> = [];
      for (const id of this.allAiNoteWordIds) {
        const word = getWordById(id);
        const note = this.wordAiNotes[String(id)];
        if (word && note) list.push({ word, note });
      }
      return list;
    },
    findFavoriteAiReply(state): (contentOrId: string) => FavoriteAiReplyItem | null {
      return (contentOrId: string) => {
        const raw = typeof contentOrId === 'string' ? contentOrId.trim() : '';
        if (!raw) return null;
        const byId = state.favoriteAiReplies.find((item) => item.id === raw);
        if (byId) return byId;
        const norm = normalizeFavoriteText(raw);
        if (!norm) return null;
        return state.favoriteAiReplies.find((item) => normalizeFavoriteText(item.content) === norm) || null;
      };
    },
    isAiReplyFavorite(): (contentOrId: string) => boolean {
      return (contentOrId: string) => !!this.findFavoriteAiReply(contentOrId);
    },
    isStoryFavorite(state): (storyIdOrContent: string) => boolean {
      return (storyIdOrContent: string) => {
        const raw = typeof storyIdOrContent === 'string' ? storyIdOrContent.trim() : '';
        if (!raw) return false;
        if (state.favoriteStories.some((item) => item.id === raw)) return true;
        const norm = normalizeFavoriteText(raw);
        if (!norm) return false;
        return state.favoriteStories.some((item) => normalizeFavoriteText(item.content) === norm);
      };
    }
  },
  actions: {
    init() {
      this.customWords = getCustomWords();
      syncCustomWordsToLookup(this.customWords);
      this.progress = getProgress();
      this.mistakes = getMistakes();
      this.scopeTimes = getLessonTimes();
      const storedWrongCounts = getWrongCounts();
      this.wrongCounts = Object.keys(storedWrongCounts).length > 0
        ? storedWrongCounts
        : (Object.keys(this.progress).length > 0 || this.mistakes.length > 0
          ? seedWrongCountsFromLegacy(this.progress, this.mistakes)
          : {});
      this.dailyLog = getDailyLog();
      this.confusables = getConfusables();
      this.wordFavorites = getWordFavorites();
      this.knownWords = getKnownWords();
      this.wordAiNotes = getWordAiNotes();
      this.favoriteAiReplies = getFavoriteAiReplies();
      this.favoriteStories = getFavoriteStories();
      this.loaded = true;
    },
    reload() {
      this.init();
    },
    /**
     * 新增或合并扩展生词（严格核心 2192 零污染）：
     * 1. 小写归一命中 2192 核心词 -> 不重复建词，按需同步收藏/错题，返回 status: 'core_hit'
     * 2. 小写归一命中已有扩展词 -> 保留 prevSnapshot 并合并更新后落盘，返回 status: 'updated'
     * 3. 全新词 -> 分配 >= CUSTOM_WORD_ID_START 的唯一 ID，落盘并同步 wordLookup，返回 status: 'created'
     */
    addCustomWord(input: AddCustomWordInput): AddCustomWordResult {
      const cleanWord = cleanCustomText(input?.word, 80).replace(/\s+/g, ' ').trim();
      if (!cleanWord) {
        throw new Error('单词不能为空');
      }
      const cleanMeaning = cleanCustomText(input?.meaning, 400);
      const cleanPhonetic = cleanCustomText(input?.phonetic, 80);
      const cleanPos = cleanCustomText(input?.pos, 40);
      const cleanExample = cleanCustomText(input?.example, 500);
      const cleanNote = cleanCustomText(input?.note, 500);

      const syncSideEffects = (wordId: number): { addedFavorite?: boolean; addedMistake?: boolean } => {
        let addedFavorite = false;
        let addedMistake = false;
        if (input?.favorite === true) {
          const alreadyFav = this.isWordFavorite(wordId);
          this.setWordFavorite(wordId, true, cleanNote || undefined);
          addedFavorite = !alreadyFav;
        }
        if (input?.mistake === true) {
          const alreadyMistake = this.mistakes.some((item) => item.wordId === wordId);
          if (!alreadyMistake) {
            this.recordMistake(wordId, 'study');
            addedMistake = true;
          }
        }
        return {
          ...(addedFavorite ? { addedFavorite: true } : {}),
          ...(addedMistake ? { addedMistake: true } : {})
        };
      };

      // 1. 优先命中 2192 核心词库
      const coreHit = findCoreWordByText(cleanWord);
      if (coreHit) {
        const effects = syncSideEffects(coreHit.id);
        return {
          status: 'core_hit',
          word: coreHit,
          ...effects
        };
      }

      const now = Date.now();
      const lower = cleanWord.toLowerCase();
      const existingIdx = this.customWords.findIndex((item) => item.word.toLowerCase() === lower);

      // 2. 命中已有扩展词：保存快照并合并更新
      if (existingIdx >= 0) {
        const prevSnapshot: CustomWordItem = { ...this.customWords[existingIdx] };
        const mergedMeaning = cleanMeaning || prevSnapshot.meaning;
        const mergedPhonetic = cleanPhonetic || prevSnapshot.phonetic;
        const mergedPos = cleanPos || prevSnapshot.pos;
        const mergedExample = cleanExample || prevSnapshot.example;
        const mergedNote = cleanNote || prevSnapshot.note;
        const mergedTier: CustomWordTier = input?.tier !== undefined
          ? normalizeCustomWordTier(input.tier)
          : prevSnapshot.tier;
        const mergedSource: CustomWordSource = input?.source ?? prevSnapshot.source;

        const updated: CustomWordItem = {
          ...prevSnapshot,
          meaning: mergedMeaning,
          phonetic: mergedPhonetic,
          pos: mergedPos,
          tier: mergedTier,
          ...(mergedExample ? { example: mergedExample } : {}),
          ...(mergedNote ? { note: mergedNote } : {}),
          source: mergedSource,
          updatedAt: now
        };
        const nextList = [...this.customWords];
        nextList[existingIdx] = updated;
        saveCustomWords(nextList);
        this.customWords = getCustomWords();
        syncCustomWordsToLookup(this.customWords);
        const storedUpdated = this.customWords.find((item) => item.id === prevSnapshot.id) ?? updated;
        const effects = syncSideEffects(storedUpdated.id);
        return {
          status: 'updated',
          word: storedUpdated,
          prevSnapshot,
          ...effects
        };
      }

      // 3. 全新扩展生词
      if (!cleanMeaning) {
        throw new Error('释义不能为空');
      }
      const maxId = this.customWords.reduce(
        (max, item) => (item.id > max ? item.id : max),
        CUSTOM_WORD_ID_START - 1
      );
      const nextId = maxId + 1;
      const created: CustomWordItem = {
        id: nextId,
        word: cleanWord,
        phonetic: cleanPhonetic,
        pos: cleanPos,
        meaning: cleanMeaning,
        unit: 0,
        lesson: 0,
        isCustom: true,
        tier: normalizeCustomWordTier(input?.tier),
        ...(cleanExample ? { example: cleanExample } : {}),
        ...(cleanNote ? { note: cleanNote } : {}),
        source: input?.source ?? 'manual',
        createdAt: now,
        updatedAt: now
      };
      saveCustomWords([...this.customWords, created]);
      this.customWords = getCustomWords();
      syncCustomWordsToLookup(this.customWords);
      const storedCreated = this.customWords.find((item) => item.id === nextId) ?? created;
      const effects = syncSideEffects(storedCreated.id);
      return {
        status: 'created',
        word: storedCreated,
        ...effects
      };
    },
    /** 手动切换扩展词分类（扩展词 extended <-> 超纲词 beyond） */
    setCustomWordTier(wordId: number, tier: CustomWordTier): boolean {
      if (!isCustomWordId(wordId)) return false;
      const idx = this.customWords.findIndex((item) => item.id === wordId);
      if (idx < 0) return false;
      const nextTier = normalizeCustomWordTier(tier);
      const nextList = [...this.customWords];
      nextList[idx] = {
        ...nextList[idx],
        tier: nextTier,
        updatedAt: Date.now()
      };
      saveCustomWords(nextList);
      this.customWords = getCustomWords();
      syncCustomWordsToLookup(this.customWords);
      return true;
    },
    /** 恢复扩展词更新前的快照（用于 AI 写工具撤销回执） */
    restoreCustomWordSnapshot(snapshot: CustomWordItem): void {
      const sanitized = sanitizeCustomWords([snapshot]);
      if (!sanitized.length) return;
      const target = sanitized[0];
      const idx = this.customWords.findIndex((item) => item.id === target.id);
      const nextList = [...this.customWords];
      if (idx >= 0) {
        nextList[idx] = target;
      } else {
        nextList.push(target);
      }
      saveCustomWords(nextList);
      this.customWords = getCustomWords();
      syncCustomWordsToLookup(this.customWords);
    },
    /** 删除扩展生词并同步清理其在学习进度/错题/收藏/已学会/AI 助记等账本中的引用 */
    removeCustomWord(wordId: number): boolean {
      if (!isCustomWordId(wordId)) return false;
      const exists = this.customWords.some((item) => item.id === wordId);
      if (!exists) return false;
      const nextCustom = this.customWords.filter((item) => item.id !== wordId);
      saveCustomWords(nextCustom);
      this.customWords = getCustomWords();
      syncCustomWordsToLookup(this.customWords);

      const key = String(wordId);
      if (key in this.progress) {
        const nextProgress = { ...this.progress };
        delete nextProgress[key];
        this.progress = nextProgress;
        saveProgress(nextProgress);
      }
      if (this.mistakes.some((item) => item.wordId === wordId)) {
        this.mistakes = this.mistakes.filter((item) => item.wordId !== wordId);
        saveMistakes(this.mistakes);
      }
      if (key in this.wrongCounts) {
        const nextWrong = { ...this.wrongCounts };
        delete nextWrong[key];
        this.wrongCounts = nextWrong;
        saveWrongCounts(nextWrong);
      }
      if (key in this.wordFavorites) {
        const nextFav = { ...this.wordFavorites };
        delete nextFav[key];
        this.wordFavorites = nextFav;
        saveWordFavorites(nextFav);
      }
      if (key in this.knownWords) {
        const nextKnown = { ...this.knownWords };
        delete nextKnown[key];
        this.knownWords = nextKnown;
        saveKnownWords(nextKnown);
      }
      if (key in this.wordAiNotes) {
        const nextNotes = { ...this.wordAiNotes };
        delete nextNotes[key];
        this.wordAiNotes = nextNotes;
        saveWordAiNotes(nextNotes);
      }
      if (this.confusables.some((item) => item.wordIdA === wordId || item.wordIdB === wordId)) {
        this.confusables = this.confusables.filter((item) => item.wordIdA !== wordId && item.wordIdB !== wordId);
        saveConfusables(this.confusables);
      }
      return true;
    },
    /** 切换单词收藏状态（与 mistakes 完全解耦）。返回切换后是否收藏。 */
    toggleWordFavorite(wordId: number, note?: string): boolean {
      if (!Number.isInteger(wordId) || wordId < 1) return false;
      const key = String(wordId);
      if (this.wordFavorites[key]) {
        const next = { ...this.wordFavorites };
        delete next[key];
        this.wordFavorites = next;
        saveWordFavorites(next);
        return false;
      }
      const cleanNote = typeof note === 'string' ? note.trim().slice(0, 200) : '';
      const entry: WordFavoriteItem = cleanNote
        ? { addedAt: Date.now(), note: cleanNote }
        : { addedAt: Date.now() };
      this.wordFavorites = { ...this.wordFavorites, [key]: entry };
      saveWordFavorites(this.wordFavorites);
      return true;
    },
    setWordFavorite(wordId: number, favorite: boolean, note?: string): void {
      if (!Number.isInteger(wordId) || wordId < 1) return;
      const key = String(wordId);
      if (!favorite) {
        if (!this.wordFavorites[key]) return;
        const next = { ...this.wordFavorites };
        delete next[key];
        this.wordFavorites = next;
        saveWordFavorites(next);
        return;
      }
      const existing = this.wordFavorites[key];
      const addedAt = existing?.addedAt ?? Date.now();
      const nextNote = note !== undefined
        ? note.trim().slice(0, 200)
        : (existing?.note || '');
      const entry: WordFavoriteItem = nextNote ? { addedAt, note: nextNote } : { addedAt };
      this.wordFavorites = { ...this.wordFavorites, [key]: entry };
      saveWordFavorites(this.wordFavorites);
    },
    setWordNote(wordId: number, note: string): void {
      if (!Number.isInteger(wordId) || wordId < 1) return;
      const key = String(wordId);
      const cleanNote = typeof note === 'string' ? note.trim().slice(0, 200) : '';
      const existing = this.wordFavorites[key];
      const addedAt = existing?.addedAt ?? Date.now();
      const entry: WordFavoriteItem = cleanNote ? { addedAt, note: cleanNote } : { addedAt };
      this.wordFavorites = { ...this.wordFavorites, [key]: entry };
      saveWordFavorites(this.wordFavorites);
    },
    markWordKnown(wordId: number): void {
      if (!Number.isInteger(wordId) || wordId < 1) return;
      const key = String(wordId);
      if (key in this.knownWords) return;
      this.knownWords = { ...this.knownWords, [key]: Date.now() };
      saveKnownWords(this.knownWords);
    },
    /** 移出已学会词表。若原本在已学会中则返回 true，否则返回 false。 */
    unmarkWordKnown(wordId: number): boolean {
      if (!Number.isInteger(wordId) || wordId < 1) return false;
      const key = String(wordId);
      if (!(key in this.knownWords)) return false;
      const next = { ...this.knownWords };
      delete next[key];
      this.knownWords = next;
      saveKnownWords(next);
      return true;
    },
    /** 切换已学会状态，返回切换后的已学会状态。 */
    toggleWordKnown(wordId: number): boolean {
      if (!Number.isInteger(wordId) || wordId < 1) return false;
      if (String(wordId) in this.knownWords) {
        this.unmarkWordKnown(wordId);
        return false;
      }
      this.markWordKnown(wordId);
      return true;
    },
    saveWordAiNote(wordId: number, content: string, source: 'cloud' | 'local'): void {
      if (!Number.isInteger(wordId) || wordId < 1) return;
      const clean = typeof content === 'string' ? content.trim().slice(0, 4000) : '';
      if (!clean) return;
      const key = String(wordId);
      const safeSource: 'cloud' | 'local' = source === 'cloud' ? 'cloud' : 'local';
      this.wordAiNotes = {
        ...this.wordAiNotes,
        [key]: { content: clean, updatedAt: Date.now(), source: safeSource }
      };
      saveWordAiNotes(this.wordAiNotes);
    },
    deleteWordAiNote(wordId: number): void {
      if (!Number.isInteger(wordId) || wordId < 1) return;
      const key = String(wordId);
      if (!(key in this.wordAiNotes)) return;
      const next = { ...this.wordAiNotes };
      delete next[key];
      this.wordAiNotes = next;
      saveWordAiNotes(next);
    },
    /** 切换 AI 回复收藏状态；已收藏则取消，未收藏则新增并落盘。返回切换后是否已收藏。 */
    toggleFavoriteAiReply(input: {
      id?: string;
      content: string;
      createdAt?: number;
      contextLabel?: string;
      model?: string;
      source?: 'panel' | 'orb';
    }): boolean {
      const content = typeof input?.content === 'string' ? input.content.trim() : '';
      if (!content) return false;
      const rawId = typeof input.id === 'string' ? input.id.trim() : '';
      const norm = normalizeFavoriteText(content);
      const existing = this.favoriteAiReplies.find(
        (item) => (rawId && item.id === rawId) || normalizeFavoriteText(item.content) === norm
      );
      if (existing) {
        const next = this.favoriteAiReplies.filter((item) => item.id !== existing.id);
        saveFavoriteAiReplies(next);
        this.favoriteAiReplies = getFavoriteAiReplies();
        return false;
      }
      const now = Date.now();
      const createdAt = typeof input.createdAt === 'number' && Number.isFinite(input.createdAt) && input.createdAt >= 0
        ? Math.floor(input.createdAt)
        : now;
      const id = rawId || `ai_fav_${now}_${Math.random().toString(36).slice(2, 8)}`;
      const contextLabel = typeof input.contextLabel === 'string' ? input.contextLabel.trim() : '';
      const model = typeof input.model === 'string' ? input.model.trim() : '';
      const source: 'panel' | 'orb' | undefined = input.source === 'panel' || input.source === 'orb'
        ? input.source
        : undefined;
      const entry: FavoriteAiReplyItem = {
        id,
        content,
        createdAt,
        favoritedAt: now,
        ...(contextLabel ? { contextLabel } : {}),
        ...(model ? { model } : {}),
        ...(source ? { source } : {})
      };
      saveFavoriteAiReplies([entry, ...this.favoriteAiReplies]);
      this.favoriteAiReplies = getFavoriteAiReplies();
      return true;
    },
    removeFavoriteAiReply(id: string): void {
      const target = typeof id === 'string' ? id.trim() : '';
      if (!target) return;
      const next = this.favoriteAiReplies.filter((item) => item.id !== target);
      if (next.length === this.favoriteAiReplies.length) return;
      saveFavoriteAiReplies(next);
      this.favoriteAiReplies = getFavoriteAiReplies();
    },
    /** 切换小剧场故事收藏状态；已收藏则取消，未收藏则新增并落盘。返回切换后是否已收藏。 */
    toggleFavoriteStory(story: {
      id: string;
      createdAt: number;
      style: StoryStyle;
      wordIds: number[];
      words: string[];
      content: string;
      loreCardIds?: string[];
      loreNames?: string[];
    }): boolean {
      const id = typeof story?.id === 'string' ? story.id.trim() : '';
      const content = typeof story?.content === 'string' ? story.content.trim() : '';
      if (!id || !content) return false;
      const norm = normalizeFavoriteText(content);
      const existing = this.favoriteStories.find(
        (item) => item.id === id || normalizeFavoriteText(item.content) === norm
      );
      if (existing) {
        const next = this.favoriteStories.filter((item) => item.id !== existing.id);
        saveFavoriteStories(next);
        this.favoriteStories = getFavoriteStories();
        return false;
      }
      const loreCardIds = Array.isArray(story.loreCardIds) ? [...story.loreCardIds] : [];
      const loreNames = Array.isArray(story.loreNames) ? [...story.loreNames] : [];
      const entry: FavoriteStoryItem = {
        id,
        createdAt: story.createdAt,
        style: story.style,
        wordIds: Array.isArray(story.wordIds) ? [...story.wordIds] : [],
        words: Array.isArray(story.words) ? [...story.words] : [],
        content,
        favoritedAt: Date.now(),
        ...(loreCardIds.length ? { loreCardIds } : {}),
        ...(loreNames.length ? { loreNames } : {})
      };
      saveFavoriteStories([entry, ...this.favoriteStories]);
      this.favoriteStories = getFavoriteStories();
      return true;
    },
    removeFavoriteStory(id: string): void {
      const target = typeof id === 'string' ? id.trim() : '';
      if (!target) return;
      const next = this.favoriteStories.filter((item) => item.id !== target);
      if (next.length === this.favoriteStories.length) return;
      saveFavoriteStories(next);
      this.favoriteStories = getFavoriteStories();
    },
    gradeWord(wordId: number, grade: Grade): Sm2Card {
      const key = String(wordId);
      const current = this.progress[key] || createCard(wordId);
      const now = Date.now();
      const next = withReviewStamp(this.progress[key], reviewByGrade(current, grade, now), now);
      this.progress = { ...this.progress, [key]: next };
      saveProgress(this.progress);
      if (grade === 'forgot') this.recordMistake(wordId, 'study');
      if (grade === 'known') this.removeMistake(wordId);
      return next;
    },
    recordMistake(wordId: number, source: MistakeSource): boolean {
      const existing = this.mistakes.find((item) => item.wordId === wordId);
      if (existing) {
        existing.wrongCount += 1;
        existing.lastWrongAt = Date.now();
        if (!existing.sources.includes(source)) existing.sources.push(source);
        this.mistakes = [...this.mistakes];
      } else {
        this.mistakes = [...this.mistakes, { wordId, wrongCount: 1, lastWrongAt: Date.now(), sources: [source] }];
      }
      saveMistakes(this.mistakes);
      const key = String(wordId);
      this.wrongCounts = {
        ...this.wrongCounts,
        [key]: (this.wrongCounts[key] || 0) + 1
      };
      saveWrongCounts(this.wrongCounts);
      return this.unmarkWordKnown(wordId);
    },
    removeMistake(wordId: number) {
      this.mistakes = this.mistakes.filter((item) => item.wordId !== wordId);
      saveMistakes(this.mistakes);
    },
    recordDailyAnswer(payload: {
      correct: boolean;
      isNemesisCleared?: boolean;
      combo?: number;
      wordId?: number;
      date?: Date | number;
    }) {
      const key = localDateKey(payload.date);
      const prev = this.dailyLog[key] || { studied: 0, correct: 0, wrong: 0, nemesisCleared: 0 };
      const studied = prev.studied + 1;
      const next: DailyStudyLog = {
        studied,
        correct: prev.correct + (payload.correct ? 1 : 0),
        wrong: prev.wrong + (payload.correct ? 0 : 1),
        nemesisCleared: prev.nemesisCleared + (payload.correct && payload.isNemesisCleared ? 1 : 0)
      };
      const prevMaxCombo = prev.maxCombo || 0;
      const candidateCombo = typeof payload.combo === 'number' && Number.isFinite(payload.combo) && payload.combo > 0
        ? Math.floor(payload.combo)
        : 0;
      const maxCombo = Math.min(Math.max(prevMaxCombo, candidateCombo), next.correct);
      if (maxCombo > 0) next.maxCombo = maxCombo;

      const hasPrevWrongWords = !!prev.wrongWords && Object.keys(prev.wrongWords).length > 0;
      if (!payload.correct && typeof payload.wordId === 'number' && Number.isInteger(payload.wordId) && payload.wordId >= 1) {
        const wrongWords = { ...(prev.wrongWords || {}) };
        const wk = String(payload.wordId);
        wrongWords[wk] = (wrongWords[wk] || 0) + 1;
        next.wrongWords = wrongWords;
      } else if (hasPrevWrongWords) {
        next.wrongWords = { ...prev.wrongWords };
      }

      this.dailyLog = { ...this.dailyLog, [key]: next };
      saveDailyLog(this.dailyLog);
    },
    /** 答对后又点「我蒙的」：把当天该题从 correct 改判为 wrong，不重复累加 studied。 */
    adjustDailyGuess(payload: { wasNemesisCleared?: boolean; wordId?: number; date?: Date | number } = {}) {
      const key = localDateKey(payload.date);
      const prev = this.dailyLog[key] || { studied: 0, correct: 0, wrong: 0, nemesisCleared: 0 };
      const correct = Math.max(0, prev.correct - 1);
      const next: DailyStudyLog = {
        studied: prev.studied,
        correct,
        wrong: Math.min(prev.wrong + 1, Math.max(0, prev.studied - correct)),
        nemesisCleared: Math.max(0, prev.nemesisCleared - (payload.wasNemesisCleared ? 1 : 0))
      };
      const maxCombo = Math.min(prev.maxCombo || 0, next.correct);
      if (maxCombo > 0) {
        next.maxCombo = maxCombo;
      }
      const hasPrevWrongWords = !!prev.wrongWords && Object.keys(prev.wrongWords).length > 0;
      if (typeof payload.wordId === 'number' && Number.isInteger(payload.wordId) && payload.wordId >= 1) {
        const wrongWords = { ...(prev.wrongWords || {}) };
        const wk = String(payload.wordId);
        wrongWords[wk] = (wrongWords[wk] || 0) + 1;
        next.wrongWords = wrongWords;
      } else if (hasPrevWrongWords) {
        next.wrongWords = { ...prev.wrongWords };
      }
      this.dailyLog = { ...this.dailyLog, [key]: next };
      saveDailyLog(this.dailyLog);
    },
    recordConfusion(targetWordId: number, pickedWordId: number): ConfusablePairRecord | null {
      if (
        !Number.isInteger(targetWordId) || targetWordId < 1 ||
        !Number.isInteger(pickedWordId) || pickedWordId < 1 ||
        targetWordId === pickedWordId
      ) {
        return null;
      }
      const wordA = getWordById(targetWordId);
      const wordB = getWordById(pickedWordId);
      if (!wordA || !wordB || !isGenuineConfusable(wordA.word, wordB.word)) {
        return null;
      }
      this.confusables = recordConfusablePair(this.confusables, targetWordId, pickedWordId, true);
      saveConfusables(this.confusables);
      const key = confusablePairKey(targetWordId, pickedWordId);
      return this.confusables.find((item) => item.key === key) || null;
    },
    removeConfusablePair(key: string) {
      this.confusables = this.confusables.filter((item) => item.key !== key);
      saveConfusables(this.confusables);
    },
    guessWord(wordId: number): Sm2Card {
      const key = String(wordId);
      const current = this.progress[key] || createCard(wordId);
      const now = Date.now();
      const next = withReviewStamp(this.progress[key], {
        ...current,
        interval: 1,
        repetitions: 0,
        dueDate: addLocalDays(now, 1),
        status: 'learning',
        lapses: current.lapses + 1,
        lastQuality: 0
      }, now);
      this.progress = { ...this.progress, [key]: next };
      saveProgress(this.progress);
      this.recordMistake(wordId, 'study');
      return next;
    },
    /**
     * 记录一个背诵块的成绩。
     * avg 只有在比历史最快还快时才覆盖；round 则每次完整走完都刷新，
     * 用来在「再次打开已学完的课」时还原同一张结算卡。
     * key 带模式前缀，所以课 / Unit / Chunk / Epic / Astra 的成绩天然互不干扰。
     * @returns 是否刷新了最快记录
     */
    recordScopeTime(key: string, avg: number, words: number, round?: ScopeRound, rank?: ScopeRank): boolean {
      if (!Number.isFinite(avg) || avg <= 0) return false;
      const prev = this.scopeTimes[key];
      const faster = !prev || prev.avg > avg;
      const bestAvg = prev && !faster ? prev.avg : Math.round(avg * 100) / 100;
      const bestAt = prev && !faster ? prev.at : Date.now();
      this.scopeTimes = {
        ...this.scopeTimes,
        [key]: {
          avg: bestAvg,
          words,
          at: bestAt,
          // 明细永远取最近一次：结算页展示的是"这轮打成什么样"，不是历史最快
          ...(round ? { round } : prev?.round ? { round: prev.round } : {}),
          // 称号跟最近一次完整走完的那轮绑定，首页小圆点读的就是它
          ...(rank ? { rank } : prev?.rank ? { rank: prev.rank } : {})
        }
      };
      saveLessonTimes(this.scopeTimes);
      return faster;
    },
    /**
     * 重置一个块：清掉它自己的成绩，并把它包含的词的「已学」标记也清掉，
     * 让这块真正回到 0/N——那几个词会重新变成「没学过」，能再学一遍。
     *
     * 关键区分两类数据，别混为一谈：
     * - progress[wordId]：某个词学没学过（掌握卡片）。它决定首页「3/310」里的 3。
     *   重置必须删掉本块词的这一项，否则那几个词还挂着「已学」，外面还是 3/310，
     *   用户会觉得「重置没用、词找不回来」。删了它们才会回到 0/310、重新可学。
     * - scopeTimes[key]：某个块结算出来的成绩（用时/称号）。按 key 分开存，
     *   删 unit:1 不会动 lesson:1~4 的成绩，所以「重置一个 Unit 不清掉里面 Lesson
     *   的分数」这个约束依然成立。
     *
     * 只删本块 wordIds 的 progress，不动别的词、别的块成绩、错题本。
     *
     * @returns 这块是否确实有「学过或拿过分」的记录可重置
     */
    resetScope(key: string, wordIds?: number[]): boolean {
      // 这块有没有东西可重置：拿过分，或者里面至少有一个词学过
      const hadScore = !!this.scopeTimes[key];
      const hadProgress = !!wordIds?.some((id) => !!this.progress[String(id)]);
      if (!hadScore && !hadProgress) return false;

      if (hadScore) {
        const scopeTimes = { ...this.scopeTimes };
        delete scopeTimes[key];
        this.scopeTimes = scopeTimes;
        saveLessonTimes(scopeTimes);
      }
      // 把本块词打回「未学」：这才是用户理解的「重置」——计数归零、词能重新学。
      // 只删传进来的这批词，绝不动块外的词；其他粒度的成绩本来就不在这里，天然不受影响。
      if (hadProgress && wordIds?.length) {
        const progress = { ...this.progress };
        for (const id of wordIds) delete progress[String(id)];
        this.progress = progress;
        saveProgress(progress);
      }
      // 打上整块重来标记：下一轮 buildQueue 会用它把整块词排进队列
      this.restartScopes = { ...this.restartScopes, [key]: true };
      return true;
    },
    /** scopePool 读到重置标记时取走它，保证只重来一轮、不会次次从头 */
    consumeRestartScope(key: string): boolean {
      if (!this.restartScopes[key]) return false;
      const restarts = { ...this.restartScopes };
      delete restarts[key];
      this.restartScopes = restarts;
      return true;
    },
    /** 兼容旧调用：按课重置 */
    resetLesson(lesson: number): boolean {
      const ids = words.filter((word) => word.lesson === lesson).map((word) => word.id);
      return this.resetScope(scopeKey('lesson', lesson), ids);
    },
    dueWords() {
      void this.customWords.length;
      const seen = new Set<number>();
      const list: WordItem[] = [];
      for (const card of this.dueCards) {
        if (seen.has(card.wordId)) continue;
        const word = getWordById(card.wordId);
        if (word) {
          seen.add(card.wordId);
          list.push(word);
        }
      }
      return list.sort((a, b) => a.id - b.id);
    },
    newWords(lesson: number) {
      return words.filter((word) => word.lesson === lesson && !this.progress[String(word.id)]);
    },
    lessonsOfUnit(unit: number): number[] {
      return [0, 1, 2, 3].map((offset) => (unit - 1) * 4 + offset + 1);
    },
    lessonStatus(lesson: number) {
      const pool = words.filter((word) => word.lesson === lesson);
      const left = pool.filter((word) => !this.progress[String(word.id)]).length;
      return { total: pool.length, left };
    },
    nextLessonToStudy(): number {
      // 先补还没学过的词；词都学完了，就找还没按整课走过一轮的课
      for (let lesson = 1; lesson <= 40; lesson += 1) {
        if (this.lessonStatus(lesson).left > 0) return lesson;
      }
      for (let lesson = 1; lesson <= 40; lesson += 1) {
        if (!this.scopeTimes[`lesson:${lesson}`]) return lesson;
      }
      return 1;
    },
    mistakeWords() {
      void this.customWords.length;
      const seen = new Set<number>();
      const list: WordItem[] = [];
      for (const item of this.mistakes) {
        if (seen.has(item.wordId)) continue;
        const word = getWordById(item.wordId);
        if (word) {
          seen.add(item.wordId);
          list.push(word);
        }
      }
      return list.sort((a, b) => a.id - b.id);
    }
  }
});
