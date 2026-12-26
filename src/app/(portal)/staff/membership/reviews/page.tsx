import type { Metadata } from 'next';
import Link from 'next/link';
import { ActionForm } from '@/app/action-form';
import { formatDate } from '@/app/format';
import { MoreWaiting } from '@/app/more-waiting';
import { accessTo, labelOf } from '@/app/routes';
import { chapterStatusNames, listReviews, type ReviewView } from '@/modules/identity';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { decide } from '@/platform/permissions/policy';
import { Card } from '@/ui/card';
import { SelectField, TextAreaField } from '@/ui/field';
import { PageState } from '@/ui/page-state';
import { Table } from '@/ui/table';
import { billingNames } from '../members/messages';
import { Fact } from '../members/request-card';
import { closeReviewAction } from './actions';

const path = '/staff/membership/reviews';
export const metadata: Metadata = { title: labelOf(path) };
const link = 'text-indigo inline-block py-1 font-semibold underline';

const causes: Record<ReviewView['cause'], string> = {
  refund: 'The dues were refunded',
  chargeback: 'The bank took the dues back',
  reversal: 'The payment was taken off the invoice',
};
const outcomes: Record<NonNullable<ReviewView['outcome']>, string> = {
  settled: 'The dues were paid again',
  kept: 'The membership stays as it is',
  status_change: 'A status change is needed',
};

export default async function ReviewsPage() {
  const actor = await requirePermission(...accessTo(path));
  const { open, closed } = await listReviews(getDatabase(), actor);
  const mayClose = decide(actor, 'membership_review:close') === 'allowed';
  return (
    <>
      <p>
        <Link href="/staff/membership" className={link}>
          Back to Membership
        </Link>
      </p>
      <h1 className="text-title">{labelOf(path)}</h1>
      <p className="max-w-prose">
        The dues of these people counted, and then went back in whole or in part. The portal changed
        nothing about their membership, and does not lapse it while the question is open. It closes
        by itself if the dues are paid again.
      </p>
      {open.length === 0 && <PageState kind="empty" title="Nothing is waiting" />}
      {open.map((row) => (
        <Card key={row.id} title={row.name}>
          <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
            <Fact label="Membership">
              <Link
                href={`/staff/membership/members?item=${row.memberId.toUpperCase()}`}
                className={link}
              >
                {chapterStatusNames[row.chapterStatus]}, {row.chapterId ?? 'no Chapter ID'}
              </Link>
            </Fact>
            <Fact label="What happened">
              {causes[row.cause]}, {formatDate(row.openedAt)}
            </Fact>
            <Fact label="Dues">{row.year ?? 'No year'}</Fact>
            <Fact label="Invoice">
              {row.invoice}: {row.billing ? billingNames[row.billing] : 'Void'}
            </Fact>
          </dl>
          {mayClose && !row.isOwn && (
            <div className="mt-6">
              <ActionForm
                action={closeReviewAction}
                submit="Record the decision"
                about={`about ${row.name}`}
              >
                <input type="hidden" name="review" value={row.id} />
                <p>
                  This closes the question. To suspend or close the membership, also ask for a
                  status change on the member&apos;s page. A second person decides that.
                </p>
                <SelectField label="Decision" name="outcome" defaultValue="" required>
                  <option value="" disabled>
                    Choose
                  </option>
                  <option value="kept">{outcomes.kept}</option>
                  <option value="status_change">{outcomes.status_change}</option>
                </SelectField>
                <TextAreaField label="Reason" name="note" minLength={5} maxLength={1000} required />
              </ActionForm>
            </div>
          )}
        </Card>
      ))}
      <MoreWaiting shown={open.length} />
      {closed.length > 0 && (
        <Table
          caption="Latest decisions"
          rows={closed}
          rowKey={(row) => row.id}
          empty="None"
          columns={[
            { header: 'Name', cell: (row) => row.name },
            { header: 'Closed', cell: (row) => (row.closedAt ? formatDate(row.closedAt) : 'Open') },
            { header: 'Outcome', cell: (row) => (row.outcome ? outcomes[row.outcome] : 'Open') },
            {
              header: 'By',
              cell: (row) => (row.closedBy ? `${row.closedBy}: ${row.note}` : 'The portal'),
            },
          ]}
        />
      )}
    </>
  );
}
