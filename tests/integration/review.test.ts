import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addDocument,
  assignApplication,
  decideApplication,
  getApplicationForReview,
  getApplicationTotals,
  getOwnApplication,
  listApplications,
  queueFilters,
  removeDocument,
  requestInformation,
  reviewDocument,
  submitApplication,
  withdrawApplication,
} from '@/modules/membership';
import type { Env } from '@/platform/config/env';
import { getDatabase, type Database } from '@/platform/database/client';
import {
  affiliationClaim,
  applicationChange,
  applicationVersion,
  approvalDecision,
  approvalRequest,
  auditEvent,
  evidenceReview,
  feeRule,
  feeSchedule,
  invoice,
  member,
  membershipTerm,
  user,
  verifiedCredential,
  verifiedGlobalId,
} from '@/platform/database/schema';
import { stopSender } from '@/platform/jobs/client';
import { messageKinds } from '@/platform/messages/kinds';
import { getActiveRoles } from '@/platform/permissions/active-roles';
import type { Actor } from '@/platform/permissions/policy';
import { roles, type Role } from '@/platform/permissions/roles';
import { actorWith } from '../actor';
import {
  about,
  messagesAbout,
  newFile,
  readyApplicant,
  rowOf,
  save,
  send,
  versionOf,
} from './applicants';
import { createPerson } from './people';

const settings = vi.hoisted(() => ({ current: {} as Partial<Env> }));
vi.mock('@/platform/config/env', async (original) => {
  const actual = await original<typeof import('@/platform/config/env')>();
  return { ...actual, getEnv: () => ({ ...actual.getEnv(), ...settings.current }) };
});

const db = getDatabase();
let director: Actor;
let support: Actor;
let president: string;
beforeAll(async () => {
  const as = async (role: Role) => actorWith([role], { userId: (await createPerson(role)).id });
  director = await as('membership_director');
  support = await as('membership_support');
  president = (await createPerson('president')).id;
});
beforeEach(() => void (settings.current = { APPLICATIONS_MODE: 'open' }));
afterAll(async () => {
  await stopSender();
  await db.$client.end();
});

const claim = { credential: 'PCC', globalMember: 'yes', globalId: 'g-1' };
async function sent(first: object = {}, second: object = {}, kinds: string[] = []) {
  const person = await readyApplicant(first, second);
  for (const kind of kinds)
    await addDocument(db, person.actor, { file: await newFile(person.id), kind });
  const reference = await send(person.actor);
  return { ...person, reference };
}
const see = async (reference: string, actor = director) =>
  (await getApplicationForReview(db, actor, reference))!;
/** What a reviewer's form carries when they have just opened the page. */
const form = async (reference: string, more: object = {}) => ({
  reference,
  version: (await see(reference)).version,
  reason: 'A good reason',
  ...more,
});
const review = async (reference: string, outcome = 'accepted', actor = support, index = 0) =>
  reviewDocument(
    db,
    actor,
    await form(reference, {
      evidence: (await see(reference)).documents[index]!.evidenceId,
      outcome,
    }),
  );
const approve = async (reference: string, more: object = {}) =>
  decideApplication(db, director, await form(reference, { decision: 'approve', ...more }));

describe('the whole review', () => {
  it('asks, hears back and approves, with person, time and reason at each step', async () => {
    const person = await sent({}, claim, ['global']);
    const { reference, actor, id } = person;
    const firstName = (await see(reference)).name;
    await assignApplication(db, support, await form(reference, { owner: support.userId }));
    expect(await see(reference)).toMatchObject({
      owner: { id: support.userId },
      globalEvidence: 'not_checked',
      evidenceComplete: false,
    });
    await review(reference, 'unclear');
    expect((await see(reference)).globalEvidence).toBe('unclear');
    await requestInformation(
      db,
      director,
      await form(reference, { reason: 'Please add a newer certificate.' }),
    );

    // The applicant sees the words, never who wrote them, and changes only what was not yet sent.
    const asked = (await getOwnApplication(db, actor))!;
    expect(asked.status).toBe('information_requested');
    expect(asked.timeline.at(-1)!.request).toBe('Please add a newer certificate.');
    expect(JSON.stringify(asked)).not.toContain(director.userId);
    const old = asked.documents[0]!;
    await expect(removeDocument(db, actor, { file: old.id })).rejects.toMatchObject({
      code: 'document_sent',
    });
    await save(actor, 'about', about({ fullName: 'Changed Example' }));
    const newer = await newFile(id);
    await addDocument(db, actor, { file: newer, kind: 'global' });
    // Until the reply is sent, Membership keeps seeing what it received.
    expect(await see(reference)).toMatchObject({ name: firstName, documents: [{ id: old.id }] });

    const version = await versionOf(actor);
    await expect(submitApplication(db, actor, version, { accurate: 'off' })).rejects.toMatchObject({
      code: 'agreement_needed',
    });
    const replies = await Promise.all(
      [1, 2, 3, 4, 5].map(() =>
        submitApplication(db, actor, version, { accurate: 'on', note: 'Added below.' }),
      ),
    );
    expect(new Set(replies)).toEqual(new Set([reference]));
    const replied = await see(reference);
    expect(replied.versions.map((entry) => [entry.version, entry.note])).toEqual([
      [2, 'Added below.'],
      [1, null],
    ]);
    expect(replied.versions[1]!.answers.fullName).toBe(firstName);
    expect(replied.versions[1]!.fileIds).toEqual([old.id]);
    expect(replied).toMatchObject({ name: 'Changed Example', status: 'submitted' });

    await expect(approve(reference)).rejects.toMatchObject({ code: 'evidence_incomplete' });
    await review(reference, 'accepted', support, 1);
    await approve(reference, { reason: 'Meets the rules', duplicatesChecked: 'on' });
    const { history, status } = await see(reference);
    expect(status).toBe('approved');
    expect(history.map((entry) => [entry.status, entry.reason])).toEqual([
      ['submitted', null],
      ['information_requested', 'Please add a newer certificate.'],
      ['submitted', null],
      ['approved', 'Meets the rules'],
    ]);
    for (const entry of history)
      expect([entry.by, entry.at]).toEqual([expect.any(String), expect.any(Date)]);

    const kinds = (await messagesAbout((await rowOf(id)).id)).map(({ kind }) => kind);
    for (const [kind, times] of [
      ['application.information_requested', 1],
      ['application.replied', 1],
      ['application.decided', 1],
      ['application.received', 2],
      ['application.waiting', 1],
    ] as const)
      expect(
        kinds.filter((name) => name === kind),
        kind,
      ).toHaveLength(times);
    const actions = (
      await db
        .select()
        .from(auditEvent)
        .where(eq(auditEvent.targetId, (await rowOf(id)).id))
    ).map(({ action }) => action);
    expect(actions).toEqual(
      expect.arrayContaining([
        'application.assigned',
        'application.document_reviewed',
        'application.information_requested',
        'application.replied',
        'application.approved',
      ]),
    );
  });

  it('lets a person answer while new applications are closed', async () => {
    const { reference, actor } = await sent();
    await requestInformation(db, support, await form(reference));
    settings.current = { APPLICATIONS_MODE: 'closed' };
    await save(actor, 'about', about());
    expect(await submitApplication(db, actor, await versionOf(actor), { accurate: 'on' })).toBe(
      reference,
    );
  });
});

describe('an approval', () => {
  it('creates a pending record and nothing that a member has', async () => {
    const { reference, id, email } = await sent({ birthday: '1980-01-02' }, claim, ['credential']);
    await review(reference);
    const invoices = await db.$count(invoice);
    await approve(reference, { duplicatesChecked: 'on' });
    const [created] = await db.select().from(member).where(eq(member.userId, id));
    expect(created).toMatchObject({
      chapterId: null,
      chapterStatus: 'pending',
      contactEmail: email,
    });
    expect((await rowOf(id)).memberId).toBe(created!.id);
    const of = { memberId: created!.id };
    expect(await db.$count(invoice)).toBe(invoices);
    expect(await db.$count(membershipTerm, eq(membershipTerm.memberId, of.memberId))).toBe(0);
    // The claims stay claims.
    expect(
      await db.select().from(affiliationClaim).where(eq(affiliationClaim.memberId, of.memberId)),
    ).toMatchObject([{ globalId: 'G-1', credential: 'PCC' }]);
    expect(await db.$count(verifiedGlobalId, eq(verifiedGlobalId.memberId, of.memberId))).toBe(0);
    expect(await db.$count(verifiedCredential, eq(verifiedCredential.memberId, of.memberId))).toBe(
      0,
    );
    expect(await getActiveRoles(db, id)).toEqual(['applicant']);
  });

  it('is held until joining fees are approved', async () => {
    const { reference } = await sent();
    await approve(reference, { duplicatesChecked: 'on' });
    const drafter = (await createPerson('finance_director')).id;
    const undo = new Error('undo');
    await db
      .transaction(async (tx) => {
        const held = async () => {
          const item = await getApplicationForReview(
            tx as unknown as Database,
            director,
            reference,
          );
          const list = await listApplications(tx as unknown as Database, director, {
            q: reference,
            status: 'Held: no approved fees',
            page: 1,
          });
          expect(list.total).toBe(item!.held ? 1 : 0);
          return item!.held;
        };
        // Other tests may have left invented fees.
        await tx
          .update(feeSchedule)
          .set({ status: 'retired' })
          .where(eq(feeSchedule.status, 'approved'));
        expect(await held()).toBe(true);
        const rule = async (purpose: 'membership' | 'event', effectiveFrom: string) => {
          const year = purpose === 'membership' ? Number(effectiveFrom.slice(0, 4)) : null;
          const [schedule] = await tx
            .insert(feeSchedule)
            .values({
              name: randomUUID(),
              version: 1,
              currency: 'NGN',
              effectiveFrom,
              dueDays: 30,
              renewalYear: year,
              termStartsOn: year ? `${year}-01-01` : null,
              termEndsOn: year ? `${year}-12-31` : null,
              draftedBy: drafter,
            })
            .returning();
          await tx.insert(feeRule).values({
            scheduleId: schedule!.id,
            code: 'T',
            purpose,
            description: 'Invented',
            amountMinor: 1n,
            ...(year
              ? { tierCode: 'T', tierName: 'Invented', globalStatuses: ['valid' as const] }
              : {}),
          });
          return schedule!.id;
        };
        const approveFees = async (id: string) => {
          const approvalRequestId = randomUUID();
          await tx.insert(approvalRequest).values({
            id: approvalRequestId,
            kind: 'fee_schedule',
            requiredApprovals: 1,
            requestedBy: drafter,
            reason: 'test',
          });
          await tx.update(feeSchedule).set({ approvalRequestId }).where(eq(feeSchedule.id, id));
          await tx.insert(approvalDecision).values({
            requestId: approvalRequestId,
            decidedBy: president,
            actingRole: 'president',
            decision: 'approved',
            reason: 'test',
          });
          await tx
            .update(feeSchedule)
            .set({ status: 'approved', approvedAt: new Date() })
            .where(eq(feeSchedule.id, id));
        };
        const joining = await rule('membership', '2020-01-01');
        expect(await held()).toBe(true); // A draft is not an approval.
        await approveFees(await rule('event', '2020-01-01'));
        await approveFees(await rule('membership', '2199-01-01'));
        expect(await held()).toBe(true); // Another purpose, or a later date.
        await approveFees(joining);
        expect(await held()).toBe(false);
        throw undo;
      })
      .catch((error: unknown) => {
        if (error !== undo) throw error;
      });
  });

  it('needs the duplicates checked, and refuses a second record for one person', async () => {
    const phone = '+2348030001111';
    await sent({ phone });
    const { reference } = await sent({ phone });
    expect((await see(reference)).matches).toHaveLength(1);
    await expect(approve(reference)).rejects.toMatchObject({ code: 'duplicates_unchecked' });
    await approve(reference, { duplicatesChecked: 'on' });

    const known = await readyApplicant();
    await db.insert(member).values({ userId: known.id, fullName: 'Known Example' });
    const second = await send(known.actor);
    await expect(approve(second, { duplicatesChecked: 'on' })).rejects.toMatchObject({
      code: 'already_member',
    });
    expect((await see(second)).status).toBe('submitted');
  });

  it('needs a finding on every document, and an accepted one for a claim', async () => {
    const { reference } = await sent({}, claim, ['credential', 'other']);
    const more = { duplicatesChecked: 'on' };
    const refused = { code: 'evidence_incomplete' };
    await expect(approve(reference, more)).rejects.toMatchObject(refused);
    await review(reference, 'rejected', support, 0);
    await review(reference, 'rejected', support, 1);
    await expect(approve(reference, more)).rejects.toMatchObject(refused);
    // The newest finding counts, and the earlier one stays.
    await review(reference, 'accepted', director, 0);
    await approve(reference, more);
    const item = await see(reference);
    expect(
      await db.$count(evidenceReview, eq(evidenceReview.evidenceId, item.documents[0]!.evidenceId)),
    ).toBe(2);
  });
});

describe('two people at once', () => {
  it('make one decision', async () => {
    for (let round = 0; round < 3; round++) {
      const { reference, id } = await sent();
      const input = await form(reference, { duplicatesChecked: 'on' });
      const results = await Promise.allSettled([
        ...['approve', 'decline', 'approve', 'decline'].map((decision) =>
          decideApplication(db, director, { ...input, decision }),
        ),
        requestInformation(db, support, input),
      ]);
      expect(results.filter(({ status }) => status === 'fulfilled')).toHaveLength(1);
      for (const result of results)
        if (result.status === 'rejected') expect(result.reason).toMatchObject({ code: 'changed' });
      expect(
        await db.$count(
          applicationChange,
          eq(applicationChange.applicationId, (await rowOf(id)).id),
        ),
      ).toBe(2);
    }
  });

  it('cannot decide on something the applicant has just withdrawn or changed', async () => {
    const { reference, actor } = await sent();
    const input = await form(reference, { decision: 'approve', duplicatesChecked: 'on' });
    await withdrawApplication(db, actor);
    await expect(decideApplication(db, director, input)).rejects.toMatchObject({ code: 'changed' });
    await expect(approve(reference)).rejects.toMatchObject({ code: 'not_open' });
  });

  it('cannot decide twice, or approve while an answer is awaited', async () => {
    const { reference } = await sent();
    await requestInformation(db, support, await form(reference));
    await expect(approve(reference)).rejects.toMatchObject({ code: 'not_open' });
    await expect(requestInformation(db, support, await form(reference))).rejects.toMatchObject({
      code: 'not_open',
    });
    await decideApplication(db, director, await form(reference, { decision: 'decline' }));
    await expect(approve(reference)).rejects.toMatchObject({ code: 'not_open' });
  });
});

describe('access', () => {
  it('allows support to prepare but never to decide, and refuses every other role', async () => {
    const { reference } = await sent({}, claim, ['credential']);
    const input = await form(reference, { decision: 'decline', owner: '', outcome: 'accepted' });
    const refused = { code: 'not_allowed' };
    for (const role of roles) {
      const actor = actorWith([role], { userId: randomUUID() });
      if (role !== 'membership_director')
        await expect(decideApplication(db, actor, input), role).rejects.toMatchObject(refused);
      if (role.startsWith('membership_')) continue;
      for (const command of [assignApplication, reviewDocument, requestInformation])
        await expect(command(db, actor, input), role).rejects.toMatchObject(refused);
      await expect(getApplicationForReview(db, actor, reference), role).rejects.toMatchObject(
        refused,
      );
      await expect(
        listApplications(db, actor, { q: '', status: '', page: 1 }),
        role,
      ).rejects.toMatchObject(refused);
    }
    const oneStep = { ...director, mfaVerified: false };
    await expect(decideApplication(db, oneStep, input)).rejects.toMatchObject(refused);
    expect((await see(reference, support)).canDecide).toBe(false);
    expect((await see(reference)).status).toBe('submitted');
  });

  it('keeps people away from their own application, whatever roles they hold', async () => {
    const { reference, id } = await sent();
    const both = actorWith(['applicant', 'membership_director'], { userId: id });
    const input = await form(reference, {
      decision: 'approve',
      duplicatesChecked: 'on',
      owner: '',
    });
    expect(await getApplicationForReview(db, both, reference)).toBeNull();
    for (const command of [assignApplication, requestInformation, decideApplication])
      await expect(command(db, both, input)).rejects.toMatchObject({ code: 'own_application' });
  });

  it('never shows or touches a draft, even one that was withdrawn', async () => {
    const { actor, id } = await readyApplicant();
    const { reference, updatedAt } = await rowOf(id);
    const input = { reference, version: String(updatedAt.getTime()), reason: 'A good reason' };
    expect(await getApplicationForReview(db, director, reference)).toBeNull();
    await expect(requestInformation(db, director, input)).rejects.toMatchObject({
      code: 'not_open',
    });
    await withdrawApplication(db, actor);
    expect(await getApplicationForReview(db, director, reference)).toBeNull();
    const list = await listApplications(db, director, { q: reference, status: '', page: 1 });
    expect(list.total).toBe(0);
  });

  it('refuses malformed input and documents of another application', async () => {
    const one = await sent({}, claim, ['credential']);
    const two = await sent({}, claim, ['credential']);
    const theirs = (await see(two.reference)).documents[0]!.evidenceId;
    await expect(
      reviewDocument(
        db,
        support,
        await form(one.reference, { evidence: theirs, outcome: 'accepted' }),
      ),
    ).rejects.toMatchObject({ code: 'invalid_file' });
    for (const bad of [
      { reason: '  no ' },
      { reason: 'x'.repeat(1001) },
      { decision: 'submitted' },
      { reference: ['x'] },
    ])
      await expect(
        decideApplication(db, director, await form(one.reference, { decision: 'decline', ...bad })),
      ).rejects.toMatchObject({ code: 'invalid_input' });
    for (const owner of [one.id, (await createPerson('finance_director')).id, 'nobody'])
      await expect(
        assignApplication(db, support, await form(one.reference, { owner })),
      ).rejects.toMatchObject({ code: 'not_team' });
  });
});

describe('the list', () => {
  const list = (status = '', q = '', actor = support) =>
    listApplications(db, actor, { q, status, page: 1 });

  it('finds by name and reference, and treats wildcards as text', async () => {
    const name = `Findme ${randomUUID().slice(0, 8)}`;
    const { reference } = await sent({ fullName: name });
    for (const q of [name.toUpperCase(), reference.slice(4)])
      expect(
        (await list('', q)).rows.map((row) => row.reference),
        q,
      ).toEqual([reference]);
    for (const q of ['%', '_', "' or 1=1 --"]) expect((await list('', q)).total, q).toBe(0);
  });

  it('sorts each application into the right filters, with matching counts', async () => {
    const plain = await sent();
    const phone = '+2348030002222';
    await sent({ phone });
    const twin = await sent({ phone });
    const doubtful = await sent({}, claim, ['credential']);
    await review(doubtful.reference, 'rejected');
    await assignApplication(db, support, await form(doubtful.reference, { owner: support.userId }));
    const holds = async (filter: string, { reference }: { reference: string }) =>
      (await list(filter, reference)).total === 1;
    expect(await holds('Awaiting review', plain)).toBe(true);
    expect(await holds('Approved', plain)).toBe(false);
    expect(await holds('No owner', plain)).toBe(true);
    expect(await holds('No owner', doubtful)).toBe(false);
    expect(await holds('Assigned to me', doubtful)).toBe(true);
    expect((await list('Assigned to me', doubtful.reference, director)).total).toBe(0);
    expect(await holds('Possible duplicate', twin)).toBe(true);
    expect(await holds('Possible duplicate', plain)).toBe(false);
    expect(await holds('Document needs attention', doubtful)).toBe(true);
    expect(await holds('Document needs attention', plain)).toBe(false);
    await decideApplication(db, director, await form(doubtful.reference, { decision: 'decline' }));
    expect((await list('', doubtful.reference)).rows[0]).toMatchObject({ doubtful: false });
    const { needs } = await list();
    for (const { filter, count } of needs) expect((await list(filter)).total, filter).toBe(count);
    for (const filter of queueFilters) await list(filter);
  });

  it('lists an application that the previous app version sent', async () => {
    const { id } = await readyApplicant();
    const row = await rowOf(id);
    await db.insert(applicationChange).values({
      applicationId: row.id,
      fromStatus: 'draft',
      toStatus: 'submitted',
      actorId: id,
    });
    expect((await list('No owner', row.reference)).total).toBe(1);
    const review = await getApplicationForReview(db, support, row.reference);
    expect(review!.versions).toHaveLength(1);
    expect(review!.versions[0]).toMatchObject({ version: 1, answers: row.answers });
  });

  it('shows no contact details, and puts open applications first, oldest first', async () => {
    const { rows } = await list();
    expect(Object.keys(rows[0]!).sort()).toEqual([
      'doubtful',
      'held',
      'match',
      'name',
      'owner',
      'reference',
      'sentAt',
      'status',
    ]);
    const isOpen = rows.map(({ status }) =>
      ['submitted', 'information_requested'].includes(status),
    );
    expect(isOpen).toEqual([...isOpen].sort((a, b) => Number(b) - Number(a)));
    const times = rows.filter((_, index) => isOpen[index]).map(({ sentAt }) => sentAt.getTime());
    expect(times).toEqual([...times].sort((a, b) => a - b));
  });
});

describe('the Board', () => {
  it('sees totals and nothing else', async () => {
    const totals = () => getApplicationTotals(db, actorWith(['board_member']));
    const before = await totals();
    const { reference } = await sent();
    await decideApplication(db, director, await form(reference, { decision: 'decline' }));
    const after = await totals();
    const of = (rows: typeof before, name: string) =>
      rows.find(({ label }) => label === name)!.count;
    expect(of(after, 'Declined')).toBe(of(before, 'Declined') + 1);
    expect(Object.keys(after[0]!)).toEqual(['label', 'count']);
    for (const role of roles) {
      const actor = actorWith([role]);
      const allowed = ['president', 'vice_president', 'board_member'].includes(role);
      const result = getApplicationTotals(db, actor);
      if (allowed) expect(await result).toHaveLength(5);
      else await expect(result, role).rejects.toMatchObject({ code: 'not_allowed' });
    }
  });
});

describe('what the applicant is told', () => {
  it('never includes a decision reason, a finding or a name of staff', async () => {
    const { reference, actor, id } = await sent({}, claim, ['credential']);
    await db.update(user).set({ name: 'Staff Name' }).where(eq(user.id, director.userId));
    await review(reference, 'rejected', director);
    await decideApplication(
      db,
      director,
      await form(reference, { decision: 'decline', reason: 'Private words' }),
    );
    const told = JSON.stringify(await getOwnApplication(db, actor));
    for (const secret of ['Private words', 'A good reason', 'Staff Name', director.userId])
      expect(told).not.toContain(secret);
    expect(JSON.stringify(messageKinds['application.decided'])).not.toMatch(/approv|declin/i);
    expect(
      await db.$count(
        applicationVersion,
        and(eq(applicationVersion.applicationId, (await rowOf(id)).id)),
      ),
    ).toBe(1);
  });
});
