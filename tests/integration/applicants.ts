import { randomInt, randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { expect } from 'vitest';
import {
  getOwnApplication,
  saveStep,
  submitApplication,
  type AnswerStep,
} from '@/modules/membership';
import { getDatabase } from '@/platform/database/client';
import { application, notification, storedFile } from '@/platform/database/schema';
import type { Actor } from '@/platform/permissions/policy';
import { actorWith } from '../actor';
import { createPerson } from './people';

const db = getDatabase();

/** Different for each call and each test file, so that people match only where a test says so. */
export const about = (more: object = {}) => ({
  fullName: `Person ${randomUUID().replaceAll('-', '')}`,
  phone: `+44${randomInt(1_000_000_000, 10_000_000_000)}`,
  city: 'Lagos',
  country: 'NG',
  ...more,
});
export const global = (more: object = {}) => ({
  credential: 'none',
  globalMember: 'no',
  ...more,
});
export const agreed = { accurate: 'on', privacy_notice: 'on', global_check: 'on' };

export async function newApplicant() {
  const { id, email } = await createPerson('applicant');
  return { actor: actorWith(['applicant'], { userId: id }), id, email };
}
export const versionOf = async (actor: Actor) =>
  (await getOwnApplication(db, actor))?.version ?? '';
export const save = async (actor: Actor, step: AnswerStep, input: object) =>
  saveStep(db, actor, step, await versionOf(actor), input);
export async function readyApplicant(first: object = {}, second: object = {}) {
  const person = await newApplicant();
  expect(await save(person.actor, 'about', about(first))).toEqual({ ok: true });
  // One object for both, because a test only cares about what the person answered.
  for (const step of ['coaching', 'global'] as const)
    expect(await save(person.actor, step, global(second))).toEqual({ ok: true });
  return person;
}
export const send = async (actor: Actor) =>
  submitApplication(db, actor, await versionOf(actor), { ...agreed });
export const rowOf = async (userId: string) =>
  (await db.select().from(application).where(eq(application.applicantUserId, userId)))[0]!;
export const messagesAbout = (id: string) =>
  db.select().from(notification).where(eq(notification.targetId, id));

export async function newFile(
  uploadedBy: string,
  state: 'clean' | 'pending' | 'rejected' = 'clean',
  kind:
    | 'credential'
    | 'headshot'
    | 'finance_evidence'
    | 'bank_statement'
    | 'handover_evidence'
    | 'member_resource' = 'credential',
  // Give each file its own where a test cares whether two are the same.
  sha256 = '0'.repeat(64),
) {
  const id = randomUUID();
  await db.insert(storedFile).values({
    id,
    kind,
    storageKey: `files/test/${id}`,
    originalName: 'credential.pdf',
    contentType: 'application/pdf',
    byteSize: 1,
    sha256,
    uploadedBy,
    scanStatus: state,
    ...(state !== 'pending' && { checkedAt: new Date() }),
    ...(state === 'rejected' && { refusal: 'unsafe' }),
    ...(state === 'clean' && {
      releasedType: 'application/pdf',
      releasedSize: 1,
      releasedSha256: sha256,
    }),
  });
  return id;
}
