import type { ReactNode } from 'react';

export type Bar = { key: string; label: ReactNode; note?: string; views: number; share?: number };

/**
 * One row for each part, on one common scale: the whole where there are shares, or else the longest row. The number stands
 * beside it, so the bar only helps the eye.
 */
export function Bars({ rows, label }: { rows: Bar[]; label: string }) {
  const most = Math.max(1, ...rows.map(({ views }) => views));
  return (
    <ul aria-label={label} className="grid gap-4">
      {rows.map(({ key, label: name, note, views, share }) => (
        <li key={key}>
          <div className="flex items-baseline justify-between gap-4">
            <span className="text-ink min-w-0 font-medium wrap-anywhere">{name}</span>
            <span className="text-ink font-semibold tabular-nums">
              {views.toLocaleString('en-GB')}
              {share !== undefined && (
                <span className="text-muted ml-2 font-normal">{Math.round(share * 100)}%</span>
              )}
            </span>
          </div>
          {note && <p className="text-muted text-sm">{note}</p>}
          <svg aria-hidden="true" width="100%" height="8" className="mt-1.5 block">
            <rect width="100%" height="8" rx="4" className="fill-line" />
            {views > 0 && (
              <rect
                width={`${(share ?? views / most) * 100}%`}
                height="8"
                rx="4"
                className="fill-indigo"
              />
            )}
          </svg>
        </li>
      ))}
    </ul>
  );
}
