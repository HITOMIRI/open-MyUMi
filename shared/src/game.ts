export const GAME_RESULT_OK = 'ok';
export const GAME_RESULT_BAD = 'bad';
export const GAME_RESULT_CARD_NOT_FOUND = 'card_not_found';
export const GAME_RESULT_CARD_DISABLED = 'card_disabled';
export const GAME_RESULT_CARD_DUP_LOGIN = 'card_dup_login';
export const GAME_RESULT_PROFILE_INCOMPLETE = 'profile_incomplete';
export const GAME_RESULT_QR_EXPIRED = 'qr_expired';
export const GAME_RESULT_QR_CONSUMED = 'qr_consumed';

// 客户端档案预留 20 个快捷语槽位 (0 = 空条目)，与 HITOMIRI 档案字段保持协议兼容。
export const DEFAULT_CHAT_PRESET_IDS = [10004, 20002, 40008, 40002] as const;

export const DEFAULT_CHAT_IDS: number[] = Array.from({ length: 20 }, (_unused, index) => {
  if (index < DEFAULT_CHAT_PRESET_IDS.length) return DEFAULT_CHAT_PRESET_IDS[index] ?? 0;
  if (index >= 12 && index < 12 + DEFAULT_CHAT_PRESET_IDS.length) {
    return DEFAULT_CHAT_PRESET_IDS[index - 12] ?? 0;
  }
  return 0;
});

export const DEFAULT_GAME_PROFILE = {
  targetVersion: 1101,
  termsAgreed: false,
  playerName: '',
  playerLevel: 1,
  playerRating: 0,
  playerMaxRating: 0,
  charaId: 'HITOMIRI/hitori',
  charaTransIdx: 0,
  nameplateId: '_0000000_sys_default',
  titleId: 's_00000000',
  voiceId: '_0000000_sys_silence',
  voiceLong: false,
  readNewsIdx: 0,
  lastMusicId: '',
  lastMusicDiff: 0,
  lastActivePlayLevel: 0,
  lastActiveLevelSelect: false,
  lastActiveUltimaSelect: false,
  musicListSort: 0,
  musicListSubSort: 0,
  musicListSortDir: 0,
  chatIds: DEFAULT_CHAT_IDS,
};

export const DEFAULT_GAME_OPTIONS = {
  optionPreset: 0,
  scrollSpeed: 4,
  mirror: 0,
  jdgTimingA: 20,
  jdgTimingB: 20,
  jdgTimingAir: 20,
  showLevel: 1,
  showRating: 1,
  showOverpower: 1,
  trackSkip: 0,
  autoPlay: 0,
  volGuide: 5,
  tapSe: 0,
  volTap: 5,
  volExTap: 5,
  volSlide: 5,
  volAir: 5,
  volFlick: 5,
  volSkill: 5,
  jTimingSeCond: 0,
  judgeAnsPos: 0,
  judgeAnsJcDetails: 0,
  judgeAnsJDetails: 0,
  judgeAnsADetails: 0,
  fieldLines: 1,
  fieldColor: 5,
  fieldWall: 0,
  fieldInfo: 1,
  masterVolume: 100,
};

export type GameProfileDefaults = typeof DEFAULT_GAME_PROFILE;
export type GameOptionsDefaults = typeof DEFAULT_GAME_OPTIONS;

export interface GameRecordLike {
  score: number;
  flags: number;
  playCount: number;
  updatedAt: number | string | Date;
}

export interface MergedGameRecord {
  score: number;
  flags: number;
  playCount: number;
  updatedAt: number | string | Date;
}

export function mergeRecord(existing: GameRecordLike | null, incoming: GameRecordLike): MergedGameRecord {
  if (!existing) {
    return {
      score: Math.max(0, Math.trunc(Number(incoming.score) || 0)),
      flags: Math.trunc(Number(incoming.flags) || 0) >>> 0,
      playCount: Math.max(0, Math.trunc(Number(incoming.playCount) || 0)),
      updatedAt: incoming.updatedAt,
    };
  }
  const incomingScore = Math.max(0, Math.trunc(Number(incoming.score) || 0));
  const incomingFlags = Math.trunc(Number(incoming.flags) || 0) >>> 0;
  const incomingPlayCount = Math.max(0, Math.trunc(Number(incoming.playCount) || 0));
  const scoreChanged = incomingScore > existing.score;
  return {
    score: Math.max(existing.score, incomingScore),
    flags: (existing.flags | incomingFlags) >>> 0,
    playCount: Math.max(existing.playCount, incomingPlayCount),
    updatedAt: scoreChanged || incomingFlags !== existing.flags ? incoming.updatedAt : existing.updatedAt,
  };
}

export function normalizeProfileName(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const name = value.trim();
  const length = Array.from(name).length;
  return length >= 1 && length <= 8 ? name : null;
}

export function normalizeTimestamp(value: unknown, fallback = Date.now()): number | string | Date {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.length > 0) return value;
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
  return fallback;
}
