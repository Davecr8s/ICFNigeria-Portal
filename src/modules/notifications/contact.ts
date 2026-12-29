import { randomUUID } from 'node:crypto';
import { and, count, desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { recordAudit } from '@/platform/audit/record';
import { emailAddress, isUsableAddress } from '@/platform/auth/email-change';
import { withinLimit } from '@/platform/auth/limits';
import { nameField, tidy } from '@/platform/auth/person-name';
import { getEnv } from '@/platform/config/env';
import type { Database } from '@/platform/database/client';
import { contactEnquiry, enquiryCategories } from '@/platform/database/schema';
import { queueMessage } from '@/platform/messages/queue';
import { enquiryReference, enquiryTopics } from '@/platform/messages/support';
import { decide, type Actor } from '@/platform/permissions/policy';
import { NoticeError } from './errors';
import { tidyLines } from './support';

/** Only with an address and a way to send. Otherwise an enquiry would wait where nobody reads it. */
export const contactOpen = () => {
  const { CONTACT_EMAIL, EMAIL_MODE } = getEnv();
  return Boolean(CONTACT_EMAIL) && EMAIL_MODE !== 'disabled';
};

const enquiry = z.object({
  name: nameField,
  email: emailAddress.refine(isUsableAddress),
  /** Optional. Digits with the usual signs between them, so that no other words end up here. */
  phone: z.preprocess(
    (value) => tidy(value ?? '') || undefined,
    z
      .string()
      .regex(/^\+?[\d ()./-]{6,39}$/)
      .refine((value) => value.replace(/\D/g, '').length >= 6)
      .optional(),
  ),
  category: z.enum(enquiryCategories),
  subject: z.preprocess(tidy, z.string().min(1).max(120)),
  message: z.preprocess(tidyLines, z.string().min(1).max(2000)),
  /** Hidden from people. A program that fills in every field gives itself away. */
  website: z.literal('').optional(),
});
export type ContactField = Exclude<keyof z.input<typeof enquiry>, 'website'>;

export type ContactResult =
  | { result: 'queued'; reference: string }
  | { result: 'invalid'; fields: ContactField[] }
  | { result: 'closed' | 'refused' | 'too_many' };

/**
 * An enquiry from the Contact page of the website. It goes to one mailbox, apart from questions to support, and no copy
 * goes to the address that was typed, because it could belong to somebody else.
 */
export async function askContact(
  db: Database,
  input: unknown,
  network: string,
): Promise<ContactResult> {
  if (!contactOpen()) return { result: 'closed' };
  const parsed = enquiry.safeParse(input);
  if (!parsed.success) {
    const names = new Set(parsed.error.issues.map(({ path }) => String(path[0])));
    if (names.has('website') || names.has('undefined')) return { result: 'refused' };
    return { result: 'invalid', fields: [...names] as ContactField[] };
  }
  const { name, email, phone, category, subject, message } = parsed.data;
  if (!(await withinLimit(db, 'askContact', network))) return { result: 'too_many' };
  if (!(await withinLimit(db, 'askContact', email))) return { result: 'too_many' };
  const id = randomUUID();
  await db.transaction(async (tx) => {
    await tx
      .insert(contactEnquiry)
      .values({ id, category, fullName: name, email, phone, subject, message });
    await recordAudit(tx, {
      actorId: null,
      action: 'contact.asked',
      targetType: 'contact_enquiry',
      targetId: id,
      metadata: { category },
    });
    await queueMessage(tx, {
      kind: 'contact.asked',
      to: { mailbox: 'enquiries' },
      about: ['contact_enquiry', id],
      key: id,
    });
  });
  return { result: 'queued', reference: enquiryReference(id) };
}

/** How many enquiries came in the last days, by subject. Spam is counted apart. Their words and senders are not read. */
export async function countEnquiries(db: Database, actor: Actor, days: number) {
  if (decide(actor, 'enquiry_totals:view') !== 'allowed') throw new NoticeError('not_allowed');
  const recent = sql`${contactEnquiry.createdAt} > now() - make_interval(days => ${days})`;
  const rows = await db
    .select({ category: contactEnquiry.category, total: count() })
    .from(contactEnquiry)
    .where(and(recent, sql`${contactEnquiry.settledAs} is distinct from 'spam'`))
    .groupBy(contactEnquiry.category)
    .orderBy(desc(count()), contactEnquiry.category);
  return {
    total: rows.reduce((sum, row) => sum + row.total, 0),
    subjects: rows.map((row) => ({ label: enquiryTopics[row.category], total: row.total })),
    spam: await db.$count(contactEnquiry, and(recent, eq(contactEnquiry.settledAs, 'spam'))),
  };
}
