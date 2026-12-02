import { App as AntApp } from 'antd';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const testState = vi.hoisted(() => ({
  listCards: vi.fn(),
  createQr: vi.fn(),
  qrStatus: vi.fn(),
  updateCard: vi.fn(),
}));

vi.mock('../components/ResponsiveAppShell', () => ({
  ResponsiveAppShell: ({ children }: { children: ReactNode }) => children,
}));

vi.mock('../components/ef/scramble', () => ({ settleReadouts: vi.fn() }));

vi.mock('../lib/api', async (importOriginal) => {
  const original = await importOriginal<typeof import('../lib/api')>();
  return { ...original, api: testState };
});

import { CardsPage } from './CardsPage';

const card = {
  id: 'card-1',
  cardUid: '0123456789ABCDEF0123',
  cardUidDisplay: '0123-4567-89AB-CDEF-0123',
  label: '主力卡',
  disabled: false,
  createdAt: '2026-09-01T00:00:00.000Z',
  updatedAt: '2026-09-01T00:00:00.000Z',
};

beforeEach(() => {
  vi.clearAllMocks();
  testState.listCards.mockResolvedValue({ cards: [card] });
  testState.createQr.mockResolvedValue({
    payload: 'myumi://login?token=0123456789abcdef0123456789abcdef',
    token: 'token-1',
    expiresAt: new Date(Date.now() + 120_000).toISOString(),
    statusPath: '/api/v1/cards/card-1/login-qr/status',
  });
  testState.qrStatus.mockResolvedValue({ status: 'pending' });
});

describe('CardsPage', () => {
  it('shows the sign-in QR code, UID and expiry, then closes the dialog', async () => {
    render(
      <AntApp>
        <CardsPage />
      </AntApp>,
    );

    fireEvent.click(await screen.findByRole('button', { name: '扫码登录' }));

    const dialog = within(await screen.findByRole('dialog', { name: '扫码登录' }));
    expect(dialog.getByText('等待扫描')).toBeInTheDocument();
    expect(dialog.getByText(/剩余 \d+ 秒/, { selector: 'p.ef-field' }))
      .toHaveTextContent(card.cardUidDisplay);
    expect(dialog.getByRole('img', { name: '登录二维码' })).toBeInTheDocument();
    expect(dialog.getByRole('button', { name: '刷新二维码' })).toBeInTheDocument();
    expect(dialog.getByRole('progressbar', { name: '二维码剩余有效期' })).toBeInTheDocument();

    fireEvent.click(dialog.getByRole('button', { name: '关闭' }));

    await waitFor(() => expect(screen.queryByText('等待扫描')).not.toBeInTheDocument());
  });
});
