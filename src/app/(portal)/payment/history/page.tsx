import type { Metadata } from 'next';
import Link from 'next/link';
import { JanuaryRecords } from '@/app/january-records';
import { accessTo, labelOf } from '@/app/routes';
import { formatMoney, getOwnHistory } from '@/modules/finance';
import { getOwnRegister } from '@/modules/membership';
import { requirePermission, requireStanding } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { decide } from '@/platform/permissions/policy';
import { buttonClass } from '@/ui/button';
import { Alert } from '@/ui/status';
import { History } from '../../staff/finance/accounts/history';

const path = '/payment/history';
export const metadata: Metadata = { title: labelOf(path) };

export default async function OwnHistoryPage() {
  const actor = await requirePermission(...accessTo(path));
  await requireStanding(actor, 'current', 'waiting', 'none');
  const [history, register] = await Promise.all([
    getOwnHistory(getDatabase(), actor),
    getOwnRegister(getDatabase(), actor),
  ]);
  return (
    <>
      <h1 className="text-title">{labelOf(path)}</h1>
      <p className="max-w-prose">
        Every invoice, confirmed payment and correction. Nothing is ever removed from it. A
        correction is a new line, and your invoices show the balance that counts now.
      </p>
      {history && history.creditMinor > 0n && (
        <Alert
          tone="info"
          title={`Credit not applied: ${formatMoney(history.creditMinor, history.currency)}`}
        >
          ICF Nigeria received this money, but none of your invoices needs it. Contact ICF Nigeria
          about it.
        </Alert>
      )}
      <History entries={history?.entries ?? []} />
      <JanuaryRecords records={register} />
      <p>
        <Link
          href={
            decide(actor, 'member_area:view') === 'allowed' ? '/member/billing' : '/application'
          }
          className={buttonClass('secondary')}
        >
          See your invoices
        </Link>
      </p>
    </>
  );
}
