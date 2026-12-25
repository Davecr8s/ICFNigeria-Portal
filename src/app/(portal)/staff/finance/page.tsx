import type { Metadata } from 'next';
import Link from 'next/link';
import { formatDate } from '@/app/format';
import { accessTo, labelOf } from '@/app/routes';
import {
  countAttemptsToCheck,
  countExceptions,
  countNoticesToCheck,
  countOpenDifferences,
  countRefundsToMake,
  countTransfersToAllocate,
  countWaitingSchedules,
  invoicesOpen,
  listWaitingForInvoice,
} from '@/modules/finance';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { decide, type Actor, type Permission } from '@/platform/permissions/policy';
import { Card } from '@/ui/card';
import { Alert } from '@/ui/status';

export const metadata: Metadata = { title: labelOf('/staff/finance') };
const link = 'text-indigo inline-block py-1 font-semibold underline';

export default async function FinanceWorkspacePage() {
  const actor = await requirePermission(...accessTo('/staff/finance'));
  const db = getDatabase();
  const may = (permission: Permission) => decide(actor, permission) === 'allowed';
  const transfers = await countTransfersToAllocate(db, actor);
  return (
    <>
      <h1 className="text-title">{labelOf('/staff/finance')}</h1>
      {may('ledger:view') && <DirectorLinks actor={actor} />}
      <p className="flex flex-wrap gap-x-8">
        <Link href="/staff/finance/transfers" className={link}>
          {labelOf('/staff/finance/transfers')}
          {transfers > 0 && `: ${transfers} to allocate`}
        </Link>
        <Link href="/staff/finance/evidence" className={link}>
          {labelOf('/staff/finance/evidence')}
        </Link>
        <Link href="/staff/finance/statements" className={link}>
          {labelOf('/staff/finance/statements')}
        </Link>
      </p>
      {!invoicesOpen() && (
        <Alert tone="info" title="Invoices are closed">
          They open once ICF Nigeria has approved its fees and terms. You can prepare fees now.
        </Alert>
      )}
      <Alert tone="info" title="Only confirmed money is recorded">
        The portal asks the payment provider before it records an online payment. A bank transfer
        needs the bank&apos;s own line, evidence and two approvals. An invoice never means that
        anything was paid.
      </Alert>
      {may('invoice:issue') && <Applicants actor={actor} />}
    </>
  );
}

async function DirectorLinks({ actor }: { actor: Actor }) {
  const db = getDatabase();
  const fees = await countWaitingSchedules(db, actor);
  const toCheck = await countAttemptsToCheck(db, actor);
  const notices = await countNoticesToCheck(db, actor);
  const exceptions = await countExceptions(db, actor);
  const refunds = await countRefundsToMake(db, actor);
  const differences = await countOpenDifferences(db, actor);
  return (
    <p className="flex flex-wrap gap-x-8">
      <Link href="/staff/finance/invoices" className={link}>
        Invoices
      </Link>
      <Link href="/staff/finance/invoices/new" className={link}>
        New invoice
      </Link>
      <Link href="/staff/finance/renewals" className={link}>
        {labelOf('/staff/finance/renewals')}
      </Link>
      <Link href="/staff/finance/payments" className={link}>
        {labelOf('/staff/finance/payments')}
        {toCheck > 0 && `: ${toCheck} to check`}
      </Link>
      <Link href="/staff/finance/notices" className={link}>
        {labelOf('/staff/finance/notices')}
        {notices > 0 && `: ${notices} to check`}
      </Link>
      <Link href="/staff/finance/exceptions" className={link}>
        {labelOf('/staff/finance/exceptions')}
        {exceptions > 0 && `: ${exceptions}`}
      </Link>
      <Link href="/staff/finance/corrections" className={link}>
        {labelOf('/staff/finance/corrections')}
        {refunds > 0 && `: ${refunds} ${refunds === 1 ? 'refund' : 'refunds'} to make`}
      </Link>
      <Link href="/staff/finance/accounts" className={link}>
        {labelOf('/staff/finance/accounts')}
      </Link>
      <Link href="/staff/finance/payouts" className={link}>
        {labelOf('/staff/finance/payouts')}
      </Link>
      <Link href="/staff/finance/differences" className={link}>
        {labelOf('/staff/finance/differences')}
        {differences > 0 && `: ${differences}`}
      </Link>
      <Link href="/staff/finance/reports" className={link}>
        {labelOf('/staff/finance/reports')}
      </Link>
      <Link href="/staff/finance/fees" className={link}>
        Fees{fees > 0 && `: ${fees} waiting for approval`}
      </Link>
    </p>
  );
}

async function Applicants({ actor }: { actor: Actor }) {
  const waiting = await listWaitingForInvoice(getDatabase(), actor);
  return (
    <Card title="Approved applicants without a dues invoice">
      {waiting.length === 0 ? (
        <p>Nobody is waiting.</p>
      ) : (
        <ul className="divide-line divide-y">
          {waiting.map((person) => (
            <li
              key={person.id}
              className="flex flex-wrap items-center justify-between gap-x-6 py-2"
            >
              <Link
                href={`/staff/finance/invoices/new?member=${person.id}`}
                className={`${link} wrap-anywhere`}
              >
                {person.name}
              </Link>
              <span className="text-muted text-sm">Approved {formatDate(person.since)}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
