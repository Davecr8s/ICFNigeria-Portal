import type { Metadata } from 'next';
import Link from 'next/link';
import { ActionForm } from '@/app/action-form';
import { requestNames, requestTones } from '@/app/event-words';
import { UploadForm } from '@/app/files/upload-form';
import { formatDate, formatTime } from '@/app/format';
import { accessTo, labelOf } from '@/app/routes';
import { certificatesOpen, listAllDesigns, listOwnFiles } from '@/modules/education';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { Card } from '@/ui/card';
import { Field, SelectField, TextAreaField } from '@/ui/field';
import { Chip } from '@/ui/status';
import { Table } from '@/ui/table';
import { proposeDesignAction, withdrawDesignAction } from '../events/actions';
import { CertificatesClosed, Reason, Sample } from '../events/parts';

const path = '/staff/education/designs';
export const metadata: Metadata = { title: labelOf(path) };

export default async function DesignsPage() {
  const actor = await requirePermission(...accessTo(path));
  const db = getDatabase();
  const designs = await listAllDesigns(db, actor);
  return (
    <>
      <p>
        <Link
          href="/staff/education"
          className="text-indigo inline-block py-1 font-semibold underline underline-offset-4"
        >
          Back to Education
        </Link>
      </p>
      <h1 className="text-title">{labelOf(path)}</h1>
      <p className="max-w-prose">
        A design holds the words and the signature of a certificate. The approved ICF Nigeria logo
        is always on it. A design counts only after approval, and never changes. A new version does
        not touch certificates that were made with an earlier one.
      </p>
      <CertificatesClosed />
      <Table
        caption="Designs"
        rows={designs}
        rowKey={(row) => row.id}
        empty="None yet"
        columns={[
          {
            header: 'Design',
            cell: (row) => (
              <div className="grid justify-items-start gap-1">
                <span>
                  {row.name}, version {row.version}
                </span>
                <Sample of="design" id={row.id} name={`${row.name}, version ${row.version}`} />
              </div>
            ),
          },
          {
            header: 'Words',
            cell: (row) => `${row.title}. ${row.lead} (name) ${row.statement} (event)`,
          },
          {
            header: 'Signed by',
            cell: (row) =>
              row.signatoryName
                ? `${row.signatoryName}, ${row.signatoryRole}${row.hasSignature ? '' : ' (no signature picture)'}`
                : 'Nobody',
          },
          { header: 'Minutes', cell: (row) => (row.showMinutes ? 'Shown' : 'Not shown') },
          { header: 'Asked by', cell: (row) => `${row.by}, ${formatDate(row.at)}` },
          {
            header: 'Status',
            cell: (row) => (
              <div className="grid justify-items-start gap-2">
                <Chip tone={requestTones[row.state]}>{requestNames[row.state]}</Chip>
                {row.state === 'waiting' && (
                  <ActionForm
                    action={withdrawDesignAction}
                    submit="Withdraw"
                    about={row.name}
                    variant="secondary"
                  >
                    <input type="hidden" name="design" value={row.id} />
                  </ActionForm>
                )}
              </div>
            ),
          },
        ]}
      />
      {certificatesOpen() && (
        <NewDesign files={await listOwnFiles(db, actor, 'certificate_signature')} />
      )}
    </>
  );
}

function NewDesign({ files }: { files: Awaited<ReturnType<typeof listOwnFiles>> }) {
  const usable = files.filter((file) => file.status === 'clean');
  const checking = files.filter((file) => file.status === 'pending').length;
  return (
    <>
      <Card title="Signature picture">
        <div className="grid gap-5">
          <p className="max-w-prose">
            Add one only if the person has agreed in writing that certificates may carry it.
          </p>
          <UploadForm kind="certificate_signature" submit="Send the picture" />
          <p>
            Checked and ready: {usable.length}.{' '}
            {checking > 0 && `Still being checked: ${checking}.`}
          </p>
        </div>
      </Card>
      <Card title="Ask for a design">
        <ActionForm action={proposeDesignAction} submit="Send for approval">
          <p>
            Use the words that ICF Nigeria decided (D11). The same name makes the next version. Do
            not mention CCE or credit.
          </p>
          <Field
            label="Name of the design"
            name="name"
            minLength={3}
            maxLength={100}
            autoComplete="off"
            required
          />
          <Field
            label="Title"
            hint="Such as: Certificate of attendance."
            name="title"
            minLength={3}
            maxLength={60}
            autoComplete="off"
            required
          />
          <TextAreaField
            label="Words before the person's name"
            hint="Such as: This is to certify that"
            name="lead"
            minLength={3}
            maxLength={160}
            rows={2}
            required
          />
          <TextAreaField
            label="Words between the name and the event"
            hint="Such as: attended the event"
            name="statement"
            minLength={3}
            maxLength={200}
            rows={2}
            required
          />
          <Field
            label="Name of the person who signs, if anyone"
            name="signatoryName"
            maxLength={80}
            autoComplete="off"
          />
          <Field
            label="Their role"
            hint="Needed if you name someone."
            name="signatoryRole"
            maxLength={80}
            autoComplete="off"
          />
          <SelectField label="Signature picture" name="signature" defaultValue="">
            <option value="">None</option>
            {usable.map((file) => (
              <option key={file.id} value={file.id}>
                {file.name}, added {formatTime(file.at)}
              </option>
            ))}
          </SelectField>
          <SelectField label="Minutes attended" name="minutes" defaultValue="hide" required>
            <option value="hide">Leave them out</option>
            <option value="show">Print them</option>
          </SelectField>
          <Reason hint="Who decided it, and when." />
        </ActionForm>
      </Card>
    </>
  );
}
