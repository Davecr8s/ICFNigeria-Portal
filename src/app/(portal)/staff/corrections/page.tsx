import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { ActionForm, type FormState } from '@/app/action-form';
import { correctionKindNames } from '@/app/finance-words';
import { formatDate } from '@/app/format';
import { MoreWaiting } from '@/app/more-waiting';
import { accessTo, labelOf } from '@/app/routes';
import {
  correctionsOpen,
  formatMoney,
  listWaitingClosures,
  listWaitingCorrections,
  listWaitingExplanations,
  listWaitingPlans,
} from '@/modules/finance';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { decide } from '@/platform/permissions/policy';
import { Card } from '@/ui/card';
import { SelectField } from '@/ui/field';
import { PageState } from '@/ui/page-state';
import { Alert } from '@/ui/status';
import {
  decideClosureAction,
  decideCorrectionAction,
  decidePlanAction,
} from '../finance/corrections/actions';
import {
  ClosureFacts,
  Comparison,
  CorrectionFacts,
  factGrid,
  PlanParts,
  ReasonField,
} from '../finance/corrections/facts';
import { decideExplanationAction } from '../finance/payouts/actions';
import { BothSides, ExplanationFacts } from '../finance/payouts/facts';
import { Fact } from '../membership/members/request-card';

const path = '/staff/corrections';
export const metadata: Metadata = { title: labelOf(path) };

export default async function FinanceApprovalsPage() {
  const actor = await requirePermission(...accessTo(path));
  const db = getDatabase();
  const corrections = await listWaitingCorrections(db, actor);
  const closures = await listWaitingClosures(db, actor);
  const plans = await listWaitingPlans(db, actor);
  const explanations =
    decide(actor, 'difference:approve') === 'allowed'
      ? await listWaitingExplanations(db, actor)
      : [];
  return (
    <>
      <h1 className="text-title">{labelOf(path)}</h1>
      <p className="max-w-prose">
        Finance asks for refunds, other corrections, closed questions, instalments and explained
        differences. You decide. Approving never sends money.
      </p>
      {!correctionsOpen() && (
        <Alert tone="info" title="Corrections are closed">
          They open once ICF Nigeria has approved its rules (D07).
        </Alert>
      )}
      {corrections.length + closures.length + plans.length + explanations.length === 0 && (
        <PageState kind="empty" title="Nothing is waiting for you" />
      )}
      {corrections.map((row) => (
        <Card key={row.id} title={`${correctionKindNames[row.kind]} ${row.reference}`}>
          <CorrectionFacts item={row} links={false} />
          <Decision
            action={decideCorrectionAction}
            name="correction"
            id={row.id}
            about={row.reference}
            mayDecide={!row.isRequester && !row.isOwn}
          >
            {row.kind === 'refund'
              ? 'If you approve, someone returns the money outside the portal. The balance changes when Finance records that.'
              : 'If you approve, the balance changes at once. The original payment stays on record.'}
          </Decision>
        </Card>
      ))}
      {closures.map((row) => (
        <Card key={row.id} title={`Close a question: ${row.about.reference ?? 'no reference'}`}>
          <Comparison item={row.about} />
          <div className="border-line mt-5 border-t pt-5">
            <ClosureFacts item={row} />
          </div>
          <Decision
            action={decideClosureAction}
            name="closure"
            id={row.id}
            about={row.about.reference ?? 'this question'}
            mayDecide={row.mayDecide}
          >
            If you approve, the question is closed. No payment is recorded.
          </Decision>
        </Card>
      ))}
      {explanations.map((row) => (
        <Card
          key={row.id}
          title={`Explained difference: ${row.about?.reference ?? 'the two agree now'}`}
        >
          {row.about ? (
            <BothSides item={row.about} links={false} />
          ) : (
            <p>
              The records agree by now. Refuse this explanation, because nothing is left to explain.
            </p>
          )}
          <div className="border-line mt-5 border-t pt-5">
            <ExplanationFacts item={row} />
          </div>
          <Decision
            action={decideExplanationAction}
            name="explanation"
            id={row.id}
            about={row.about?.reference ?? 'this difference'}
            mayDecide={row.mayDecide}
          >
            If you approve, the difference counts as explained. No amount changes, and it stays
            readable.
          </Decision>
        </Card>
      ))}
      {plans.map((row) => (
        <Card key={row.id} title={`Instalments for ${row.invoice}`}>
          <dl className={`${factGrid} mb-5`}>
            <Fact label="For">{row.beneficiary}</Fact>
            <Fact label="Balance">{formatMoney(row.totalMinor, row.currency)}</Fact>
            <Fact label="Asked by">
              {row.askedBy}, {formatDate(row.createdAt)}
            </Fact>
            <Fact label="Why">{row.reason}</Fact>
          </dl>
          <PlanParts plan={row} />
          <Decision
            action={decidePlanAction}
            name="plan"
            id={row.id}
            about={`instalments for ${row.invoice}`}
            mayDecide={!row.isRequester && !row.isOwn}
          >
            If you approve, the member can pay one part at a time. The membership still starts or
            renews only when everything is paid.
          </Decision>
        </Card>
      ))}
      <MoreWaiting
        shown={Math.max(corrections.length, closures.length, plans.length, explanations.length)}
      />
    </>
  );
}

function Decision({
  action,
  name,
  id,
  about,
  mayDecide,
  children,
}: {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  name: string;
  id: string;
  about: string;
  mayDecide: boolean;
  children: ReactNode;
}) {
  return (
    <div className="mt-6">
      {mayDecide ? (
        <ActionForm action={action} submit="Record the decision" about={`on ${about}`}>
          <input type="hidden" name={name} value={id} />
          <p>{children}</p>
          <SelectField label="Decision" name="decision" defaultValue="" required>
            <option value="" disabled>
              Choose
            </option>
            <option value="approved">Approve</option>
            <option value="returned">Refuse</option>
          </SelectField>
          <ReasonField />
        </ActionForm>
      ) : (
        <p>You asked for this or it is about you, so someone else must decide.</p>
      )}
    </div>
  );
}
