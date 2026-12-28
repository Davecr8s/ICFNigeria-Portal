'use client';
import { useActionState, useMemo, type ReactNode } from 'react';
import type { AnswerStep } from '@/modules/membership';
import { Button } from '@/ui/button';
import { ErrorSummary, Field, SelectField } from '@/ui/field';
import { Alert } from '@/ui/status';
import { saveStepAction, type StepState } from '../actions';

type Values = Record<string, string>;
type FieldProps = (name: string) => {
  id: string;
  name: string;
  defaultValue: string;
  error?: string;
};
type Options = readonly (readonly [value: string, label: string])[];

function StepForm({
  step,
  version,
  answers,
  children,
}: {
  step: AnswerStep;
  version: string;
  answers: Values;
  children: (field: FieldProps) => ReactNode;
}) {
  const [state, send, pending] = useActionState<StepState, FormData>(saveStepAction, {});
  const errors = useMemo(
    () => Object.entries(state.errors ?? {}).map(([name, message]) => ({ fieldId: name, message })),
    [state.errors],
  );
  const values = state.values ?? answers;
  return (
    // The server decides, so its messages are the only ones shown.
    <form action={send} noValidate className="grid max-w-lg gap-6">
      {errors.length > 0 && <ErrorSummary errors={errors} />}
      <div role="alert" className="empty:sr-only">
        {state.error && <Alert tone="danger" title={state.error} />}
      </div>
      <input type="hidden" name="step" value={step} />
      <input type="hidden" name="version" value={version} />
      <div key={state.attempt ?? 0} className="grid gap-6">
        {children((name) => ({
          id: name,
          name,
          defaultValue: values[name] ?? '',
          error: state.errors?.[name],
        }))}
      </div>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" name="next" value="step" busy={pending}>
          {pending ? 'Please wait…' : 'Save and continue'}
        </Button>
        <Button type="submit" name="next" value="later" variant="secondary" busy={pending}>
          Save and finish later
        </Button>
      </div>
    </form>
  );
}

function Choices({ options }: { options: Options }) {
  return (
    <>
      <option value="">Choose</option>
      {options.map(([value, label]) => (
        <option key={value} value={value}>
          {label}
        </option>
      ))}
    </>
  );
}

type StepProps = { version: string; answers: Values };

export function AboutForm({ countries, ...props }: StepProps & { countries: Options }) {
  return (
    <StepForm step="about" {...props}>
      {(field) => (
        <>
          <Field
            label="Full name"
            hint="As it should appear on your membership record. Any alphabet is fine."
            autoComplete="name"
            maxLength={120}
            required
            {...field('fullName')}
          />
          <Field
            label="Other names (optional)"
            hint="Any name on your credential that is different, such as a former or shorter name. Separate them with commas."
            maxLength={200}
            {...field('otherNames')}
          />
          <Field
            label="Phone"
            hint="So that Membership can reach you about this application. Include the country code if it is not a Nigerian number."
            type="tel"
            autoComplete="tel"
            maxLength={40}
            required
            {...field('phone')}
          />
          <Field
            label="City or town"
            autoComplete="address-level2"
            maxLength={80}
            required
            {...field('city')}
          />
          <SelectField label="Country" autoComplete="country" required {...field('country')}>
            <Choices options={countries} />
          </SelectField>
          <Field
            label="Birthday (optional)"
            hint="Leaving this empty does not affect your application."
            type="date"
            autoComplete="bday"
            min="1900-01-01"
            {...field('birthday')}
          />
        </>
      )}
    </StepForm>
  );
}

export function CoachingForm(props: StepProps) {
  return (
    <StepForm step="coaching" {...props}>
      {(field) => (
        <>
          <Field
            label="Coaching niche (optional)"
            hint="Such as executive, career or wellness coaching."
            maxLength={200}
            {...field('niche')}
          />
          <Field
            label="LinkedIn profile (optional)"
            hint="Such as linkedin.com/in/your-name."
            inputMode="url"
            autoComplete="url"
            maxLength={300}
            {...field('linkedin')}
          />
        </>
      )}
    </StepForm>
  );
}

export function GlobalForm({ credentials, ...props }: StepProps & { credentials: Options }) {
  return (
    <StepForm step="global" {...props}>
      {(field) => (
        <>
          <SelectField
            label="Your ICF credential"
            hint="Membership checks this. Choose None if you do not hold one."
            required
            {...field('credential')}
          >
            <Choices options={credentials} />
          </SelectField>
          <SelectField label="Are you a member of ICF Global?" required {...field('globalMember')}>
            <Choices
              options={[
                ['yes', 'Yes'],
                ['no', 'No'],
              ]}
            />
          </SelectField>
          <Field
            label="ICF Global Identity Number (if applicable)"
            hint="This helps Membership check your record faster."
            autoComplete="off"
            maxLength={40}
            {...field('globalId')}
          />
        </>
      )}
    </StepForm>
  );
}
