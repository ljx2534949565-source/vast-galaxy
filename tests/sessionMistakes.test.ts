import { describe, expect, it } from 'vitest';
import type { WordItem } from '@/utils/quiz';
import {
  clearSessionMistakes,
  recordSessionMistake,
  type SessionMistakeEntry
} from '@/utils/sessionMistakes';

function makeWord(id: number, word = `word${id}`): WordItem {
  return {
    id,
    word,
    phonetic: `/${word}/`,
    pos: 'n.',
    meaning: `释义${id}`,
    unit: 1,
    lesson: 1
  };
}

describe('sessionMistakes 纯函数', () => {
  it('首次入列会插入索引 0，sessionWrongCount 为 1 并记录时间戳', () => {
    const apple = makeWord(1, 'apple');
    const result = recordSessionMistake([], apple, 1000);

    expect(result).toEqual([
      {
        word: apple,
        sessionWrongCount: 1,
        lastWrongAt: 1000
      }
    ]);
  });

  it('未传时间戳时默认使用当前时间', () => {
    const before = Date.now();
    const result = recordSessionMistake([], makeWord(1, 'alpha'));
    const after = Date.now();

    expect(result[0].lastWrongAt).toBeGreaterThanOrEqual(before);
    expect(result[0].lastWrongAt).toBeLessThanOrEqual(after);
  });

  it('多个不同词按最新答错置顶排序', () => {
    const w1 = makeWord(1, 'one');
    const w2 = makeWord(2, 'two');
    const w3 = makeWord(3, 'three');

    let list: SessionMistakeEntry[] = [];
    list = recordSessionMistake(list, w1, 100);
    list = recordSessionMistake(list, w2, 200);
    list = recordSessionMistake(list, w3, 300);

    expect(list.map((item) => item.word.id)).toEqual([3, 2, 1]);
    expect(list.map((item) => item.lastWrongAt)).toEqual([300, 200, 100]);
    expect(list.every((item) => item.sessionWrongCount === 1)).toBe(true);
  });

  it('同一词重复答错时严格去重、置顶并累加 sessionWrongCount', () => {
    const w1 = makeWord(1, 'one');
    const w2 = makeWord(2, 'two');
    const w3 = makeWord(3, 'three');

    let list: SessionMistakeEntry[] = [];
    list = recordSessionMistake(list, w1, 100);
    list = recordSessionMistake(list, w2, 200);
    list = recordSessionMistake(list, w3, 300);
    list = recordSessionMistake(list, w1, 400);
    list = recordSessionMistake(list, w2, 500);
    list = recordSessionMistake(list, w1, 600);

    expect(list.map((item) => item.word.id)).toEqual([1, 2, 3]);
    expect(list[0]).toEqual({ word: w1, sessionWrongCount: 3, lastWrongAt: 600 });
    expect(list[1]).toEqual({ word: w2, sessionWrongCount: 2, lastWrongAt: 500 });
    expect(list[2]).toEqual({ word: w3, sessionWrongCount: 1, lastWrongAt: 300 });
  });

  it('不可变更新：不原地修改原数组或已有条目对象', () => {
    const w1 = makeWord(1, 'one');
    const w2 = makeWord(2, 'two');
    const initial = recordSessionMistake([], w1, 100);
    const initialEntrySnapshot = { ...initial[0] };
    const initialArraySnapshot = [...initial];

    const withSecond = recordSessionMistake(initial, w2, 200);
    expect(initial).toEqual(initialArraySnapshot);
    expect(withSecond).not.toBe(initial);

    const repeated = recordSessionMistake(withSecond, w1, 300);
    expect(withSecond.map((item) => item.word.id)).toEqual([2, 1]);
    expect(initial[0]).toEqual(initialEntrySnapshot);
    expect(repeated[0]).not.toBe(initial[0]);
    expect(repeated[0]).toEqual({ word: w1, sessionWrongCount: 2, lastWrongAt: 300 });
  });

  it('如果输入中意外存在重复 id，也会按 word.id 合并去重并置顶', () => {
    const w1 = makeWord(1, 'dup');
    const w2 = makeWord(2, 'other');
    const dirty: SessionMistakeEntry[] = [
      { word: w1, sessionWrongCount: 1, lastWrongAt: 10 },
      { word: w2, sessionWrongCount: 1, lastWrongAt: 20 },
      { word: w1, sessionWrongCount: 2, lastWrongAt: 30 }
    ];

    const result = recordSessionMistake(dirty, w1, 99);
    expect(result.map((item) => item.word.id)).toEqual([1, 2]);
    expect(result[0]).toEqual({ word: w1, sessionWrongCount: 4, lastWrongAt: 99 });
  });

  it('clearSessionMistakes 返回全新的空数组', () => {
    const a = clearSessionMistakes();
    const b = clearSessionMistakes();
    expect(a).toEqual([]);
    expect(b).toEqual([]);
    expect(a).not.toBe(b);
  });
});
