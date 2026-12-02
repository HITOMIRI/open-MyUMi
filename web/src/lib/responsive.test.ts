import { describe, expect, it } from 'vitest';

import { resolveResponsiveLayout } from './responsive';

describe('resolveResponsiveLayout', () => {
  it('uses mobile below the md breakpoint', () => {
    expect(resolveResponsiveLayout({ md: false, xl: false })).toEqual({
      isMobile: true,
      isTablet: false,
      isDesktop: false,
    });
  });

  it('uses tablet layout from md to below xl', () => {
    expect(resolveResponsiveLayout({ md: true, xl: false })).toEqual({
      isMobile: false,
      isTablet: true,
      isDesktop: false,
    });
  });

  it('uses desktop layout from xl', () => {
    expect(resolveResponsiveLayout({ md: true, xl: true })).toEqual({
      isMobile: false,
      isTablet: false,
      isDesktop: true,
    });
  });

  it('uses the media fallback before AntD breakpoints initialize', () => {
    expect(resolveResponsiveLayout({}, true).isMobile).toBe(true);
    expect(resolveResponsiveLayout({}, false).isMobile).toBe(false);
  });
});
