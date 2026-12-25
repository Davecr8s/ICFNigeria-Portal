import type { Metadata } from 'next';
import Link from 'next/link';
import { accessTo, labelOf } from '@/app/routes';
import { requirePermission } from '@/platform/auth/access';
import { Card } from '@/ui/card';
import type { SearchParams } from '@/ui/queue-state';
import { StatusList } from '@/ui/status-list';
import { Figures, PeriodForm, readChosenPeriod } from '../figures';

const path = '/board';
export const metadata: Metadata = { title: labelOf(path) };

/** Totals only. Never pass a personal record, or a link to one, to this page. */
export default async function BoardPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const actor = await requirePermission(...accessTo(path));
  const { period, wrong } = readChosenPeriod(await searchParams);
  return (
    <>
      <h1 className="text-title">{labelOf(path)}</h1>
      <p className="max-w-prose">
        Only totals appear here, never individual records. Growth and money received are for the
        days you choose. Everything else is as it stands now.
      </p>
      <PeriodForm path={path} period={period} wrong={wrong} />
      <Figures actor={actor} area="board" group="standing" title="Totals" period={period} />
      <p>
        <Link href="/measures" className="text-indigo inline-block py-1 font-semibold underline">
          {labelOf('/measures')}
        </Link>
      </p>
      <Card title="Not in the portal yet">
        <StatusList items={['Events and certificates']} status="No data yet" />
      </Card>
    </>
  );
}
