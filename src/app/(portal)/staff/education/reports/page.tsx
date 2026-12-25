import type { Metadata } from 'next';
import Link from 'next/link';
import { reportStateTones, requestNames, requestTones } from '@/app/event-words';
import { formatDate, timeRange } from '@/app/format';
import { accessTo, labelOf } from '@/app/routes';
import {
  certificateWords,
  countGroup,
  getEducationReport,
  getEventReport,
  outcomeOf,
  reportGroupNames,
  reportGroups,
  reportStateNames,
  type ReportEvent,
  type ReportGroup,
  type ReportTotals,
} from '@/modules/education';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { decide, type Actor } from '@/platform/permissions/policy';
import { buttonClass } from '@/ui/button';
import { Card } from '@/ui/card';
import { ExportCard } from '@/ui/export-card';
import { PageState } from '@/ui/page-state';
import type { SearchParams } from '@/ui/queue-state';
import { Alert, Chip } from '@/ui/status';
import { Table } from '@/ui/table';
import { PeriodForm, periodWords, readChosenPeriod, shareWords } from '../../../figures';
import { Fact } from '../../membership/members/request-card';

const path = '/staff/education/reports';
export const metadata: Metadata = { title: labelOf(path) };
const link = 'text-indigo inline-block py-1 font-semibold underline underline-offset-4';
const pageSize = 50;
const unknown = 'Not known yet';
const number = (value: number | null) => (value === null ? unknown : value);
const isGroup = (value: unknown): value is ReportGroup =>
  typeof value === 'string' && (reportGroupNames as string[]).includes(value);
const mayExport = (actor: Actor) => decide(actor, 'education_report:export') === 'allowed';

export default async function EducationReportsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const actor = await requirePermission(...accessTo(path));
  const params = await searchParams;
  if (typeof params.event === 'string') return <OneEvent actor={actor} params={params} />;
  const { period, wrong } = readChosenPeriod(params);
  const { events, totals } = await getEducationReport(getDatabase(), actor, period);
  return (
    <>
      <p>
        <Link href="/staff/education" className={link}>
          Back to Education
        </Link>
      </p>
      <h1 className="text-title">{labelOf(path)}</h1>
      <p className="max-w-prose">
        Events that start on the chosen days, Lagos time. Having a place is not the same as
        attending, so the two are always counted apart.
      </p>
      <PeriodForm path={path} period={period} wrong={wrong} />
      <p>
        <Link href="/staff/education/attention" className={link}>
          {labelOf('/staff/education/attention')}
        </Link>
      </p>
      <Totals totals={totals} title={periodWords(period)} />
      <Table
        caption={`Events: ${events.length}`}
        rows={events}
        rowKey={(row) => row.id}
        empty="No events start on these days"
        columns={[
          {
            header: 'Event',
            cell: (row) => (
              <Link href={`${path}?event=${row.id}`} className={`${link} wrap-break-word`}>
                {row.title}
              </Link>
            ),
          },
          {
            header: 'Day',
            cell: (row) => <span className="whitespace-nowrap">{formatDate(row.startsAt)}</span>,
          },
          {
            header: 'Attendance',
            cell: (row) => (
              <Chip tone={reportStateTones[row.state]}>{reportStateNames[row.state]}</Chip>
            ),
          },
          {
            header: 'Places held',
            numeric: true,
            cell: (row) => number(countGroup(row, 'held')),
          },
          { header: 'Attended', numeric: true, cell: (row) => number(countGroup(row, 'attended')) },
          {
            header: 'Qualify',
            numeric: true,
            cell: (row) => number(countGroup(row, 'qualifies')),
          },
          {
            header: 'On approved list',
            numeric: true,
            cell: (row) => number(countGroup(row, 'listed')),
          },
          {
            header: 'Certificates ready',
            numeric: true,
            cell: (row) => number(countGroup(row, 'certified')),
          },
        ]}
      />
      {mayExport(actor) && (
        <ExportCard
          title="Download these events"
          action="/api/education-reports"
          hidden={{ report: 'events', ...period }}
        >
          One line for each event, with every number of its report. No names of people.
        </ExportCard>
      )}
    </>
  );
}

/** What each figure means stands beside it, because the words sound alike. */
function Totals({ totals, title }: { totals: ReportTotals; title: string }) {
  const { issuing } = totals;
  const rows = [
    {
      label: 'Events that are over',
      value: totals.over,
      means: `Still to come: ${totals.upcoming}. Cancelled, and in no other figure: ${totals.cancelled}.`,
    },
    {
      label: 'Places held',
      value: totals.held,
      means: `People who kept their place, once for each event. Places given up: ${totals.givenUp}.`,
    },
    {
      label: 'Attendance rate',
      value: shareWords(totals.attendance),
      means: `People with a place who attended, out of all places held. Joining three times counts once. Events left out because attendance is not known yet: ${totals.notKnown}.`,
    },
    {
      label: 'Came without a place',
      value: totals.cameWithout,
      means: 'People in a report who had not registered. They are in no rate.',
    },
    {
      label: 'Qualifying rate',
      value: shareWords(totals.qualifying),
      means: `People who qualify, with approved exceptions, out of those who attended. Events left out because attendance or the rule is missing: ${totals.notJudged}.`,
    },
    {
      label: 'Certificate completion',
      value: shareWords(totals.completion),
      means:
        'People with a valid, finished certificate, out of everyone on an approved list. A withdrawn one counts as not complete.',
    },
    {
      label: 'Time to issue',
      value:
        issuing.days === null
          ? 'No records yet'
          : `${Math.round(issuing.days * 10) / 10} days, from ${issuing.n} ${issuing.n === 1 ? 'certificate' : 'certificates'}`,
      means: `From the end of the event to the first finished certificate. Half took this long or less. Corrections do not count. Still waiting: ${totals.waiting}.`,
    },
  ];
  return (
    <Table
      caption={`Totals, ${title}`}
      rows={rows}
      rowKey={(row) => row.label}
      empty=""
      columns={[
        { header: 'Figure', cell: (row) => row.label },
        { header: 'Value', cell: (row) => <strong className="text-ink">{row.value}</strong> },
        { header: 'What it counts', cell: (row) => row.means },
      ]}
    />
  );
}

async function OneEvent({ actor, params }: { actor: Actor; params: SearchParams }) {
  const event = await getEventReport(getDatabase(), actor, String(params.event));
  const back = (
    <p>
      <Link href={path} className={link}>
        All events
      </Link>
    </p>
  );
  if (!event)
    return (
      <>
        {back}
        <h1 className="text-title">{labelOf(path)}</h1>
        <PageState kind="error" title="This event was not found" />
      </>
    );
  const group = isGroup(params.show) ? params.show : null;
  const here = `${path}?event=${event.id}`;
  const rate = {
    part: countGroup(event, 'attended') ?? 0,
    whole: countGroup(event, 'held') ?? 0,
  };
  return (
    <>
      {back}
      <h1 className="text-title wrap-anywhere">{event.title}</h1>
      <p>{timeRange(event.startsAt, event.endsAt, 'Africa/Lagos')} (Lagos time)</p>
      <div className="flex flex-wrap gap-2">
        <Chip tone={reportStateTones[event.state]}>{reportStateNames[event.state]}</Chip>
        {event.list && (
          <Chip
            tone={requestTones[event.list]}
          >{`List: ${requestNames[event.list].toLowerCase()}`}</Chip>
        )}
      </div>
      {event.state === 'rows_open' && (
        <Alert tone="warning" title={`Rows that need an answer: ${event.rows!.open}`}>
          Any of them could belong to someone below, so attendance is not known yet.
        </Alert>
      )}
      <Card title="Attendance report">
        {event.rows ? (
          <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
            <Fact label="Rows in the report">{event.rows.total}</Fact>
            <Fact label="Belong to someone with a place">{event.rows.matched}</Fact>
            <Fact label="Need an answer">{event.rows.open}</Fact>
            <Fact label="From people without a place">
              {event.rows.notRegistered} ({event.cameWithout}{' '}
              {event.cameWithout === 1 ? 'person' : 'people'})
            </Fact>
            <Fact label="Not a person">{event.rows.notAPerson}</Fact>
            <Fact label="The same row twice">{event.rows.repeat}</Fact>
            <Fact label="Could not be read, left out">{event.rows.leftOut}</Fact>
            <Fact label="Earlier reports it replaced">{event.rows.earlier}</Fact>
          </dl>
        ) : (
          <p>No report was added.</p>
        )}
        <p className="mt-4 flex flex-wrap gap-x-6">
          <Link href={`/staff/education/results?event=${event.id}`} className={link}>
            Rows and results
          </Link>
          <Link href={`/staff/education/certificates?event=${event.id}`} className={link}>
            Certificates
          </Link>
        </p>
      </Card>
      <Table
        caption="People"
        rows={reportGroupNames}
        rowKey={(name) => name}
        empty=""
        columns={[
          { header: 'Group', cell: (name) => reportGroups[name].label },
          {
            header: 'People',
            numeric: true,
            cell: (name) => {
              const count = countGroup(event, name);
              return count ? (
                <Link href={`${here}&show=${name}#people`} className={link}>
                  {count}
                  <span className="sr-only"> people: {reportGroups[name].label}</span>
                </Link>
              ) : (
                number(count)
              );
            },
          },
        ]}
      />
      <p>
        Attendance rate: <strong>{event.state === 'settled' ? shareWords(rate) : unknown}</strong>.
        Certificates corrected: <strong>{event.replaced}</strong>.
      </p>
      <People event={event} group={group} page={Number(params.page)} here={here} />
      {mayExport(actor) && (
        <ExportCard
          title="Download the people of this event"
          action="/api/education-reports"
          hidden={{ report: 'people', event: event.id }}
        >
          Everyone with a place, with names, Chapter IDs, results and certificate numbers. It never
          holds email addresses, or rows that nobody has matched. Keep the file private.
        </ExportCard>
      )}
    </>
  );
}

function People({
  event,
  group,
  page: asked,
  here,
}: {
  event: ReportEvent;
  group: ReportGroup | null;
  page: number;
  here: string;
}) {
  // A group whose number is not known yet must not show a list that looks like an answer.
  const usable = group && countGroup(event, group) !== null ? group : null;
  const people = usable ? event.people.filter(reportGroups[usable].has) : event.people;
  const pages = Math.max(1, Math.ceil(people.length / pageSize));
  const page = Number.isInteger(asked) ? Math.min(Math.max(1, asked), pages) : 1;
  const at = (to: number) => `${here}${usable ? `&show=${usable}` : ''}&page=${to}#people`;
  const settled = event.state === 'settled';
  return (
    <section id="people" aria-label="People of this event" className="grid gap-4">
      {usable && (
        <p>
          <Link href={`${here}#people`} className={link}>
            Show everyone
          </Link>
        </p>
      )}
      <Table
        caption={`${usable ? reportGroups[usable].label : 'Everyone who took a place'}: ${people.length}`}
        rows={people.slice((page - 1) * pageSize, page * pageSize)}
        rowKey={(row) => row.id}
        empty="Nobody"
        columns={[
          { header: 'Name', cell: (row) => row.name },
          {
            header: 'Membership',
            cell: (row) => (row.isMember ? (row.chapterId ?? 'Member, no Chapter ID') : 'None'),
          },
          { header: 'Result', cell: (row) => outcomeOf(event, row) },
          {
            header: 'Minutes',
            numeric: true,
            cell: (row) => (!row.held ? '' : settled ? Math.floor(row.seconds / 60) : unknown),
          },
          {
            header: 'Late',
            cell: (row) => (settled && row.seconds > 0 ? `${row.lateMinutes} min` : ''),
          },
          {
            header: 'Certificate',
            cell: (row) =>
              row.certificateId ? (
                <Link
                  href={`/staff/education/certificates?certificate=${row.certificateId}`}
                  className={link}
                >
                  {certificateWords(row)}
                  <span className="sr-only">, certificate of {row.name}</span>
                </Link>
              ) : (
                certificateWords(row) || 'None'
              ),
          },
        ]}
      />
      {pages > 1 && (
        <nav aria-label="Pages of people" className="flex flex-wrap items-center gap-4">
          {page > 1 && (
            <Link href={at(page - 1)} className={buttonClass('secondary')}>
              Previous
            </Link>
          )}
          <span>
            Page {page} of {pages}
          </span>
          {page < pages && (
            <Link href={at(page + 1)} className={buttonClass('secondary')}>
              Next
            </Link>
          )}
        </nav>
      )}
    </section>
  );
}
