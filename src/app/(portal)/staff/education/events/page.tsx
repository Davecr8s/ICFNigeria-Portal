import type { Metadata } from 'next';
import Link from 'next/link';
import { ActionForm } from '@/app/action-form';
import { UploadForm } from '@/app/files/upload-form';
import { eventStateNames, eventStateTones } from '@/app/event-words';
import { formatDate, formatTime } from '@/app/format';
import { accessTo, labelOf } from '@/app/routes';
import {
  eventsOpen,
  getEvent,
  getSession,
  listAttendees,
  listEvents,
  listRules,
  zoomReady,
  type EventListRow,
  type EventState,
} from '@/modules/education';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import type { Actor } from '@/platform/permissions/policy';
import { buttonClass } from '@/ui/button';
import { Card } from '@/ui/card';
import { Field, SelectField, TextAreaField } from '@/ui/field';
import { PageState } from '@/ui/page-state';
import type { SearchParams } from '@/ui/queue-state';
import { Alert, Chip } from '@/ui/status';
import { Table } from '@/ui/table';
import { LinkedDecisions } from '../../../linked-decisions';
import {
  discardEventAction,
  proposeChangeAction,
  removePictureAction,
  requestSessionAction,
  saveEventAction,
  saveJoiningAction,
  setPictureAction,
  setSessionAction,
  submitEventAction,
  withdrawChangeAction,
  withdrawEventAction,
} from './actions';
import { DraftFields, EventFacts, Practical, PracticalFields, PracticeNote, Reason } from './parts';

const path = '/staff/education/events';
export const metadata: Metadata = { title: labelOf(path) };
const link = 'text-indigo inline-block py-1 font-semibold underline underline-offset-4';

export default async function EducationEventsPage({
  searchParams,
}: {
  searchParams?: Promise<SearchParams>;
}) {
  const actor = await requirePermission(...accessTo(path));
  const chosen = (await searchParams)?.event;
  if (chosen === 'new') return <NewEvent actor={actor} />;
  if (typeof chosen === 'string') return <OneEvent actor={actor} id={chosen} />;
  const events = await listEvents(getDatabase(), actor);
  const now = new Set<EventState>(['draft', 'waiting', 'published']);
  const groups: [string, EventListRow[]][] = [
    ['Being prepared and coming up', events.filter((event) => now.has(event.state)).reverse()],
    ['Ended and cancelled', events.filter((event) => !now.has(event.state))],
  ];
  return (
    <>
      <p>
        <Link href="/staff/education" className={link}>
          Back to Education
        </Link>
      </p>
      <h1 className="text-title">{labelOf(path)}</h1>
      <Closed />
      <p>
        <Link href={`${path}?event=new`} className={buttonClass()}>
          New event
        </Link>
      </p>
      {groups.map(([caption, rows]) => (
        <Table
          key={caption}
          caption={caption}
          rows={rows}
          rowKey={(row) => row.id}
          empty="None"
          columns={[
            {
              header: 'Event',
              cell: (row) => (
                <Link href={`${path}?event=${row.id}`} className={link}>
                  {row.title}
                </Link>
              ),
            },
            { header: 'Starts (Lagos)', cell: (row) => formatTime(row.startsAt) },
            {
              header: 'Status',
              cell: (row) => (
                <Chip tone={eventStateTones[row.state]}>
                  {row.changeWaits ? 'Change waiting' : eventStateNames[row.state]}
                </Chip>
              ),
            },
            {
              header: 'Places taken',
              numeric: true,
              cell: (row) => (row.capacity ? `${row.taken} of ${row.capacity}` : 'Not set'),
            },
          ]}
        />
      ))}
    </>
  );
}

const Closed = () =>
  !eventsOpen() && (
    <Alert tone="info" title="Events are closed">
      You can prepare events. Nobody else sees them until ICF Nigeria has confirmed its rules in
      writing (D12).
    </Alert>
  );

const Back = () => (
  <p>
    <Link href={path} className={link}>
      All events
    </Link>
  </p>
);

async function NewEvent({ actor }: { actor: Actor }) {
  const rules = await listRules(getDatabase(), actor);
  return (
    <>
      <Back />
      <h1 className="text-title">New event</h1>
      <ActionForm action={saveEventAction} submit="Save the draft">
        <DraftFields rules={rules} />
      </ActionForm>
    </>
  );
}

async function OneEvent({ actor, id }: { actor: Actor; id: string }) {
  const db = getDatabase();
  const event = await getEvent(db, actor, id);
  if (!event)
    return (
      <>
        <Back />
        <h1 className="text-title">{labelOf(path)}</h1>
        <PageState kind="error" title="This event was not found" />
      </>
    );
  const rules = event.state === 'draft' ? await listRules(db, actor, event.attendanceRuleId) : [];
  const attendees = event.publishedAt ? await listAttendees(db, actor, event.id) : [];
  const session = await getSession(db, actor, event.id);
  const hidden = <input type="hidden" name="event" value={event.id} />;
  const ahead = event.state === 'published' && event.startsAt > new Date();
  return (
    <>
      <Back />
      <h1 className="text-title wrap-anywhere">{event.title}</h1>
      <Closed />
      <Card
        title="The event"
        status={<Chip tone={eventStateTones[event.state]}>{eventStateNames[event.state]}</Chip>}
      >
        <EventFacts event={event} />
        {event.imageFileId && !event.pictureReady && (
          <p className="mt-4">
            The picture is still being checked, or was refused. Your messages say which.
          </p>
        )}
      </Card>
      <LinkedDecisions actor={actor} kind="event" id={event.id} />

      {event.state === 'draft' && (
        <>
          <Card title="Change the draft">
            <ActionForm action={saveEventAction} submit="Save the draft">
              <DraftFields event={event} rules={rules} />
            </ActionForm>
          </Card>
          <Card title="Picture">
            <div className="grid gap-8">
              <UploadForm
                kind="event_image"
                attach={setPictureAction}
                added="Added. It is being checked."
                submit={event.imageFileId ? 'Replace the picture' : 'Add the picture'}
              >
                {hidden}
                <p>Use only a picture that ICF Nigeria may publish. The approver sees it too.</p>
                <Field
                  label="What the picture shows"
                  hint="For people who cannot see it."
                  name="imageAlt"
                  minLength={3}
                  maxLength={250}
                  autoComplete="off"
                  required
                />
              </UploadForm>
              {event.imageFileId && (
                <ActionForm
                  action={removePictureAction}
                  submit="Take the picture out"
                  variant="secondary"
                >
                  {hidden}
                </ActionForm>
              )}
            </div>
          </Card>
          <Card title="Send for approval">
            <ActionForm action={submitEventAction} submit="Send for approval">
              {hidden}
              <p>The Membership Director reads exactly what is shown above, then decides.</p>
              <Reason hint="What the approver should know." />
            </ActionForm>
          </Card>
        </>
      )}

      {event.state === 'waiting' && event.request && (
        <Card title="Waiting for approval">
          <div className="grid gap-5">
            <p>
              Sent by {event.request.by} on {formatDate(event.request.askedAt)}:{' '}
              {event.request.reason}
            </p>
            <ActionForm action={withdrawEventAction} submit="Withdraw it" variant="secondary">
              {hidden}
            </ActionForm>
          </div>
        </Card>
      )}

      {event.change && (
        <Card title="A change is waiting for approval">
          <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
            <Practical id={event.id} event={event.change} change />
          </dl>
          <div className="mt-6 grid gap-5">
            <p>
              Sent by {event.change.request.by}: {event.change.request.reason}
            </p>
            <ActionForm
              action={withdrawChangeAction}
              submit="Withdraw the change"
              variant="secondary"
            >
              {hidden}
            </ActionForm>
          </div>
        </Card>
      )}

      {['draft', 'waiting', 'published'].includes(event.state) && (
        <Card title="Joining details">
          <ActionForm action={saveJoiningAction} submit="Save the joining details">
            {hidden}
            <p>
              Only people with a place see these. If they change after publishing, those people get
              a message.
            </p>
            <Field
              label="Link for participants"
              hint="Not the link of the host."
              name="link"
              type="url"
              maxLength={1000}
              defaultValue={event.joining?.link}
              autoComplete="off"
              required
            />
            <TextAreaField
              label="Note, if you need one"
              hint="Never a host key or an account password."
              name="note"
              maxLength={1000}
              defaultValue={event.joining?.note ?? ''}
            />
          </ActionForm>
        </Card>
      )}

      {event.state !== 'cancelled' && (
        <Card title="Zoom session">
          <div className="grid gap-6">
            {zoomReady() && <PracticeNote />}
            {session && (
              <p>
                {session.kind === 'webinar' ? 'Webinar' : 'Meeting'}{' '}
                {session.number ?? 'without a number yet'}.{' '}
                {session.managed
                  ? `Made by the portal. ${session.status === 'done' ? 'Zoom has the present details.' : 'Zoom does not have the present details yet.'} Registrations that Zoom does not have yet: ${session.behind}.`
                  : 'Made in Zoom by hand. The portal sends nothing to it.'}
              </p>
            )}
            {session?.managed && (
              <p>
                <Link href="/staff/education/zoom" className={link}>
                  See what is waiting or failed
                </Link>
              </p>
            )}
            {!session && ahead && zoomReady() && (
              <ActionForm action={requestSessionAction} submit="Make the session">
                {hidden}
                <p>The portal makes it and sends the registrations.</p>
                <SessionKind />
              </ActionForm>
            )}
            {!session?.managed && (
              <ActionForm
                action={setSessionAction}
                submit="Save the number"
                variant={session ? 'secondary' : undefined}
              >
                {hidden}
                {!session && <p>Did someone make the session in Zoom already? Keep its number.</p>}
                <SessionKind value={session?.kind} />
                <Field
                  label="Zoom number"
                  hint="9 to 12 digits. Never the passcode."
                  name="number"
                  inputMode="numeric"
                  maxLength={20}
                  defaultValue={session?.number ?? ''}
                  autoComplete="off"
                  required
                />
              </ActionForm>
            )}
          </div>
        </Card>
      )}

      {event.publishedAt && event.startsAt <= new Date() && event.state !== 'cancelled' && (
        <p>
          <Link href={`/staff/education/attendance?event=${event.id}`} className={link}>
            Attendance of this event
          </Link>
        </p>
      )}

      {ahead && !event.change && (
        <Card title="Ask for a change">
          <UploadForm
            kind="event_image"
            attach={proposeChangeAction}
            optional
            added="Sent for approval."
            submit="Send the change for approval"
          >
            {hidden}
            <p>
              People keep seeing the present details until this is approved. If the time changes,
              everyone with a place gets a message.
            </p>
            <PracticalFields event={event} required />
            <Field
              label="What the picture shows"
              hint="Needed if the event has a picture."
              name="imageAlt"
              maxLength={250}
              defaultValue={event.imageAlt ?? ''}
              autoComplete="off"
            />
            <Reason />
          </UploadForm>
        </Card>
      )}

      {event.publishedAt && (
        <Table
          caption="People with a place"
          rows={attendees}
          rowKey={(row) => row.id}
          empty="Nobody yet"
          columns={[
            { header: 'Name', cell: (row) => row.name },
            {
              header: 'Chapter ID',
              cell: (row) => (row.isMember ? row.chapterId : 'Not a member'),
            },
            { header: 'Email', cell: (row) => row.email },
            { header: 'Registered', cell: (row) => formatTime(row.registeredAt) },
          ]}
        />
      )}

      {event.state === 'draft' && (
        <Card title="Throw the draft away">
          <ActionForm action={discardEventAction} submit="Throw it away" variant="danger">
            {hidden}
            <p>It cannot be used again. The record stays.</p>
            <Reason />
          </ActionForm>
        </Card>
      )}
    </>
  );
}

const SessionKind = ({ value }: { value?: string }) => (
  <SelectField label="Kind" name="kind" defaultValue={value ?? ''} required>
    <option value="">Choose</option>
    <option value="meeting">Meeting</option>
    <option value="webinar">Webinar</option>
  </SelectField>
);
