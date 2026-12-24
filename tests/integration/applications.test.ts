import { randomUUID } from 'node:crypto';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addDocument,
  getOwnApplication,
  listWaitingApplications,
  removeDocument,
  saveStep,
  submitApplication,
  withdrawApplication,
} from '@/modules/membership';
import type { Env } from '@/platform/config/env';
import { startApplicant } from '@/platform/auth/applicants';
import { getDatabase } from '@/platform/database/client';
import {
  account,
  application,
  applicationChange,
  applicationDeclaration,
  applicationMatch,
  auditEvent,
  invoice,
  member,
  memberProfile,
  notification,
  roleAssignment,
  storedFile,
  user,
} from '@/platform/database/schema';
import type { EmailMessage } from '@/platform/email/email';
import { stopSender } from '@/platform/jobs/client';
import { createDelivery } from '@/platform/messages/deliver';
import { getActiveRoles } from '@/platform/permissions/active-roles';
import type { Actor } from '@/platform/permissions/policy';
import { roles } from '@/platform/permissions/roles';
import { actorWith } from '../actor';
import { actionsAbout, browser, createPerson, lastEmailTo } from './people';

/** Settings are read once, so each test lays its own over them. */
const settings = vi.hoisted(() => ({ current: {} as Partial<Env> }));
vi.mock('@/platform/config/env', async (original) => {
  const actual = await original<typeof import('@/platform/config/env')>();
  return { ...actual, getEnv: () => ({ ...actual.getEnv(), ...settings.current }) };
});

const db = getDatabase();
const open = {
  APPLICATIONS_MODE: 'open',
  MEMBERSHIP_ALERT_EMAIL: 'membership@example.test',
} as const;
beforeEach(() => void (settings.current = { ...open }));
afterAll(async () => {
  await stopSender();
  await db.$client.end();
});

/** Different for each call, so that people match only where a test says so. */
let counter = 0;
const about = (more: object = {}) => ({
  fullName: `Person ${randomUUID().replaceAll('-', '')}`,
  phone: `+44207${String(1_000_000 + ++counter)}`,
  city: 'Lagos',
  country: 'NG',
  ...more,
});
const coaching = (more: object = {}) => ({ credential: 'none', globalMember: 'no', ...more });
const agreed = { accurate: 'on', privacy_notice: 'on', global_check: 'on' };

async function newApplicant() {
  const { id, email } = await createPerson('applicant');
  return { actor: actorWith(['applicant'], { userId: id }), id, email };
}
const versionOf = async (actor: Actor) => (await getOwnApplication(db, actor))?.version ?? '';
const save = async (actor: Actor, step: 'about' | 'coaching', input: object) =>
  saveStep(db, actor, step, await versionOf(actor), input);
async function readyApplicant(first: object = {}, second: object = {}) {
  const person = await newApplicant();
  expect(await save(person.actor, 'about', about(first))).toEqual({ ok: true });
  expect(await save(person.actor, 'coaching', coaching(second))).toEqual({ ok: true });
  return person;
}
const send = async (actor: Actor) =>
  submitApplication(db, actor, await versionOf(actor), { ...agreed });
const rowOf = async (userId: string) =>
  (await db.select().from(application).where(eq(application.applicantUserId, userId)))[0]!;
const messagesAbout = (id: string) =>
  db.select().from(notification).where(eq(notification.targetId, id));

async function newFile(
  uploadedBy: string,
  state: 'clean' | 'pending' | 'rejected' = 'clean',
  kind: 'credential' | 'headshot' = 'credential',
) {
  const id = randomUUID();
  await db.insert(storedFile).values({
    id,
    kind,
    storageKey: `files/test/${id}`,
    originalName: 'credential.pdf',
    contentType: 'application/pdf',
    byteSize: 1,
    sha256: '0'.repeat(64),
    uploadedBy,
    scanStatus: state,
    ...(state !== 'pending' && { checkedAt: new Date() }),
    ...(state === 'rejected' && { refusal: 'unsafe' }),
    ...(state === 'clean' && {
      releasedType: 'application/pdf',
      releasedSize: 1,
      releasedSha256: '0'.repeat(64),
    }),
  });
  return id;
}

describe('asking for a link to start', () => {
  const ask = (email: unknown, network: string = randomUUID()) =>
    startApplicant(db, { email, network });
  const find = async (email: string) =>
    (await db.select().from(user).where(eq(user.email, email)))[0];
  const kindsTo = async (id: string) =>
    (await db.select().from(notification).where(eq(notification.recipientUserId, id))).map(
      ({ kind }) => kind,
    );

  it('gives access only after the emailed link is used', async () => {
    const email = `${randomUUID()}@example.test`;
    expect(await ask(` ${email.toUpperCase()} `)).toBe('sent');
    const person = (await find(email))!;
    expect(person.emailVerified).toBe(false);
    expect(await getActiveRoles(db, person.id)).toEqual([]);
    expect(await db.$count(account, eq(account.userId, person.id))).toBe(0);

    const token = (await lastEmailTo(email)).match(/token=([\w-]+)/)![1];
    const client = browser();
    const newPassword = 'a-new-synthetic-one';
    expect((await client.post('/reset-password', { token, newPassword })).status).toBe(200);
    expect((await client.post('/reset-password', { token, newPassword })).status).toBe(400);
    expect((await find(email))!.emailVerified).toBe(true);
    expect(await getActiveRoles(db, person.id)).toEqual(['applicant']);
    expect(await actionsAbout(person.id)).toContain('role.granted');
    expect((await client.post('/sign-in/email', { email, password: newPassword })).status).toBe(
      200,
    );
  });

  it('makes one account when asked five times at once', async () => {
    const email = `${randomUUID()}@example.test`;
    expect(new Set(await Promise.all([1, 2, 3, 4, 5].map(() => ask(email))))).toEqual(
      new Set(['sent']),
    );
    expect(await db.$count(user, eq(user.email, email))).toBe(1);
    expect(await ask(email)).toBe('too_many');
  });

  it('gives the same answer for a known address, and tells only its owner', async () => {
    for (const role of ['member', 'applicant', 'finance_director'] as const) {
      const person = await createPerson(role);
      expect(await ask(person.email)).toBe('sent');
      expect(await kindsTo(person.id)).toEqual(['join.account_exists']);
      expect(await getActiveRoles(db, person.id)).toEqual([role]);
    }
  });

  it('does not let a removed applicant back in, or admit anyone who did not ask', async () => {
    const reset = async (email: string) => {
      const client = browser();
      await client.post('/request-password-reset', { email });
      await expect.poll(() => lastEmailTo(email)).toContain('token=');
      const token = (await lastEmailTo(email)).match(/token=([\w-]+)/)![1];
      const answer = await client.post('/reset-password', {
        token,
        newPassword: 'a-new-synthetic-one',
      });
      expect(answer.status).toBe(200);
    };
    const removed = await createPerson('applicant');
    await db
      .update(roleAssignment)
      .set({ revokedAt: new Date(), revokedBy: removed.id, revokeReason: 'test' })
      .where(eq(roleAssignment.userId, removed.id));
    expect(await ask(removed.email)).toBe('sent');
    expect(await kindsTo(removed.id)).toEqual(['join.account_exists']);
    const stranger = await createPerson();
    for (const person of [removed, stranger]) {
      await reset(person.email);
      expect(await getActiveRoles(db, person.id)).toEqual([]);
    }
  });

  it('refuses bad addresses, and every address while applications are closed', async () => {
    for (const email of [
      '',
      'ada',
      'ada@',
      'adà@example.test',
      'a b@example.test',
      `${'a'.repeat(250)}@example.test`,
      { $ne: '' },
      ['a@example.test'],
      undefined,
    ])
      expect(await ask(email), String(email)).toBe('invalid_email');
    settings.current = { ...open, APPLICATIONS_MODE: 'closed' };
    const email = `${randomUUID()}@example.test`;
    expect(await ask(email)).toBe('closed');
    expect(await find(email)).toBeUndefined();
  });

  it('refuses test addresses on a real server, where one would stop the portal starting', async () => {
    settings.current = { ...open, APP_ENV: 'staging' };
    expect(await ask(`${randomUUID()}@example.test`)).toBe('invalid_email');
  });

  it('limits one network address across many emails', async () => {
    const network = randomUUID();
    const answers = [];
    for (let i = 0; i < 11; i++) answers.push(await ask(`${randomUUID()}@example.test`, network));
    expect(answers.slice(0, 10)).toEqual(Array(10).fill('sent'));
    expect(answers[10]).toBe('too_many');
  });
});

describe('the draft', () => {
  it('starts on the first save, resumes, and keeps the name on the account', async () => {
    const { actor, id } = await newApplicant();
    expect(await getOwnApplication(db, actor)).toBeNull();
    await save(actor, 'about', about({ fullName: 'Ada Example', status: 'approved' }));
    const saved = (await getOwnApplication(db, actor))!;
    expect(saved).toMatchObject({ status: 'draft', problem: 'incomplete', timeline: [] });
    expect(saved.answers).toMatchObject({ fullName: 'Ada Example', country: 'NG' });
    expect(saved.answers).not.toHaveProperty('status');
    expect((await db.select().from(user).where(eq(user.id, id)))[0]!.name).toBe('Ada Example');
    await save(actor, 'coaching', coaching({ niche: 'Careers' }));
    expect(await getOwnApplication(db, actor)).toMatchObject({
      reference: saved.reference,
      problem: null,
      answers: { fullName: 'Ada Example', niche: 'Careers' },
    });
  });

  it('does not rename a member of staff who also applies', async () => {
    const { id } = await createPerson('applicant', 'education_team');
    const actor = actorWith(['applicant', 'education_team'], { userId: id });
    await save(actor, 'about', about({ fullName: 'Someone Else' }));
    expect((await db.select().from(user).where(eq(user.id, id)))[0]!.name).toMatch(/^Synthetic/);
  });

  it('is started once by five tabs, and a stale tab cannot undo a newer one', async () => {
    const { actor, id } = await newApplicant();
    const tabs = await Promise.allSettled(
      [1, 2, 3, 4, 5].map(() => saveStep(db, actor, 'about', '', about())),
    );
    expect(tabs.filter(({ status }) => status === 'fulfilled')).toHaveLength(1);
    for (const tab of tabs)
      if (tab.status === 'rejected') expect(tab.reason).toMatchObject({ code: 'changed' });
    expect(await db.$count(application, eq(application.applicantUserId, id))).toBe(1);

    const stale = await versionOf(actor);
    await saveStep(db, actor, 'about', stale, about({ city: 'Abuja' }));
    await expect(
      saveStep(db, actor, 'about', stale, about({ city: 'Kano' })),
    ).rejects.toMatchObject({ code: 'changed' });
    await expect(submitApplication(db, actor, stale, agreed)).rejects.toMatchObject({
      code: 'changed',
    });
    expect((await rowOf(id)).answers.city).toBe('Abuja');
  });

  it('stores nothing from a step with a mistake', async () => {
    const { actor, id } = await newApplicant();
    const result = await save(actor, 'about', about({ phone: '123' }));
    expect(result).toMatchObject({ ok: false, errors: { phone: expect.any(String) } });
    expect(await rowOf(id)).toBeUndefined();
  });

  it('cannot be saved without end', async () => {
    const { actor } = await newApplicant();
    let refused = 0;
    for (let i = 0; i < 121; i++)
      await saveStep(db, actor, 'about', '', {}).catch(({ code }) => {
        if (code === 'too_many') refused = i;
      });
    expect(refused).toBe(120);
  });
});

describe('documents', () => {
  it('are required for a claim, and must pass their checks first', async () => {
    const { actor, id } = await readyApplicant({}, { credential: 'PCC' });
    await expect(send(actor)).rejects.toMatchObject({ code: 'document_needed' });
    await addDocument(db, actor, { file: await newFile(id, 'rejected'), kind: 'credential' });
    await expect(send(actor)).rejects.toMatchObject({ code: 'document_needed' });
    const waiting = await newFile(id, 'pending');
    await addDocument(db, actor, { file: waiting, kind: 'credential' });
    await expect(send(actor)).rejects.toMatchObject({ code: 'being_checked' });
    await removeDocument(db, actor, { file: waiting });
    await addDocument(db, actor, { file: await newFile(id), kind: 'credential' });
    expect(await send(actor)).toMatch(/^APP-/);
  });

  it('must be the person’s own, of the right kind, unused, and not too many', async () => {
    const { actor, id } = await readyApplicant();
    const other = await readyApplicant();
    const theirs = await newFile(other.id);
    await addDocument(db, other.actor, { file: theirs, kind: 'other' });
    const used = await newFile(id);
    await addDocument(db, actor, { file: used, kind: 'other' });
    for (const input of [
      { file: await newFile(other.id), kind: 'other' },
      { file: theirs, kind: 'other' },
      { file: used, kind: 'other' },
      { file: await newFile(id, 'clean', 'headshot'), kind: 'other' },
      { file: await newFile(id), kind: 'minutes' },
      { file: 'x', kind: 'other' },
      {},
    ])
      await expect(addDocument(db, actor, input)).rejects.toMatchObject({ code: 'invalid_file' });
    await expect(removeDocument(db, actor, { file: theirs })).rejects.toMatchObject({
      code: 'invalid_file',
    });

    const files = await Promise.all([1, 2, 3, 4, 5, 6].map(() => newFile(id)));
    const results = await Promise.allSettled(
      files.map((file) => addDocument(db, actor, { file, kind: 'other' })),
    );
    expect(results.filter(({ status }) => status === 'fulfilled')).toHaveLength(4);
    expect((await getOwnApplication(db, actor))!.documents).toHaveLength(5);
  });

  it('cannot be added and removed for ever', async () => {
    const { actor, id } = await readyApplicant();
    for (let i = 0; i < 15; i++) {
      const file = await newFile(id);
      await addDocument(db, actor, { file, kind: 'other' });
      await removeDocument(db, actor, { file });
    }
    await expect(
      addDocument(db, actor, { file: await newFile(id), kind: 'other' }),
    ).rejects.toMatchObject({ code: 'too_many_files' });
  });
});

describe('sending', () => {
  it('happens once when asked five times at once, with one confirmation and one alert', async () => {
    const director = await createPerson('membership_director');
    const { actor, id, email } = await readyApplicant();
    const version = await versionOf(actor);
    const references = await Promise.all(
      [1, 2, 3, 4, 5].map(() => submitApplication(db, actor, version, agreed)),
    );
    const row = await rowOf(id);
    expect(new Set(references)).toEqual(new Set([row.reference]));
    expect(row).toMatchObject({ status: 'submitted', memberId: null });
    expect(await db.$count(applicationChange, eq(applicationChange.applicationId, row.id))).toBe(1);
    const events = await db.select().from(auditEvent).where(eq(auditEvent.targetId, row.id));
    expect(events.map(({ action }) => action).sort()).toEqual([
      'application.started',
      'application.submitted',
    ]);

    const messages = await messagesAbout(row.id);
    const of = (kind: string) => messages.filter((message) => message.kind === kind);
    expect(of('application.received')).toHaveLength(1);
    expect(of('application.waiting')).toHaveLength(1);
    expect(of('application.waiting_notice').map((m) => m.recipientUserId)).toContain(director.id);
    expect(new Set(of('application.waiting_notice').map((m) => m.recipientUserId)).size).toBe(
      of('application.waiting_notice').length,
    );

    // The provider accepts each email, the worker stops, and the job runs again: still one of each.
    const accepted = new Map<string, EmailMessage>();
    let stop = true;
    const deliver = createDelivery(db, {
      send: async (message) => {
        if (!accepted.has(message.key)) accepted.set(message.key, message);
        if (stop) throw new Error('stopped');
      },
    });
    const emails = messages.filter((message) => message.byEmail);
    for (const { id: notificationId } of emails)
      await expect(deliver({ notificationId })).rejects.toThrow();
    stop = false;
    for (const { id: notificationId } of [...emails, ...emails]) await deliver({ notificationId });
    expect([...accepted.values()].map(({ to }) => to).sort()).toEqual(
      [email, 'membership@example.test'].sort(),
    );
    for (const message of accepted.values()) {
      const words = JSON.stringify([message.subject, message.html, message.text]);
      expect(words).not.toContain(row.answers.fullName);
      expect(words).not.toContain(row.answers.phone);
      expect(words).not.toContain(row.reference);
    }
  });

  it('records each agreement and the version of the words', async () => {
    const { actor, id } = await readyApplicant();
    for (const missing of Object.keys(agreed))
      await expect(
        submitApplication(db, actor, await versionOf(actor), { ...agreed, [missing]: 'off' }),
      ).rejects.toMatchObject({ code: 'agreement_needed' });
    settings.current = { ...open, PRIVACY_NOTICE_VERSION: 'notice-7' };
    await send(actor);
    const rows = await db
      .select()
      .from(applicationDeclaration)
      .where(eq(applicationDeclaration.applicationId, (await rowOf(id)).id));
    expect(Object.fromEntries(rows.map((row) => [row.statement, row.wording]))).toEqual({
      accurate: 'draft-1',
      global_check: 'draft-1',
      privacy_notice: 'notice-7',
    });
    settings.current = { ...open };
    const second = await readyApplicant();
    await send(second.actor);
    const placeholders = await db
      .select()
      .from(applicationDeclaration)
      .where(
        and(
          eq(applicationDeclaration.applicationId, (await rowOf(second.id)).id),
          eq(applicationDeclaration.statement, 'privacy_notice'),
        ),
      );
    expect(placeholders).toMatchObject([{ wording: 'placeholder' }]);
  });

  it('checks the stored answers again and refuses an incomplete draft', async () => {
    const { actor, id } = await newApplicant();
    await expect(send(actor)).rejects.toMatchObject({ code: 'not_open' });
    await save(actor, 'about', about());
    await expect(send(actor)).rejects.toMatchObject({ code: 'incomplete' });
    await save(actor, 'coaching', coaching());
    const { answers } = await rowOf(id);
    await db
      .update(application)
      .set({ answers: { ...answers, linkedin: 'javascript:alert(1)' } })
      .where(eq(application.applicantUserId, id));
    await expect(send(actor)).rejects.toMatchObject({ code: 'incomplete' });
  });

  it('locks the answers and documents, and creates no member, invoice or Chapter ID', async () => {
    const { actor, id } = await readyApplicant();
    const file = await newFile(id);
    await addDocument(db, actor, { file, kind: 'other' });
    const before = [await db.$count(member), await db.$count(invoice)];
    const reference = await send(actor);
    const code = { code: 'not_open' };
    await expect(save(actor, 'about', about())).rejects.toMatchObject(code);
    await expect(removeDocument(db, actor, { file })).rejects.toMatchObject(code);
    await expect(
      addDocument(db, actor, { file: await newFile(id), kind: 'other' }),
    ).rejects.toMatchObject(code);
    expect(await submitApplication(db, actor, 'anything', {})).toBe(reference);
    await expect(
      db
        .update(application)
        .set({ reference: 'APP-OTHER' })
        .where(eq(application.applicantUserId, id)),
    ).rejects.toThrow();
    expect([await db.$count(member), await db.$count(invoice)]).toEqual(before);
    expect(await getActiveRoles(db, id)).toEqual(['applicant']);
  });

  it('holds the alert until a mailbox is set', async () => {
    const { actor, id } = await readyApplicant();
    await send(actor);
    const [alert] = (await messagesAbout((await rowOf(id)).id)).filter(
      ({ kind }) => kind === 'application.waiting',
    );
    const send_ = vi.fn();
    settings.current = { ...open, MEMBERSHIP_ALERT_EMAIL: undefined };
    await createDelivery(db, { send: send_ })({ notificationId: alert!.id });
    expect(send_).not.toHaveBeenCalled();
    const [held] = await db.select().from(notification).where(eq(notification.id, alert!.id));
    expect(held!.status).toBe('held');
    settings.current = { ...open };
    await createDelivery(db, { send: send_ })({ notificationId: alert!.id });
    expect(send_).toHaveBeenCalledWith(expect.objectContaining({ to: 'membership@example.test' }));
  });
});

describe('possible duplicates', () => {
  const matchesOf = async (userId: string) =>
    db
      .select()
      .from(applicationMatch)
      .where(eq(applicationMatch.applicationId, (await rowOf(userId)).id));

  it('are noted against members and other applications, and change neither', async () => {
    const phone = '+2348031234567';
    const [known] = await db
      .insert(member)
      .values({ fullName: 'Olabisi Adesina', contactEmail: `${randomUUID()}@example.test` })
      .returning();
    await db.insert(memberProfile).values({ memberId: known!.id, phone: '0803 123 4567' });
    const first = await readyApplicant({ phone });
    await send(first.actor);
    const draft = await readyApplicant({ phone });
    const firstBefore = await rowOf(first.id);
    const second = await readyApplicant({ fullName: 'Adéṣínà Ọlábísí', phone });
    await send(second.actor);

    const found = await matchesOf(second.id);
    expect(found).toHaveLength(2);
    expect(found.find((row) => row.memberId === known!.id)!.reasons).toEqual(['phone', 'name']);
    expect(found.find((row) => row.otherApplicationId === firstBefore.id)!.reasons).toEqual([
      'phone',
    ]);
    expect(await rowOf(first.id)).toEqual(firstBefore);
    expect((await db.select().from(member).where(eq(member.id, known!.id)))[0]).toEqual(known);
    expect((await rowOf(draft.id)).status).toBe('draft');
    // The applicant is not told.
    expect(JSON.stringify(await getOwnApplication(db, second.actor))).not.toMatch(
      /match|duplicate/,
    );
  });

  it('are noticed when two people send at the same moment', async () => {
    const phone = '+2348037654321';
    const people = await Promise.all([readyApplicant({ phone }), readyApplicant({ phone })]);
    await Promise.all(people.map(({ actor }) => send(actor)));
    const found = await Promise.all(people.map(({ id }) => matchesOf(id)));
    expect(found.flat()).toHaveLength(1);
  });
});

describe('withdrawing', () => {
  it('closes the application, keeps it, and allows a new one', async () => {
    const { actor, id } = await readyApplicant();
    const reference = await send(actor);
    await withdrawApplication(db, actor);
    await expect(withdrawApplication(db, actor)).rejects.toMatchObject({ code: 'not_open' });
    expect(await getOwnApplication(db, actor)).toMatchObject({
      reference,
      status: 'withdrawn',
      timeline: [{ status: 'submitted' }, { status: 'withdrawn' }],
    });
    // Still possible while applications are closed. Starting again is not.
    settings.current = { ...open, APPLICATIONS_MODE: 'closed' };
    await expect(saveStep(db, actor, 'about', '', about())).rejects.toMatchObject({
      code: 'closed',
    });
    settings.current = { ...open };
    expect(await saveStep(db, actor, 'about', '', about())).toEqual({ ok: true });
    expect((await getOwnApplication(db, actor))!.reference).not.toBe(reference);
    expect(await db.$count(application, eq(application.applicantUserId, id))).toBe(2);
  });

  it('does not open a second application after a decision', async () => {
    const director = await createPerson('membership_director');
    const { actor, id } = await readyApplicant();
    await send(actor);
    await db.insert(applicationChange).values({
      applicationId: (await rowOf(id)).id,
      fromStatus: 'submitted',
      toStatus: 'declined',
      actorId: director.id,
      reason: 'private reason',
    });
    await expect(saveStep(db, actor, 'about', '', about())).rejects.toMatchObject({
      code: 'not_open',
    });
    const seen = JSON.stringify(await getOwnApplication(db, actor));
    expect(seen).not.toContain('private reason');
    expect(seen).not.toContain(director.id);
  });
});

describe('access', () => {
  it('refuses every other role each command, whatever two-step says', async () => {
    const { id } = await readyApplicant();
    for (const role of roles.filter((name) => name !== 'applicant')) {
      const actor = actorWith([role], { userId: id });
      const refused = { code: 'not_allowed' };
      await expect(saveStep(db, actor, 'about', '', about()), role).rejects.toMatchObject(refused);
      await expect(addDocument(db, actor, {}), role).rejects.toMatchObject(refused);
      await expect(removeDocument(db, actor, {}), role).rejects.toMatchObject(refused);
      await expect(submitApplication(db, actor, '', agreed), role).rejects.toMatchObject(refused);
      await expect(withdrawApplication(db, actor), role).rejects.toMatchObject(refused);
      expect(await getOwnApplication(db, actor), role).toBeNull();
    }
  });

  it('shows each applicant only their own application', async () => {
    const [one, two] = [await readyApplicant(), await readyApplicant()];
    const seen = [
      await getOwnApplication(db, one.actor),
      await getOwnApplication(db, two.actor),
    ] as const;
    expect(seen[0]!.reference).not.toBe(seen[1]!.reference);
    expect(seen[0]!.reference).toBe((await rowOf(one.id)).reference);
  });

  it('opens the waiting list to Membership with two-step only, oldest first and without answers', async () => {
    const people = [await readyApplicant(), await readyApplicant()];
    for (const { actor } of people) await send(actor);
    for (const role of roles) {
      const list = listWaitingApplications(db, actorWith([role]), 1);
      if (!role.startsWith('membership_'))
        await expect(list, role).rejects.toMatchObject({ code: 'not_allowed' });
      else expect((await list).total).toBeGreaterThanOrEqual(2);
    }
    await expect(
      listWaitingApplications(db, actorWith(['membership_director'], { mfaVerified: false }), 1),
    ).rejects.toMatchObject({ code: 'not_allowed' });

    const actor = actorWith(['membership_support']);
    const first = await listWaitingApplications(db, actor, 1);
    const last = await listWaitingApplications(db, actor, Math.ceil(first.total / 25));
    expect(Object.keys(last.rows.at(-1)!).sort()).toEqual([
      'matches',
      'name',
      'reference',
      'status',
      'submittedAt',
    ]);
    expect(last.rows.at(-1)!.reference).toBe((await rowOf(people[1]!.id)).reference);
    const times = first.rows.map(({ submittedAt }) => submittedAt.getTime());
    expect(times).toEqual([...times].sort((a, b) => a - b));
    for (const page of [0, -1, 1.5, Number.NaN, 1e9])
      expect((await listWaitingApplications(db, actor, page)).page).toBe(1);
  });

  it('writes no answers to the audit history', async () => {
    const { actor, id } = await readyApplicant();
    await send(actor);
    const row = await rowOf(id);
    const events = await db
      .select()
      .from(auditEvent)
      .where(inArray(auditEvent.targetId, [row.id, id]));
    expect(events.length).toBeGreaterThan(1);
    for (const value of [row.answers.fullName!, row.answers.phone!, row.reference])
      expect(JSON.stringify(events.map((event) => ({ ...event, id: 0 })))).not.toContain(value);
  });
});

it('gives references that cannot be guessed from one another', async () => {
  const rows = await db.execute<{ reference: string }>(
    sql`select reference from application where reference not like 'SAMPLE-%'`,
  );
  expect(rows.rows.length).toBeGreaterThan(20);
  for (const { reference } of rows.rows) expect(reference).toMatch(/^APP(-[2-9A-HJ-NP-Z]{4}){2}$/);
});
