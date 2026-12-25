import type { Metadata } from 'next';
import Link from 'next/link';
import { ActionForm } from '@/app/action-form';
import { DownloadButton } from '@/app/files/download-button';
import { UploadForm } from '@/app/files/upload-form';
import { payoutLineKindNames } from '@/app/finance-words';
import { formatTime } from '@/app/format';
import { accessTo, labelOf } from '@/app/routes';
import {
  differenceNames,
  formatMoney,
  getPayout,
  listPayoutFiles,
  listPayouts,
  listProviders,
  payoutFilters,
  payoutHeadings,
  payoutPageSize,
  reconciliationOpen,
  type PayoutView,
} from '@/modules/finance';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import type { Actor } from '@/platform/permissions/policy';
import { Card } from '@/ui/card';
import { Field, SelectField, TextAreaField } from '@/ui/field';
import { PageState } from '@/ui/page-state';
import { Queue } from '@/ui/queue';
import { queueHref, readQueueState, type SearchParams } from '@/ui/queue-state';
import { Chip } from '@/ui/status';
import { Table } from '@/ui/table';
import { day, Fact } from '../../membership/members/request-card';
import { factGrid, link } from '../corrections/facts';
import { agreePayoutAction, discardPayoutAction, importPayoutAction } from './actions';
import { providerName, ReconciliationClosed } from './facts';

const path = '/staff/finance/payouts';
export const metadata: Metadata = { title: labelOf(path) };

export default async function PayoutsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const actor = await requirePermission(...accessTo(path));
  const state = readQueueState(await searchParams, payoutFilters);
  const db = getDatabase();
  if (state.item) {
    const item = await getPayout(db, actor, state.item);
    return (
      <>
        <p>
          <Link href={queueHref(path, state, { item: undefined })} className={link}>
            Back to the list
          </Link>
        </p>
        <h1 className="text-title wrap-anywhere">
          {item ? `Payout ${item.reference}` : labelOf(path)}
        </h1>
        {item ? <Payout item={item} /> : <PageState kind="empty" title="There is no such payout" />}
      </>
    );
  }
  const { rows, total } = await listPayouts(db, actor, state);
  return (
    <>
      <p className="flex flex-wrap gap-x-8">
        <Link href="/staff/finance" className={link}>
          Back to Finance
        </Link>
        <Link href="/staff/finance/differences" className={link}>
          {labelOf('/staff/finance/differences')}
        </Link>
      </p>
      <h1 className="text-title">{labelOf(path)}</h1>
      <p className="max-w-prose">
        The payment provider collects online payments, keeps its fees, and pays out the rest in one
        sum. A report says which payments are in it. It never records a payment.
      </p>
      <ReconciliationClosed />
      <Queue
        path={path}
        title="Payouts"
        state={state}
        statuses={payoutFilters}
        rows={rows}
        total={total}
        pageSize={payoutPageSize}
        rowKey={(row) => row.id}
        rowName={(row) => row.reference}
        columns={[
          { header: 'Day', cell: (row) => day(row.settledOn) },
          {
            header: 'Before fees',
            numeric: true,
            cell: (row) => <Amount minor={row.grossMinor} currency={row.currency} />,
          },
          {
            header: 'Fees',
            numeric: true,
            cell: (row) => <Amount minor={row.feeMinor} currency={row.currency} />,
          },
          {
            header: 'Paid out',
            numeric: true,
            cell: (row) => <Amount minor={row.netMinor} currency={row.currency} />,
          },
          { header: 'Bank', cell: (row) => <BankChip inBank={row.inBank} /> },
          {
            header: 'Open differences',
            numeric: true,
            cell: (row) => row.openLines,
          },
        ]}
        nothingYet="No payout was added yet"
      />
      {reconciliationOpen() && <AddReport actor={actor} />}
    </>
  );
}
const Amount = ({ minor, currency }: { minor: bigint; currency: string }) => (
  <span className="whitespace-nowrap">{formatMoney(minor, currency)}</span>
);
const BankChip = ({ inBank }: { inBank: boolean }) =>
  inBank ? <Chip tone="success">In the bank</Chip> : <Chip tone="info">Not agreed yet</Chip>;

async function AddReport({ actor }: { actor: Actor }) {
  const db = getDatabase();
  const files = await listPayoutFiles(db, actor);
  const providers = await listProviders(db, actor);
  return (
    <>
      <h2 className="text-heading">Add a payout report</h2>
      <Card title="1. Send the file">
        <div className="mb-4 grid max-w-prose gap-2">
          <p>One CSV file for one payout. Its first row is exactly: {payoutHeadings.join(', ')}.</p>
          <p>
            Kind is Payment, Refund, Dispute or Other. Write money that the provider took back with
            a minus sign, such as -1500.50. The provider&apos;s own files may look different: their
            format was not checked yet, so rename the columns first.
          </p>
        </div>
        <UploadForm kind="payout_report" submit="Send the report" added="Received." />
      </Card>
      {files.map((file) => (
        <Card key={file.id} title={`2. Add the payout in ${file.name}`}>
          {!file.ready ? (
            <p>The file is being checked. Reload this page in a minute.</p>
          ) : (
            <ActionForm action={importPayoutAction} submit="Check and add" about={file.name}>
              <input type="hidden" name="file" value={file.id} />
              <p>
                Copy the totals from the provider&apos;s own page, not from the file. If the rows do
                not add up to them, nothing is added.
              </p>
              <SelectField label="Provider" name="provider" defaultValue="" required>
                <option value="" disabled>
                  Choose
                </option>
                {providers.map((name) => (
                  <option key={name} value={name}>
                    {providerName(name)}
                  </option>
                ))}
              </SelectField>
              <Field
                label="Payout reference"
                hint="The provider's number for this payout."
                name="reference"
                maxLength={100}
                autoComplete="off"
                required
              />
              <Field label="Day of the payout" name="settledOn" type="date" required />
              <Field label="Total before fees" name="gross" autoComplete="off" required />
              <Field label="Total fees" name="fees" autoComplete="off" required />
              <Field label="Total paid out" name="net" autoComplete="off" required />
            </ActionForm>
          )}
          <div className="mt-4">
            <ActionForm
              action={discardPayoutAction}
              submit="Throw this file away"
              about={file.name}
              variant="secondary"
            >
              <input type="hidden" name="file" value={file.id} />
            </ActionForm>
          </div>
        </Card>
      ))}
    </>
  );
}

function Payout({ item }: { item: PayoutView }) {
  const money = (minor: bigint) => formatMoney(minor, item.currency);
  return (
    <>
      <ReconciliationClosed />
      <Card title="What the provider reports" status={<BankChip inBank={item.inBank} />}>
        <dl className={factGrid}>
          <Fact label="Day of the payout">{day(item.settledOn)}</Fact>
          <Fact label="Provider">{providerName(item.provider)}</Fact>
          <Fact label="Before fees">{money(item.grossMinor)}</Fact>
          <Fact label="Fees">{money(item.feeMinor)}</Fact>
          <Fact label="Paid out">{money(item.netMinor)}</Fact>
          <Fact label="Added">
            {formatTime(item.importedAt)}
            {item.importedBy && ` by ${item.importedBy}`}
          </Fact>
        </dl>
        {item.fileId && (
          <div className="mt-4">
            <DownloadButton fileId={item.fileId} name="the report" />
          </div>
        )}
      </Card>
      <Table
        caption={`Lines of this payout: ${item.lines.length}`}
        rows={item.lines}
        rowKey={(row) => row.id}
        empty="No lines"
        columns={[
          { header: 'Reference', cell: (row) => row.reference },
          { header: 'Kind', cell: (row) => payoutLineKindNames[row.kind] },
          { header: 'Paid on', cell: (row) => (row.paidOn ? day(row.paidOn) : 'Not given') },
          {
            header: 'Before fees',
            numeric: true,
            cell: (row) => <Amount minor={row.grossMinor} currency={item.currency} />,
          },
          {
            header: 'Fees',
            numeric: true,
            cell: (row) => <Amount minor={row.feeMinor} currency={item.currency} />,
          },
          {
            header: 'Result',
            cell: (row) =>
              row.finding ? (
                <Link
                  href={`/staff/finance/differences?item=${row.id}`}
                  className={link}
                  aria-label={`${differenceNames[row.finding]}: ${row.reference}`}
                >
                  {differenceNames[row.finding]}
                  {row.explained && ' (explained)'}
                </Link>
              ) : row.payment ? (
                <Link
                  href={`/staff/finance/accounts/payment?item=${encodeURIComponent(row.payment)}`}
                  className={link}
                  aria-label={`Agrees with payment ${row.payment}`}
                >
                  Agrees
                </Link>
              ) : (
                'Agrees'
              ),
          },
        ]}
      />
      {item.inBank ? (
        <Card title="The bank's own line">
          <dl className={factGrid}>
            <Fact label="Day">{item.bookedOn && day(item.bookedOn)}</Fact>
            <Fact label="Amount">{item.bankMinor !== null && money(item.bankMinor)}</Fact>
            <Fact label="Description">{item.narration}</Fact>
            <Fact label="Bank reference">{item.bankReference ?? 'None'}</Fact>
            <Fact label="Agreed by">
              {item.reconciledBy}
              {item.reconciledAt && `, ${formatTime(item.reconciledAt)}`}
            </Fact>
          </dl>
        </Card>
      ) : (
        <Suggestions item={item} />
      )}
    </>
  );
}

function Suggestions({ item }: { item: PayoutView }) {
  return (
    <>
      <h2 className="text-heading">Bank lines that could be this payout</h2>
      <p className="max-w-prose">
        Unused lines with exactly {formatMoney(item.netMinor, item.currency)}, on{' '}
        {day(item.settledOn)} or later. Check them against the bank statement. You cannot undo this
        step.
      </p>
      {item.suggestions.length === 0 && (
        <PageState kind="empty" title="No bank line fits yet">
          Add the bank statement for these days. If the bank shows another amount, ask the provider
          why.
        </PageState>
      )}
      {item.suggestions.map((line) => (
        <Card
          key={line.id}
          title={`${day(line.bookedOn)}, ${formatMoney(item.netMinor, item.currency)}`}
          status={line.names && <Chip tone="success">Names this payout</Chip>}
        >
          <dl className={`${factGrid} mb-5`}>
            <Fact label="Description">{line.narration}</Fact>
            <Fact label="Bank reference">{line.bankReference ?? 'None'}</Fact>
          </dl>
          {reconciliationOpen() && (
            <ActionForm
              action={agreePayoutAction}
              submit="This is the payout"
              about={`on ${day(line.bookedOn)}`}
            >
              <input type="hidden" name="payout" value={item.id} />
              <input type="hidden" name="entry" value={line.id} />
              <TextAreaField
                label={line.names ? 'Note, if you want to add one' : 'How you know'}
                hint={
                  line.names ? undefined : 'The bank does not name this payout, so say why it is.'
                }
                name="note"
                minLength={5}
                maxLength={1000}
                required={!line.names}
              />
            </ActionForm>
          )}
        </Card>
      ))}
    </>
  );
}
