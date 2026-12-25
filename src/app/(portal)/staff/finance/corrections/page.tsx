import type { Metadata } from 'next';
import Link from 'next/link';
import { ActionForm } from '@/app/action-form';
import { UploadForm } from '@/app/files/upload-form';
import { correctionKindNames } from '@/app/finance-words';
import { accessTo, labelOf } from '@/app/routes';
import {
  correctionFilters,
  correctionPageSize,
  correctionsOpen,
  formatMoney,
  getCorrection,
  listCorrections,
  type CorrectionView,
} from '@/modules/finance';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { recentlyConfirmed } from '@/platform/permissions/policy';
import { buttonClass } from '@/ui/button';
import { Card } from '@/ui/card';
import { Field } from '@/ui/field';
import { PageState } from '@/ui/page-state';
import { Queue } from '@/ui/queue';
import { queueHref, readQueueState, type SearchParams } from '@/ui/queue-state';
import { Alert } from '@/ui/status';
import { cancelRefundAction, recordRefundAction, withdrawCorrectionAction } from './actions';
import { CorrectionFacts, CorrectionStatus, link, ReasonField } from './facts';

const path = '/staff/finance/corrections';
export const metadata: Metadata = { title: labelOf(path) };

export default async function CorrectionsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const actor = await requirePermission(...accessTo(path));
  const state = readQueueState(await searchParams, correctionFilters);
  if (state.item) {
    const item = await getCorrection(getDatabase(), actor, state.item);
    return (
      <>
        <p>
          <Link href={queueHref(path, state, { item: undefined })} className={link}>
            Back to the list
          </Link>
        </p>
        <h1 className="text-title wrap-anywhere">
          {item ? `${correctionKindNames[item.kind]} ${item.reference}` : 'Correction'}
        </h1>
        {item ? (
          <Correction item={item} confirmed={recentlyConfirmed(actor)} />
        ) : (
          <PageState kind="empty" title="It does not exist" />
        )}
      </>
    );
  }
  const { rows, total } = await listCorrections(getDatabase(), actor, state);
  return (
    <>
      <p>
        <Link href="/staff/finance" className={link}>
          Back to Finance
        </Link>
      </p>
      <h1 className="text-title">{labelOf(path)}</h1>
      <Alert tone="info" title="The portal never sends money">
        Someone at ICF Nigeria makes an approved refund at the bank or the payment provider. Record
        it here afterwards. The balance changes only then.
      </Alert>
      <Queue
        path={path}
        title="Corrections"
        state={state}
        statuses={correctionFilters}
        rows={rows}
        total={total}
        pageSize={correctionPageSize}
        rowKey={(row) => row.reference}
        rowName={(row) => row.reference}
        columns={[
          { header: 'Kind', cell: (row) => correctionKindNames[row.kind] },
          { header: 'For', cell: (row) => row.beneficiary ?? 'Several people' },
          {
            header: 'Amount',
            numeric: true,
            cell: (row) => formatMoney(row.amountMinor, row.currency),
          },
          { header: 'Status', cell: (row) => <CorrectionStatus item={row} /> },
        ]}
        nothingYet="Nobody has asked for a correction yet. Ask from the page of a recorded payment"
      />
    </>
  );
}

function Correction({ item, confirmed }: { item: CorrectionView; confirmed: boolean }) {
  const id = <input type="hidden" name="correction" value={item.id} />;
  const toMake = item.state === 'approved' && !item.isOwn;
  return (
    <>
      <Card title="Details" status={<CorrectionStatus item={item} />}>
        <CorrectionFacts item={item} links />
        {item.state === 'waiting' && item.isRequester && (
          <div className="mt-6">
            <ActionForm
              action={withdrawCorrectionAction}
              submit="Withdraw the request"
              variant="secondary"
            >
              {id}
            </ActionForm>
          </div>
        )}
      </Card>
      {toMake && correctionsOpen() && (
        <Card title="Record the refund">
          <p className="mb-4 max-w-prose">
            First return {formatMoney(item.amountMinor, item.currency)} at the bank or the payment
            provider. Then record it here with the reference that they gave.
          </p>
          {confirmed ? (
            <UploadForm
              kind="finance_evidence"
              attach={recordRefundAction}
              added="Recorded. The balance has changed."
              submit="Record that the refund was made"
              optional
            >
              {id}
              <Field
                label="Reference of the refund"
                hint="From the bank or the payment provider. Each can be used once."
                name="reference"
                maxLength={100}
                autoComplete="off"
                required
              />
              <Field label="Day it was made" name="happenedOn" type="date" required />
              <ReasonField
                label="Evidence"
                name="evidence"
                hint="Where you saw that it was made. Leave out account and card numbers."
              />
            </UploadForm>
          ) : (
            <Link
              href={`/account/confirm?next=${encodeURIComponent(`${path}?item=${item.reference}`)}`}
              className={buttonClass('primary')}
            >
              Confirm that it is you first
            </Link>
          )}
        </Card>
      )}
      {toMake && (
        <Card title="Stop this refund">
          <p className="mb-4 max-w-prose">
            Only if the money was not sent and will not be. The balance stays as it is.
          </p>
          <ActionForm action={cancelRefundAction} submit="Stop the refund" variant="danger">
            {id}
            <ReasonField />
          </ActionForm>
        </Card>
      )}
    </>
  );
}
