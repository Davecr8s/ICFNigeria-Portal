import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { recordAudit } from '@/platform/audit/record';
import { getEnv } from '@/platform/config/env';
import type { Database } from '@/platform/database/client';
import { application } from '@/platform/database/schema';
import { queueMessage } from '@/platform/messages/queue';
import { getActiveRoles, holdersOf, holdRoles } from '@/platform/permissions/active-roles';
import { recentlyConfirmed, type Actor } from '@/platform/permissions/policy';
import { ApplicationError } from './applications';
import {
  authorise,
  change,
  parse,
  readApplication,
  readApplications,
  reason,
  statusName,
  target,
} from './review';

function mayStandIn(actor: Actor) {
  authorise(actor, 'application:stand_in');
  if (getEnv().MEMBER_OVERSIGHT_MODE !== 'open') throw new ApplicationError('closed');
}

/** The filters of Membership that say something to the super admin. */
export const overseenApplicationFilters: readonly string[] = [
  ...(['submitted', 'information_requested', 'approved', 'declined', 'withdrawn'] as const).map(
    statusName,
  ),
  'Possible duplicate',
  'Document needs attention',
];

/** Every application that was sent, for the super admin. Neither drafts nor their number. */
export async function overseeApplications(
  db: Database,
  actor: Actor,
  wanted: { q: string; status: string; page: number },
) {
  mayStandIn(actor);
  const { rows, total } = await readApplications(db, actor, wanted);
  return {
    rows: rows.map(({ reference, name, status, sentAt, match, doubtful }) => {
      return { reference, name, status, sentAt, match, doubtful };
    }),
    total,
  };
}

/** What nobody needs in order to decide. */
const leftOut = new Set(['phone', 'birthday']);

/**
 * One application, with what is needed to decide: no phone or birthday, and of a document only its kind and what
 * Membership found, never its name or a way to open it. Every view is recorded. Null for a draft, for their own and
 * for a wrong reference.
 */
export async function overseeApplication(db: Database, actor: Actor, reference: string) {
  mayStandIn(actor);
  const found = await readApplication(db, actor, reference);
  if (!found) return null;
  const [row] = await db
    .select({ id: application.id })
    .from(application)
    .where(eq(application.reference, reference));
  const { status, version, name, email, memberId, matches, history, evidenceComplete } = found;
  const directors = await holdersOf(db, 'membership_director');
  await recordAudit(db, {
    actorId: actor.userId,
    action: 'application.viewed',
    targetType: 'application',
    targetId: row!.id,
  });
  return {
    ...{ reference, status, version, name, email, memberId, matches, history, evidenceComplete },
    answers: Object.fromEntries(Object.entries(found.answers).filter(([key]) => !leftOut.has(key))),
    globalEvidence: found.globalEvidence,
    documents: found.documents.map(({ kind, review }) => ({
      kind,
      review: review && {
        outcome: review.outcome,
        reason: review.reason,
        by: review.by,
        at: review.at,
      },
    })),
    /** Whoever is the Membership Director as well decides on the page of Membership. */
    isDirector: directors.includes(actor.userId),
    /** False while nobody holds the office, so that the page promises no message. */
    tellsDirector: directors.some((id) => id !== actor.userId),
  };
}
export type OverseenApplication = NonNullable<Awaited<ReturnType<typeof overseeApplication>>>;

/**
 * Approves while the Membership Director is away, by the rules that bind the Director, after a recent password and
 * code. The portal cannot know that they are away: it keeps the words, and tells them at once.
 */
export async function approveAsStandIn(db: Database, actor: Actor, input: unknown) {
  mayStandIn(actor);
  const data = parse(
    target.extend({
      reason,
      away: z.preprocess((value) => value || null, reason.nullable()),
      duplicatesChecked: z.literal('on').optional(),
    }),
    input,
  );
  if (!data.away) throw new ApplicationError('reason_away');
  if (!recentlyConfirmed(actor)) throw new ApplicationError('confirmation_needed');
  await db.transaction(async (tx) => {
    // Read again, and held until the end: a role may have ended a moment ago.
    await holdRoles(tx);
    const held = await getActiveRoles(tx, actor.userId);
    if (!held.includes('it_admin') || held.includes('membership_director'))
      throw new ApplicationError('not_allowed');
    const id = await change(
      tx,
      actor,
      'approve',
      {
        ...data,
        reason: `${data.reason} (Standing in for the Membership Director: ${data.away})`,
      },
      { role: 'it_admin', standIn: true },
    );
    for (const to of await holdersOf(tx, 'membership_director'))
      await queueMessage(tx, {
        kind: 'application.stand_in',
        to,
        about: ['application', id],
        key: `${id}:${data.version}`,
      });
  });
}
