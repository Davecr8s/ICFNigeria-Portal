import Link from 'next/link';
import { countUnread } from '@/modules/notifications';
import { getActor } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { buttonClass } from '@/ui/button';
import { SessionWatch } from '../session-watch';
import { SignOutButton } from '../sign-out-button';

/** The header links for a signed-in person. */
export async function AccountActions() {
  const actor = await getActor();
  const unread = actor ? await countUnread(getDatabase(), actor) : 0;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 sm:gap-x-1 sm:gap-y-2">
      <Link href="/account/messages" className={`${buttonClass('quiet')} max-sm:px-0`}>
        Messages{unread > 0 && ` (${unread} new)`}
      </Link>
      <Link href="/account/security" className={`${buttonClass('quiet')} max-sm:px-0`}>
        Account security
      </Link>
      <SignOutButton />
      <SessionWatch />
    </div>
  );
}
