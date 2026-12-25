import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ActionForm } from '@/app/action-form';
import { globalConditionNames } from '@/app/finance-words';
import { formatDate } from '@/app/format';
import { JanuaryRecords } from '@/app/january-records';
import { OwnInvoices } from '@/app/own-invoices';
import { accessTo, labelOf } from '@/app/routes';
import {
  formatMoney,
  getOwnRenewal,
  listOwnPayments,
  paymentsOpen,
  type InvoiceHold,
  type OwnPayment,
  type OwnRenewal,
} from '@/modules/finance';
import { chapterStatusNames, getOwnRecord } from '@/modules/identity';
import { getOwnRegister } from '@/modules/membership';
import { requirePermission, requireStanding } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { buttonClass } from '@/ui/button';
import { Card } from '@/ui/card';
import { PageState } from '@/ui/page-state';
import { Alert } from '@/ui/status';
import { confirmDuesAction } from './actions';

export const metadata: Metadata = { title: labelOf('/member/renewal') };

const day = (date: string) => formatDate(new Date(`${date}T12:00Z`));
const steps = ['Review details', 'Confirm dues', 'Pay', 'Receipt and status'] as const;

/** Names every step in words, so that colour alone never says where the person is. */
function Steps({ now }: { now: number }) {
  return (
    <ol aria-label="Renewal steps" className="grid gap-3 sm:grid-cols-4">
      {steps.map((step, index) => (
        <li
          key={step}
          aria-current={index === now ? 'step' : undefined}
          className={`border-t-4 pt-2 ${index <= now ? 'border-indigo' : 'border-line'}`}
        >
          <span className="text-ink block font-semibold">
            {index + 1}. {step}
          </span>
          <span className="text-muted text-sm">
            {index < now ? 'Done' : index === now ? 'You are here' : 'Later'}
          </span>
        </li>
      ))}
    </ol>
  );
}
const Fact = ({ label, children }: { label: string; children: ReactNode }) => (
  <div>
    <dt className="text-muted text-sm font-semibold">{label}</dt>
    <dd className="text-ink wrap-anywhere">{children}</dd>
  </div>
);

/** What the member can do about it, or who is looking at it. Not the reasons staff see. */
function heldWords(holds: InvoiceHold[]): string {
  if (holds.includes('due_date_passed'))
    return 'The last day to confirm these dues has passed. Contact ICF Nigeria to renew.';
  if (holds.some((hold) => hold.startsWith('global_')))
    return 'Your dues depend on your ICF Global membership. The Membership team must check the evidence first. You can add your current ICF Global details on your profile. You do not need to pay anything yet.';
  return 'ICF Nigeria must check something before it can show your dues. You do not need to pay anything yet.';
}

export default async function RenewalPage() {
  const actor = await requirePermission(...accessTo('/member/renewal'));
  await requireStanding(actor, 'current', 'waiting');
  const db = getDatabase();
  const renewal = await getOwnRenewal(db, actor);
  const record = await getOwnRecord(db, actor);
  const register = await getOwnRegister(db, actor);
  const payments =
    renewal.step === 'pay' && paymentsOpen() ? await listOwnPayments(db, actor) : null;
  return (
    <>
      <h1 className="text-title">{labelOf('/member/renewal')}</h1>
      <Renewal renewal={renewal} payments={payments} />
      <JanuaryRecords records={register} />
      {record && renewal.step !== 'confirm' && renewal.step !== 'not_member' && (
        <p className="wrap-anywhere">
          Your Chapter status now: <strong>{chapterStatusNames[record.status]}</strong>
          {record.chapterId && `. Your Chapter ID stays ${record.chapterId}`}
        </p>
      )}
    </>
  );
}

function Renewal({ renewal, payments }: { renewal: OwnRenewal; payments: OwnPayment[] | null }) {
  const billing = (
    <Link href="/member/billing" className={buttonClass('secondary')}>
      See your invoices
    </Link>
  );
  if (renewal.step === 'not_member')
    return (
      <PageState kind="empty" title="There is nothing to renew">
        Renewal is for people who are or were members of ICF Nigeria.
      </PageState>
    );
  if (renewal.step === 'closed')
    return (
      <PageState kind="notOpen" title="Renewals are not open here yet">
        Keep following ICF Nigeria&apos;s usual instructions.
      </PageState>
    );
  const period = `${day(renewal.termStartsOn!)} to ${day(renewal.termEndsOn!)}`;
  if (renewal.step === 'held')
    return (
      <>
        <Steps now={0} />
        <Alert tone="info" title="Your renewal is waiting for a check">
          {heldWords(renewal.holds)}
        </Alert>
        <p>
          <Link href="/member/profile" className={buttonClass('secondary')}>
            View your profile
          </Link>
        </p>
      </>
    );
  if (renewal.step === 'interim')
    return (
      <Alert tone="info" title={`Your dues for ${renewal.year} are in the January register`}>
        ICF Nigeria recorded them before renewals opened here, so there is nothing to confirm or pay
        on this page. Your own record is below.
      </Alert>
    );
  if (renewal.step === 'renewed')
    return (
      <>
        <Steps now={3} />
        <Alert tone="success" title={`Your membership for ${renewal.year} is recorded`}>
          It covers {period}.
        </Alert>
        <Card title="Receipt" action={billing}>
          <p>
            Your receipt shows what was confirmed.{' '}
            <Link href="/payment/receipts" className="text-indigo font-semibold underline">
              See your receipts
            </Link>
          </p>
        </Card>
      </>
    );
  if (renewal.step === 'settled')
    return (
      <>
        <Steps now={3} />
        <Alert tone="info" title="Your dues are settled">
          Your membership for {renewal.year} is not updated yet. This usually takes a few minutes.
          If it stays like this, the Membership team is checking something.
        </Alert>
        <p>{billing}</p>
      </>
    );
  if (renewal.step === 'pay')
    return (
      <>
        <Steps now={2} />
        <Card title="Pay your dues">
          <p className="max-w-prose">
            {payments
              ? 'Pay the whole balance online below. '
              : 'Online payment is not open here yet. Pay the way ICF Nigeria tells you. '}
            Quote <strong>{renewal.invoice.reference}</strong> if you contact ICF Nigeria. Your
            membership is renewed once the whole balance is confirmed. If nothing is paid by{' '}
            {day(renewal.graceEndsOn)}, your membership can lapse.
          </p>
        </Card>
        <OwnInvoices invoices={[renewal.invoice]} payments={payments} />
      </>
    );
  const { bill } = renewal;
  const { dues } = bill;
  return (
    <>
      <Steps now={0} />
      <Card
        title="1. Review details"
        action={
          <Link href="/member/profile" className={buttonClass('secondary')}>
            Correct your details
          </Link>
        }
      >
        <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
          <Fact label="Name">{renewal.name}</Fact>
          <Fact label="Membership year">
            {renewal.year}, {period}
          </Fact>
          <Fact label="Tier">{dues?.tierName}</Fact>
          <Fact label="ICF Global status on record">
            {dues && globalConditionNames[dues.globalStatus]}
          </Fact>
        </dl>
      </Card>
      <Card title="2. Confirm dues">
        <dl className="divide-line border-line mb-4 divide-y border-y">
          {bill.lines.map((line) => (
            <div key={line.ruleId} className="flex flex-wrap justify-between gap-x-6 gap-y-1 py-3">
              <dt className="wrap-anywhere">{line.description}</dt>
              <dd className="text-ink tabular-nums">
                {formatMoney(line.amountMinor, bill.currency)}
              </dd>
            </div>
          ))}
          <div className="text-ink flex justify-between gap-6 py-3 font-semibold">
            <dt>Total, due {day(bill.dueOn)}</dt>
            <dd className="tabular-nums">{formatMoney(bill.totalMinor, bill.currency)}</dd>
          </div>
        </dl>
        <p className="mb-4 max-w-prose">
          This makes your invoice. It does not take any money, and you are never charged
          automatically.
        </p>
        <ActionForm action={confirmDuesAction} submit="Confirm dues">
          <input type="hidden" name="token" value={renewal.token} />
        </ActionForm>
      </Card>
    </>
  );
}
