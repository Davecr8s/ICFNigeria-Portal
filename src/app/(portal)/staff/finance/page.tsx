import type { Metadata } from 'next';
import Link from 'next/link';
import { formatDate } from '@/app/format';
import { accessTo, labelOf } from '@/app/routes';
import { countWaitingSchedules, invoicesOpen, listWaitingForInvoice } from '@/modules/finance';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { decide, type Actor, type Permission } from '@/platform/permissions/policy';
import { Card } from '@/ui/card';
import type { SearchParams } from '@/ui/queue-state';
import { Alert } from '@/ui/status';
import { Figures, PeriodForm, readChosenPeriod } from '../../figures';

export const metadata: Metadata = { title: labelOf('/staff/finance') };
const link = 'text-indigo inline-block py-1 font-semibold underline';

export default async function FinanceWorkspacePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const actor = await requirePermission(...accessTo('/staff/finance'));
  const { period, wrong } = readChosenPeriod(await searchParams);
  const may = (permission: Permission) => decide(actor, permission) === 'allowed';
  return (
    <>
      <h1 className="text-title">{labelOf('/staff/finance')}</h1>
      <Figures actor={actor} area="finance" group="todo" title="To do now" period={period} />
      <Figures
        actor={actor}
        area="finance"
        group="standing"
        title="How things stand"
        period={period}
      />
      {may('ledger:view') && (
        <>
          <p>Choose the days for the payments received. Everything else is as it stands now.</p>
          <PeriodForm path="/staff/finance" period={period} wrong={wrong} />
        </>
      )}
      <h2 className="text-heading">Everything in Finance</h2>
      {may('ledger:view') && <DirectorLinks actor={actor} />}
      <p className="flex flex-wrap gap-x-8">
        <Link href="/staff/finance/transfers" className={link}>
          {labelOf('/staff/finance/transfers')}
        </Link>
        <Link href="/staff/finance/evidence" className={link}>
          {labelOf('/staff/finance/evidence')}
        </Link>
        <Link href="/staff/finance/statements" className={link}>
          {labelOf('/staff/finance/statements')}
        </Link>
        <Link href="/staff/finance/history" className={link}>
          {labelOf('/staff/finance/history')}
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
  const fees = await countWaitingSchedules(getDatabase(), actor);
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
      </Link>
      <Link href="/staff/finance/notices" className={link}>
        {labelOf('/staff/finance/notices')}
      </Link>
      <Link href="/staff/finance/exceptions" className={link}>
        {labelOf('/staff/finance/exceptions')}
      </Link>
      <Link href="/staff/finance/corrections" className={link}>
        {labelOf('/staff/finance/corrections')}
      </Link>
      <Link href="/staff/finance/accounts" className={link}>
        {labelOf('/staff/finance/accounts')}
      </Link>
      <Link href="/staff/finance/payouts" className={link}>
        {labelOf('/staff/finance/payouts')}
      </Link>
      <Link href="/staff/finance/differences" className={link}>
        {labelOf('/staff/finance/differences')}
      </Link>
      <Link href="/staff/finance/reports" className={link}>
        {labelOf('/staff/finance/reports')}
      </Link>
      <Link href="/staff/finance/fees" className={link}>
        Fees{fees > 0 && `: ${fees} waiting for approval`}
      </Link>
      <Link href="/measures" className={link}>
        {labelOf('/measures')}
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
