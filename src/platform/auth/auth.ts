import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { nextCookies } from 'better-auth/next-js';
import { twoFactor } from 'better-auth/plugins';
import { recordAudit } from '../audit/record';
import { getEnv } from '../config/env';
import { getDatabase } from '../database/client';
import * as schema from '../database/schema';
import { enqueue } from '../jobs/client';

function createAuth() {
  const env = getEnv();
  const db = getDatabase();

  return betterAuth({
    appName: 'ICF Nigeria Portal',
    baseURL: env.APP_URL,
    secret: env.AUTH_SECRET,
    trustedOrigins: [env.APP_URL],
    database: drizzleAdapter(db, { provider: 'pg', schema, transaction: true }),
    emailAndPassword: {
      enabled: true,
      // Registration opens with the applicant journey (playbook step P10).
      disableSignUp: true,
      requireEmailVerification: true,
      minPasswordLength: 12,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }) => {
        await enqueue(db, 'email.send', {
          to: user.email,
          subject: 'Reset your ICF Nigeria Portal password',
          text: `Use this link to choose a new password:\n\n${url}\n\nIf you did not ask for this, you can ignore this email.`,
        });
      },
    },
    emailVerification: {
      sendVerificationEmail: async ({ user, url }) => {
        await enqueue(db, 'email.send', {
          to: user.email,
          subject: 'Confirm your email address',
          text: `Use this link to confirm your email address:\n\n${url}`,
        });
      },
    },
    session: {
      expiresIn: 60 * 60 * 12,
      updateAge: 60 * 60,
      // No cookie cache: a revoked session must stop working at once.
      cookieCache: { enabled: false },
    },
    rateLimit: { enabled: true, storage: 'database' },
    advanced: {
      cookiePrefix: 'icf',
      useSecureCookies: env.APP_URL.startsWith('https://'),
    },
    databaseHooks: {
      session: {
        create: {
          after: async (session) => {
            await recordAudit(db, {
              actorId: session.userId,
              action: 'session.created',
              targetType: 'session',
              targetId: session.id,
            });
          },
        },
      },
    },
    // nextCookies must stay last.
    plugins: [twoFactor({ issuer: 'ICF Nigeria Portal' }), nextCookies()],
  });
}

let instance: ReturnType<typeof createAuth> | undefined;

export function getAuth() {
  instance ??= createAuth();
  return instance;
}
