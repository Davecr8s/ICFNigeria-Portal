import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addDocument,
  approveAsStandIn,
  decideApplication,
  getApplicationForReview,
  overseeApplication,
  overseeApplications,
  requestInformation,
  reviewDocument,
} from '@/modules/membership';
import type { Env } from '@/platform/config/env';
import { getDatabase } from '@/platform/database/client';
import {
  applicationChange,
  auditEvent,
  chapterStatusChange,
  invoice,
  member,
  membershipTerm,
  roleAssignment,
  storedFile,
} from '@/platform/database/schema';
import { stopSender } from '@/platform/jobs/client';
import { getActiveRoles, holdersOf } from '@/platform/permissions/active-roles';
import type { Actor } from '@/platform/permissions/policy';
import { roles, type Role } from '@/platform/permissions/roles';
import { actorWith } from '../actor';
import { messagesAbout, newFile, readyApplicant, rowOf, save, send, about } from './applicants';
import { createPerson } from './people';

const settings = vi.hoisted(() => ({ current: {} as Partial<Env> }));
vi.mock('@/platform/config/env', async (original) => {
  const actual = await original<typeof import('@/platform/config/env')>();
  return { ...actual, getEnv: () => ({ ...actual.getEnv(), ...settings.current }) };
});

// Dashboard step A4.2: the super admin and the applications. Everything is invented.
const db = getDatabase();
const as = async (...held: Role[]) => actorWith(held, { userId: (await createPerson(...held)).id });
const refused = (code: string) => expect.objectContaining({ code });
const claim = { credential: 'PCC', globalMember: 'yes', globalId: 'g-1' };

let admin: Actor;
let director: Actor;
let support: Actor;
beforeAll(async () => {
  [director, support] = await Promise.all([as('membership_director'), as('membership_support')]);
});
beforeEach(async () => {
  settings.current = { APPLICATIONS_MODE: 'open', MEMBER_OVERSIGHT_MODE: 'open' };
  admin = await as('it_admin');
});
afterAll(async () => {
  await stopSender();
  await db.$client.end();
});

async function sent(first: object = {}, second: object = {}, kinds: string[] = []) {
  const person = await readyApplicant(first, second);
  for (const kind of kinds)
    await addDocument(db, person.actor, { file: await newFile(person.id), kind });
  const reference = await send(person.actor);
  return { ...person, reference, row: await rowOf(person.id) };
}
const see = async (reference: string) => (await getApplicationForReview(db, director, reference))!;
const form = async (reference: string, more: object = {}) => ({
  reference,
  version: (await see(reference)).version,
  reason: 'Meets the rules',
  away: 'On leave until Monday',
  duplicatesChecked: 'on',
  ...more,
});
const approve = async (reference: string, more: object = {}, actor = admin) =>
  approveAsStandIn(db, actor, await form(reference, more));
const accept = async (reference: string) =>
  reviewDocument(db, support, {
    ...(await form(reference, { outcome: 'accepted' })),
    evidence: (await see(reference)).documents[0]!.evidenceId,
  });
const list = (q: string, status = '') => overseeApplications(db, admin, { q, status, page: 1 });
const statusOf = async (id: string) => (await rowOf(id)).status;
const events = (id: string, action: string) =>
  db
    .select()
    .from(auditEvent)
    .where(and(eq(auditEvent.targetId, id), eq(auditEvent.action, action)));
const told = async (id: string, kind: string) =>
  (await messagesAbout(id)).filter((row) => row.kind === kind).map((row) => row.recipientUserId);

describe('who sees applications in the dashboard', () => {
  it('is the super admin only, with two-step verification, for every query and command', async () => {
    const { reference, id, row } = await sent();
    const input = await form(reference);
    const calls: [string, (actor: Actor) => Promise<unknown>][] = [
      ['list', (actor) => overseeApplications(db, actor, { q: '', status: '', page: 1 })],
      ['record', (actor) => overseeApplication(db, actor, reference)],
      ['approve', (actor) => approveAsStandIn(db, actor, input)],
    ];
    const others = await Promise.all(roles.filter((role) => role !== 'it_admin').map((r) => as(r)));
    for (const actor of [...others, { ...admin, mfaVerified: false }])
      for (const [name, call] of calls)
        await expect(call(actor), `${actor.roles[0]} ${name}`).rejects.toEqual(
          refused('not_allowed'),
        );
    expect(await events(row.id, 'application.viewed')).toEqual([]);
    expect(await statusOf(id)).toBe('submitted');
  });

  it('opens nothing else of Membership to the super admin', async () => {
    const { reference, id } = await sent({}, claim, ['credential']);
    const input = await form(reference);
    const evidence = (await see(reference)).documents[0]!.evidenceId;
    for (const call of [
      getApplicationForReview(db, admin, reference),
      requestInformation(db, admin, input),
      reviewDocument(db, admin, { ...input, evidence, outcome: 'accepted' }),
      decideApplication(db, admin, { ...input, decision: 'decline' }),
      decideApplication(db, admin, { ...input, decision: 'approve' }),
    ])
      await expect(call).rejects.toEqual(refused('not_allowed'));
    expect(await statusOf(id)).toBe('submitted');
  });

  it('is nobody while the setting is closed', async () => {
    const { reference, id } = await sent();
    settings.current = { APPLICATIONS_MODE: 'open', MEMBER_OVERSIGHT_MODE: 'closed' };
    await expect(list('')).rejects.toEqual(refused('closed'));
    await expect(overseeApplication(db, admin, reference)).rejects.toEqual(refused('closed'));
    await expect(approve(reference)).rejects.toEqual(refused('closed'));
    expect(await statusOf(id)).toBe('submitted');
  });
});

describe('what the super admin sees', () => {
  it('is what was sent, never a draft, nor their own', async () => {
    const name = `Draft ${randomUUID()}`;
    const draft = await readyApplicant({ fullName: name });
    const { reference } = await rowOf(draft.id);
    expect(await list(reference)).toEqual({ rows: [], total: 0 });
    expect(await overseeApplication(db, admin, reference)).toBeNull();
    expect(await overseeApplication(db, admin, 'APP-NONE')).toBeNull();
    expect(await events((await rowOf(draft.id)).id, 'application.viewed')).toEqual([]);

    await send(draft.actor);
    expect(await list(name)).toMatchObject({ rows: [{ reference, name }], total: 1 });
    expect((await list(name, 'Awaiting review')).total).toBe(1);
    expect((await list(name, 'Approved')).total).toBe(0);
    // Changes after it was sent stay with the applicant until they send them.
    await requestInformation(db, support, await form(reference));
    await save(draft.actor, 'about', about({ fullName: 'Not yet sent' }));
    expect((await overseeApplication(db, admin, reference))!.answers.fullName).toBe(name);

    const own = { ...admin, userId: draft.id };
    expect(await overseeApplication(db, own, reference)).toBeNull();
  });

  it('leaves out what nobody needs to decide, and every way to a document', async () => {
    const phone = '+447700900123';
    const { reference, id } = await sent({ phone, birthday: '1971-03-04' }, claim, ['credential']);
    const [file] = await db.select().from(storedFile).where(eq(storedFile.uploadedBy, id));
    await accept(reference);
    const seen = (await overseeApplication(db, admin, reference))!;
    expect(seen.documents).toEqual([
      {
        kind: 'credential',
        review: {
          outcome: 'accepted',
          reason: 'Meets the rules',
          by: expect.any(String),
          at: expect.any(Date),
        },
      },
    ]);
    const { evidenceId } = (await see(reference)).documents[0]!;
    const words = JSON.stringify([seen, await list(reference)]);
    for (const hidden of [phone, '1971', file!.originalName, file!.id, evidenceId, 'birthday'])
      expect(words, hidden).not.toContain(hidden);
    expect(seen).toMatchObject({ evidenceComplete: true, isDirector: false, tellsDirector: true });
  });

  it('is recorded for each application that is opened, not for the list', async () => {
    const { reference, row } = await sent();
    await list(reference);
    expect(await events(row.id, 'application.viewed')).toEqual([]);
    await overseeApplication(db, admin, reference);
    await overseeApplication(db, admin, reference);
    expect((await events(row.id, 'application.viewed')).map((one) => one.actorId)).toEqual([
      admin.userId,
      admin.userId,
    ]);
  });
});

describe('approving while the Membership Director is away', () => {
  it('keeps both reasons, tells the Director and makes nobody a member', async () => {
    const { reference, id, row } = await sent({}, claim, ['credential']);
    await accept(reference);
    const invoices = await db.$count(invoice);
    await approve(reference);

    const words =
      'Meets the rules (Standing in for the Membership Director: On leave until Monday)';
    const { status, history } = await see(reference);
    expect(status).toBe('approved');
    expect(history.at(-1)).toMatchObject({ status: 'approved', reason: words });
    expect(await events(row.id, 'application.approved')).toMatchObject([
      { actorId: admin.userId, reason: words, metadata: { role: 'it_admin', standIn: true } },
    ]);
    const directors = await holdersOf(db, 'membership_director');
    expect(directors).toContain(director.userId);
    expect((await told(row.id, 'application.stand_in')).sort()).toEqual(directors.sort());
    expect(await told(row.id, 'application.decided')).toEqual([id]);

    const [created] = await db.select().from(member).where(eq(member.userId, id));
    expect(created).toMatchObject({ chapterStatus: 'pending', chapterId: null });
    expect(await db.$count(membershipTerm, eq(membershipTerm.memberId, created!.id))).toBe(0);
    expect(await db.$count(invoice)).toBe(invoices);
    expect(await getActiveRoles(db, id)).toEqual(['applicant']);
    // The member record names no stand-in: the application does.
    expect(
      await db
        .select()
        .from(chapterStatusChange)
        .where(eq(chapterStatusChange.memberId, created!.id)),
    ).toMatchObject([{ reason: 'Application approved', actorId: admin.userId }]);
    await expect(approve(reference)).rejects.toEqual(refused('not_open'));
  });

  it('needs both reasons and a password and code from the last ten minutes', async () => {
    const { reference, id } = await sent();
    for (const [more, code] of [
      [{ away: '' }, 'reason_away'],
      [{ away: undefined }, 'reason_away'],
      [{ away: 'x' }, 'invalid_input'],
      [{ away: '     ' }, 'invalid_input'],
      [{ reason: '' }, 'invalid_input'],
      [{ version: '1' }, 'changed'],
      [{ reference: 'APP-NONE' }, 'not_open'],
    ] as const)
      await expect(approve(reference, more), JSON.stringify(more)).rejects.toEqual(refused(code));
    for (const confirmedAt of [null, new Date(Date.now() - 11 * 60_000)])
      await expect(approve(reference, {}, { ...admin, confirmedAt })).rejects.toEqual(
        refused('confirmation_needed'),
      );
    expect(await statusOf(id)).toBe('submitted');
  });

  it('never declines, whatever the form says', async () => {
    const { reference, id } = await sent();
    await approve(reference, { decision: 'decline', step: 'decline' });
    expect(await statusOf(id)).toBe('approved');
  });

  it('follows the rules of the Director', async () => {
    const open = await sent({}, claim, ['credential']);
    await expect(approve(open.reference)).rejects.toEqual(refused('evidence_incomplete'));

    const name = `Twin ${randomUUID()}`;
    await sent({ fullName: name });
    const twin = await sent({ fullName: name });
    expect((await overseeApplication(db, admin, twin.reference))!.matches).toHaveLength(1);
    await expect(approve(twin.reference, { duplicatesChecked: undefined })).rejects.toEqual(
      refused('duplicates_unchecked'),
    );

    const asked = await sent();
    await requestInformation(db, support, await form(asked.reference));
    await expect(approve(asked.reference)).rejects.toEqual(refused('not_open'));

    const own = await sent();
    await db
      .insert(roleAssignment)
      .values({ userId: own.id, role: 'it_admin', grantReason: 'test' });
    await expect(
      approve(own.reference, {}, actorWith(['it_admin'], { userId: own.id })),
    ).rejects.toEqual(refused('own_application'));
    for (const { id } of [open, twin, asked, own])
      expect(await db.$count(member, eq(member.userId, id))).toBe(0);
  });

  it('is refused once the role has ended, and to whoever is the Director too', async () => {
    const { reference, id } = await sent();
    const both = await as('it_admin', 'membership_director');
    expect((await overseeApplication(db, both, reference))!.isDirector).toBe(true);
    await expect(approve(reference, {}, both)).rejects.toEqual(refused('not_allowed'));
    await db
      .update(roleAssignment)
      .set({ revokedAt: new Date(), revokedBy: director.userId, revokeReason: 'test' })
      .where(eq(roleAssignment.userId, admin.userId));
    await expect(approve(reference)).rejects.toEqual(refused('not_allowed'));
    expect(await statusOf(id)).toBe('submitted');
  });

  it('makes one decision when the Director decides at the same moment', async () => {
    for (let round = 0; round < 3; round++) {
      const { reference, id, row } = await sent();
      const input = await form(reference);
      const results = await Promise.allSettled([
        approveAsStandIn(db, admin, input),
        decideApplication(db, director, { ...input, decision: 'decline' }),
        approveAsStandIn(db, admin, input),
        decideApplication(db, director, { ...input, decision: 'approve' }),
      ]);
      expect(results.filter(({ status }) => status === 'fulfilled')).toHaveLength(1);
      for (const result of results)
        if (result.status === 'rejected') expect(result.reason).toMatchObject({ code: 'changed' });
      expect(await db.$count(applicationChange, eq(applicationChange.applicationId, row.id))).toBe(
        2,
      );
      expect(await db.$count(member, eq(member.userId, id))).toBeLessThanOrEqual(1);
      // The Director hears of it only when somebody really stood in.
      const stoodIn = results[0]!.status === 'fulfilled' || results[2]!.status === 'fulfilled';
      expect((await told(row.id, 'application.stand_in')).length > 0).toBe(stoodIn);
    }
  });

  it('leaves a decision of the Director as it was', async () => {
    const { reference, row } = await sent();
    await decideApplication(db, director, {
      ...(await form(reference)),
      decision: 'approve',
    });
    expect((await see(reference)).history.at(-1)!.reason).toBe('Meets the rules');
    const [event] = await events(row.id, 'application.approved');
    expect(event!.metadata).not.toHaveProperty('standIn');
    expect(await told(row.id, 'application.stand_in')).toEqual([]);
  });
});
