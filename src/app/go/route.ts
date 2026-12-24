import { redirect } from 'next/navigation';
import { getOwnInvite } from '@/modules/identity';
import { getActor } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { homeFor } from '../routes';

/** Sends a signed-in person to the first area their roles allow. That page makes its own check. */
export async function GET() {
  const actor = await getActor();
  if (!actor) redirect('/sign-in');
  // Someone who was invited to an existing record answers that first.
  redirect((await getOwnInvite(getDatabase(), actor)) ? '/account/claim' : homeFor(actor));
}
