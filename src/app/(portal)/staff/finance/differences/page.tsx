import type { Metadata } from 'next';
import Link from 'next/link';
import { ActionForm } from '@/app/action-form';
import { UploadForm } from '@/app/files/upload-form';
import { accessTo, labelOf } from '@/app/routes';
import {
  differenceFilters,
  differenceNames,
  differencePageSize,
  formatMoney,
  getDifference,
  listDifferences,
  reconciliationOpen,
  type DifferenceRow,
  type DifferenceView,
} from '@/modules/finance';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { Card } from '@/ui/card';
import { PageState } from '@/ui/page-state';
import { Queue } from '@/ui/queue';
import { queueHref, readQueueState, type SearchParams } from '@/ui/queue-state';
import { Alert, Chip } from '@/ui/status';
import { day } from '../../membership/members/request-card';
import { link, ReasonField } from '../corrections/facts';
import { explainAction, withdrawExplanationAction } from '../payouts/actions';
import { BothSides, ExplanationFacts, ReconciliationClosed } from '../payouts/facts';

const path = '/staff/finance/differences';
export const metadata: Metadata = { title: labelOf(path) };

const StateChip = ({ state }: { state: DifferenceRow['state'] }) =>
  state === 'explained' ? (
    <Chip tone="success">Explained</Chip>
  ) : state === 'waiting' ? (
    <Chip tone="info">Waiting for approval</Chip>
  ) : (
    <Chip tone="warning">To explain</Chip>
  );

export default async function DifferencesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const actor = await requirePermission(...accessTo(path));
  const state = readQueueState(await searchParams, differenceFilters);
  if (state.item) {
    const item = await getDifference(getDatabase(), actor, state.item);
    return (
      <>
        <p>
          <Link href={queueHref(path, state, { item: undefined })} className={link}>
            Back to the list
          </Link>
        </p>
        <h1 className="text-title">{item ? differenceNames[item.kind] : labelOf(path)}</h1>
        {item ? (
          <Difference item={item} />
        ) : (
          <PageState kind="empty" title="The two agree now, or this does not exist" />
        )}
      </>
    );
  }
  const { rows, total } = await listDifferences(getDatabase(), actor, state);
  return (
    <>
      <p className="flex flex-wrap gap-x-8">
        <Link href="/staff/finance" className={link}>
          Back to Finance
        </Link>
        <Link href="/staff/finance/payouts" className={link}>
          {labelOf('/staff/finance/payouts')}
        </Link>
      </p>
      <h1 className="text-title">{labelOf(path)}</h1>
      <p className="max-w-prose">
        Where the portal, the payment provider and the bank do not say the same. A difference goes
        away by itself once the records agree. Otherwise it needs an explanation that a second
        person accepts. No amount is changed to make it fit.
      </p>
      <ReconciliationClosed />
      <Queue
        path={path}
        title="Differences"
        state={state}
        statuses={differenceFilters}
        rows={rows}
        total={total}
        pageSize={differencePageSize}
        rowKey={(row) => row.id}
        rowName={(row) => row.reference ?? 'No reference'}
        columns={[
          { header: 'What differs', cell: (row) => differenceNames[row.kind] },
          { header: 'For', cell: (row) => row.beneficiary ?? 'Not known' },
          { header: 'Day', cell: (row) => day(row.day) },
          {
            header: 'Amount',
            numeric: true,
            cell: (row) => (
              <span className="whitespace-nowrap">
                {formatMoney(
                  (row.actualMinor ?? row.expectedMinor)!,
                  (row.actualCurrency ?? row.expectedCurrency)!,
                )}
              </span>
            ),
          },
          { header: 'Status', cell: (row) => <StateChip state={row.state} /> },
        ]}
        nothingYet="Everything agrees"
      />
    </>
  );
}

function Difference({ item }: { item: DifferenceView }) {
  return (
    <>
      <ReconciliationClosed />
      <Card title="Both sides" status={<StateChip state={item.state} />}>
        <BothSides item={item} links />
      </Card>
      {item.isOwn && item.state === 'open' && (
        <Alert tone="info" title="This is about your own payment">
          Someone else must explain it.
        </Alert>
      )}
      {item.explanations.map((one) => (
        <Card
          key={one.id}
          title={one.kind === item.kind ? 'Explanation' : 'Explanation of an earlier difference'}
          status={
            one.state === 'waiting' ? (
              <Chip tone="info">Waiting for approval</Chip>
            ) : one.state === 'approved' ? (
              <Chip tone="success">Accepted</Chip>
            ) : (
              <Chip tone="neutral">Refused or withdrawn</Chip>
            )
          }
        >
          <ExplanationFacts item={one} />
          {one.state === 'waiting' && one.isRequester && (
            <div className="mt-6">
              <ActionForm action={withdrawExplanationAction} submit="Withdraw" variant="secondary">
                <input type="hidden" name="explanation" value={one.id} />
              </ActionForm>
            </div>
          )}
        </Card>
      ))}
      {item.state === 'open' && !item.isOwn && reconciliationOpen() && (
        <Card title="Explain this difference">
          <p className="mb-4 max-w-prose">
            Do this only when the records themselves cannot be put right. The President must accept
            it, and the difference stays readable.
          </p>
          <UploadForm
            kind="finance_evidence"
            attach={explainAction}
            added="The President has been asked to decide."
            submit="Send the explanation"
            optional
          >
            <input type="hidden" name="id" value={item.id} />
            <ReasonField label="Why they differ" />
            <ReasonField
              label="Evidence"
              name="evidence"
              hint="Where you saw this. Leave out account and card numbers."
            />
          </UploadForm>
        </Card>
      )}
    </>
  );
}
