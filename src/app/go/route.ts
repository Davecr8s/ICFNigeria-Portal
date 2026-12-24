import { redirect } from 'next/navigation';
import { getActor } from '@/platform/auth/access';
import { homeFor } from '../routes';

/** Sends a signed-in person to the first area their roles allow. That page makes its own check. */
export async function GET() {
  const actor = await getActor();
  redirect(actor ? homeFor(actor) : '/sign-in');
}
