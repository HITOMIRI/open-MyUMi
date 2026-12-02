import * as core from './rating-core.js';

export { RATING_EPSILON, RATING_ENTRY_LIMIT } from './rating-core.js';

export interface RatingRecordLike {
  score: number;
  chartConstant: number;
}

export function scoreGrade(score: number): string {
  const value = Math.trunc(Number(score) || 0);
  if (value >= 1_009_000) return 'SSS+';
  if (value >= 1_007_500) return 'SSS';
  if (value >= 1_005_000) return 'SS+';
  if (value >= 1_000_000) return 'SS';
  if (value >= 975_000) return 'S';
  if (value >= 950_000) return 'AAA';
  if (value >= 925_000) return 'AA';
  if (value >= 900_000) return 'A';
  if (value >= 800_000) return 'BBB';
  if (value >= 700_000) return 'BB';
  if (value >= 600_000) return 'B';
  if (value >= 500_000) return 'C';
  return 'D';
}

// 以下全部转调 rating-core.js(唯一实现), 这里只保留 TS 签名。
export function chartRatingRaw(score: number, chartConstant: number): number {
  return core.chartRatingRaw(score, chartConstant);
}

export function truncateRating(value: number): number {
  return core.truncateRating(value);
}

export function chartRating(score: number, chartConstant: number): number {
  return core.chartRating(score, chartConstant);
}

export function playerLevelFromPlayCount(totalPlayCount: number): number {
  return core.playerLevelFromPlayCount(totalPlayCount);
}

export function playerRatingPreciseFromRecords(records: RatingRecordLike[]): number {
  return core.playerRatingPreciseFromRecords(records);
}

export function playerRatingFromRecords(records: RatingRecordLike[]): number {
  return core.playerRatingFromRecords(records);
}
