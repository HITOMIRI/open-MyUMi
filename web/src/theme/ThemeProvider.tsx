import { App as AntApp, ConfigProvider, theme as antdTheme } from 'antd';
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react';

export type ThemeMode = 'system' | 'light' | 'dark';
export type EffectiveTheme = 'light' | 'dark';

const THEME_STORAGE_KEY = 'myumi-theme-mode';
const DARK_QUERY = '(prefers-color-scheme: dark)';

// Match styles/ef/hitomiri.css. Ant Design derives its semantic colors from hex values.
const PALETTE = {
  light: {
    paper: '#F2F9FD',
    panel: '#FFFFFF',
    elevated: '#FFFFFF',
    ink: '#10283A',
    ink2: '#4D6D82',
    rule: '#C2DCEB',
    chip: '#E3F2FA',
    primary: '#0A7DB2',
    primaryHover: '#086B9A',
    primaryText: '#FFFFFF',
    signal: '#28D2FA',
    onSignal: '#072030',
    warning: '#D4A300',
    error: '#DC354A',
    onError: '#FFFFFF',
    mask: 'rgb(11 24 36 / 0.56)',
  },
  dark: {
    paper: '#0B1824',
    panel: '#132938',
    elevated: '#183446',
    ink: '#EDF7FC',
    ink2: '#8FB5CB',
    rule: '#25485E',
    chip: '#1B384B',
    primary: '#42D8FF',
    primaryHover: '#7DE5FF',
    primaryText: '#071D2B',
    signal: '#42D8FF',
    onSignal: '#071D2B',
    warning: '#F8DC28',
    error: '#FF768A',
    onError: '#071D2B',
    mask: 'rgb(5 12 20 / 0.72)',
  },
} as const;

const FONT_UI =
  '"Saira Variable", "Saira", "PingFang SC", "HarmonyOS Sans SC", "Microsoft YaHei", "Noto Sans SC", sans-serif';

// Preserve the HITOMIRI signal and status colors after Ant Design derives dark shades.
const darkAlgorithm: typeof antdTheme.darkAlgorithm = (seed) => ({
  ...antdTheme.darkAlgorithm(seed),
  colorPrimary: seed.colorPrimary,
  colorInfo: seed.colorInfo,
  colorError: seed.colorError,
  colorWarning: seed.colorWarning,
});

export function antdTokens(effective: EffectiveTheme) {
  const palette = PALETTE[effective];
  return {
    colorPrimary: palette.primary,
    colorPrimaryHover: palette.primaryHover,
    colorInfo: palette.primary,
    colorLink: palette.primary,
    colorLinkHover: palette.primaryHover,
    colorError: palette.error,
    colorWarning: palette.warning,
    colorText: palette.ink,
    colorTextSecondary: palette.ink2,
    colorTextLightSolid: palette.primaryText,
    colorBgLayout: palette.paper,
    colorBgContainer: palette.panel,
    colorBgElevated: palette.elevated,
    colorBgMask: palette.mask,
    colorFillQuaternary: palette.chip,
    colorBorder: palette.rule,
    colorBorderSecondary: palette.rule,
    borderRadius: 0,
    borderRadiusLG: 0,
    borderRadiusSM: 0,
    boxShadow: 'none',
    boxShadowSecondary: 'none',
    boxShadowTertiary: 'none',
    fontFamily: FONT_UI,
    fontSize: 15,
    controlHeight: 36,
  };
}

interface ThemeContextValue {
  mode: ThemeMode;
  effectiveTheme: EffectiveTheme;
  setMode(mode: ThemeMode): void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function mediaQuery() {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia(DARK_QUERY)
    : null;
}

function systemTheme(): EffectiveTheme {
  return mediaQuery()?.matches ? 'dark' : 'light';
}

function readStoredMode(): ThemeMode {
  try {
    const value = localStorage.getItem(THEME_STORAGE_KEY);
    return value === 'light' || value === 'dark' || value === 'system' ? value : 'system';
  } catch {
    return 'system';
  }
}

function applyDocumentTheme(theme: EffectiveTheme) {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((meta) => {
    meta.content = PALETTE[theme].paper;
  });
}

export function ThemeProvider({ children }: PropsWithChildren) {
  const [mode, setModeState] = useState<ThemeMode>(readStoredMode);
  const [detectedTheme, setDetectedTheme] = useState<EffectiveTheme>(systemTheme);
  const effectiveTheme: EffectiveTheme = mode === 'system' ? detectedTheme : mode;
  const palette = PALETTE[effectiveTheme];

  useEffect(() => {
    const query = mediaQuery();
    if (!query) return;
    const onChange = (event: MediaQueryListEvent) => setDetectedTheme(event.matches ? 'dark' : 'light');
    setDetectedTheme(query.matches ? 'dark' : 'light');
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    applyDocumentTheme(effectiveTheme);
  }, [effectiveTheme]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      mode,
      effectiveTheme,
      setMode(nextMode) {
        setModeState(nextMode);
        try {
          localStorage.setItem(THEME_STORAGE_KEY, nextMode);
        } catch {
          // Private browsing may reject localStorage writes.
        }
      },
    }),
    [effectiveTheme, mode],
  );

  return (
    <ThemeContext.Provider value={value}>
      <ConfigProvider
        theme={{
          algorithm: effectiveTheme === 'dark' ? darkAlgorithm : antdTheme.defaultAlgorithm,
          token: antdTokens(effectiveTheme),
          components: {
            Button: {
              defaultShadow: 'none',
              primaryShadow: 'none',
              dangerShadow: 'none',
              dangerColor: palette.onError,
              defaultHoverBg: palette.chip,
            },
            Modal: {
              contentBg: palette.elevated,
              headerBg: palette.elevated,
            },
            Message: {
              contentBg: '#102A3C',
              colorText: '#EDF7FC',
            },
            Drawer: {
              colorBgElevated: palette.elevated,
            },
            Table: {
              headerBg: palette.chip,
              headerColor: palette.ink2,
              borderColor: palette.rule,
              rowHoverBg: palette.paper,
              rowExpandedBg: palette.paper,
            },
            Tabs: {
              itemColor: palette.ink2,
              itemSelectedColor: palette.primary,
              inkBarColor: palette.signal,
            },
            Select: {
              selectorBg: palette.panel,
              optionActiveBg: palette.chip,
              optionSelectedBg: palette.signal,
              optionSelectedColor: palette.onSignal,
              hoverBorderColor: palette.primary,
              activeBorderColor: palette.primary,
            },
            Input: {
              hoverBorderColor: palette.primary,
              activeBorderColor: palette.primary,
              activeBg: palette.panel,
            },
            Switch: {
              colorPrimary: palette.signal,
              colorPrimaryHover: palette.signal,
              handleBg: palette.onSignal,
              handleShadow: 'none',
            },
            Tag: {
              defaultBg: palette.chip,
              defaultColor: palette.ink,
            },
            Popover: {
              colorBgElevated: palette.elevated,
              colorText: palette.ink,
            },
          },
        }}
      >
        <AntApp>{children}</AntApp>
      </ConfigProvider>
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useTheme must be used inside ThemeProvider');
  return context;
}

export { THEME_STORAGE_KEY };
