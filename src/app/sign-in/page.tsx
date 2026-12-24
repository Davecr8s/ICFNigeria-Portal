import type { Metadata } from 'next';
import { PageShell } from '../page-shell';
import { SignInForm } from './sign-in-form';

export const metadata: Metadata = { title: 'Sign in' };

export default function SignInPage() {
  return (
    <PageShell>
      <div className="grid max-w-md gap-6">
        <h1 className="text-title">Sign in</h1>
        <SignInForm />
      </div>
    </PageShell>
  );
}
