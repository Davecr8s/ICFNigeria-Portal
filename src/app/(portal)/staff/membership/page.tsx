import type { Metadata } from 'next';
import Link from 'next/link';
import { formatTime } from '@/app/format';
import { accessTo, labelOf } from '@/app/routes';
import { applicationsOpen, listWaitingApplications, waitingPageSize } from '@/modules/membership';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { buttonClass } from '@/ui/button';
import { Chip } from '@/ui/status';
import { Table } from '@/ui/table';

export const metadata: Metadata = { title: labelOf('/staff/membership') };

export default async function MembershipWorkspacePage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  const actor = await requirePermission(...accessTo('/staff/membership'));
  const asked = Number((await searchParams).page ?? 1);
  const { rows, total, page } = await listWaitingApplications(getDatabase(), actor, asked);
  const pages = Math.max(1, Math.ceil(total / waitingPageSize));
  const link = (target: number) => `/staff/membership?page=${target}`;
  return (
    <>
      <h1 className="text-title">{labelOf('/staff/membership')}</h1>
      <p className="max-w-prose">
        Applications waiting for review, oldest first. Opening and deciding on an application is not
        available yet.
        {!applicationsOpen() && ' New applications are closed at the moment.'}
      </p>
      <Table
        caption={`Applications waiting (${total})`}
        columns={[
          { header: 'Reference', cell: (row) => row.reference },
          { header: 'Name', cell: (row) => row.name },
          {
            header: 'Sent',
            cell: (row) => (row.submittedAt ? formatTime(row.submittedAt) : 'Not recorded'),
          },
          {
            header: 'Status',
            cell: (row) =>
              row.status === 'submitted' ? (
                <Chip tone="info">Waiting for review</Chip>
              ) : (
                <Chip tone="warning">Waiting for applicant</Chip>
              ),
          },
          {
            header: 'Check',
            cell: (row) =>
              row.matches ? (
                <Chip tone="warning">Possible duplicate</Chip>
              ) : (
                <span className="text-muted">None found</span>
              ),
          },
        ]}
        rows={rows}
        rowKey={(row) => row.reference}
        empty={page > 1 ? 'There is nothing on this page.' : 'No applications are waiting.'}
      />
      {(pages > 1 || page > 1) && (
        <nav aria-label="Pages of applications" className="flex flex-wrap items-center gap-3">
          {page > 1 && (
            <Link href={link(Math.min(page - 1, pages))} className={buttonClass('secondary')}>
              Previous
            </Link>
          )}
          <p>
            Page {page} of {pages}
          </p>
          {page < pages && (
            <Link href={link(page + 1)} className={buttonClass('secondary')}>
              Next
            </Link>
          )}
        </nav>
      )}
    </>
  );
}
