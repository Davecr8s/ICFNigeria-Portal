import type { Metadata } from 'next';
import Link from 'next/link';
import {
  noticeHoldWords,
  noticeKindName,
  noticeOutcomeNames,
  noticeOutcomeTones,
} from '@/app/finance-words';
import { formatTime } from '@/app/format';
import { accessTo, labelOf } from '@/app/routes';
import {
  getNotice,
  listNotices,
  noticeFilters,
  noticePageSize,
  paymentsOpen,
  type NoticeOutcome,
  type NoticeView,
} from '@/modules/finance';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { Card } from '@/ui/card';
import { PageState } from '@/ui/page-state';
import { Queue } from '@/ui/queue';
import { queueHref, readQueueState, type SearchParams } from '@/ui/queue-state';
import { Alert, Chip } from '@/ui/status';
import { Fact } from '../../membership/members/request-card';
import { recheckNoticeAction } from '../payments/actions';
import { Recheck } from '../payments/recheck';

const path = '/staff/finance/notices';
export const metadata: Metadata = { title: labelOf(path) };
const link = 'text-indigo inline-block py-1 font-semibold underline';

const State = ({ outcome }: { outcome: NoticeOutcome }) => (
  <Chip tone={noticeOutcomeTones[outcome]}>{noticeOutcomeNames[outcome]}</Chip>
);

export default async function NoticesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const actor = await requirePermission(...accessTo(path));
  const state = readQueueState(await searchParams, noticeFilters);
  if (state.item) {
    const item = await getNotice(getDatabase(), actor, state.item);
    return (
      <>
        <p>
          <Link href={queueHref(path, state, { item: undefined })} className={link}>
            Back to the list
          </Link>
        </p>
        <h1 className="text-title">Payment notice</h1>
        {item ? <Notice item={item} /> : <PageState kind="empty" title="It does not exist" />}
      </>
    );
  }
  const { rows, total } = await listNotices(getDatabase(), actor, state);
  return (
    <>
      <p>
        <Link href="/staff/finance" className={link}>
          Back to Finance
        </Link>
      </p>
      <h1 className="text-title">{labelOf(path)}</h1>
      <Alert tone="info" title="A notice is only a hint from the payment provider">
        The portal asks the provider each time before it records anything. A notice that does not
        agree is held here.
      </Alert>
      <Queue
        path={path}
        title="Payment notices"
        state={state}
        statuses={noticeFilters}
        rows={rows}
        total={total}
        pageSize={noticePageSize}
        rowKey={(row) => row.id}
        rowName={(row) => row.reference ?? 'No reference'}
        columns={[
          { header: 'About', cell: (row) => noticeKindName(row.kind) },
          { header: 'Invoice', cell: (row) => row.invoice ?? 'Not known' },
          { header: 'Received', cell: (row) => formatTime(row.receivedAt) },
          { header: 'Status', cell: (row) => <State outcome={row.outcome} /> },
        ]}
        nothingYet="No notice has arrived yet"
      />
    </>
  );
}

function Notice({ item }: { item: NoticeView }) {
  return (
    <>
      {item.hold && item.outcome === 'held' && (
        <Alert tone="warning" title="This needs a person">
          {noticeHoldWords[item.hold]}{' '}
          <Link href="/staff/finance/exceptions" className={link}>
            See the money to check
          </Link>
        </Alert>
      )}
      <Card title={noticeKindName(item.kind)} status={<State outcome={item.outcome} />}>
        <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
          <Fact label="Payment reference">
            {item.payment ? (
              <Link
                href={`/staff/finance/payments?item=${encodeURIComponent(item.payment)}`}
                className={link}
              >
                {item.payment}
              </Link>
            ) : (
              (item.reference ?? 'The notice named none')
            )}
          </Fact>
          <Fact label="Invoice">
            {item.invoice ? (
              <Link
                href={`/staff/finance/invoices?item=${encodeURIComponent(item.invoice)}`}
                className={link}
              >
                {item.invoice}
              </Link>
            ) : (
              'Not known'
            )}
          </Fact>
          <Fact label="Received">{formatTime(item.receivedAt)}</Fact>
          <Fact label="Dealt with">
            {item.processedAt ? formatTime(item.processedAt) : 'Not yet'}
          </Fact>
          <Fact label="Provider">
            {item.provider === 'mock' ? 'Practice, no real money' : item.provider}
          </Fact>
          <Fact label="Kind of notice">{item.kind}</Fact>
        </dl>
      </Card>
      {item.mayRecheck && paymentsOpen() && (
        <Recheck action={recheckNoticeAction} name="notice" value={item.id} />
      )}
    </>
  );
}
