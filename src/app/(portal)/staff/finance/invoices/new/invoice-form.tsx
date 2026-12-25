'use client';
import { startTransition, useActionState, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/ui/button';
import { Field, SelectField } from '@/ui/field';
import { Alert } from '@/ui/status';
import type { FormState } from '@/app/action-form';
import { issueInvoiceAction, previewInvoiceAction, type PreviewState } from '../actions';

/**
 * Two steps in one form: look, then issue. Changing any field removes the preview, so the button can only
 * issue what is on screen. The server works it all out again and refuses if anything differs.
 */
export function InvoiceForm({
  member,
  replaces,
  kind,
  children,
}: {
  member: string;
  replaces: string;
  kind: 'dues' | 'other';
  children: ReactNode;
}) {
  const form = useRef<HTMLFormElement>(null);
  const [preview, look, looking] = useActionState<PreviewState, FormData>(previewInvoiceAction, {});
  const [issued, issue, issuing] = useActionState<FormState, FormData>(issueInvoiceAction, {});
  const [payer, setPayer] = useState('member');
  const [current, setCurrent] = useState(false);
  const bill = current && !looking ? preview.preview : undefined;
  const send = (token?: string) => {
    const data = new FormData(form.current!);
    if (token) data.set('token', token);
    startTransition(() => (token ? issue(data) : look(data)));
  };
  return (
    <form
      ref={form}
      onChange={() => setCurrent(false)}
      onSubmit={(event) => {
        event.preventDefault();
        setCurrent(true);
        send();
      }}
      className="grid justify-items-start gap-5"
    >
      <input type="hidden" name="member" value={member} />
      <input type="hidden" name="replaces" value={replaces} />
      <input type="hidden" name="kind" value={kind} />
      <div className="grid w-full max-w-md gap-4">
        {children}
        <SelectField
          label="Who pays"
          name="payerKind"
          value={payer}
          onChange={(event) => setPayer(event.target.value)}
        >
          <option value="member">The member</option>
          <option value="organisation">A company or organisation</option>
          <option value="person">Another person</option>
        </SelectField>
        {payer !== 'member' && (
          <>
            <Field
              label="Name of the payer"
              name="payerName"
              minLength={2}
              maxLength={120}
              required
            />
            <Field
              label="Email of the payer"
              hint="Optional. The portal does not write to it."
              name="payerEmail"
              type="email"
              maxLength={200}
            />
          </>
        )}
      </div>
      <Button type="submit" variant="secondary" disabled={looking || issuing}>
        {looking ? 'Please wait…' : 'Preview'}
      </Button>
      <div role="alert" className="empty:hidden">
        {current && !looking && preview.error && <Alert tone="danger" title={preview.error} />}
        {current && !looking && preview.holds && (
          <Alert tone="warning" title="Held. No invoice can be issued for now.">
            <ul className="list-disc pl-5">
              {preview.holds.map((hold) => (
                <li key={hold}>{hold}</li>
              ))}
            </ul>
          </Alert>
        )}
        {bill && issued.error && !issuing && <Alert tone="danger" title={issued.error} />}
      </div>
      {bill && (
        <section
          aria-label="Preview"
          className="border-line rounded-panel grid w-full gap-4 border p-5"
        >
          <p className="text-ink font-bold">Preview. Nothing has been issued.</p>
          <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
            {bill.facts.map(([label, value]) => (
              <div key={label}>
                <dt className="text-muted text-sm font-semibold">{label}</dt>
                <dd className="text-ink wrap-anywhere">{value}</dd>
              </div>
            ))}
          </dl>
          <ul className="divide-line border-line divide-y border-y">
            {bill.lines.map((line) => (
              <li key={line.key} className="flex flex-wrap justify-between gap-x-6 py-3">
                <span className="wrap-anywhere">{line.words}</span>
                <span className="text-ink tabular-nums">{line.amount}</span>
              </li>
            ))}
          </ul>
          <p className="text-ink flex justify-between gap-6 font-bold">
            <span>Total</span>
            <span className="tabular-nums">{bill.total}</span>
          </p>
          <p>Once issued it cannot be changed, only voided and replaced.</p>
          <div>
            <Button onClick={() => send(bill.token)} disabled={issuing}>
              {issuing ? 'Please wait…' : 'Issue this invoice'}
            </Button>
          </div>
        </section>
      )}
    </form>
  );
}
