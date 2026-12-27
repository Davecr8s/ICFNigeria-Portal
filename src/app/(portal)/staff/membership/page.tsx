import type { Metadata } from 'next';
import Link from 'next/link';
import { formatDate } from '@/app/format';
import { accessTo, labelOf } from '@/app/routes';
import { getDuesOutlook } from '@/modules/finance';
import { getActivationHolds } from '@/modules/identity';
import {
  applicationsOpen,
  getApplicationForReview,
  listApplications,
  queueFilters,
  queuePageSize,
  statusName,
} from '@/modules/membership';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { decide } from '@/platform/permissions/policy';
import { Card } from '@/ui/card';
import { PageState } from '@/ui/page-state';
import { Queue } from '@/ui/queue';
import { queueHref, readQueueState, type SearchParams } from '@/ui/queue-state';
import { Chip } from '@/ui/status';
import { Figures } from '../../figures';
import { LinkedDecisions } from '../../linked-decisions';
import { ApplicationReview, statusTones } from './review';

export const metadata: Metadata = { title: labelOf('/staff/membership') };

const path = '/staff/membership';
const link = 'text-indigo inline-block py-1 font-semibold underline';

export default async function MembershipWorkspacePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const actor = await requirePermission(...accessTo(path));
  const state = readQueueState(await searchParams, queueFilters);

  if (state.item) {
    const item = await getApplicationForReview(getDatabase(), actor, state.item);
    const next =
      item?.memberId && decide(actor, 'billing_status:view') === 'allowed'
        ? {
            dues: await getDuesOutlook(getDatabase(), actor, item.memberId),
            activation: await getActivationHolds(getDatabase(), actor, item.memberId),
          }
        : null;
    return (
      <>
        <p>
          <Link href={queueHref(path, state, { item: undefined })} className={link}>
            Back to the list
          </Link>
        </p>
        <h1 className="text-title">Application</h1>
        {item ? (
          <>
            <LinkedDecisions actor={actor} kind="application" id={item.reference} />
            <ApplicationReview key={item.reference} item={item} next={next} />
          </>
        ) : (
          <PageState kind="empty" title="This application does not exist or is not yours to see" />
        )}
      </>
    );
  }

  const { rows, total, needs, drafts } = await listApplications(getDatabase(), actor, state);
  return (
    <>
      <h1 className="text-title">{labelOf(path)}</h1>
      {/* Somebody who searches the applications wants the list, not every figure again. */}
      {!state.q && !state.status && state.page === 1 && (
        <>
          <Figures actor={actor} area="membership" group="todo" title="To do now" />
          <Figures actor={actor} area="membership" group="standing" title="How things stand" />
        </>
      )}
      <p className="flex flex-wrap gap-x-8">
        <Link href="/staff/membership/members" className={link}>
          Members
        </Link>
        <Link href="/staff/membership/activation" className={link}>
          {labelOf('/staff/membership/activation')}
        </Link>
        <Link href="/staff/membership/renewals" className={link}>
          {labelOf('/staff/membership/renewals')}
        </Link>
        <Link href="/staff/membership/reviews" className={link}>
          {labelOf('/staff/membership/reviews')}
        </Link>
        <Link href="/staff/membership/imports" className={link}>
          Imports: lists, reports and old forms
        </Link>
        {decide(actor, 'register:approve') === 'allowed' && (
          <Link href="/staff/register" className={link}>
            {labelOf('/staff/register')}
          </Link>
        )}
        <Link href="/staff/membership/privacy" className={link}>
          Privacy requests
        </Link>
        {decide(actor, 'measure:view') === 'allowed' && (
          <Link href="/measures" className={link}>
            {labelOf('/measures')}
          </Link>
        )}
        {decide(actor, 'fee_schedule:draft') === 'allowed' && (
          <Link href="/staff/finance/fees" className={link}>
            Fees
          </Link>
        )}
      </p>
      {!applicationsOpen() && <p>New applications are closed at the moment.</p>}
      <Card title="Applications that need attention">
        <ul className="grid gap-x-8 gap-y-1 sm:grid-cols-2">
          {needs.map(({ filter, count }) => (
            <li key={filter} className="flex items-center justify-between gap-4">
              <Link href={`${path}?status=${encodeURIComponent(filter)}`} className={link}>
                {filter}
              </Link>
              <span className="tabular-nums">{count}</span>
            </li>
          ))}
        </ul>
        <p className="text-muted mt-3">
          Started but not sent: {drafts}. You can see an application once it is sent.
        </p>
      </Card>
      <Queue
        path={path}
        title="Applications"
        state={state}
        statuses={queueFilters}
        rows={rows}
        total={total}
        pageSize={queuePageSize}
        rowKey={(row) => row.reference}
        rowName={(row) => row.reference}
        columns={[
          { header: 'Name', cell: (row) => row.name },
          { header: 'Last sent', cell: (row) => formatDate(row.sentAt) },
          { header: 'Owner', cell: (row) => row.owner ?? 'Nobody yet' },
          {
            header: 'Status',
            cell: (row) => (
              <span className="inline-flex flex-wrap gap-1 max-md:justify-end">
                <Chip tone={statusTones[row.status]}>{statusName(row.status)}</Chip>
                {row.match && <Chip tone="warning">Possible duplicate</Chip>}
                {row.doubtful && <Chip tone="warning">Document needs attention</Chip>}
                {row.held && <Chip tone="warning">Held: no approved fees</Chip>}
              </span>
            ),
          },
        ]}
        nothingYet="No applications have been sent yet"
      />
    </>
  );
}
