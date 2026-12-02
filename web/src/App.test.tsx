import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import { App } from './App';

vi.mock('./lib/auth', () => ({
  useAuth: () => ({
    user: { id: 'user-1', email: 'user@example.com', role: 'user' },
    loading: false,
    setUser: vi.fn(),
    refresh: vi.fn(),
  }),
}));

vi.mock('./pages/OverviewPage', () => ({
  OverviewPage: () => <div>overview page</div>,
}));

describe('App routing', () => {
  it('sends the root route to the overview', async () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>,
    );

    expect(await screen.findByText('overview page')).toBeInTheDocument();
  });

  it('sends unknown routes to the overview', async () => {
    render(
      <MemoryRouter initialEntries={['/nope']}>
        <App />
      </MemoryRouter>,
    );

    expect(await screen.findByText('overview page')).toBeInTheDocument();
  });
});
