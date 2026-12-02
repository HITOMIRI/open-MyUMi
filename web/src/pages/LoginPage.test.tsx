import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';

import { ThemeProvider } from '../theme/ThemeProvider';
import { LoginPage } from './LoginPage';

vi.mock('../lib/auth', () => ({
  useAuth: () => ({
    setUser: vi.fn(),
  }),
}));

describe('LoginPage', () => {
  it('validates required AntD form fields', async () => {
    render(
      <ThemeProvider>
        <MemoryRouter>
          <LoginPage />
        </MemoryRouter>
      </ThemeProvider>,
    );

    expect(screen.getByRole('heading', { level: 1, name: '登录' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^登\s*录$/ }));
    await waitFor(() => expect(screen.getByText('请输入邮箱')).toBeInTheDocument());
    expect(screen.getByText('请输入密码')).toBeInTheDocument();
  });
});
