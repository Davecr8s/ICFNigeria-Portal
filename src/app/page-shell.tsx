import { connection } from 'next/server';
import type { ReactNode } from 'react';
import { getEnv } from '@/platform/config/env';
import { Shell } from '@/ui/shell';
import type { MenuItem } from '@/ui/site-menu';
import { eventsLink } from './events/events-link';
import { joinLink } from './join/join-link';
import { LastAction } from './last-action';
import { LoadingNotice } from './loading-notice';

/** The standard page frame. Links appear once ICF Nigeria's address for them is configured. */
export async function PageShell({
  children,
  actions,
  edgeToEdge,
}: {
  children: ReactNode;
  actions?: ReactNode;
  edgeToEdge?: boolean;
}) {
  await connection();
  const env = getEnv();
  const website: MenuItem[] = env.WEBSITE_URL
    ? [{ label: 'ICF Nigeria website', href: env.WEBSITE_URL }]
    : [];
  const events = eventsLink(env);
  const apply = joinLink(env);
  const visitor: MenuItem[] = [
    { label: 'How to join', href: '/#how-to-join' },
    ...(apply ? [{ label: 'Apply for Membership', href: apply }] : []),
    ...(events ? [{ label: 'Events', href: events }] : []),
    ...website,
    { label: 'Sign in', href: '/sign-in' },
  ];
  return (
    <Shell
      menu={actions ? undefined : visitor}
      actions={actions}
      footer={[
        ...website,
        { label: 'Support', href: '/support' },
        { label: 'Terms & Conditions', href: '/terms-and-conditions' },
        { label: 'Privacy', href: '/privacy' },
      ]}
      owner="ICF Nigeria"
      edgeToEdge={edgeToEdge}
    >
      <LoadingNotice />
      <LastAction />
      {children}
    </Shell>
  );
}
