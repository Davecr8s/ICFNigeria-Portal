import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { cache } from 'react';
import { getPublicEvent } from '@/modules/education';
import { getDatabase } from '@/platform/database/client';
import { Card } from '@/ui/card';
import { EventDetails, PlaceChip } from '../../event-parts';
import { WebsiteFrame } from '@/website/frame';
import { PageBody, PublicPageHero } from '@/website/page-hero';
import { PrivacyNote } from '../../privacy-note';
import { GuestForm } from './guest-form';

type Props = { params: Promise<{ id: string }> };
const load = cache(async (id: string) => getPublicEvent(getDatabase(), id));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const event = await load((await params).id);
  return { title: event?.title ?? 'Event not found' };
}

export default async function PublicEventPage({ params }: Props) {
  await connection();
  const event = await load((await params).id);
  if (!event) notFound();
  return (
    <WebsiteFrame>
      <PublicPageHero
        title="Events"
        photo="networking"
        heading={false}
        crumbs={[{ label: 'Events', href: '/events' }]}
      />
      <PageBody>
        <div className="grid gap-8">
          <p>
            <Link href="/events" className="text-indigo inline-block py-1 font-semibold underline">
              All events
            </Link>
          </p>
          <div className="grid justify-items-start gap-3">
            <h1 className="text-title wrap-anywhere">{event.title}</h1>
            <PlaceChip event={event} />
          </div>
          <EventDetails event={event} />
          {event.state === 'full' && <p>If someone cancels, their place opens again here.</p>}
          {event.state === 'open' && (
            <Card title="Register">
              <div className="grid max-w-md gap-5">
                <p>
                  Members:{' '}
                  <Link href="/sign-in" className="text-indigo font-semibold underline">
                    sign in
                  </Link>
                  , then open Learning and events.
                </p>
                {event.guestsAllowed ? (
                  <>
                    <p>
                      Not a member? Ask for a place here. We email you a link, and your place counts
                      once you have used it.
                    </p>
                    <PrivacyNote />
                    <GuestForm eventId={event.id} />
                  </>
                ) : (
                  <p>Only members can register for this event.</p>
                )}
              </div>
            </Card>
          )}
        </div>
      </PageBody>
    </WebsiteFrame>
  );
}
