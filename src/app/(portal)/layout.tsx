import type { ReactNode } from 'react';
import { getActor } from '@/platform/auth/access';
import { getEnv } from '@/platform/config/env';
import { Navigation } from '@/ui/navigation';
import { PageShell } from '../page-shell';
import { menuFor } from '../routes';
import { AccountActions } from '../account/account-actions';

/** The shared frame. It grants nothing: every page inside checks access for itself. */
export default async function PortalLayout({ children }: { children: ReactNode }) {
  const actor = await getActor();
  const items = actor ? menuFor(actor) : [];
  return (
    <PageShell actions={<AccountActions />}>
      {/* Staging says so above every page. */}
      {['development', 'test'].includes(getEnv().APP_ENV) && (
        <p className="border-warning bg-warning-soft text-warning rounded-control mb-6 border px-4 py-2 font-semibold print:mb-2">
          Invented data. This is not the live portal.
        </p>
      )}
      <div className="grid gap-8 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-14 print:block">
        <div className="print:hidden">
          {items.length > 0 && <Navigation label="Your areas" items={items} />}
        </div>
        <div className="gap-stack grid min-w-0 content-start">{children}</div>
      </div>
    </PageShell>
  );
}
