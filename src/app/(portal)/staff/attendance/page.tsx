import type { Metadata } from 'next';
import { ActionForm } from '@/app/action-form';
import { changeNames, countsWords, eventProblems, lengthOf } from '@/app/event-words';
import { DownloadButton } from '@/app/files/download-button';
import { formatDate, timeRange } from '@/app/format';
import { accessTo, labelOf } from '@/app/routes';
import {
  certificatesOpen,
  eligibilityOpen,
  listWaitingChanges,
  listWaitingDesigns,
  listWaitingLists,
  listWaitingRules,
  type WaitingList,
} from '@/modules/education';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { Card } from '@/ui/card';
import { SelectField } from '@/ui/field';
import { PageState } from '@/ui/page-state';
import { Alert } from '@/ui/status';
import { Table } from '@/ui/table';
import {
  decideCertificateChangeAction,
  decideDesignAction,
  decideListAction,
  decideRuleAction,
} from '../education/events/actions';
import {
  Away,
  CertificatesClosed,
  EligibilityClosed,
  Reason,
  Sample,
} from '../education/events/parts';

const path = '/staff/attendance';
export const metadata: Metadata = { title: labelOf(path) };

export default async function AttendanceApprovalsPage() {
  const actor = await requirePermission(...accessTo(path));
  const db = getDatabase();
  const standIn = !actor.roles.includes('membership_director');
  const rules = await listWaitingRules(db, actor);
  const lists = await listWaitingLists(db, actor);
  const designs = await listWaitingDesigns(db, actor);
  const changes = await listWaitingChanges(db, actor);
  return (
    <>
      <h1 className="text-title">{labelOf(path)}</h1>
      <p className="max-w-prose">
        Education prepares everything here. Nobody gets a certificate without an approved list.
        Approving a list that names a design issues its certificates at once.
      </p>
      <EligibilityClosed />
      <CertificatesClosed />
      {standIn && (
        <Alert tone="info" title="You can step in while the Membership Director is away">
          Say why each time. The Membership Director gets a message.
        </Alert>
      )}
      {rules.length + lists.length + designs.length + changes.length === 0 && (
        <PageState kind="empty" title="Nothing is waiting for a decision" />
      )}
      {rules.map((rule) => (
        <Card key={rule.id} title={`Rule: ${rule.name}, version ${rule.version}`}>
          <div className="grid gap-5">
            <p>
              At least {rule.minutes} minutes. {countsWords(rule)}.
            </p>
            <p>
              Sent by {rule.by} on {formatDate(rule.at)}: {rule.reason}
            </p>
            <Decide
              action={decideRuleAction}
              request={rule.request!}
              about={`the rule ${rule.name}`}
              involved={rule.createdBy === actor.userId}
              standIn={standIn}
            />
          </div>
        </Card>
      ))}
      {designs.map((design) => (
        <Card key={design.id} title={`Design: ${design.name}, version ${design.version}`}>
          <div className="grid gap-5">
            <p>
              {design.signatoryName
                ? `Signed by ${design.signatoryName}, ${design.signatoryRole}${design.hasSignature ? ', with a signature picture' : ''}. Approve it only if that person has agreed.`
                : 'Nobody signs it.'}{' '}
              Minutes attended are {design.showMinutes ? 'printed' : 'left out'}.
            </p>
            <p>
              Sent by {design.by} on {formatDate(design.at)}: {design.reason}
            </p>
            <Sample of="design" id={design.id} name={design.name} />
            <Decide
              action={decideDesignAction}
              request={design.request}
              about={`the design ${design.name}`}
              involved={design.createdBy === actor.userId}
              standIn={standIn}
              open={certificatesOpen()}
            />
          </div>
        </Card>
      ))}
      {changes.map((change) => (
        <Card key={change.id} title={`${changeNames[change.kind]}: certificate ${change.number}`}>
          <div className="grid gap-5">
            <p>
              {change.oldName}, {change.eventTitle}.
            </p>
            {change.kind === 'correct' ? (
              <ul className="grid gap-1">
                <li>
                  Name:{' '}
                  {change.name === change.oldName
                    ? 'the same'
                    : `${change.name} instead of ${change.oldName}`}
                </li>
                <li>
                  Design:{' '}
                  {change.design === change.oldDesign
                    ? 'the same'
                    : `${change.design} instead of ${change.oldDesign}`}
                </li>
              </ul>
            ) : (
              <p>The certificate ends, and nothing takes its place.</p>
            )}
            <p>
              Sent by {change.by} on {formatDate(change.at)}: {change.reason}
            </p>
            <Decide
              action={decideCertificateChangeAction}
              request={change.request}
              about={`certificate ${change.number}`}
              involved={change.involved}
              standIn={standIn}
              open={certificatesOpen()}
            />
          </div>
        </Card>
      ))}
      {lists.map((list) => (
        <OneList key={list.id} list={list} standIn={standIn} />
      ))}
    </>
  );
}

function OneList({ list, standIn }: { list: WaitingList; standIn: boolean }) {
  const { rule, request, people } = list;
  const groups = [
    ['Exceptions: attended, but too short', 'exception'],
    ['Qualify by the rule', 'eligible'],
    ['Not on the list', 'not_eligible'],
  ] as const;
  return (
    <Card title={`List: ${list.title}`}>
      <div className="grid gap-5">
        <p>
          {timeRange(list.startsAt, list.endsAt, 'Africa/Lagos')} (Lagos time). {rule.name}, version{' '}
          {rule.version}: at least {rule.minutes} minutes. {countsWords(rule)}.
        </p>
        <p>
          Sent by {request.by} on {formatDate(request.askedAt)}: {request.reason}
        </p>
        {list.design ? (
          <p>
            Design: {list.design.name}, version {list.design.version}.{' '}
            <Sample of="list" id={list.id} name={list.title} />
          </p>
        ) : (
          <p>No design was chosen, so an approval makes no certificate.</p>
        )}
        {list.credit && (
          <Alert tone="warning" title={`Credit will be printed: ${list.credit.type}`}>
            <span className="grid justify-items-start gap-3">
              <span>Words: {list.credit.wording}</span>
              <span>Authorised by: {list.credit.authority}</span>
              <DownloadButton fileId={list.credit.evidenceId} name="the proof for credit" />
            </span>
          </Alert>
        )}
        {groups.map(([caption, outcome]) => {
          const rows = people.filter((one) => one.outcome === outcome);
          return (
            <Table
              key={outcome}
              caption={`${caption}: ${rows.length}`}
              rows={rows}
              rowKey={(row) => row.id}
              empty="Nobody"
              columns={[
                { header: 'Name', cell: (row) => row.name },
                { header: 'Membership', cell: (row) => (row.isMember ? 'Member' : 'Not a member') },
                { header: 'Time that counts', cell: (row) => lengthOf(row.seconds ?? 0) },
                { header: 'Reason', cell: (row) => row.reason },
              ]}
            />
          );
        })}
        <Decide
          action={decideListAction}
          request={request.id}
          about={`the list of ${list.title}`}
          involved={list.involved}
          standIn={standIn}
        />
      </div>
    </Card>
  );
}

function Decide({
  action,
  request,
  about,
  involved,
  standIn,
  open = true,
}: {
  action: typeof decideListAction;
  request: string;
  about: string;
  involved: boolean;
  standIn: boolean;
  open?: boolean;
}) {
  if (involved) return <p>{eventProblems.own_request}</p>;
  if (!eligibilityOpen() || !open) return null;
  return (
    <ActionForm action={action} submit="Record the decision" about={`on ${about}`}>
      <input type="hidden" name="request" value={request} />
      <SelectField label="Decision" name="decision" defaultValue="" required>
        <option value="" disabled>
          Choose
        </option>
        <option value="approved">Approve</option>
        <option value="returned">Return it for changes</option>
      </SelectField>
      <Reason />
      {standIn && <Away />}
    </ActionForm>
  );
}
