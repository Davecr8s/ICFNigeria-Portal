import type { Metadata } from 'next';
import Link from 'next/link';
import { ActionForm } from '@/app/action-form';
import { formatTime } from '@/app/format';
import { OwnInvoices } from '@/app/own-invoices';
import { accessTo, labelOf } from '@/app/routes';
import { listOwnInvoices, listOwnPayments, paymentsOpen } from '@/modules/finance';
import { applicationsOpen, getOwnApplication } from '@/modules/membership';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { buttonClass } from '@/ui/button';
import { Card } from '@/ui/card';
import { PageState } from '@/ui/page-state';
import { withdrawApplicationAction } from './actions';
import { AnswerList } from './answers';
import { DocumentList } from './documents';

export const metadata: Metadata = { title: labelOf('/application') };

const progress = {
  draft: 'Not sent',
  submitted: 'Received, waiting for review',
  information_requested: 'More information requested',
  approved: 'Approved',
  declined: 'Not approved',
  withdrawn: 'Withdrawn by you',
} as const;

const states = {
  draft: ['notOpen', 'Not sent yet', 'Membership cannot see it until you send it.'],
  submitted: [
    'pending',
    'Received and waiting for review',
    'The Membership team will look at it. There is nothing to pay now. You are not a member until your application is approved and your payment is confirmed.',
  ],
  information_requested: [
    'pending',
    'Membership needs more information',
    'Read the request below, change your answers or add documents, then send your reply.',
  ],
  approved: [
    'pending',
    'Approved',
    'There is nothing to pay yet. You are not a member until your payment is confirmed.',
  ],
  declined: [
    'empty',
    'Not approved',
    'The Membership team did not approve this application. Contact ICF Nigeria if you have a question.',
  ],
  withdrawn: ['empty', 'You withdrew this application', 'Nobody will review it.'],
} as const;

const Start = ({ label }: { label: string }) => (
  <Link href="/application/form" className={buttonClass()}>
    {label}
  </Link>
);

export default async function ApplicationPage() {
  const actor = await requirePermission(...accessTo('/application'));
  const own = await getOwnApplication(getDatabase(), actor);
  const open = applicationsOpen();
  const heading = <h1 className="text-title">{labelOf('/application')}</h1>;

  if (!own)
    return (
      <>
        {heading}
        {open ? (
          <PageState
            kind="empty"
            title="You have not started an application"
            action={<Start label="Start your application" />}
          >
            It has four short steps. Each one is saved, so you can stop and come back.
          </PageState>
        ) : (
          <PageState kind="notOpen" title="Applications are not open yet">
            Your application and its progress will appear here.
          </PageState>
        )}
      </>
    );

  const invoices =
    own.status === 'approved' ? ((await listOwnInvoices(getDatabase(), actor)) ?? []) : [];
  const payments =
    invoices.length && paymentsOpen() ? await listOwnPayments(getDatabase(), actor) : null;
  const [kind, title, words] = states[own.status];
  const text = invoices.length
    ? 'Your invoices are below. You are not a member until your payment is confirmed.'
    : words;
  const waiting = own.status === 'submitted' || own.status === 'information_requested';
  return (
    <>
      {heading}
      <PageState
        kind={kind}
        title={title}
        action={
          own.status === 'information_requested' ? (
            <Start label="Reply" />
          ) : (
            open &&
            (own.status === 'draft' ? (
              <Start label="Continue your application" />
            ) : (
              own.status === 'withdrawn' && <Start label="Start a new application" />
            ))
          )
        }
      >
        {text}
        {own.status === 'draft' &&
          !open &&
          ' Applications are closed at the moment. What you saved is kept.'}
      </PageState>

      {own.status !== 'draft' && (
        <Card title="Reference">
          <p className="text-heading text-ink tabular-nums">{own.reference}</p>
          <p className="mt-2">Quote this if you contact ICF Nigeria. It never changes.</p>
        </Card>
      )}

      {invoices.length > 0 && <OwnInvoices invoices={invoices} payments={payments} />}

      <Card title="Progress">
        <ol className="border-line grid gap-4 border-l-2 pl-4">
          {[{ status: 'draft' as const, at: own.startedAt }, ...own.timeline].map((entry) => (
            <li key={entry.at.toISOString()}>
              <p className="text-ink font-semibold">
                {entry.status === 'draft' ? 'Started' : progress[entry.status]}
              </p>
              {'request' in entry && entry.request && (
                <p className="max-w-prose wrap-anywhere whitespace-pre-line">{entry.request}</p>
              )}
              <p className="text-muted text-sm">
                <time dateTime={entry.at.toISOString()}>{formatTime(entry.at)}</time>
              </p>
            </li>
          ))}
        </ol>
      </Card>

      <Card title="Your answers">
        <h3 className="text-ink font-bold">About you</h3>
        <AnswerList part="about" answers={own.answers} />
        <h3 className="text-ink mt-6 font-bold">Coaching</h3>
        <AnswerList part="coaching" answers={own.answers} />
        <h3 className="text-ink mt-6 font-bold">Documents</h3>
        <DocumentList documents={own.documents} />
      </Card>

      {(own.status === 'draft' || waiting) && (
        <Card title="Withdraw">
          <details>
            <summary className="text-indigo min-h-11 cursor-pointer py-2 font-semibold underline">
              I no longer want to apply
            </summary>
            <div className="grid gap-4 pt-3">
              <p className="max-w-prose">
                This closes your application and cannot be undone. ICF Nigeria keeps the record. You
                can start a new application while applications are open.
              </p>
              <ActionForm
                action={withdrawApplicationAction}
                submit="Withdraw my application"
                variant="danger"
              />
            </div>
          </details>
        </Card>
      )}
    </>
  );
}
