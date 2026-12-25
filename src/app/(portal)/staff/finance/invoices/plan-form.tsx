'use client';
import { useState } from 'react';
import { ActionForm, type FormState } from '@/app/action-form';
import { Button } from '@/ui/button';
import { Field, TextAreaField } from '@/ui/field';

/** Finance writes the parts. The server checks that they add up to the balance exactly. */
export function PlanForm({
  action,
  invoice,
  balance,
  most,
}: {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  invoice: string;
  balance: string;
  most: number;
}) {
  const [count, setCount] = useState(2);
  return (
    <ActionForm action={action} submit="Ask for instalments" variant="secondary">
      <input type="hidden" name="invoice" value={invoice} />
      <p>
        Only for this invoice. The parts must add up to {balance} exactly. The President decides.
      </p>
      {Array.from({ length: count }, (_, index) => (
        <fieldset key={index} className="grid gap-3 sm:grid-cols-2">
          <legend className="text-ink mb-2 font-semibold">Part {index + 1}</legend>
          <Field
            label="Amount in naira"
            name="amount"
            inputMode="decimal"
            autoComplete="off"
            required
          />
          <Field label="Due" name="dueOn" type="date" required />
        </fieldset>
      ))}
      <div className="flex flex-wrap gap-3">
        {count < most && (
          <Button type="button" variant="secondary" onClick={() => setCount(count + 1)}>
            Add a part
          </Button>
        )}
        {count > 2 && (
          <Button type="button" variant="secondary" onClick={() => setCount(count - 1)}>
            Remove the last part
          </Button>
        )}
      </div>
      <TextAreaField
        label="Why this member may pay in parts"
        name="reason"
        minLength={5}
        maxLength={1000}
        required
      />
    </ActionForm>
  );
}
