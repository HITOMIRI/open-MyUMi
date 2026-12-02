import { afterEach, describe, expect, it, vi } from 'vitest';

import { apiFetch, ApiError } from './api';

describe('apiFetch', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('throws a typed API error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: false,
        status: 409,
        json: async () => ({ error: { code: 'card_already_owned', message: 'already owned' } }),
      })),
    );
    await expect(apiFetch('/api/v1/cards')).rejects.toMatchObject({
      name: 'ApiError',
      status: 409,
      code: 'card_already_owned',
    } satisfies Partial<ApiError>);
  });

  it('returns parsed JSON', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => ({
        ok: true,
        status: 200,
        json: async () => ({ ok: true }),
      }) as Response);
    vi.stubGlobal('fetch', fetchMock);
    await expect(apiFetch<{ ok: true }>('/api/v1/health', { method: 'POST' })).resolves.toEqual({
      ok: true,
    });
    const headers = fetchMock.mock.calls[0]?.[1]?.headers as Headers;
    expect(headers.has('Content-Type')).toBe(false);
  });
});
