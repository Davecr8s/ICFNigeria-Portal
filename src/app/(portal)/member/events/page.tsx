import type { Metadata } from 'next';
import Link from 'next/link';
import { ActionForm } from '@/app/action-form';
import { EventCalendar, EventDetails, Joining, PlaceChip } from '@/app/event-parts';
import { accessTo, labelOf } from '@/app/routes';
import { eventsOpen, getMemberEvent, listMemberEvents } from '@/modules/education';
import { requirePermission, requireStanding } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { Card } from '@/ui/card';
import { PageState } from '@/ui/page-state';
import type { SearchParams } from '@/ui/queue-state';
import { Chip } from '@/ui/status';
import { cancelPlaceAction, registerAction } from './actions';

const path = '/member/events';
export const metadata: Metadata = { title: labelOf(path) };

export default async function EventsPage({
  searchParams,
}: {
  searchParams?: Promise<SearchParams>;
}) {
  const actor = await requirePermission(...accessTo(path));
  await requireStanding(actor, 'current');
  const chosen = (await searchParams)?.event;
  if (typeof chosen === 'string') return <OneEvent id={chosen} actor={actor} />;
  const events = await listMemberEvents(getDatabase(), actor);
  return (
    <>
      <h1 className="text-title">{labelOf(path)}</h1>
      {!eventsOpen() ? (
        <PageState kind="notOpen" title="Not open yet">
          Events you can join will appear here.
        </PageState>
      ) : events.length === 0 ? (
        <PageState kind="empty" title="No events are planned at the moment" />
      ) : (
        <EventCalendar
          events={events}
          link={(event) => `${path}?event=${event.id}`}
          mark={(event) =>
            event.hasPlace && event.state !== 'cancelled' ? (
              <Chip tone="success">You have a place</Chip>
            ) : undefined
          }
        />
      )}
    </>
  );
}

async function OneEvent({
  id,
  actor,
}: {
  id: string;
  actor: Awaited<ReturnType<typeof requirePermission>>;
}) {
  const event = await getMemberEvent(getDatabase(), actor, id);
  const back = (
    <p>
      <Link href={path} className="text-indigo inline-block py-1 font-semibold underline">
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
  const hidden = <input type="hidden" name="event" value={event.id} />;
  const mayChange = event.state === 'open' || event.state === 'full';
  return (
    <>
      {back}
      <h1 className="text-title wrap-anywhere">{event.title}</h1>
      <div role="status">
        {event.hasPlace && event.state !== 'cancelled' ? (
          <Chip tone="success">You have a place</Chip>
        ) : (
          <PlaceChip event={event} />
        )}
      </div>
      <EventDetails event={event} />
      {event.hasPlace && (mayChange || event.state === 'started') && (
        <Card title="How to join">
          <Joining joining={event.joining} />
        </Card>
      )}
      {!event.hasPlace && event.state === 'open' && (
        <ActionForm action={registerAction} submit="Register">
          {hidden}
        </ActionForm>
      )}
      {!event.hasPlace && event.state === 'full' && (
        <p>If someone cancels, their place opens again here.</p>
      )}
      {event.hasPlace && mayChange && (
        <Card title="Cannot come?">
          <ActionForm action={cancelPlaceAction} submit="Cancel my place" variant="secondary">
            {hidden}
            <p>Someone else can then have it.</p>
          </ActionForm>
        </Card>
      )}
    </>
  );
}
