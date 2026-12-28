import type { Metadata } from 'next';
import Link from 'next/link';
import { formatTime } from '@/app/format';
import { accessTo, labelOf } from '@/app/routes';
import { auditPageSize, getChangeHistory } from '@/modules/governance';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { Button, buttonClass } from '@/ui/button';
import { SelectField } from '@/ui/field';
import { Table } from '@/ui/table';
import { changeTarget, changeWords } from '../change-words';

const path = '/admin/dashboard/history';
export const metadata: Metadata = { title: labelOf(path) };

export default async function ChangeHistoryPage({
  searchParams,
}: {
  searchParams: Promise<{ action?: string | string[]; page?: string | string[] }>;
}) {
  const actor = await requirePermission(...accessTo(path));
  const query = await searchParams;
  const { rows, actions, action, page, total } = await getChangeHistory(getDatabase(), actor, {
    action: typeof query.action === 'string' ? query.action : undefined,
    page: Number(query.page),
  });
  const pages = Math.max(Math.ceil(total / auditPageSize), 1);
  const link = (to: number) =>
    `${path}?${new URLSearchParams({ ...(action && { action }), page: String(to) })}`;
  return (
    <>
      <div className="grid gap-3">
        <h1 className="text-title">{labelOf(path)}</h1>
        <p className="max-w-prose">
          What you changed, and every change to the website. Decisions of other people in the portal
          are not shown here. Nobody can edit or delete a line.
        </p>
      </div>
      <form className="flex flex-wrap items-end gap-3">
        <SelectField label="Change" name="action" defaultValue={action ?? ''}>
          <option value="">All changes</option>
          {actions.map((name) => (
            <option key={name} value={name}>
              {changeWords(name)}
            </option>
          ))}
        </SelectField>
        <Button type="submit" variant="secondary">
          Show
        </Button>
      </form>
      <Table
        caption={`${total} ${total === 1 ? 'change' : 'changes'}, newest first`}
        rows={rows}
        rowKey={(row) => String(row.id)}
        empty="Nothing has been changed yet."
        columns={[
          {
            header: 'Time',
            cell: (row) => <span className="whitespace-nowrap">{formatTime(row.occurredAt)}</span>,
          },
          { header: 'Person', cell: (row) => row.actor ?? 'Nobody signed in' },
          { header: 'Change', cell: (row) => changeWords(row.action) },
          { header: 'About', cell: changeTarget },
          { header: 'Reason', cell: (row) => row.reason ?? 'None given' },
        ]}
      />
      {pages > 1 && (
        <nav aria-label="Pages" className="flex flex-wrap items-center gap-4">
          {page > 1 && (
            <Link href={link(page - 1)} className={buttonClass('secondary')}>
              Newer
            </Link>
          )}
          <span>
            Page {page} of {pages}
          </span>
          {page < pages && (
            <Link href={link(page + 1)} className={buttonClass('secondary')}>
              Older
            </Link>
          )}
        </nav>
      )}
    </>
  );
}
