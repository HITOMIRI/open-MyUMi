import { Grid } from 'antd';

export interface ResponsiveLayout {
  isMobile: boolean;
  isTablet: boolean;
  isDesktop: boolean;
}

export function resolveResponsiveLayout(
  screens: Record<string, boolean | undefined>,
  fallbackMobile = false,
): ResponsiveLayout {
  const isMobile = screens.md === undefined ? fallbackMobile : !screens.md;
  const isDesktop = !isMobile && screens.xl === true;
  return {
    isMobile,
    isTablet: !isMobile && !isDesktop,
    isDesktop,
  };
}

export function useResponsiveLayout(): ResponsiveLayout {
  const screens = Grid.useBreakpoint();
  const fallbackMobile =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 767px)').matches
      : false;
  return resolveResponsiveLayout(screens, fallbackMobile);
}
