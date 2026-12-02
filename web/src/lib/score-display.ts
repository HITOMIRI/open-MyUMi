const DIFFICULTY_LABELS = ['BAS', 'ADV', 'EXP', 'MAS', 'WE', 'ULT'];
const DIFFICULTY_COLORS = ['#187D5D', '#8A6100', '#CB3657', '#7C4BC6', '#0A7DB2', '#10283A'];

export function difficultyLabel(difficulty: number): string {
  return DIFFICULTY_LABELS[difficulty] ?? `D${difficulty}`;
}

export function difficultyTagColor(difficulty: number): string {
  return DIFFICULTY_COLORS[difficulty] ?? '#4D6D82';
}

export function formatScore(score: number): string {
  return Math.max(0, Math.trunc(Number(score) || 0)).toLocaleString('en-US');
}

/** 段位分/增减的统一写法: 正数带 +, 0 与负数原样. */
export function formatSigned(value: number | null | undefined): string {
  if (value === null || value === undefined) return '-';
  const number = Math.trunc(Number(value) || 0);
  return number > 0 ? `+${number}` : String(number);
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return new Intl.DateTimeFormat('zh-CN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

const pad2 = (value: number): string => String(value).padStart(2, '0');

/** Field date for the console: 2026.10.17, local time. */
export function formatFieldDay(value: string | null | undefined): string {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return `${date.getFullYear()}.${pad2(date.getMonth() + 1)}.${pad2(date.getDate())}`;
}

/** Field timestamp for the console: 2026.10.17 12:24, local time. */
export function formatFieldDateTime(value: string | null | undefined): string {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return `${formatFieldDay(value)} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

// Rating 在库里以 ×100 的整数保存(例如 1652 表示 16.52)。
export function formatRating(value: number): string {
  const numeric = Number(value) || 0;
  return (numeric / 100).toFixed(2);
}

export function formatChartConstant(value: number): string {
  const numeric = Number(value) || 0;
  return numeric > 0 ? numeric.toFixed(1) : '-';
}
