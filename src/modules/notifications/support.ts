import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { recordAudit } from '@/platform/audit/record';
import { emailAddress, isUsableAddress } from '@/platform/auth/email-change';
import { withinLimit } from '@/platform/auth/limits';
import { nameField, tidy } from '@/platform/auth/person-name';
import { getEnv } from '@/platform/config/env';
import type { Database } from '@/platform/database/client';
import { supportCategories, supportRequest } from '@/platform/database/schema';
import { queueMessage } from '@/platform/messages/queue';
import { supportReference } from '@/platform/messages/support';

/** Only with an address and a way to send. Otherwise a question would wait where nobody reads it. */
export const supportOpen = () => {
  const { SUPPORT_EMAIL, EMAIL_MODE } = getEnv();
  return Boolean(SUPPORT_EMAIL) && EMAIL_MODE !== 'disabled';
};

/** Keeps the lines, and cleans each one. */
export const tidyLines = (value: unknown) =>
  typeof value === 'string'
    ? value
        .split(/\r\n?|\n/)
        .map(tidy)
        .join('\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim()
    : '';

const request = z.object({
  name: nameField,
  email: emailAddress.refine(isUsableAddress),
  category: z.enum(supportCategories),
  subject: z.preprocess(tidy, z.string().min(1).max(120)),
  message: z.preprocess(tidyLines, z.string().min(1).max(2000)),
  /** Hidden from people. A program that fills in every field gives itself away. */
  website: z.literal('').optional(),
});
export type SupportField = Exclude<keyof z.input<typeof request>, 'website'>;

export type SupportResult =
  | { result: 'queued'; reference: string }
  | { result: 'invalid'; fields: SupportField[] }
  | { result: 'closed' | 'refused' | 'too_many' };

/**
 * Anyone may ask. The question goes to the mailbox of support and nowhere else: no copy to the address that was typed,
 * because it could belong to somebody else.
 */
export async function askSupport(
  db: Database,
  input: unknown,
  network: string,
): Promise<SupportResult> {
  if (!supportOpen()) return { result: 'closed' };
  const parsed = request.safeParse(input);
  if (!parsed.success) {
    const names = new Set(parsed.error.issues.map(({ path }) => String(path[0])));
    if (names.has('website') || names.has('undefined')) return { result: 'refused' };
    return { result: 'invalid', fields: [...names] as SupportField[] };
  }
  const { name, email, category, subject, message } = parsed.data;
  if (!(await withinLimit(db, 'askSupport', network))) return { result: 'too_many' };
  if (!(await withinLimit(db, 'askSupport', email))) return { result: 'too_many' };
  const id = randomUUID();
  await db.transaction(async (tx) => {
    await tx
      .insert(supportRequest)
      .values({ id, category, fullName: name, email, subject, message });
    await recordAudit(tx, {
      actorId: null,
      action: 'support.asked',
      targetType: 'support_request',
      targetId: id,
      metadata: { category },
    });
    await queueMessage(tx, {
      kind: 'support.asked',
      to: { mailbox: 'support' },
      about: ['support_request', id],
      key: id,
    });
  });
  return { result: 'queued', reference: supportReference(id) };
}
