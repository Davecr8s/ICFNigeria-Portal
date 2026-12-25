import { DownloadButton } from '@/app/files/download-button';
import { evidenceSortNames } from '@/app/finance-words';
import { formatTime } from '@/app/format';
import { formatMoney, type MatchView } from '@/modules/finance';
import { roleNames } from '@/platform/permissions/roles';
import { Alert, Chip } from '@/ui/status';
import { Table } from '@/ui/table';
import { day, Fact } from '../../membership/members/request-card';
import { factGrid } from '../corrections/facts';

const stateChips = {
  waiting: ['info', 'Waiting for approval'],
  approved: ['success', 'Approved by both'],
  refused: ['warning', 'Sent back'],
  withdrawn: ['neutral', 'Withdrawn or out of date'],
} as const;
export function MatchStatus({ match }: { match: MatchView }) {
  const [tone, words] = stateChips[match.state];
  return <Chip tone={tone}>{words}</Chip>;
}

/** The bank's own line. It is the only proof that money arrived. */
export function BankFacts({
  item,
}: {
  item: Pick<MatchView, 'bookedOn' | 'amountMinor' | 'currency' | 'narration' | 'bankReference'>;
}) {
  return (
    <dl className={factGrid}>
      <Fact label="Amount the bank received">{formatMoney(item.amountMinor, item.currency)}</Fact>
      <Fact label="Day">{day(item.bookedOn)}</Fact>
      <Fact label="Bank reference">{item.bankReference ?? 'None'}</Fact>
      <Fact label="What the bank wrote">{item.narration}</Fact>
    </dl>
  );
}

/** One version: who paid, for whom, how it adds up, what shows it, and who decided. */
export function MatchFacts({ match }: { match: MatchView }) {
  const money = (minor: bigint) => (
    <span className="whitespace-nowrap">{formatMoney(minor, match.currency)}</span>
  );
  const open = match.state === 'waiting';
  const applied = match.lines.reduce((sum, line) => sum + line.amountMinor, 0n);
  return (
    <div className="grid gap-6">
      <dl className={factGrid}>
        <Fact label="Paid by">
          {match.payerName
            ? `${match.payerName} (${match.payerKind === 'organisation' ? 'company or organisation' : 'person'})`
            : 'Not recorded'}
        </Fact>
        <Fact label="Proposed by">
          {match.askedBy}, {formatTime(match.createdAt)}
        </Fact>
        <Fact label="Why">{match.reason}</Fact>
        <Fact label="How the evidence shows it">{match.explanation}</Fact>
        {match.duplicateNote && (
          <Fact label="Why it is not the same money as a similar line">{match.duplicateNote}</Fact>
        )}
      </dl>
      <Table
        caption="How the transfer is divided"
        rows={match.lines}
        rowKey={(line) => line.invoice}
        empty="No invoices"
        columns={[
          { header: 'Invoice', cell: (line) => line.invoice },
          { header: 'For', cell: (line) => line.beneficiary },
          { header: 'Purpose', cell: (line) => line.purpose },
          ...(open
            ? [
                {
                  header: 'Owes today',
                  numeric: true,
                  cell: (line: MatchView['lines'][number]) =>
                    line.balanceMinor === null ? 'Cancelled' : money(line.balanceMinor),
                },
              ]
            : []),
          { header: 'Share', numeric: true, cell: (line) => money(line.amountMinor) },
        ]}
      />
      <dl className={factGrid}>
        <Fact label="On invoices">{money(applied)}</Fact>
        <Fact label="Kept as credit">{money(match.creditMinor)}</Fact>
        <Fact label="Together">{money(applied + match.creditMinor)}</Fact>
        <Fact label="The transfer">{money(match.amountMinor)}</Fact>
      </dl>
      <ul className="divide-line divide-y">
        {match.evidence.map((one) => (
          <li key={one.reference} className="grid gap-3 py-4 first:pt-0">
            <p className="text-ink font-semibold">
              {one.reference}: {evidenceSortNames[one.kind]}
            </p>
            {one.replacedBy && (
              <Alert tone="warning" title={`Replaced by ${one.replacedBy}`}>
                {open && 'Nobody can approve this version any more. Send it back.'}
              </Alert>
            )}
            {one.elsewhere > 0 && (
              <Alert tone="warning" title="The same document is behind another transfer too">
                Check that it really covers both.
              </Alert>
            )}
            <dl className={factGrid}>
              <Fact label="Payer in the document">{one.payerName}</Fact>
              <Fact label="Amount in the document">
                {formatMoney(one.amountMinor, one.currency)}
                {one.amountMinor !== match.amountMinor && ' (not the same as the transfer)'}
              </Fact>
              <Fact label="Day in the document">
                {day(one.paidOn)}
                {one.paidOn !== match.bookedOn && ' (not the day of the bank)'}
              </Fact>
              <Fact label="Reference in the document">{one.bankReference ?? 'None'}</Fact>
              {one.note && <Fact label="Note">{one.note}</Fact>}
              <Fact label="Added by">{one.addedBy}</Fact>
            </dl>
            {one.file.ready ? (
              <DownloadButton fileId={one.file.id} name={`${one.reference}, ${one.file.name}`} />
            ) : (
              <p className="text-muted">{one.file.name} cannot be opened yet.</p>
            )}
          </li>
        ))}
      </ul>
      {match.decisions.length > 0 && (
        <dl className={factGrid}>
          {match.decisions.map((one) => (
            <Fact key={one.as} label={roleNames[one.as]}>
              {one.decision === 'approved' ? 'Approved' : 'Sent back'} by {one.by},{' '}
              {formatTime(one.at)}: {one.reason}
            </Fact>
          ))}
        </dl>
      )}
    </div>
  );
}
