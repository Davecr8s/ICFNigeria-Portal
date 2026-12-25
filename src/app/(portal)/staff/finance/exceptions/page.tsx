import type { Metadata } from 'next';
import Link from 'next/link';
import { ActionForm } from '@/app/action-form';
import { UploadForm } from '@/app/files/upload-form';
import { closureFindingNames, exceptionNames, noticeHoldWords } from '@/app/finance-words';
import { formatDate } from '@/app/format';
import { accessTo, labelOf } from '@/app/routes';
import {
  correctionsOpen,
  exceptionFilters,
  exceptionPageSize,
  formatMoney,
  getException,
  listExceptions,
  type ExceptionReason,
  type ExceptionView,
} from '@/modules/finance';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { buttonClass } from '@/ui/button';
import { Card } from '@/ui/card';
import { Field, SelectField } from '@/ui/field';
import { PageState } from '@/ui/page-state';
import { Queue } from '@/ui/queue';
import { queueHref, readQueueState, type SearchParams } from '@/ui/queue-state';
import { Alert, Chip } from '@/ui/status';
import {
  recordHeldAction,
  requestClosureAction,
  resolveNoticeAction,
  withdrawClosureAction,
} from '../corrections/actions';
import { ClosureFacts, Comparison, link, ReasonField } from '../corrections/facts';

const path = '/staff/finance/exceptions';
export const metadata: Metadata = { title: labelOf(path) };

const words: Record<ExceptionReason, string> = {
  ...noticeHoldWords,
  mismatched:
    'The provider reported another amount or currency than the invoice. It cannot be recorded, and the member cannot pay this invoice online until the question is closed.',
  credit:
    'This money was received, but no invoice has it. It stays visible here until it is refunded. It cannot be moved to another invoice.',
};

export default async function ExceptionsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const actor = await requirePermission(...accessTo(path));
  const state = readQueueState(await searchParams, exceptionFilters);
  if (state.item) {
    const item = await getException(getDatabase(), actor, state.item);
    return (
      <>
        <p>
          <Link href={queueHref(path, state, { item: undefined })} className={link}>
            Back to the list
          </Link>
        </p>
        <h1 className="text-title">{item ? exceptionNames[item.why] : 'Money to check'}</h1>
        {item ? (
          <Exception item={item} />
        ) : (
          <PageState kind="empty" title="This was dealt with, or does not exist" />
        )}
      </>
    );
  }
  const { rows, total } = await listExceptions(getDatabase(), actor, state);
  return (
    <>
      <p>
        <Link href="/staff/finance" className={link}>
          Back to Finance
        </Link>
      </p>
      <h1 className="text-title">{labelOf(path)}</h1>
      <p className="max-w-prose">
        Money and notices that do not fit an invoice. Nothing here is matched by force: each one
        waits until a person explains it.
      </p>
      <Queue
        path={path}
        title="Money to check"
        state={state}
        statuses={exceptionFilters}
        rows={rows}
        total={total}
        pageSize={exceptionPageSize}
        rowKey={(row) => row.id}
        rowName={(row) => row.reference ?? 'No reference'}
        columns={[
          { header: 'Question', cell: (row) => exceptionNames[row.why] },
          { header: 'For', cell: (row) => row.beneficiary ?? 'Not known' },
          {
            header: 'Amount',
            numeric: true,
            cell: (row) =>
              row.actualMinor !== null && row.actualCurrency
                ? formatMoney(row.actualMinor, row.actualCurrency)
                : 'Not known',
          },
          { header: 'Since', cell: (row) => formatDate(row.since) },
          {
            header: 'Status',
            cell: (row) =>
              row.waiting ? (
                <Chip tone="info">Waiting for approval</Chip>
              ) : (
                <Chip tone="warning">To check</Chip>
              ),
          },
        ]}
        nothingYet="There is nothing to check"
      />
    </>
  );
}

function Exception({ item }: { item: ExceptionView }) {
  const open = item.closures.find((one) => one.state === 'waiting');
  const mayAct = correctionsOpen() && !item.isOwn && !item.waiting;
  const extra = item.why === 'over_balance' || item.why === 'not_issued';
  const settled = item.why === 'correction' && item.answered;
  return (
    <>
      <Alert tone="warning" title="This needs a person">
        {words[item.why]}
      </Alert>
      {!correctionsOpen() && (
        <Alert tone="info" title="Corrections are closed">
          They open once ICF Nigeria has approved its rules for extra money and refunds (D07).
        </Alert>
      )}
      <Card title="Expected and received">
        <Comparison item={item} />
      </Card>
      {item.closures.map((one) => (
        <Card
          key={one.id}
          title="Asked to close this question"
          status={
            one.state === 'waiting' ? (
              <Chip tone="warning">Waiting for approval</Chip>
            ) : (
              <Chip tone="neutral">Refused or withdrawn</Chip>
            )
          }
        >
          <ClosureFacts item={one} />
          {one === open && one.isRequester && (
            <div className="mt-6">
              <ActionForm
                action={withdrawClosureAction}
                submit="Withdraw the request"
                variant="secondary"
              >
                <input type="hidden" name="closure" value={one.id} />
              </ActionForm>
            </div>
          )}
        </Card>
      ))}
      {item.why === 'credit' && item.reference && (
        <p>
          <Link
            href={`/staff/finance/accounts/payment?item=${encodeURIComponent(item.reference)}`}
            className={buttonClass('secondary')}
          >
            Open the payment
          </Link>
        </p>
      )}
      {mayAct && extra && (
        <Card title="Record this money as received">
          <p className="mb-4 max-w-prose">
            Whatever the invoice still owes is settled first. The rest is shown as credit, and can
            be refunded after approval. You cannot undo this step, only correct it afterwards.
          </p>
          <ActionForm action={recordHeldAction} submit="Record as received">
            <input type="hidden" name="attempt" value={item.id} />
            <input type="hidden" name="reference" value={item.reference ?? ''} />
            <ReasonField />
          </ActionForm>
        </Card>
      )}
      {mayAct && settled && (
        <Card title="A correction was already recorded">
          <p className="mb-4 max-w-prose">
            Check that this notice is about that same correction. If it is about another one, ask
            for a new correction of the payment instead.
          </p>
          <ActionForm action={resolveNoticeAction} submit="It is about that correction">
            <input type="hidden" name="id" value={item.id} />
            <ReasonField />
          </ActionForm>
        </Card>
      )}
      {mayAct && !extra && !settled && item.why !== 'credit' && (
        <Card title="Close this question">
          <p className="mb-4 max-w-prose">
            {item.why === 'correction'
              ? 'If money really goes back, ask for a refund or a chargeback on the page of the payment. That closes this notice too. Close it here only if nothing happened to the money.'
              : 'Find out at the provider or the bank what became of it. Closing never records money, and the President must agree.'}
          </p>
          <UploadForm
            kind="finance_evidence"
            attach={requestClosureAction}
            added="The President has been asked to decide."
            submit="Ask to close it"
            optional
          >
            <input type="hidden" name="id" value={item.id} />
            <SelectField label="What you found" name="finding" defaultValue="" required>
              <option value="" disabled>
                Choose
              </option>
              {Object.entries(closureFindingNames).map(([value, name]) => (
                <option key={value} value={value}>
                  {name}
                </option>
              ))}
            </SelectField>
            <Field
              label="Reference outside the portal"
              hint="Needed when the money was returned."
              name="reference"
              maxLength={100}
              autoComplete="off"
            />
            <ReasonField label="Why it can be closed" />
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
