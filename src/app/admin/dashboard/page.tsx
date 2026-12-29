import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense, type ComponentProps } from 'react';
import { Figures } from '@/app/(portal)/figures';
import { formatTime } from '@/app/format';
import { accessTo, labelOf } from '@/app/routes';
import { countSignInProblems, getChangeHistory } from '@/modules/governance';
import {
  countEnquiries,
  countWaitingEnquiries,
  enquiriesOpen,
  getJobOverview,
  lateAfterDays,
} from '@/modules/notifications';
import { getPageViews, viewsOpen } from '@/modules/website';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { logger } from '@/platform/logging/logger';
import { FigureCard } from '@/ui/figure-card';
import { Skeleton } from '@/ui/skeleton';
import { changeTarget, changeWords } from './change-words';

export const metadata: Metadata = { title: labelOf('/admin/dashboard') };

const website = [
  { label: 'Homepage', href: '/', text: 'The slides, news and partners' },
  { label: 'News & Articles', href: '/news-and-articles', text: 'Every article and photograph' },
  { label: 'Shop', href: '/shop', text: 'The publications and their prices' },
  { label: 'Contact Us', href: '/contact', text: 'The form, the address and the map' },
];
const enquiryDays = 30;
const signInDays = 7;

type CardProps = ComponentProps<typeof FigureCard>;

/** One card that loads by itself. If its numbers cannot be read it says so, and the others still show. */
async function LoadedCard({
  load,
  ...card
}: Omit<CardProps, 'value' | 'facts'> & {
  load: () => Promise<Pick<CardProps, 'value' | 'facts' | 'next'>>;
}) {
  let reading: Pick<CardProps, 'value' | 'facts' | 'next'> = {};
  try {
    reading = await load();
  } catch (error) {
    // The message can quote a query, so only its kind is logged.
    logger.error(
      { figure: card.label, kind: error instanceof Error ? error.name : 'unknown' },
      'A figure could not be read',
    );
  }
  return <FigureCard {...card} {...reading} />;
}

function OwnCard(props: ComponentProps<typeof LoadedCard>) {
  return (
    <Suspense
      fallback={
        <div className="border-line rounded-panel border bg-white p-4">
          <Skeleton label={`Loading: ${props.label}`} />
        </div>
      }
    >
      <LoadedCard {...props} />
    </Suspense>
  );
}

const about = (meaning: string, period: string, source: string) => [
  { label: 'Meaning', value: meaning },
  { label: 'Period', value: period },
  { label: 'Comes from', value: source },
];

/** What the super admin sees first. Every number is read when the page opens. */
export default async function AdminDashboardPage() {
  const actor = await requirePermission(...accessTo('/admin/dashboard'));
  const db = getDatabase();
  const latest = await getChangeHistory(db, actor, { latest: 5 });
  return (
    <>
      <h1 className="text-title">{labelOf('/admin/dashboard')}</h1>
      <Figures actor={actor} area="approvals" group="todo" title="Waiting for your decision" />
      <section aria-labelledby="running" className="grid gap-4">
        <h2 id="running" className="text-heading">
          How things are running
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <OwnCard
            label="Failed background jobs"
            href="/staff/jobs"
            about={about(
              'Work that the portal could not finish by itself, such as an email.',
              'Everything as it stands now',
              'Background jobs',
            )}
            load={async () => {
              const { failed } = await getJobOverview(db, actor);
              // The list behind it stops at a hundred.
              return {
                value: failed.length < 100 ? failed.length : '100 or more',
                next: failed.length ? 'Open the list and read why each one failed.' : undefined,
              };
            }}
          />
          <OwnCard
            label="Enquiries"
            href={enquiriesOpen() ? '/admin/dashboard/enquiries' : undefined}
            about={about(
              'Messages through the Contact page, by subject. Names and words are not shown.',
              `The last ${enquiryDays} days`,
              'Contact page of the website',
            )}
            note={`In the last ${enquiryDays} days`}
            load={async () => {
              const { total, subjects, spam } = await countEnquiries(db, actor, enquiryDays);
              const open = await countWaitingEnquiries(db, actor);
              return {
                value: total,
                facts: [
                  ...(open
                    ? [{ label: 'Waiting for an answer, of any day', value: open.waiting }]
                    : []),
                  ...subjects.map((one) => ({ label: one.label, value: one.total })),
                  ...(spam ? [{ label: 'Spam, not in the number above', value: spam }] : []),
                ],
                next: open?.late
                  ? `${open.late} waiting for more than ${lateAfterDays} days. Open the list and answer the oldest first.`
                  : undefined,
              };
            }}
          />
          <OwnCard
            label="Sign-in problems"
            href="/staff/audit"
            about={about(
              'Attempts with a wrong password or code, and pages that somebody was not allowed to open. A few are normal.',
              `The last ${signInDays} days`,
              'Audit history',
            )}
            note={`In the last ${signInDays} days`}
            load={async () => {
              const { passwords, codes, refused } = await countSignInProblems(
                db,
                actor,
                signInDays,
              );
              return {
                facts: [
                  { label: 'Wrong passwords', value: passwords },
                  { label: 'Wrong codes', value: codes },
                  { label: 'Pages refused', value: refused },
                ],
              };
            }}
          />
          {viewsOpen() && (
            <OwnCard
              label="Page views"
              href="/admin/dashboard/page-views"
              about={about(
                'How often the public pages were opened. Views, not people.',
                'The last 30 days',
                'The website, without cookies',
              )}
              note="In the last 30 days"
              load={async () => ({ value: (await getPageViews(db, actor, { days: 30 }))?.total })}
            />
          )}
        </div>
      </section>
      <section aria-labelledby="latest" className="grid gap-4">
        <h2 id="latest" className="text-heading">
          Latest changes
        </h2>
        {latest.rows.length === 0 ? (
          <p>Nothing has been changed yet.</p>
        ) : (
          <>
            <ul className="border-line divide-line rounded-panel divide-y border bg-white">
              {latest.rows.map((row) => (
                <li
                  key={String(row.id)}
                  className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-5 py-3"
                >
                  <span className="min-w-0">
                    <span className="text-ink font-semibold">{changeWords(row.action)}</span>
                    <span className="block">{changeTarget(row)}</span>
                  </span>
                  <span className="text-muted text-sm">
                    {row.actor ?? 'Nobody signed in'}, {formatTime(row.occurredAt)}
                  </span>
                </li>
              ))}
            </ul>
            <p>
              <Link
                href="/admin/dashboard/history"
                className="text-indigo hover:text-indigo-dark inline-block py-2 font-semibold underline underline-offset-4"
              >
                See the whole change history
              </Link>
            </p>
          </>
        )}
      </section>
      <section aria-labelledby="the-website" className="grid gap-4">
        <h2 id="the-website" className="text-heading">
          See the website
        </h2>
        <ul className="grid gap-4 sm:grid-cols-2">
          {website.map(({ label, href, text }) => (
            <li key={href}>
              <a
                href={href}
                className="group border-line rounded-panel hover:border-indigo grid h-full content-start gap-1 border bg-white p-5 transition-colors"
              >
                <span className="text-indigo font-semibold underline-offset-4 group-hover:underline">
                  {label}
                </span>
                <span className="text-muted">{text}</span>
              </a>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
