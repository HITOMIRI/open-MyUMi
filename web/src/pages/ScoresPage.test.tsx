import { App as AntApp } from 'antd';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

const testState = vi.hoisted(() => ({
  listCards: vi.fn(),
  listCardPlays: vi.fn(),
  listCardRecords: vi.fn(),
}));

vi.mock('../components/ResponsiveAppShell', () => ({
  ResponsiveAppShell: ({ children }: { children: ReactNode }) => children,
}));

vi.mock('../lib/api', async (importOriginal) => {
  const original = await importOriginal<typeof import('../lib/api')>();
  return {
    ...original,
    api: {
      listCards: testState.listCards,
      listCardPlays: testState.listCardPlays,
      listCardRecords: testState.listCardRecords,
    },
  };
});

import { ScoresPage } from './ScoresPage';

describe('ScoresPage', () => {
  it('shows recent plays and switches to the full records list', async () => {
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
    testState.listCardRecords.mockResolvedValue({
      total: 1,
      hasMore: false,
      records: [
        {
          musicId: '2999',
          musicTitle: 'Song A',
          musicDiff: 3,
          score: 1_000_000,
          grade: 'SS',
          flags: 1,
          chartConstant: 14,
          playCount: 2,
          updatedAt: '2026-09-20T10:00:00.000Z',
        },
      ],
    });

    render(
      <AntApp>
        <ScoresPage />
      </AntApp>,
    );

    expect(await screen.findByText('Song A')).toBeInTheDocument();
    expect(testState.listCardPlays).toHaveBeenCalledWith('card-1', { limit: 50, offset: 0 });

    fireEvent.click(screen.getByRole('radio', { name: /全部记录/ }));
    await waitFor(() =>
      expect(testState.listCardRecords).toHaveBeenCalledWith('card-1', { limit: 100, offset: 0 }),
    );
  });
});
