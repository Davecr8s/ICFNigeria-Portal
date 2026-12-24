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
    <div className="flex flex-wrap items-center gap-x-1 gap-y-2">
      <Link href="/account/messages" className={buttonClass('quiet')}>
        Messages{unread > 0 && ` (${unread} new)`}
      </Link>
      <Link href="/account/security" className={buttonClass('quiet')}>
        Account security
      </Link>
      <SignOutButton />
      <SessionWatch />
    </div>
  );
}
