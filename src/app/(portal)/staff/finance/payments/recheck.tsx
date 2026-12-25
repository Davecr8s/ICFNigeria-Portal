import { ActionForm, type FormState } from '@/app/action-form';
import { Card } from '@/ui/card';
import { TextAreaField } from '@/ui/field';

/** Asks the provider again. It never lets anyone say that something was paid. */
export function Recheck({
  action,
  name,
  value,
}: {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  name: 'payment' | 'notice';
  value: string;
}) {
  return (
    <Card title="Check again">
      <p className="mb-4 max-w-prose">
        The portal asks the payment provider again and records what it says. You cannot confirm a
        payment yourself. Your reason is kept in the history.
      </p>
      <ActionForm action={action} submit="Check again" variant="secondary">
        <input type="hidden" name={name} value={value} />
        <TextAreaField label="Reason" name="reason" minLength={5} maxLength={1000} required />
      </ActionForm>
    </Card>
  );
}
