import Link from 'next/link';
import { differenceWords } from '@/app/finance-words';
import { formatDate } from '@/app/format';
import {
  formatMoney,
  reconciliationOpen,
  type DifferenceRow,
  type WaitingExplanation,
} from '@/modules/finance';
import { Alert } from '@/ui/status';
import { day, Fact } from '../../membership/members/request-card';
import { EvidenceFile, factGrid, link } from '../corrections/facts';

export const providerName = (name: string) => (name === 'mock' ? 'Practice, no real money' : name);

export const ReconciliationClosed = () =>
  reconciliationOpen() ? null : (
    <Alert tone="info" title="Payouts and differences are closed">
      You can read what is here. They open once ICF Nigeria has named who agrees to a difference
      (D30).
    </Alert>
  );

const amount = (minor: bigint | null, currency: string | null, on: string | null) =>
  minor === null || !currency
    ? 'Nothing'
    : `${formatMoney(minor, currency)}${on ? `, ${day(on)}` : ''}`;

/** Both sides, next to each other. Neither is ever changed to fit the other. */
export function BothSides({
  item,
  links,
}: {
  item: Omit<DifferenceRow, 'owners'>;
  links: boolean;
}) {
  const atBank = item.kind === 'payout_missing' || item.kind === 'bank_unknown';
  return (
    <>
      <p className="mb-5 max-w-prose">{differenceWords[item.kind]}</p>
      <dl className={factGrid}>
        <Fact label={item.kind === 'payout_missing' ? 'In the payout report' : 'In the portal'}>
          {amount(item.expectedMinor, item.expectedCurrency, item.expectedDay)}
        </Fact>
        <Fact label={atBank ? 'In the bank' : 'In the payout report'}>
          {amount(item.actualMinor, item.actualCurrency, item.actualDay)}
        </Fact>
        <Fact label="Reference">{item.reference ?? 'None'}</Fact>
        {item.beneficiary && <Fact label="For">{item.beneficiary}</Fact>}
        {item.payout && (
          <Fact label="Payout">
            {links ? (
              <Link href={`/staff/finance/payouts?item=${item.payoutId}`} className={link}>
                {item.payout}
              </Link>
            ) : (
              item.payout
            )}
          </Fact>
        )}
        {item.attempt && (
          <Fact label="Online payment with this reference">
            {links && item.reference ? (
              <Link
                href={`/staff/finance/payments?item=${encodeURIComponent(item.reference)}`}
                className={link}
              >
                Started, but not recorded as received
              </Link>
            ) : (
              'Started, but not recorded as received'
            )}
          </Fact>
        )}
      </dl>
    </>
  );
}

export const ExplanationFacts = ({
  item,
}: {
  item: Pick<WaitingExplanation, 'reason' | 'evidence' | 'file' | 'askedBy' | 'createdAt'> & {
    decidedBy?: string | null;
    decisionReason?: string | null;
  };
}) => (
  <dl className={factGrid}>
    <Fact label="Why they differ">{item.reason}</Fact>
    <Fact label="Evidence">
      {item.evidence}
      <EvidenceFile file={item.file} />
    </Fact>
    <Fact label="Explained by">
      {item.askedBy}, {formatDate(item.createdAt)}
    </Fact>
    {item.decidedBy && (
      <Fact label="Decision">
        {item.decidedBy}: {item.decisionReason}
      </Fact>
    )}
  </dl>
);
