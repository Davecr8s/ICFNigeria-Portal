import type { Metadata } from 'next';
import Link from 'next/link';
import { ActionForm } from '@/app/action-form';
import { DownloadButton } from '@/app/files/download-button';
import { UploadForm } from '@/app/files/upload-form';
import { formatDate, formatTime } from '@/app/format';
import { accessTo, labelOf } from '@/app/routes';
import {
  getHandover,
  getHandoverChoices,
  handoversOpen,
  listHandovers,
  type CaseKind,
  type HandoverStatus,
  type HandoverView,
} from '@/modules/governance';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { mostShown } from '@/platform/limits';
import { recentlyConfirmed } from '@/platform/permissions/policy';
import { roleNames } from '@/platform/permissions/roles';
import { buttonClass } from '@/ui/button';
import { Card } from '@/ui/card';
import { Field, SelectField, TextAreaField } from '@/ui/field';
import { PageState } from '@/ui/page-state';
import { Alert, Chip } from '@/ui/status';
import { Table } from '@/ui/table';
import { link } from '../governance/parts';
import { Fact } from '../membership/members/request-card';
import {
  decideHandoverAction,
  requestHandoverAction,
  requestRecoveryAction,
  stopHandoverAction,
} from './actions';

const path = '/staff/handovers';
export const metadata: Metadata = { title: labelOf(path) };

const statusNames: Record<HandoverStatus, [string, 'success' | 'warning' | 'neutral']> = {
  waiting: ['Waiting for approval', 'warning'],
  scheduled: ['Approved, waiting for its day', 'warning'],
  done: ['Done', 'success'],
  returned: ['Not approved', 'neutral'],
  withdrawn: ['Withdrawn', 'neutral'],
  cancelled: ['Cancelled', 'neutral'],
};
const caseNames: Record<CaseKind, [string, string]> = {
  application: ['application', 'applications'],
  privacy_request: ['privacy request', 'privacy requests'],
  bank_transfer: ['bank transfer', 'bank transfers'],
  decision: ['decision to carry out', 'decisions to carry out'],
};
const Status = ({ status }: { status: HandoverStatus }) => {
  const [words, tone] = statusNames[status];
  return <Chip tone={tone}>{words}</Chip>;
};

export default async function HandoversPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requirePermission(...accessTo(path));
  if (!handoversOpen())
    return (
      <>
        <h1 className="text-title">{labelOf(path)}</h1>
        <PageState kind="notOpen" title="Handovers are not open yet">
          They open once ICF Nigeria has decided who agrees to them (D15).
        </PageState>
      </>
    );
  const wanted = (await searchParams)?.handover;
  const db = getDatabase();
  const ready = recentlyConfirmed(actor);
  if (wanted) {
    const view = await getHandover(db, actor, wanted);
    return <OneHandover view={view} ready={ready} />;
  }
  const rows = await listHandovers(db, actor);
  const choices = await getHandoverChoices(db, actor);
  return (
    <>
      <h1 className="text-title">{labelOf(path)}</h1>
      <p className="max-w-prose">
        A role passes from one person to the next in one step. Two of the President, the Membership
        Director and the Secretary agree first. To remove access at once, use Staff access.
      </p>
      <Table
        caption="All handovers"
        columns={[
          {
            header: 'Role',
            cell: (row) => (
              <Link href={`${path}?handover=${row.id}`} className={link}>
                {roleNames[row.role]}
                <span className="sr-only">
                  , {row.outgoing ?? 'empty office'} to {row.incoming}
                </span>
              </Link>
            ),
          },
          { header: 'Leaves', cell: (row) => row.outgoing ?? 'Nobody, the office is empty' },
          { header: 'Comes in', cell: (row) => row.incoming },
          {
            header: 'From',
            cell: (row) =>
              row.appliedAt || row.effectiveAt
                ? formatDate((row.appliedAt ?? row.effectiveAt)!)
                : 'On approval',
          },
          { header: 'Status', cell: (row) => <Status status={row.status} /> },
        ]}
        rows={rows}
        rowKey={(row) => row.id}
        limit={mostShown}
        empty="No handovers yet."
      />
      {choices && !ready && <Confirm next={path} />}
      {choices && ready && (
        <>
          <Card title="Ask for a handover">
            <UploadForm
              kind="handover_evidence"
              attach={requestHandoverAction}
              added="Sent for approval."
              submit="Send for approval"
              optional
            >
              <SelectField
                label="Who leaves, and which role"
                name="assignment"
                defaultValue=""
                required
              >
                <option value="" disabled>
                  Choose
                </option>
                {choices.people.map((person) => (
                  <option key={person.assignment} value={person.assignment}>
                    {person.name}: {roleNames[person.role]}
                  </option>
                ))}
              </SelectField>
              <NewPerson />
              <Field
                label="First day of the new person"
                hint="The old role ends as this day starts. Leave empty for as soon as it is approved."
                name="startsOn"
                type="date"
              />
              <Why />
            </UploadForm>
          </Card>
          {choices.vacant.length > 0 && (
            <Card title="Fill an empty office">
              <p className="mb-4 max-w-prose">
                Only for an office that nobody can fill in the usual way. The Board must have
                decided it first.
              </p>
              <UploadForm
                kind="handover_evidence"
                attach={requestRecoveryAction}
                added="Sent for approval."
                submit="Send for approval"
                optional
              >
                <SelectField label="Office" name="role" defaultValue="" required>
                  <option value="" disabled>
                    Choose
                  </option>
                  {choices.vacant.map((role) => (
                    <option key={role} value={role}>
                      {roleNames[role]}
                    </option>
                  ))}
                </SelectField>
                <NewPerson />
                <Why />
              </UploadForm>
            </Card>
          )}
        </>
      )}
    </>
  );
}

const NewPerson = () => (
  <>
    <Field label="Name of the new person" name="name" autoComplete="off" maxLength={120} required />
    <Field
      label="Email of the new person"
      hint="Their own address. If they already have an account, use the address of that account."
      name="email"
      type="email"
      autoComplete="off"
      required
    />
  </>
);
const Why = () => (
  <>
    <Field
      label="Where the approval is written down"
      hint="Such as the number and date of the Board minutes."
      name="evidence"
      minLength={3}
      maxLength={200}
      autoComplete="off"
      required
    />
    <TextAreaField label="Reason" name="reason" minLength={5} maxLength={500} rows={2} required />
  </>
);
const Confirm = ({ next }: { next: string }) => (
  <PageState
    kind="pending"
    title="Confirm it is you to make changes"
    action={
      <Link href={`/account/confirm?next=${encodeURIComponent(next)}`} className={buttonClass()}>
        Confirm
      </Link>
    }
  >
    You can read this page now.
  </PageState>
);

function OneHandover({ view, ready }: { view: HandoverView | null; ready: boolean }) {
  const back = (
    <Link href={path} className={link}>
      All handovers
    </Link>
  );
  if (!view)
    return (
      <>
        <h1 className="text-title">{labelOf(path)}</h1>
        <PageState kind="empty" title="There is no such handover" action={back} />
      </>
    );
  const here = `${path}?handover=${view.id}`;
  const open = view.status === 'waiting' || view.status === 'scheduled';
  return (
    <>
      {back}
      <h1 className="text-title">Handover: {roleNames[view.role]}</h1>
      {view.overdue && (
        <Alert tone="danger" title="This should have happened by now">
          The background worker has not done it, or nobody would be left who could authorise access.
          Until then the old role still works. If it must end now, remove it in Staff access.
        </Alert>
      )}
      <Card title="What was asked" status={<Status status={view.status} />}>
        <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
          <Fact label="Leaves">{view.outgoing ?? 'Nobody, the office is empty'}</Fact>
          <Fact label="Comes in">
            {view.incoming}, {view.email}
          </Fact>
          <Fact label="From">
            {view.appliedAt
              ? formatTime(view.appliedAt)
              : view.effectiveAt
                ? formatDate(view.effectiveAt)
                : 'As soon as it is approved'}
          </Fact>
          <Fact label="Approval written down in">{view.evidence}</Fact>
          {view.fileId && (
            <Fact label="Proof">
              {view.fileStatus === 'clean' ? (
                <DownloadButton fileId={view.fileId} name="the proof of the approval" />
              ) : view.fileStatus === 'pending' ? (
                'Being checked'
              ) : (
                'Did not pass the safety check'
              )}
            </Fact>
          )}
          <Fact label="Asked by">
            {view.askedBy} as {roleNames[view.requestedAs]}, {formatTime(view.createdAt)}:{' '}
            {view.reason}
          </Fact>
          {view.decidedBy && (
            <Fact label="Decided by">
              {view.decidedBy} as {roleNames[view.decidedAs!]}, {formatTime(view.decidedAt!)}:{' '}
              {view.decisionReason}
            </Fact>
          )}
          {view.cancelledAt && (
            <Fact label="Cancelled">
              {formatTime(view.cancelledAt)}: {view.cancelReason}
            </Fact>
          )}
          {view.keeps.length > 0 && (
            <Fact label={`Other roles of ${view.outgoing}`}>
              {view.keeps.map((role) => roleNames[role]).join(', ')}
            </Fact>
          )}
        </dl>
      </Card>

      <Card title="Is the new person ready?">
        <ul className="grid gap-3">
          <li className="flex flex-wrap items-center gap-3">
            Own password
            <Chip tone={view.hasPassword ? 'success' : 'warning'}>
              {view.hasPassword ? 'Chosen' : 'Not chosen yet'}
            </Chip>
          </li>
          <li className="flex flex-wrap items-center gap-3">
            Two-step verification
            <Chip tone={view.twoStep ? 'success' : 'warning'}>
              {view.twoStep ? 'On' : 'Not set up yet'}
            </Chip>
          </li>
        </ul>
        <p className="mt-4 max-w-prose">
          They get a link by email once this is approved. The role works only with both. Nobody may
          pass on a password.
        </p>
      </Card>

      {view.outgoing && (open || view.status === 'done') && <Cases view={view} open={open} />}

      {view.status === 'waiting' && !view.canDecide && (
        <p className="text-muted">
          Waiting for{' '}
          {view.decider === 'super_admin'
            ? 'the super admin, because neither of the other two offices is free'
            : 'one of the other two offices'}
          .
        </p>
      )}
      {(view.canDecide || view.canStop) && !ready && <Confirm next={here} />}
      {view.canDecide && ready && (
        <Card title="Decide">
          <ActionForm action={decideHandoverAction} submit="Record decision">
            <input type="hidden" name="handover" value={view.id} />
            <SelectField label="Decision" name="decision" defaultValue="" required>
              <option value="" disabled>
                Choose
              </option>
              <option value="approved">Approve</option>
              <option value="returned">Return without approving</option>
            </SelectField>
            <TextAreaField
              label="Reason"
              name="reason"
              minLength={5}
              maxLength={500}
              rows={2}
              required
            />
          </ActionForm>
        </Card>
      )}
      {view.canStop && ready && (
        <Card title={view.status === 'waiting' ? 'Withdraw this request' : 'Cancel this handover'}>
          <ActionForm
            action={stopHandoverAction}
            submit={view.status === 'waiting' ? 'Withdraw' : 'Cancel the handover'}
            variant="danger"
          >
            <input type="hidden" name="handover" value={view.id} />
            <TextAreaField
              id="stop-reason"
              label="Reason"
              name="reason"
              minLength={5}
              maxLength={500}
              rows={2}
              required
            />
          </ActionForm>
        </Card>
      )}
    </>
  );
}

function Cases({ view, open }: { view: HandoverView; open: boolean }) {
  const kinds = Object.keys(caseNames) as CaseKind[];
  const lines = (stays: boolean) =>
    kinds.flatMap((kind) => {
      const found = view.cases.filter((one) => one.kind === kind && one.stays === stays);
      if (!found.length) return [];
      const numbers = found.flatMap((one) => one.reference ?? []);
      return [
        <li key={kind}>
          {found.length} {caseNames[kind][found.length === 1 ? 0 : 1]}
          {numbers.length > 0 && <span className="wrap-anywhere">: {numbers.join(', ')}</span>}
        </li>,
      ];
    });
  const moving = lines(false);
  const staying = lines(true);
  return (
    <Card title="Open cases">
      <p>
        {moving.length
          ? open
            ? `These will move to ${view.incoming}:`
            : `These moved to ${view.incoming}:`
          : open
            ? 'No open cases to move.'
            : 'There were no open cases to move.'}
      </p>
      {moving.length > 0 && <ul className="mt-2 list-disc pl-6">{moving}</ul>}
      {staying.length > 0 && (
        <div className="mt-6">
          <Alert tone="warning" title={open ? 'These will stay behind' : 'These stayed behind'}>
            They are about {view.incoming}, so somebody else in the team must take them.
          </Alert>
          <ul className="mt-2 list-disc pl-6">{staying}</ul>
        </div>
      )}
      <p className="mt-4 max-w-prose">
        What {view.outgoing} did before keeps their name.
        {open && ' The list is made again on the day itself.'}
      </p>
    </Card>
  );
}
