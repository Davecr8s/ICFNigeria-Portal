import type { Metadata } from 'next';
import Link from 'next/link';
import { ActionForm } from '@/app/action-form';
import { formatDate, formatTime } from '@/app/format';
import { approvalKindNames, decisionStatusNames, decisionStatusTones } from '@/app/record-words';
import { accessTo, labelOf } from '@/app/routes';
import {
  decisionStatuses,
  getDecision,
  listDecisions,
  listMinutesToCite,
  listPossibleOwners,
  minutesOpen,
  readFilter,
} from '@/modules/governance';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { decide, type Actor } from '@/platform/permissions/policy';
import { buttonClass } from '@/ui/button';
import { Card } from '@/ui/card';
import { ExportCard } from '@/ui/export-card';
import { Field, SelectField, TextAreaField } from '@/ui/field';
import { PageState } from '@/ui/page-state';
import type { SearchParams } from '@/ui/queue-state';
import { Chip } from '@/ui/status';
import { Table } from '@/ui/table';
import { day, Fact } from '../../membership/members/request-card';
import { endDecisionLinkAction, linkDecisionAction, recordDecisionAction } from '../actions';
import { link, NothingFound, NotOpen, Pages, Reason, RecordSearch } from '../parts';

const path = '/staff/governance/decisions';
export const metadata: Metadata = { title: labelOf(path) };
type Found = NonNullable<Awaited<ReturnType<typeof getDecision>>>;

export default async function DecisionsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const actor = await requirePermission(...accessTo(path));
  const params = await searchParams;
  if (!minutesOpen())
    return (
      <>
        <h1 className="text-title">{labelOf(path)}</h1>
        <NotOpen />
      </>
    );
  const db = getDatabase();
  const writes = decide(actor, 'decision:record') === 'allowed';
  const back = (
    <p>
      <Link href={path} className={link}>
        All decisions
      </Link>
    </p>
  );
  if (params.decision === 'new' && writes)
    return (
      <>
        {back}
        <h1 className="text-title">Record a decision</h1>
        <DecisionForm actor={actor} />
      </>
    );
  if (typeof params.decision === 'string') {
    const found = await getDecision(db, actor, params.decision);
    return (
      <>
        {back}
        <h1 className="text-title">{found ? found.latest.reference : labelOf(path)}</h1>
        {found ? (
          <OneDecision found={found} actor={actor} />
        ) : (
          <PageState kind="empty" title="This decision was not found" />
        )}
      </>
    );
  }

  const filter = readFilter(params, decisionStatuses);
  const { rows, total } = await listDecisions(db, actor, filter);
  return (
    <>
      <p>
        <Link href="/staff/governance" className={link}>
          Back to {labelOf('/staff/governance')}
        </Link>
      </p>
      <h1 className="text-title">{labelOf(path)}</h1>
      <p className="max-w-prose">
        What was decided at meetings with approved minutes. The Board can read a decision only while
        it can read the minutes that the decision names.
      </p>
      {writes && (
        <p>
          <Link href={`${path}?decision=new`} className={buttonClass()}>
            Record a decision
          </Link>
        </p>
      )}
      <RecordSearch
        path={path}
        title="Decisions"
        hint="Decision, number or meeting."
        filter={filter}
        status={{
          label: 'Status',
          options: decisionStatuses.map((one) => [one, decisionStatusNames[one]] as const),
        }}
      />
      {rows.length > 0 ? (
        <Table
          caption={`Decisions: ${total}`}
          rows={rows}
          rowKey={(row) => row.id}
          empty=""
          columns={[
            {
              header: 'Number',
              cell: (row) => (
                <Link href={`${path}?decision=${row.reference}`} className={link}>
                  {row.reference}
                </Link>
              ),
            },
            { header: 'Summary', cell: (row) => row.summary },
            { header: 'Decided on', cell: (row) => day(row.decidedOn) },
            { header: 'Owner', cell: (row) => row.owner ?? 'Nobody' },
            { header: 'Version', numeric: true, cell: (row) => row.version },
            {
              header: 'Status',
              cell: (row) => (
                <Chip tone={decisionStatusTones[row.status]}>
                  {decisionStatusNames[row.status]}
                </Chip>
              ),
            },
            { header: 'The Board can read it', cell: (row) => (row.boardSees ? 'Yes' : 'No') },
          ]}
        />
      ) : (
        <NothingFound path={path} filter={filter}>
          No decisions yet
        </NothingFound>
      )}
      <Pages path={path} title="Decisions" filter={filter} total={total} />
      {decide(actor, 'decision:export') === 'allowed' && total > 0 && (
        <ExportCard
          title="Download the register"
          action="/api/decision-register"
          hidden={{ status: filter.status, from: filter.from ?? '', to: filter.to ?? '' }}
        >
          The newest version of every decision with the status and days chosen above. Your search
          words do not make it smaller. It holds no minutes.
        </ExportCard>
      )}
    </>
  );
}

function OneDecision({ found, actor }: { found: Found; actor: Actor }) {
  const { latest, versions, links } = found;
  const writes = decide(actor, 'decision:record') === 'allowed';
  return (
    <>
      <Card
        title={`Version ${latest.version}`}
        status={
          <Chip tone={decisionStatusTones[latest.status]}>
            {decisionStatusNames[latest.status]}
          </Chip>
        }
      >
        <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
          <Fact label="Summary" wide>
            {latest.summary}
          </Fact>
          <Fact label="Decided on">{day(latest.decidedOn)}</Fact>
          <Fact label="Minutes">
            {latest.minutesId ? (
              <Link href={`/staff/governance?meeting=${latest.minutesId}`} className={link}>
                {latest.minutesReference}, version {latest.minutesVersion}
              </Link>
            ) : (
              'None'
            )}
          </Fact>
          <Fact label="Owner">{latest.owner ?? 'Nobody'}</Fact>
          <Fact label="Due">{latest.dueOn ? day(latest.dueOn) : 'No day'}</Fact>
          <Fact label="The Board can read it" wide>
            {latest.boardSees
              ? 'Yes, because it can read these minutes.'
              : 'No. The Board can read a decision only if it names the version of the minutes that is open to the Board now.'}
          </Fact>
        </dl>
      </Card>
      <Card title="Joined to approvals in the portal">
        <div className="grid gap-6">
          <p className="max-w-prose">
            Staff who may open the record see this decision&apos;s number, day and status, and your
            note. They do not see the summary or the minutes.
          </p>
          {links.length === 0 && <p>None.</p>}
          <ul className="grid gap-5">
            {links.map((one) => (
              <li key={one.id} className="border-line grid gap-3 border-l-4 pl-4">
                <p className="wrap-anywhere">
                  <strong className="text-ink">
                    {approvalKindNames[one.kind]} {one.number}
                  </strong>
                  : {one.note}
                </p>
                <p className="text-muted text-sm">
                  {one.linkedBy}, {formatDate(one.linkedAt)}
                  {one.endedAt && `. Ended ${formatDate(one.endedAt)}: ${one.endReason}`}
                </p>
                {writes && !one.endedAt && (
                  <details>
                    <summary className="text-indigo min-h-11 cursor-pointer py-2 font-semibold underline">
                      End this link
                      <span className="sr-only"> to {one.number}</span>
                    </summary>
                    <div className="pt-3">
                      <ActionForm
                        action={endDecisionLinkAction}
                        submit="End the link"
                        about={`to ${one.number}`}
                        variant="secondary"
                      >
                        <input type="hidden" name="link" value={one.id} />
                        <Reason label="Why it ends" />
                      </ActionForm>
                    </div>
                  </details>
                )}
              </li>
            ))}
          </ul>
          {writes && (
            <ActionForm action={linkDecisionAction} submit="Join them">
              <input type="hidden" name="reference" value={latest.reference} />
              <Field
                label="Number of the approval"
                hint={`Copy it from "${labelOf('/staff/governance/approvals')}".`}
                name="number"
                minLength={4}
                maxLength={60}
                autoComplete="off"
                required
              />
              <TextAreaField
                label="Note for the staff of that record"
                hint="They can read this. Do not name a member or repeat private evidence."
                name="note"
                minLength={5}
                maxLength={1000}
                required
              />
            </ActionForm>
          )}
        </div>
      </Card>
      <Table
        caption="Versions"
        rows={versions}
        rowKey={(row) => row.id}
        empty=""
        columns={[
          { header: 'Version', cell: (row) => row.version },
          { header: 'Summary', cell: (row) => row.summary },
          { header: 'Status', cell: (row) => decisionStatusNames[row.status] },
          { header: 'What changed', cell: (row) => row.note ?? 'First version' },
          { header: 'Recorded', cell: (row) => `${row.recordedBy}, ${formatTime(row.recordedAt)}` },
        ]}
      />
      {writes && <DecisionForm actor={actor} before={latest} />}
    </>
  );
}

async function DecisionForm({ actor, before }: { actor: Actor; before?: Found['latest'] }) {
  const db = getDatabase();
  const cited = await listMinutesToCite(db, actor);
  const owners = await listPossibleOwners(db, actor);
  const left = before?.ownerId && !owners.some((person) => person.id === before.ownerId);
  if (!cited.length)
    return (
      <PageState kind="empty" title="There are no approved minutes yet">
        A decision can be recorded only from approved minutes.
      </PageState>
    );
  const known = cited.some((one) => one.id === before?.minutesVersionId);
  return (
    <Card title={before ? 'Save the next version' : 'The decision'}>
      <ActionForm
        key={before?.id ?? 'new'}
        action={recordDecisionAction}
        submit={before ? 'Save the next version' : 'Record it'}
      >
        {before && <input type="hidden" name="decision" value={before.id} />}
        <SelectField
          label="Minutes"
          hint="Approved ones, in their newest version."
          name="minutes"
          defaultValue={known ? before!.minutesVersionId! : ''}
          required
        >
          <option value="" disabled>
            Choose
          </option>
          {cited.map((one) => (
            <option key={one.id} value={one.id}>
              {one.reference}, version {one.version}: {one.title}, {day(one.heldOn)}
            </option>
          ))}
        </SelectField>
        <TextAreaField
          label="Summary"
          hint="What was decided. Do not name a member or repeat private evidence: the Board may read this."
          name="summary"
          minLength={10}
          maxLength={500}
          defaultValue={before?.summary}
          required
        />
        <Field
          label="Decided on"
          name="decidedOn"
          type="date"
          defaultValue={before?.decidedOn}
          required
        />
        <SelectField label="Owner" name="owner" defaultValue={before?.ownerId ?? ''}>
          <option value="">Nobody</option>
          {left && <option value={before.ownerId!}>{before.owner} (no office now)</option>}
          {owners.map((person) => (
            <option key={person.id} value={person.id}>
              {person.name}
            </option>
          ))}
        </SelectField>
        <Field
          label="Due, if there is a day"
          name="dueOn"
          type="date"
          defaultValue={before?.dueOn ?? ''}
        />
        <SelectField label="Status" name="status" defaultValue={before?.status ?? 'open'} required>
          {decisionStatuses.map((one) => (
            <option key={one} value={one}>
              {decisionStatusNames[one]}
            </option>
          ))}
        </SelectField>
        {before && <Reason label="What changed, and why" name="note" />}
      </ActionForm>
    </Card>
  );
}
