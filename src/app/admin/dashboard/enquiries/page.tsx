import type { Metadata } from 'next';
import Link from 'next/link';
import { formatDate } from '@/app/format';
import { accessTo, labelOf } from '@/app/routes';
import {
  enquiriesOpen,
  enquiryFilters,
  enquiryPageSize,
  getEnquiry,
  listEnquiries,
} from '@/modules/notifications';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { PageState } from '@/ui/page-state';
import { Queue } from '@/ui/queue';
import { queueHref, readQueueState, type SearchParams } from '@/ui/queue-state';
import { Alert, Chip } from '@/ui/status';
import { Enquiry, stateNames, stateTones } from './enquiry';

const path = '/admin/dashboard/enquiries';
export const metadata: Metadata = { title: labelOf(path) };

/** What visitors wrote on the Contact page. Decision 55 says how long it stays, and why it is closed on a server. */
export default async function EnquiriesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const actor = await requirePermission(...accessTo(path));
  if (!enquiriesOpen())
    return (
      <>
        <h1 className="text-title">{labelOf(path)}</h1>
        <Alert tone="info" title="This part is not open yet">
          Each enquiry goes to the mailbox of ICF Nigeria and is then erased here. The list opens
          once the privacy lead has approved that enquiries are kept until they are answered.
        </Alert>
      </>
    );

  const state = readQueueState(await searchParams, enquiryFilters);
  if (state.item) {
    const enquiry = await getEnquiry(getDatabase(), actor, state.item);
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
          <h1 className="text-title wrap-anywhere">
            {enquiry?.words?.subject ?? enquiry?.reference ?? 'Enquiry'}
          </h1>
        </div>
        {enquiry ? (
          <Enquiry key={enquiry.id} enquiry={enquiry} />
        ) : (
          <PageState kind="empty" title="This enquiry does not exist" />
        )}
      </>
    );
  }

  const { rows, total } = await listEnquiries(getDatabase(), actor, state);
  return (
    <>
      <div className="grid gap-3">
        <h1 className="text-title">{labelOf(path)}</h1>
        <p className="max-w-prose">
          What visitors wrote on the Contact page. Once you mark one as answered, its words are
          erased. The portal records each enquiry that you open.
        </p>
      </div>
      <Queue
        path={path}
        title="Enquiries"
        state={state}
        statuses={enquiryFilters}
        rows={rows}
        total={total}
        pageSize={enquiryPageSize}
        rowKey={(row) => row.id}
        rowName={(row) => row.reference}
        columns={[
          {
            header: 'From',
            cell: (row) => <span className="wrap-anywhere">{row.name ?? 'Erased'}</span>,
          },
          {
            header: 'Subject',
            cell: (row) => <span className="wrap-anywhere">{row.subject ?? row.topic}</span>,
          },
          { header: 'Sent', cell: (row) => formatDate(row.askedAt) },
          {
            header: 'Status',
            cell: (row) => <Chip tone={stateTones[row.state]}>{stateNames[row.state]}</Chip>,
          },
        ]}
        nothingYet="Nobody has written yet"
      />
    </>
  );
}
