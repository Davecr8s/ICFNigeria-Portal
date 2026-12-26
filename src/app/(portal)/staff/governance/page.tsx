import type { Metadata } from 'next';
import Link from 'next/link';
import { minutesAudienceNames, minutesStateNames, minutesStateTones } from '@/app/record-words';
import { accessTo, labelOf } from '@/app/routes';
import {
  countWaitingMinutes,
  listFreePapers,
  listMinutes,
  listPossibleOwners,
  minutesOpen,
  minutesStates,
  readFilter,
} from '@/modules/governance';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { decide, type Actor } from '@/platform/permissions/policy';
import { buttonClass } from '@/ui/button';
import type { SearchParams } from '@/ui/queue-state';
import { Alert, Chip } from '@/ui/status';
import { Table } from '@/ui/table';
import { day } from '../membership/members/request-card';
import { Meeting, MinutesForm, PaperUpload } from './meeting';
import { link, NothingFound, NotOpen, Pages, RecordSearch } from './parts';

const path = '/staff/governance';
export const metadata: Metadata = { title: labelOf(path) };

export default async function GovernancePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const actor = await requirePermission(...accessTo(path));
  const params = await searchParams;
  if (!minutesOpen())
    return (
      <>
        <h1 className="text-title">{labelOf(path)}</h1>
        <NotOpen />
      </>
    );
  const writes = decide(actor, 'minutes:prepare') === 'allowed';
  if (params.meeting === 'new' && writes) return <NewMeeting actor={actor} />;
  if (typeof params.meeting === 'string') return <Meeting actor={actor} id={params.meeting} />;

  const db = getDatabase();
  const filter = readFilter(params, minutesStates);
  const waiting = await countWaitingMinutes(db, actor);
  const { rows, total } = await listMinutes(db, actor, filter);
  return (
    <>
      <h1 className="text-title">{labelOf(path)}</h1>
      <p className="max-w-prose">
        {writes
          ? 'Keep the minutes of each meeting here. Every change makes a new version, and nothing is deleted.'
          : 'Minutes appear here once the Secretary has sent them. Every opening and download is recorded.'}
      </p>
      <ul className="flex flex-wrap gap-4">
        {writes && (
          <li>
            <Link href={`${path}?meeting=new`} className={buttonClass()}>
              Add minutes
            </Link>
          </li>
        )}
        {(['/staff/governance/decisions', '/staff/governance/approvals'] as const).map((to) => (
          <li key={to}>
            <Link href={to} className={buttonClass('secondary')}>
              {labelOf(to)}
            </Link>
          </li>
        ))}
      </ul>
      {waiting > 0 && (
        <Alert tone="warning" title={`Waiting for the President's decision: ${waiting}`}>
          <Link href={`${path}?status=waiting`} className={link}>
            Show them
          </Link>
        </Alert>
      )}
      <RecordSearch
        path={path}
        title="Minutes"
        hint="Meeting, number or decision."
        filter={filter}
        status={{
          label: 'Status',
          options: minutesStates.map((state) => [state, minutesStateNames[state]] as const),
        }}
      />
      {rows.length > 0 ? (
        <Table
          caption={`Minutes: ${total}`}
          rows={rows}
          rowKey={(row) => row.id}
          empty=""
          columns={[
            {
              header: 'Meeting',
              cell: (row) => (
                <Link href={`${path}?meeting=${row.id}`} className={link}>
                  {row.title}
                </Link>
              ),
            },
            { header: 'Number', cell: (row) => row.reference },
            { header: 'Held on', cell: (row) => day(row.heldOn) },
            { header: 'Owner', cell: (row) => row.owner },
            { header: 'Version', numeric: true, cell: (row) => row.version },
            {
              header: 'Status',
              cell: (row) => (
                <Chip tone={minutesStateTones[row.state]}>{minutesStateNames[row.state]}</Chip>
              ),
            },
            { header: 'The Board can read it', cell: (row) => (row.shared ? 'Yes' : 'No') },
          ]}
        />
      ) : (
        <NothingFound path={path} filter={filter}>
          No minutes yet
        </NothingFound>
      )}
      <Pages path={path} title="Minutes" filter={filter} total={total} />
    </>
  );
}

async function NewMeeting({ actor }: { actor: Actor }) {
  const db = getDatabase();
  const files = await listFreePapers(db, actor);
  return (
    <>
      <p>
        <Link href={path} className={link}>
          All minutes
        </Link>
      </p>
      <h1 className="text-title">Add minutes</h1>
      <p className="max-w-prose">
        Write the minutes elsewhere and save them as a PDF. Send the file first. Once it has been
        checked, fill in the record. They start as: {minutesAudienceNames.officers.toLowerCase()}.
      </p>
      <PaperUpload files={files} />
      <MinutesForm files={files} owners={await listPossibleOwners(db, actor)} self={actor.userId} />
    </>
  );
}
