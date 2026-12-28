'use client';
import { useState, type FormEvent } from 'react';
import { unreachable } from '@/app/auth-messages';
import { Button } from '@/ui/button';
import { ErrorSummary, Field, SelectField, TextAreaField } from '@/ui/field';
import { Alert } from '@/ui/status';

const problems = {
  name: 'Enter your full name.',
  email: 'Check the email address. Use plain letters, without accents, before the @.',
  phone: 'Check the telephone number, or leave it empty.',
  category: 'Choose what it is about.',
  subject: 'Enter a subject of 120 characters or fewer.',
  message: 'Enter a message of 2,000 characters or fewer.',
};
type Name = keyof typeof problems;
type Answer = { result?: string; fields?: Name[]; reference?: string };

const refusals: Record<string, string> = {
  closed: 'This form is closed at the moment. Nothing was sent.',
  too_many: 'Too many enquiries were sent from here. Nothing was sent. Try again in an hour.',
  refused: 'This could not be sent. Reload the page and try again.',
};

/** Says only what the server confirmed: that the enquiry was taken, never that somebody has read it. */
export function ContactForm({ topics }: { topics: Record<string, string> }) {
  const [pending, setPending] = useState(false);
  const [answer, setAnswer] = useState<Answer>({});

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.fromEntries(form)),
      });
      setAnswer((await response.json()) as Answer);
    } catch {
      setAnswer({ result: 'unreachable' });
    }
    setPending(false);
  }

  const wrong = (Object.keys(problems) as Name[]).filter((name) => answer.fields?.includes(name));
  const field = (name: Name) => ({
    name,
    id: `contact-${name}`,
    error: wrong.includes(name) ? problems[name] : undefined,
    required: name !== 'phone',
  });
  const done = answer.result === 'queued';
  const failure =
    answer.result && !done && !wrong.length ? (refusals[answer.result] ?? unreachable) : undefined;
  return (
    <>
      <div role="status" className="empty:sr-only">
        {done && (
          <Alert tone="success" title="Your enquiry is on its way to ICF Nigeria">
            Your reference is <strong>{answer.reference}</strong>. Please write it down: no copy is
            sent to you. An answer goes to the email address you entered.
          </Alert>
        )}
      </div>
      {!done && (
        // method="post" keeps the words out of the address if scripts have not loaded yet.
        <form method="post" onSubmit={send} className="grid gap-5">
          {wrong.length > 0 && (
            <ErrorSummary
              errors={wrong.map((name) => ({
                fieldId: `contact-${name}`,
                message: problems[name],
              }))}
            />
          )}
          <Field label="Full name" autoComplete="name" maxLength={120} {...field('name')} />
          <Field
            label="Email address"
            hint="We answer to this address."
            type="email"
            autoComplete="email"
            maxLength={254}
            {...field('email')}
          />
          <Field
            label="Telephone (optional)"
            type="tel"
            autoComplete="tel"
            maxLength={40}
            {...field('phone')}
          />
          <SelectField label="What is it about?" defaultValue="" {...field('category')}>
            <option value="" disabled>
              Choose one
            </option>
            {Object.entries(topics).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </SelectField>
          <Field label="Subject" autoComplete="off" maxLength={120} {...field('subject')} />
          <TextAreaField
            label="Message"
            hint="Up to 2,000 characters."
            rows={7}
            maxLength={2000}
            {...field('message')}
          />
          {/* Not for people. A program that fills in every field is refused. */}
          <div hidden>
            <label htmlFor="contact-website">Leave this empty</label>
            <input id="contact-website" name="website" tabIndex={-1} autoComplete="off" />
          </div>
          <div role="alert" className="empty:sr-only">
            {failure && <Alert tone="danger" title={failure} />}
          </div>
          <Button type="submit" busy={pending} className="justify-self-start">
            {pending ? 'Please wait…' : 'Send enquiry'}
          </Button>
        </form>
      )}
    </>
  );
}
