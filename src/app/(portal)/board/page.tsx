import type { Metadata } from 'next';
import { accessTo, labelOf } from '@/app/routes';
import { getApplicationTotals } from '@/modules/membership';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { Card } from '@/ui/card';
import { StatusList } from '@/ui/status-list';

export const metadata: Metadata = { title: labelOf('/board') };

/** Totals only. Never pass a personal record to this page. */
export default async function BoardPage() {
  const actor = await requirePermission(...accessTo('/board'));
  const applications = await getApplicationTotals(getDatabase(), actor);
  return (
    <>
      <h1 className="text-title">{labelOf('/board')}</h1>
      <p className="max-w-prose">Only totals appear here, never individual records.</p>
      <Card title="Membership applications">
        <p>The Membership Director decides on applications. These are the results so far.</p>
        <dl className="divide-line mt-3 divide-y">
          {applications.map(({ label, count }) => (
            <div key={label} className="flex justify-between gap-4 py-2">
              <dt>{label}</dt>
              <dd className="text-ink font-semibold tabular-nums">{count}</dd>
            </div>
          ))}
        </dl>
      </Card>
      <Card title="Other totals">
        <StatusList
          items={['Membership', 'Renewals', 'Payments', 'Events and certificates']}
          status="No data yet"
        />
      </Card>
    </>
  );
}
