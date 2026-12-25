import type { Metadata } from 'next';
import Link from 'next/link';
import { taskWords } from '@/app/event-words';
import { formatDate } from '@/app/format';
import { accessTo, labelOf } from '@/app/routes';
import { listEducationTasks } from '@/modules/education';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { PageState } from '@/ui/page-state';
import { Table } from '@/ui/table';

const path = '/staff/education/attention';
export const metadata: Metadata = { title: labelOf(path) };
const link = 'text-indigo inline-block py-1 font-semibold underline underline-offset-4 wrap-normal';
const shown = 100;

/** What keeps events from being finished, with the next step. It follows no period: old work stays until it is done. */
export default async function AttentionPage() {
  const actor = await requirePermission(...accessTo(path));
  const tasks = await listEducationTasks(getDatabase(), actor);
  return (
    <>
      <p>
        <Link href="/staff/education/reports" className={link}>
          Education reports
        </Link>
      </p>
      <h1 className="text-title">{labelOf(path)}</h1>
      <p className="max-w-prose">
        The oldest comes first. An event shows its first open step. The next one appears once that
        is done.
      </p>
      {tasks.length === 0 ? (
        <PageState kind="empty" title="Nothing needs attention" />
      ) : (
        <Table
          caption={`Open: ${tasks.length}`}
          rows={tasks.slice(0, shown)}
          rowKey={(row) => `${row.kind} ${row.eventId} ${row.certificateId ?? ''}`}
          empty=""
          columns={[
            { header: 'Event', cell: (row) => row.title },
            {
              header: 'What is open',
              cell: (row) => `${taskWords[row.kind].title}${row.count > 1 ? `: ${row.count}` : ''}`,
            },
            {
              header: 'Since',
              cell: (row) => <span className="whitespace-nowrap">{formatDate(row.since)}</span>,
            },
            { header: 'Next step', cell: (row) => taskWords[row.kind].next },
            {
              header: 'Go to',
              cell: (row) => (
                <Link
                  href={taskWords[row.kind].href(row.eventId, row.certificateId)}
                  className={link}
                >
                  {taskWords[row.kind].link}
                  <span className="sr-only"> for {row.title}</span>
                </Link>
              ),
            },
          ]}
        />
      )}
      {tasks.length > shown && (
        <p>
          Showing the {shown} oldest of {tasks.length}. The others follow as these are done.
        </p>
      )}
    </>
  );
}
