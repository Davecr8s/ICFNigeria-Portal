import { ActionForm } from '@/app/action-form';
import { cycleStateNames, cycleStateTones } from '@/app/finance-words';
import type { CycleView, listRenewalFees } from '@/modules/finance';
import { Card } from '@/ui/card';
import { Field, SelectField, TextAreaField } from '@/ui/field';
import { Chip } from '@/ui/status';
import { day, Fact } from '../members/request-card';
import {
  decideCycleAction,
  saveCycleAction,
  stopCycleAction,
  submitCycleAction,
  withdrawCycleAction,
} from './actions';

type Fees = Awaited<ReturnType<typeof listRenewalFees>>;

const Reason = ({ hint }: { hint?: string }) => (
  <TextAreaField label="Reason" hint={hint} name="reason" minLength={5} maxLength={1000} required />
);

/** Nothing is filled in for a new draft: every date is ICF Nigeria's decision (D03, D24). */
export function CycleForm({ cycle, fees }: { cycle?: CycleView; fees: Fees }) {
  const choices = cycle ? fees.filter((fee) => fee.year === cycle.renewalYear) : fees;
  if (!choices.length) return <p>First, renewal fees for a membership year must be approved.</p>;
  return (
    <ActionForm action={saveCycleAction} submit={cycle ? 'Save the dates' : 'Start the draft'}>
      {cycle && <input type="hidden" name="cycle" value={cycle.id} />}
      <SelectField
        label="Approved fees"
        name="schedule"
        defaultValue={cycle?.feeScheduleId ?? ''}
        required
      >
        <option value="" disabled>
          Choose
        </option>
        {choices.map((fee) => (
          <option key={fee.id} value={fee.id}>
            {fee.year}: {fee.name}, version {fee.version}
          </option>
        ))}
      </SelectField>
      <Field
        label="First day members can renew"
        name="opensOn"
        type="date"
        defaultValue={cycle?.opensOn}
        required
      />
      <Field
        label="Last day to pay"
        hint="After this day, an active member whose invoice is wholly unpaid lapses."
        name="graceEndsOn"
        type="date"
        defaultValue={cycle?.graceEndsOn}
        required
      />
      <TextAreaField
        label="Reminder days"
        hint="One on each line, such as 2030-01-15. Leave empty for no reminders."
        name="remindOn"
        maxLength={200}
        defaultValue={cycle?.remindOn.join('\n')}
      />
    </ActionForm>
  );
}

/** One version of the renewal dates. `desk` is where it is shown: with those who draft or with the approver. */
export function Cycle({
  cycle,
  desk,
  fees = [],
}: {
  cycle: CycleView;
  desk: 'view' | 'draft' | 'approve';
  fees?: Fees;
}) {
  const hidden = <input type="hidden" name="cycle" value={cycle.id} />;
  const about = `for ${cycle.renewalYear}, version ${cycle.version}`;
  return (
    <Card
      title={`Renewal for ${cycle.renewalYear}, version ${cycle.version}`}
      status={<Chip tone={cycleStateTones[cycle.state]}>{cycleStateNames[cycle.state]}</Chip>}
    >
      <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
        <Fact label="Fees">{cycle.fees}</Fact>
        <Fact label="Membership period">
          {cycle.termStartsOn && cycle.termEndsOn
            ? `${day(cycle.termStartsOn)} to ${day(cycle.termEndsOn)}`
            : 'None'}
        </Fact>
        <Fact label="Members can renew from">{day(cycle.opensOn)}</Fact>
        <Fact label="Last day to pay">{day(cycle.graceEndsOn)}</Fact>
        <Fact label="Reminders">{cycle.remindOn.map(day).join(', ') || 'None'}</Fact>
        {cycle.state === 'waiting' && (
          <Fact label="Why it was sent">
            {cycle.requestReason} ({cycle.requester})
          </Fact>
        )}
      </dl>
      <div className="mt-6 grid gap-8">
        {desk === 'draft' && cycle.state === 'draft' && (
          <>
            <CycleForm cycle={cycle} fees={fees} />
            <ActionForm action={submitCycleAction} submit="Send for approval" about={about}>
              {hidden}
              <Reason hint="Say where ICF Nigeria decided these dates, such as a minute reference." />
            </ActionForm>
          </>
        )}
        {desk === 'draft' && cycle.state === 'waiting' && cycle.isRequester && (
          <ActionForm
            action={withdrawCycleAction}
            submit="Withdraw the request"
            about={about}
            variant="secondary"
          >
            {hidden}
          </ActionForm>
        )}
        {desk === 'approve' &&
          cycle.state === 'waiting' &&
          (cycle.mayDecide ? (
            <ActionForm action={decideCycleAction} submit="Record the decision" about={about}>
              {hidden}
              <input type="hidden" name="request" value={cycle.approvalRequestId ?? ''} />
              <SelectField label="Decision" name="decision" defaultValue="" required>
                <option value="" disabled>
                  Choose
                </option>
                <option value="approved">Approve these dates</option>
                <option value="returned">Return them for changes</option>
              </SelectField>
              <Reason hint="For an approval, give the Board minute or decision behind it." />
            </ActionForm>
          ) : (
            <p>You helped to prepare these dates, so someone else must decide.</p>
          ))}
        {desk === 'approve' && cycle.state === 'approved' && (
          <ActionForm
            action={stopCycleAction}
            submit="Stop this renewal"
            about={about}
            variant="danger"
          >
            {hidden}
            <p>
              Nobody can confirm dues, is reminded or lapses under these dates. Invoices already
              issued do not change. This cannot be undone.
            </p>
            <Reason />
          </ActionForm>
        )}
      </div>
    </Card>
  );
}
