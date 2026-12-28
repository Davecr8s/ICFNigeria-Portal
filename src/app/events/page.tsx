import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { eventsOpen, listPublicEvents } from '@/modules/education';
import { getDatabase } from '@/platform/database/client';
import { PageState } from '@/ui/page-state';
import { EventCalendar } from '../event-parts';
import { WebsiteFrame } from '@/website/frame';
import { PageBody, PublicPageHero } from '@/website/page-hero';

export const metadata: Metadata = { title: 'Events' };

export default async function EventsPage() {
  await connection();
  const events = await listPublicEvents(getDatabase());
  return (
    <WebsiteFrame>
      <PublicPageHero title="Events" photo="networking" />
      <PageBody>
        <div className="grid gap-8">
          {!eventsOpen() ? (
            <PageState kind="notOpen" title="Events are not open here yet">
              Follow ICF Nigeria&apos;s usual announcements for now.
            </PageState>
          ) : (
            <>
              <p>
                Members:{' '}
                <Link href="/sign-in" className="text-indigo font-semibold underline">
                  sign in
                </Link>{' '}
                to register and to see the events for members.
              </p>
              {events.length === 0 && (
                <PageState kind="empty" title="No public events are planned at the moment" />
              )}
              <EventCalendar events={events} link={(event) => `/events/${event.id}`} />
            </>
          )}
        </div>
      </PageBody>
    </WebsiteFrame>
  );
}
