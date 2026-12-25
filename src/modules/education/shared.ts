import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { recordAudit } from '@/platform/audit/record';
import { getEnv } from '@/platform/config/env';
import type { Executor, Transaction } from '@/platform/database/client';
import { event } from '@/platform/database/schema';
import { decide, type Actor, type Permission } from '@/platform/permissions/policy';
import { EventError } from './errors';

export type EventRow = typeof event.$inferSelect;

/** Every command and query checks for itself, whatever the page has already checked. */
export function authorise(actor: Actor, permission: Permission) {
  if (decide(actor, permission) !== 'allowed') throw new EventError('not_allowed');
}
export function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) throw new EventError('invalid_input');
  return result.data;
}
export const reason = z.string().trim().min(5).max(1000);

/** Closed: Education can prepare events, but nobody else sees one and nobody can register. */
export const eventsOpen = () => getEnv().EVENTS_MODE === 'open';
/** Closed: nobody can add or review a report. What was added stays. */
export const attendanceOpen = () => getEnv().ATTENDANCE_MODE === 'open';
export function requireOpen() {
  if (!eventsOpen()) throw new EventError('closed');
}

/** Closed: lists can still be approved, but nothing is made from them. */
export const certificatesOpen = () => getEnv().CERTIFICATES_MODE !== 'closed';
export const creditOpen = () => getEnv().CERTIFICATES_MODE === 'with_credit';
export function requireCertificates() {
  if (!certificatesOpen()) throw new EventError('certificates_closed');
}

/** An empty field of a form counts as left out. */
export const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === '' || value === undefined ? null : value), schema.nullable());

export const audit = (
  db: Executor,
  actorId: string | null,
  eventId: string,
  action: string,
  more: { reason?: string; metadata?: Record<string, string | number | boolean | null> } = {},
) => recordAudit(db, { actorId, action, targetType: 'event', targetId: eventId, ...more });

/** Always the first lock, so that approvals, changes and registrations of one event follow each other. */
export async function lockEvent(tx: Transaction, id: string): Promise<EventRow> {
  const [row] = await tx.select().from(event).where(eq(event.id, id)).for('update');
  if (!row) throw new EventError('not_found');
  return row;
}

/** The most people one event may hold. A technical limit, because each of them gets a message about a change. */
export const mostPlaces = 1000;

export const lagos = 'Africa/Lagos';
const hour = 3_600_000;
/** Lagos is one hour ahead of UTC all year. */
export const toLagosInput = (at: Date) => new Date(at.getTime() + hour).toISOString().slice(0, 16);

/** A day and time typed as in Lagos. Null when it does not exist. */
export function fromLagosInput(text: string): Date | null {
  if (!/^20\d\d-\d\d-\d\dT\d\d:\d\d$/.test(text)) return null;
  const at = new Date(`${text}:00+01:00`);
  // A day such as 30 February would otherwise move into March.
  return !Number.isNaN(at.getTime()) && toLagosInput(at) === text ? at : null;
}

/**
 * Nobody may be promised continuing coach education credit by the text of an event. Credit wording needs its own
 * authority (D11, EDU-11).
 */
const credit =
  /\bC\.?C\.?E(U?s?)?\b|continuing\s+coach(ing)?\s+education|\b(credits?|units?)\s+(hours?|points?|towards?)\b|\b(core competenc\w+|resource development)\s+(hours?|credits?|units?)\b/i;
export const mentionsCredit = (...texts: (string | null)[]) =>
  texts.some((text) => text !== null && credit.test(text));

/** A link that people use to join. A host's own link would hand over the meeting. */
export function joiningLink(text: string): string | null {
  if (text.length > 1000 || !URL.canParse(text)) return null;
  const url = new URL(text);
  const host =
    /^\/(s|start)\//i.test(url.pathname) ||
    [...url.searchParams.keys()].some((name) => /^(zak|zpk|hostkey)$/i.test(name));
  return url.protocol === 'https:' && !url.username && !url.password && !host ? url.href : null;
}
/** A host key, or an account's sign-in, does not belong in what people with a place can read. */
export const mentionsHostAccess = (text: string) =>
  /host[\s-]*(key|link|password|pin)|sign[\s-]*in password/i.test(text);
