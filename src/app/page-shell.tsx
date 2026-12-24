import { connection } from 'next/server';
import type { ReactNode } from 'react';
import { getEnv } from '@/platform/config/env';
import { Shell } from '@/ui/shell';
import type { MenuItem } from '@/ui/site-menu';

/** The standard page frame. Links appear once ICF Nigeria's address for them is configured. */
export async function PageShell({
  children,
  actions,
}: {
  children: ReactNode;
  actions?: ReactNode;
}) {
  await connection();
  const env = getEnv();
  const website: MenuItem[] = env.WEBSITE_URL
    ? [{ label: 'ICF Nigeria website', href: env.WEBSITE_URL }]
    : [];
  const visitor: MenuItem[] = [
    { label: 'How to join', href: '/#how-to-join' },
    ...(env.EVENTS_URL ? [{ label: 'Events', href: env.EVENTS_URL }] : []),
    ...website,
    { label: 'Sign in', href: '/sign-in' },
  ];
  return (
    <Shell
      menu={actions ? undefined : visitor}
      actions={actions}
      footer={[
        ...website,
        { label: 'Support', href: env.SUPPORT_URL },
        { label: 'Privacy', href: env.PRIVACY_URL },
      ]}
    >
      {children}
    </Shell>
  );
}
