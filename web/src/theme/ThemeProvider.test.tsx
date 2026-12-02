import { theme as antdTheme } from 'antd';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ThemeControl } from './ThemeControl';
import { THEME_STORAGE_KEY, ThemeProvider, useTheme } from './ThemeProvider';

function Probe() {
  const { mode, effectiveTheme } = useTheme();
  const { token } = antdTheme.useToken();
  return (
    <div>
      <span data-testid="mode">{mode}</span>
      <span data-testid="effective">{effectiveTheme}</span>
      <span data-testid="primary" style={{ color: token.colorTextLightSolid, background: token.colorPrimary }} />
      <ThemeControl />
    </div>
  );
}

function installMatchMedia(initialDark: boolean) {
  const listeners = new Set<(event: MediaQueryListEvent) => void>();
  const query: any = {
    matches: initialDark,
    media: '(prefers-color-scheme: dark)',
    onchange: null,
    addEventListener(_type: string, listener: (event: MediaQueryListEvent) => void) {
      listeners.add(listener);
    },
    removeEventListener(_type: string, listener: (event: MediaQueryListEvent) => void) {
      listeners.delete(listener);
    },
    addListener(listener: (event: MediaQueryListEvent) => void) {
      listeners.add(listener);
    },
    removeListener(listener: (event: MediaQueryListEvent) => void) {
      listeners.delete(listener);
    },
    dispatchEvent() {
      return false;
    },
  };
  vi.spyOn(window, 'matchMedia').mockReturnValue(query);
  return {
    emit(dark: boolean) {
      query.matches = dark;
      for (const listener of listeners) listener({ matches: dark } as MediaQueryListEvent);
    },
  };
}

describe('ThemeProvider', () => {
  const themeColors = ['light', 'dark'].map((mode) => {
    const meta = document.createElement('meta');
    meta.name = 'theme-color';
    meta.media = `(prefers-color-scheme: ${mode})`;
    return meta;
  });

  beforeEach(() => {
    localStorage.clear();
    document.head.append(...themeColors);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.documentElement.removeAttribute('data-theme');
    themeColors.forEach((meta) => meta.remove());
  });

  it('follows the system theme by default and reacts to changes', async () => {
    const media = installMatchMedia(true);
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
    expect(screen.getByTestId('mode')).toHaveTextContent('system');
    expect(screen.getByTestId('effective')).toHaveTextContent('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(themeColors.map((meta) => meta.content)).toEqual(['#0B1824', '#0B1824']);
    expect(screen.getByTestId('primary')).toHaveStyle({ background: '#42D8FF', color: '#071D2B' });

    media.emit(false);
    await waitFor(() => expect(screen.getByTestId('effective')).toHaveTextContent('light'));
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(themeColors.map((meta) => meta.content)).toEqual(['#F2F9FD', '#F2F9FD']);
    expect(screen.getByTestId('primary')).toHaveStyle({ background: '#0A7DB2', color: '#FFFFFF' });
  });

  it('persists a manual theme override', async () => {
    installMatchMedia(true);
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
    fireEvent.click(screen.getByText('浅色'));
    await waitFor(() => expect(screen.getByTestId('mode')).toHaveTextContent('light'));
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
    expect(screen.getByTestId('effective')).toHaveTextContent('light');
  });

  it('restores a saved theme on startup', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    installMatchMedia(false);
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
    expect(screen.getByTestId('mode')).toHaveTextContent('dark');
    expect(screen.getByTestId('effective')).toHaveTextContent('dark');
  });
});
