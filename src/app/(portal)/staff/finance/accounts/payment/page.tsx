import type { Metadata } from 'next';
import Link from 'next/link';
import { UploadForm } from '@/app/files/upload-form';
import { bankStateTones, correctionKindNames } from '@/app/finance-words';
import { formatDate, formatTime } from '@/app/format';
import { accessTo, labelOf } from '@/app/routes';
import {
  bankStateNames,
  correctionKinds,
  correctionsOpen,
  formatMoney,
  getRecordedPayment,
  type CorrectionKind,
  type RecordedPayment,
} from '@/modules/finance';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { buttonClass } from '@/ui/button';
import { Card } from '@/ui/card';
import { Field } from '@/ui/field';
import { PageState } from '@/ui/page-state';
import type { SearchParams } from '@/ui/queue-state';
import { Chip } from '@/ui/status';
import { Table } from '@/ui/table';
import { Fact } from '../../../membership/members/request-card';
import { requestCorrectionAction } from '../../corrections/actions';
import { CorrectionStatus, factGrid, link, ReasonField } from '../../corrections/facts';

const path = '/staff/finance/accounts/payment';
export const metadata: Metadata = { title: labelOf(path) };

export default async function RecordedPaymentPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const actor = await requirePermission(...accessTo(path));
  const params = await searchParams;
  const reference = typeof params.item === 'string' ? params.item.slice(0, 100) : '';
  const item = await getRecordedPayment(getDatabase(), actor, reference);
  const kind = correctionKinds.find((one) => one === params.ask);
  return (
    <>
      <p>
        <Link
          href={
            item?.memberId
              ? `/staff/finance/accounts?item=${item.memberId}`
              : '/staff/finance/accounts'
          }
          className={link}
        >
          {item?.memberId ? 'Back to the account' : 'Back to member accounts'}
        </Link>
      </p>
      <h1 className="text-title wrap-anywhere">
        {item ? `Payment ${item.reference}` : labelOf(path)}
      </h1>
      {item ? (
        <Payment item={item} ask={kind} />
      ) : (
        <PageState kind="empty" title="There is no such payment" />
      )}
    </>
  );
}

function Payment({ item, ask }: { item: RecordedPayment; ask: CorrectionKind | undefined }) {
  const money = (minor: bigint) => formatMoney(minor, item.currency);
  const unfinished = item.corrections.some(
    (one) => one.state === 'waiting' || one.state === 'approved',
  );
  const left = item.allocatedMinor + item.creditMinor;
  return (
    <>
      <Card title="What was received">
        <dl className={factGrid}>
          <Fact label="Amount">{money(item.amountMinor)}</Fact>
          <Fact label="Paid">{formatDate(item.paidAt)}</Fact>
          <Fact label="For">{item.beneficiary ?? 'Several people'}</Fact>
          <Fact label="Paid by">{item.payer ?? 'Not recorded'}</Fact>
          <Fact label="Way">
            {item.isOnline || !item.transferId ? (
              'Online'
            ) : (
              <Link href={`/staff/finance/transfers?item=${item.transferId}`} className={link}>
                Bank transfer
              </Link>
            )}
          </Fact>
          <Fact label="Recorded">
            {formatTime(item.recordedAt)}
            {item.recordedBy ? ` by ${item.recordedBy}` : ', by the portal'}
          </Fact>
          <Fact label="On invoices now">{money(item.allocatedMinor)}</Fact>
          <Fact label="Credit not applied">{money(item.creditMinor)}</Fact>
          <Fact label="Went back">{money(item.returnedMinor)}</Fact>
          <Fact label="In the bank">
            <Chip tone={bankStateTones[item.bank]}>{bankStateNames[item.bank]}</Chip>
            {item.payoutId && (
              <Link
                href={`/staff/finance/payouts?item=${item.payoutId}`}
                className={`${link} ml-3`}
              >
                See the payout
              </Link>
            )}
          </Fact>
        </dl>
      </Card>
      <Table
        caption="Entries on invoices, in order"
        rows={item.shares}
        rowKey={(row) => row.id}
        empty="Nothing was applied to an invoice"
        columns={[
          { header: 'Invoice', cell: (row) => row.invoice },
          { header: 'Day', cell: (row) => formatDate(row.createdAt) },
          {
            header: 'Receipt',
            cell: (row) =>
              row.receipt ? (
                <Link
                  href={`/payment/receipts?item=${row.receipt}`}
                  prefetch={false}
                  className={link}
                >
                  {row.receipt}
                </Link>
              ) : (
                'None'
              ),
          },
          { header: 'Because of', cell: (row) => row.correction ?? 'The payment' },
          {
            header: 'Amount',
            numeric: true,
            cell: (row) => formatMoney(row.amountMinor, row.currency),
          },
        ]}
      />
      <Table
        caption="Corrections"
        rows={item.corrections}
        rowKey={(row) => row.id}
        empty="None. The payment above is as it was recorded"
        columns={[
          {
            header: 'Reference',
            cell: (row) => (
              <Link
                href={`/staff/finance/corrections?item=${encodeURIComponent(row.reference)}`}
                className={link}
              >
                {row.reference}
              </Link>
            ),
          },
          { header: 'Kind', cell: (row) => correctionKindNames[row.kind] },
          { header: 'Amount', numeric: true, cell: (row) => money(row.amountMinor) },
          { header: 'Status', cell: (row) => <CorrectionStatus item={row} /> },
        ]}
      />
      {correctionsOpen() && !item.isOwn && !unfinished && left > 0n && (
        <Card title="Correct this payment">
          <p className="mb-4 max-w-prose">
            The payment itself never changes. A correction is a separate entry beside it, and the
            President must approve it.
          </p>
          <div className="flex flex-wrap gap-3">
            {correctionKinds
              .filter((kind) => kind !== 'reversal' || item.allocatedMinor > 0n)
              .map((kind) => (
                <Link
                  key={kind}
                  href={`${path}?item=${encodeURIComponent(item.reference)}&ask=${kind}#ask`}
                  aria-current={kind === ask ? 'true' : undefined}
                  className={buttonClass('secondary')}
                >
                  {correctionKindNames[kind]}
                </Link>
              ))}
          </div>
        </Card>
      )}
      {correctionsOpen() && !item.isOwn && !unfinished && ask && left > 0n && (
        <div id="ask">
          <Card key={ask} title={`Ask for a ${correctionKindNames[ask].toLowerCase()}`}>
            <p className="mb-4 max-w-prose">{explained[ask]}</p>
            <UploadForm
              kind="finance_evidence"
              attach={requestCorrectionAction}
              added="The President has been asked to decide."
              submit="Send for approval"
              optional
            >
              <input type="hidden" name="payment" value={item.id} />
              <input type="hidden" name="kind" value={ask} />
              {ask !== 'reversal' && (
                <Field
                  label="Amount in naira"
                  hint={`At most ${money(left)}.`}
                  name="amount"
                  inputMode="decimal"
                  autoComplete="off"
                  required
                />
              )}
              {ask === 'chargeback' && (
                <>
                  <Field
                    label="Reference of the dispute"
                    hint="From the bank or the payment provider. Each can be used once."
                    name="reference"
                    maxLength={100}
                    autoComplete="off"
                    required
                  />
                  <Field label="Day the money was taken" name="happenedOn" type="date" required />
                </>
              )}
              <ReasonField />
              <ReasonField
                label="Evidence"
                name="evidence"
                hint="What shows that this is right. Leave out account and card numbers."
              />
            </UploadForm>
          </Card>
        </div>
      )}
    </>
  );
}

const explained: Record<CorrectionKind, string> = {
  refund:
    'Money goes back to the person who paid. After approval someone makes it outside the portal, and Finance records it. Credit goes back first, then money on the invoice.',
  chargeback:
    'The bank or the payment provider already took this money back after a dispute. The balance changes once the President approves.',
  reversal:
    'The payment should not be on this invoice. All of it comes off and becomes credit. No money moves.',
};
