// Rating 唯一实现: 游戏客户端(src/game-esm) 与 myumi(shared/server/web) 共用。
//
// 数值规则来自规范版(ra_precise):
//   - 500,000–1,009,000 逐段线性插值(800k 段分母 200000);
//   - 定数 <= 0 直接 0;
//   - |R| < 1 按 0 处理(旧兼容规则);
//   - 展示/汇总前 +2e-8 再截断两位(补偿浮点误差, 不四舍五入)。
//
// 注意: 本文件必须是纯 JS —— CI 的 Node 20 会直接 import 它跑测试, 不要写 TS 语法。

export const RATING_EPSILON = 2e-8;
export const RATING_ENTRY_LIMIT = 50;

/**
 * 单曲原始 rating(未截断)。
 * @param {number|string} score
 * @param {number|string} chartConstant
 * @returns {number}
 */
export function chartRatingRaw(score, chartConstant) {
  const s = Math.trunc(Number(score) || 0);
  const c = Number(chartConstant);
  if (!Number.isFinite(c) || c <= 0) return 0;

  if (s >= 1009000) return c + 2.15;
  if (s >= 1007500) return c + 2 + (s - 1007500) / 10000;
  if (s >= 1005000) return c + 1.5 + (s - 1005000) / 5000;
  if (s >= 1000000) return c + 1 + (s - 1000000) / 10000;
  if (s >= 975000) return c + (s - 975000) / 25000;
  if (s >= 925000) return c - 3 + 3 * (s - 925000) / 50000;
  if (s >= 900000) return c - 5 + 2 * (s - 900000) / 25000;
  if (s >= 800000) return (c - 5) / 2 * (1 + (s - 800000) / 100000);
  if (s >= 500000) return (c - 5) / 2 * (s - 500000) / 300000;
  return 0;
}

/**
 * 展示/汇总口径: |R| < 1 归零, 其余 +2e-8 后向下截断两位。
 * 正数等价于截断; 负数按 floor(与 +epsilon 的写法保持一致)。
 * @param {number} value
 * @returns {number}
 */
export function truncateRating(value) {
  const v = Number(value);
  if (!Number.isFinite(v) || Math.abs(v) < 1) return 0;
  return Math.floor((v + RATING_EPSILON) * 100) / 100;
}

/**
 * 单曲 rating 的展示值(截断后)。
 * @param {number|string} score
 * @param {number|string} chartConstant
 * @returns {number}
 */
export function chartRating(score, chartConstant) {
  return truncateRating(chartRatingRaw(score, chartConstant));
}

/**
 * 玩家等级: 每 3 次游玩 +1 级。
 * @param {number} totalPlayCount
 * @returns {number}
 */
export function playerLevelFromPlayCount(totalPlayCount) {
  const count = Math.max(0, Math.trunc(Number(totalPlayCount) || 0));
  return Math.floor(count / 3) + 1;
}

/**
 * b50 的"分"单位总和: 前 50 张截断后的 rating ×100 之和。
 * 用整数求和, 避免二次浮点误差。
 * @param {{score: number, chartConstant: number}[]} records
 * @returns {number}
 */
function playerRatingCentsFromRecords(records) {
  const picked = [];
  for (const record of Array.isArray(records) ? records : []) {
    if (!record) continue;
    const raw = chartRatingRaw(record.score, record.chartConstant);
    const value = truncateRating(raw);
    // 负收益谱面(低定数 + 低分)不参与 b50: 固定分母下它比空位还差。
    if (value > 0) picked.push({ raw, cents: Math.round(value * 100) });
  }
  picked.sort((left, right) => right.raw - left.raw);
  return picked
    .slice(0, RATING_ENTRY_LIMIT)
    .reduce((sum, entry) => sum + entry.cents, 0);
}

/**
 * b50 点数(rating 单位, 最多 4 位小数): 给 Web / 外部工具用。
 * @param {{score: number, chartConstant: number}[]} records
 * @returns {number}
 */
export function playerRatingPreciseFromRecords(records) {
  return playerRatingCentsFromRecords(records) / 5000; // cents / 100 / 50
}

/**
 * b50 内部整数(×100): 给握手 / DB / 游戏 UI 用。
 * @param {{score: number, chartConstant: number}[]} records
 * @returns {number}
 */
export function playerRatingFromRecords(records) {
  return Math.round(playerRatingCentsFromRecords(records) / 50);
}
