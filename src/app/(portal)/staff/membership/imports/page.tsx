import type { Metadata } from 'next';
import Link from 'next/link';
import { UploadForm } from '@/app/files/upload-form';
import { formatDate } from '@/app/format';
import { accessTo, labelOf } from '@/app/routes';
import {
  getImport,
  ImportError,
  importFilters,
  importPageSize,
  importsOpen,
  importSourceNames,
  importStatusNames,
  listImports,
  rowLists,
  sourcesFor,
  type RowList,
} from '@/modules/membership';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { Card } from '@/ui/card';
import { Field, SelectField } from '@/ui/field';
import { PageState } from '@/ui/page-state';
import { Queue } from '@/ui/queue';
import { queueHref, readQueueState, type SearchParams } from '@/ui/queue-state';
import { Alert, Chip } from '@/ui/status';
import {
  approveImportAction,
  cancelImportAction,
  decideRowAction,
  explainDifferenceAction,
  matchColumnsAction,
  startImportAction,
} from './actions';
import { ImportDetail, statusTones } from './detail';

export const metadata: Metadata = { title: labelOf('/staff/membership/imports') };

const path = '/staff/membership/imports';
const actions = {
  match: matchColumnsAction,
  decide: decideRowAction,
  explain: explainDifferenceAction,
  approve: approveImportAction,
  cancel: cancelImportAction,
};
const link = 'text-indigo inline-block py-1 font-semibold underline';

export default async function ImportsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const actor = await requirePermission(...accessTo(path));
  const params = await searchParams;
  const state = readQueueState(params, importFilters.membership);
  const open = importsOpen();

  if (state.item) {
    const list = rowLists.find((name) => name === params.list) ?? '';
    const item = await getImport(getDatabase(), actor, {
      reference: state.item,
      list: list satisfies RowList | '',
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
            Back to all imports
          </Link>
        </p>
        <h1 className="text-title">Import {item?.reference}</h1>
        {item && !item.open && (
          <Alert tone="warning" title="Imports are closed. You can look, but not change." />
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
          <PageState kind="empty" title="This import does not exist" />
        )}
      </>
    );
  }

  const { rows, total } = await listImports(getDatabase(), actor, state);
  return (
    <>
      <p>
        <Link href="/staff/membership" className={link}>
          Back to Membership
        </Link>
      </p>
      <h1 className="text-title">{labelOf(path)}</h1>
      {!open ? (
        <Alert tone="info" title="Imports are closed">
          Files cannot be added at the moment.
        </Alert>
      ) : (
        <Card title="Add a file">
          <div className="mb-5">
            <Alert tone="warning" title="Invented files only for now">
              Do not add real member details until ICF Nigeria authorises the migration.
            </Alert>
          </div>
          <UploadForm
            kind="import_source"
            attach={startImportAction}
            added="Received. Open it below to choose its columns."
          >
            <SelectField label="What the file is" name="source" defaultValue="" required>
              <option value="" disabled>
                Choose
              </option>
              {sourcesFor('membership').map((value) => (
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
              hint="The day the list or report describes, not today."
              name="fileDate"
              type="date"
              required
            />
          </UploadForm>
          <p className="text-muted mt-4">
            Adding a file changes no member record. Someone other than you must approve it.
          </p>
        </Card>
      )}
      <Queue
        path={path}
        title="Imports"
        state={state}
        statuses={importFilters.membership}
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
      {state.page > 1 && rows.length === 0 && (
        <Link href={queueHref(path, state, { page: 1 })} className={link}>
          First page
        </Link>
      )}
    </>
  );
}
