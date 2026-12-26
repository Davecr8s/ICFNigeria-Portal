import { alertRules, type AlertKey, type Found } from './checks';

/** What was open at the last look, and when somebody was last told. */
export type Open = Partial<Record<AlertKey, { since: string; toldAt: string; count: number }>>;
export type Told = { kind: 'new' | 'still' | 'over'; key: AlertKey; count: number; since: string };

const hour = 3_600_000;
const again = { urgent: 4 * hour, soon: 24 * hour } as const;

/** Tells once when something starts, again while it lasts, and once when it is over. Never every five minutes. */
export function decideAlerts(open: Open, found: Found, now = new Date(), unknown: AlertKey[] = []) {
  const next: Open = {};
  const tell: Told[] = [];
  for (const key of Object.keys(alertRules) as AlertKey[]) {
    const before = open[key];
    const count = found[key] ?? 0;
    // A check that could not be made proves neither that it began nor that it is over.
    if (unknown.includes(key)) {
      if (before) next[key] = before;
      continue;
    }
    if (!count) {
      if (before) tell.push({ kind: 'over', key, count: 0, since: before.since });
      continue;
    }
    const since = before?.since ?? now.toISOString();
    const due = !before || +now - Date.parse(before.toldAt) >= again[alertRules[key].level];
    if (due) tell.push({ kind: before ? 'still' : 'new', key, count, since });
    next[key] = { since, count, toldAt: due ? now.toISOString() : before!.toldAt };
  }
  return { next, tell };
}

const starts = { new: 'New', still: 'Still open', over: 'Over' } as const;

export function writeAlert(environment: string, { kind, key, count, since }: Told) {
  const rule = alertRules[key];
  const level = rule.level === 'urgent' ? 'URGENT' : 'Soon';
  const subject = `[${environment}] ${kind === 'over' ? 'Over' : level}: ${rule.title}`;
  const text = [
    `${starts[kind]}: ${rule.title}.`,
    ...(kind === 'over'
      ? []
      : [
          `How many: ${count}`,
          `First: ${rule.first}.`,
          `Who: ${rule.who}`,
          `Guide: ${rule.guide}`,
        ]),
    `Since: ${since.slice(0, 16).replace('T', ' ')} UTC`,
    `Alert: ${key}`,
  ].join('\n');
  return { subject, text };
}
