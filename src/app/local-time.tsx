'use client';
import { useSyncExternalStore } from 'react';
import { timeRange } from './format';

const never = () => () => {};
const here = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** The same moment on the reader's own clock. Nothing when that clock shows Lagos time, or without scripts. */
export function LocalTime({ startsAt, endsAt }: { startsAt: string; endsAt: string }) {
  const zone = useSyncExternalStore(never, here, () => null);
  if (!zone) return null;
  const range = (timeZone: string) => timeRange(new Date(startsAt), new Date(endsAt), timeZone);
  if (range(zone) === range('Africa/Lagos')) return null;
  return (
    <span className="block">
      Your time ({zone.replaceAll('_', ' ')}): {range(zone)}
    </span>
  );
}
