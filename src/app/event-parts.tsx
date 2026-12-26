import type { ReactNode } from 'react';
import type { PublicEvent } from '@/modules/education';
import { Chip } from '@/ui/status';
import { placeNames, placeTones } from './event-words';
import { monthOf, timeRange } from './format';
import { LocalTime } from './local-time';

/** Always Lagos time first, with its name, then the reader's own time when it differs. */
export function EventTime({ startsAt, endsAt }: { startsAt: Date; endsAt: Date }) {
  return (
    <span>
      <span className="block">{timeRange(startsAt, endsAt, 'Africa/Lagos')} (Lagos time)</span>
      <LocalTime startsAt={startsAt.toISOString()} endsAt={endsAt.toISOString()} />
    </span>
  );
}

export function EventPicture({
  id,
  alt,
  change = false,
}: {
  id: string;
  alt: string | null;
  change?: boolean;
}) {
  if (!alt) return null;
  const address = `/api/event-picture/${id}${change ? '?change=1' : ''}`;
  return (
    <picture>
      <source media="(max-width: 767px)" srcSet={`${address}${change ? '&' : '?'}small=1`} />
      {/* next/image writes inline styles, which the security policy blocks. */}
      <img
        src={address}
        alt={alt}
        width={672}
        height={378}
        loading="lazy"
        // Its place is kept while it loads, and all of it shows: a poster may hold words up to its edges.
        className="rounded-panel bg-line aspect-video h-auto w-full max-w-2xl object-contain"
      />
    </picture>
  );
}

export const PlaceChip = ({ event }: { event: PublicEvent }) => (
  <Chip tone={placeTones[event.state]}>{placeNames[event.state]}</Chip>
);

/** What everyone who may see the event reads. */
export function EventDetails({ event }: { event: PublicEvent }) {
  return (
    <div className="grid gap-5">
      <EventPicture id={event.id} alt={event.imageAlt} />
      <dl className="grid gap-4">
        <div>
          <dt className="text-muted text-sm font-semibold">When</dt>
          <dd className="text-ink">
            <EventTime startsAt={event.startsAt} endsAt={event.endsAt} />
          </dd>
        </div>
        <div>
          <dt className="text-muted text-sm font-semibold">Host</dt>
          <dd className="text-ink wrap-anywhere">{event.hostName}</dd>
        </div>
        {event.state === 'open' && (
          <div>
            <dt className="text-muted text-sm font-semibold">Places left</dt>
            <dd className="text-ink">{event.left}</dd>
          </div>
        )}
      </dl>
      <p className="max-w-prose wrap-anywhere whitespace-pre-line">{event.description}</p>
    </div>
  );
}

/** Upcoming events under the month in Lagos. A list reads well on a phone and with a screen reader. */
export function EventCalendar<Row extends PublicEvent>({
  events,
  link,
  mark,
}: {
  events: Row[];
  link: (event: Row) => string;
  mark?: (event: Row) => ReactNode;
}) {
  const months = new Map<string, Row[]>();
  for (const event of events) {
    const month = monthOf(event.startsAt);
    months.set(month, [...(months.get(month) ?? []), event]);
  }
  return [...months].map(([month, rows]) => (
    <section key={month} aria-label={month} className="grid gap-3">
      <h2 className="text-heading">{month}</h2>
      <ul className="border-line rounded-panel divide-line divide-y border bg-white">
        {rows.map((event) => (
          <li key={event.id} className="grid gap-2 p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h3 className="min-w-0 font-bold wrap-anywhere">
                <a
                  href={link(event)}
                  className="text-indigo inline-block py-1 underline underline-offset-4"
                >
                  {event.title}
                </a>
              </h3>
              {mark?.(event) ?? <PlaceChip event={event} />}
            </div>
            <EventTime startsAt={event.startsAt} endsAt={event.endsAt} />
          </li>
        ))}
      </ul>
    </section>
  ));
}

export function Joining({ joining }: { joining: { link: string; note: string | null } | null }) {
  if (!joining) return <p>How to join is not here yet. You get a message when it is added.</p>;
  return (
    <div className="grid justify-items-start gap-3">
      <a
        href={joining.link}
        rel="noreferrer"
        referrerPolicy="no-referrer"
        className="text-indigo inline-block py-1 font-semibold wrap-anywhere underline"
      >
        Join the event
      </a>
      {joining.note && (
        <p className="max-w-prose wrap-anywhere whitespace-pre-line">{joining.note}</p>
      )}
      <p>These details are for you only. Please do not pass them on.</p>
    </div>
  );
}
