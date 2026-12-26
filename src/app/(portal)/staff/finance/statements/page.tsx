import type { Metadata } from 'next';
import Link from 'next/link';
import { ActionForm } from '@/app/action-form';
import { UploadForm } from '@/app/files/upload-form';
import { formatTime } from '@/app/format';
import { accessTo, labelOf } from '@/app/routes';
import {
  listStatementFiles,
  listStatements,
  statementHeadings,
  transfersOpen,
} from '@/modules/finance';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { mostShown } from '@/platform/limits';
import { Card } from '@/ui/card';
import { Field } from '@/ui/field';
import { Alert } from '@/ui/status';
import { Table } from '@/ui/table';
import { day } from '../../membership/members/request-card';
import { link } from '../corrections/facts';
import { discardStatementAction, importStatementAction } from '../transfers/actions';

const path = '/staff/finance/statements';
export const metadata: Metadata = { title: labelOf(path) };

export default async function StatementsPage() {
  const actor = await requirePermission(...accessTo(path));
  const db = getDatabase();
  const files = await listStatementFiles(db, actor);
  const statements = await listStatements(db, actor);
  return (
    <>
      <p>
        <Link href="/staff/finance/transfers" className={link}>
          Back to bank transfers
        </Link>
      </p>
      <h1 className="text-title">{labelOf(path)}</h1>
      {!transfersOpen() ? (
        <Alert tone="info" title="Bank transfers are closed">
          They open once ICF Nigeria has ratified who proposes and who approves (D08, D27).
        </Alert>
      ) : (
        <Card title="1. Send the file">
          <div className="mb-4 grid max-w-prose gap-2">
            <p>
              A CSV file as your bank gives it. If its first row is exactly{' '}
              {statementHeadings.join(', ')}, the portal reads it at once. For any other file you
              say which column holds what. Days must look like 2026-01-31, 31/01/2026 or
              31-Jan-2026, and amounts have no currency sign.
            </p>
            <p>Include every line of the account, also money that went out.</p>
          </div>
          <UploadForm kind="bank_statement" submit="Send the statement" />
        </Card>
      )}
      {files.map((file) => (
        <Card key={file.id} title={`2. Add the lines of ${file.name}`}>
          {!file.ready ? (
            <p>The file is being checked. Reload this page in a minute.</p>
          ) : (
            transfersOpen() && (
              <ActionForm action={importStatementAction} submit="Check and add" about={file.name}>
                <input type="hidden" name="file" value={file.id} />
                <p>If one line is not clear or the balances do not agree, nothing is added.</p>
                <p>
                  <Link href={`/staff/finance/statements/columns?file=${file.id}`} className={link}>
                    Choose the columns of this file
                    <span className="sr-only"> {file.name}</span>
                  </Link>
                </p>
                <Field
                  label="Account"
                  hint="A name such as Main account. Never the account number. Use the same name each time."
                  name="account"
                  minLength={3}
                  maxLength={60}
                  autoComplete="off"
                  required
                />
                <Field label="First day" name="startsOn" type="date" required />
                <Field
                  label="Last day"
                  hint="Yesterday at the latest, because more can still arrive today."
                  name="endsOn"
                  type="date"
                  required
                />
                <Field
                  label="Opening balance, in naira"
                  name="opening"
                  autoComplete="off"
                  required
                />
                <Field
                  label="Closing balance, in naira"
                  name="closing"
                  autoComplete="off"
                  required
                />
              </ActionForm>
            )
          )}
          <div className="mt-4">
            <ActionForm
              action={discardStatementAction}
              submit="Throw this file away"
              about={file.name}
              variant="secondary"
            >
              <input type="hidden" name="file" value={file.id} />
            </ActionForm>
          </div>
        </Card>
      ))}
      <Table
        caption="Added statements"
        rows={statements}
        rowKey={(row) => row.id}
        limit={mostShown}
        empty="None yet"
        columns={[
          { header: 'Account', cell: (row) => row.account },
          { header: 'Days', cell: (row) => `${day(row.startsOn)} to ${day(row.endsOn)}` },
          { header: 'Lines', numeric: true, cell: (row) => row.lines ?? 'Not recorded' },
          { header: 'Already known', numeric: true, cell: (row) => row.alreadyKnown ?? 0 },
          { header: 'Added by', cell: (row) => `${row.importedBy}, ${formatTime(row.importedAt)}` },
        ]}
      />
    </>
  );
}
