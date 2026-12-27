import { defineStore } from 'pinia';
import {
  DEFAULT_EXAM_CUSTOM_CONFIG,
  normalizeExamCustomConfig,
  sanitizeExamArchive,
  sanitizeExamPresets,
  sanitizeLoreCards,
  type ExamCustomConfig,
  type ExamPreset,
  type LoreCard,
  type ReadingPassageRecord,
  type ReadingQuestion
} from '@/utils/examStudio';
import { gradeReadingPassage, type PassageGradeResult } from '@/utils/examPlugins/readingPartA';
import {
  getExamArchive,
  getExamPresets,
  getLoreCards,
  saveExamArchive,
  saveExamPresets,
  saveLoreCards
} from '@/utils/storage';

function evidenceTextOf(passage: ReadingPassageRecord, question: ReadingQuestion): string {
  const fromPara = passage.paragraphs[question.evidenceParagraph];
  if (typeof fromPara === 'string' && fromPara.trim()) {
    return fromPara.trim();
  }
  return question.evidenceSentence || '';
}

export const useExamStore = defineStore('exam', {
  state: () => ({
    archive: [] as ReadingPassageRecord[],
    loreCards: [] as LoreCard[],
    presets: [] as ExamPreset[],
    lastCustomConfig: { ...DEFAULT_EXAM_CUSTOM_CONFIG } as ExamCustomConfig,
    activePassageId: '',
    loaded: false
  }),
  getters: {
    activePassage(state): ReadingPassageRecord | null {
      if (!state.activePassageId) return state.archive[0] ?? null;
      return state.archive.find((item) => item.id === state.activePassageId) ?? state.archive[0] ?? null;
    },
    favoritePassages(state): ReadingPassageRecord[] {
      return state.archive.filter((item) => item.favorite);
    },
    favoriteQuestions(
      state
    ): Array<{
      passageId: string;
      passageTitle: string;
      question: ReadingQuestion;
      evidenceParagraphText: string;
    }> {
      const list: Array<{
        passageId: string;
        passageTitle: string;
        question: ReadingQuestion;
        evidenceParagraphText: string;
      }> = [];
      for (const passage of state.archive) {
        if (!passage.favoriteQuestionIds.length) continue;
        const favSet = new Set(passage.favoriteQuestionIds);
        for (const question of passage.questions) {
          if (!favSet.has(question.id)) continue;
          list.push({
            passageId: passage.id,
            passageTitle: passage.title,
            question,
            evidenceParagraphText: evidenceTextOf(passage, question)
          });
        }
      }
      return list;
    },
    wrongQuestions(
      state
    ): Array<{
      passageId: string;
      passageTitle: string;
      question: ReadingQuestion;
      userAnswer: number | null;
      evidenceParagraphText: string;
    }> {
      const list: Array<{
        passageId: string;
        passageTitle: string;
        question: ReadingQuestion;
        userAnswer: number | null;
        evidenceParagraphText: string;
      }> = [];
      for (const passage of state.archive) {
        if (!passage.wrongQuestionIds.length) continue;
        const wrongSet = new Set(passage.wrongQuestionIds);
        for (let i = 0; i < passage.questions.length; i += 1) {
          const question = passage.questions[i];
          if (!wrongSet.has(question.id)) continue;
          const userAnswer = passage.userAnswers[i];
          list.push({
            passageId: passage.id,
            passageTitle: passage.title,
            question,
            userAnswer: typeof userAnswer === 'number' ? userAnswer : null,
            evidenceParagraphText: evidenceTextOf(passage, question)
          });
        }
      }
      return list;
    },
    totalSubmittedCount(state): number {
      let count = 0;
      for (const item of state.archive) {
        if (item.submitted) count += 1;
      }
      return count;
    },
    averageScore(state): number {
      const submitted = state.archive.filter((item) => item.submitted);
      if (!submitted.length) return 0;
      const sum = submitted.reduce((acc, item) => acc + (Number(item.score) || 0), 0);
      return Math.round((sum / submitted.length) * 10) / 10;
    },
    loreCardCount(state): number {
      return state.loreCards.length;
    }
  },
  actions: {
    init() {
      this.archive = getExamArchive();
      this.loreCards = getLoreCards();
      this.presets = getExamPresets();
      const latestWithConfig = this.archive.find((item) => item.customConfig);
      if (latestWithConfig?.customConfig) {
        this.lastCustomConfig = normalizeExamCustomConfig(latestWithConfig.customConfig);
      } else if (this.presets[0]?.config) {
        this.lastCustomConfig = normalizeExamCustomConfig(this.presets[0].config);
      } else {
        this.lastCustomConfig = { ...DEFAULT_EXAM_CUSTOM_CONFIG };
      }
      if (!this.archive.some((item) => item.id === this.activePassageId)) {
        this.activePassageId = this.archive[0]?.id ?? '';
      }
      this.loaded = true;
    },
    reload() {
      this.init();
    },
    _saveArchive(next: ReadingPassageRecord[]) {
      const cleaned = sanitizeExamArchive(next);
      this.archive = cleaned;
      saveExamArchive(cleaned);
      if (this.activePassageId && !cleaned.some((item) => item.id === this.activePassageId)) {
        this.activePassageId = cleaned[0]?.id ?? '';
      }
    },
    _updatePassage(
      passageId: string,
      updater: (passage: ReadingPassageRecord) => ReadingPassageRecord
    ): ReadingPassageRecord | null {
      const idx = this.archive.findIndex((item) => item.id === passageId);
      if (idx === -1) return null;
      const updated = updater(this.archive[idx]);
      const next = [...this.archive];
      next[idx] = updated;
      this._saveArchive(next);
      return this.archive.find((item) => item.id === passageId) ?? updated;
    },
    addPassage(record: ReadingPassageRecord) {
      const next = sanitizeExamArchive([record, ...this.archive]);
      this.archive = next;
      saveExamArchive(next);
      this.activePassageId = record.id;
      if (record.customConfig) {
        this.lastCustomConfig = normalizeExamCustomConfig(record.customConfig);
      }
    },
    setActivePassage(id: string) {
      this.activePassageId = id;
    },
    setAnswer(passageId: string, questionIndex: number, optionIndex: number | null) {
      this._updatePassage(passageId, (passage) => {
        if (questionIndex < 0 || questionIndex >= passage.questions.length) return passage;
        const userAnswers = [...passage.userAnswers];
        while (userAnswers.length < passage.questions.length) userAnswers.push(null);
        userAnswers[questionIndex] =
          optionIndex !== null && Number.isInteger(optionIndex) && optionIndex >= 0 && optionIndex <= 3
            ? optionIndex
            : null;
        return { ...passage, userAnswers };
      });
    },
    submitPassage(passageId: string): PassageGradeResult | null {
      const target = this.archive.find((item) => item.id === passageId);
      if (!target) return null;
      const result = gradeReadingPassage(target, target.userAnswers);
      this._updatePassage(passageId, (passage) => ({
        ...passage,
        submitted: true,
        submittedAt: Date.now(),
        score: result.score,
        wrongQuestionIds: [...result.wrongQuestionIds]
      }));
      return result;
    },
    retryWrongQuestions(passageId: string, answers: Record<string, number>) {
      this._updatePassage(passageId, (passage) => {
        const nextWrong = new Set(passage.wrongQuestionIds);
        const nextAnswers = [...passage.userAnswers];
        while (nextAnswers.length < passage.questions.length) nextAnswers.push(null);
        for (let i = 0; i < passage.questions.length; i += 1) {
          const q = passage.questions[i];
          if (!(q.id in answers)) continue;
          const picked = answers[q.id];
          if (!Number.isInteger(picked) || picked < 0 || picked > 3) continue;
          nextAnswers[i] = picked;
          if (picked === q.answer) {
            nextWrong.delete(q.id);
          } else {
            nextWrong.add(q.id);
          }
        }
        return {
          ...passage,
          userAnswers: nextAnswers,
          wrongQuestionIds: [...nextWrong]
        };
      });
    },
    removeWrongQuestion(passageId: string, questionId: string) {
      this._updatePassage(passageId, (passage) => ({
        ...passage,
        wrongQuestionIds: passage.wrongQuestionIds.filter((id) => id !== questionId)
      }));
    },
    togglePassageFavorite(passageId: string): boolean {
      const target = this.archive.find((item) => item.id === passageId);
      if (!target) return false;
      const nextFav = !target.favorite;
      this.setPassageFavorite(passageId, nextFav);
      return nextFav;
    },
    setPassageFavorite(passageId: string, favorite: boolean) {
      this._updatePassage(passageId, (passage) => ({
        ...passage,
        favorite: favorite === true
      }));
    },
    toggleQuestionFavorite(passageId: string, questionId: string): boolean {
      const target = this.archive.find((item) => item.id === passageId);
      if (!target) return false;
      if (!target.questions.some((q) => q.id === questionId)) return false;
      const nextFav = !target.favoriteQuestionIds.includes(questionId);
      this.setQuestionFavorite(passageId, questionId, nextFav);
      return nextFav;
    },
    setQuestionFavorite(passageId: string, questionId: string, favorite: boolean) {
      this._updatePassage(passageId, (passage) => {
        if (!passage.questions.some((q) => q.id === questionId)) return passage;
        const set = new Set(passage.favoriteQuestionIds);
        if (favorite) set.add(questionId);
        else set.delete(questionId);
        return { ...passage, favoriteQuestionIds: [...set] };
      });
    },
    deletePassage(passageId: string) {
      this._saveArchive(this.archive.filter((item) => item.id !== passageId));
    },
    upsertLoreCard(input: {
      id?: string;
      keyword: string;
      summary: string;
      source?: 'web' | 'manual';
    }): LoreCard | null {
      const keyword = input.keyword.replace(/\s+/g, ' ').trim().slice(0, 80);
      const summary = input.summary.replace(/\s+/g, ' ').trim().slice(0, 400);
      if (!keyword || !summary) return null;
      const existing = this.loreCards.find(
        (card) =>
          (input.id && card.id === input.id)
          || card.keyword.toLowerCase() === keyword.toLowerCase()
      );
      const record: LoreCard = {
        id: existing?.id || input.id?.trim() || `lore_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        keyword,
        summary,
        source: input.source ?? existing?.source ?? 'manual',
        updatedAt: Date.now()
      };
      const others = this.loreCards.filter((card) => card.id !== record.id);
      const cleaned = sanitizeLoreCards([record, ...others]);
      this.loreCards = cleaned;
      saveLoreCards(cleaned);
      return cleaned.find((card) => card.keyword.toLowerCase() === keyword.toLowerCase()) ?? record;
    },
    deleteLoreCard(id: string) {
      const next = this.loreCards.filter((card) => card.id !== id);
      this.loreCards = next;
      saveLoreCards(next);
    },
    savePreset(name: string, config: ExamCustomConfig, id?: string): ExamPreset | null {
      const cleanName = name.replace(/\s+/g, ' ').trim().slice(0, 60);
      if (!cleanName) return null;
      const presetId = id?.trim() || `preset_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const record: ExamPreset = {
        id: presetId,
        name: cleanName,
        config: normalizeExamCustomConfig(config),
        updatedAt: Date.now()
      };
      const others = this.presets.filter((item) => item.id !== presetId);
      const cleaned = sanitizeExamPresets([record, ...others]);
      this.presets = cleaned;
      saveExamPresets(cleaned);
      return cleaned.find((item) => item.id === presetId) ?? record;
    },
    deletePreset(id: string) {
      const next = this.presets.filter((item) => item.id !== id);
      this.presets = next;
      saveExamPresets(next);
    },
    setLastCustomConfig(config: ExamCustomConfig) {
      this.lastCustomConfig = normalizeExamCustomConfig(config);
    }
  }
});
