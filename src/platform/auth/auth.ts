import { APIError, createAuthMiddleware, getSessionFromCtx } from 'better-auth/api';
import { betterAuth, type BetterAuthOptions } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { nextCookies } from 'better-auth/next-js';
import { twoFactor } from 'better-auth/plugins';
import { randomUUID } from 'node:crypto';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { recordAudit } from '../audit/record';
import { getEnv } from '../config/env';
import { getDatabase } from '../database/client';
import * as schema from '../database/schema';
import { queueMessage } from '../messages/queue';
import { admitApplicant } from './applicants';
import { clearLimit, withinLimit } from './limits';
import { libraryPrefix, storedLink } from './links';
import { longestSessionHours } from './session-rules';
import { idleEnd } from './session-time';
import { isDeployed, isTestIdentity } from './test-identity';

type HookContext = Parameters<Parameters<typeof createAuthMiddleware>[0]>[0];

const codePaths = ['/two-factor/verify-totp', '/two-factor/verify-backup-code'];
const textOf = (value: unknown) => (typeof value === 'string' ? value : '');

const tooMany = () =>
  new APIError('TOO_MANY_REQUESTS', {
    code: 'TOO_MANY_ATTEMPTS',
    message: 'Too many attempts. Try again later.',
  });

function createAuth() {
  const env = getEnv();
  const db = getDatabase();
  const { user, session, verification } = schema;

  const audit = (userId: string, action: string, metadata?: Record<string, string>) =>
    recordAudit(db, { actorId: userId, action, targetType: 'user', targetId: userId, metadata });

  /** The person entering a code: signed in already, or half way through signing in. */
  async function personEnteringCode(ctx: HookContext): Promise<string | null> {
    const current = await getSessionFromCtx(ctx);
    if (current) return current.user.id;
    const cookie = ctx.context.createAuthCookie('two_factor');
    const challenge = await ctx.getSignedCookie(cookie.name, ctx.context.secret);
    if (!challenge) return null;
    const [row] = await db
      .select({ userId: verification.value })
      .from(verification)
      .where(eq(verification.identifier, challenge));
    return row?.userId ?? null;
  }

  const before = createAuthMiddleware(async (ctx) => {
    const { path } = ctx;
    const email = textOf(ctx.body?.email);
    if (path === '/sign-in/email' && !(await withinLimit(db, 'signIn', email))) throw tooMany();
    // Counted for every address, known or not, so the answer reveals nothing.
    if (
      ['/request-password-reset', '/send-verification-email'].includes(path) &&
      !(await withinLimit(db, 'email', email))
    )
      throw tooMany();

    if (!codePaths.includes(path)) return;
    if (ctx.body?.trustDevice || ctx.body?.disableSession)
      throw new APIError('BAD_REQUEST', { message: 'This option is not available.' });
    const userId = await personEnteringCode(ctx);
    if (!userId) return; // The library refuses it.
    if (!(await withinLimit(db, 'code', userId))) throw tooMany();
    // The library accepts an app code again until it expires, so each may be tried once.
    if (!(await withinLimit(db, 'usedCode', `${userId}:${textOf(ctx.body?.code)}`)))
      throw new APIError('UNAUTHORIZED', {
        code: 'CODE_ALREADY_USED',
        message: 'That code was already used. Wait for the next one.',
      });
  });

  const after = createAuthMiddleware(async (ctx) => {
    const { path } = ctx;
    const failure = ctx.context.returned instanceof APIError ? ctx.context.returned : null;
    const created = ctx.context.newSession;
    const now = new Date();

    if (path === '/sign-in/email') {
      const email = textOf(ctx.body?.email);
      if (failure) {
        const [known] = await db
          .select({ id: user.id })
          .from(user)
          .where(eq(sql`lower(${user.email})`, email.trim().toLowerCase()));
        await recordAudit(db, {
          actorId: null,
          action: 'sign_in.failed',
          targetType: 'user',
          targetId: known?.id ?? 'unknown',
          metadata: { status: String(failure.statusCode) },
        });
        return;
      }
      await clearLimit(db, 'signIn', email);
      if (created && !created.user.twoFactorEnabled)
        await db
          .update(session)
          .set({ reauthenticatedAt: now })
          .where(eq(session.token, created.session.token));
      return;
    }

    if (codePaths.includes(path)) {
      const current = created ?? (await getSessionFromCtx(ctx));
      if (failure || !current) {
        const userId = await personEnteringCode(ctx);
        if (userId) await audit(userId, 'two_step.failed');
        return;
      }
      const userId = current.user.id;
      const { token } = current.session;
      await clearLimit(db, 'code', userId);
      await db
        .update(session)
        // A new session means that the password was entered just before the code.
        .set({ mfaVerifiedAt: now, ...(created && { reauthenticatedAt: now }) })
        .where(eq(session.token, token));
      if (path === '/two-factor/verify-backup-code')
        await audit(userId, 'two_step.backup_code_used');
      // Browsers signed in before two-step verification was switched on never passed it.
      await db
        .delete(session)
        .where(and(eq(session.userId, userId), isNull(session.mfaVerifiedAt)));
    }
  });

  const options = {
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
      sendResetPassword: async ({ user: person, token }) => {
        // The library made its link already. Ours is made when the email goes, so it is never stored.
        await db.transaction(async (tx) => {
          await tx
            .delete(verification)
            .where(eq(verification.identifier, storedLink(`${libraryPrefix}${token}`)));
          await queueMessage(tx, {
            kind: 'auth.password_reset',
            to: person.id,
            about: ['user', person.id],
            key: randomUUID(),
          });
        });
      },
      onPasswordReset: async ({ user: person }) => {
        // The link went to this address, so using it also confirms the address.
        await db.update(user).set({ emailVerified: true }).where(eq(user.id, person.id));
        await clearLimit(db, 'signIn', person.email);
        await audit(person.id, 'password.reset');
        await admitApplicant(db, person.id);
      },
    },
    emailVerification: {
      sendOnSignIn: true,
      sendVerificationEmail: async ({ user: person }) => {
        // The link is made when the email goes, and always leads back to this portal.
        await db.transaction((tx) =>
          queueMessage(tx, {
            kind: 'auth.email_confirm',
            to: person.id,
            about: ['user', person.id],
            key: randomUUID(),
          }),
        );
      },
      afterEmailVerification: async (person) => audit(person.id, 'email.confirmed'),
    },
    // Links to choose a password are stored as fingerprints. See links.ts.
    verification: {
      storeIdentifier: {
        default: 'plain',
        overrides: { [libraryPrefix]: { hash: async (name: string) => storedLink(name) } },
      },
    },
    session: {
      // The cookie's life. Sessions end sooner without activity: see session-time.ts.
      expiresIn: 60 * 60 * longestSessionHours,
      disableSessionRefresh: true,
      // No cookie cache: a revoked session must stop working at once.
      cookieCache: { enabled: false },
    },
    rateLimit: { enabled: true, storage: 'database' },
    advanced: {
      cookiePrefix: 'icf',
      // Without this, everybody behind the host's own servers would share one limit.
      ipAddress: { trustedProxies: env.TRUSTED_PROXIES },
      useSecureCookies: env.APP_URL.startsWith('https://'),
    },
    hooks: { before, after },
    databaseHooks: {
      user: {
        update: {
          after: async (person, ctx) => {
            // The library changes the account here only when a first code switches it on.
            if (ctx?.path === '/two-factor/verify-totp') await audit(person.id, 'two_step.enabled');
          },
        },
      },
      session: {
        create: {
          before: async ({ userId, createdAt }) => {
            const [person] = await db
              .select({ email: user.email })
              .from(user)
              .where(eq(user.id, userId));
            if (isDeployed(env.APP_ENV) && isTestIdentity(person?.email ?? ''))
              throw new APIError('FORBIDDEN', { message: 'Test accounts cannot sign in here.' });
            return { data: { expiresAt: idleEnd(createdAt) } };
          },
          after: async (created, ctx) => {
            if (ctx?.path === '/sign-in/email') {
              // With two-step verification on, the library drops this session and asks for a code.
              const [person] = await db
                .select({ twoStep: user.twoFactorEnabled })
                .from(user)
                .where(eq(user.id, created.userId));
              if (person?.twoStep) return;
            }
            await recordAudit(db, {
              actorId: created.userId,
              action: 'session.created',
              targetType: 'session',
              targetId: created.id,
            });
          },
        },
        delete: {
          after: async (ended, ctx) => {
            if (ctx?.path !== '/sign-out') return;
            await recordAudit(db, {
              actorId: ended.userId,
              action: 'session.ended',
              targetType: 'session',
              targetId: ended.id,
            });
          },
        },
      },
    },
    // nextCookies must stay last.
    plugins: [twoFactor({ issuer: 'ICF Nigeria Portal' }), nextCookies()],
  } satisfies BetterAuthOptions;
  return betterAuth(options);
}

let instance: ReturnType<typeof createAuth> | undefined;

export function getAuth() {
  instance ??= createAuth();
  return instance;
}
