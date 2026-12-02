import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  getCardRating: vi.fn(),
}));

vi.mock('./api', () => ({ api: state }));

import type { Card } from './api';
import { OVERVIEW_CARD_LIMIT, loadCardOverview } from './network-overview';

function card(id: string): Card {
  return {
    id,
    cardUid: '0123456789ABCDEF0123',
    cardUidDisplay: '0123-4567-89AB-CDEF-0123',
    label: id,
    disabled: false,
    createdAt: '2026-09-01T00:00:00.000Z',
    updatedAt: '2026-09-01T00:00:00.000Z',
  };
}

describe('loadCardOverview', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('keeps working cards when another card rating request fails', async () => {
    state.getCardRating
      .mockResolvedValueOnce({ playerRating: 1435, entries: [] })
      .mockRejectedValueOnce(new Error('boom'));

    const result = await loadCardOverview([card('card-1'), card('card-2')]);

    expect(result[0]?.rating).toEqual({ playerRating: 1435, entries: [] });
    expect(result[1]?.rating).toBeNull();
  });

  it('stops after the overview card limit', async () => {
    state.getCardRating.mockResolvedValue({ playerRating: 1, entries: [] });

    const cards = Array.from({ length: OVERVIEW_CARD_LIMIT + 3 }, (_, index) => card(`card-${index}`));
    const result = await loadCardOverview(cards);

    expect(result).toHaveLength(OVERVIEW_CARD_LIMIT);
    expect(state.getCardRating).toHaveBeenCalledTimes(OVERVIEW_CARD_LIMIT);
  });
});
