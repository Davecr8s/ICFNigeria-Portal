import { listPublicEvents } from '@/modules/education';
import { getDatabase } from '@/platform/database/client';
import { timeRange } from '@/app/format';
import type { Entry } from './engine';

/**
 * The only records of the portal that search reads: the same list that `/events` shows to everybody. It holds events
 * that were approved as public, never a draft, an event for members, a joining link or who comes.
 */
export async function publicEvents(): Promise<Entry[]> {
  return (await listPublicEvents(getDatabase())).map((event) => {
    const when = timeRange(event.startsAt, event.endsAt, 'Africa/Lagos');
    return {
      title: event.title,
      href: `/events/${event.id}`,
      category: 'Events',
      summary: `${when}, Lagos time.`,
      text: [
        `${when}, Lagos time. ${event.description ?? ''}`.trim(),
        ...(event.hostName ? [`Host: ${event.hostName}`] : []),
      ],
      note: event.state === 'cancelled' ? 'Cancelled' : undefined,
    };
  });
}
