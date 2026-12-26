import Link from 'next/link';
import { ActionForm } from '@/app/action-form';
import {
  globalConditionNames,
  purposeNames,
  scheduleProblemWords,
  stateNames,
  stateTones,
} from '@/app/finance-words';
import { formatTime } from '@/app/format';
import {
  formatMoney,
  getSchedule,
  listSchedules,
  type FeePurpose,
  type ScheduleView,
} from '@/modules/finance';
import { getDatabase } from '@/platform/database/client';
import { decide, type Actor } from '@/platform/permissions/policy';
import { Card } from '@/ui/card';
import { Checkbox, Field, SelectField, TextAreaField } from '@/ui/field';
import { PageState } from '@/ui/page-state';
import { readQueueState, type SearchParams } from '@/ui/queue-state';
import { Alert, Chip } from '@/ui/status';
import { Table } from '@/ui/table';
import { LinkedDecisions } from '../../../linked-decisions';
import { day, Fact } from '../../membership/members/request-card';
import {
  addFeeAction,
  copyScheduleAction,
  createScheduleAction,
  decideScheduleAction,
  removeFeeAction,
  retireScheduleAction,
  submitScheduleAction,
  updateScheduleAction,
  withdrawScheduleAction,
} from './actions';

const link = 'text-indigo inline-block py-1 font-semibold underline';
const history: Record<string, string> = {
  'fee_schedule.drafted': 'Draft started',
  'fee_schedule.changed': 'Details changed',
  'fee_schedule.fee_added': 'Fee added',
  'fee_schedule.fee_removed': 'Fee removed',
  'fee_schedule.sent': 'Sent for approval',
  'fee_schedule.withdrawn': 'Request withdrawn',
  'fee_schedule.approved': 'Approved',
  'fee_schedule.returned': 'Returned',
  'fee_schedule.replaced': 'Replaced by a newer version',
  'fee_schedule.retired': 'Stopped',
};
const period = (row: { effectiveFrom: string; effectiveTo: string | null }) =>
  `${day(row.effectiveFrom)} to ${row.effectiveTo ? day(row.effectiveTo) : 'no end'}`;

/** One screen for two pages: those who prepare fees and the person who approves them. */
export async function FeeSchedules({
  path,
  title,
  actor,
  params,
}: {
  path: '/staff/finance/fees' | '/staff/fees';
  title: string;
  actor: Actor;
  params: SearchParams;
}) {
  const { item } = readQueueState(params, []);
  const db = getDatabase();
  if (item) {
    const schedule = await getSchedule(db, actor, item);
    return (
      <>
        <p>
          <Link href={path} className={link}>
            Back to all fees
          </Link>
        </p>
        <h1 className="text-title wrap-anywhere">
          {schedule ? `${schedule.name}, version ${schedule.version}` : 'Fees'}
        </h1>
        {schedule ? (
          <Schedule key={schedule.id} schedule={schedule} actor={actor} path={path} />
        ) : (
          <PageState kind="empty" title="This fee schedule does not exist" />
        )}
      </>
    );
  }
  const rows = await listSchedules(db, actor);
  const mayDraft = path === '/staff/finance/fees';
  return (
    <>
      <h1 className="text-title">{title}</h1>
      <p className="max-w-prose">
        A fee can be used only from an approved version, on the days it is in force. Approved
        versions never change: a new price needs a new version.
      </p>
      <Table
        caption="Fee schedules"
        rows={rows}
        rowKey={(row) => row.id}
        empty="No fee schedule has been started"
        columns={[
          {
            header: 'Name',
            cell: (row) => (
              <Link href={`${path}?item=${row.id}`} className={link}>
                {row.name}, version {row.version}
              </Link>
            ),
          },
          { header: 'Membership year', cell: (row) => row.renewalYear ?? 'None' },
          { header: 'Usable', cell: period },
          {
            header: 'Status',
            cell: (row) => <Chip tone={stateTones[row.state]}>{stateNames[row.state]}</Chip>,
          },
        ]}
      />
      {mayDraft && (
        <Card title="Start a fee schedule">
          <p className="mb-4 max-w-prose">
            Enter only what ICF Nigeria has decided. Nothing is filled in for you, and nobody can
            use it until it is approved.
          </p>
          <ActionForm action={createScheduleAction} submit="Start the draft">
            <Field label="Name" name="name" minLength={3} maxLength={80} required />
            <Details />
          </ActionForm>
        </Card>
      )}
    </>
  );
}

function Details({ schedule }: { schedule?: ScheduleView }) {
  return (
    <>
      <Field
        label="First day these fees can be used"
        name="effectiveFrom"
        type="date"
        defaultValue={schedule?.effectiveFrom}
        required
      />
      <Field
        label="Last day"
        hint="Leave empty if there is none."
        name="effectiveTo"
        type="date"
        defaultValue={schedule?.effectiveTo ?? ''}
      />
      <Field
        label="Membership year"
        hint="Only for dues, such as the year that members pay for."
        name="renewalYear"
        inputMode="numeric"
        pattern="[0-9]{4}"
        maxLength={4}
        defaultValue={schedule?.renewalYear ?? ''}
      />
      <Field
        label="Membership starts on"
        hint="Only for dues."
        name="termStartsOn"
        type="date"
        defaultValue={schedule?.termStartsOn ?? ''}
      />
      <Field
        label="Membership ends on"
        hint="Only for dues."
        name="termEndsOn"
        type="date"
        defaultValue={schedule?.termEndsOn ?? ''}
      />
      <Field
        label="Invoices are due on"
        hint="Fill in this day or the number of days below, not both."
        name="dueOn"
        type="date"
        defaultValue={schedule?.dueOn ?? ''}
      />
      <Field
        label="Or due this many days after the invoice is issued"
        name="dueDays"
        inputMode="numeric"
        pattern="[0-9]{1,3}"
        maxLength={3}
        defaultValue={schedule?.dueDays ?? ''}
      />
    </>
  );
}

function Schedule({
  schedule,
  actor,
  path,
}: {
  schedule: ScheduleView;
  actor: Actor;
  path: string;
}) {
  const mayDraft =
    path === '/staff/finance/fees' && decide(actor, 'fee_schedule:draft') === 'allowed';
  const mayApprove = path === '/staff/fees' && decide(actor, 'fee_schedule:approve') === 'allowed';
  const editable = mayDraft && schedule.state === 'draft';
  const hidden = <input type="hidden" name="schedule" value={schedule.id} />;
  const reason = (hint?: string) => (
    <TextAreaField
      label="Reason"
      hint={hint}
      name="reason"
      minLength={5}
      maxLength={1000}
      required
    />
  );
  return (
    <>
      <Card
        title="Details"
        status={<Chip tone={stateTones[schedule.state]}>{stateNames[schedule.state]}</Chip>}
      >
        <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
          <Fact label="Usable">{period(schedule)}</Fact>
          <Fact label="Currency">{schedule.currency}</Fact>
          <Fact label="Membership year">{schedule.renewalYear ?? 'None'}</Fact>
          <Fact label="Membership period">
            {schedule.termStartsOn && schedule.termEndsOn
              ? `${day(schedule.termStartsOn)} to ${day(schedule.termEndsOn)}`
              : 'None'}
          </Fact>
          <Fact label="Invoices are due">
            {schedule.dueOn
              ? `On ${day(schedule.dueOn)}`
              : schedule.dueDays === null
                ? 'Not decided'
                : `${schedule.dueDays} days after they are issued`}
          </Fact>
          {schedule.requestReason && <Fact label="Why it was sent">{schedule.requestReason}</Fact>}
        </dl>
      </Card>
      <LinkedDecisions actor={actor} kind="fee_schedule" id={schedule.id} />

      <Table
        caption="Fees"
        rows={schedule.rules}
        rowKey={(rule) => rule.id}
        empty="No fees yet"
        columns={[
          { header: 'Code', cell: (rule) => rule.code },
          {
            header: 'For',
            cell: (rule) => (
              <>
                {rule.description}
                <span className="text-muted block text-sm">{purposeNames[rule.purpose]}</span>
              </>
            ),
          },
          {
            header: 'Tier',
            cell: (rule) => (rule.tierName ? `${rule.tierName} (${rule.tierCode})` : 'None'),
          },
          {
            header: 'ICF Global status',
            cell: (rule) =>
              rule.globalStatuses?.map((status) => globalConditionNames[status]).join(', ') ??
              'Not used',
          },
          {
            header: 'Amount',
            numeric: true,
            cell: (rule) => formatMoney(rule.amountMinor, schedule.currency),
          },
        ]}
      />

      {schedule.replaces.length > 0 && (
        <Alert tone="info" title="Approval replaces an earlier version">
          {schedule.replaces
            .map(
              (old) => `${old.name}, version ${old.version}, ends the day before this one starts.`,
            )
            .join(' ')}{' '}
          Invoices already issued do not change.
        </Alert>
      )}
      {schedule.conflicts.length > 0 && (
        <Alert tone="warning" title="This overlaps with approved fees">
          {schedule.conflicts.map((old) => `${old.name}, version ${old.version}.`).join(' ')} It
          cannot be approved like this.
        </Alert>
      )}

      {editable && (
        <>
          <Card title="Change the details">
            <ActionForm action={updateScheduleAction} submit="Save the details">
              {hidden}
              <Details schedule={schedule} />
            </ActionForm>
          </Card>
          <Card title="Add a fee">
            <ActionForm action={addFeeAction} submit="Add the fee">
              {hidden}
              <SelectField label="What it is for" name="purpose" defaultValue="" required>
                <option value="" disabled>
                  Choose
                </option>
                {(Object.keys(purposeNames) as FeePurpose[]).map((purpose) => (
                  <option key={purpose} value={purpose}>
                    {purposeNames[purpose]}
                  </option>
                ))}
              </SelectField>
              <Field
                label="Code"
                hint="Short and unique in this schedule: letters, numbers and hyphens."
                name="code"
                maxLength={30}
                required
              />
              <Field
                label="Words on the invoice"
                name="description"
                minLength={3}
                maxLength={120}
                required
              />
              <Field label="Amount in naira" name="amount" inputMode="decimal" required />
              <Field label="Tier code" hint="Only for dues." name="tierCode" maxLength={30} />
              <Field label="Tier name" hint="Only for dues." name="tierName" maxLength={80} />
              <fieldset>
                <legend className="text-ink font-semibold">
                  ICF Global status that leads to this tier
                </legend>
                <p className="text-muted text-sm">
                  Only for annual dues. A claimed or unclear status never leads to a tier.
                </p>
                {Object.entries(globalConditionNames).map(([value, label]) => (
                  <Checkbox key={value} name="globalStatuses" value={value} label={label} />
                ))}
              </fieldset>
            </ActionForm>
          </Card>
          {schedule.rules.length > 0 && (
            <Card title="Remove a fee">
              <ActionForm action={removeFeeAction} submit="Remove the fee" variant="secondary">
                {hidden}
                <SelectField label="Fee" name="fee" defaultValue="" required>
                  <option value="" disabled>
                    Choose
                  </option>
                  {schedule.rules.map((rule) => (
                    <option key={rule.id} value={rule.id}>
                      {rule.code}: {rule.description}
                    </option>
                  ))}
                </SelectField>
              </ActionForm>
            </Card>
          )}
          <Card title="Send for approval">
            {schedule.problems.length > 0 ? (
              <>
                <p>Before you can send it:</p>
                <ul className="mt-2 list-disc pl-5">
                  {schedule.problems.map((problem) => (
                    <li key={problem}>{scheduleProblemWords[problem]}</li>
                  ))}
                </ul>
              </>
            ) : (
              <ActionForm action={submitScheduleAction} submit="Send for approval">
                {hidden}
                {reason('Say where ICF Nigeria decided these fees, such as a minute reference.')}
              </ActionForm>
            )}
          </Card>
        </>
      )}

      {schedule.state === 'waiting' && mayDraft && schedule.isRequester && (
        <Card title="Take it back">
          <p className="mb-3">You can change it again after that.</p>
          <ActionForm
            action={withdrawScheduleAction}
            submit="Withdraw the request"
            variant="secondary"
          >
            {hidden}
          </ActionForm>
        </Card>
      )}
      {schedule.state === 'waiting' && mayApprove && (
        <Card title="Your decision">
          {schedule.mayDecide ? (
            <ActionForm action={decideScheduleAction} submit="Record the decision">
              {hidden}
              <input type="hidden" name="request" value={schedule.requestId ?? ''} />
              <SelectField label="Decision" name="decision" defaultValue="" required>
                <option value="" disabled>
                  Choose
                </option>
                <option value="approved">Approve these fees</option>
                <option value="returned">Return them for changes</option>
              </SelectField>
              {reason('For an approval, give the Board minute or decision behind it.')}
            </ActionForm>
          ) : (
            <p>You helped to prepare these fees, so someone else must decide.</p>
          )}
        </Card>
      )}
      {(schedule.state === 'in_force' || schedule.state === 'later') && mayApprove && (
        <Card title="Stop using these fees">
          <p className="mb-3 max-w-prose">
            No new invoice can use them. Invoices already issued do not change. This cannot be
            undone.
          </p>
          <ActionForm action={retireScheduleAction} submit="Stop using them" variant="danger">
            {hidden}
            {reason()}
          </ActionForm>
        </Card>
      )}
      {mayDraft && schedule.status !== 'draft' && (
        <Card title="Prepare a new version">
          <p className="mb-3">
            Starts a draft with the same content. This version does not change.
          </p>
          <ActionForm action={copyScheduleAction} submit="Start a new version" variant="secondary">
            {hidden}
          </ActionForm>
        </Card>
      )}

      <Card title="Approval record and history">
        <ul className="divide-line divide-y">
          {schedule.history.map((event) => (
            <li key={String(event.id)} className="grid gap-1 py-3">
              <p className="text-ink font-semibold">{history[event.action] ?? event.action}</p>
              <p className="text-muted text-sm">
                {formatTime(event.at)}
                {event.by && `, ${event.by}`}
              </p>
              {event.reason && <p className="wrap-anywhere">{event.reason}</p>}
            </li>
          ))}
        </ul>
        {schedule.history.length === 0 && <p>Nothing recorded.</p>}
      </Card>
    </>
  );
}
