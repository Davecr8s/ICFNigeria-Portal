import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { Executor } from '../database/client';
import {
  allocation,
  application,
  certificate,
  invoice,
  member,
  receipt,
  registration,
} from '../database/schema';
import { decideOwn, type Actor, type Decision, type Permission } from './policy';

/** Finds the account that owns a record. Every kind of personal record must be listed here. */
const owners = {
  application: (db: Executor, id: string) =>
    db
      .select({ userId: application.applicantUserId })
      .from(application)
      .where(eq(application.id, id)),
  profile: (db: Executor, id: string) =>
    db.select({ userId: member.userId }).from(member).where(eq(member.id, id)),
  invoice: (db: Executor, id: string) =>
    db
      .select({ userId: member.userId })
      .from(invoice)
      .innerJoin(member, eq(member.id, invoice.memberId))
      .where(eq(invoice.id, id)),
  receipt: (db: Executor, id: string) =>
    db
      .select({ userId: member.userId })
      .from(receipt)
      .innerJoin(allocation, eq(allocation.id, receipt.allocationId))
      .innerJoin(invoice, eq(invoice.id, allocation.invoiceId))
      .innerJoin(member, eq(member.id, invoice.memberId))
      .where(eq(receipt.id, id)),
  registration: (db: Executor, id: string) =>
    db
      .select({ userId: member.userId })
      .from(registration)
      .innerJoin(member, eq(member.id, registration.memberId))
      .where(eq(registration.id, id)),
  certificate: (db: Executor, id: string) =>
    db
      .select({ userId: member.userId })
      .from(certificate)
      .innerJoin(registration, eq(registration.id, certificate.registrationId))
      .innerJoin(member, eq(member.id, registration.memberId))
      .where(eq(certificate.id, id)),
};

export type RecordKind = keyof typeof owners;
export const recordKinds = Object.keys(owners) as RecordKind[];

export async function decideRecord(
  executor: Executor,
  actor: Actor | null,
  kind: RecordKind,
  id: string,
): Promise<Decision> {
  const permission: Permission = `own_${kind}:view`;
  if (!z.uuid().safeParse(id).success) return decideOwn(actor, permission, null);
  const [row] = await owners[kind](executor, id);
  return decideOwn(actor, permission, row?.userId ?? null);
}
