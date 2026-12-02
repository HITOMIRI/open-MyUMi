import type { PropsWithChildren, ReactNode } from 'react';
import { Link } from 'react-router-dom';

import { ThemeControl } from '../theme/ThemeControl';

export function AuthLayout({
  eyebrow,
  title,
  description,
  footer,
  children,
}: PropsWithChildren<{
  eyebrow?: string;
  title: ReactNode;
  description?: ReactNode;
  footer?: ReactNode;
}>) {
  return (
    <div className="ef ef-contours app">
      <div className="app-head">
        <div className="ef-tri" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
        <header className="ef-cmdbar is-auth">
          <Link className="brand" to="/login">
            <img
              className="brand-icon"
              src="/favicon.svg"
              alt=""
              width={34}
              height={34}
              aria-hidden="true"
            />
            MYUMI
            <small>HITOMIRI Net</small>
          </Link>
          <div className="util">
            <ThemeControl />
          </div>
        </header>
      </div>

      <main className="app-content auth-page">
        <section className="auth-card">
          <header className="auth-head">
            <div className="auth-meta">
              <span className="ef-eyebrow slash">{eyebrow ?? 'Account'}</span>
              <span className="ef-eyebrow auth-net-tag">MYUMI · HITOMIRI</span>
            </div>
            <h1 className="auth-title">{title}</h1>
            {description ? <p className="ef-lede auth-lede">{description}</p> : null}
          </header>

          <div className="auth-body">{children}</div>

          {footer ? <footer className="auth-footer">{footer}</footer> : null}
        </section>
      </main>
    </div>
  );
}
