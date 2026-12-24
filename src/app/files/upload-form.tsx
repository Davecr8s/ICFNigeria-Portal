'use client';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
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
export function UploadForm({ kind }: { kind: FileKind }) {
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
    const body = new FormData(form);
    setError(undefined);
    setDone(false);
    const file = body.get('file');
    if (file instanceof File && file.size > rule.maxBytes) return setError(problems.too_large);
    setPending(true);
    try {
      const response = await fetch('/api/files', { method: 'POST', body });
      if (response.ok) {
        form.reset();
        setDone(true);
        router.refresh();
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
      <input type="hidden" name="kind" value={kind} />
      <Field
        label={rule.label}
        hint={`${list}, up to ${rule.maxBytes / 1024 / 1024} MB. It is checked before anyone can open it.`}
        error={error}
        name="file"
        type="file"
        accept={rule.types
          .flatMap((type) => fileTypes[type].extensions.map((extension) => `.${extension}`))
          .join(',')}
        required
      />
      <div role="status" className="empty:hidden">
        {done && <Alert tone="success" title="Received. It is being checked." />}
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? 'Sending…' : 'Send file'}
      </Button>
    </form>
  );
}
