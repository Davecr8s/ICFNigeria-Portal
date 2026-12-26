import { Suspense } from 'react';
import { formatDate, formatTime } from '@/app/format';
import { financeProblems } from '@/app/finance-words';
import { formatMoney, readPeriod, type Period } from '@/modules/finance';
import {
  figuresFor,
  type Area,
  type Figure,
  type Hidden,
  type Money,
  type Reading,
  type Share,
} from '@/modules/reporting';
import { getDatabase } from '@/platform/database/client';
import { logger } from '@/platform/logging/logger';
import type { Actor } from '@/platform/permissions/policy';
import { Button } from '@/ui/button';
import { Field } from '@/ui/field';
import { FigureCard } from '@/ui/figure-card';
import type { SearchParams } from '@/ui/queue-state';
import { Skeleton } from '@/ui/skeleton';
import { Alert } from '@/ui/status';

/** A calendar day such as 2027-01-31. Noon keeps it on that day in every time zone near Lagos. */
const day = (date: string) => formatDate(new Date(`${date}T12:00:00Z`));
export const periodWords = (period: Period) => `${day(period.from)} to ${day(period.to)}`;

const text = (value: string | string[] | undefined) =>
  typeof value === 'string' ? value.trim().slice(0, 10) : '';
/** The period in the address, or this month. `wrong` when the address made no sense. */
export function readChosenPeriod(params: SearchParams): { period: Period; wrong: boolean } {
  const chosen = readPeriod(text(params.from), text(params.to));
  return { period: chosen ?? readPeriod('', '')!, wrong: !chosen };
}

export function PeriodForm({
  path,
  period,
  wrong,
}: {
  path: string;
  period: Period;
  wrong: boolean;
}) {
  return (
    <>
      <form
        key={`${period.from}|${period.to}`}
        action={path}
        aria-label="Period"
        className="grid items-end gap-4 sm:grid-cols-[1fr_1fr_auto]"
      >
        <Field label="First day" name="from" type="date" defaultValue={period.from} required />
        <Field label="Last day" name="to" type="date" defaultValue={period.to} required />
        <Button type="submit">Show</Button>
      </form>
      {wrong && (
        <Alert tone="danger" title={financeProblems.long_period}>
          The figures are for this month instead.
        </Alert>
      )}
    </>
  );
}

/** Always with both numbers, because 50% of two people says little. */
export const shareWords = ({ part, whole }: Share) =>
  whole > 0 ? `${Math.round((part / whole) * 1000) / 10}% (${part} of ${whole})` : 'No records yet';

const hiddenWords: Record<Hidden, string> = {
  few: 'Too few to show',
  closed: 'Not open yet',
};
const show = (value: number | Money[] | Share | Hidden) =>
  typeof value === 'number'
    ? value.toLocaleString('en-GB')
    : typeof value === 'string'
      ? hiddenWords[value]
      : !Array.isArray(value)
        ? shareWords(value)
        : value.length === 0
          ? 'None'
          : value.map((one) => (
              <span key={one.currency} className="block whitespace-nowrap">
                {formatMoney(one.minor, one.currency)}
              </span>
            ));

/** The figures of one area and group. Each loads by itself, so a slow or broken one never holds back the others. */
export function Figures({
  actor,
  area,
  group,
  title,
  part,
  period = readPeriod('', '')!,
}: {
  actor: Actor;
  area: Area;
  group: Figure['group'];
  title: string;
  part?: Figure['part'];
  period?: Period;
}) {
  const own = figuresFor(actor, area).filter(
    (figure) => figure.group === group && (!part || figure.part === part),
  );
  if (!own.length) return null;
  return (
    <section className="grid gap-4">
      <h2 className="text-heading">{title}</h2>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {own.map((figure) => (
          <Suspense
            key={`${figure.key}|${period.from}|${period.to}`}
            fallback={
              <div className="border-line rounded-panel border bg-white p-4">
                <Skeleton label={`Loading: ${figure.label}`} />
              </div>
            }
          >
            <OneFigure figure={figure} actor={actor} period={period} />
          </Suspense>
        ))}
      </div>
    </section>
  );
}

async function OneFigure({
  figure,
  actor,
  period,
}: {
  figure: Figure;
  actor: Actor;
  period: Period;
}) {
  let reading: Reading | undefined;
  try {
    reading = await figure.load(getDatabase(), actor, period);
  } catch (error) {
    // The message can quote a query, so only its kind is logged.
    logger.error(
      { figure: figure.key, kind: error instanceof Error ? error.name : 'unknown' },
      'A figure could not be read',
    );
  }
  const since = reading?.since;
  return (
    <FigureCard
      label={figure.label}
      href={figure.href?.(period)}
      value={reading?.count === undefined ? undefined : show(reading.count)}
      facts={reading?.facts?.map((fact) => ({ label: fact.label, value: show(fact.value) }))}
      note={
        since &&
        `${since.label}: ${
          since.day === null
            ? 'none'
            : typeof since.day === 'string'
              ? day(since.day)
              : formatDate(since.day)
        }`
      }
      next={reading?.count === 0 ? undefined : figure.next}
      about={[
        { label: 'Meaning', value: figure.means },
        {
          label: 'Period',
          value: figure.period === 'now' ? 'Everything as it stands now' : periodWords(period),
        },
        { label: 'Comes from', value: figure.source },
        { label: 'Looked after by', value: figure.owner },
        ...(figure.draft
          ? [
              {
                label: 'Draft rule',
                value: `ICF Nigeria has not confirmed the rule behind this yet (${figure.draft}).`,
              },
            ]
          : []),
        { label: 'Read', value: formatTime(new Date()) },
      ]}
    />
  );
}
