import type { MusicTrack } from '@/utils/music';

export type BgmMood = 'chill' | 'hype';

export interface MoodSwitchInput {
  enabled: boolean;
  targetMood: BgmMood;
  isPlaying: boolean;
  currentTrackId?: string | null;
  currentTrackTitle?: string | null;
  chillIds: string[];
  hypeIds: string[];
  availableTracks: MusicTrack[];
}

export interface MoodSwitchDecision {
  shouldSwitch: boolean;
  mood: BgmMood;
  pool: MusicTrack[];
  startIndex: number;
  targetTrack: MusicTrack | null;
}

const CHILL_MODES = new Set<string>(['review', 'words', 'radio']);

export function moodForStudyMode(mode: string): BgmMood {
  return CHILL_MODES.has(mode) ? 'chill' : 'hype';
}

export function moodLabel(mood: BgmMood): string {
  return mood === 'chill' ? '舒缓' : '燃曲';
}

/**
 * 防打扰 BGM 心情切换决策：
 * 仅当 enabled === true && isPlaying === true、目标池非空、
 * 且当前曲目（优先按 currentTrackId，其次按 currentTrackTitle === track.name）不在目标池中时才切换。
 */
export function resolveMoodSwitch(
  input: MoodSwitchInput,
  random: () => number = Math.random
): MoodSwitchDecision {
  const targetIds = input.targetMood === 'chill' ? input.chillIds : input.hypeIds;
  const idSet = new Set(Array.isArray(targetIds) ? targetIds : []);
  const tracks = Array.isArray(input.availableTracks) ? input.availableTracks : [];

  const matched = tracks.filter((track) => track && idSet.has(track.id));
  const playable = matched.filter((track) => typeof track.uri === 'string' && track.uri.length > 0);
  const pool = playable.length > 0 ? playable : matched;

  if (!input.enabled || !input.isPlaying || pool.length === 0) {
    return {
      shouldSwitch: false,
      mood: input.targetMood,
      pool,
      startIndex: -1,
      targetTrack: null
    };
  }

  const currentId = typeof input.currentTrackId === 'string' && input.currentTrackId
    ? input.currentTrackId
    : null;
  const currentTitle = typeof input.currentTrackTitle === 'string' && input.currentTrackTitle
    ? input.currentTrackTitle
    : null;

  const alreadyInPool = currentId
    ? pool.some((track) => track.id === currentId)
    : currentTitle
      ? pool.some((track) => track.name === currentTitle)
      : false;

  if (alreadyInPool) {
    return {
      shouldSwitch: false,
      mood: input.targetMood,
      pool,
      startIndex: -1,
      targetTrack: null
    };
  }

  const raw = random();
  const ratio = Number.isFinite(raw) ? Math.min(0.999999999, Math.max(0, raw)) : 0;
  const startIndex = Math.floor(ratio * pool.length);

  return {
    shouldSwitch: true,
    mood: input.targetMood,
    pool,
    startIndex,
    targetTrack: pool[startIndex] ?? null
  };
}
