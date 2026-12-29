import type { Metadata } from 'next';
import Link from 'next/link';
import { statusTones } from '@/app/(portal)/staff/membership/review';
import { formatDate } from '@/app/format';
import { accessTo, labelOf } from '@/app/routes';
import { oversightOpen } from '@/modules/identity';
import {
  overseeApplication,
  overseeApplications,
  overseenApplicationFilters,
  queuePageSize,
  statusName,
} from '@/modules/membership';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { recentlyConfirmed } from '@/platform/permissions/policy';
import { PageState } from '@/ui/page-state';
import { Queue } from '@/ui/queue';
import { queueHref, readQueueState, type SearchParams } from '@/ui/queue-state';
import { Alert, Chip } from '@/ui/status';
import { ApplicationRecord } from './record';

const path = '/admin/dashboard/applications';
export const metadata: Metadata = { title: labelOf(path) };

/** Applications for the super admin, who approves only while the Membership Director is away (decision 54). */
export default async function OverseenApplicationsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const actor = await requirePermission(...accessTo(path));
  if (!oversightOpen())
    return (
      <>
        <h1 className="text-title">{labelOf(path)}</h1>
        <Alert tone="info" title="This part is not open yet">
          It opens once the President and the Secretary have approved that the super admin sees
          applications.
        </Alert>
      </>
    );

  const state = readQueueState(await searchParams, overseenApplicationFilters);
  if (state.item) {
    const item = await overseeApplication(getDatabase(), actor, state.item);
    return (
      <>
        <div className="grid gap-3">
          <p>
            <Link
              href={queueHref(path, state, { item: undefined })}
              className="text-indigo inline-block py-1 font-semibold underline underline-offset-4"
            >
              Back to the list
            </Link>
          </p>
          <h1 className="text-title wrap-anywhere">{item?.name ?? 'Application'}</h1>
        </div>
        {item ? (
          <ApplicationRecord key={item.reference} item={item} ready={recentlyConfirmed(actor)} />
        ) : (
          <PageState kind="empty" title="This application does not exist or is not yours to see" />
        )}
      </>
    );
  }

  const { rows, total } = await overseeApplications(getDatabase(), actor, state);
  return (
    <>
      <div className="grid gap-3">
        <h1 className="text-title">{labelOf(path)}</h1>
        <p className="max-w-prose">
          Every application that was sent. The Membership Director decides. You may approve one
          while they are away. The portal records each application that you open.
        </p>
      </div>
      <Queue
        path={path}
        title="Applications"
        state={state}
        statuses={overseenApplicationFilters}
        rows={rows}
        total={total}
        pageSize={queuePageSize}
        rowKey={(row) => row.reference}
        rowName={(row) => row.reference}
        columns={[
          { header: 'Name', cell: (row) => <span className="wrap-anywhere">{row.name}</span> },
          { header: 'Last sent', cell: (row) => formatDate(row.sentAt) },
          {
            header: 'Status',
            cell: (row) => (
              <span className="inline-flex flex-wrap gap-1 max-md:justify-end">
                <Chip tone={statusTones[row.status]}>{statusName(row.status)}</Chip>
                {row.match && <Chip tone="warning">Possible duplicate</Chip>}
                {row.doubtful && <Chip tone="warning">Document needs attention</Chip>}
              </span>
            ),
          },
        ]}
        nothingYet="No applications have been sent yet"
      />
    </>
  );
}
