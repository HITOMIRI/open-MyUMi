import { useEffect, useState, type PropsWithChildren } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';

import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useResponsiveLayout } from '../../lib/responsive';
import { ThemeControl } from '../../theme/ThemeControl';
import { EfDialog } from './EfDialog';

const NAV = [
  { to: '/overview', zh: '总览', en: 'Overview' },
  { to: '/cards', zh: '卡片', en: 'Cards' },
  { to: '/scores', zh: '记录', en: 'Records' },
  { to: '/rating', zh: 'Rating', en: 'Rating' },
] as const;

/** Page name for the phone top bar. */
export function pageTitleFor(pathname: string): string {
  return NAV.find((item) => pathname.startsWith(item.to))?.zh ?? '总览';
}

function Brand() {
  return (
    <span className="brand">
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
    </span>
  );
}

export function EfShell({ children }: PropsWithChildren) {
  const { user, setUser } = useAuth();
  const { isMobile } = useResponsiveLayout();
  const location = useLocation();
  const navigate = useNavigate();
  const [moreOpen, setMoreOpen] = useState(false);
  const title = pageTitleFor(location.pathname);

  useEffect(() => {
    setMoreOpen(false);
  }, [location.pathname]);

  const logout = async () => {
    await api.logout().catch(() => {});
    setUser(null);
    navigate('/login');
  };

  return (
    <div className="ef ef-contours app">
      <div className="app-head">
        <div className="ef-tri" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
        <header className="ef-cmdbar">
          <Brand />
          <nav aria-label="主导航">
            {NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                aria-current={location.pathname.startsWith(item.to) ? 'page' : undefined}
              >
                {item.zh}
                <small>{item.en}</small>
              </NavLink>
            ))}
          </nav>
          <div className="util">
            <span className="util-email">{user?.email}</span>
            {!isMobile ? <ThemeControl /> : null}
            <button className="ef-btn small" type="button" onClick={logout}>
              退出
            </button>
          </div>
          <span className="m-title">{title}</span>
          {isMobile ? (
            <button className="ef-btn small m-more" type="button" onClick={() => setMoreOpen(true)}>
              更多
            </button>
          ) : null}
        </header>
      </div>

      <main className="app-content">{children}</main>

      {isMobile ? (
        <nav className="ef-tabbar" aria-label="主导航">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              aria-current={location.pathname.startsWith(item.to) ? 'page' : undefined}
            >
              <small>{item.en}</small>
              {item.zh}
            </NavLink>
          ))}
        </nav>
      ) : null}

      {isMobile ? (
        <EfDialog open={moreOpen} onClose={() => setMoreOpen(false)} variant="drawer" labelledBy="more-title">
          <div className="grab" aria-hidden="true" />
          <header className="ef-pair" id="more-title">
            <span className="ef-eyebrow slash">More</span>
            <span>更多</span>
          </header>
          <div className="more-theme">
            <ThemeControl block />
          </div>
          <p className="more-email ef-field">{user?.email}</p>
          <button className="ef-act" type="button" onClick={logout}>
            <span>退出登录</span>
          </button>
          <div className="ef-actions">
            <button className="ef-btn" type="button" onClick={() => setMoreOpen(false)}>
              取消
            </button>
          </div>
        </EfDialog>
      ) : null}
    </div>
  );
}
