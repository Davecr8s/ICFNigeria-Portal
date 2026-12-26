'use client';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Button, type ButtonVariant } from './button';
import { Icon } from './icons';

const panel =
  'rounded-panel text-body backdrop:bg-ink/60 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-y-auto bg-white p-5 md:p-6';

/** Uses the browser's modal dialog, which traps focus, closes on Escape and returns focus.
    Submit buttons in `actions` close it. */
export function Dialog({
  trigger,
  triggerVariant = 'secondary',
  title,
  children,
  actions,
}: {
  trigger: string;
  triggerVariant?: ButtonVariant;
  title: string;
  children: ReactNode;
  actions: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  return (
    <>
      <Button variant={triggerVariant} onClick={() => ref.current?.showModal()}>
        {trigger}
      </Button>
      <dialog ref={ref} aria-labelledby={titleId} className={panel}>
        <div className="flex items-start justify-between gap-4">
          <h2 id={titleId} className="text-heading pt-2">
            {title}
          </h2>
          <button
            type="button"
            onClick={() => ref.current?.close()}
            aria-label="Close"
            className="rounded-control text-ink hover:bg-line grid size-11 shrink-0 place-items-center forced-colors:border"
          >
            <Icon name="close" />
          </button>
        </div>
        <div className="mt-3">{children}</div>
        <form method="dialog" className="mt-6 flex flex-wrap gap-3">
          {actions}
        </form>
      </dialog>
    </>
  );
}

/** Interrupts with something that needs an answer now. Open for as long as it is on the page. */
export function AlertDialog({
  title,
  children,
  actions,
  onCancel,
}: {
  title: string;
  children: ReactNode;
  actions: ReactNode;
  /** Escape was pressed. */
  onCancel: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      role="alertdialog"
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-text`}
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
      className={panel}
    >
      <h2 id={`${id}-title`} className="text-heading">
        {title}
      </h2>
      <div id={`${id}-text`} className="mt-3">
        {children}
      </div>
      <div className="mt-6 flex flex-wrap gap-3">{actions}</div>
    </dialog>
  );
}
