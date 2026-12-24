'use client';
import { startTransition, useActionState, useEffect, useRef, type ReactNode } from 'react';
import { Button, type ButtonVariant } from '@/ui/button';
import { Alert } from '@/ui/status';
import { BackupCodes } from './backup-codes';

export type FormState = { error?: string; done?: string; codes?: string[] };

/** A form for a server action. The action checks access itself. */
export function ActionForm({
  action,
  children,
  submit,
  about,
  variant,
}: {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  children?: ReactNode;
  submit: string;
  /** Tells screen reader users which item the button is for. */
  about?: string;
  variant?: ButtonVariant;
}) {
  const [state, send, pending] = useActionState(action, {});
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.done) form.current?.reset();
  }, [state]);
  return (
    <form
      ref={form}
      action={send}
      // Sent by hand, because React empties the form after `action`, and a refused reason must not be lost.
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => send(data));
      }}
      className="grid justify-items-start gap-4"
    >
      {children && <div className="grid w-full max-w-md gap-4">{children}</div>}
      <div role="alert" className="empty:hidden">
        {state.error && <Alert tone="danger" title={state.error} />}
      </div>
      <div role="status" className="empty:hidden">
        {state.done && <Alert tone="success" title={state.done} />}
      </div>
      {state.codes && <BackupCodes codes={state.codes} />}
      <Button type="submit" variant={variant} disabled={pending}>
        {pending ? 'Please wait…' : submit}
        {about && <span className="sr-only"> {about}</span>}
      </Button>
    </form>
  );
}
