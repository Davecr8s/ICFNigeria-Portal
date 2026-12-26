import type { Metadata } from 'next';
import { ActionForm } from '@/app/action-form';
import { formatDate } from '@/app/format';
import { MoreWaiting } from '@/app/more-waiting';
import { accessTo, labelOf } from '@/app/routes';
import { formatMoney, listCycles, listWaitingExemptions, renewalsOpen } from '@/modules/finance';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { Card } from '@/ui/card';
import { SelectField, TextAreaField } from '@/ui/field';
import { PageState } from '@/ui/page-state';
import { Alert } from '@/ui/status';
import { Fact } from '../membership/members/request-card';
import { decideExemptionAction } from '../membership/renewals/actions';
import { Cycle } from '../membership/renewals/cycles';

export const metadata: Metadata = { title: labelOf('/staff/renewals') };

export default async function RenewalApprovalsPage() {
  const actor = await requirePermission(...accessTo('/staff/renewals'));
  const db = getDatabase();
  const cycles = await listCycles(db, actor);
  const exemptions = await listWaitingExemptions(db, actor);
  const waiting = cycles.filter((cycle) => cycle.state === 'waiting');
  const approved = cycles.filter((cycle) => cycle.state === 'approved');
  return (
    <>
      <h1 className="text-title">{labelOf('/staff/renewals')}</h1>
      <p className="max-w-prose">
        The Membership Director prepares the renewal dates. Finance asks for exemptions. You decide.
      </p>
      {!renewalsOpen() && (
        <Alert tone="info" title="Renewals are closed">
          Approved dates have no effect until renewals open.
        </Alert>
      )}
      {waiting.length + exemptions.length === 0 && (
        <PageState kind="empty" title="Nothing is waiting for you" />
      )}
      {waiting.map((cycle) => (
        <Cycle key={cycle.id} cycle={cycle} desk="approve" />
      ))}
      {exemptions.map((row) => (
        <Card key={row.id} title={`Exemption ${row.reference}`}>
          <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
            <Fact label="For">{row.beneficiary}</Fact>
            <Fact label="Invoice">
              {row.invoice}
              {row.year && `, dues for ${row.year}`}
            </Fact>
            <Fact label="Balance to excuse">{formatMoney(row.amountMinor, row.currency)}</Fact>
            <Fact label="Asked by">
              {row.requester}, {formatDate(row.createdAt)}
            </Fact>
            <Fact label="Why">{row.reason}</Fact>
          </dl>
          <div className="mt-6">
            {row.mayDecide ? (
              <ActionForm
                action={decideExemptionAction}
                submit="Record the decision"
                about={`on ${row.reference}`}
              >
                <input type="hidden" name="exemption" value={row.id} />
                <p>
                  Approval settles this invoice without money and renews the membership. It cannot
                  be undone here.
                </p>
                <SelectField label="Decision" name="decision" defaultValue="" required>
                  <option value="" disabled>
                    Choose
                  </option>
                  <option value="approved">Approve the exemption</option>
                  <option value="returned">Refuse it</option>
                </SelectField>
                <TextAreaField
                  label="Reason"
                  name="reason"
                  minLength={5}
                  maxLength={1000}
                  required
                />
              </ActionForm>
            ) : (
              <p>You asked for this or benefit from it, so someone else must decide.</p>
            )}
          </div>
        </Card>
      ))}
      {approved.length > 0 && <h2 className="text-heading">Approved dates</h2>}
      {approved.map((cycle) => (
        <Cycle key={cycle.id} cycle={cycle} desk="approve" />
      ))}
      <MoreWaiting shown={exemptions.length} />
    </>
  );
}
