'use client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button } from '@/ui/button';
import { Checkbox, Field } from '@/ui/field';
import { Alert } from '@/ui/status';
import { readStateAction } from './actions';

const megabytes = 10;
const problems: Record<string, string> = {
  not_allowed: 'Your role does not allow this.',
  unavailable: 'Pictures cannot be added at the moment. Nothing was saved.',
  empty: 'Choose a file that is not empty.',
  too_large: `That file is too large. ${megabytes} MB is the most.`,
  wrong_type: 'That is not a JPG or PNG picture, or it is not what its name says.',
  too_many: 'You have added many files. Try again in an hour.',
  signed_out: 'You have been signed out. Sign in and try again.',
  invalid_input: 'Describe the picture, and confirm that the people in it agree.',
};
const failed = 'The picture could not be sent. Check your connection and try again.';
const refused = 'The picture did not pass the check. It may be damaged. Nothing was kept.';
const waiting = 'Received. It is being checked, which can take a minute.';

/** Sends one picture to be checked, and waits until it can be used. The server repeats every rule shown here. */
export function AddPicture({ onReady }: { onReady: (id: string) => void }) {
  const [error, setError] = useState<string>();
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);

  async function waitFor(id: string) {
    for (let tries = 0; tries < 45 && here.current; tries++) {
      const state = await readStateAction(id);
      if (state === 'refused') return setError(refused);
      if (state === 'ready') {
        setStatus('Ready. You can use it on a page.');
        return onReady(id);
      }
      await new Promise((done) => setTimeout(done, 2000));
    }
    setStatus('It is still being checked. Look again in a few minutes.');
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();
    const form = event.currentTarget;
    const body = new FormData(form);
    const file = body.get('file');
    setError(undefined);
    setStatus('');
    if (file instanceof File && file.size > megabytes * 1024 * 1024)
      return setError(problems.too_large);
    setBusy(true);
    try {
      const response = await fetch('/api/website-picture', { method: 'POST', body });
      const answer = (await response.json().catch(() => ({}))) as { id?: string; error?: string };
      if (answer.id) {
        form.reset();
        setStatus(waiting);
        await waitFor(answer.id);
      } else setError(problems[answer.error ?? ''] ?? failed);
    } catch {
      setError(failed);
    }
    setBusy(false);
  }

  return (
    <form onSubmit={send} className="grid max-w-xl gap-4">
      <Field
        label="Picture"
        hint={`JPG or PNG, up to ${megabytes} MB. For a homepage slide it should be at least 1800 pixels wide.`}
        name="file"
        type="file"
        accept=".jpg,.jpeg,.png"
        required
      />
      <Field
        label="What it shows"
        hint="For people who cannot see it. One short sentence, such as: Three people talking over coffee."
        name="description"
        maxLength={300}
        autoComplete="off"
        required
      />
      <Checkbox
        name="agreed"
        value="yes"
        required
        label="The people in it agree to be on the website, or nobody is in it. For a child, a parent or guardian agreed too."
      />
      <div role="alert" className="empty:hidden">
        {error && <Alert tone="danger" title={error} />}
      </div>
      <p role="status" className="text-ink font-semibold empty:sr-only">
        {!error && status}
      </p>
      <div>
        <Button type="submit" busy={busy}>
          {busy ? 'Sending and checking…' : 'Add picture'}
        </Button>
      </div>
    </form>
  );
}
