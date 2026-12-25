import { formatDate } from '@/app/format';
import { formatMoney } from '@/modules/finance';
import type { OwnRegister } from '@/modules/membership';
import { Card } from '@/ui/card';
import { Table } from '@/ui/table';

const day = (date: string) => formatDate(new Date(`${date}T12:00Z`));

/** One person's dues from the January register. They are not an invoice, and no total elsewhere counts them. */
export function JanuaryRecords({
  records,
  forStaff = false,
}: {
  records: OwnRegister;
  forStaff?: boolean;
}) {
  return records.map((one) => {
    const owed = one.dueMinor - one.paidMinor;
    return (
      <Card
        key={one.reference}
        title={`Dues for ${one.year}, recorded before the portal: ${one.reference}`}
      >
        <dl className="mb-5 grid gap-4 sm:grid-cols-3">
          {(
            [
              ['Dues', one.dueMinor],
              ['Received', one.paidMinor],
              [owed < 0n ? 'Paid too much' : 'Not yet received', owed < 0n ? -owed : owed],
            ] as const
          ).map(([label, amount]) => (
            <div key={label}>
              <dt className="text-muted text-sm font-semibold">{label}</dt>
              <dd className="text-ink tabular-nums">{formatMoney(amount, one.currency)}</dd>
            </div>
          ))}
        </dl>
        <Table
          caption="Payments that ICF Nigeria counted"
          rows={one.payments}
          rowKey={(row) => row.sourceReference}
          empty="No payment was counted"
          columns={[
            { header: 'Payment', cell: (row) => row.sourceReference },
            { header: 'Paid', cell: (row) => day(row.paidOn) },
            { header: 'Receipt', cell: (row) => row.receiptNumber ?? 'Not issued' },
            {
              header: 'Amount',
              numeric: true,
              cell: (row) => formatMoney(row.amountMinor, one.currency),
            },
          ]}
        />
        {!forStaff && (
          <p className="text-muted mt-4">
            Keep the receipt you already have: it stays valid and no new one is made.
            {owed > 0n && ' ICF Nigeria will tell you how to settle the rest.'} If something is
            wrong, contact ICF Nigeria.
          </p>
        )}
      </Card>
    );
  });
}
