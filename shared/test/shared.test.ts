import { describe, expect, it } from 'vitest';

import {
  buildQrPayload,
  chartRating,
  chartRatingRaw,
  DEFAULT_CHAT_IDS,
  DEFAULT_CHAT_PRESET_IDS,
  DEFAULT_GAME_OPTIONS,
  DEFAULT_GAME_PROFILE,
  mergeRecord,
  normalizeCardUid,
  normalizeProfileName,
  parseQrPayload,
  playerLevelFromPlayCount,
  playerRatingFromRecords,
  playerRatingPreciseFromRecords,
  scoreGrade,
  truncateRating,
} from '../src/index.js';

describe('game defaults', () => {
  it('defines complete default profile and option payloads', () => {
    expect(DEFAULT_GAME_PROFILE.chatIds).toHaveLength(20);
    expect(DEFAULT_GAME_PROFILE.charaId).toBe('HITOMIRI/hitori');
    expect(DEFAULT_GAME_PROFILE.playerLevel).toBe(1);
    expect(DEFAULT_GAME_PROFILE.playerRating).toBe(0);
    expect(DEFAULT_GAME_PROFILE.musicListSubSort).toBe(0);
    expect(DEFAULT_GAME_PROFILE.musicListSortDir).toBe(0);
    expect(DEFAULT_GAME_OPTIONS.masterVolume).toBe(100);
    expect(DEFAULT_GAME_OPTIONS.scrollSpeed).toBe(4);
    expect(DEFAULT_GAME_OPTIONS.volTap).toBe(5);
  });

  it('fills the default chat preset slots with the bundled four', () => {
    expect(DEFAULT_CHAT_PRESET_IDS).toEqual([10004, 20002, 40008, 40002]);
    expect(DEFAULT_CHAT_IDS).toHaveLength(20);
    expect(DEFAULT_CHAT_IDS.slice(0, 4)).toEqual([10004, 20002, 40008, 40002]);
    expect(DEFAULT_CHAT_IDS.slice(12, 16)).toEqual([10004, 20002, 40008, 40002]);
    expect(DEFAULT_CHAT_IDS.slice(4, 12).every((id) => id === 0)).toBe(true);
    expect(DEFAULT_CHAT_IDS.slice(16).every((id) => id === 0)).toBe(true);
  });
});

describe('card uid normalization', () => {
  it('normalizes separators and case', () => {
    expect(normalizeCardUid('0123-4567 89ab-cdef-0123')).toBe('0123456789ABCDEF0123');
  });

  it('rejects malformed values', () => {
    expect(normalizeCardUid('1234')).toBeNull();
    expect(normalizeCardUid(null)).toBeNull();
  });
});

describe('qr payload', () => {
  it('round trips a token', () => {
    const payload = buildQrPayload('abcdefghijklmnop');
    expect(parseQrPayload(payload)).toBe('abcdefghijklmnop');
  });

  it('rejects foreign payloads', () => {
    expect(parseQrPayload('https://example.com/?token=abcdefghijklmnop')).toBeNull();
  });
});

describe('record merge', () => {
  it('keeps the best score and unions flags', () => {
    expect(
      mergeRecord(
        { score: 900, flags: 1, playCount: 3, updatedAt: 10 },
        { score: 1000, flags: 6, playCount: 2, updatedAt: 20 },
      ),
    ).toEqual({ score: 1000, flags: 7, playCount: 3, updatedAt: 20 });
  });
});

describe('profile name', () => {
  it('accepts one to eight unicode characters', () => {
    expect(normalizeProfileName('角色名')).toBe('角色名');
    expect(normalizeProfileName('12345678')).toBe('12345678');
  });

  it('rejects empty and overlong names', () => {
    expect(normalizeProfileName('   ')).toBeNull();
    expect(normalizeProfileName('123456789')).toBeNull();
  });
});

describe('score grade and rating', () => {
  it('maps score thresholds to grades', () => {
    expect(scoreGrade(1_009_000)).toBe('SSS+');
    expect(scoreGrade(1_000_000)).toBe('SS');
    expect(scoreGrade(975_000)).toBe('S');
    expect(scoreGrade(925_000)).toBe('AA');
    expect(scoreGrade(899_999)).toBe('BBB');
  });

  it('interpolates chart rating inside each score band and truncates to two decimals', () => {
    expect(chartRating(1_009_000, 14)).toBe(16.15);
    expect(chartRating(1_008_999, 14)).toBe(16.14);
    expect(chartRating(1_007_499, 14)).toBe(15.99);
    expect(chartRating(1_004_999, 14)).toBe(15.49);
    expect(chartRating(999_999, 14)).toBe(14.99);
    expect(chartRating(989_999, 14)).toBe(14.59);
    expect(chartRating(950_000, 14)).toBe(12.5);
    expect(chartRating(925_000, 2)).toBe(-1);

    // +2e-8 补偿浮点误差后再截断, 不四舍五入。
    expect(chartRatingRaw(999_999, 14)).toBeCloseTo(14.99996, 9);
    expect(truncateRating(16.849999999999998)).toBe(16.85);
    expect(truncateRating(16.1499)).toBe(16.14);
  });

  it('applies the constant guard and the legacy |R| < 1 rule', () => {
    expect(chartRating(1_000_000, 0)).toBe(0);
    expect(chartRating(1_000_000, -1)).toBe(0);
    expect(chartRating(850_000, 5.5)).toBe(0);
  });

  it('derives level from total plays and rating from the top 50 records', () => {
    expect(playerLevelFromPlayCount(0)).toBe(1);
    expect(playerLevelFromPlayCount(2)).toBe(1);
    expect(playerLevelFromPlayCount(3)).toBe(2);
    expect(
      playerRatingFromRecords([
        { score: 1_009_000, chartConstant: 15 },
        { score: 1_000_000, chartConstant: 14 },
      ]),
    ).toBe(64);
  });

  it('sums truncated per-chart ratings with a fixed denominator of 50', () => {
    const fifty = Array.from({ length: 50 }, () => ({ score: 999_999, chartConstant: 15 }));
    expect(playerRatingPreciseFromRecords(fifty)).toBe(15.99);
    expect(playerRatingFromRecords(fifty)).toBe(1599);
  });
});
