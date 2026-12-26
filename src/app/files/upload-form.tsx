'use client';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent, type ReactNode } from 'react';
import type { FormState } from '../action-form';
import { fileTypes, kindRules, type FileKind } from '@/platform/files/kinds';
import { Button } from '@/ui/button';
import { Field } from '@/ui/field';
import { Alert } from '@/ui/status';

const problems: Record<string, string> = {
  not_allowed: 'You cannot add this kind of file.',
  unavailable: 'Files cannot be added at the moment. Nothing was saved.',
  empty: 'Choose a file that is not empty.',
  too_large: 'That file is too large.',
  wrong_type: 'That kind of file is not accepted, or the file is not what its name says.',
  too_many: 'You have added many files. Try again in an hour.',
  signed_out: 'You have been signed out. Sign in and try again.',
};
const failed = 'The file could not be sent. Check your connection and try again.';

/** Sends one file to be checked. The server repeats every rule shown here. */
export function UploadForm({
  kind,
  attach,
  children,
  added = 'Added to the list above.',
  optional = false,
  submit = 'Send file',
}: {
  kind: FileKind;
  /** Links the stored file to a record. Receives `file` and the values of `children`. */
  attach?: (state: FormState, form: FormData) => Promise<FormState>;
  /** Extra fields for `attach`. */
  children?: ReactNode;
  /** Shown when `attach` has worked. */
  added?: string;
  /** The form can also be sent without a file. */
  optional?: boolean;
  submit?: string;
}) {
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [done, setDone] = useState(false);
  const [pending, setPending] = useState(false);
  const rule = kindRules[kind];
  const names = rule.types.map((type) => fileTypes[type].name);
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names.at(-1)}` : names[0];

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const details = new FormData(form);
    setError(undefined);
    setDone(false);
    const file = details.get('file');
    if (file instanceof File && file.size > rule.maxBytes) return setError(problems.too_large);
    setPending(true);
    if (optional && attach && !(file instanceof File && file.size > 0)) {
      details.delete('file');
      try {
        const problem = (await attach({}, details)).error;
        if (problem) setError(problem);
        else {
          form.reset();
          setDone(true);
        }
        // Every `attach` action already answers with the fresh page. A second request would only repeat it.
      } catch {
        setError(failed);
      }
      return setPending(false);
    }
    const body = new FormData();
    body.set('kind', kind);
    if (file) body.set('file', file);
    try {
      const response = await fetch('/api/files', { method: 'POST', body });
      if (response.ok) {
        const { id } = (await response.json()) as { id: string };
        details.set('file', id);
        const problem = attach && (await attach({}, details)).error;
        if (problem) setError(problem);
        else {
          form.reset();
          setDone(true);
        }
        if (!attach) router.refresh();
      } else {
        const answer = (await response.json().catch(() => ({}))) as { error?: string };
        setError(problems[answer.error ?? ''] ?? failed);
      }
    } catch {
      setError(failed);
    }
    setPending(false);
  }

  return (
    <form onSubmit={send} className="grid max-w-md justify-items-stretch gap-4">
      {children}
      <Field
        label={optional ? `${rule.label}, if you have one` : rule.label}
        hint={`${list}, up to ${rule.maxBytes / 1024 / 1024} MB. ${rule.hint ? `${rule.hint} ` : ''}It is checked before anyone can open it.`}
        error={error}
        name="file"
        type="file"
        accept={rule.types
          .flatMap((type) => fileTypes[type].extensions.map((extension) => `.${extension}`))
          .join(',')}
        required={!optional}
      />
      <div role="status" className="empty:sr-only">
        {done && <Alert tone="success" title={attach ? added : 'Received. It is being checked.'} />}
      </div>
      <Button type="submit" busy={pending}>
        {pending ? 'Sending…' : submit}
      </Button>
    </form>
  );
}
