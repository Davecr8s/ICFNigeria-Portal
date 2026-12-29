import type { Metadata } from 'next';
import Link from 'next/link';
import { formatDate } from '@/app/format';
import { accessTo, labelOf } from '@/app/routes';
import {
  getPageViews,
  mostPages,
  viewPeriods,
  viewsOpen,
  type PageViews,
  type ViewPeriod,
} from '@/modules/website';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { Card } from '@/ui/card';
import { PageState } from '@/ui/page-state';
import { Alert } from '@/ui/status';
import { publicPages } from '@/website/search/search';
import { isCounted, type ViewDevice, type ViewSource } from '@/website/views/kinds';
import { Bars } from './bars';
import { DaysChart } from './days-chart';

const path = '/admin/dashboard/page-views';
export const metadata: Metadata = { title: labelOf(path) };

const deviceNames: Record<ViewDevice, string> = { phone: 'Phone', computer: 'Computer or tablet' };
const sourceNames: Record<Exclude<ViewSource, 'site'>, [string, string]> = {
  search: ['Search engine', 'Such as Google or Bing'],
  social: ['Social media', 'Such as LinkedIn, Facebook, Instagram or X'],
  other: ['Another website', 'A link on any other site'],
  direct: ['Directly', 'A typed address, a bookmark, an email, or an app that does not say'],
};
const dayOf = (day: string) => formatDate(new Date(`${day}T12:00:00Z`));
const number = (value: number) => value.toLocaleString('en-GB');
const link = 'text-indigo inline-block py-1 font-semibold underline underline-offset-4';

function hrefOf(days: ViewPeriod, page?: string) {
  const query = new URLSearchParams({ days: String(days), ...(page ? { page } : {}) });
  return `${path}?${query}`;
}

/** Decision 56 says what is counted, what never is, and why it is closed on a server. */
export default async function PageViewsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requirePermission(...accessTo(path));
  if (!viewsOpen())
    return (
      <>
        <h1 className="text-title">{labelOf(path)}</h1>
        <Alert tone="info" title="This part is not open yet">
          Nothing is counted. It opens once the privacy lead has approved counting how often the
          public pages are opened.
        </Alert>
      </>
    );

  const asked = await searchParams;
  const days = viewPeriods.find((one) => String(one) === asked.days) ?? 30;
  const page = typeof asked.page === 'string' && isCounted(asked.page) ? asked.page : undefined;
  const [views, titles] = await Promise.all([
    getPageViews(getDatabase(), actor, { days, page }),
    publicPages(),
  ]);
  const titleOf = (address: string) => titles.get(address) ?? 'No longer on the website';
  return (
    <>
      <div className="grid gap-3">
        {page && (
          <p>
            <Link href={hrefOf(days)} className={link}>
              All pages
            </Link>
          </p>
        )}
        <h1 className="text-title wrap-anywhere">
          {page ? `Page views: ${titleOf(page)}` : labelOf(path)}
        </h1>
        <p className="max-w-prose">
          How often {page ? <span className="wrap-anywhere">{page}</span> : 'the public pages'}{' '}
          {page ? 'was' : 'were'} opened. These are views, not people: one person who opens a page
          three times counts three times. Your own visits count too.
        </p>
      </div>
      <nav aria-label="Period">
        <ul className="flex flex-wrap gap-2">
          {viewPeriods.map((one) => (
            <li key={one}>
              <Link
                href={hrefOf(one, page)}
                aria-current={one === days ? 'true' : undefined}
                className="border-control rounded-control text-ink hover:bg-line aria-[current=true]:border-ink aria-[current=true]:bg-ink flex min-h-11 items-center border bg-white px-4 font-semibold aria-[current=true]:text-white"
              >
                {one} days
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {views && views.since === null ? (
        <PageState kind="empty" title="Nothing has been counted yet">
          Open a page of the website, then come back.
        </PageState>
      ) : (
        views && <Totals views={views} days={days} page={page} titleOf={titleOf} />
      )}
    </>
  );
}

function Totals({
  views,
  days,
  page,
  titleOf,
}: {
  views: PageViews;
  days: ViewPeriod;
  page?: string;
  titleOf: (address: string) => string;
}) {
  const { total, earlier, since } = views;
  const arrivals = views.sources.filter(
    (one): one is { kind: Exclude<ViewSource, 'site'>; views: number } => one.kind !== 'site',
  );
  const arrived = arrivals.reduce((all, one) => all + one.views, 0);
  const share = (part: number, whole: number) => (whole ? part / whole : 0);
  return (
    <>
      <Card title="Views per day">
        <p className="mb-10">
          <span className="text-ink block text-5xl font-bold" data-total>
            {number(total)}
          </span>
          <span className="block">
            {total === 1 ? 'view' : 'views'} in the last {days} days, today included
          </span>
          <span className="text-muted block text-sm">
            {earlier === null
              ? `Counted since ${dayOf(since!)}. A comparison appears once ${days * 2} days have been counted.`
              : `${number(earlier)} in the ${days} days before`}
          </span>
        </p>
        <DaysChart
          title={`Views per day in the last ${days} days`}
          days={views.days.map((one) => ({ ...one, label: dayOf(one.day) }))}
        />
      </Card>
      <div className="gap-stack grid items-start xl:grid-cols-2">
        <Card title="Where visits came from">
          <Bars
            label="Where visits came from"
            rows={arrivals.map(({ kind, views: count }) => ({
              key: kind,
              label: sourceNames[kind][0],
              note: sourceNames[kind][1],
              views: count,
              share: share(count, arrived),
            }))}
          />
          <p className="text-muted mt-5 text-sm">
            Only the first page of a visit. Views that came from another page of this website:{' '}
            {number(total - arrived)}.
          </p>
        </Card>
        <Card title="Phone or computer">
          <Bars
            label="Phone or computer"
            rows={views.devices.map(({ kind, views: count }) => ({
              key: kind,
              label: deviceNames[kind],
              views: count,
              share: share(count, total),
            }))}
          />
        </Card>
      </div>
      {!page && (
        <Card title="Most read pages">
          {views.pages.length ? (
            <Bars
              label="Most read pages"
              rows={views.pages.map((one) => ({
                key: one.page,
                label: (
                  <Link href={hrefOf(days, one.page)} className={link}>
                    {titleOf(one.page)}
                  </Link>
                ),
                note: one.page,
                views: one.views,
              }))}
            />
          ) : (
            <p>No page was opened in these days.</p>
          )}
          {views.pages.length === mostPages && (
            <p className="text-muted mt-5 text-sm">Only the first {mostPages} are listed.</p>
          )}
        </Card>
      )}
    </>
  );
}
