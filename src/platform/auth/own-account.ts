import 'server-only';
import { eq } from 'drizzle-orm';
import { getDatabase } from '../database/client';
import { user } from '../database/schema';
import type { Actor } from '../permissions/policy';

/** Only ever the signed-in person's own account: there is no id to pass in. */
export async function getOwnAccount(actor: Actor) {
  const [account] = await getDatabase()
    .select({ name: user.name, email: user.email, emailVerified: user.emailVerified })
    .from(user)
    .where(eq(user.id, actor.userId));
  if (!account) throw new Error('The signed-in account no longer exists');
  return account;
}
