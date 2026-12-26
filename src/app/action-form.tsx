'use client';
import { unstable_rethrow } from 'next/navigation';
import {
  startTransition,
  useActionState,
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from 'react';
import { Button, type ButtonVariant } from '@/ui/button';
import { Alert } from '@/ui/status';
import { BackupCodes } from './backup-codes';
import { announceDone } from './last-action';

export type FormState = {
  error?: string;
  /** The name of the field that the error is about. */
  field?: string;
  done?: string;
  codes?: string[];
};

const lost =
  'We could not tell whether this was saved. Check your connection, then reload the page and look before you send it again.';

/** How long the page may take to show an answer that has arrived. */
const lateMs = 4_000;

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
  // Used only if the form is sent before scripts have loaded.
  const [early, send] = useActionState(action, {});
  const [answer, setAnswer] = useState<FormState>();
  const [pending, start] = useTransition();
  // The answer has arrived, but the page around the form has not been redrawn.
  const [late, setLate] = useState<FormState>();
  const state = answer ?? early;
  const form = useRef<HTMLFormElement>(null);
  const errorId = useId();
  const waiting = useRef<ReturnType<typeof setTimeout>>(undefined);
  const redrawing = useRef(false);
  useEffect(() => {
    redrawing.current = pending;
    if (!pending) clearTimeout(waiting.current);
    return () => clearTimeout(waiting.current);
  }, [pending]);
  useEffect(() => {
    if (state.done) form.current?.reset();
    return state.error && state.field
      ? pointAt(form.current?.elements.namedItem(state.field), errorId)
      : undefined;
  }, [state, errorId]);
  return (
    <form
      ref={form}
      action={send}
      // Sent by hand, because React empties the form after `action`, and a refused reason must not be lost.
      onSubmit={(event) => {
        event.preventDefault();
        const sent = event.currentTarget;
        const data = new FormData(sent);
        setLate(undefined);
        start(async () => {
          let next: FormState;
          try {
            next = await action(state, data);
          } catch (error) {
            // Moving to another page also arrives here, and is not a failure.
            unstable_rethrow(error);
            next = { error: lost };
          }
          if (next.done) announceDone(next.done, sent, () => redrawing.current);
          waiting.current = setTimeout(() => setLate(next), lateMs);
          startTransition(() => setAnswer(next));
        });
      }}
      className="grid justify-items-start gap-4"
    >
      {children && <div className="grid w-full max-w-md gap-4">{children}</div>}
      <div role="alert" id={errorId} className="empty:sr-only">
        {state.error && <Alert tone="danger" title={state.error} />}
      </div>
      <div role="status" className="empty:sr-only">
        {!(pending && late) && state.done && <Alert tone="success" title={state.done} />}
        {pending && late && (
          <Alert tone="info" title={late.done ?? late.error ?? 'The answer has arrived.'}>
            This page does not show it yet.{' '}
            <a href="" className="text-indigo underline">
              Reload the page
            </a>
          </Alert>
        )}
      </div>
      {state.codes && <BackupCodes codes={state.codes} />}
      <Button type="submit" variant={variant} busy={pending}>
        {pending ? 'Please wait…' : submit}
        {about && <span className="sr-only"> {about}</span>}
      </Button>
    </form>
  );
}

/** Marks the field, ties the message to it and goes there. */
function pointAt(field: Element | RadioNodeList | null | undefined, errorId: string) {
  if (
    !(
      field instanceof HTMLInputElement ||
      field instanceof HTMLSelectElement ||
      field instanceof HTMLTextAreaElement
    ) ||
    field.type === 'hidden'
  )
    return;
  const before = field.getAttribute('aria-describedby');
  field.setAttribute('aria-invalid', 'true');
  field.setAttribute('aria-describedby', [before, errorId].filter(Boolean).join(' '));
  field.focus();
  return () => {
    field.removeAttribute('aria-invalid');
    if (before) field.setAttribute('aria-describedby', before);
    else field.removeAttribute('aria-describedby');
  };
}
