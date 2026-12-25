import type { Metadata } from 'next';
import { ActionForm } from '@/app/action-form';
import { formatTime } from '@/app/format';
import { accessTo, labelOf } from '@/app/routes';
import { getJobOverview } from '@/modules/notifications';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import type { QueueName } from '@/platform/jobs/queues';
import { Card } from '@/ui/card';
import { TextAreaField } from '@/ui/field';
import { Alert } from '@/ui/status';
import { Table } from '@/ui/table';
import { retryJobAction } from './actions';

export const metadata: Metadata = { title: labelOf('/staff/jobs') };

const jobNames: Record<QueueName, string> = {
  'message.send': 'Send a message',
  'file.check': 'Check a file',
  'file.erase': 'Erase a file',
  'import.run': 'Check an import',
  'payment.notice': 'Check a payment notice',
  'zoom.sync': 'Bring Zoom up to date',
  'membership.update': 'Update a membership after a payment',
  'document.create': 'Create a document (not open yet)',
  'email.send': 'Email from the previous version',
};
const reasons: Record<string, string> = {
  not_sent: 'The email service did not accept it.',
  not_configured: 'The service it needs is not connected.',
  being_sent: 'Another attempt was still running.',
  provider_silent: 'The payment provider did not answer.',
  not_final: 'The payment provider has not decided yet.',
  file_missing: 'The stored file could not be found.',
  file_changed: 'The stored file is not the one that was added.',
};
const slowMinutes = 10;

export default async function JobsPage() {
  const actor = await requirePermission(...accessTo('/staff/jobs'));
  const { queues, failed, held } = await getJobOverview(getDatabase(), actor);
  const slow = queues.some((queue) => queue.oldestMinutes >= slowMinutes);
  return (
    <>
      <h1 className="text-title">{labelOf('/staff/jobs')}</h1>
      <p className="max-w-prose">
        Work the portal does by itself, such as sending email. This page never shows who a job is
        about or what it contains.
      </p>
      {slow && (
        <Alert tone="danger" title="Jobs are not being picked up">
          Something has waited more than {slowMinutes} minutes. Check that the background worker is
          running.
        </Alert>
      )}
      {held > 0 && (
        <Alert tone="warning" title={`${held} waiting for an email service`}>
          No email service is connected. Nothing is lost: these go out once one is.
        </Alert>
      )}
      <Table
        caption="Now"
        rows={queues}
        rowKey={(row) => row.name}
        empty="Nothing here."
        columns={[
          { header: 'Job', cell: (row) => jobNames[row.name] },
          { header: 'Waiting', cell: (row) => row.waiting },
          { header: 'Running', cell: (row) => row.running },
          { header: 'Trying again later', cell: (row) => row.delayed },
        ]}
      />
      <Card title="Failed">
        {failed.length === 0 ? (
          <p>Nothing has failed.</p>
        ) : (
          <ul className="divide-line divide-y">
            {failed.map((job) => (
              <li key={job.id} className="grid gap-3 py-4 first:pt-0 last:pb-0">
                <div>
                  <p className="text-ink font-semibold">{jobNames[job.queue]}</p>
                  <p>{reasons[job.code] ?? 'Something unexpected went wrong.'}</p>
                  <p className="text-muted text-sm">
                    Gave up {formatTime(job.failedAt)}. Reference {job.id.slice(0, 8)}
                  </p>
                </div>
                {job.canRetry ? (
                  <ActionForm action={retryJobAction} submit="Try again" variant="secondary">
                    <input type="hidden" name="jobId" value={job.id} />
                    <TextAreaField
                      id={`reason-${job.id}`}
                      label="Reason"
                      hint="For example, what was fixed."
                      name="reason"
                      rows={2}
                      minLength={5}
                      maxLength={500}
                      required
                    />
                  </ActionForm>
                ) : (
                  <p className="text-muted">This cannot be tried again. Ask for a new email.</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
