import { describe, expect, it } from 'vitest';
import type { MusicTrack } from '@/utils/music';
import { moodForStudyMode, moodLabel, resolveMoodSwitch } from '@/utils/bgmMood';

const mkTrack = (id: string, name: string, uri = `content://media/${id}`): MusicTrack => ({
  id,
  name,
  ext: 'mp3',
  size: 1024,
  addedAt: 0,
  uri
});

const tracks = [
  mkTrack('c1', 'rain.mp3'),
  mkTrack('c2', 'piano.mp3'),
  mkTrack('h1', 'rock.mp3'),
  mkTrack('h2', 'synth.mp3')
];

describe('moodForStudyMode 与 moodLabel', () => {
  it('舒缓与燃曲模式映射正确', () => {
    expect(moodForStudyMode('review')).toBe('chill');
    expect(moodForStudyMode('words')).toBe('chill');
    expect(moodForStudyMode('radio')).toBe('chill');
    expect(moodForStudyMode('new')).toBe('hype');
    expect(moodForStudyMode('quiz')).toBe('hype');
    expect(moodForStudyMode('nemesis')).toBe('hype');
    expect(moodForStudyMode('confusables')).toBe('hype');
    expect(moodForStudyMode('rare')).toBe('hype');
    expect(moodForStudyMode('mistakes')).toBe('hype');
    expect(moodForStudyMode('unknown')).toBe('hype');
  });

  it('标签文本为 舒缓 / 燃曲', () => {
    expect(moodLabel('chill')).toBe('舒缓');
    expect(moodLabel('hype')).toBe('燃曲');
  });
});

describe('resolveMoodSwitch 防打扰决策', () => {
  const base = {
    enabled: true,
    targetMood: 'chill' as const,
    isPlaying: true,
    currentTrackId: 'h1',
    currentTrackTitle: 'rock.mp3',
    chillIds: ['c1', 'c2'],
    hypeIds: ['h1', 'h2'],
    availableTracks: tracks
  };

  it('未开启时不切歌', () => {
    const decision = resolveMoodSwitch({ ...base, enabled: false });
    expect(decision.shouldSwitch).toBe(false);
    expect(decision.targetTrack).toBeNull();
  });

  it('未播放时不切歌', () => {
    const decision = resolveMoodSwitch({ ...base, isPlaying: false });
    expect(decision.shouldSwitch).toBe(false);
  });

  it('目标池为空或曲目不存在时不切歌', () => {
    expect(resolveMoodSwitch({ ...base, chillIds: [] }).shouldSwitch).toBe(false);
    expect(resolveMoodSwitch({ ...base, chillIds: ['missing'] }).shouldSwitch).toBe(false);
  });

  it('当前曲目已在目标池中时不切歌（按 id 优先）', () => {
    const decision = resolveMoodSwitch({
      ...base,
      currentTrackId: 'c1',
      currentTrackTitle: 'rock.mp3'
    });
    expect(decision.shouldSwitch).toBe(false);
  });

  it('无 currentTrackId 时按 currentTrackTitle 回退识别已在池中', () => {
    const inPool = resolveMoodSwitch({
      ...base,
      currentTrackId: null,
      currentTrackTitle: 'piano.mp3'
    });
    expect(inPool.shouldSwitch).toBe(false);

    const outPool = resolveMoodSwitch(
      {
        ...base,
        currentTrackId: null,
        currentTrackTitle: 'rock.mp3'
      },
      () => 0.75
    );
    expect(outPool.shouldSwitch).toBe(true);
    expect(outPool.startIndex).toBe(1);
    expect(outPool.targetTrack?.id).toBe('c2');
  });

  it('跨池切换时从目标池选中有效曲目', () => {
    const decision = resolveMoodSwitch(base, () => 0);
    expect(decision.shouldSwitch).toBe(true);
    expect(decision.mood).toBe('chill');
    expect(decision.pool.map((t) => t.id)).toEqual(['c1', 'c2']);
    expect(decision.startIndex).toBe(0);
    expect(decision.targetTrack?.id).toBe('c1');
  });

  it('混合有/无 uri 曲目时优先可播放曲目', () => {
    const mixed = [
      { id: 'c_no_uri', name: 'old.mp3', ext: 'mp3', size: 100, addedAt: 0 },
      mkTrack('c_ok', 'playable.mp3')
    ];
    const decision = resolveMoodSwitch(
      {
        ...base,
        chillIds: ['c_no_uri', 'c_ok'],
        availableTracks: mixed
      },
      () => 0
    );
    expect(decision.shouldSwitch).toBe(true);
    expect(decision.pool.map((t) => t.id)).toEqual(['c_ok']);
    expect(decision.targetTrack?.id).toBe('c_ok');
  });
});
