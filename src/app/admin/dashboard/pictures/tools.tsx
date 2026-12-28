'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { FormState } from '@/app/action-form';
import { Button } from '@/ui/button';
import { Dialog } from '@/ui/dialog';
import { Field } from '@/ui/field';
import { describeAction, eraseAction } from './actions';
import { AddPicture } from './add-picture';

const lost = 'We could not tell whether this worked. Reload the page and look.';

export function AddToLibrary() {
  const router = useRouter();
  return <AddPicture onReady={() => router.refresh()} />;
}

/** The two things that can be done with an added picture. */
export function PictureTools({
  id,
  description,
  erasable,
}: {
  id: string;
  description: string;
  /** Not while visitors see it. The server looks again. */
  erasable: boolean;
}) {
  const [words, setWords] = useState(description);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string>();
  const run = async (work: () => Promise<FormState>) => {
    setError(undefined);
    setError((await work().catch(() => ({ error: lost }))).error);
  };
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-3">
        <Dialog
          trigger="Change description"
          title="What does this picture show?"
          actions={
            <>
              <Button
                type="submit"
                onClick={() => run(() => describeAction({ id, description: words }))}
              >
                Save description
              </Button>
              <Button type="submit" variant="secondary">
                Go back
              </Button>
            </>
          }
        >
          <Field
            label="Description"
            hint="Pages that show the picture already keep the words they were published with."
            value={words}
            maxLength={300}
            autoComplete="off"
            onChange={(event) => setWords(event.target.value)}
          />
        </Dialog>
        {erasable && (
          <Dialog
            trigger="Erase"
            title="Erase this picture?"
            actions={
              <>
                <Button
                  type="submit"
                  variant="danger"
                  onClick={() => run(() => eraseAction({ id, reason }))}
                >
                  Erase it
                </Button>
                <Button type="submit" variant="secondary">
                  Keep it
                </Button>
              </>
            }
          >
            <div className="grid gap-4">
              <p>
                This cannot be undone. A draft or an earlier version that uses it will need another
                picture before you can publish it. Backups keep a copy until they expire.
              </p>
              <Field
                label="Why?"
                hint="The change history shows this. Write no names."
                value={reason}
                maxLength={200}
                autoComplete="off"
                onChange={(event) => setReason(event.target.value)}
              />
            </div>
          </Dialog>
        )}
      </div>
      <p role="alert" className="text-danger font-semibold empty:hidden">
        {error}
      </p>
    </div>
  );
}
