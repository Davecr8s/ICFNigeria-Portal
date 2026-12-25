import type { Metadata } from 'next';
import { accessTo, labelOf } from '@/app/routes';
import { requirePermission } from '@/platform/auth/access';
import type { SearchParams } from '@/ui/queue-state';
import { FeeSchedules } from '../finance/fees/schedules';

export const metadata: Metadata = { title: labelOf('/staff/fees') };

export default async function FeeApprovalsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const actor = await requirePermission(...accessTo('/staff/fees'));
  return (
    <FeeSchedules
      path="/staff/fees"
      title={labelOf('/staff/fees')}
      actor={actor}
      params={await searchParams}
    />
  );
}
