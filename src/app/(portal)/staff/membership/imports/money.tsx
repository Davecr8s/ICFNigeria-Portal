import type { ReactNode } from 'react';
import { ActionForm, type FormState } from '@/app/action-form';
import { formatTime } from '@/app/format';
import { formatMoney } from '@/modules/finance';
import type { getImport } from '@/modules/membership';
import { Card } from '@/ui/card';
import { Alert } from '@/ui/status';
import { Table } from '@/ui/table';
import { Field, TextAreaField } from '@/ui/field';

type Item = NonNullable<Awaited<ReturnType<typeof getImport>>>;
type Money = NonNullable<Item['money']>;
type Sum = Money['read'][number];

export const statedCurrencies = ['NGN', 'USD'] as const;

/** What the owner of the source says it holds. Asked again for every check. */
export function StatedTotals({ item }: { item: Item }) {
  return (
    <fieldset className="grid gap-4">
      <legend className="text-ink font-bold">What the source says it holds</legend>
      <p className="text-muted text-sm">
        Take these from the source itself, not from this file. The portal compares them with what it
        reads. Fill in at least one currency.
      </p>
      {statedCurrencies
        .filter((currency) => !item.isInterim || currency === 'NGN')
        .map((currency) => {
          const said = item.money?.stated.find((one) => one.currency === currency);
          return (
            <div key={currency} className="grid gap-4 sm:grid-cols-2">
              <Field
                label={`Rows in ${currency}`}
                name={`stated_rows_${currency}`}
                inputMode="numeric"
                maxLength={5}
                defaultValue={said?.rows}
              />
              <Field
                label={`Total in ${currency}`}
                name={`stated_amount_${currency}`}
                maxLength={20}
                defaultValue={
                  said && formatMoney(said.amountMinor, currency).replace(`${currency} `, '')
                }
              />
            </div>
          );
        })}
    </fieldset>
  );
}

const amounts = (sums: readonly Sum[], currency: string) => {
  const sum = sums.find((one) => one.currency === currency);
  return sum
    ? `${formatMoney(sum.amountMinor, currency)} in ${sum.rows} ${sum.rows === 1 ? 'row' : 'rows'}`
    : 'None';
};

function YearTable({ caption, rows }: { caption: string; rows: Money['inFile'] }) {
  return (
    <Table
      caption={caption}
      rows={[...rows]}
      rowKey={(row) => `${row.period}-${row.currency}`}
      empty="Nothing"
      columns={[
        { header: 'Year', cell: (row) => (row.period === 'unknown' ? 'No date' : row.period) },
        { header: 'Rows', numeric: true, cell: (row) => row.rows },
        {
          header: 'Total',
          numeric: true,
          cell: (row) => formatMoney(row.amountMinor, row.currency),
        },
      ]}
    />
  );
}

export function MoneyCheck({
  item,
  open,
  hidden,
  explain,
}: {
  item: Item;
  open: boolean;
  hidden: ReactNode;
  explain: (state: FormState, form: FormData) => Promise<FormState>;
}) {
  const money = item.money!;
  const currencies = [
    ...new Set([...money.stated, ...money.read].map((one) => one.currency)),
  ].sort();
  const committed = item.status === 'committed';
  return (
    <>
      <Card title="Does the money agree?">
        <div className="grid gap-5">
          {money.agrees ? (
            <Alert
              tone="success"
              title="Everything the source says it holds was read, and nothing is left behind"
            />
          ) : (
            <Alert
              tone="warning"
              title={
                money.explanation
                  ? 'It does not agree, and someone explained why'
                  : 'It does not agree yet'
              }
            >
              {[
                ...(money.waitingRows
                  ? [`Rows that stay out: ${money.waitingRows}.`]
                  : ['No row stays out.']),
                ...(money.unreadable
                  ? [`Rows without a plain amount and currency: ${money.unreadable}.`]
                  : []),
              ].join(' ')}
            </Alert>
          )}
          {currencies.map((currency) => (
            <dl key={currency} className="grid gap-1">
              {(
                [
                  [`Stated by the source, in ${currency}`, money.stated],
                  ['Read from the file', money.read],
                  [committed ? 'Added' : item.isInterim ? 'Agrees' : 'Will be added', money.adding],
                  ['Already held', money.already],
                  ['Stays out', money.waiting],
                ] as const
              ).map(([label, sums]) => (
                <div key={label} className="flex flex-wrap justify-between gap-x-4 py-1">
                  <dt>{label}</dt>
                  <dd className="text-ink tabular-nums">{amounts(sums, currency)}</dd>
                </div>
              ))}
            </dl>
          ))}
          {money.explanation && (
            <p className="wrap-anywhere">
              <strong className="text-ink">Explanation:</strong> {money.explanation.reason}
              <span className="text-muted block text-sm">
                {money.explanation.by}, {formatTime(money.explanation.at)}
              </span>
            </p>
          )}
          {!money.agrees && open && item.status === 'review' && (
            <ActionForm
              action={explain}
              submit={money.explanation ? 'Explain again' : 'Record the explanation'}
              variant="secondary"
            >
              {hidden}
              <TextAreaField
                id="explain-reason"
                label="Why it does not agree"
                hint="Say what is missing and what happens to it next. Another decision about a row needs a new explanation."
                name="reason"
                minLength={10}
                maxLength={1000}
                required
              />
            </ActionForm>
          )}
        </div>
      </Card>
      <YearTable caption="In the file, by calendar year" rows={money.inFile} />
      {!item.isInterim && (
        <YearTable
          caption={committed ? 'In the portal before the approval' : 'In the portal now'}
          rows={money.before}
        />
      )}
      {money.added && <YearTable caption="Added by the approval" rows={money.added} />}
      {money.after && <YearTable caption="In the portal after the approval" rows={money.after} />}
    </>
  );
}
