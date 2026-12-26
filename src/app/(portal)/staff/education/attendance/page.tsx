import type { Metadata } from 'next';
import Link from 'next/link';
import { ActionForm } from '@/app/action-form';
import { eventProblems, rowProblems } from '@/app/event-words';
import { DownloadButton } from '@/app/files/download-button';
import { UploadForm } from '@/app/files/upload-form';
import { formatTime, timeRange } from '@/app/format';
import { accessTo, labelOf } from '@/app/routes';
import {
  attendanceOpen,
  EventError,
  getAttendance,
  listPastEvents,
  previewReport,
  timeZones,
  type ReportPreview,
} from '@/modules/education';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { mostShown } from '@/platform/limits';
import type { Actor } from '@/platform/permissions/policy';
import { Button } from '@/ui/button';
import { Card } from '@/ui/card';
import { Checkbox, Field, SelectField } from '@/ui/field';
import { PageState } from '@/ui/page-state';
import type { SearchParams } from '@/ui/queue-state';
import { Alert } from '@/ui/status';
import { Table } from '@/ui/table';
import { discardReportAction, importReportAction } from '../events/actions';
import { Reason } from '../events/parts';

const path = '/staff/education/attendance';
export const metadata: Metadata = { title: labelOf(path) };
const link = 'text-indigo inline-block py-1 font-semibold underline underline-offset-4';

/** The address holds the choices, so the trial run works without scripts and saves nothing. */
export default async function AttendancePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const actor = await requirePermission(...accessTo(path));
  const params = Object.fromEntries(
    Object.entries(await searchParams).filter(
      (entry): entry is [string, string] => typeof entry[1] === 'string',
    ),
  );
  if (params.event && params.file) return <Trial actor={actor} params={params} />;
  if (params.event) return <OneEvent actor={actor} id={params.event} />;
  const events = await listPastEvents(getDatabase(), actor);
  return (
    <>
      <p>
        <Link href="/staff/education" className={link}>
          Back to Education
        </Link>
      </p>
      <h1 className="text-title">{labelOf(path)}</h1>
      <Closed />
      <Table
        caption="Events that have begun"
        rows={events}
        rowKey={(row) => row.id}
        limit={mostShown}
        empty="None yet"
        columns={[
          {
            header: 'Event',
            cell: (row) => (
              <Link href={`${path}?event=${row.id}`} className={link}>
                {row.title}
              </Link>
            ),
          },
          { header: 'Started (Lagos)', cell: (row) => formatTime(row.startsAt) },
          { header: 'Places taken', numeric: true, cell: (row) => row.taken },
          {
            header: 'Rows of attendance',
            numeric: true,
            cell: (row) => row.rows ?? 'No report yet',
          },
        ]}
      />
    </>
  );
}

const Closed = () =>
  !attendanceOpen() && (
    <Alert tone="info" title="Attendance reports are closed">
      They open once ICF Nigeria has confirmed its Zoom reports and how long they are kept (D13,
      D21).
    </Alert>
  );

const Back = ({ event }: { event?: string }) => (
  <p>
    <Link href={event ? `${path}?event=${event}` : path} className={link}>
      {event ? 'Back to the event' : 'All events'}
    </Link>
  </p>
);

async function OneEvent({ actor, id }: { actor: Actor; id: string }) {
  const event = await getAttendance(getDatabase(), actor, id);
  if (!event)
    return (
      <>
        <Back />
        <h1 className="text-title">{labelOf(path)}</h1>
        <PageState kind="empty" title={eventProblems.not_started} />
      </>
    );
  const current = event.versions.find((version) => version.isCurrent);
  return (
    <>
      <Back />
      <h1 className="text-title wrap-anywhere">Attendance: {event.title}</h1>
      <p>{timeRange(event.startsAt, event.endsAt, 'Africa/Lagos')} (Lagos time)</p>
      <Closed />
      {event.judged ? (
        <Alert tone="info" title={eventProblems.already_judged} />
      ) : (
        attendanceOpen() && (
          <Card title={current ? 'Send a corrected report' : '1. Send the report'}>
            <div className="mb-4 grid max-w-prose gap-2">
              <p>
                Use the CSV file that Zoom gives the host, unchanged. You say next which column
                holds what. Or fill in{' '}
                <a href="/api/attendance-template" className={link} download>
                  our empty file
                </a>
                .
              </p>
              <p>Only the Education team can open it.</p>
            </div>
            <UploadForm kind="attendance_report" submit="Send the report" />
          </Card>
        )
      )}
      {!event.judged &&
        event.files.map((file) => (
          <Card key={file.id} title={`2. Try ${file.name}`}>
            <div className="grid gap-4">
              {!file.ready ? (
                <p>
                  The file is being checked, or was refused. Load this page again in a minute. Your
                  messages say if it was refused.
                </p>
              ) : (
                <p>
                  <Link href={`${path}?event=${event.id}&file=${file.id}`} className={link}>
                    See how the portal reads it
                    <span className="sr-only"> {file.name}</span>
                  </Link>
                </p>
              )}
              <ActionForm
                action={discardReportAction}
                submit="Throw this file away"
                about={file.name}
                variant="secondary"
              >
                <input type="hidden" name="file" value={file.id} />
              </ActionForm>
            </div>
          </Card>
        ))}
      <Table
        caption="Reports of this event"
        rows={event.versions}
        rowKey={(row) => row.id}
        empty="None yet"
        columns={[
          {
            header: 'Report',
            cell: (row) => (
              <>
                {row.isCurrent ? 'In use' : 'Replaced'}
                {row.fileId && (
                  <div className="mt-2 whitespace-nowrap">
                    <DownloadButton
                      fileId={row.fileId}
                      name={`the original, added ${formatTime(row.importedAt)}`}
                    />
                  </div>
                )}
              </>
            ),
          },
          {
            header: 'Added',
            cell: (row) => `${row.importedBy ?? 'Not recorded'}, ${formatTime(row.importedAt)}`,
          },
          { header: 'Rows', numeric: true, cell: (row) => row.rows },
          {
            header: 'Left out',
            cell: (row) => (row.leftOut ? `${row.leftOut}: ${row.leftOutReason}` : 'None'),
          },
          { header: 'Why it replaced another', cell: (row) => row.replaceReason ?? 'First report' },
          {
            header: 'Fingerprint',
            cell: (row) => <span title={row.sha256}>{row.sha256.slice(0, 8)}</span>,
          },
        ]}
      />
      {current && (
        <>
          <Table
            caption={
              current.rows > event.entries.length
                ? `Rows in use: the first ${event.entries.length} of ${current.rows}`
                : 'Rows in use'
            }
            rows={event.entries}
            rowKey={(row) => row.id}
            empty="None"
            columns={[
              { header: 'Row', numeric: true, cell: (row) => row.row },
              { header: 'Name', cell: (row) => row.name ?? 'None' },
              { header: 'Email', cell: (row) => row.email ?? 'None' },
              { header: 'Joined (Lagos)', cell: (row) => formatTime(row.joinedAt) },
              { header: 'Left (Lagos)', cell: (row) => formatTime(row.leftAt) },
            ]}
          />
          <p>
            Someone who joined again has more than one row.{' '}
            <Link href={`/staff/education/results?event=${event.id}`} className={link}>
              See who is who, and who qualifies
            </Link>
          </p>
        </>
      )}
    </>
  );
}

const roles = [
  ['name', 'Name'],
  ['email', 'Email'],
  ['registrant', 'Registrant number'],
  ['joined', 'Join time'],
  ['left', 'Leave time'],
] as const;
const orders = [
  ['year', 'Year first, as in 2026-01-31'],
  ['day', 'Day first, as in 31/01/2026'],
  ['month', 'Month first, as in 01/31/2026'],
] as const;

async function Trial({ actor, params }: { actor: Actor; params: Record<string, string> }) {
  const db = getDatabase();
  let seen: ReportPreview;
  try {
    seen = await previewReport(db, actor, params);
  } catch (error) {
    if (!(error instanceof EventError)) throw error;
    return (
      <>
        <Back />
        <h1 className="text-title">{labelOf(path)}</h1>
        <PageState kind="error" title={eventProblems[error.code]} />
      </>
    );
  }
  const kept = (await getAttendance(db, actor, seen.event.id))!;
  const { headings, columns, report, facts } = seen;
  const target = (
    <>
      <input type="hidden" name="event" value={seen.event.id} />
      <input type="hidden" name="file" value={seen.file.id} />
    </>
  );
  return (
    <>
      <Back event={seen.event.id} />
      <h1 className="text-title wrap-anywhere">Try {seen.file.name}</h1>
      <p>
        For {seen.event.title}, {timeRange(seen.event.startsAt, seen.event.endsAt, 'Africa/Lagos')}{' '}
        (Lagos time). Nothing is saved until the last step.
      </p>

      <Card title="1. The row with the headings">
        <ol className="divide-line border-line mb-6 divide-y border-y">
          {seen.top.map((row) => (
            <li key={row.number} className="grid gap-x-6 py-2 sm:grid-cols-[5rem_1fr]">
              <strong>Row {row.number}</strong>
              <span className="wrap-anywhere">{row.cells.filter(Boolean).join(' | ')}</span>
            </li>
          ))}
        </ol>
        <form action={path} className="grid max-w-md justify-items-start gap-4">
          {target}
          <Field
            key={seen.headingRow}
            label="Row number"
            hint="Zoom can put a summary above the headings."
            name="headingRow"
            type="number"
            min={1}
            max={5000}
            defaultValue={seen.headingRow}
            required
          />
          <Button type="submit" variant="secondary">
            Use this row
          </Button>
        </form>
      </Card>

      <Card title="2. What the columns hold">
        <form action={path} className="grid max-w-md gap-4">
          {target}
          <input type="hidden" name="headingRow" value={seen.headingRow} />
          {roles.map(([name, label]) => {
            const required = name === 'joined' || name === 'left';
            return (
              <SelectField
                key={`${name}-${seen.headingRow}`}
                label={label}
                name={name}
                defaultValue={params[name] ?? seen.guess[name]}
                required={required}
              >
                <option value="">{required ? 'Choose' : 'Not in this file'}</option>
                {headings.map((heading) => (
                  <option key={heading}>{heading}</option>
                ))}
              </SelectField>
            );
          })}
          <SelectField
            label="How dates are written"
            name="dayOrder"
            defaultValue={params.dayOrder ?? ''}
            required
          >
            <option value="">Choose</option>
            {orders.map(([value, name]) => (
              <option key={value} value={value}>
                {name}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Time zone of the file"
            hint="Usually the time zone in the settings of the Zoom account."
            name="timeZone"
            defaultValue={params.timeZone ?? ''}
            required
          >
            <option value="">Choose</option>
            {timeZones.map((zone) => (
              <option key={zone}>{zone}</option>
            ))}
          </SelectField>
          <Button type="submit" variant="secondary">
            Show me the result
          </Button>
        </form>
      </Card>

      {params.joined !== undefined && !columns && (
        <Alert tone="danger" title={eventProblems.columns} />
      )}
      {seen.unreadable && <Alert tone="danger" title={eventProblems.unreadable_file} />}
      {columns && report && facts && (
        <>
          <Card title="3. The result">
            <ul className="grid gap-1">
              <li>Rows that can be added: {report.rows.length}</li>
              <li>Rows with a problem: {report.broken.length}</li>
              <li>Without a usable email address: {facts.withoutEmail}</li>
              <li>Exact repeats of another row: {facts.repeated}</li>
              <li>More than an hour outside the event: {facts.outside}</li>
              {facts.first && facts.last && (
                <li>
                  From {formatTime(facts.first)} to {formatTime(facts.last)} (Lagos time)
                </li>
              )}
            </ul>
          </Card>
          {report.rows.length === 0 ? (
            <Alert tone="danger" title={eventProblems.no_rows} />
          ) : (
            !facts.timesFit && (
              <Alert tone="warning" title="Most times are not at the time of the event">
                The time zone, the order of day and month, or the file may be wrong.
              </Alert>
            )
          )}
          {report.broken.length > 0 && (
            <Table
              caption={
                report.broken.length > 100
                  ? 'Rows with a problem, the first 100'
                  : 'Rows with a problem'
              }
              rows={report.broken.slice(0, 100)}
              rowKey={(row) => String(row.row)}
              empty="None"
              columns={[
                { header: 'Row in the file', numeric: true, cell: (row) => row.row },
                { header: 'Problem', cell: (row) => rowProblems[row.problem] },
              ]}
            />
          )}
          <Table
            caption={`How the portal reads it, the first ${Math.min(20, report.rows.length)}`}
            rows={report.rows.slice(0, 20)}
            rowKey={(row) => String(row.row)}
            empty="No rows"
            columns={[
              { header: 'Row', numeric: true, cell: (row) => row.row },
              { header: 'Name', cell: (row) => row.displayName || 'None' },
              { header: 'Email', cell: (row) => row.email ?? 'None' },
              { header: 'Joined (Lagos)', cell: (row) => formatTime(row.joinedAt) },
              { header: 'Left (Lagos)', cell: (row) => formatTime(row.leftAt) },
            ]}
          />
          {report.rows.length > 0 && attendanceOpen() && !kept.judged && (
            <Card title="4. Add it">
              <ActionForm
                action={importReportAction}
                submit={`Add ${report.rows.length} ${report.rows.length === 1 ? 'row' : 'rows'}`}
              >
                {target}
                <input type="hidden" name="headingRow" value={seen.headingRow} />
                {[...roles.map(([name]) => name), 'dayOrder', 'timeZone'].map((name) => (
                  <input key={name} type="hidden" name={name} value={params[name] ?? ''} />
                ))}
                {report.broken.length > 0 && (
                  <Reason
                    name="leftOutReason"
                    label="Why the rows with a problem may stay out"
                    hint="Or correct the file and send it again."
                  />
                )}
                {kept.versions.length > 0 && (
                  <Reason
                    name="replaceReason"
                    label="Why this replaces the report in use"
                    hint="The earlier report is kept."
                  />
                )}
                {!facts.timesFit && (
                  <Checkbox name="sure" label="I checked the times and they are right" required />
                )}
              </ActionForm>
            </Card>
          )}
        </>
      )}
    </>
  );
}
