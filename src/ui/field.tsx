'use client';
import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { Icon } from './icons';

type Extras = {
  label: string;
  hint?: string;
  error?: string;
  /** Light words, for a form on a dark area. The input itself stays white. */
  onInk?: boolean;
};

const control =
  'file:rounded-control file:bg-paper file:text-ink file:mr-3 file:cursor-pointer file:border-0 file:px-3 file:py-1.5 file:font-semibold w-full min-h-11 rounded-control border border-control bg-white px-3 py-2 text-ink transition-colors hover:border-ink disabled:cursor-not-allowed disabled:border-line disabled:bg-line disabled:text-muted aria-invalid:border-2 aria-invalid:border-danger';

function useField({ hint, error }: Extras, givenId?: string) {
  const generated = useId();
  const id = givenId ?? generated;
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ');
  return {
    id,
    'aria-describedby': describedBy || undefined,
    'aria-invalid': error ? true : undefined,
  };
}

function Wrapper({
  id,
  label,
  hint,
  error,
  onInk,
  children,
}: Extras & { id: string; children: ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className={`font-semibold ${onInk ? 'text-white' : 'text-ink'}`}>
        {label}
      </label>
      {hint && (
        <p id={`${id}-hint`} className={`text-sm ${onInk ? 'text-white' : 'text-muted'}`}>
          {hint}
        </p>
      )}
      {children}
      {error && (
        <p
          id={`${id}-error`}
          className="text-danger flex items-start gap-1.5 text-sm font-semibold"
        >
          <Icon name="warning" />
          {error}
        </p>
      )}
    </div>
  );
}

export function Field({ label, hint, error, onInk, ...props }: ComponentProps<'input'> & Extras) {
  const attributes = useField({ label, hint, error }, props.id);
  return (
    <Wrapper id={attributes.id} label={label} hint={hint} error={error} onInk={onInk}>
      <input {...props} {...attributes} className={control} />
    </Wrapper>
  );
}

/** A password that its owner can look at before sending it. */
export function PasswordField({
  label,
  hint,
  error,
  onInk,
  eye = false,
  ...props
}: Omit<ComponentProps<'input'>, 'type'> &
  Extras & {
    /** An eye instead of the word "Show". */
    eye?: boolean;
  }) {
  const attributes = useField({ label, hint, error }, props.id);
  const [shown, setShown] = useState(false);
  return (
    <Wrapper id={attributes.id} label={label} hint={hint} error={error} onInk={onInk}>
      <div className="relative">
        <input
          {...props}
          {...attributes}
          type={shown ? 'text' : 'password'}
          // A password on show must not be corrected, or sent to a spelling service.
          spellCheck={false}
          autoCapitalize="none"
          autoCorrect="off"
          className={`${control} pr-20`}
        />
        <button
          type="button"
          aria-pressed={shown}
          onClick={() => setShown(!shown)}
          className="text-indigo hover:text-indigo-dark rounded-control absolute inset-y-0 right-0 min-w-16 px-3 font-semibold underline underline-offset-4 focus-visible:-outline-offset-4 focus-visible:outline-indigo!"
        >
          {eye ? (
            <>
              <Icon name={shown ? 'eyeOff' : 'eye'} className="mx-auto size-6" />
              <span className="sr-only">Show password</span>
            </>
          ) : (
            <>
              Show<span className="sr-only"> password</span>
            </>
          )}
        </button>
      </div>
    </Wrapper>
  );
}

export function SelectField({ label, hint, error, ...props }: ComponentProps<'select'> & Extras) {
  const attributes = useField({ label, hint, error }, props.id);
  return (
    <Wrapper id={attributes.id} label={label} hint={hint} error={error}>
      <select {...props} {...attributes} className={control} />
    </Wrapper>
  );
}

export function TextAreaField({
  label,
  hint,
  error,
  ...props
}: ComponentProps<'textarea'> & Extras) {
  const attributes = useField({ label, hint, error }, props.id);
  return (
    <Wrapper id={attributes.id} label={label} hint={hint} error={error}>
      <textarea rows={4} {...props} {...attributes} className={control} />
    </Wrapper>
  );
}

export function Checkbox({ label, ...props }: ComponentProps<'input'> & { label: string }) {
  return (
    <label className="text-ink flex min-h-11 items-center gap-3">
      <input {...props} type="checkbox" className="accent-indigo size-5 shrink-0" />
      {label}
    </label>
  );
}

/** Takes focus when it appears, so everyone learns that the form was not sent. */
export function ErrorSummary({ errors }: { errors: { fieldId: string; message: string }[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useEffect(() => ref.current?.focus(), [errors]);
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="group"
      aria-labelledby={titleId}
      className="border-danger rounded-panel bg-danger-soft grid gap-2 border-2 p-4"
    >
      <p id={titleId} className="text-danger font-bold">
        Check the following
      </p>
      <ul className="grid gap-1">
        {errors.map(({ fieldId, message }) => (
          <li key={fieldId}>
            <a href={`#${fieldId}`} className="text-danger inline-block py-1 underline">
              {message}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
