import { redirect } from 'next/navigation';
import { getActor } from '@/platform/auth/access';
import { decide } from '@/platform/permissions/policy';
import { staffPermissions } from '../staff/permissions';

/** Sends a signed-in person to the first area their roles allow. */
export async function GET() {
  const actor = await getActor();
  if (!actor) redirect('/sign-in');
  if (staffPermissions.some((p) => decide(actor, p) === 'allowed')) redirect('/staff');
  if (decide(actor, 'board_overview:view') === 'allowed') redirect('/board');
  redirect('/member'); // applies its own check and explains any refusal
}
