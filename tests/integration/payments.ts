import { randomUUID } from 'node:crypto';
import { getDatabase } from '@/platform/database/client';
import { allocation, bankEntry, bankStatement, payment } from '@/platform/database/schema';

const db = getDatabase();
const day = (offset: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(
    new Date(Date.now() + offset * 86_400_000),
  );

/** An invented bank transfer that Finance confirmed. P18 and P20 will build the real ways in. */
export async function payInvoice(confirmedBy: string, invoiceId: string, amountMinor: bigint) {
  const name = randomUUID();
  const [statement] = await db
    .insert(bankStatement)
    .values({
      fileSha256: name.replaceAll('-', '').repeat(2),
      accountLabel: 'Invented',
      currency: 'NGN',
      startsOn: day(0),
      endsOn: day(0),
      openingMinor: 0n,
      closingMinor: amountMinor,
      importedBy: confirmedBy,
    })
    .returning();
  const [entry] = await db
    .insert(bankEntry)
    .values({
      statementId: statement!.id,
      lineNumber: 1,
      externalKey: name,
      bookedOn: day(0),
      amountMinor,
      currency: 'NGN',
      narration: 'Invented',
    })
    .returning();
  const [paid] = await db
    .insert(payment)
    .values({
      reference: name,
      channel: 'bank_transfer',
      provider: 'invented',
      externalReference: name,
      bankEntryId: entry!.id,
      amountMinor,
      currency: 'NGN',
      paidAt: new Date(),
      verifiedAt: new Date(),
    })
    .returning();
  await db
    .insert(allocation)
    .values({ paymentId: paid!.id, invoiceId, amountMinor, currency: 'NGN' });
}
