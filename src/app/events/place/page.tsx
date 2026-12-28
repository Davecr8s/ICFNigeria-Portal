import type { Metadata } from 'next';
import { connection } from 'next/server';
import { listGuestCertificates, openGuestPlace } from '@/modules/education';
import { getDatabase } from '@/platform/database/client';
import { Card } from '@/ui/card';
import { PageState } from '@/ui/page-state';
import { Chip } from '@/ui/status';
import { CertificateCard } from '../../certificate-card';
import { EventDetails, Joining } from '../../event-parts';
import { WebsiteFrame } from '@/website/frame';
import { CertificateButton } from './certificate-button';
import { PlaceForm } from './place-form';

// The address holds a private link, so it must not travel to other sites or into a search engine.
export const metadata: Metadata = {
  title: 'Your place',
  referrer: 'no-referrer',
  robots: { index: false, follow: false },
};

export default async function PlacePage({
  searchParams,
}: {
  searchParams?: Promise<{ token?: string | string[] }>;
}) {
  await connection();
  const token = (await searchParams)?.token;
  const place = await openGuestPlace(getDatabase(), token);
  const certificates = place ? await listGuestCertificates(getDatabase(), token) : [];
  const stopped = place && ['cancelled', 'ended'].includes(place.event.state);
  const mayCancel = place?.event.state === 'open' || place?.event.state === 'full';
  return (
    <WebsiteFrame footer="small">
      <div className="grid max-w-3xl gap-8">
        <h1 className="text-title">Your place</h1>
        {!place || typeof token !== 'string' ? (
          <PageState kind="error" title="This link does not work">
            Check that you copied all of it.
          </PageState>
        ) : (
          <>
            <div role="status" className="grid justify-items-start gap-3">
              <h2 className="text-heading wrap-anywhere">{place.event.title}</h2>
              {place.event.state === 'cancelled' ? (
                <Chip tone="danger">This event is cancelled</Chip>
              ) : place.step === 'registered' ? (
                <Chip tone="success">You have a place</Chip>
              ) : place.step === 'cancelled' ? (
                <Chip tone="neutral">You gave up your place</Chip>
              ) : (
                <Chip tone="warning">Not confirmed yet</Chip>
              )}
            </div>
            {!stopped && place.step === 'confirm' && (
              <Card title="Confirm your place">
                {place.event.state === 'open' ? (
                  <PlaceForm token={token} action="confirm" submit="Confirm my place">
                    <p className="wrap-anywhere">The place is for {place.name}.</p>
                  </PlaceForm>
                ) : (
                  <p>
                    {place.event.state === 'full'
                      ? 'All places were taken before you confirmed. If someone cancels, this link works again.'
                      : 'The event has started, so no place can be confirmed.'}
                  </p>
                )}
              </Card>
            )}
            {place.step === 'expired' && !stopped && (
              <p>
                This link is more than 24 hours old.{' '}
                <a href={`/events/${place.event.id}`} className="text-indigo underline">
                  Ask for a place again
                </a>
                .
              </p>
            )}
            {place.step === 'registered' && !stopped && (
              <Card title="How to join">
                <Joining joining={place.joining} />
              </Card>
            )}
            {certificates.length > 0 && (
              <section aria-label="Your certificate" className="grid gap-4">
                <h2 className="text-heading">Your certificate</h2>
                {certificates.map((one) => (
                  <CertificateCard key={one.id} certificate={one}>
                    {one.canOpen && <CertificateButton token={token} number={one.number} />}
                  </CertificateCard>
                ))}
              </section>
            )}
            <EventDetails event={place.event} />
            {place.step === 'registered' && mayCancel && (
              <Card title="Cannot come?">
                <PlaceForm token={token} action="cancel" submit="Cancel my place">
                  <p>Someone else can then have it.</p>
                </PlaceForm>
              </Card>
            )}
          </>
        )}
      </div>
    </WebsiteFrame>
  );
}
