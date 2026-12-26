import type { Metadata } from 'next';
import Link from 'next/link';
import { formatTime } from '@/app/format';
import { approvalKindNames, approvalResults } from '@/app/record-words';
import { accessTo, labelOf } from '@/app/routes';
import {
  approvalAreas,
  isLinkable,
  listApprovals,
  minutesOpen,
  readFilter,
} from '@/modules/governance';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import type { SearchParams } from '@/ui/queue-state';
import { Chip } from '@/ui/status';
import { Table } from '@/ui/table';
import { link, NothingFound, NotOpen, Pages, RecordSearch } from '../parts';

const path = '/staff/governance/approvals';
export const metadata: Metadata = { title: labelOf(path) };
const officeName = (role: string) => {
  const words = role.replaceAll('_', ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
};

export default async function ApprovalsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const actor = await requirePermission(...accessTo(path));
  const filter = readFilter(await searchParams, approvalAreas);
  const found = minutesOpen() ? await listApprovals(getDatabase(), actor, filter) : null;
  return (
    <>
      <p>
        <Link href="/staff/governance" className={link}>
          Back to {labelOf('/staff/governance')}
        </Link>
      </p>
      <h1 className="text-title">{labelOf(path)}</h1>
      {!found ? (
        <NotOpen />
      ) : (
        <>
          <p className="max-w-prose">
            Decisions that people made in the portal itself. Names, evidence and reasons stay with
            each record, for the staff who may open it.
          </p>
          <RecordSearch
            path={path}
            title="Approvals"
            hint="Number of the approval."
            filter={filter}
            status={{ label: 'Area', options: approvalAreas.map((area) => [area, area] as const) }}
          />
          {found.rows.length > 0 ? (
            <Table
              caption={`Approvals: ${found.total}`}
              rows={found.rows}
              rowKey={(row) => row.id}
              empty=""
              columns={[
                { header: 'Number', cell: (row) => row.number },
                { header: 'Area', cell: (row) => row.area },
                { header: 'About', cell: (row) => approvalKindNames[row.kind] ?? row.kind },
                {
                  header: 'Result',
                  cell: (row) => {
                    const [tone, words] = approvalResults[row.result];
                    return <Chip tone={tone}>{words}</Chip>;
                  },
                },
                { header: 'Decided by', cell: (row) => officeName(row.office) },
                { header: 'When', cell: (row) => formatTime(row.at) },
                {
                  header: 'Can be joined to a decision',
                  cell: (row) => (isLinkable(row.kind) ? 'Yes' : 'No'),
                },
              ]}
            />
          ) : (
            <NothingFound path={path} filter={filter}>
              No approvals yet
            </NothingFound>
          )}
          <Pages path={path} title="Approvals" filter={filter} total={found.total} />
        </>
      )}
    </>
  );
}
