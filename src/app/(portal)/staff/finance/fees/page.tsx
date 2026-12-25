import type { Metadata } from 'next';
import { accessTo, labelOf } from '@/app/routes';
import { requirePermission } from '@/platform/auth/access';
import type { SearchParams } from '@/ui/queue-state';
import { FeeSchedules } from './schedules';

export const metadata: Metadata = { title: labelOf('/staff/finance/fees') };

export default async function FeesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const actor = await requirePermission(...accessTo('/staff/finance/fees'));
  return (
    <FeeSchedules
      path="/staff/finance/fees"
      title={labelOf('/staff/finance/fees')}
      actor={actor}
      params={await searchParams}
    />
  );
}
