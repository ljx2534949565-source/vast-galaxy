import { getRareMeaning } from '@/data/rareMeanings';
import { useAiContextStore } from '@/stores/aiContext';
import { useExamStore } from '@/stores/exam';
import { useLabStore } from '@/stores/lab';
import { useProgressStore } from '@/stores/progress';
import { useSettingsStore } from '@/stores/settings';
import type { AiToolRuntime } from '@/utils/aiAgentTools';
import { lookupCoreWord } from '@/utils/examPlugins/readingPartA';
import { localDateKey } from '@/utils/heatmap';
import type { CustomWordItem } from '@/utils/quiz';
import { searchWebGeneral } from '@/utils/webSearch';
import {
  customWordTierLabel,
  findAnyWordByText,
  findCoreWordByText,
  findCustomWordByText,
  formatWordLocation,
  isCustomWord
} from '@/utils/wordLookup';
import type { AiRuntimeSource } from './types';

export function buildToolRuntime(
  onSources?: (items: AiRuntimeSource[]) => void,
  options?: { hasImages?: boolean }
): AiToolRuntime {
  const progress = useProgressStore();
  const exam = useExamStore();
  const lab = useLabStore();
  const settings = useSettingsStore();
  const aiContext = useAiContextStore();

  return {
    getStudySummary: () => {
      if (!progress.loaded) progress.init();
      if (!exam.loaded) exam.init();
      const todayKey = localDateKey();
      const todayLog = progress.dailyLog[todayKey];
      const wanted = progress.wantedWords(8).map((w) => ({
        word: w.word,
        meaning: w.meaning,
        wrongCount: progress.wrongCountOf(w.id)
      }));
      return {
        totalWords: progress.total,
        mastered: progress.mastered,
        learning: progress.learning,
        dueCount: progress.dueCount,
        mistakeCount: progress.mistakes.length,
        customWordsCount: progress.customWordsCount,
        extendedWordsCount: progress.extendedWordsCount,
        beyondWordsCount: progress.beyondWordsCount,
        todayStudied: todayLog?.studied ?? 0,
        todayCorrect: todayLog?.correct ?? 0,
        topWeakWords: wanted,
        examArchiveCount: exam.archive.length,
        examWrongCount: exam.wrongQuestions.length
      };
    },
    getCurrentContext: () => {
      if (settings.aiFeatures.aiCurrentContext === false) {
        return { disabled: true, note: '用户已关闭当前上下文读取开关。' };
      }
      return {
        context: aiContext.current,
        summary: aiContext.formatContextSummary()
      };
    },
    lookupWordLocation: ({ word }) => {
      if (!progress.loaded) progress.init();
      const hit = findAnyWordByText(word) ?? lookupCoreWord(word);
      const rare = getRareMeaning(word);
      if (!hit) {
        return { found: false, word, message: '未在核心 2192 词库及扩展生词库中找到该词。', rare };
      }
      const custom = isCustomWord(hit);
      const location = formatWordLocation(hit);
      return {
        found: true,
        wordId: hit.id,
        word: hit.word,
        phonetic: hit.phonetic,
        pos: hit.pos,
        meaning: hit.meaning,
        unit: hit.unit,
        lesson: hit.lesson ?? null,
        isCustom: custom,
        ...(custom ? { tier: hit.tier ?? 'extended', tierLabel: customWordTierLabel(hit.tier) } : {}),
        location,
        wrongCount: progress.wrongCountOf(hit.id),
        favorite: progress.isWordFavorite(hit.id),
        note: progress.getWordNote(hit.id) || '',
        rare
      };
    },
    getExamMistakes: ({ limit = 5 }) => {
      if (!exam.loaded) exam.init();
      const cap = Math.max(1, Math.min(15, Math.floor(limit)));
      return exam.wrongQuestions.slice(0, cap);
    },
    webSearch: async ({ query }) => {
      const res = await searchWebGeneral(query, {
        networkEnabled: lab.ai.network === true,
        webSearchEnabled: settings.webSearchEnabled === true,
        provider: settings.webSearchProvider,
        apiKey: settings.webSearchKey,
        endpoint: settings.webSearchEndpoint
      });
      if (res.ok && res.snippets.length > 0 && onSources) {
        onSources(res.snippets.map((item) => ({
          title: item.title,
          ...(item.url ? { url: item.url } : {}),
          ...(item.snippet ? { snippet: item.snippet } : {})
        })));
      }
      return res;
    },
    favoriteWord: ({ word, note }) => {
      if (!progress.loaded) progress.init();
      const hit = findAnyWordByText(word) ?? lookupCoreWord(word);
      if (!hit) {
        throw new Error(`未在核心词库或扩展生词库中找到单词「${word}」`);
      }
      const prevFav = progress.isWordFavorite(hit.id);
      const prevNote = progress.getWordNote(hit.id) || '';
      progress.setWordFavorite(hit.id, true, note || prevNote || undefined);
      const custom = isCustomWord(hit);
      const kindLabel = custom ? customWordTierLabel(hit.tier) : '核心词';
      return {
        summary: `已收藏${kindLabel}「${hit.word}」${note ? `（笔记：${note}）` : ''}。`,
        data: {
          wordId: hit.id,
          word: hit.word,
          unit: hit.unit,
          lesson: hit.lesson,
          location: formatWordLocation(hit),
          isCustom: custom
        },
        undoLabel: `撤销收藏「${hit.word}」`,
        undoPayload: {
          action: 'unfavorite_word',
          wordId: hit.id,
          word: hit.word,
          prevFav,
          prevNote
        }
      };
    },
    addWordMistake: ({ word, reason }) => {
      if (!progress.loaded) progress.init();
      const hit = findAnyWordByText(word) ?? lookupCoreWord(word);
      if (!hit) {
        throw new Error(`未在核心词库或扩展生词库中找到单词「${word}」`);
      }
      const wasPresent = progress.mistakes.some((item) => item.wordId === hit.id);
      progress.recordMistake(hit.id, 'study');
      return {
        summary: `已将「${hit.word}」加入错题本${reason ? `（${reason}）` : ''}。`,
        data: {
          wordId: hit.id,
          word: hit.word,
          location: formatWordLocation(hit),
          isCustom: isCustomWord(hit)
        },
        undoLabel: `撤回错词「${hit.word}」`,
        undoPayload: {
          action: 'remove_word_mistake',
          wordId: hit.id,
          word: hit.word,
          wasPresent
        }
      };
    },
    addCustomWord: ({ word, meaning, tier, phonetic, pos, example, note, favorite, mistake }) => {
      if (!progress.loaded) progress.init();
      const existingCustom = findCustomWordByText(word);
      const prevFav = existingCustom ? progress.isWordFavorite(existingCustom.id) : false;
      const prevNote = existingCustom ? (progress.getWordNote(existingCustom.id) || '') : '';
      const prevMistakePresent = existingCustom
        ? progress.mistakes.some((item) => item.wordId === existingCustom.id)
        : false;

      const existingCore = findCoreWordByText(word);
      const prevCoreFav = existingCore ? progress.isWordFavorite(existingCore.id) : false;
      const prevCoreNote = existingCore ? (progress.getWordNote(existingCore.id) || '') : '';
      const prevCoreMistakePresent = existingCore
        ? progress.mistakes.some((item) => item.wordId === existingCore.id)
        : false;

      // 契约：add_custom_word 默认不自动收藏，仅当显式传入 favorite === true 才收藏
      const wantFavorite = favorite === true;
      const wantMistake = mistake === true;
      const result = progress.addCustomWord({
        word,
        meaning,
        tier,
        phonetic,
        pos,
        example,
        note,
        source: options?.hasImages ? 'ai_scan' : 'ai_chat',
        favorite: wantFavorite,
        mistake: wantMistake
      });
      const w = result.word;
      const loc = formatWordLocation(w);

      if (result.status === 'core_hit') {
        const extras: string[] = [];
        if (wantFavorite) extras.push('已收藏');
        if (wantMistake) extras.push('已入错词本');
        return {
          summary: `「${w.word}」属于 2192 核心词库（${loc}）${extras.length ? `，${extras.join('、')}` : ''}。`,
          data: {
            status: result.status,
            wordId: w.id,
            word: w.word,
            unit: w.unit,
            lesson: w.lesson,
            location: loc,
            isCustom: false,
            addedFavorite: Boolean(result.addedFavorite),
            addedMistake: Boolean(result.addedMistake)
          },
          undoLabel: `撤销对核心词「${w.word}」的操作`,
          undoPayload: {
            action: 'unfavorite_word',
            wordId: w.id,
            word: w.word,
            prevFav: prevCoreFav,
            prevNote: prevCoreNote,
            addedMistake: Boolean(result.addedMistake),
            prevMistakePresent: prevCoreMistakePresent
          }
        };
      }

      const tierTag = customWordTierLabel(w.tier);
      if (result.status === 'updated' && result.prevSnapshot) {
        return {
          summary: `已更新${tierTag}「${w.word}」：${w.meaning}${wantFavorite ? '（已收藏）' : ''}${wantMistake ? '（已入错词本）' : ''}。`,
          data: {
            status: result.status,
            wordId: w.id,
            word: w.word,
            tier: w.tier,
            tierLabel: tierTag,
            location: loc,
            isCustom: true
          },
          undoLabel: `恢复${tierTag}「${w.word}」更新前内容`,
          undoPayload: {
            action: 'restore_custom_word',
            prevSnapshot: result.prevSnapshot,
            prevFav,
            prevNote,
            prevMistakePresent
          }
        };
      }

      return {
        summary: `已新增${tierTag}「${w.word}」：${w.meaning}${wantFavorite ? '（已收藏）' : ''}${wantMistake ? '（已入错词本）' : ''}。`,
        data: {
          status: result.status,
          wordId: w.id,
          word: w.word,
          tier: w.tier,
          tierLabel: tierTag,
          location: loc,
          isCustom: true
        },
        undoLabel: `撤回新增${tierTag}「${w.word}」`,
        undoPayload: {
          action: 'delete_custom_word',
          wordId: w.id,
          word: w.word,
          addedFavorite: Boolean(result.addedFavorite),
          addedMistake: Boolean(result.addedMistake)
        }
      };
    },
    favoriteQuestion: ({ passageId, questionId }) => {
      if (!exam.loaded) exam.init();
      const targetPassageId = passageId || aiContext.current?.passageId || exam.activePassage?.id || '';
      if (!targetPassageId) {
        throw new Error('缺少篇章 ID，请先打开一篇阅读真题。');
      }
      const record = exam.archive.find((p) => p.id === targetPassageId);
      const prevFav = Boolean(record?.favoriteQuestionIds?.includes(questionId));
      exam.setQuestionFavorite(targetPassageId, questionId, true);
      return {
        summary: '已收藏当前阅读题目（防存档淘汰）。',
        data: { passageId: targetPassageId, questionId },
        undoLabel: '撤销收藏题目',
        undoPayload: {
          action: 'unfavorite_question',
          passageId: targetPassageId,
          questionId,
          prevFav
        }
      };
    },
    favoritePassage: ({ passageId }) => {
      if (!exam.loaded) exam.init();
      const targetPassageId = passageId || aiContext.current?.passageId || exam.activePassage?.id || '';
      if (!targetPassageId) {
        throw new Error('缺少篇章 ID。');
      }
      const record = exam.archive.find((p) => p.id === targetPassageId);
      const prevFav = Boolean(record?.favorite);
      exam.setPassageFavorite(targetPassageId, true);
      return {
        summary: `已收藏阅读篇章「${record?.title || targetPassageId}」。`,
        data: { passageId: targetPassageId },
        undoLabel: '撤销收藏篇章',
        undoPayload: {
          action: 'unfavorite_passage',
          passageId: targetPassageId,
          prevFav
        }
      };
    }
  };
}

export function applyUndoReceiptPayload(payload: Record<string, unknown>): void {
  const progress = useProgressStore();
  const exam = useExamStore();
  const action = String(payload.action || '');

  if (action === 'unfavorite_word') {
    const wordId = Number(payload.wordId)
      || findAnyWordByText(String(payload.word || ''))?.id
      || lookupCoreWord(String(payload.word || ''))?.id;
    if (wordId) {
      const prevFav = Boolean(payload.prevFav);
      const prevNote = typeof payload.prevNote === 'string' ? payload.prevNote : '';
      progress.setWordFavorite(wordId, prevFav, prevNote || undefined);
      if (prevFav) progress.setWordNote(wordId, prevNote);
      if (payload.addedMistake && !payload.prevMistakePresent) {
        progress.removeMistake(wordId);
      }
    }
  } else if (action === 'remove_word_mistake') {
    const wordId = Number(payload.wordId)
      || findAnyWordByText(String(payload.word || ''))?.id
      || lookupCoreWord(String(payload.word || ''))?.id;
    if (wordId && !payload.wasPresent) {
      progress.removeMistake(wordId);
    }
  } else if (action === 'delete_custom_word' || action === 'remove_custom_word') {
    const wordId = Number(payload.wordId) || findCustomWordByText(String(payload.word || ''))?.id;
    if (wordId) {
      progress.removeCustomWord(wordId);
    }
  } else if (action === 'restore_custom_word') {
    const prevSnapshot = payload.prevSnapshot as CustomWordItem | undefined;
    if (prevSnapshot && typeof prevSnapshot === 'object' && Number(prevSnapshot.id) > 0) {
      progress.restoreCustomWordSnapshot(prevSnapshot);
      const wordId = Number(prevSnapshot.id);
      const prevFav = Boolean(payload.prevFav);
      const prevNote = typeof payload.prevNote === 'string' ? payload.prevNote : '';
      progress.setWordFavorite(wordId, prevFav, prevNote || undefined);
      if (prevFav) progress.setWordNote(wordId, prevNote);
      const prevMistakePresent = Boolean(payload.prevMistakePresent);
      const currentlyMistake = progress.mistakes.some((item) => item.wordId === wordId);
      if (!prevMistakePresent && currentlyMistake) {
        progress.removeMistake(wordId);
      } else if (prevMistakePresent && !currentlyMistake) {
        progress.recordMistake(wordId, 'study');
      }
    }
  } else if (action === 'unfavorite_question') {
    const passageId = String(payload.passageId || '');
    const questionId = String(payload.questionId || '');
    if (passageId && questionId) {
      exam.setQuestionFavorite(passageId, questionId, Boolean(payload.prevFav));
    }
  } else if (action === 'unfavorite_passage') {
    const passageId = String(payload.passageId || '');
    if (passageId) {
      exam.setPassageFavorite(passageId, Boolean(payload.prevFav));
    }
  }
}
