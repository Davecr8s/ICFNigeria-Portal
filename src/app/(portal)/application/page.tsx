import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ActionForm } from '@/app/action-form';
import { formatTime } from '@/app/format';
import { OwnInvoices } from '@/app/own-invoices';
import { accessTo, labelOf } from '@/app/routes';
import { listOwnInvoices, listOwnPayments, paymentsOpen, type OwnInvoice } from '@/modules/finance';
import { applicationsOpen, getOwnApplication } from '@/modules/membership';
import { getInbox } from '@/modules/notifications';
import { requirePermission } from '@/platform/auth/access';
import { getEnv } from '@/platform/config/env';
import { getDatabase } from '@/platform/database/client';
import { decide } from '@/platform/permissions/policy';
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

/** What the person sees while somebody in Membership works on it. */
const underReview = [
  'pending',
  'Under review',
  'The Membership team is looking at it. There is nothing to pay now. You are not a member until your application is approved and your payment is confirmed.',
] as const;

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

const link = 'text-indigo inline-block py-1 font-semibold underline';

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-muted text-sm font-semibold">{label}</dt>
      <dd className="text-ink wrap-anywhere">{children}</dd>
    </div>
  );
}

/** Kept apart from the application: an approval is not a payment, and an invoice is not a membership. */
function billingWords(invoices: OwnInvoice[]) {
  const issued = invoices.filter((bill) => bill.status === 'issued');
  if (!issued.length) return 'No invoice yet';
  return issued.some((bill) => bill.billing === 'due' || bill.billing === 'part_paid')
    ? 'Payment due'
    : 'Nothing left to pay';
}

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
            It has five short steps. Each one is saved, so you can stop and come back.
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
  const [kind, title, words] = own.underReview ? underReview : states[own.status];
  const text = invoices.length
    ? 'Your invoices are below. You are not a member until your payment is confirmed.'
    : words;
  const sent = own.timeline.findLast((entry) => entry.status === 'submitted')?.at;
  const isMember = decide(actor, 'member_area:view') === 'allowed';
  const messages = await getInbox(getDatabase(), actor);
  const { SUPPORT_URL } = getEnv();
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
        <Card title="At a glance">
          <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
            <Item label="Reference">
              <span className="text-heading tabular-nums">{own.reference}</span>
            </Item>
            <Item label="Submitted">
              {sent ? <time dateTime={sent.toISOString()}>{formatTime(sent)}</time> : 'Not sent'}
            </Item>
            <Item label="Application">
              {own.underReview ? underReview[1] : progress[own.status]}
            </Item>
            <Item label="Billing">{billingWords(invoices)}</Item>
            <Item label="Chapter membership">
              {isMember ? (
                <Link href="/member" className={link}>
                  See your membership
                </Link>
              ) : (
                'Not a member yet'
              )}
            </Item>
          </dl>
          <p className="mt-4">Quote the reference if you contact ICF Nigeria. It never changes.</p>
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

      <Card title="Messages">
        {messages.length === 0 ? (
          <p>You have no messages.</p>
        ) : (
          <ul className="divide-line divide-y">
            {messages.slice(0, 5).map((message) => (
              <li key={message.id} className="flex flex-wrap justify-between gap-x-6 gap-y-1 py-2">
                <span className="text-ink wrap-anywhere">
                  {message.heading}
                  {!message.readAt && ' (new)'}
                </span>
                <span className="text-muted text-sm">{formatTime(message.createdAt)}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2">
          <Link href="/account/messages" className={link}>
            Open your messages
          </Link>
        </p>
      </Card>

      <Card title="Help with your application">
        {SUPPORT_URL ? (
          <a href={SUPPORT_URL} className={link}>
            Contact ICF Nigeria support
          </a>
        ) : (
          <p>ICF Nigeria has not confirmed its support contact yet.</p>
        )}
      </Card>

      <Card title="Your answers">
        <h3 className="text-ink font-bold">About you</h3>
        <AnswerList part="about" answers={own.answers} />
        <h3 className="text-ink mt-6 font-bold">Coaching</h3>
        <AnswerList part="coaching" answers={own.answers} />
        <h3 className="text-ink mt-6 font-bold">ICF Global and credential</h3>
        <AnswerList part="global" answers={own.answers} />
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
