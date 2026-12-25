import type { Metadata } from 'next';
import Link from 'next/link';
import { ActionForm } from '@/app/action-form';
import { globalConditionNames } from '@/app/finance-words';
import { formatDate, formatTime } from '@/app/format';
import { accessTo, labelOf } from '@/app/routes';
import {
  formatMoney,
  correctionsOpen,
  getInvoice,
  listExemptions,
  listPlans,
  mostParts,
  renewalsOpen,
  invoiceFilters,
  invoicePageSize,
  listInvoices,
  type InvoiceView,
  type PlanView,
} from '@/modules/finance';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { decide } from '@/platform/permissions/policy';
import { buttonClass } from '@/ui/button';
import { Card } from '@/ui/card';
import { ExportCard } from '@/ui/export-card';
import { TextAreaField } from '@/ui/field';
import { PageState } from '@/ui/page-state';
import { Queue } from '@/ui/queue';
import { queueHref, readQueueState, type SearchParams } from '@/ui/queue-state';
import { Alert, Chip, type Tone } from '@/ui/status';
import { Table } from '@/ui/table';
import { billingNames } from '../../membership/members/messages';
import { day, Fact } from '../../membership/members/request-card';
import { endPlanAction, requestPlanAction, withdrawPlanAction } from '../corrections/actions';
import { PlanParts, ReasonField } from '../corrections/facts';
import { PlanForm } from './plan-form';
import { requestExemptionAction, voidInvoiceAction, withdrawExemptionAction } from './actions';

export const metadata: Metadata = { title: labelOf('/staff/finance/invoices') };

const path = '/staff/finance/invoices';
const link = 'text-indigo inline-block py-1 font-semibold underline';
const tones: Record<NonNullable<InvoiceView['billing']>, Tone> = {
  due: 'warning',
  part_paid: 'warning',
  paid: 'success',
  overpaid: 'danger',
  exempt: 'info',
};
const Standing = ({ billing }: { billing: InvoiceView['billing'] }) =>
  billing ? (
    <Chip tone={tones[billing]}>{billingNames[billing]}</Chip>
  ) : (
    <Chip tone="neutral">Void</Chip>
  );

export default async function InvoicesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const actor = await requirePermission(...accessTo(path));
  const state = readQueueState(await searchParams, invoiceFilters);
  if (state.item) {
    const item = await getInvoice(getDatabase(), actor, state.item);
    return (
      <>
        <p>
          <Link href={queueHref(path, state, { item: undefined })} className={link}>
            Back to the list
          </Link>
        </p>
        <h1 className="text-title wrap-anywhere">
          {item ? `Invoice ${item.reference}` : 'Invoice'}
        </h1>
        {item ? (
          <>
            <Invoice key={item.id} item={item} />
            {decide(actor, 'ledger:view') === 'allowed' && (
              <Instalments item={item} plans={await listPlans(getDatabase(), actor, item.id)} />
            )}
            {decide(actor, 'exemption:request') === 'allowed' && (
              <Exemption
                item={item}
                exemptions={await listExemptions(getDatabase(), actor, item.id)}
              />
            )}
          </>
        ) : (
          <PageState kind="empty" title="This invoice does not exist" />
        )}
      </>
    );
  }
  const { rows, total, owed } = await listInvoices(getDatabase(), actor, state);
  return (
    <>
      <p>
        <Link href="/staff/finance" className={link}>
          Back to Finance
        </Link>
      </p>
      <h1 className="text-title">{labelOf(path)}</h1>
      <p>
        <Link href="/staff/finance/invoices/new" className={buttonClass('secondary')}>
          New invoice
        </Link>
      </p>
      <Queue
        path={path}
        title="Invoices"
        state={state}
        statuses={invoiceFilters}
        rows={rows}
        total={total}
        pageSize={invoicePageSize}
        rowKey={(row) => row.reference}
        rowName={(row) => row.reference}
        columns={[
          { header: 'For', cell: (row) => row.beneficiary },
          { header: 'About', cell: (row) => row.period ?? 'Other purpose' },
          { header: 'Due', cell: (row) => (row.dueOn ? day(row.dueOn) : 'Not recorded') },
          {
            header: 'Total',
            numeric: true,
            cell: (row) => formatMoney(row.totalMinor, row.currency),
          },
          { header: 'Status', cell: (row) => <Standing billing={row.billing} /> },
        ]}
        nothingYet="No invoices have been issued yet"
      />
      {owed.length > 0 && (
        <Card title="Still owed on all of these">
          <ul>
            {owed.map((sum) => (
              <li key={sum.currency} className="text-ink font-semibold tabular-nums">
                {formatMoney(sum.minor, sum.currency)}
              </li>
            ))}
          </ul>
        </Card>
      )}
      {decide(actor, 'finance_report:export') === 'allowed' && (
        <ExportCard
          title="Download these invoices"
          action="/api/finance-reports"
          state={state}
          hidden={{ report: 'invoices' }}
        >
          The file holds names, Chapter IDs, amounts paid and balances. It holds no contact details.
        </ExportCard>
      )}
    </>
  );
}

const planStates: Record<PlanView['state'], string> = {
  waiting: 'Waiting for approval',
  approved: 'In force',
  refused: 'Refused',
  withdrawn: 'Withdrawn',
  ended: 'Ended',
};

/** Paying in parts, for one invoice, after the President agreed (draft, D07). */
function Instalments({ item, plans }: { item: InvoiceView; plans: PlanView[] }) {
  const open = plans.some((plan) => plan.state === 'waiting' || plan.state === 'approved');
  const mayAsk =
    correctionsOpen() &&
    !item.isOwn &&
    !open &&
    item.status === 'issued' &&
    (item.balanceMinor ?? 0n) > 0n;
  if (!mayAsk && !plans.length) return null;
  return (
    <Card title="Instalments">
      {plans.map((plan) => (
        <div key={plan.id} className="mb-6 grid gap-3">
          <p>
            <strong className="text-ink">{planStates[plan.state]}.</strong> {plan.reason} (
            {plan.askedBy}, {formatDate(plan.createdAt)}){plan.endReason && ` ${plan.endReason}`}
          </p>
          <PlanParts plan={plan} />
          {plan.state === 'waiting' && plan.isRequester && (
            <ActionForm
              action={withdrawPlanAction}
              submit="Withdraw the request"
              variant="secondary"
            >
              <input type="hidden" name="plan" value={plan.id} />
            </ActionForm>
          )}
          {plan.state === 'approved' && !plan.isOwn && (
            <ActionForm action={endPlanAction} submit="End the instalments" variant="danger">
              <input type="hidden" name="plan" value={plan.id} />
              <ReasonField hint="After this the whole balance is due." />
            </ActionForm>
          )}
        </div>
      ))}
      {mayAsk && (
        <PlanForm
          action={requestPlanAction}
          invoice={item.id}
          balance={formatMoney(item.balanceMinor!, item.currency)}
          most={mostParts}
        />
      )}
    </Card>
  );
}

const exemptionStates = {
  waiting: 'Waiting',
  approved: 'Approved',
  closed: 'Refused or withdrawn',
};

/** Excusing the balance of renewal dues. Finance asks and the President decides (D07). */
function Exemption({
  item,
  exemptions,
}: {
  item: InvoiceView;
  exemptions: Awaited<ReturnType<typeof listExemptions>>;
}) {
  const waiting = exemptions.find((row) => row.state === 'waiting');
  const mayAsk =
    renewalsOpen() &&
    !item.isOwn &&
    !waiting &&
    item.status === 'issued' &&
    (item.balanceMinor ?? 0n) > 0n &&
    item.lines.some((line) => line.purpose === 'renewal');
  if (!mayAsk && !exemptions.length) return null;
  const hidden = <input type="hidden" name="reference" value={item.reference} />;
  return (
    <Card title="Exemption">
      {exemptions.length > 0 && (
        <ul className="divide-line mb-4 divide-y">
          {exemptions.map((row) => (
            <li key={row.id} className="py-3">
              <p className="text-ink font-semibold">
                {row.reference}, {formatMoney(row.amountMinor, row.currency)}:{' '}
                {exemptionStates[row.state]}
              </p>
              <p className="wrap-anywhere">
                {row.reason} ({row.requester}, {formatDate(row.createdAt)})
              </p>
            </li>
          ))}
        </ul>
      )}
      {waiting?.isRequester && (
        <ActionForm
          action={withdrawExemptionAction}
          submit="Withdraw the request"
          variant="secondary"
        >
          {hidden}
          <input type="hidden" name="exemption" value={waiting.id} />
        </ActionForm>
      )}
      {mayAsk && (
        <ActionForm
          action={requestExemptionAction}
          submit="Ask for an exemption"
          variant="secondary"
        >
          {hidden}
          <input type="hidden" name="invoice" value={item.id} />
          <p>
            It covers the whole balance of {formatMoney(item.balanceMinor!, item.currency)}. The
            President decides.
          </p>
          <TextAreaField
            label="Why the balance should be excused"
            name="reason"
            minLength={5}
            maxLength={1000}
            required
          />
        </ActionForm>
      )}
    </Card>
  );
}

function Invoice({ item }: { item: InvoiceView }) {
  const money = (minor: bigint) => formatMoney(minor, item.currency);
  const other = (reference: string) => (
    <Link href={`${path}?item=${encodeURIComponent(reference)}`} className={link}>
      {reference}
    </Link>
  );
  return (
    <>
      {item.status === 'void' && (
        <Alert tone="info" title="This invoice was voided">
          {item.voidReason}
          {item.voidedAt && ` (${formatTime(item.voidedAt)})`}
        </Alert>
      )}
      <Card title="Details" status={<Standing billing={item.billing} />}>
        <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
          <Fact label="For">
            {item.beneficiary}, {item.chapterId ?? 'no Chapter ID when issued'}
          </Fact>
          <Fact label="Paid by">{item.payer ?? item.beneficiary}</Fact>
          <Fact label="Issued">
            {item.issuedAt ? formatDate(item.issuedAt) : 'Not recorded'}
            {item.issuedBy && ` by ${item.issuedBy}`}
          </Fact>
          <Fact label="Due">{item.dueOn ? day(item.dueOn) : 'Not recorded'}</Fact>
          <Fact label="Fees from">{item.schedule ?? 'Not recorded'}</Fact>
          {item.renewalYear && (
            <>
              <Fact label="Membership year">
                {item.renewalYear}
                {item.termStartsOn &&
                  item.termEndsOn &&
                  `, ${day(item.termStartsOn)} to ${day(item.termEndsOn)}`}
              </Fact>
              <Fact label="Tier">{item.tierName}</Fact>
              <Fact label="ICF Global status when issued">
                {item.globalStatus && globalConditionNames[item.globalStatus]}
                {item.fromApplication && ', from the approved application'}
              </Fact>
            </>
          )}
          {item.replaces && <Fact label="Replaces">{other(item.replaces)}</Fact>}
          {item.replacedBy && <Fact label="Replaced by">{other(item.replacedBy)}</Fact>}
        </dl>
      </Card>
      <Table
        caption="Lines"
        rows={item.lines}
        rowKey={(line) => line.id}
        empty="No lines"
        columns={[
          { header: 'For', cell: (line) => line.description },
          { header: 'How many', numeric: true, cell: (line) => line.quantity },
          { header: 'Each', numeric: true, cell: (line) => money(line.unitMinor) },
          { header: 'Amount', numeric: true, cell: (line) => money(line.amountMinor) },
        ]}
      />
      <Card title="Balance">
        <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-3">
          <Fact label="Total">{money(item.totalMinor)}</Fact>
          {item.allocatedMinor !== null && item.balanceMinor !== null && (
            <>
              <Fact label="Verified payments applied">{money(item.allocatedMinor)}</Fact>
              <Fact label="Balance">{money(item.balanceMinor)}</Fact>
            </>
          )}
        </dl>
        {item.receipts.length > 0 && (
          <ul className="mt-4">
            {item.receipts.map((one) => (
              <li key={one.reference}>
                Receipt{' '}
                <Link
                  href={`/payment/receipts?item=${one.reference}`}
                  prefetch={false}
                  className={link}
                >
                  {one.reference}
                </Link>
                : {formatMoney(one.amountMinor, one.currency)}, paid {formatDate(one.paidAt)}
                {one.corrected && '. Corrected later'}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-4">
          This is an invoice, not a receipt.{' '}
          <Link href={`/staff/finance/accounts?item=${item.memberId}`} className={link}>
            See the whole account
          </Link>
        </p>
      </Card>
      {item.status === 'issued' && !item.isOwn && (
        <Card title="Void this invoice">
          {item.hasMoney ? (
            <p>Money was applied to it, so it cannot be voided.</p>
          ) : (
            <>
              <p className="mb-3 max-w-prose">
                An issued invoice never changes. If something is wrong, void it and issue a
                replacement. It stays on record, and the member is told not to pay it.
              </p>
              <ActionForm action={voidInvoiceAction} submit="Void the invoice" variant="danger">
                <input type="hidden" name="invoice" value={item.id} />
                <input type="hidden" name="reference" value={item.reference} />
                <TextAreaField
                  label="Reason"
                  hint="For staff. The member does not see it."
                  name="reason"
                  minLength={5}
                  maxLength={1000}
                  required
                />
              </ActionForm>
            </>
          )}
        </Card>
      )}
      {item.status === 'void' && !item.replacedBy && !item.isOwn && (
        <p>
          <Link
            href={`${path}/new?member=${item.memberId}&replaces=${item.id}`}
            className={buttonClass('secondary')}
          >
            Issue a replacement
          </Link>
        </p>
      )}
    </>
  );
}
