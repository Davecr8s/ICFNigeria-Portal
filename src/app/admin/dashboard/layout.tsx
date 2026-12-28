import type { ReactNode } from 'react';
import { menuFor } from '@/app/routes';
import { getActor } from '@/platform/auth/access';
import { WebsiteFrame } from '@/website/frame';
import { SessionWatch } from '../../session-watch';
import { SignOutButton } from '../../sign-out-button';
import { DashboardTabs } from './tabs';

/** The frame around the dashboard. It grants nothing: every page inside checks access for itself. */
export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const actor = await getActor();
  return (
    <WebsiteFrame
      admin={{ signOut: <SignOutButton label="Sign Out" to="/admin" /> }}
      footer="small"
    >
      <SessionWatch />
      <div className="grid gap-8 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-14">
        {actor && <DashboardTabs tools={menuFor(actor)} />}
        <div className="grid min-w-0 content-start gap-10">{children}</div>
      </div>
    </WebsiteFrame>
  );
}
