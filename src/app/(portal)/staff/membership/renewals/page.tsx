import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { accessTo, labelOf } from '@/app/routes';
import { listCycles, listRenewalFees, openCycles, renewalsOpen } from '@/modules/finance';
import {
  chapterStatusNames,
  listRenewals,
  recordNumber,
  renewalFilters,
  renewalPageSize,
  renewalStateNames,
} from '@/modules/identity';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { decide } from '@/platform/permissions/policy';
import { Button } from '@/ui/button';
import { Card } from '@/ui/card';
import { Field, SelectField } from '@/ui/field';
import { Queue } from '@/ui/queue';
import { readQueueState, type SearchParams } from '@/ui/queue-state';
import { Alert, Chip, type Tone } from '@/ui/status';
import { statusTones } from '../members/detail';
import { day } from '../members/request-card';
import { Cycle, CycleForm } from './cycles';

export const metadata: Metadata = { title: labelOf('/staff/membership/renewals') };

const path = '/staff/membership/renewals';
const link = 'text-indigo inline-block py-1 font-semibold underline';
const tones: Record<keyof typeof renewalStateNames, Tone> = {
  on_hold: 'warning',
  not_started: 'neutral',
  due: 'warning',
  part_paid: 'warning',
  settled: 'danger',
  renewed: 'success',
  interim: 'info',
};

export default async function RenewalsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const actor = await requirePermission(...accessTo(path));
  const state = readQueueState(await searchParams, renewalFilters);
  // Everything about one person is on their record.
  if (state.item) redirect(`/staff/membership/members?item=${encodeURIComponent(state.item)}`);

  const db = getDatabase();
  const mayDraft = decide(actor, 'renewal_cycle:draft') === 'allowed';
  const { rows, total, counts } = await listRenewals(db, actor, state);
  const cycles = await listCycles(db, actor);
  const fees = mayDraft ? await listRenewalFees(db, actor) : [];
  const open = renewalsOpen() ? await openCycles(db) : [];
  return (
    <>
      <p>
        <Link href="/staff/membership" className={link}>
          Back to Membership
        </Link>
      </p>
      <h1 className="text-title">{labelOf(path)}</h1>
      {!renewalsOpen() && (
        <Alert tone="info" title="Renewals are closed">
          They open once ICF Nigeria has approved its dates and rules. You can prepare dates now.
        </Alert>
      )}
      {counts.length > 0 && (
        <Card title="Where members stand">
          <ul className="grid gap-x-8 gap-y-1 sm:grid-cols-2">
            {counts.map(({ filter, count }) => (
              <li key={filter} className="flex items-center justify-between gap-4">
                <Link href={`${path}?status=${encodeURIComponent(filter)}`} className={link}>
                  {filter}
                </Link>
                <span className="tabular-nums">{count}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Queue
        path={path}
        title="Members to renew"
        state={state}
        statuses={renewalFilters}
        rows={rows}
        total={total}
        pageSize={renewalPageSize}
        rowKey={(row) => row.id.toUpperCase()}
        rowName={(row) => row.chapterId ?? recordNumber(row.id)}
        columns={[
          { header: 'Name', cell: (row) => row.name },
          { header: 'Year', cell: (row) => <span className="whitespace-nowrap">{row.year}</span> },
          {
            header: 'Last day to pay',
            cell: (row) => <span className="whitespace-nowrap">{day(row.graceEndsOn)}</span>,
          },
          {
            header: 'Chapter status',
            cell: (row) => (
              <Chip tone={statusTones[row.chapterStatus]}>
                {chapterStatusNames[row.chapterStatus]}
              </Chip>
            ),
          },
          {
            header: 'Renewal',
            cell: (row) => <Chip tone={tones[row.state]}>{renewalStateNames[row.state]}</Chip>,
          },
        ]}
        nothingYet="No renewal is open"
      />
      {decide(actor, 'renewal:export') === 'allowed' && open.length > 0 && (
        <Card title="Download the unpaid list">
          <p className="mb-4 max-w-prose">
            For contacting people about their dues. It holds names, contact details and statuses,
            never amounts. The download is recorded with your reason. The portal does not read or
            change WhatsApp groups: whoever looks after a group checks it by hand.
          </p>
          <form method="post" action="/api/renewals" className="grid max-w-md gap-4">
            <SelectField label="Membership year" name="cycle" defaultValue="" required>
              <option value="" disabled>
                Choose
              </option>
              {open.map((cycle) => (
                <option key={cycle.id} value={cycle.id}>
                  {cycle.year}
                </option>
              ))}
            </SelectField>
            <SelectField label="Who" name="who" defaultValue="members">
              <option value="members">Unpaid members, active and lapsed</option>
              <option value="affiliates">Unpaid ICF Global affiliates</option>
            </SelectField>
            <Field
              label="Reason for the download"
              name="reason"
              minLength={5}
              maxLength={1000}
              required
            />
            <div>
              <Button type="submit" variant="secondary">
                Download the list
              </Button>
            </div>
          </form>
        </Card>
      )}
      <h2 className="text-heading">Renewal dates</h2>
      {cycles.length === 0 && <p>No dates have been prepared.</p>}
      {cycles.map((cycle) => (
        <Cycle key={cycle.id} cycle={cycle} desk={mayDraft ? 'draft' : 'view'} fees={fees} />
      ))}
      {mayDraft && (
        <Card title="Prepare renewal dates">
          <p className="mb-4 max-w-prose">
            Enter only what ICF Nigeria has decided. The President approves the dates before
            anything uses them. To change approved dates, prepare a new version.
          </p>
          <CycleForm fees={fees} />
        </Card>
      )}
    </>
  );
}
