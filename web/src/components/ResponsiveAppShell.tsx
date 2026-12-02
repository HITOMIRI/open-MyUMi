import type { PropsWithChildren } from 'react';

import { EfShell } from './ef/EfShell';

export { pageTitleFor } from './ef/EfShell';

export function ResponsiveAppShell({ children }: PropsWithChildren) {
  return <EfShell>{children}</EfShell>;
}
