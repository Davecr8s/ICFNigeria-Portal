import type { Metadata } from 'next';
import { Shell } from '@/ui/shell';
import { SignInForm } from './sign-in-form';

export const metadata: Metadata = { title: 'Sign in' };

export default function SignInPage() {
  return (
    <Shell>
      <div className="grid max-w-md gap-6">
        <h1 className="text-3xl md:text-4xl">Sign in</h1>
        <SignInForm />
      </div>
    </Shell>
  );
}
