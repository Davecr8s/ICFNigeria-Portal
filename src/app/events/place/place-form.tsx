'use client';
import { useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import { AuthForm } from '../../auth-form';
import { sendAboutEvent } from '../send';

/** A button, not the link alone: programs that check email open links too. */
export function PlaceForm({
  token,
  action,
  submit,
  children,
}: {
  token: string;
  action: 'confirm' | 'cancel';
  submit: string;
  children: ReactNode;
}) {
  const router = useRouter();
  return (
    <AuthForm
      submit={submit}
      onSend={async () => {
        const problem = await sendAboutEvent({ action, token });
        router.refresh();
        return problem;
      }}
    >
      {children}
    </AuthForm>
  );
}
