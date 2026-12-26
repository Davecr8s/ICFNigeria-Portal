import type { Metadata } from 'next';
import Link from 'next/link';
import { ActionForm } from '@/app/action-form';
import { evidenceSortNames, transferStateNames, transferStateTones } from '@/app/finance-words';
import { formatTime } from '@/app/format';
import { accessTo, labelOf } from '@/app/routes';
import {
  findOpenInvoices,
  formatMoney,
  getTransfer,
  listEvidence,
  listPreparers,
  listTransfers,
  mostShares,
  openInvoicesFor,
  transferFilters,
  transferPageSize,
  transfersOpen,
  type EvidenceItem,
  type OpenInvoice,
  type TransferView,
} from '@/modules/finance';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { mostShown } from '@/platform/limits';
import { decide } from '@/platform/permissions/policy';
import { Button, buttonClass } from '@/ui/button';
import { Card } from '@/ui/card';
import { Checkbox, Field, SelectField } from '@/ui/field';
import { PageState } from '@/ui/page-state';
import { Queue } from '@/ui/queue';
import { queueHref, readQueueState, type SearchParams } from '@/ui/queue-state';
import { Alert, Chip } from '@/ui/status';
import { Table } from '@/ui/table';
import { day } from '../../membership/members/request-card';
import { link, ReasonField } from '../corrections/facts';
import {
  assignTransferAction,
  markPayoutAction,
  proposeMatchAction,
  unmarkPayoutAction,
  withdrawMatchAction,
} from './actions';
import { BankFacts, MatchFacts, MatchStatus } from './facts';

const path = '/staff/finance/transfers';
export const metadata: Metadata = { title: labelOf(path) };

const Closed = () =>
  transfersOpen() ? null : (
    <Alert tone="info" title="Bank transfers are closed">
      They open once ICF Nigeria has ratified who proposes and who approves (D08, D27).
    </Alert>
  );
const list = (value: string | string[] | undefined) =>
  [value ?? []].flat().filter((one) => /^[\w-]{3,40}$/.test(one));

export default async function TransfersPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const actor = await requirePermission(...accessTo(path));
  const db = getDatabase();
  const params = await searchParams;
  const state = readQueueState(params, transferFilters);
  if (state.item) {
    const item = await getTransfer(db, actor, state.item);
    const back = (
      <p>
        <Link href={queueHref(path, state, { item: undefined })} className={link}>
          Back to the list
        </Link>
      </p>
    );
    if (!item)
      return (
        <>
          {back}
          <h1 className="text-title">{labelOf(path)}</h1>
          <PageState kind="empty" title="There is no such transfer" />
        </>
      );
    const open = item.state === 'unallocated' || item.state === 'returned';
    const assigned = item.assignments[0];
    const mayPropose =
      decide(actor, 'transfer:propose') === 'allowed' &&
      transfersOpen() &&
      open &&
      !item.online &&
      (!assigned || assigned.isYou);
    const manages = decide(actor, 'transfer:manage') === 'allowed' && transfersOpen();
    const find = typeof params.find === 'string' ? params.find.slice(0, 100) : '';
    const chosen = [...new Set(list(params.add))].slice(0, mostShares);
    return (
      <>
        {back}
        <h1 className="text-title">
          Transfer of {formatMoney(item.amountMinor, item.currency)}, {day(item.bookedOn)}
        </h1>
        <Closed />
        <Card
          title="The bank's own line"
          status={
            <Chip tone={transferStateTones[item.state]}>{transferStateNames[item.state]}</Chip>
          }
        >
          <BankFacts item={item} />
          <p className="text-muted mt-4">Account: {item.account}</p>
          {item.payment && (
            <p className="mt-2">
              {decide(actor, 'ledger:view') === 'allowed' ? (
                <Link
                  href={`/staff/finance/accounts/payment?item=${encodeURIComponent(item.payment)}`}
                  className={link}
                >
                  Recorded as payment {item.payment}
                </Link>
              ) : (
                `Recorded as payment ${item.payment}`
              )}
            </p>
          )}
        </Card>
        <Warnings item={item} />
        {[...item.versions].reverse().map((match) => (
          <Card
            key={match.id}
            title={`Proposal, version ${match.version}`}
            status={<MatchStatus match={match} />}
          >
            <MatchFacts match={match} />
            {match.state === 'waiting' && match.isRequester && (
              <div className="mt-6">
                <ActionForm
                  action={withdrawMatchAction}
                  submit="Withdraw this proposal"
                  variant="secondary"
                >
                  <input type="hidden" name="match" value={match.id} />
                </ActionForm>
              </div>
            )}
          </Card>
        ))}
        {mayPropose && (
          <Propose
            item={item}
            find={find}
            found={await findOpenInvoices(db, actor, find)}
            chosen={await openInvoicesFor(db, actor, chosen)}
            evidence={await listEvidence(db, actor)}
          />
        )}
        {open && assigned && !assigned.isYou && decide(actor, 'transfer:propose') === 'allowed' && (
          <Alert tone="info" title={`${assigned.to} works on this transfer`}>
            The Finance Director can give it to somebody else.
          </Alert>
        )}
        {manages && (open || item.state === 'waiting') && (
          <Assign item={item} people={await listPreparers(db, actor)} />
        )}
        {item.assignments.length > 0 && (
          <Table
            caption="Who worked on it"
            rows={item.assignments}
            rowKey={(row) => row.id}
            empty=""
            columns={[
              { header: 'Given to', cell: (row) => row.to },
              { header: 'By', cell: (row) => row.by },
              { header: 'When', cell: (row) => formatTime(row.createdAt) },
              { header: 'Why', cell: (row) => row.reason },
            ]}
          />
        )}
        {manages && open && (
          <Card title="This is a payout of the payment provider">
            <p className="mb-4 max-w-prose">
              A payout holds online payments that are already recorded one by one. Marked, it leaves
              the list, and nobody can match it to an invoice. You can undo this.
            </p>
            <ActionForm action={markPayoutAction} submit="Mark as a payout" variant="secondary">
              <input type="hidden" name="transfer" value={item.id} />
              <ReasonField label="How you know that it is a payout" />
            </ActionForm>
          </Card>
        )}
        {item.marks.length > 0 && (
          <Card title="Marked as a payout">
            <ul className="grid gap-2">
              {item.marks.map((mark) => (
                <li key={mark.id}>
                  {mark.by}, {formatTime(mark.createdAt)}: {mark.reason}
                  {mark.endedAt && ` Undone ${formatTime(mark.endedAt)}: ${mark.endReason}`}
                </li>
              ))}
            </ul>
            {manages && item.marks.some((mark) => !mark.endedAt) && (
              <div className="mt-6">
                <ActionForm action={unmarkPayoutAction} submit="Undo this" variant="secondary">
                  <input type="hidden" name="transfer" value={item.id} />
                  <ReasonField label="Why it is not a payout" />
                </ActionForm>
              </div>
            )}
          </Card>
        )}
      </>
    );
  }
  const { rows, total } = await listTransfers(db, actor, state);
  return (
    <>
      <p>
        <Link href="/staff/finance" className={link}>
          Back to Finance
        </Link>
      </p>
      <h1 className="text-title">{labelOf(path)}</h1>
      <p className="max-w-prose">
        Every amount that the bank says came in. A transfer stays unallocated until somebody
        proposes whose money it is, with evidence, and two other people approve. The portal never
        matches one by itself.
      </p>
      <Closed />
      <Queue
        path={path}
        title="Transfers"
        state={state}
        statuses={transferFilters}
        rows={rows}
        total={total}
        pageSize={transferPageSize}
        rowKey={(row) => row.id}
        // Several lines can have no reference, and each link needs a name of its own.
        rowName={(row) =>
          row.bankReference ?? `No reference, ${formatMoney(row.amountMinor, row.currency)}`
        }
        columns={[
          { header: 'Day', cell: (row) => day(row.bookedOn) },
          { header: 'What the bank wrote', cell: (row) => row.narration },
          {
            header: 'Amount',
            numeric: true,
            cell: (row) => (
              <span className="whitespace-nowrap">
                {formatMoney(row.amountMinor, row.currency)}
              </span>
            ),
          },
          { header: 'With', cell: (row) => row.assigned ?? 'Nobody' },
          {
            header: 'Status',
            cell: (row) => (
              <Chip tone={transferStateTones[row.state]}>{transferStateNames[row.state]}</Chip>
            ),
          },
        ]}
        nothingYet="No bank statement was added yet"
      />
    </>
  );
}

function Warnings({ item }: { item: TransferView }) {
  if (item.state === 'recorded' || item.state === 'payout' || item.state === 'register')
    return null;
  return (
    <>
      {item.online && (
        <Alert tone="danger" title="This belongs to an online payment">
          The bank text names {item.online}. That payment is followed under Online payments, so this
          line cannot be matched again.
        </Alert>
      )}
      {item.lookalikes.length > 0 && (
        <Alert tone="warning" title="Another line looks like the same money">
          <ul>
            {item.lookalikes.map((one, index) => (
              <li key={index}>
                {day(one.bookedOn)}, reference {one.reference ?? 'none'},{' '}
                {one.sameAmount ? 'the same amount' : 'another amount'}
              </li>
            ))}
          </ul>
          Find out whether money really arrived twice.
        </Alert>
      )}
      {item.named.length > 0 && (
        <Alert tone="info" title="The bank text names an invoice">
          {item.named.join(', ')}. This is only a hint. Check it against the evidence.
        </Alert>
      )}
    </>
  );
}

function Assign({ item, people }: { item: TransferView; people: { id: string; name: string }[] }) {
  return (
    <Card title="Give it to somebody">
      {people.length === 0 ? (
        <p>
          Nobody has the Finance support role yet. The President or the Secretary can ask for it.
        </p>
      ) : (
        <ActionForm
          action={assignTransferAction}
          submit="Give it to this person"
          variant="secondary"
        >
          <input type="hidden" name="transfer" value={item.id} />
          <SelectField label="Person" name="person" defaultValue="" required>
            <option value="" disabled>
              Choose
            </option>
            {people.map((person) => (
              <option key={person.id} value={person.id}>
                {person.name}
              </option>
            ))}
          </SelectField>
          <ReasonField />
        </ActionForm>
      )}
    </Card>
  );
}

function Propose({
  item,
  find,
  found,
  chosen,
  evidence,
}: {
  item: TransferView;
  find: string;
  found: OpenInvoice[];
  chosen: OpenInvoice[];
  evidence: EvidenceItem[];
}) {
  const references = chosen.map((one) => one.reference);
  const href = (add: string[]) => {
    const query = new URLSearchParams({ item: item.id });
    if (find) query.set('find', find);
    for (const one of add) query.append('add', one);
    return `${path}?${query.toString()}#propose`;
  };
  const last = item.versions.at(-1);
  return (
    <div id="propose" className="grid gap-6">
      <Card title="Find the invoices">
        <form action={path} className="grid items-end gap-4 sm:grid-cols-[minmax(0,1fr)_auto]">
          <input type="hidden" name="item" value={item.id} />
          {references.map((one) => (
            <input key={one} type="hidden" name="add" value={one} />
          ))}
          <Field
            label="Invoice number, member, Chapter ID or payer"
            name="find"
            type="search"
            minLength={2}
            maxLength={100}
            defaultValue={find}
          />
          <Button type="submit" variant="secondary">
            Find
          </Button>
        </form>
        {find && (
          <div className="mt-5">
            <Table
              caption="Invoices that still owe something"
              rows={found.filter((one) => !references.includes(one.reference))}
              rowKey={(row) => row.reference}
              empty="No other open invoice fits"
              columns={[
                { header: 'Invoice', cell: (row) => row.reference },
                { header: 'For', cell: (row) => `${row.beneficiary}, ${row.chapterId ?? 'no ID'}` },
                { header: 'Purpose', cell: (row) => row.purpose },
                {
                  header: 'Owes',
                  numeric: true,
                  cell: (row) => formatMoney(row.balanceMinor, row.currency),
                },
                {
                  header: 'Choose',
                  cell: (row) => (
                    <Link
                      href={href([...references, row.reference])}
                      scroll={false}
                      className={link}
                    >
                      Add<span className="sr-only"> {row.reference}</span>
                    </Link>
                  ),
                },
              ]}
            />
          </div>
        )}
      </Card>
      <Card title={last ? 'Propose a new version' : 'Propose whose money this is'}>
        {chosen.length === 0 ? (
          <p>Find and add at least one invoice first.</p>
        ) : (
          <ActionForm action={proposeMatchAction} submit="Send for both approvals">
            <input type="hidden" name="transfer" value={item.id} />
            <input type="hidden" name="version" value={last?.version ?? 0} />
            <p>
              The shares and the credit must add up to{' '}
              {formatMoney(item.amountMinor, item.currency)} exactly.
            </p>
            {chosen.map((one) => (
              <fieldset key={one.reference} className="border-line grid gap-2 border-b pb-4">
                <legend className="text-ink font-semibold">
                  {one.reference} for {one.beneficiary}
                </legend>
                <p>
                  {one.purpose}. Owes {formatMoney(one.balanceMinor, one.currency)}
                  {one.inParts ? ', and may be paid in parts' : ', to be paid whole'}.
                </p>
                <input type="hidden" name="invoice" value={one.reference} />
                <Field
                  label={`Share for ${one.reference}, in naira`}
                  name="amount"
                  inputMode="decimal"
                  autoComplete="off"
                  required
                />
                <p>
                  <Link
                    href={href(references.filter((other) => other !== one.reference))}
                    scroll={false}
                    className={link}
                  >
                    Remove<span className="sr-only"> {one.reference}</span>
                  </Link>
                </p>
              </fieldset>
            ))}
            <Field
              label="Kept as credit, in naira"
              hint="Only what no invoice needs. Leave empty if nothing is left."
              name="credit"
              inputMode="decimal"
              autoComplete="off"
            />
            <SelectField label="Who paid" name="payerKind" defaultValue="" required>
              <option value="" disabled>
                Choose
              </option>
              <option value="organisation">A company or organisation</option>
              <option value="person">A person</option>
            </SelectField>
            <Field
              label="Name of the payer"
              name="payerName"
              minLength={2}
              maxLength={120}
              autoComplete="off"
              required
            />
            <fieldset className="grid gap-1">
              <legend className="text-ink font-semibold">Evidence</legend>
              {evidence.length === 0 && <p>No evidence was added yet.</p>}
              {evidence.length >= mostShown && <p>Only the newest {mostShown} are shown here.</p>}
              {evidence.map((one) => (
                <Checkbox
                  key={one.id}
                  name="evidence"
                  value={one.id}
                  label={`${one.reference}: ${evidenceSortNames[one.kind]}, ${one.payerName}, ${formatMoney(one.amountMinor, one.currency)}, ${day(one.paidOn)}`}
                />
              ))}
            </fieldset>
            <p>
              <Link href="/staff/finance/evidence" className={buttonClass('secondary')}>
                Add evidence
              </Link>
            </p>
            <ReasonField
              label="How the evidence shows it"
              name="explanation"
              hint="A similar name alone is not enough. Leave out account numbers."
            />
            <ReasonField />
            {item.lookalikes.length > 0 && (
              <ReasonField
                label="Why this is not the same money as the similar line"
                name="duplicateNote"
              />
            )}
          </ActionForm>
        )}
      </Card>
    </div>
  );
}
