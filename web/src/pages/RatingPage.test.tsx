import { App as AntApp } from 'antd';
import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

const testState = vi.hoisted(() => ({
  listCards: vi.fn(),
  getCardRating: vi.fn(),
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
      getCardRating: testState.getCardRating,
    },
  };
});

import { RatingPage } from './RatingPage';

describe('RatingPage', () => {
  it('renders the b50 summary and entries', async () => {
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
    testState.getCardRating.mockResolvedValue({
      playerRating: 1652,
      playerMaxRating: 1700,
      playerLevel: 42,
      playCount: 120,
      total: 3,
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
          rating: 15,
        },
      ],
    });

    render(
      <AntApp>
        <RatingPage />
      </AntApp>,
    );

    // 表格与手机记录行都会渲染这首曲目（CSS 负责只显示一份）
    expect((await screen.findAllByText('Song A')).length).toBeGreaterThan(0);
    expect(testState.getCardRating).toHaveBeenCalledWith('card-1');
    const text = document.body.textContent ?? '';
    expect(text).toContain('16.52');
    expect(text).toContain('17.00');
    expect(text).toContain('15.00');
  });
});
