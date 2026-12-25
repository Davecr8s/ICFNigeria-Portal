import type { ReactNode } from 'react';
import { Button } from './button';
import { Card } from './card';
import { Field } from './field';
import type { QueueState } from './queue-state';

/**
 * Downloads the list on the page. The file follows the chosen status, never the words somebody searched for: those can
 * be a person's name, and the record of the download must not hold one.
 */
export function ExportCard({
  title,
  action,
  state,
  hidden = {},
  children,
}: {
  title: string;
  action: string;
  /** Leave it out for a file that has no status to choose. */
  state?: QueueState;
  hidden?: Record<string, string>;
  children: ReactNode;
}) {
  return (
    <Card title={title}>
      <p className="mb-4 max-w-prose">{children} The download is recorded with your reason.</p>
      {state && (
        <p className="mb-4 max-w-prose">
          <strong className="text-ink">Status in the file: {state.status || 'All'}.</strong>
          {state.q && ' Your search words do not make the file smaller.'}
        </p>
      )}
      <form method="post" action={action} className="grid max-w-md gap-4">
        {Object.entries({ ...hidden, ...(state && { status: state.status }) }).map(
          ([name, value]) => (
            <input key={name} type="hidden" name={name} value={value} />
          ),
        )}
        <Field
          label="Reason for the download"
          name="reason"
          minLength={5}
          maxLength={1000}
          autoComplete="off"
          required
        />
        <div>
          <Button type="submit" variant="secondary">
            Download the file
          </Button>
        </div>
      </form>
    </Card>
  );
}
