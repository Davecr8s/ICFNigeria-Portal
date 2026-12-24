import { ActionForm } from '@/app/action-form';
import { DownloadButton } from '@/app/files/download-button';
import { documentKinds, type getOwnApplication } from '@/modules/membership';
import { refusals } from '@/platform/files/kinds';
import { Chip } from '@/ui/status';
import { removeDocumentAction } from './actions';

export type Documents = NonNullable<Awaited<ReturnType<typeof getOwnApplication>>>['documents'];

export function DocumentList({
  documents,
  editable,
}: {
  documents: Documents;
  editable?: boolean;
}) {
  if (!documents.length) return <p>No documents added.</p>;
  return (
    <ul className="divide-line divide-y">
      {documents.map((file) => (
        <li key={file.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
          <div className="grid min-w-0 justify-items-start gap-1">
            <p className="text-ink font-semibold wrap-anywhere">{file.name}</p>
            <p className="text-muted text-sm">
              {documentKinds[file.kind as keyof typeof documentKinds] ?? 'Document'}
            </p>
            {file.status === 'pending' && <Chip tone="info">Being checked</Chip>}
            {file.status === 'clean' && <Chip tone="success">Checked</Chip>}
            {file.status === 'rejected' && (
              <>
                <Chip tone="danger">Not accepted</Chip>
                <p>{refusals[file.refusal as keyof typeof refusals] ?? refusals.unsafe}</p>
              </>
            )}
          </div>
          <div className="flex flex-wrap items-end gap-3">
            {file.status === 'clean' && <DownloadButton fileId={file.id} name={file.name} />}
            {editable && !file.removedAt && !file.sent && (
              <ActionForm
                action={removeDocumentAction}
                submit="Remove"
                about={file.name}
                variant="secondary"
              >
                <input type="hidden" name="file" value={file.id} />
              </ActionForm>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
