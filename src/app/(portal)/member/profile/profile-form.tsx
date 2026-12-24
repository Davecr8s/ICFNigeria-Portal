'use client';
import { startTransition, useActionState, useMemo, useState } from 'react';
import type { ProfileFields } from '@/modules/identity';
import { Button } from '@/ui/button';
import { Checkbox, ErrorSummary, Field, SelectField, TextAreaField } from '@/ui/field';
import { Alert } from '@/ui/status';
import { saveProfileAction, type ProfileState } from './actions';

export function ProfileForm({
  fields,
  version,
  countries,
  states,
  biographyLimit,
}: {
  fields: ProfileFields;
  version: string;
  countries: readonly (readonly [code: string, name: string])[];
  states: readonly string[];
  biographyLimit: number;
}) {
  const [state, send, pending] = useActionState<ProfileState, FormData>(saveProfileAction, {
    version,
  });
  const [country, setCountry] = useState(fields.country);
  const errors = useMemo(
    () => Object.entries(state.errors ?? {}).map(([fieldId, message]) => ({ fieldId, message })),
    [state.errors],
  );
  const field = (name: Exclude<keyof ProfileFields, `show${string}`>) => ({
    id: name,
    name,
    defaultValue: fields[name],
    error: state.errors?.[name],
  });
  const heading = 'text-ink mb-4 text-lg font-bold';
  return (
    <form
      noValidate
      // Sent by hand, because React empties the form after `action`, and nothing typed may be lost.
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => send(data));
      }}
      className="grid max-w-lg gap-8"
    >
      {errors.length > 0 && <ErrorSummary errors={errors} />}
      <input type="hidden" name="version" value={state.version} />
      <fieldset className="grid gap-5">
        <legend className={heading}>Your coaching</legend>
        <TextAreaField
          label="Biography"
          hint={`Up to ${biographyLimit} characters.`}
          rows={7}
          maxLength={biographyLimit}
          {...field('biography')}
        />
        <Field
          label="Coaching niche"
          hint="Such as executive, career or wellness coaching."
          maxLength={200}
          {...field('coachingNiche')}
        />
        <Field
          label="LinkedIn profile"
          hint="Such as linkedin.com/in/your-name."
          inputMode="url"
          autoComplete="url"
          maxLength={300}
          {...field('linkedinUrl')}
        />
      </fieldset>
      <fieldset className="grid gap-5">
        <legend className={heading}>Contact and place</legend>
        <Field label="Phone" type="tel" autoComplete="tel" maxLength={40} {...field('phone')} />
        <Field
          label="City or town"
          autoComplete="address-level2"
          maxLength={80}
          {...field('city')}
        />
        <SelectField
          label="Country"
          autoComplete="country"
          {...field('country')}
          onChange={(event) => setCountry(event.target.value)}
        >
          <option value="">Choose</option>
          {countries.map(([code, name]) => (
            <option key={code} value={code}>
              {name}
            </option>
          ))}
        </SelectField>
        {country === 'NG' ? (
          <SelectField key="state" label="State" {...field('region')}>
            <option value="">Choose</option>
            {states.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </SelectField>
        ) : (
          <Field key="region" label="State or region" maxLength={80} {...field('region')} />
        )}
        <Field
          label="Birthday"
          hint="Optional. Only you can see it, and it is never in the directory."
          type="date"
          autoComplete="bday"
          min="1900-01-01"
          {...field('birthday')}
        />
      </fieldset>
      <fieldset className="grid gap-2">
        <legend className={heading}>What other members may see</legend>
        <p>
          The directory is for current members only. If you appear, it shows your name, photo,
          biography, niche, LinkedIn profile, place and verified credential.
        </p>
        <Checkbox
          label="Show me in the member directory"
          id="showInDirectory"
          name="showInDirectory"
          defaultChecked={fields.showInDirectory}
        />
        <Checkbox
          label="Also show the email I sign in with"
          name="showEmail"
          defaultChecked={fields.showEmail}
        />
        <Checkbox label="Also show my phone" name="showPhone" defaultChecked={fields.showPhone} />
      </fieldset>
      <div role="alert" className="empty:hidden">
        {state.error && <Alert tone="danger" title={state.error} />}
      </div>
      <div role="status" className="empty:hidden">
        {state.done && <Alert tone="success" title="Saved." />}
      </div>
      <Button type="submit" disabled={pending} className="justify-self-start">
        {pending ? 'Please wait…' : 'Save your details'}
      </Button>
    </form>
  );
}
