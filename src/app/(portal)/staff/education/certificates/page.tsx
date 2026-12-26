import type { Metadata } from 'next';
import Link from 'next/link';
import { ActionForm } from '@/app/action-form';
import {
  certificateErrors,
  changeNames,
  eventProblems,
  requestNames,
  requestTones,
} from '@/app/event-words';
import { DownloadButton } from '@/app/files/download-button';
import { formatDate, formatTime } from '@/app/format';
import { accessTo, labelOf } from '@/app/routes';
import {
  canRetry,
  certificatesOpen,
  getCertificate,
  certificatePageSize,
  countCertificates,
  listCertificates,
  listDesigns,
  type CertificateRow,
} from '@/modules/education';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { Card } from '@/ui/card';
import { Field, SelectField } from '@/ui/field';
import { PageState } from '@/ui/page-state';
import { Pages } from '@/ui/pages';
import { readQueueState, type SearchParams } from '@/ui/queue-state';
import { Alert, Chip } from '@/ui/status';
import { Table } from '@/ui/table';
import { Fact } from '../../membership/members/request-card';
import {
  askCertificateChangeAction,
  retryCertificateAction,
  withdrawCertificateChangeAction,
} from '../events/actions';
import { CertificatesClosed, Reason } from '../events/parts';

const path = '/staff/education/certificates';
export const metadata: Metadata = { title: labelOf(path) };
const link = 'text-indigo inline-block py-1 font-semibold underline underline-offset-4';

export default async function CertificatesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const actor = await requirePermission(...accessTo(path));
  const { event, certificate: chosen, page: wantedPage } = await searchParams;
  const db = getDatabase();
  const one = await getCertificate(db, actor, chosen);
  if (one)
    return <One one={one} designs={certificatesOpen() ? await listDesigns(db, actor) : []} />;
  const about = typeof event === 'string' ? event : undefined;
  const { page } = readQueueState({ page: wantedPage }, []);
  const { total, failed } = await countCertificates(db, actor, about);
  const rows = await listCertificates(db, actor, about, page);
  return (
    <>
      <p>
        <Link href={event ? path : '/staff/education'} className={link}>
          {event ? 'All certificates' : 'Back to Education'}
        </Link>
      </p>
      <h1 className="text-title">{labelOf(path)}</h1>
      <p className="max-w-prose">
        Certificates are made when a list of people who qualify is approved. Each person has one
        that is valid. A corrected or withdrawn one stays here.
      </p>
      <CertificatesClosed />
      {failed > 0 && (
        <Alert tone="danger" title={`Could not be made: ${failed}`}>
          They come first in the list. Open one to see why.
        </Alert>
      )}
      {total === 0 ? (
        <PageState kind="empty" title="No certificates yet" />
      ) : (
        <Table
          caption={`Certificates: ${total}`}
          rows={rows}
          rowKey={(row) => row.id}
          empty="None"
          columns={[
            { header: 'Name', cell: (row) => row.name },
            {
              header: 'Number',
              cell: (row) => (
                <Link
                  href={`${path}?certificate=${row.id}`}
                  className={`${link} whitespace-nowrap`}
                >
                  {row.number}
                </Link>
              ),
            },
            { header: 'Event', cell: (row) => row.eventTitle },
            { header: 'Issued', cell: (row) => formatDate(row.issuedAt) },
            { header: 'Status', cell: (row) => <State row={row} /> },
          ]}
        />
      )}
      <Pages
        label="Pages of certificates"
        page={page}
        pages={Math.ceil(total / certificatePageSize)}
        href={(to) =>
          `${path}?${new URLSearchParams({ ...(about && { event: about }), page: String(to) })}`
        }
      />
    </>
  );
}

function State({ row }: { row: CertificateRow }) {
  if (row.revokedAt)
    return row.replacedBy ? (
      <Chip tone="neutral">Replaced</Chip>
    ) : (
      <Chip tone="danger">Withdrawn</Chip>
    );
  if (row.status === 'failed') return <Chip tone="danger">Could not be made</Chip>;
  return row.status === 'ready' ? (
    <Chip tone="success">Valid</Chip>
  ) : (
    <Chip tone="info">Being made</Chip>
  );
}

type Detail = NonNullable<Awaited<ReturnType<typeof getCertificate>>>;

function One({ one, designs }: { one: Detail; designs: Awaited<ReturnType<typeof listDesigns>> }) {
  const hidden = <input type="hidden" name="certificate" value={one.id} />;
  return (
    <>
      <p>
        <Link href={`${path}?event=${one.eventId}`} className={link}>
          Certificates of this event
        </Link>
      </p>
      <h1 className="text-title wrap-anywhere">Certificate {one.number}</h1>
      <CertificatesClosed />
      <Card title={one.name} status={<State row={one} />}>
        <div className="grid gap-5">
          <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
            <Fact label="Event">{one.eventTitle}</Fact>
            <Fact label="Day of the event">{formatDate(one.startsAt)}</Fact>
            <Fact label="Issued">{formatDate(one.issuedAt)}</Fact>
            <Fact label="Minutes printed">{one.minutes ?? 'No'}</Fact>
            <Fact label="Credit printed" wide>
              {one.creditType ? `${one.creditType}: ${one.creditWording}` : 'No'}
            </Fact>
            {one.revokeReason && (
              <Fact label="Why it is no longer valid" wide>
                {one.revokeReason}
              </Fact>
            )}
          </dl>
          {one.fileId && <DownloadButton fileId={one.fileId} name={`certificate ${one.number}`} />}
          {one.status === 'failed' && !one.revokedAt && (
            <Alert tone="danger" title="This certificate could not be made">
              {certificateErrors[one.error ?? ''] ?? certificateErrors.not_made}
            </Alert>
          )}
          {canRetry(one) && certificatesOpen() && (
            <ActionForm action={retryCertificateAction} submit="Try again" variant="secondary">
              {hidden}
            </ActionForm>
          )}
        </div>
      </Card>
      {one.versions.length > 1 && (
        <Table
          caption="Every certificate of this person for this event"
          rows={one.versions}
          rowKey={(row) => row.id}
          empty="None"
          columns={[
            {
              header: 'Number',
              cell: (row) =>
                row.id === one.id ? (
                  `${row.number} (this one)`
                ) : (
                  <Link href={`${path}?certificate=${row.id}`} className={link}>
                    {row.number}
                  </Link>
                ),
            },
            { header: 'Name', cell: (row) => row.name },
            { header: 'Issued', cell: (row) => formatDate(row.issuedAt) },
            {
              header: 'Status',
              cell: (row) => (
                <div className="grid justify-items-start gap-1">
                  <State row={row} />
                  {row.replacedBy && <span>Replaced by {row.replacedBy}</span>}
                  {row.replaces && <span>Replaces {row.replaces}</span>}
                </div>
              ),
            },
          ]}
        />
      )}
      {one.changes.length > 0 && (
        <Table
          caption="Corrections and withdrawals"
          rows={one.changes}
          rowKey={(row) => row.id}
          empty="None"
          columns={[
            { header: 'For', cell: (row) => row.number },
            {
              header: 'What',
              cell: (row) => <span className="whitespace-nowrap">{changeNames[row.kind]}</span>,
            },
            { header: 'Asked', cell: (row) => `${row.by}, ${formatTime(row.at)}: ${row.reason}` },
            {
              header: 'Status',
              cell: (row) => (
                <div className="grid justify-items-start gap-2">
                  <Chip tone={requestTones[row.state]}>{requestNames[row.state]}</Chip>
                  {row.answer && <span>{row.answer}</span>}
                  {row.state === 'waiting' && (
                    <ActionForm
                      action={withdrawCertificateChangeAction}
                      submit="Take it back"
                      variant="secondary"
                    >
                      <input type="hidden" name="change" value={row.id} />
                    </ActionForm>
                  )}
                </div>
              ),
            },
          ]}
        />
      )}
      {certificatesOpen() &&
        !one.revokedAt &&
        !one.open &&
        (one.isOwn ? (
          <p>{eventProblems.own_certificate}</p>
        ) : (
          <>
            <Card title="Ask for a correction">
              <ActionForm action={askCertificateChangeAction} submit="Send the correction">
                {hidden}
                <input type="hidden" name="kind" value="correct" />
                <p>
                  After approval this certificate ends, and a new one with a new number takes its
                  place.
                </p>
                <Field
                  label="Name to print"
                  name="name"
                  minLength={2}
                  maxLength={200}
                  defaultValue={one.name}
                  autoComplete="off"
                  required
                />
                <SelectField
                  label="Design"
                  name="design"
                  defaultValue={one.templateId ?? ''}
                  required
                >
                  {!designs.some((design) => design.id === one.templateId) && (
                    <option value={one.templateId ?? ''}>The same as now</option>
                  )}
                  {designs.map((design) => (
                    <option key={design.id} value={design.id}>
                      {design.name}, version {design.version}
                    </option>
                  ))}
                </SelectField>
                <Reason hint="What is wrong, and how you know." />
              </ActionForm>
            </Card>
            <Card title="Ask for a withdrawal">
              <ActionForm
                action={askCertificateChangeAction}
                submit="Send the withdrawal"
                variant="secondary"
              >
                {hidden}
                <input type="hidden" name="kind" value="withdraw" />
                <p>After approval this certificate ends, and nothing takes its place.</p>
                <Reason label="Why it must end" />
              </ActionForm>
            </Card>
          </>
        ))}
    </>
  );
}
