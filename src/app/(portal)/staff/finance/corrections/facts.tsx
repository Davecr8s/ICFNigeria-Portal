import Link from 'next/link';
import {
  closureFindingNames,
  correctionKindNames,
  correctionStateNames,
  correctionStateTones,
  exceptionNames,
} from '@/app/finance-words';
import { DownloadButton } from '@/app/files/download-button';
import { formatDate, formatTime } from '@/app/format';
import {
  formatMoney,
  type ClosureFinding,
  type CorrectionView,
  type ExceptionRow,
  type PlanView,
} from '@/modules/finance';
import { TextAreaField } from '@/ui/field';
import { Chip } from '@/ui/status';
import { Table } from '@/ui/table';
import { day, Fact } from '../../membership/members/request-card';

export const link = 'text-indigo inline-block py-1 font-semibold underline';
export const factGrid = 'grid gap-x-8 gap-y-4 sm:grid-cols-2';

type Evidence = { id: string; name: string; ready: boolean } | null;
export const EvidenceFile = ({ file }: { file: Evidence }) =>
  !file ? null : file.ready ? (
    <div className="mt-2">
      <DownloadButton fileId={file.id} name={file.name} />
    </div>
  ) : (
    <span className="text-muted block text-sm">{file.name} cannot be opened yet.</span>
  );

export const ReasonField = ({
  label = 'Reason',
  hint,
  name = 'reason',
}: {
  label?: string;
  hint?: string;
  name?: string;
}) => (
  <TextAreaField label={label} hint={hint} name={name} minLength={5} maxLength={1000} required />
);

export const CorrectionStatus = ({ item }: { item: Pick<CorrectionView, 'state'> }) => (
  <Chip tone={correctionStateTones[item.state]}>{correctionStateNames[item.state]}</Chip>
);

/** What someone asked for, who decided, and what happened outside the portal. */
export function CorrectionFacts({ item, links }: { item: CorrectionView; links: boolean }) {
  const money = (minor: bigint) => formatMoney(minor, item.currency);
  return (
    <dl className={factGrid}>
      <Fact label="Kind">{correctionKindNames[item.kind]}</Fact>
      <Fact label="Amount">
        {money(item.amountMinor)} of a payment of {money(item.paymentMinor)}
      </Fact>
      <Fact label="For">{item.beneficiary ?? 'Several people'}</Fact>
      <Fact label="Payment">
        {links ? (
          <Link
            href={`/staff/finance/accounts/payment?item=${encodeURIComponent(item.payment)}`}
            className={link}
          >
            {item.payment}
          </Link>
        ) : (
          item.payment
        )}
      </Fact>
      <Fact label="Invoice">{item.invoice ?? 'None'}</Fact>
      <Fact label="Asked by">
        {item.askedBy}, {formatTime(item.createdAt)}
      </Fact>
      <Fact label="Why">{item.reason}</Fact>
      <Fact label="Evidence">
        {item.evidence}
        <EvidenceFile file={item.file} />
      </Fact>
      {item.decidedBy && (
        <Fact label="Decision">
          {item.decidedBy}: {item.decisionReason}
        </Fact>
      )}
      {item.cancelReason && <Fact label="Why it was stopped">{item.cancelReason}</Fact>}
      {item.outsideReference && (
        <Fact label="Reference outside the portal">
          {item.outsideReference}
          {item.executedOn && `, ${day(item.executedOn)}`}
        </Fact>
      )}
      {item.kind === 'refund' && item.executedNote && (
        <Fact label="Evidence that it was made">
          {item.executedNote}
          <EvidenceFile file={item.executedFile} />
        </Fact>
      )}
      {item.postedAt && <Fact label="Recorded">{formatTime(item.postedAt)}</Fact>}
    </dl>
  );
}

const amount = (minor: bigint | null, currency: string | null) =>
  minor === null || !currency ? 'Not known' : formatMoney(minor, currency);

/** What was expected beside what arrived. The difference is always shown, never explained away. */
export function Comparison({ item }: { item: Omit<ExceptionRow, 'ownerId'> }) {
  const { expectedMinor, actualMinor } = item;
  const credit = item.why === 'credit';
  const comparable =
    !credit &&
    expectedMinor !== null &&
    actualMinor !== null &&
    item.expectedCurrency === item.actualCurrency;
  const gap = comparable ? actualMinor - expectedMinor : 0n;
  return (
    <dl className={factGrid}>
      <Fact label="Question">{exceptionNames[item.why]}</Fact>
      <Fact label="Payment reference">{item.reference ?? 'The notice named none'}</Fact>
      <Fact label="For">{item.beneficiary ?? 'Not known'}</Fact>
      <Fact label="Invoice">{item.invoice ?? 'Not known'}</Fact>
      <Fact label={credit ? 'The whole payment' : 'Amount asked for'}>
        {amount(expectedMinor, item.expectedCurrency)}
      </Fact>
      <Fact label={credit ? 'Credit not applied' : 'Amount the provider reported'}>
        {amount(actualMinor, item.actualCurrency)}
      </Fact>
      {comparable && gap !== 0n && (
        <Fact label="Difference">
          {formatMoney(gap < 0n ? -gap : gap, item.expectedCurrency!)} {gap > 0n ? 'more' : 'less'}{' '}
          than asked for
        </Fact>
      )}
      <Fact label="Since">{formatTime(item.since)}</Fact>
    </dl>
  );
}

export function ClosureFacts({
  item,
}: {
  item: {
    finding: ClosureFinding;
    reason: string;
    evidence: string;
    outsideReference: string | null;
    askedBy: string;
    createdAt: Date;
    file: Evidence;
  };
}) {
  return (
    <dl className={factGrid}>
      <Fact label="What was found">{closureFindingNames[item.finding]}</Fact>
      {item.outsideReference && (
        <Fact label="Reference outside the portal">{item.outsideReference}</Fact>
      )}
      <Fact label="Why">{item.reason}</Fact>
      <Fact label="Evidence">
        {item.evidence}
        <EvidenceFile file={item.file} />
      </Fact>
      <Fact label="Asked by">
        {item.askedBy}, {formatDate(item.createdAt)}
      </Fact>
    </dl>
  );
}

export function PlanParts({ plan }: { plan: PlanView }) {
  return (
    <Table
      caption={`Parts for ${plan.invoice}`}
      rows={plan.parts}
      rowKey={(part) => String(part.position)}
      empty="No parts"
      columns={[
        { header: 'Part', cell: (part) => part.position },
        { header: 'Due', cell: (part) => day(part.dueOn) },
        {
          header: 'Amount',
          numeric: true,
          cell: (part) => formatMoney(part.amountMinor, plan.currency),
        },
        // Only while the arrangement is in force.
        ...(plan.state === 'approved'
          ? [
              {
                header: 'Still to pay',
                numeric: true,
                cell: (part: PlanView['parts'][number]) =>
                  part.leftMinor === null
                    ? 'More is owed than was agreed'
                    : formatMoney(part.leftMinor, plan.currency),
              },
            ]
          : []),
      ]}
    />
  );
}
