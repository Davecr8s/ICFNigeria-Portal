import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AccountActions } from '@/app/account/account-actions';
import { DownloadButton } from '@/app/files/download-button';
import { UploadForm } from '@/app/files/upload-form';
import { formatTime } from '@/app/format';
import { PageShell } from '@/app/page-shell';
import { requireActor } from '@/platform/auth/access';
import { isDeployed } from '@/platform/auth/test-identity';
import { getEnv } from '@/platform/config/env';
import { getDatabase } from '@/platform/database/client';
import { refusals, type Refusal } from '@/platform/files/kinds';
import { listOwnUploads, uploadKinds } from '@/platform/files/upload';
import { buttonClass } from '@/ui/button';
import { Card } from '@/ui/card';
import { Chip } from '@/ui/status';

export const metadata: Metadata = { title: 'Sample files' };

const chips = {
  pending: ['warning', 'Being checked'],
  clean: ['success', 'Ready'],
  rejected: ['danger', 'Not accepted'],
} as const;

/** For development and testing only. Real upload forms arrive with their own features. */
export default async function SampleFilesPage() {
  const actor = await requireActor();
  if (isDeployed(getEnv().APP_ENV)) notFound();
  const kinds = uploadKinds(actor);
  const files = await listOwnUploads(getDatabase(), actor);
  return (
    <PageShell actions={<AccountActions />}>
      <div className="gap-stack mx-auto grid max-w-3xl">
        <h1 className="text-title">Sample files</h1>
        <p>Use invented files only. This page does not exist on a real server.</p>
        {kinds.length === 0 && <p>Your role cannot add files.</p>}
        {kinds.map((kind) => (
          <Card key={kind} title="Add a file">
            <UploadForm kind={kind} />
          </Card>
        ))}
        <Card title="Files you added">
          {files.length === 0 ? (
            <p>You have not added a file.</p>
          ) : (
            <ul className="divide-line divide-y">
              {files.map((file) => {
                const [tone, label] = chips[file.status];
                return (
                  <li
                    key={file.id}
                    className="flex flex-wrap items-start justify-between gap-3 py-4"
                  >
                    <div className="grid min-w-0 gap-1">
                      <p className="text-ink font-semibold wrap-anywhere">{file.name}</p>
                      {file.refusal && <p>{refusals[file.refusal as Refusal]}</p>}
                      <p className="text-muted text-sm">{formatTime(file.createdAt)}</p>
                      <div>
                        <Chip tone={tone}>{label}</Chip>
                      </div>
                    </div>
                    {file.status === 'clean' && (
                      <DownloadButton fileId={file.id} name={file.name} />
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {files.some((file) => file.status === 'pending') && (
            <Link href="/style-guide/files" className={buttonClass('secondary')}>
              Check again
            </Link>
          )}
        </Card>
      </div>
    </PageShell>
  );
}
