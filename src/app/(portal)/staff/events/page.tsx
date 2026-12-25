import type { Metadata } from 'next';
import { ActionForm } from '@/app/action-form';
import { eventStateNames, eventStateTones } from '@/app/event-words';
import { formatDate } from '@/app/format';
import { accessTo, labelOf } from '@/app/routes';
import {
  eventsOpen,
  getEvent,
  listEvents,
  listWaitingEvents,
  type EventView,
} from '@/modules/education';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { Card } from '@/ui/card';
import { SelectField, TextAreaField } from '@/ui/field';
import { PageState } from '@/ui/page-state';
import { Alert, Chip } from '@/ui/status';
import { cancelEventAction, decideEventAction } from '../education/events/actions';
import { EventFacts, Practical, Reason } from '../education/events/parts';

const path = '/staff/events';
export const metadata: Metadata = { title: labelOf(path) };

export default async function EventApprovalsPage() {
  const actor = await requirePermission(...accessTo(path));
  const db = getDatabase();
  const standIn = !actor.roles.includes('membership_director');
  const waiting = await listWaitingEvents(db, actor);
  const published = await Promise.all(
    (await listEvents(db, actor))
      .filter((event) => event.state === 'published')
      .reverse()
      .map(({ id }) => getEvent(db, actor, id)),
  );
  return (
    <>
      <h1 className="text-title">{labelOf(path)}</h1>
      <p className="max-w-prose">
        Education prepares events. The Membership Director decides what is published and who sees
        it.
      </p>
      {standIn && (
        <Alert tone="info" title="You can step in while the Membership Director is away">
          Say why each time. The Membership Director gets a message.
        </Alert>
      )}
      {!eventsOpen() && (
        <Alert tone="info" title="Events are closed">
          You can decide, but nobody else sees an event until ICF Nigeria has confirmed its rules in
          writing (D12).
        </Alert>
      )}
      {waiting.length === 0 && <PageState kind="empty" title="Nothing is waiting for a decision" />}
      {waiting.map((event) => (
        <Card
          key={event.id}
          title={event.title}
          status={
            <Chip tone="warning">
              {event.change ? 'Change to approve' : 'New event to approve'}
            </Chip>
          }
        >
          {event.change && <h3 className="mb-3 font-bold">As it is now</h3>}
          <EventFacts event={event} />
          {event.change && (
            <>
              <h3 className="mt-8 mb-3 font-bold">As it would be</h3>
              <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
                <Practical id={event.id} event={event.change} change />
              </dl>
            </>
          )}
          <div className="mt-6">
            <Decide event={event} standIn={standIn} />
          </div>
        </Card>
      ))}
      {published.length > 0 && <h2 className="text-heading">Published events</h2>}
      {published.map(
        (event) =>
          event && (
            <Card
              key={event.id}
              level="h3"
              title={event.title}
              status={
                <Chip tone={eventStateTones[event.state]}>{eventStateNames[event.state]}</Chip>
              }
            >
              <EventFacts event={event} />
              <div className="mt-6">
                {event.hadAHand ? (
                  <p>You helped to prepare this event, so someone else must cancel it.</p>
                ) : (
                  <ActionForm
                    action={cancelEventAction}
                    submit="Cancel this event"
                    about={event.title}
                    variant="danger"
                  >
                    <input type="hidden" name="event" value={event.id} />
                    <p>Everyone with a place gets a message. It cannot be opened again.</p>
                    <Reason hint="For the record. People with a place do not see it." />
                    {standIn && <Away />}
                  </ActionForm>
                )}
              </div>
            </Card>
          ),
      )}
    </>
  );
}

const Away = () => (
  <TextAreaField
    label="Why you stand in for the Membership Director"
    name="away"
    minLength={5}
    maxLength={1000}
    rows={2}
    required
  />
);

function Decide({ event, standIn }: { event: EventView; standIn: boolean }) {
  const { request, pictureReady } = event.change ?? event;
  if (!request) return null;
  if (event.hadAHand) return <p>You helped to prepare this, so someone else must decide.</p>;
  return (
    <div className="grid gap-5">
      <p>
        Sent by {request.by} on {formatDate(request.askedAt)}: {request.reason}
      </p>
      {!pictureReady && (
        <Alert tone="warning" title="The picture is not ready">
          It is still being checked, or was refused. You can return this, but not approve it.
        </Alert>
      )}
      <ActionForm
        action={decideEventAction}
        submit="Record the decision"
        about={`on ${event.title}`}
      >
        <input type="hidden" name="event" value={event.id} />
        <input type="hidden" name="request" value={request.id} />
        <SelectField label="Decision" name="decision" defaultValue="" required>
          <option value="" disabled>
            Choose
          </option>
          <option value="approved">
            {event.change ? 'Approve this change' : 'Approve and publish'}
          </option>
          <option value="returned">Return it for changes</option>
        </SelectField>
        <Reason />
        {standIn && <Away />}
      </ActionForm>
    </div>
  );
}
