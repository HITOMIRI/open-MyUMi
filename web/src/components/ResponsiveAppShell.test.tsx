import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import { useAuth } from '../lib/auth';
import { ThemeProvider } from '../theme/ThemeProvider';
import { ResponsiveAppShell } from './ResponsiveAppShell';

vi.mock('../lib/auth', () => ({
  useAuth: vi.fn(),
}));

vi.mock('../lib/responsive', () => ({
  useResponsiveLayout: () => ({ isMobile: false, isTablet: false, isDesktop: true }),
}));

function renderShell(pathname: string) {
  return render(
    <ThemeProvider>
      <MemoryRouter initialEntries={[pathname]}>
        <ResponsiveAppShell>
          <div>content</div>
        </ResponsiveAppShell>
      </MemoryRouter>
    </ThemeProvider>,
  );
}

describe('ResponsiveAppShell navigation', () => {
  it('shows the HITOMIRI Net sections and marks the current one', () => {
    vi.mocked(useAuth).mockReturnValue({
      user: { id: 'user-1', email: 'user@example.com', role: 'user' },
      loading: false,
      setUser: vi.fn(),
      refresh: vi.fn(),
    });

    renderShell('/cards');

    expect(screen.getByText('HITOMIRI Net')).toBeInTheDocument();
    expect(screen.getAllByText('总览').length).toBeGreaterThan(0);
    expect(screen.getAllByText('卡片').length).toBeGreaterThan(0);
    expect(screen.getAllByText('记录').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Rating').length).toBeGreaterThan(0);
    // 当前分区带 aria-current
    const current = document.querySelectorAll('[aria-current="page"]');
    expect(current.length).toBeGreaterThan(0);
    expect([...current].some((node) => node.textContent?.includes('卡片'))).toBe(true);
  });
});
