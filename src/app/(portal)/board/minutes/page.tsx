import type { Metadata } from 'next';
import { DownloadButton } from '@/app/files/download-button';
import { formatDate } from '@/app/format';
import { decisionStatusNames, decisionStatusTones } from '@/app/record-words';
import { accessTo, labelOf } from '@/app/routes';
import {
  listSharedDecisions,
  listSharedMinutes,
  minutesOpen,
  readFilter,
} from '@/modules/governance';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import type { SearchParams } from '@/ui/queue-state';
import { Chip } from '@/ui/status';
import { Table } from '@/ui/table';
import { NothingFound, NotOpen, Pages, RecordSearch } from '../../staff/governance/parts';
import { day } from '../../staff/membership/members/request-card';

const path = '/board/minutes';
export const metadata: Metadata = { title: labelOf(path) };

/** Only what was approved and opened to the Board. */
export default async function BoardMinutesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const actor = await requirePermission(...accessTo(path));
  const filter = readFilter(await searchParams, []);
  if (!minutesOpen())
    return (
      <>
        <h1 className="text-title">{labelOf(path)}</h1>
        <NotOpen />
      </>
    );
  const db = getDatabase();
  const meetings = await listSharedMinutes(db, actor, filter);
  const decisions = await listSharedDecisions(db, actor, filter);
  return (
    <>
      <h1 className="text-title">{labelOf(path)}</h1>
      <p className="max-w-prose">
        Approved minutes that were opened to the Board, and the decisions in them. Please keep them
        to yourself: every download is recorded.
      </p>
      <RecordSearch
        path={path}
        title="Minutes and decisions"
        hint="Meeting, number or decision."
        filter={filter}
      />
      {meetings.rows.length > 0 ? (
        <Table
          caption={`Minutes: ${meetings.total}`}
          rows={meetings.rows}
          rowKey={(row) => row.id}
          empty=""
          columns={[
            { header: 'Meeting', cell: (row) => row.title },
            { header: 'Number', cell: (row) => `${row.reference}, version ${row.version}` },
            { header: 'Held on', cell: (row) => day(row.heldOn) },
            { header: 'Owner', cell: (row) => row.owner },
            { header: 'Approved', cell: (row) => formatDate(row.approvedAt!) },
            {
              header: 'Papers',
              cell: (row) => (
                <div className="grid justify-items-end gap-3 md:justify-items-start">
                  <DownloadButton fileId={row.fileId} name={`the minutes of ${row.title}`} />
                  {row.papers.map((paper) => (
                    <div
                      key={paper.fileId}
                      className="grid justify-items-end gap-1 md:justify-items-start"
                    >
                      <span>{paper.label}</span>
                      <DownloadButton fileId={paper.fileId} name={`${paper.label}, ${row.title}`} />
                    </div>
                  ))}
                </div>
              ),
            },
          ]}
        />
      ) : (
        <NothingFound path={path} filter={filter}>
          No minutes are open to the Board
        </NothingFound>
      )}
      {decisions.rows.length > 0 && (
        <Table
          caption={`Decisions: ${decisions.total}`}
          rows={decisions.rows}
          rowKey={(row) => row.id}
          empty=""
          columns={[
            { header: 'Decision', cell: (row) => row.reference },
            { header: 'Summary', cell: (row) => row.summary },
            { header: 'Decided on', cell: (row) => day(row.decidedOn) },
            { header: 'Minutes', cell: (row) => row.minutesReference },
            { header: 'Owner', cell: (row) => row.owner ?? 'Nobody' },
            { header: 'Version', numeric: true, cell: (row) => row.version },
            {
              header: 'Status',
              cell: (row) => (
                <Chip tone={decisionStatusTones[row.status]}>
                  {decisionStatusNames[row.status]}
                </Chip>
              ),
            },
          ]}
        />
      )}
      <Pages
        path={path}
        title="Minutes and decisions"
        filter={filter}
        total={Math.max(meetings.total, decisions.total)}
      />
    </>
  );
}
