import type { Metadata } from 'next';
import Link from 'next/link';
import { ActionForm } from '@/app/action-form';
import { invoiceHoldWords } from '@/app/finance-words';
import { accessTo, labelOf } from '@/app/routes';
import {
  formatMoney,
  listRenewalsToIssue,
  renewalGroupSize,
  renewalsOpen,
} from '@/modules/finance';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { buttonClass } from '@/ui/button';
import { Card } from '@/ui/card';
import { Checkbox } from '@/ui/field';
import { PageState } from '@/ui/page-state';
import { queueHref, readQueueState, type SearchParams } from '@/ui/queue-state';
import { Alert } from '@/ui/status';
import { issueRenewalsAction } from './actions';

export const metadata: Metadata = { title: labelOf('/staff/finance/renewals') };

const path = '/staff/finance/renewals';
const link = 'text-indigo inline-block py-1 font-semibold underline';

export default async function RenewalInvoicesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const actor = await requirePermission(...accessTo(path));
  const state = readQueueState(await searchParams, []);
  const { rows, total } = await listRenewalsToIssue(getDatabase(), actor, state.page);
  const ready = rows.filter((row) => row.bill && row.token);
  const held = rows.filter((row) => !row.bill);
  const pages = Math.max(1, Math.ceil(total / renewalGroupSize));
  return (
    <>
      <p>
        <Link href="/staff/finance" className={link}>
          Back to Finance
        </Link>
      </p>
      <h1 className="text-title">{labelOf(path)}</h1>
      <p className="max-w-prose">
        Members make their own invoice when they confirm their dues. Use this page only for people
        who will not, for example because a company pays for them. Nothing is ticked for you, and
        nobody is charged.
      </p>
      {!renewalsOpen() ? (
        <Alert tone="info" title="Renewals are closed">
          They open once ICF Nigeria has approved its dates and rules.
        </Alert>
      ) : total === 0 ? (
        <PageState kind="empty" title="Nobody is waiting for a renewal invoice" />
      ) : (
        <>
          {ready.length > 0 && (
            <Card title={`Members without an invoice: ${total}`}>
              {/* A new page has new choices. */}
              <ActionForm key={state.page} action={issueRenewalsAction} submit="Issue the invoices">
                <fieldset>
                  <legend className="text-ink font-semibold">Who gets an invoice</legend>
                  {ready.map((row) => (
                    <Checkbox
                      key={`${row.id}-${row.cycle}`}
                      name="people"
                      value={`${row.cycle}:${row.id}:${row.token}`}
                      label={`${row.beneficiary}, ${row.chapterId ?? 'no Chapter ID'}: ${row.year}, ${
                        row.bill!.dues!.tierName
                      }, ${formatMoney(row.bill!.totalMinor, row.bill!.currency)}`}
                    />
                  ))}
                </fieldset>
              </ActionForm>
            </Card>
          )}
          {held.length > 0 && (
            <Card title="Held on this page">
              <ul className="divide-line divide-y">
                {held.map((row) => (
                  <li key={`${row.id}-${row.cycle}`} className="py-3">
                    <p className="text-ink font-semibold wrap-anywhere">
                      {row.beneficiary}, {row.year}
                    </p>
                    <p>{row.holds.map((hold) => invoiceHoldWords[hold]).join(' ')}</p>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {pages > 1 && (
            <nav aria-label="Pages" className="flex flex-wrap items-center gap-4">
              {state.page > 1 && (
                <Link
                  href={queueHref(path, state, { page: Math.min(state.page - 1, pages) })}
                  className={buttonClass('secondary')}
                >
                  Previous
                </Link>
              )}
              <span>
                Page {Math.min(state.page, pages)} of {pages}
              </span>
              {state.page < pages && (
                <Link
                  href={queueHref(path, state, { page: state.page + 1 })}
                  className={buttonClass('secondary')}
                >
                  Next
                </Link>
              )}
            </nav>
          )}
        </>
      )}
    </>
  );
}
