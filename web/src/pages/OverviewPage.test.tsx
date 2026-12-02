import { render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

const testState = vi.hoisted(() => ({
  listCards: vi.fn(),
  listCardPlays: vi.fn(),
  getCardRating: vi.fn(),
}));

vi.mock('../components/ResponsiveAppShell', () => ({
  ResponsiveAppShell: ({ children }: { children: ReactNode }) => children,
}));

vi.mock('../components/ef/scramble', () => ({ settleReadouts: vi.fn() }));

vi.mock('../lib/auth', () => ({
  useAuth: () => ({
    user: { id: 'user-1', email: 'user@example.com', role: 'user' },
    loading: false,
    setUser: vi.fn(),
    refresh: vi.fn(),
  }),
}));

vi.mock('../lib/api', async (importOriginal) => {
  const original = await importOriginal<typeof import('../lib/api')>();
  return { ...original, api: testState };
});

import { OverviewPage } from './OverviewPage';

function seed() {
  testState.listCards.mockResolvedValue({
    cards: [
      {
        id: 'card-1',
        cardUid: '0123456789ABCDEF0123',
        cardUidDisplay: '0123-4567-89AB-CDEF-0123',
        label: '主力卡',
        disabled: false,
        createdAt: '2026-09-01T00:00:00.000Z',
        updatedAt: '2026-09-01T00:00:00.000Z',
      },
      {
        id: 'card-2',
        cardUid: '11112222333344445555',
        cardUidDisplay: '1111-2222-3333-4444-5555',
        label: '副卡',
        disabled: true,
        createdAt: '2026-09-08T00:00:00.000Z',
        updatedAt: '2026-09-08T00:00:00.000Z',
      },
    ],
  });
  testState.listCardPlays.mockResolvedValue({
    total: 1,
    hasMore: false,
    plays: [
      {
        id: 'play-1',
        musicId: '2999',
        musicTitle: 'Song A',
        musicDiff: 3,
        score: 1_000_000,
        grade: 'SS',
        playedAt: '2026-09-20T10:00:00.000Z',
        isClear: true,
        isNewRecord: true,
        chartConstant: 14,
      },
    ],
  });
  testState.getCardRating.mockResolvedValue({
    playerRating: 1435,
    playerMaxRating: 1459,
    playerLevel: 41,
    playCount: 121,
    total: 60,
    entries: [
      {
        musicId: '2999',
        musicTitle: 'Song A',
        musicDiff: 3,
        score: 1_000_000,
        grade: 'SS',
        chartConstant: 14,
        playCount: 5,
        updatedAt: '2026-09-20T10:00:00.000Z',
        rating: 17.55,
      },
    ],
  });
}

describe('OverviewPage', () => {
  it('renders the account readings, module directory, and recent plays', async () => {
    seed();

    render(<OverviewPage />);

    expect(await screen.findByText('主力卡')).toBeInTheDocument();
    expect(screen.getByText('14.35')).toBeInTheDocument();
    expect(screen.getAllByText('记录').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Rating').length).toBeGreaterThan(0);
    expect(await screen.findByText('Song A')).toBeInTheDocument();
    await waitFor(() => expect(testState.getCardRating).toHaveBeenCalledWith('card-1'));
  });
});
