export interface WebUser {
  id: string;
  email: string;
  role: string;
}

export interface Card {
  id: string;
  cardUid: string;
  cardUidDisplay: string;
  label: string;
  disabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ApiErrorBody {
  error?: {
    code?: string;
    message?: string;
  };
}

export interface PlayRecordItem {
  id: string;
  musicId: string;
  musicTitle: string;
  musicDiff: number;
  score: number;
  grade: string;
  playedAt: string;
  isClear: boolean;
  isNewRecord: boolean;
  chartConstant: number;
}

export interface ScoreRecordItem {
  musicId: string;
  musicTitle: string;
  musicDiff: number;
  score: number;
  grade: string;
  flags: number;
  chartConstant: number;
  playCount: number;
  updatedAt: string;
}

export interface RatingEntry {
  musicId: string;
  musicTitle: string;
  musicDiff: number;
  score: number;
  grade: string;
  chartConstant: number;
  playCount: number;
  updatedAt: string;
  rating: number;
}

export interface PlayerRating {
  playerRating: number;
  playerMaxRating: number;
  playerLevel: number;
  playCount: number;
  total: number;
  entries: RatingEntry[];
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const response = await fetch(path, {
    ...init,
    credentials: 'same-origin',
    headers,
  });
  const body = (await response.json().catch(() => ({}))) as T & ApiErrorBody;
  if (!response.ok) {
    throw new ApiError(
      response.status,
      body.error?.code ?? 'request_failed',
      body.error?.message ?? `请求失败 (${response.status})`,
    );
  }
  return body;
}

export const api = {
  me() {
    return apiFetch<{ user: WebUser }>('/api/v1/me');
  },
  register(email: string, password: string) {
    return apiFetch<{ ok: true }>('/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },
  login(email: string, password: string) {
    return apiFetch<{ user: WebUser }>('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },
  logout() {
    return apiFetch<{ ok: true }>('/api/v1/auth/logout', { method: 'POST' });
  },
  verifyEmail(token: string) {
    return apiFetch<{ ok: true }>('/api/v1/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token }),
    });
  },
  forgotPassword(email: string) {
    return apiFetch<{ ok: true }>('/api/v1/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },
  resetPassword(token: string, password: string) {
    return apiFetch<{ ok: true }>('/api/v1/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token, password }),
    });
  },
  listCards() {
    return apiFetch<{ cards: Card[] }>('/api/v1/cards');
  },
  addCard(cardUid: string, label: string) {
    return apiFetch<{ card: Card }>('/api/v1/cards', {
      method: 'POST',
      body: JSON.stringify({ cardUid, label }),
    });
  },
  updateCard(cardId: string, input: { label?: string; disabled?: boolean }) {
    return apiFetch<{ card: Card }>(`/api/v1/cards/${encodeURIComponent(cardId)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },
  deleteCard(cardId: string) {
    return apiFetch<{ ok: true }>(`/api/v1/cards/${encodeURIComponent(cardId)}`, {
      method: 'DELETE',
    });
  },
  createQr(cardId: string) {
    return apiFetch<{
      payload: string;
      token: string;
      expiresAt: string;
      statusPath: string;
    }>(`/api/v1/cards/${encodeURIComponent(cardId)}/login-qr`, {
      method: 'POST',
    });
  },
  qrStatus(statusPath: string) {
    return apiFetch<{ status: 'pending' | 'consumed' | 'expired' | 'invalid'; expiresAt?: string }>(
      statusPath,
    );
  },
  listCardPlays(cardId: string, options: { limit?: number; offset?: number } = {}) {
    const query = new URLSearchParams();
    if (options.limit) query.set('limit', String(options.limit));
    if (options.offset) query.set('offset', String(options.offset));
    const suffix = query.size ? `?${query.toString()}` : '';
    return apiFetch<{ total: number; hasMore: boolean; plays: PlayRecordItem[] }>(
      `/api/v1/cards/${encodeURIComponent(cardId)}/plays${suffix}`,
    );
  },
  listCardRecords(cardId: string, options: { limit?: number; offset?: number } = {}) {
    const query = new URLSearchParams();
    if (options.limit) query.set('limit', String(options.limit));
    if (options.offset) query.set('offset', String(options.offset));
    const suffix = query.size ? `?${query.toString()}` : '';
    return apiFetch<{ total: number; hasMore: boolean; records: ScoreRecordItem[] }>(
      `/api/v1/cards/${encodeURIComponent(cardId)}/records${suffix}`,
    );
  },
  getCardRating(cardId: string) {
    return apiFetch<PlayerRating>(`/api/v1/cards/${encodeURIComponent(cardId)}/rating`);
  },
};

export { apiFetch };
