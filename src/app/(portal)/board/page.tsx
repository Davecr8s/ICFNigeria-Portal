import type { Metadata } from 'next';
import { accessTo, labelOf } from '@/app/routes';
import { requirePermission } from '@/platform/auth/access';
import { Card } from '@/ui/card';
import { PageState } from '@/ui/page-state';
import { StatusList } from '@/ui/status-list';

export const metadata: Metadata = { title: labelOf('/board') };

/** Totals only. Never pass a personal record to this page. */
export default async function BoardPage() {
  await requirePermission(...accessTo('/board'));
  return (
    <>
      <h1 className="text-title">{labelOf('/board')}</h1>
      <PageState kind="notOpen" title="Board figures are not open yet">
        Only totals will appear here, never individual records.
      </PageState>
      <Card title="Totals">
        <StatusList
          items={['Membership', 'Renewals', 'Payments', 'Events and certificates']}
          status="No data yet"
        />
      </Card>
    </>
  );
}
