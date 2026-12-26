import type { Metadata } from 'next';
import Link from 'next/link';
import { DownloadButton } from '@/app/files/download-button';
import { UploadForm } from '@/app/files/upload-form';
import { evidenceSortNames } from '@/app/finance-words';
import { accessTo, labelOf } from '@/app/routes';
import { formatMoney, listEvidence, transfersOpen } from '@/modules/finance';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { mostShown } from '@/platform/limits';
import { decide } from '@/platform/permissions/policy';
import { Card } from '@/ui/card';
import { Field, SelectField, TextAreaField } from '@/ui/field';
import { Alert } from '@/ui/status';
import { Table } from '@/ui/table';
import { day } from '../../membership/members/request-card';
import { link } from '../corrections/facts';
import { addEvidenceAction } from '../transfers/actions';

const path = '/staff/finance/evidence';
export const metadata: Metadata = { title: labelOf(path) };

export default async function EvidencePage() {
  const actor = await requirePermission(...accessTo(path));
  const rows = await listEvidence(getDatabase(), actor);
  return (
    <>
      <p>
        <Link href="/staff/finance/transfers" className={link}>
          Back to bank transfers
        </Link>
      </p>
      <h1 className="text-title">{labelOf(path)}</h1>
      <p className="max-w-prose">
        Documents that help to say whose money a transfer is. Each one gets its own number. A
        document never proves that money arrived: only the bank&apos;s own line does.
      </p>
      {!transfersOpen() && (
        <Alert tone="info" title="Bank transfers are closed">
          They open once ICF Nigeria has ratified who proposes and who approves (D08, D27).
        </Alert>
      )}
      <Table
        caption="Not used for a recorded transfer yet, newest first"
        rows={rows}
        rowKey={(row) => row.id}
        limit={mostShown}
        empty="No evidence is waiting"
        columns={[
          { header: 'Number', cell: (row) => row.reference },
          { header: 'Kind', cell: (row) => evidenceSortNames[row.kind] },
          { header: 'Payer', cell: (row) => row.payerName },
          { header: 'Day', cell: (row) => day(row.paidOn) },
          {
            header: 'Amount',
            numeric: true,
            cell: (row) => (
              <span className="whitespace-nowrap">
                {formatMoney(row.amountMinor, row.currency)}
              </span>
            ),
          },
          {
            header: 'File',
            cell: (row) =>
              row.ready ? (
                <span className="whitespace-nowrap">
                  <DownloadButton fileId={row.fileId} name={`${row.reference}, ${row.fileName}`} />
                </span>
              ) : (
                'Being checked'
              ),
          },
        ]}
      />
      {decide(actor, 'transfer:propose') === 'allowed' && transfersOpen() && (
        <Card title="Add a document">
          <UploadForm
            kind="finance_evidence"
            attach={addEvidenceAction}
            added="Added with its own number. It is being checked."
            submit="Add this document"
          >
            <SelectField label="Kind" name="kind" defaultValue="" required>
              <option value="" disabled>
                Choose
              </option>
              {Object.entries(evidenceSortNames).map(([value, name]) => (
                <option key={value} value={value}>
                  {name}
                </option>
              ))}
            </SelectField>
            <Field
              label="Payer in the document"
              name="payerName"
              minLength={2}
              maxLength={120}
              autoComplete="off"
              required
            />
            <Field
              label="Amount in the document, in naira"
              name="amount"
              inputMode="decimal"
              autoComplete="off"
              required
            />
            <Field label="Day in the document" name="paidOn" type="date" required />
            <Field
              label="Bank reference in the document, if there is one"
              name="bankReference"
              maxLength={100}
              autoComplete="off"
            />
            <TextAreaField
              label="Note, if you need one"
              hint="Leave out account and card numbers."
              name="note"
              maxLength={1000}
            />
            <SelectField
              label="Does it replace an earlier document?"
              hint="The earlier one stays on record. A proposal that used it must be sent again."
              name="replaces"
              defaultValue=""
            >
              <option value="">No</option>
              {rows.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.reference}, {row.payerName}
                </option>
              ))}
            </SelectField>
          </UploadForm>
        </Card>
      )}
    </>
  );
}
