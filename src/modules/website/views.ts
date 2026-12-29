import { and, desc, eq, sql, sum } from 'drizzle-orm';
import { z } from 'zod';
import { getEnv } from '@/platform/config/env';
import type { Database } from '@/platform/database/client';
import { pageView } from '@/platform/database/schema';
import { decide, type Actor } from '@/platform/permissions/policy';
import { isCounted, viewDevices, viewSources } from '@/website/views/kinds';
import { WebsiteError } from './errors';

export const viewsOpen = () => getEnv().PAGE_VIEWS_MODE === 'open';
export const viewPeriods = [7, 30, 90] as const;
export type ViewPeriod = (typeof viewPeriods)[number];
/** How many of the most read pages are listed. */
export const mostPages = 50;

const today = sql`(now() at time zone 'Africa/Lagos')::date`;

/**
 * Adds one to the total of today, for one page. Anybody may send this, so nothing in it is believed: the page must be one
 * that visitors can open now, which `known` answers. Anything else is left out without a word.
 */
export async function countPageView(
  db: Database,
  input: unknown,
  known: (path: string) => Promise<ReadonlyMap<string, string>>,
): Promise<boolean> {
  if (!viewsOpen()) return false;
  const parsed = z
    .strictObject({
      page: z.string().max(200).refine(isCounted),
      device: z.enum(viewDevices),
      source: z.enum(viewSources),
    })
    .safeParse(input);
  if (!parsed.success) return false;
  const { page, device, source } = parsed.data;
  if (!(await known(page)).has(page)) return false;
  await db
    .insert(pageView)
    .values({ day: today, page, device, source, views: 1 })
    .onConflictDoUpdate({
      target: [pageView.day, pageView.page, pageView.device, pageView.source],
      set: { views: sql`${pageView.views} + 1` },
    });
  return true;
}

function mayRead(actor: Actor) {
  if (decide(actor, 'page_view_totals:view') !== 'allowed') throw new WebsiteError('not_allowed');
}
const total = sql<number>`coalesce(${sum(pageView.views)}, 0)`.mapWith(Number);

/** Totals of the last days, today included, for all pages or one. Null while nothing is counted. */
export async function getPageViews(
  db: Database,
  actor: Actor,
  { days, page }: { days: ViewPeriod; page?: string },
) {
  mayRead(actor);
  if (!viewsOpen()) return null;
  const onPage = page === undefined ? undefined : eq(pageView.page, page);
  const inPeriod = and(onPage, sql`${pageView.day} > ${today} - ${days}::int`);
  const before = and(
    onPage,
    sql`${pageView.day} > ${today} - ${days * 2}::int and ${pageView.day} <= ${today} - ${days}::int`,
  );
  const by = <Column extends typeof pageView.device | typeof pageView.source>(column: Column) =>
    db.select({ kind: column, views: total }).from(pageView).where(inPeriod).groupBy(column);

  const [perDay, [earlier], [start], pages, devices, sources] = await Promise.all([
    db
      .select({ day: pageView.day, views: total })
      .from(pageView)
      .where(inPeriod)
      .groupBy(pageView.day),
    db.select({ views: total }).from(pageView).where(before),
    db
      .select({
        today: sql<string>`${today}::text`,
        since: sql<string | null>`min(${pageView.day})::text`,
        // Fewer days cannot be compared with a whole period.
        whole: sql<boolean>`coalesce(min(${pageView.day}) <= ${today} - ${days * 2 - 1}::int, false)`,
      })
      .from(pageView),
    db
      .select({ page: pageView.page, views: total })
      .from(pageView)
      .where(inPeriod)
      .groupBy(pageView.page)
      .orderBy(desc(total), pageView.page)
      .limit(mostPages),
    by(pageView.device),
    by(pageView.source),
  ]);
  const { today: lastDay, since, whole } = start!;
  const of = (rows: { kind: string; views: number }[], kind: string) =>
    rows.find((row) => row.kind === kind)?.views ?? 0;
  const end = Date.parse(lastDay);
  return {
    total: perDay.reduce((all, { views }) => all + views, 0),
    /** Of the same number of days before. Null when counting had not begun then. */
    earlier: whole ? earlier!.views : null,
    since,
    days: Array.from({ length: days }, (_, index) => {
      const day = new Date(end - (days - 1 - index) * 86_400_000).toISOString().slice(0, 10);
      return {
        day,
        // Before the first day nobody counted, which is not the same as no views.
        views:
          since === null || day < since
            ? null
            : (perDay.find((one) => one.day === day)?.views ?? 0),
      };
    }),
    pages,
    devices: viewDevices.map((kind) => ({ kind, views: of(devices, kind) })),
    sources: viewSources.map((kind) => ({ kind, views: of(sources, kind) })),
  };
}
export type PageViews = NonNullable<Awaited<ReturnType<typeof getPageViews>>>;
