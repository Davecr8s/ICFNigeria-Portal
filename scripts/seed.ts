/** Creates one invented account per role. Refuses to run outside development and test. */
import { randomBytes, randomUUID } from 'node:crypto';
import { hashPassword } from 'better-auth/crypto';
import { eq } from 'drizzle-orm';
import { getEnv } from '../src/platform/config/env';
import { getDatabase } from '../src/platform/database/client';
import { account, roleAssignment, user } from '../src/platform/database/schema';
import { roles } from '../src/platform/permissions/roles';
import { loadEnvFile } from './load-env';

loadEnvFile('.env.local');
const { APP_ENV } = getEnv();
if (APP_ENV !== 'development' && APP_ENV !== 'test') {
  throw new Error(`Refusing to create synthetic accounts in ${APP_ENV}`);
}

const password = process.env.SEED_PASSWORD || randomBytes(12).toString('base64url');
const hash = await hashPassword(password);
const db = getDatabase();
let created = 0;

for (const role of roles) {
  const email = `${role.replaceAll('_', '-')}@example.test`;
  const [found] = await db.select({ id: user.id }).from(user).where(eq(user.email, email));
  if (found) continue;
  await db.transaction(async (tx) => {
    const id = randomUUID();
    await tx
      .insert(user)
      .values({ id, name: `Synthetic ${role.replaceAll('_', ' ')}`, email, emailVerified: true });
    await tx.insert(account).values({
      id: randomUUID(),
      accountId: id,
      providerId: 'credential',
      userId: id,
      password: hash,
    });
    await tx
      .insert(roleAssignment)
      .values({ userId: id, role, grantReason: 'Synthetic seed data' });
  });
  created += 1;
}

await db.$client.end();
console.log(
  created
    ? `Created ${created} synthetic accounts (<role>@example.test). Password: ${password}`
    : 'Synthetic accounts already exist. Nothing was changed.',
);
