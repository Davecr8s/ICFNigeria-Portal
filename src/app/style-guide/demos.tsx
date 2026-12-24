'use client';
import { useState, type FormEvent } from 'react';
import { Button } from '@/ui/button';
import { AlertDialog, Dialog } from '@/ui/dialog';
import { ErrorSummary, Field } from '@/ui/field';
import { Alert } from '@/ui/status';

const required = { 'demo-name': 'Enter a name', 'demo-reference': 'Enter a reference' };

export function FormDemo() {
  const [errors, setErrors] = useState<{ fieldId: string; message: string }[]>([]);
  const [sent, setSent] = useState(false);
  const errorFor = (id: string) => errors.find((error) => error.fieldId === id)?.message;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const found = Object.entries(required)
      .filter(([id]) => !String(form.get(id) ?? '').trim())
      .map(([fieldId, message]) => ({ fieldId, message }));
    setErrors(found);
    setSent(found.length === 0);
  }

  return (
    <form noValidate onSubmit={submit} className="border-line grid max-w-lg gap-5 border-t pt-6">
      <h3>Error summary</h3>
      {errors.length > 0 && <ErrorSummary errors={errors} />}
      <Field label="Name" id="demo-name" name="demo-name" error={errorFor('demo-name')} />
      <Field
        label="Reference"
        id="demo-reference"
        name="demo-reference"
        error={errorFor('demo-reference')}
      />
      <Button type="submit" className="justify-self-start">
        Check form
      </Button>
      <div role="status">{sent && <Alert tone="success" title="No errors found" />}</div>
    </form>
  );
}

export function DialogDemo() {
  const [alert, setAlert] = useState(false);
  const close = () => setAlert(false);
  return (
    <div className="flex flex-wrap gap-3">
      <Button variant="secondary" onClick={() => setAlert(true)}>
        Show an urgent message
      </Button>
      {alert && (
        <AlertDialog
          title="Your session is about to time out"
          onCancel={close}
          actions={<Button onClick={close}>Stay signed in</Button>}
        >
          Used only when an answer is needed now.
        </AlertDialog>
      )}
      <Dialog
        trigger="Decline application"
        title="Decline this application?"
        actions={
          <>
            <Button type="submit" variant="danger">
              Decline
            </Button>
            <Button type="submit" variant="secondary">
              Keep open
            </Button>
          </>
        }
      >
        The applicant will see your reason.
      </Dialog>
    </div>
  );
}
