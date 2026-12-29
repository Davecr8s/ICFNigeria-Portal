import { Fact } from '@/app/(portal)/staff/membership/members/request-card';
import { ActionForm } from '@/app/action-form';
import { formatTime } from '@/app/format';
import type { EnquiryState, EnquiryView } from '@/modules/notifications';
import { buttonClass } from '@/ui/button';
import { Card } from '@/ui/card';
import { Alert, Chip, type Tone } from '@/ui/status';
import { settleEnquiryAction } from './actions';

export const stateNames: Record<EnquiryState, string> = {
  waiting: 'Waiting',
  answered: 'Answered',
  spam: 'Spam',
  emailed: 'Sent to the mailbox',
};
export const stateTones: Record<EnquiryState, Tone> = {
  waiting: 'warning',
  answered: 'success',
  spam: 'neutral',
  emailed: 'neutral',
};

/** Opens the person's own email program. Nothing is sent from here. */
const replyTo = ({ email, subject }: NonNullable<EnquiryView['words']>, reference: string) =>
  `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(`Re: ${subject} (${reference})`)}`;

export function Enquiry({ enquiry }: { enquiry: EnquiryView }) {
  const { words, state, reference } = enquiry;
  return (
    <div className="gap-stack grid">
      <Card
        title={words ? 'Message' : 'Enquiry'}
        status={<Chip tone={stateTones[state]}>{stateNames[state]}</Chip>}
      >
        <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
          {words && (
            <>
              <Fact label="From">{words.name}</Fact>
              <Fact label="Email">{words.email}</Fact>
              <Fact label="Telephone">{words.phone ?? 'Not given'}</Fact>
            </>
          )}
          <Fact label="About">{enquiry.topic}</Fact>
          <Fact label="Sent">{formatTime(enquiry.askedAt)}</Fact>
          <Fact label="Reference">{reference}</Fact>
          {enquiry.settledBy && enquiry.erasedAt && (
            <Fact label="Marked by">
              {enquiry.settledBy}, {formatTime(enquiry.erasedAt)}
            </Fact>
          )}
        </dl>
        {words ? (
          <>
            <p className="border-line text-ink mt-6 max-w-prose border-t pt-5 wrap-anywhere whitespace-pre-line">
              {words.message}
            </p>
            <p className="mt-6">
              <a href={replyTo(words, reference)} className={buttonClass()}>
                Reply by email
              </a>
            </p>
            <p className="text-muted mt-3 text-sm">
              Opens your own email program.{' '}
              {enquiry.emailed
                ? 'The mailbox of ICF Nigeria has this enquiry too.'
                : 'The email to the mailbox of ICF Nigeria has not gone yet.'}
            </p>
          </>
        ) : (
          <p className="mt-5">The name, address and words are erased.</p>
        )}
      </Card>

      {words && (
        <Card title="When you are done">
          <div className="grid gap-5">
            {!enquiry.emailed && (
              <Alert tone="warning" title="The mailbox does not have this enquiry">
                If you mark it now, nobody else gets it.
              </Alert>
            )}
            <p className="max-w-prose">
              Each of these erases the name, address, telephone number and words here, for good. The
              day and what it was about stay.
            </p>
            <div className="flex flex-wrap items-start gap-4">
              <Settle id={enquiry.id} ending="answered" submit="Mark as answered" />
              <Settle id={enquiry.id} ending="spam" submit="Mark as spam" />
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}

function Settle({ id, ending, submit }: { id: string; ending: string; submit: string }) {
  return (
    <ActionForm
      action={settleEnquiryAction}
      submit={submit}
      variant={ending === 'spam' ? 'secondary' : 'primary'}
    >
      <input type="hidden" name="enquiry" value={id} />
      <input type="hidden" name="ending" value={ending} />
    </ActionForm>
  );
}
