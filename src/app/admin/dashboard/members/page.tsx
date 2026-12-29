import type { Metadata } from 'next';
import Link from 'next/link';
import { statusTones } from '@/app/(portal)/staff/membership/members/detail';
import { accessTo, labelOf } from '@/app/routes';
import {
  chapterStatusNames,
  memberPageSize,
  overseeMember,
  overseeMembers,
  overseenFilters,
  oversightOpen,
  recordNumber,
} from '@/modules/identity';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { PageState } from '@/ui/page-state';
import { Queue } from '@/ui/queue';
import { queueHref, readQueueState, type SearchParams } from '@/ui/queue-state';
import { Alert, Chip } from '@/ui/status';
import { MemberRecord } from './record';

const path = '/admin/dashboard/members';
export const metadata: Metadata = { title: labelOf(path) };
const link = 'text-indigo inline-block py-1 font-semibold underline underline-offset-4';

/** Every member, for the super admin. Decision 53 says what is left out, and why it stays closed on a server. */
export default async function OverseenMembersPage({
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
          members.
        </Alert>
      </>
    );

  const state = readQueueState(await searchParams, overseenFilters);
  if (state.item) {
    const person = await overseeMember(getDatabase(), actor, state.item);
    return (
      <>
        <div className="grid gap-3">
          <p>
            <Link href={queueHref(path, state, { item: undefined })} className={link}>
              Back to the list
            </Link>
          </p>
          <h1 className="text-title wrap-anywhere">{person?.name ?? 'Member'}</h1>
        </div>
        {person ? (
          <MemberRecord key={person.id} person={person} />
        ) : (
          <PageState kind="empty" title="This record does not exist" />
        )}
      </>
    );
  }

  const { rows, total, closed } = await overseeMembers(getDatabase(), actor, state);
  return (
    <>
      <div className="grid gap-3">
        <h1 className="text-title">{labelOf(path)}</h1>
        <p className="max-w-prose">
          Everyone who has a member record. Closed records are kept, and stand only under the status
          Closed. The portal records each record that you open.
        </p>
      </div>
      <Queue
        path={path}
        title="Members"
        state={state}
        statuses={overseenFilters}
        rows={rows}
        total={total}
        pageSize={memberPageSize}
        rowKey={(row) => row.id.toUpperCase()}
        rowName={(row) => row.chapterId ?? recordNumber(row.id)}
        columns={[
          { header: 'Name', cell: (row) => <span className="wrap-anywhere">{row.name}</span> },
          {
            header: 'Account',
            cell: (row) => (row.joined ? 'On the other record' : row.hasAccount ? 'Yes' : 'No'),
          },
          {
            header: 'Status',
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
      {closed > 0 && (
        <p>
          {closed === 1 ? '1 closed record matches' : `${closed} closed records match`} this search.{' '}
          <Link
            href={queueHref(path, state, { status: chapterStatusNames.closed })}
            className={link}
          >
            Show closed records
          </Link>
        </p>
      )}
    </>
  );
}
