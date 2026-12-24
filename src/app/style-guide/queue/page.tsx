import type { Metadata } from 'next';
import { connection } from 'next/server';
import { notFound } from 'next/navigation';
import { PageShell } from '@/app/page-shell';
import { getEnv } from '@/platform/config/env';
import { DetailPane } from '@/ui/detail-pane';
import { PageState } from '@/ui/page-state';
import { Queue } from '@/ui/queue';
import { queueHref, readQueueState, type SearchParams } from '@/ui/queue-state';
import { Chip, type Tone } from '@/ui/status';

export const metadata: Metadata = { title: 'Sample queue' };

const path = '/style-guide/queue';
const pageSize = 8;
const tones: Record<string, Tone> = { New: 'info', Waiting: 'warning', Reviewed: 'success' };
const statuses = Object.keys(tones);
const names = ['Ada', 'Bola', 'Chidi', 'Dayo', 'Efe', 'Funmi', 'Gambo'];

// Invented records. Real queues load one page from the database.
const samples = Array.from({ length: 23 }, (_, index) => ({
  id: `SAMPLE-${String(index + 1).padStart(3, '0')}`,
  name: `${names[index % names.length]} Example ${index + 1}`,
  status: statuses[index % statuses.length]!,
}));

export default async function SampleQueuePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await connection();
  if (getEnv().APP_ENV === 'production') notFound();
  const state = readQueueState(await searchParams, statuses);
  const matches = samples.filter(
    (row) =>
      (!state.status || row.status === state.status) &&
      `${row.id} ${row.name}`.toLowerCase().includes(state.q.toLowerCase()),
  );
  const selected = state.item && samples.find((row) => row.id === state.item);
  const closeHref = queueHref(path, state, { item: undefined });
  return (
    <PageShell>
      <h1 className="text-title mb-8">Sample queue</h1>
      <Queue
        path={path}
        title="Sample applications"
        state={state}
        statuses={statuses}
        rows={matches.slice((state.page - 1) * pageSize, state.page * pageSize)}
        total={matches.length}
        pageSize={pageSize}
        rowKey={(row) => row.id}
        rowName={(row) => row.id}
        columns={[
          { header: 'Name', cell: (row) => row.name },
          { header: 'Status', cell: (row) => <Chip tone={tones[row.status]!}>{row.status}</Chip> },
        ]}
        nothingYet="No applications yet"
        detail={
          state.item &&
          (selected ? (
            <DetailPane key={selected.id} title={selected.name} closeHref={closeHref}>
              <dl className="grid gap-4">
                <div>
                  <dt className="text-muted text-sm font-semibold">Reference</dt>
                  <dd className="text-ink">{selected.id}</dd>
                </div>
                <div>
                  <dt className="text-muted text-sm font-semibold">Status</dt>
                  <dd>
                    <Chip tone={tones[selected.status]!}>{selected.status}</Chip>
                  </dd>
                </div>
              </dl>
            </DetailPane>
          ) : (
            <DetailPane key="missing" title="Record not found" closeHref={closeHref}>
              <PageState kind="empty" title="This record does not exist or is not yours to see" />
            </DetailPane>
          ))
        }
      />
    </PageShell>
  );
}
