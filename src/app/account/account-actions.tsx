import Link from 'next/link';
import { buttonClass } from '@/ui/button';
import { SessionWatch } from '../session-watch';
import { SignOutButton } from '../sign-out-button';

/** The header links for a signed-in person. */
export function AccountActions() {
  return (
    <div className="flex flex-wrap items-center gap-x-1 gap-y-2">
      <Link href="/account/security" className={buttonClass('quiet')}>
        Account security
      </Link>
      <SignOutButton />
      <SessionWatch />
    </div>
  );
}
