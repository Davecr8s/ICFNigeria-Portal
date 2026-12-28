import { redirect } from 'next/navigation';
import { getOwnInvite } from '@/modules/identity';
import { getActor } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { homeFor } from '../routes';
import { returnTo } from '../sign-in/return-to';

/**
 * Sends a signed-in person to the page that they came for, or to the first area their roles allow. That page makes its
 * own check.
 */
export async function GET(request: Request) {
  const next = returnTo(new URL(request.url).searchParams.get('next'));
  const actor = await getActor();
  if (!actor) redirect(next ? `/sign-in?next=${encodeURIComponent(next)}` : '/sign-in');
  // Someone who was invited to an existing record answers that first.
  redirect(
    (await getOwnInvite(getDatabase(), actor)) ? '/account/claim' : (next ?? homeFor(actor)),
  );
}
