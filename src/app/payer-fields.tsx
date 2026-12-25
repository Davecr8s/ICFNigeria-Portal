'use client';
import { useState } from 'react';
import { Field, SelectField } from '@/ui/field';

type Kind = 'member' | 'person' | 'organisation';

/** Who pays. The invoice stays for the same person, whoever pays it. */
export function PayerFields({ kind, name }: { kind: Kind; name: string }) {
  const [chosen, choose] = useState<string>(kind);
  return (
    <>
      <SelectField
        label="Who is paying?"
        name="payerKind"
        value={chosen}
        onChange={(event) => choose(event.target.value)}
      >
        <option value="member">I am</option>
        <option value="organisation">A company or organisation</option>
        <option value="person">Another person</option>
      </SelectField>
      {chosen !== 'member' && (
        <>
          <Field
            label="Name of the payer"
            name="payerName"
            defaultValue={chosen === kind ? name : ''}
            key={chosen}
            minLength={2}
            maxLength={120}
            required
          />
          <Field
            label="Email of the payer"
            hint="The payment provider gets this address."
            name="payerEmail"
            type="email"
            maxLength={200}
            required
          />
        </>
      )}
    </>
  );
}
