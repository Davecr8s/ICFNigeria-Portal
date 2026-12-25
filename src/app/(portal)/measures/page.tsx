import type { Metadata } from 'next';
import { accessTo, labelOf } from '@/app/routes';
import { measures, readMeasures, type Measure, type MeasureValue } from '@/modules/reporting';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import type { SearchParams } from '@/ui/queue-state';
import { Alert } from '@/ui/status';
import { Table } from '@/ui/table';
import { PeriodForm, periodWords, readChosenPeriod } from '../figures';

const path = '/measures';
export const metadata: Metadata = { title: labelOf(path) };

function show(value: MeasureValue) {
  if (!value) return 'No records yet';
  if (value.kind === 'days')
    return `${value.days} ${value.days === 1 ? 'day' : 'days'}, from ${value.of} ${value.of === 1 ? 'record' : 'records'}`;
  return `${Math.round((value.part / value.whole) * 1000) / 10}% (${value.part} of ${value.whole})`;
}

/** Totals only. A value comes from real records, or the page says why there is none. */
export default async function MeasuresPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const actor = await requirePermission(...accessTo(path));
  const { period, wrong } = readChosenPeriod(await searchParams);
  const values = await readMeasures(getDatabase(), actor, period);
  const about = (row: Measure) =>
    row.missing ? 'Not measured' : row.period === 'now' ? 'Now' : periodWords(period);
  return (
    <>
      <h1 className="text-title">{labelOf(path)}</h1>
      <p className="max-w-prose">
        How ICF Nigeria will see whether the portal helps, as listed in the proposal. The values
        come from the records in this portal.
      </p>
      <Alert tone="info" title="No starting value or target has been agreed">
        The owner of each measure proposes both, and ICF Nigeria decides (D29). The portal does not
        suggest numbers.
      </Alert>
      <PeriodForm path={path} period={period} wrong={wrong} />
      <Table
        caption="Measures"
        rows={[...measures]}
        rowKey={(row) => row.key}
        empty=""
        columns={[
          {
            header: 'Measure',
            cell: (row) => (
              <>
                {row.label}
                <span className="text-muted mt-1 block text-sm font-normal">{row.means}</span>
              </>
            ),
          },
          { header: 'Owner', cell: (row) => <span className="wrap-normal">{row.owner}</span> },
          { header: 'Period', cell: (row) => <span className="wrap-normal">{about(row)}</span> },
          { header: 'Value', cell: (row) => row.missing ?? show(values[row.key]) },
          { header: 'Starting value and target', cell: () => 'Not agreed yet' },
        ]}
      />
    </>
  );
}
