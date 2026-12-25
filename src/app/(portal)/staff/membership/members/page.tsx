import type { Metadata } from 'next';
import Link from 'next/link';
import { accessTo, labelOf } from '@/app/routes';
import { getDuesOutlook } from '@/modules/finance';
import {
  chapterStatusNames,
  getActivationHolds,
  getMember,
  getRenewalHolds,
  listMembers,
  memberFilters,
  memberPageSize,
  recordNumber,
} from '@/modules/identity';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { decide } from '@/platform/permissions/policy';
import { ExportCard } from '@/ui/export-card';
import { PageState } from '@/ui/page-state';
import { Queue } from '@/ui/queue';
import { queueHref, readQueueState, type SearchParams } from '@/ui/queue-state';
import { Chip } from '@/ui/status';
import { MemberDetail, statusTones } from './detail';

export const metadata: Metadata = { title: labelOf('/staff/membership/members') };

const path = '/staff/membership/members';
const link = 'text-indigo inline-block py-1 font-semibold underline';

export default async function MembersPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const actor = await requirePermission(...accessTo(path));
  const state = readQueueState(await searchParams, memberFilters);

  if (state.item) {
    const person = await getMember(getDatabase(), actor, state.item);
    const billing = person && {
      dues: await getDuesOutlook(getDatabase(), actor, person.id),
      renewal: await getRenewalHolds(getDatabase(), actor, person.id),
      activation: await getActivationHolds(getDatabase(), actor, person.id),
    };
    return (
      <>
        <p>
          <Link href={queueHref(path, state, { item: undefined })} className={link}>
            Back to the list
          </Link>
        </p>
        <h1 className="text-title wrap-anywhere">{person?.name ?? 'Member'}</h1>
        {person && billing ? (
          <MemberDetail key={person.id} person={person} actor={actor} billing={billing} />
        ) : (
          <PageState kind="empty" title="This record does not exist" />
        )}
      </>
    );
  }

  const { rows, total } = await listMembers(getDatabase(), actor, state);
  return (
    <>
      <p>
        <Link href="/staff/membership" className={link}>
          Back to Membership
        </Link>
      </p>
      <h1 className="text-title">{labelOf(path)}</h1>
      <Queue
        path={path}
        title="Members"
        state={state}
        statuses={memberFilters}
        rows={rows}
        total={total}
        pageSize={memberPageSize}
        rowKey={(row) => row.id.toUpperCase()}
        rowName={(row) => row.chapterId ?? recordNumber(row.id)}
        columns={[
          { header: 'Name', cell: (row) => row.name },
          {
            header: 'Account',
            cell: (row) => (row.joined ? 'On the other record' : row.hasAccount ? 'Yes' : 'No'),
          },
          {
            header: 'Chapter status',
            cell: (row) => (
              <span className="inline-flex flex-wrap gap-1 max-md:justify-end">
                <Chip tone={statusTones[row.status]}>{chapterStatusNames[row.status]}</Chip>
                {row.joined && <Chip tone="neutral">Joined</Chip>}
                {row.waiting && <Chip tone="warning">Change waiting</Chip>}
              </span>
            ),
          },
        ]}
        nothingYet="There are no member records yet"
      />
      {decide(actor, 'member_list:export') === 'allowed' && (
        <ExportCard title="Download the member list" action="/api/member-list" state={state}>
          The file holds names, Chapter IDs, record numbers and statuses. It holds no contact
          details.
        </ExportCard>
      )}
    </>
  );
}
