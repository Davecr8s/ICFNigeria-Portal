import type { Metadata } from 'next';
import { accessTo, labelOf } from '@/app/routes';
import { OwnInvoices } from '@/app/own-invoices';
import { listOwnInvoices } from '@/modules/finance';
import { requirePermission, requireStanding } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';

export const metadata: Metadata = { title: labelOf('/member/billing') };

export default async function BillingPage() {
  const actor = await requirePermission(...accessTo('/member/billing'));
  await requireStanding(actor, 'current', 'waiting');
  const invoices = await listOwnInvoices(getDatabase(), actor);
  return (
    <>
      <h1 className="text-title">{labelOf('/member/billing')}</h1>
      <OwnInvoices invoices={invoices ?? []} />
    </>
  );
}
