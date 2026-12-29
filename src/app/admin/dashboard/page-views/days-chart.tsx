'use client';
import { useState } from 'react';
import { topOf } from './scale';

export type ChartDay = { day: string; label: string; views: number | null };

const height = 176;
const written = (views: number) => views.toLocaleString('en-GB');
const words = (views: number | null) =>
  views === null ? 'Not counted yet' : `${written(views)} ${views === 1 ? 'view' : 'views'}`;

/** One column for each day. What a column says on pointing at it is in the table below it too. */
export function DaysChart({ days, title }: { days: ChartDay[]; title: string }) {
  const [at, setAt] = useState<number>();
  const top = topOf(Math.max(1, ...days.map(({ views }) => views ?? 0)));
  const slot = 100 / days.length;
  // Wide slots would make blocks, so a column stops at 24 pixels.
  const few = days.length <= 7;
  const chosen = at === undefined ? undefined : days[at];
  const middle = (index: number) => (index + 0.5) * slot;
  const edge = at === undefined ? 0 : middle(at) < 20 ? 0 : middle(at) > 80 ? 100 : 50;
  return (
    <figure>
      <div className="flex gap-3">
        <div
          aria-hidden="true"
          className="text-muted flex h-44 flex-col justify-between text-right text-xs tabular-nums"
        >
          <span className="-translate-y-1/2">{written(top)}</span>
          <span>{written(top / 2)}</span>
          <span className="translate-y-1/2">0</span>
        </div>
        <div className="relative min-w-0 flex-1" onPointerLeave={() => setAt(undefined)}>
          <svg
            role="img"
            aria-label={`${title}. The same numbers are in the table below.`}
            width="100%"
            height={height}
            className="block"
          >
            {[0.5, height / 2, height - 0.5].map((y) => (
              <line key={y} x1="0" x2="100%" y1={y} y2={y} className="stroke-line" />
            ))}
            {days.map(({ day, views }, index) => {
              const tall = ((views ?? 0) / top) * height;
              return (
                <g key={day}>
                  {tall > 0 && (
                    // Reaches below the edge of the picture, so only its top is round.
                    <rect
                      x={`${few ? middle(index) : (index + 0.15) * slot}%`}
                      width={few ? 24 : `${slot * 0.7}%`}
                      transform={few ? 'translate(-12 0)' : undefined}
                      y={height - Math.max(tall, 2)}
                      height={Math.max(tall, 2) + 8}
                      rx={days.length > 30 ? 1 : 4}
                      className={index === at ? 'fill-indigo-dark' : 'fill-indigo'}
                    />
                  )}
                  <rect
                    data-day={day}
                    x={`${index * slot}%`}
                    width={`${slot}%`}
                    height={height}
                    className={index === at ? 'fill-ink/5' : 'fill-transparent'}
                    onPointerEnter={() => setAt(index)}
                    onPointerDown={() => setAt(index)}
                  />
                </g>
              );
            })}
          </svg>
          {chosen && (
            <div
              aria-hidden="true"
              data-readout
              className="bg-ink rounded-control pointer-events-none absolute -top-3 z-10 px-3 py-2 text-sm whitespace-nowrap text-white"
              style={{ left: `${middle(at!)}%`, transform: `translate(-${edge}%, -100%)` }}
            >
              <span className="block font-bold tabular-nums">{words(chosen.views)}</span>
              {chosen.label}
            </div>
          )}
          <div
            aria-hidden="true"
            className="text-muted mt-2 flex justify-between text-xs whitespace-nowrap"
          >
            <span>{days[0]!.label}</span>
            <span>{days.at(-1)!.label}</span>
          </div>
        </div>
      </div>
      <details className="mt-4 text-sm">
        <summary className="text-indigo min-h-6 cursor-pointer py-1 underline">
          Show each day as a table
        </summary>
        <div
          tabIndex={0}
          role="region"
          aria-label={title}
          className="mt-2 max-h-80 overflow-y-auto"
        >
          <table className="w-full max-w-sm text-left">
            <caption className="sr-only">{title}</caption>
            <thead>
              <tr className="border-line text-muted border-b">
                <th scope="col" className="py-2 font-semibold">
                  Day
                </th>
                <th scope="col" className="py-2 text-right font-semibold">
                  Views
                </th>
              </tr>
            </thead>
            <tbody>
              {days.toReversed().map(({ day, label, views }) => (
                <tr key={day} className="border-line border-b">
                  <th scope="row" className="py-1.5 font-normal">
                    {label}
                  </th>
                  <td className="text-ink py-1.5 text-right font-semibold tabular-nums">
                    {views === null ? 'Not counted yet' : written(views)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
