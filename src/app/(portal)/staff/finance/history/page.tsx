import type { Metadata } from 'next';
import Link from 'next/link';
import { UploadForm } from '@/app/files/upload-form';
import { formatDate, formatTime } from '@/app/format';
import { accessTo, labelOf } from '@/app/routes';
import { formatMoney } from '@/modules/finance';
import {
  getImport,
  getRegister,
  historyOpen,
  ImportError,
  importFilters,
  importPageSize,
  importSourceNames,
  importStatusNames,
  listImports,
  rowLists,
  sourcesFor,
  type Register,
} from '@/modules/membership';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { Card } from '@/ui/card';
import { Field, SelectField } from '@/ui/field';
import { PageState } from '@/ui/page-state';
import { Queue } from '@/ui/queue';
import { readQueueState, type SearchParams } from '@/ui/queue-state';
import { Alert, Chip } from '@/ui/status';
import { Table } from '@/ui/table';
import { ImportDetail, statusTones } from '../../membership/imports/detail';
import {
  approveImportAction,
  cancelImportAction,
  decideRowAction,
  explainDifferenceAction,
  matchColumnsAction,
  startImportAction,
} from './actions';

const path = '/staff/finance/history';
export const metadata: Metadata = { title: labelOf(path) };

const link = 'text-indigo inline-block py-1 font-semibold underline';
const actions = {
  match: matchColumnsAction,
  decide: decideRowAction,
  explain: explainDifferenceAction,
  approve: approveImportAction,
  cancel: cancelImportAction,
};

export default async function HistoryPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const actor = await requirePermission(...accessTo(path));
  const params = await searchParams;
  const state = readQueueState(params, importFilters.finance);

  if (state.item) {
    const item = await getImport(getDatabase(), actor, {
      reference: state.item,
      list: rowLists.find((name) => name === params.list) ?? '',
      page: state.page,
    }).catch((error: unknown) => {
      // One of the other workspace. It looks the same as one that does not exist.
      if (error instanceof ImportError && error.code === 'not_allowed') return null;
      throw error;
    });
    return (
      <>
        <p>
          <Link href={path} className={link}>
            Back to all files
          </Link>
        </p>
        <h1 className="text-title">File {item?.reference}</h1>
        {item && !item.open && (
          <Alert tone="warning" title="This is closed. You can look, but not change." />
        )}
        {item ? (
          <ImportDetail
            key={item.reference}
            item={item}
            page={state.page}
            path={path}
            actions={actions}
          />
        ) : (
          <PageState kind="empty" title="This file does not exist" />
        )}
      </>
    );
  }

  const [{ rows, total }, register] = await Promise.all([
    listImports(getDatabase(), actor, state, 'finance'),
    getRegister(getDatabase(), actor),
  ]);
  return (
    <>
      <p>
        <Link href="/staff/finance" className={link}>
          Back to Finance
        </Link>
      </p>
      <h1 className="text-title">{labelOf(path)}</h1>
      <p>
        Payments and balances from ICF Nigeria&apos;s earlier records, and the January register.
        They are kept apart from money that the portal confirmed itself.
      </p>
      <p>
        <Link href="/staff/register" className={link}>
          January register: ask for approval, and what was added
        </Link>
      </p>
      {!historyOpen() ? (
        <Alert tone="info" title="Earlier records are closed">
          Files cannot be added at the moment.
        </Alert>
      ) : (
        <Card title="Add a file">
          <div className="mb-5">
            <Alert tone="warning" title="Invented files only for now">
              Do not add real payments until ICF Nigeria authorises the migration.
            </Alert>
          </div>
          <UploadForm
            kind="history_source"
            attach={startImportAction}
            added="Received. Open it below to choose its columns."
          >
            <SelectField label="What the file is" name="source" defaultValue="" required>
              <option value="" disabled>
                Choose
              </option>
              {sourcesFor('finance').map((value) => (
                <option key={value} value={value}>
                  {importSourceNames[value]}
                </option>
              ))}
            </SelectField>
            <Field
              label="Version"
              hint="A short name that tells this file from the last one, such as December 2026."
              name="versionLabel"
              maxLength={60}
              required
            />
            <Field
              label="Date of the file"
              hint="The day the records describe, not today. Opening balances are as at this day."
              name="fileDate"
              type="date"
              required
            />
          </UploadForm>
          <p className="text-muted mt-4">
            Adding a file changes nothing. Membership says who people are, and a Finance Director
            who did not add the file approves it.
          </p>
        </Card>
      )}
      <JanuaryRegister register={register} />
      <Queue
        path={path}
        title="Files"
        state={state}
        statuses={importFilters.finance}
        rows={rows}
        total={total}
        pageSize={importPageSize}
        rowKey={(row) => row.reference}
        rowName={(row) => row.reference}
        columns={[
          { header: 'File', cell: (row) => importSourceNames[row.source] },
          { header: 'Version', cell: (row) => row.versionLabel },
          { header: 'File date', cell: (row) => formatDate(new Date(`${row.fileDate}T12:00Z`)) },
          { header: 'Added by', cell: (row) => row.by },
          {
            header: 'Status',
            cell: (row) => (
              <Chip tone={statusTones[row.status]}>{importStatusNames[row.status]}</Chip>
            ),
          },
        ]}
        nothingYet="No files have been added yet"
      />
    </>
  );
}

/** The figures of the register's own Summary sheet, worked out again from its rows. */
function JanuaryRegister({ register }: { register: Register }) {
  const { renewals, payments, unmatched, total, paid } = register;
  if (!renewals && !payments && !unmatched) return null;
  const naira = (minor: bigint) => formatMoney(minor, 'NGN');
  const facts: [string, string | number][] = [
    ['Renewals', renewals?.rows ?? 'Not checked yet'],
    ['Paid in full', paid.full],
    ['Part paid', paid.part],
    ['Unpaid', paid.none],
    ['Overpaid, to refer', paid.over],
    ['Total due', naira(total.due)],
    ['Received and counted', naira(total.counted)],
    ['Outstanding, without overpayments', naira(total.outstanding)],
    ['Overpaid', naira(total.over)],
    [`Recorded but not counted: ${register.notCountedRows}`, naira(total.notCounted)],
    [`Unmatched and not settled: ${register.openRows}`, naira(total.open)],
    ['Receipts already issued', register.receipts],
  ];
  return (
    <Card title="January register">
      <div className="grid gap-5">
        {register.stale && (
          <Alert tone="warning" title="One sheet was checked again after another">
            Check Renewals first, then Payments, then Unmatched, so that all three describe the same
            moment.
          </Alert>
        )}
        <p>
          Compare these with the Summary sheet. The newest checked copy of each sheet counts:{' '}
          {[
            ['Renewals', renewals] as const,
            ['Payments', payments] as const,
            ['Unmatched', unmatched] as const,
          ]
            .map(([name, sheet]) =>
              sheet ? `${name} of ${formatTime(sheet.createdAt)}` : `no ${name} sheet`,
            )
            .join(', ')}
          .
        </p>
        <dl className="grid gap-x-8 gap-y-1 sm:grid-cols-2">
          {facts.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4 py-1">
              <dt>{label}</dt>
              <dd className="text-ink tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        {register.differences.length > 0 && (
          <Table
            caption="The register gives another amount received"
            rows={register.differences.slice(0, 100)}
            rowKey={(row) => row.reference}
            empty="None"
            columns={[
              { header: 'Renewal', cell: (row) => row.reference },
              {
                header: 'Register',
                numeric: true,
                cell: (row) =>
                  row.registerMinor === null ? 'Not readable' : naira(row.registerMinor),
              },
              { header: 'Counted here', numeric: true, cell: (row) => naira(row.portalMinor) },
            ]}
          />
        )}
      </div>
    </Card>
  );
}
