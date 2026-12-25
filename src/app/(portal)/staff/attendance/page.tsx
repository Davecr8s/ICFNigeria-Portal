import type { Metadata } from 'next';
import { ActionForm } from '@/app/action-form';
import { countsWords, eventProblems, lengthOf } from '@/app/event-words';
import { formatDate, timeRange } from '@/app/format';
import { accessTo, labelOf } from '@/app/routes';
import {
  eligibilityOpen,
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
import { decideListAction, decideRuleAction } from '../education/events/actions';
import { Away, EligibilityClosed, Reason } from '../education/events/parts';

const path = '/staff/attendance';
export const metadata: Metadata = { title: labelOf(path) };

export default async function AttendanceApprovalsPage() {
  const actor = await requirePermission(...accessTo(path));
  const db = getDatabase();
  const standIn = !actor.roles.includes('membership_director');
  const rules = await listWaitingRules(db, actor);
  const lists = await listWaitingLists(db, actor);
  return (
    <>
      <h1 className="text-title">{labelOf(path)}</h1>
      <p className="max-w-prose">
        Education prepares the rules and the lists. Nobody gets a certificate without an approved
        list, and an approval makes none by itself.
      </p>
      <EligibilityClosed />
      {standIn && (
        <Alert tone="info" title="You can step in while the Membership Director is away">
          Say why each time. The Membership Director gets a message.
        </Alert>
      )}
      {rules.length + lists.length === 0 && (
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
}: {
  action: typeof decideListAction;
  request: string;
  about: string;
  involved: boolean;
  standIn: boolean;
}) {
  if (involved) return <p>{eventProblems.own_request}</p>;
  if (!eligibilityOpen()) return null;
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
