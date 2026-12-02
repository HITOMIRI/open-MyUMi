const CARD_UID_RE = /^[0-9A-F]{20}$/;

export function normalizeCardUid(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const normalized = value.replace(/[\s-]/g, '').toUpperCase();
  return CARD_UID_RE.test(normalized) ? normalized : null;
}

export function isCardUid(value: unknown): value is string {
  return typeof value === 'string' && CARD_UID_RE.test(value);
}

export function cardUidDisplay(uid: string): string {
  const normalized = normalizeCardUid(uid);
  if (!normalized) return '';
  return normalized.match(/.{1,4}/g)?.join('-') ?? normalized;
}

export function cardUidLabel(uid: string): string {
  const normalized = normalizeCardUid(uid);
  if (!normalized) return '';
  return `AIME ${normalized.slice(-8)}`;
}
