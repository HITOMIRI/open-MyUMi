import {
  DEFAULT_CHAT_IDS,
  DEFAULT_GAME_OPTIONS,
  DEFAULT_GAME_PROFILE,
} from '@myumi/shared';

import type { gameOptions, gameProfiles } from '../db/schema.js';
import { normalizeMusicId } from './music-records.js';

export type GameProfileRow = typeof gameProfiles.$inferSelect;
export type GameOptionsRow = typeof gameOptions.$inferSelect;

export interface GameProfilePatch {
  targetVersion?: number;
  termsAgreed?: boolean;
  playerName?: string;
  playerLevel?: number;
  playerRating?: number;
  playerMaxRating?: number;
  charaId?: string;
  charaTransIdx?: number;
  nameplateId?: string;
  titleId?: string;
  voiceId?: string;
  voiceLong?: boolean;
  readNewsIdx?: number;
  lastMusicId?: string;
  lastMusicDiff?: number;
  lastActivePlayLevel?: number;
  lastActiveLevelSelect?: boolean;
  lastActiveUltimaSelect?: boolean;
  musicListSort?: number;
  musicListSubSort?: number;
  musicListSortDir?: number;
  chatIds?: number[];
  setupComplete?: boolean;
}

export type GameOptionsPatch = Partial<typeof DEFAULT_GAME_OPTIONS>;

export interface ClientPlayerStats {
  playerLevel?: number;
  playerRating?: number;
  playerMaxRating?: number;
}

export function defaultGameProfileValues(cardId: string) {
  return {
    cardId,
    setupComplete: false,
    ...DEFAULT_GAME_PROFILE,
    chatIds: [...DEFAULT_CHAT_IDS],
  };
}

export function defaultGameOptionsValues(cardId: string) {
  return {
    cardId,
    ...DEFAULT_GAME_OPTIONS,
  };
}

export interface GameProfileView extends GameProfilePatch {
  setupComplete: boolean;
}

export function profileFromRow(row: GameProfileRow): GameProfileView {
  return {
    targetVersion: row.targetVersion,
    termsAgreed: row.termsAgreed,
    playerName: row.playerName,
    playerLevel: row.playerLevel,
    playerRating: row.playerRating,
    playerMaxRating: row.playerMaxRating,
    charaId: row.charaId,
    charaTransIdx: row.charaTransIdx,
    nameplateId: row.nameplateId,
    titleId: row.titleId,
    voiceId: row.voiceId,
    voiceLong: row.voiceLong,
    readNewsIdx: row.readNewsIdx,
    lastMusicId: row.lastMusicId,
    lastMusicDiff: row.lastMusicDiff,
    lastActivePlayLevel: row.lastActivePlayLevel,
    lastActiveLevelSelect: row.lastActiveLevelSelect,
    lastActiveUltimaSelect: row.lastActiveUltimaSelect,
    musicListSort: row.musicListSort,
    musicListSubSort: row.musicListSubSort,
    musicListSortDir: row.musicListSortDir,
    chatIds: row.chatIds,
    setupComplete: row.setupComplete,
  };
}

export function optionsFromRow(row: GameOptionsRow): typeof DEFAULT_GAME_OPTIONS {
  return {
    optionPreset: row.optionPreset,
    scrollSpeed: row.scrollSpeed,
    mirror: row.mirror,
    jdgTimingA: row.jdgTimingA,
    jdgTimingB: row.jdgTimingB,
    jdgTimingAir: row.jdgTimingAir,
    showLevel: row.showLevel,
    showRating: row.showRating,
    showOverpower: row.showOverpower,
    trackSkip: row.trackSkip,
    autoPlay: row.autoPlay,
    volGuide: row.volGuide,
    tapSe: row.tapSe,
    volTap: row.volTap,
    volExTap: row.volExTap,
    volSlide: row.volSlide,
    volAir: row.volAir,
    volFlick: row.volFlick,
    volSkill: row.volSkill,
    jTimingSeCond: row.jTimingSeCond,
    judgeAnsPos: row.judgeAnsPos,
    judgeAnsJcDetails: row.judgeAnsJcDetails,
    judgeAnsJDetails: row.judgeAnsJDetails,
    judgeAnsADetails: row.judgeAnsADetails,
    fieldLines: row.fieldLines,
    fieldColor: row.fieldColor,
    fieldWall: row.fieldWall,
    fieldInfo: row.fieldInfo,
    masterVolume: row.masterVolume,
  };
}

export function profileUpdateValues(
  data: GameProfilePatch,
): Partial<GameProfileRow> & { updatedAt?: Date } {
  const values: Partial<GameProfileRow> & { updatedAt?: Date } = {};
  const keys: Array<keyof GameProfilePatch> = [
    'targetVersion',
    'termsAgreed',
    'playerName',
    'playerLevel',
    'playerRating',
    'playerMaxRating',
    'charaId',
    'charaTransIdx',
    'nameplateId',
    'titleId',
    'voiceId',
    'voiceLong',
    'readNewsIdx',
    'lastMusicId',
    'lastMusicDiff',
    'lastActivePlayLevel',
    'lastActiveLevelSelect',
    'lastActiveUltimaSelect',
    'musicListSort',
    'musicListSubSort',
    'musicListSortDir',
    'chatIds',
    'setupComplete',
  ];
  for (const key of keys) {
    if (!Object.prototype.hasOwnProperty.call(data, key)) continue;
    if (key === 'lastMusicId' && typeof data.lastMusicId === 'string') {
      (values as Record<string, unknown>)[key] = normalizeMusicId(data.lastMusicId);
      continue;
    }
    (values as Record<string, unknown>)[key] = data[key];
  }
  values.updatedAt = new Date();
  return values;
}

export function optionsUpdateValues(
  data: GameOptionsPatch,
): Partial<GameOptionsRow> & { updatedAt?: Date } {
  const values: Partial<GameOptionsRow> & { updatedAt?: Date } = {};
  const keys = [
    'optionPreset',
    'scrollSpeed',
    'mirror',
    'jdgTimingA',
    'jdgTimingB',
    'jdgTimingAir',
    'showLevel',
    'showRating',
    'showOverpower',
    'trackSkip',
    'autoPlay',
    'volGuide',
    'tapSe',
    'volTap',
    'volExTap',
    'volSlide',
    'volAir',
    'volFlick',
    'volSkill',
    'jTimingSeCond',
    'judgeAnsPos',
    'judgeAnsJcDetails',
    'judgeAnsJDetails',
    'judgeAnsADetails',
    'fieldLines',
    'fieldColor',
    'fieldWall',
    'fieldInfo',
    'masterVolume',
  ] as const;
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(data, key)) {
      (values as Record<string, unknown>)[key] = data[key];
    }
  }
  values.updatedAt = new Date();
  return values;
}

export function clientPlayerStats(data: Record<string, unknown>): ClientPlayerStats | null {
  const stats: ClientPlayerStats = {};
  for (const key of ['playerLevel', 'playerRating', 'playerMaxRating'] as const) {
    const value = data[key];
    if (value === undefined) continue;
    if (typeof value !== 'number' || !Number.isInteger(value)) return null;
    stats[key] = value;
  }
  return stats;
}

export function clientStatsUpdateValues(
  stats: ClientPlayerStats,
): Partial<GameProfileRow> & { updatedAt?: Date } {
  const values: Partial<GameProfileRow> & { updatedAt?: Date } = {};
  if (stats.playerLevel !== undefined) values.playerLevel = stats.playerLevel;
  if (stats.playerRating !== undefined) values.playerRating = stats.playerRating;
  if (stats.playerMaxRating !== undefined) values.playerMaxRating = stats.playerMaxRating;
  if (Object.keys(values).length > 0) values.updatedAt = new Date();
  return values;
}

export function profileStatsFromRow(row: GameProfileRow | undefined) {
  return {
    playerLevel: row?.playerLevel ?? DEFAULT_GAME_PROFILE.playerLevel,
    playerRating: row?.playerRating ?? DEFAULT_GAME_PROFILE.playerRating,
    playerMaxRating: row?.playerMaxRating ?? DEFAULT_GAME_PROFILE.playerMaxRating,
  };
}
