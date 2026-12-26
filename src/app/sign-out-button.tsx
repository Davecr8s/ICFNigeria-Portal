'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { authClient } from '@/platform/auth/client';
import { Button } from '@/ui/button';

export function SignOutButton() {
  const router = useRouter();
  const [failed, setFailed] = useState(false);

  async function signOut() {
    const { error } = await authClient.signOut().catch(() => ({ error: true }));
    if (error) return setFailed(true);
    router.replace('/sign-in');
    router.refresh();
  }

  return (
    <div className="flex items-center gap-3">
      <span role="status" className="text-danger text-sm font-semibold empty:sr-only">
        {failed && 'You are still signed in. Try again.'}
      </span>
      <Button variant="secondary" onClick={signOut} className="max-sm:px-3">
        Sign out
      </Button>
    </div>
  );
}
