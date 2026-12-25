import { entryNames } from '@/app/finance-words';
import { formatDate } from '@/app/format';
import { formatMoney, type LedgerEntry } from '@/modules/finance';
import { Table } from '@/ui/table';

/** A history that nobody can edit. The newest line comes first. */
export function History({ entries }: { entries: LedgerEntry[] }) {
  return (
    <Table
      caption="History, newest first"
      rows={entries}
      rowKey={(entry) => `${entry.kind}-${entry.reference}`}
      empty="Nothing happened yet"
      columns={[
        { header: 'What happened', cell: (entry) => entryNames[entry.kind] },
        { header: 'Day', cell: (entry) => formatDate(entry.at) },
        { header: 'Reference', cell: (entry) => entry.reference },
        { header: 'Invoice', cell: (entry) => entry.invoice ?? 'None' },
        {
          header: 'Amount',
          numeric: true,
          cell: (entry) => formatMoney(entry.amountMinor, entry.currency),
        },
      ]}
    />
  );
}
