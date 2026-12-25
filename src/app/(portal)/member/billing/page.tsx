import type { Metadata } from 'next';
import { accessTo, labelOf } from '@/app/routes';
import { OwnInvoices } from '@/app/own-invoices';
import { listOwnInvoices, listOwnPayments, paymentsOpen } from '@/modules/finance';
import { requirePermission, requireStanding } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';

export const metadata: Metadata = { title: labelOf('/member/billing') };

export default async function BillingPage() {
  const actor = await requirePermission(...accessTo('/member/billing'));
  await requireStanding(actor, 'current', 'waiting');
  const db = getDatabase();
  const invoices = await listOwnInvoices(db, actor);
  const payments = paymentsOpen() ? await listOwnPayments(db, actor) : null;
  return (
    <>
      <h1 className="text-title">{labelOf('/member/billing')}</h1>
      <OwnInvoices invoices={invoices ?? []} payments={payments} />
    </>
  );
}
