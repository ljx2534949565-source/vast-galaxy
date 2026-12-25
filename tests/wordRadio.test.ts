import { describe, expect, it } from 'vitest';
import type { WordItem } from '@/utils/quiz';
import {
  DEFAULT_RADIO_PREFS,
  RADIO_SOURCE_OPTIONS,
  normalizeRadioPrefs,
  buildRadioQueue,
  nextRadioPhase,
  nextRadioIndex,
  sleepDeadlineMs
} from '@/utils/wordRadio';

const mkWord = (id: number, word: string, lesson = 1, unit = 1): WordItem => ({
  id,
  word,
  phonetic: `/${word}/`,
  pos: 'n.',
  meaning: `释义${id}`,
  unit,
  lesson
});

const allWords = [
  mkWord(1, 'alpha', 1, 1),
  mkWord(2, 'beta', 1, 1),
  mkWord(3, 'gamma', 2, 1),
  mkWord(4, 'delta', 2, 2)
];

describe('wordRadio 偏好归一化', () => {
  it('默认偏好符合契约', () => {
    expect(DEFAULT_RADIO_PREFS).toEqual({
      enRepeats: 2,
      pauseSeconds: 2.5,
      speakZh: true,
      rate: 0.9,
      loopMode: 'loop',
      shuffle: false,
      sleepTimer: 'off'
    });
    expect(RADIO_SOURCE_OPTIONS.map((o) => o.value)).toEqual([
      'lesson',
      'mistakes',
      'nemesis',
      'rare',
      'review',
      'emergency'
    ]);
  });

  it('合法值保留，非法/脏值回落默认', () => {
    expect(
      normalizeRadioPrefs({
        enRepeats: 1,
        pauseSeconds: 4,
        speakZh: false,
        rate: 1.15,
        loopMode: 'once',
        shuffle: true,
        sleepTimer: '20'
      })
    ).toEqual({
      enRepeats: 1,
      pauseSeconds: 4,
      speakZh: false,
      rate: 1.15,
      loopMode: 'once',
      shuffle: true,
      sleepTimer: '20'
    });

    expect(
      normalizeRadioPrefs({
        enRepeats: 3,
        pauseSeconds: 99,
        speakZh: 'yes',
        rate: 2,
        loopMode: 'repeat',
        shuffle: 1,
        sleepTimer: '60'
      })
    ).toEqual(DEFAULT_RADIO_PREFS);

    expect(normalizeRadioPrefs(null)).toEqual(DEFAULT_RADIO_PREFS);
  });
});

describe('buildRadioQueue 5 类词源队列构建', () => {
  const base = {
    allWords,
    mistakeWords: [allWords[1], allWords[1]],
    nemesisWords: [allWords[2]],
    rareWords: [allWords[3]],
    dueWords: [allWords[0], allWords[2]]
  };

  it('lesson 支持按 lessonId / unitId 过滤并去重', () => {
    expect(buildRadioQueue({ ...base, source: 'lesson', lessonId: 1 }).map((w) => w.id)).toEqual([1, 2]);
    expect(buildRadioQueue({ ...base, source: 'lesson', unitId: 2 }).map((w) => w.id)).toEqual([4]);
    expect(buildRadioQueue({ ...base, source: 'lesson', lessonId: 2, unitId: 1 }).map((w) => w.id)).toEqual([3]);
    expect(buildRadioQueue({ ...base, source: 'lesson' }).map((w) => w.id)).toEqual([1, 2, 3, 4]);
  });

  it('mistakes / nemesis / rare / review 分别映射对应队列且不重复', () => {
    expect(buildRadioQueue({ ...base, source: 'mistakes' }).map((w) => w.id)).toEqual([2]);
    expect(buildRadioQueue({ ...base, source: 'nemesis' }).map((w) => w.id)).toEqual([3]);
    expect(buildRadioQueue({ ...base, source: 'rare' }).map((w) => w.id)).toEqual([4]);
    expect(buildRadioQueue({ ...base, source: 'review' }).map((w) => w.id)).toEqual([1, 3]);
  });

  it('shuffle 保持集合一致且不修改原数组', () => {
    const src = [...allWords];
    const shuffled = buildRadioQueue({ ...base, source: 'lesson', allWords: src, shuffle: true });
    expect(shuffled.map((w) => w.id).sort((a, b) => a - b)).toEqual([1, 2, 3, 4]);
    expect(src.map((w) => w.id)).toEqual([1, 2, 3, 4]);
  });

  it('emergency 支持顺序保持、按 id 去重、乱序不改原数组与空回退', () => {
    const emergencyInput = [allWords[3], allWords[0], allWords[3], allWords[2]];
    const ordered = buildRadioQueue({
      ...base,
      source: 'emergency',
      emergencyWords: emergencyInput
    });
    expect(ordered.map((w) => w.id)).toEqual([4, 1, 3]);

    const shuffled = buildRadioQueue({
      ...base,
      source: 'emergency',
      emergencyWords: emergencyInput,
      shuffle: true
    });
    expect(shuffled.map((w) => w.id).sort((a, b) => a - b)).toEqual([1, 3, 4]);
    expect(emergencyInput.map((w) => w.id)).toEqual([4, 1, 4, 3]);

    expect(buildRadioQueue({ ...base, source: 'emergency' })).toEqual([]);
    expect(buildRadioQueue({ ...base, source: 'emergency', emergencyWords: [] })).toEqual([]);
  });
});

describe('nextRadioPhase 状态流转', () => {
  it('speakZh 开启时完整走 en_speaking -> pause_recall -> zh_speaking -> gap -> next', () => {
    expect(nextRadioPhase('idle', true)).toBe('en_speaking');
    expect(nextRadioPhase('en_speaking', true)).toBe('pause_recall');
    expect(nextRadioPhase('pause_recall', true)).toBe('zh_speaking');
    expect(nextRadioPhase('zh_speaking', true)).toBe('gap');
    expect(nextRadioPhase('gap', true)).toBe('next');
  });

  it('speakZh 关闭时跳过 zh_speaking', () => {
    expect(nextRadioPhase('pause_recall', false)).toBe('gap');
    expect(nextRadioPhase('gap', false)).toBe('next');
  });
});

describe('nextRadioIndex 与 sleepDeadlineMs', () => {
  it('loop 到末尾回到 0，once 到末尾返回 null，空队列返回 null', () => {
    expect(nextRadioIndex(0, 3, 'loop')).toBe(1);
    expect(nextRadioIndex(2, 3, 'loop')).toBe(0);
    expect(nextRadioIndex(2, 3, 'once')).toBeNull();
    expect(nextRadioIndex(-1, 3, 'once')).toBe(0);
    expect(nextRadioIndex(0, 0, 'loop')).toBeNull();
    expect(nextRadioIndex(0, 0, 'once')).toBeNull();
  });

  it('sleepDeadlineMs 正确换算定时毫秒，off 与 round 返回 null', () => {
    const now = 1_700_000_000_000;
    expect(sleepDeadlineMs('10', now)).toBe(now + 10 * 60_000);
    expect(sleepDeadlineMs('20', now)).toBe(now + 20 * 60_000);
    expect(sleepDeadlineMs('30', now)).toBe(now + 30 * 60_000);
    expect(sleepDeadlineMs('off', now)).toBeNull();
    expect(sleepDeadlineMs('round', now)).toBeNull();
  });
});
