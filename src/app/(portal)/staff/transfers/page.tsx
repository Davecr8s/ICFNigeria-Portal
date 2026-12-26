import type { Metadata } from 'next';
import { ActionForm } from '@/app/action-form';
import { MoreWaiting } from '@/app/more-waiting';
import { accessTo, labelOf } from '@/app/routes';
import { formatMoney, listWaitingMatches, transfersOpen } from '@/modules/finance';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { Card } from '@/ui/card';
import { SelectField } from '@/ui/field';
import { PageState } from '@/ui/page-state';
import { Alert } from '@/ui/status';
import { ReasonField } from '../finance/corrections/facts';
import { decideMatchAction } from '../finance/transfers/actions';
import { BankFacts, MatchFacts } from '../finance/transfers/facts';

const path = '/staff/transfers';
export const metadata: Metadata = { title: labelOf(path) };

export default async function TransferApprovalsPage() {
  const actor = await requirePermission(...accessTo(path));
  const rows = await listWaitingMatches(getDatabase(), actor);
  return (
    <>
      <h1 className="text-title">{labelOf(path)}</h1>
      <p className="max-w-prose">
        Finance proposes whose money a bank transfer is. The Finance Director and the President each
        look for themselves. The payment is recorded only when both have approved the same version.
      </p>
      {!transfersOpen() && (
        <Alert tone="info" title="Bank transfers are closed">
          They open once ICF Nigeria has ratified who proposes and who approves (D08, D27).
        </Alert>
      )}
      {rows.length === 0 && <PageState kind="empty" title="Nothing is waiting for approval" />}
      {rows.map((match) => {
        const about = `the transfer of ${formatMoney(match.amountMinor, match.currency)}`;
        const last = match.decisions.length === 1;
        return (
          <Card
            key={match.id}
            title={`${formatMoney(match.amountMinor, match.currency)} from ${match.payerName ?? 'an unknown payer'}, version ${match.version}`}
          >
            <div className="grid gap-6">
              <BankFacts item={match} />
              <MatchFacts match={match} />
              {transfersOpen() && match.mayDecide ? (
                <ActionForm
                  action={decideMatchAction}
                  submit="Record the decision"
                  about={`on ${about}`}
                >
                  <input type="hidden" name="match" value={match.id} />
                  <p>
                    {last
                      ? 'You are the second person. If you approve, the payment is recorded at once.'
                      : 'You are the first person. Nothing is recorded until the other one approves too.'}
                  </p>
                  <SelectField label="Decision" name="decision" defaultValue="" required>
                    <option value="" disabled>
                      Choose
                    </option>
                    <option value="approved">Approve</option>
                    <option value="returned">Send back to Finance</option>
                  </SelectField>
                  <ReasonField />
                </ActionForm>
              ) : (
                <p>
                  {match.decisions.some((one) => one.isYou)
                    ? 'You have decided. The other person must still look at it.'
                    : 'You proposed this, it pays your own invoice, or your office already decided. Somebody else must decide.'}
                </p>
              )}
            </div>
          </Card>
        );
      })}
      <MoreWaiting shown={rows.length} />
    </>
  );
}
