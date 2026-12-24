import type { Metadata } from 'next';
import Link from 'next/link';
import { formatTime } from '@/app/format';
import { accessTo, labelOf } from '@/app/routes';
import { auditPageSize, getAuditHistory } from '@/modules/governance';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { decide } from '@/platform/permissions/policy';
import { Button, buttonClass } from '@/ui/button';
import { SelectField } from '@/ui/field';
import { Table } from '@/ui/table';

export const metadata: Metadata = { title: labelOf('/staff/audit') };

/** `role.removal_reviewed` becomes "Role: removal reviewed". */
function describe(action: string) {
  const words = action.replace('.', ': ').replaceAll('_', ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Page and export names are shown whole. Long random IDs are cut to a length people can compare. */
const shorten = (id: string) => (id.length > 30 ? id.slice(0, 8) : id.replaceAll('_', ' '));

const details = (metadata: Record<string, unknown> | null) =>
  Object.entries(metadata ?? {})
    .filter(([, value]) => value !== null)
    .map(([key, value]) => `${key.replaceAll('_', ' ')} ${String(value).replaceAll('_', ' ')}`)
    .join(', ');

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<{ action?: string | string[]; page?: string | string[] }>;
}) {
  const actor = await requirePermission(...accessTo('/staff/audit'));
  const query = await searchParams;
  const { rows, actions, action, page, total } = await getAuditHistory(getDatabase(), actor, {
    action: typeof query.action === 'string' ? query.action : undefined,
    page: Number(query.page),
  });
  const pages = Math.max(Math.ceil(total / auditPageSize), 1);
  const link = (to: number) =>
    `/staff/audit?${new URLSearchParams({ ...(action && { action }), page: String(to) })}`;

  return (
    <>
      <h1 className="text-title">{labelOf('/staff/audit')}</h1>
      <p className="max-w-prose">
        {decide(actor, 'audit:view') === 'allowed'
          ? 'Everything the portal has recorded.'
          : 'Sign-in, session and refused access events.'}{' '}
        Nobody can change this history, and opening this page is recorded too.
      </p>
      <form className="flex flex-wrap items-end gap-3">
        <SelectField label="Event" name="action" defaultValue={action ?? ''}>
          <option value="">All events</option>
          {actions.map((name) => (
            <option key={name} value={name}>
              {describe(name)}
            </option>
          ))}
        </SelectField>
        <Button type="submit" variant="secondary">
          Show
        </Button>
      </form>
      <Table
        caption={`${total} events, newest first`}
        rows={rows}
        rowKey={(row) => String(row.id)}
        empty="Nothing has been recorded."
        columns={[
          {
            header: 'Time',
            cell: (row) => <span className="whitespace-nowrap">{formatTime(row.occurredAt)}</span>,
          },
          { header: 'Person', cell: (row) => row.actor ?? 'Nobody signed in' },
          { header: 'Event', cell: (row) => describe(row.action) },
          {
            header: 'About',
            cell: (row) =>
              row.target ?? `${row.targetType.replaceAll('_', ' ')} ${shorten(row.targetId)}`,
          },
          {
            header: 'Details',
            cell: (row) => [row.reason, details(row.metadata)].filter(Boolean).join('. ') || 'None',
          },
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
