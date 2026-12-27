import { getEnv } from '@/platform/config/env';

/** On every page of staging, also when printed. The rules shown there are drafts, and must not look approved. */
export function PracticeNotice() {
  if (getEnv().APP_ENV !== 'staging') return null;
  return (
    <aside
      aria-label="Practice copy"
      className="border-warning bg-warning-soft text-warning px-gutter border-b py-2 text-center"
    >
      <strong>Practice copy, invented data.</strong> Fees, dates and rules are drafts, not decisions
      of ICF Nigeria. Do not enter real details of anyone.
    </aside>
  );
}
