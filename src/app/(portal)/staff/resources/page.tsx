import type { Metadata } from 'next';
import Link from 'next/link';
import { ActionForm } from '@/app/action-form';
import { DownloadButton } from '@/app/files/download-button';
import { UploadForm } from '@/app/files/upload-form';
import { formatDate } from '@/app/format';
import { accessTo, labelOf } from '@/app/routes';
import { listResources, resourcesOpen, type ResourceStatus } from '@/modules/notifications';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { decide, recentlyConfirmed } from '@/platform/permissions/policy';
import { roleNames } from '@/platform/permissions/roles';
import { buttonClass } from '@/ui/button';
import { Card } from '@/ui/card';
import { Field, SelectField, TextAreaField } from '@/ui/field';
import { PageState } from '@/ui/page-state';
import { Chip } from '@/ui/status';
import { link } from '../governance/parts';
import { addResourceAction, decideResourceAction, removeResourceAction } from './actions';

const path = '/staff/resources';
export const metadata: Metadata = { title: labelOf(path) };

const statusNames: Record<ResourceStatus, [string, 'success' | 'warning' | 'neutral']> = {
  waiting: ['Waiting for approval', 'warning'],
  published: ['Open to members', 'success'],
  returned: ['Not approved', 'neutral'],
  withdrawn: ['Withdrawn', 'neutral'],
  removed: ['Removed', 'neutral'],
};

export default async function ResourcesPage() {
  const actor = await requirePermission(...accessTo(path));
  if (!resourcesOpen())
    return (
      <>
        <h1 className="text-title">{labelOf(path)}</h1>
        <PageState kind="notOpen" title="Resources for members are not open yet">
          They open once ICF Nigeria has chosen which ones belong here, and who looks after them
          (D23).
        </PageState>
      </>
    );
  const rows = await listResources(getDatabase(), actor);
  const ready = recentlyConfirmed(actor);
  const mayAdd = decide(actor, 'resource:draft') === 'allowed';
  return (
    <>
      <h1 className="text-title">{labelOf(path)}</h1>
      <p className="max-w-prose">
        Documents and web pages for members whose membership is current. Somebody other than the
        person who added one approves it first.
      </p>
      {!ready && rows.some((row) => row.canDecide) && (
        <PageState
          kind="pending"
          title="Confirm it is you to decide"
          action={
            <Link href={`/account/confirm?next=${path}`} className={buttonClass()}>
              Confirm
            </Link>
          }
        >
          You can read this page now.
        </PageState>
      )}
      <Card title="Resources">
        {rows.length === 0 && <p>Nothing has been added yet. Members see no link until then.</p>}
        <ul className="divide-line divide-y">
          {rows.map((row) => (
            <li key={row.id} className="grid gap-3 py-4 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-ink font-semibold wrap-anywhere">{row.title}</p>
                  <p className="wrap-anywhere">{row.description}</p>
                  <p className="text-muted text-sm wrap-anywhere">
                    Added by {row.addedByName}, {formatDate(row.createdAt)}: {row.askedReason}
                  </p>
                  {row.office && (
                    <p className="text-muted text-sm wrap-anywhere">
                      Answered by the {roleNames[row.office]}: {row.answer}
                    </p>
                  )}
                  {row.removedAt && (
                    <p className="text-muted text-sm wrap-anywhere">
                      Removed {formatDate(row.removedAt)}: {row.removeReason}
                    </p>
                  )}
                </div>
                <Chip tone={statusNames[row.status][1]}>{statusNames[row.status][0]}</Chip>
              </div>
              {row.url ? (
                <a href={row.url} target="_blank" rel="noopener noreferrer" className={link}>
                  <span className="wrap-anywhere">{row.url}</span> (opens another website)
                </a>
              ) : row.fileStatus === 'clean' ? (
                <DownloadButton fileId={row.fileId!} name={row.title} />
              ) : (
                <p>
                  {row.fileStatus === 'pending'
                    ? 'The document is being checked.'
                    : 'The document did not pass its safety check.'}
                </p>
              )}
              {row.canDecide && ready && (
                <ActionForm
                  action={decideResourceAction}
                  submit="Record decision"
                  about={`on ${row.title}`}
                >
                  <input type="hidden" name="resource" value={row.id} />
                  <SelectField
                    id={`decision-${row.id}`}
                    label="Decision"
                    name="decision"
                    defaultValue=""
                    required
                  >
                    <option value="" disabled>
                      Choose
                    </option>
                    <option value="approved">Approve. Members can open it at once</option>
                    <option value="returned">Return without approving</option>
                  </SelectField>
                  <Why id={`reason-${row.id}`} />
                </ActionForm>
              )}
              {row.canRemove && (
                <details>
                  <summary className="text-indigo cursor-pointer py-1 underline">
                    {row.status === 'waiting' ? 'Withdraw it' : 'Take it away from members'}
                    <span className="sr-only">: {row.title}</span>
                  </summary>
                  <ActionForm
                    action={removeResourceAction}
                    submit={row.status === 'waiting' ? 'Withdraw' : 'Remove'}
                    about={row.title}
                    variant="danger"
                  >
                    <input type="hidden" name="resource" value={row.id} />
                    <Why id={`remove-${row.id}`} />
                  </ActionForm>
                </details>
              )}
            </li>
          ))}
        </ul>
      </Card>
      {mayAdd && (
        <Card title="Add a resource">
          <UploadForm
            kind="member_resource"
            attach={addResourceAction}
            added="Sent for approval."
            submit="Send for approval"
            optional
          >
            <Field
              label="Title"
              name="title"
              minLength={3}
              maxLength={120}
              autoComplete="off"
              required
            />
            <TextAreaField
              label="What it is for"
              hint="Members read this under the title."
              name="description"
              minLength={5}
              maxLength={500}
              rows={2}
              required
            />
            <Field
              label="Web address"
              hint="Only if you add no document. It starts with https://"
              name="url"
              type="url"
              maxLength={500}
              autoComplete="off"
            />
            <Why id="add-reason" label="Why members need it, and who allowed its use" />
          </UploadForm>
        </Card>
      )}
    </>
  );
}

const Why = ({ id, label = 'Reason' }: { id: string; label?: string }) => (
  <TextAreaField
    id={id}
    label={label}
    name="reason"
    minLength={5}
    maxLength={500}
    rows={2}
    required
  />
);
