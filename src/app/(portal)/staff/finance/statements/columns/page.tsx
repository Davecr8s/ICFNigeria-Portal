import type { Metadata } from 'next';
import Link from 'next/link';
import { ActionForm } from '@/app/action-form';
import { financeProblems } from '@/app/finance-words';
import { accessTo, labelOf } from '@/app/routes';
import {
  FinanceError,
  formatMoney,
  previewStatement,
  transfersOpen,
  type StatementPreview,
} from '@/modules/finance';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { Button } from '@/ui/button';
import { Card } from '@/ui/card';
import { Field, SelectField } from '@/ui/field';
import { PageState } from '@/ui/page-state';
import type { SearchParams } from '@/ui/queue-state';
import { Alert } from '@/ui/status';
import { Table } from '@/ui/table';
import { day } from '../../../membership/members/request-card';
import { link } from '../../corrections/facts';
import { saveLayoutAction } from '../../transfers/actions';

const path = '/staff/finance/statements/columns';
export const metadata: Metadata = { title: labelOf(path) };

const fields = [
  ['date', 'Day', true],
  ['description', 'Description', true],
  ['reference', 'Bank reference', false],
  ['moneyIn', 'Money in', false],
  ['moneyOut', 'Money out', false],
  ['amount', 'One column for both, money out with a minus sign', false],
] as const;

/** The address holds the choice, so the preview works without scripts and nothing is saved before it was seen. */
export default async function ColumnsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const actor = await requirePermission(...accessTo(path));
  const params = Object.fromEntries(
    Object.entries(await searchParams).filter(
      (entry): entry is [string, string] => typeof entry[1] === 'string',
    ),
  );
  let seen: StatementPreview | null = null;
  let problem: FinanceError | null = null;
  try {
    seen = await previewStatement(getDatabase(), actor, params);
  } catch (error) {
    if (!(error instanceof FinanceError)) throw error;
    problem = error;
  }
  return (
    <>
      <p>
        <Link href="/staff/finance/statements" className={link}>
          Back to bank statements
        </Link>
      </p>
      <h1 className="text-title">{labelOf(path)}</h1>
      <p className="max-w-prose">
        Banks name their columns differently. Say once which column of this account holds what. The
        portal remembers it for the next file of the same account.
      </p>
      {seen ? (
        <Choose seen={seen} params={params} />
      ) : (
        <PageState kind="empty" title={financeProblems[problem!.code]} />
      )}
    </>
  );
}

function Choose({ seen, params }: { seen: StatementPreview; params: Record<string, string> }) {
  return (
    <>
      <Card title={`1. The columns of ${seen.name}`}>
        <ul className="divide-line border-line mb-6 divide-y border-y">
          {seen.headings.map((heading, index) => (
            <li key={heading} className="grid gap-x-6 py-2 sm:grid-cols-[1fr_2fr]">
              <strong className="wrap-anywhere">{heading}</strong>
              <span className="wrap-anywhere">
                {seen.first
                  .map((row) => row[index])
                  .filter(Boolean)
                  .join(' | ') || 'Empty in the first rows'}
              </span>
            </li>
          ))}
        </ul>
        <form action={path} className="grid max-w-md gap-4">
          <input type="hidden" name="file" value={params.file} />
          <Field
            label="Account"
            hint="The same name as when you add the statement. Never the account number."
            name="account"
            minLength={3}
            maxLength={60}
            autoComplete="off"
            defaultValue={params.account}
            required
          />
          <p>Choose Money in and Money out, or the one column for both.</p>
          {fields.map(([name, label, required]) => (
            <SelectField
              key={name}
              label={label}
              name={name}
              defaultValue={params[name] ?? ''}
              required={required}
            >
              <option value="">{required ? 'Choose' : 'Not in this file'}</option>
              {seen.headings.map((heading) => (
                <option key={heading}>{heading}</option>
              ))}
            </SelectField>
          ))}
          <Button type="submit" variant="secondary">
            Show me the result
          </Button>
        </form>
      </Card>
      {params.date !== undefined && !seen.columns && (
        <Alert tone="danger" title={financeProblems.statement_columns}>
          Check the name of the account too: it cannot hold a long number.
        </Alert>
      )}
      {seen.problem && (
        <Alert tone="danger" title={financeProblems[seen.problem.code]}>
          {seen.problem.detail && `See: ${seen.problem.detail}.`}
        </Alert>
      )}
      {seen.columns && seen.lines && (
        <>
          <Table
            caption={`2. How the portal reads it: ${seen.lines.length} ${seen.lines.length === 1 ? 'line' : 'lines'}, the first ${Math.min(10, seen.lines.length)} here`}
            rows={seen.lines.slice(0, 10)}
            rowKey={(row) => String(row.row)}
            empty="No lines"
            columns={[
              { header: 'Day', cell: (row) => day(row.bookedOn) },
              { header: 'Description', cell: (row) => row.narration },
              { header: 'Reference', cell: (row) => row.bankReference ?? 'None' },
              {
                header: 'Amount',
                numeric: true,
                cell: (row) => (
                  <span className="whitespace-nowrap">{formatMoney(row.amountMinor, 'NGN')}</span>
                ),
              },
            ]}
          />
          {transfersOpen() && (
            <Card title="3. Keep these columns">
              <ActionForm action={saveLayoutAction} submit={`Use them for ${params.account}`}>
                {['file', 'account', ...fields.map(([name]) => name)].map((name) => (
                  <input key={name} type="hidden" name={name} value={params[name] ?? ''} />
                ))}
                <p>
                  Check the days and the minus signs above first. Then go back and add the
                  statement.
                </p>
              </ActionForm>
            </Card>
          )}
        </>
      )}
    </>
  );
}
