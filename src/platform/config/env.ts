import { z } from 'zod';

const placeholder = /change-me|replace-me|example/i;

const schema = z
  .object({
    APP_ENV: z.enum(['development', 'test', 'staging', 'production']),
    APP_URL: z.url({ protocol: /^https?$/ }),
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    AUTH_SECRET: z.string().min(32),
    LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error', 'silent']).default('info'),
    EMAIL_MODE: z.enum(['disabled', 'capture']).default('disabled'),
    STORAGE_MODE: z.enum(['disabled', 'local']).default('disabled'),
    PAYMENTS_MODE: z.enum(['disabled', 'mock', 'test', 'live']).default('disabled'),
    PAYSTACK_SECRET_KEY: z
      .string()
      .optional()
      .transform((value) => value || undefined),
  })
  .superRefine((env, ctx) => {
    const reject = (path: string, message: string) =>
      ctx.addIssue({ code: 'custom', path: [path], message });
    const deployed = env.APP_ENV === 'staging' || env.APP_ENV === 'production';
    const key = env.PAYSTACK_SECRET_KEY;

    if (placeholder.test(env.AUTH_SECRET)) reject('AUTH_SECRET', 'still holds a template value');

    if (deployed) {
      if (!env.APP_URL.startsWith('https://')) reject('APP_URL', 'must use https when deployed');
      if (env.EMAIL_MODE === 'capture') reject('EMAIL_MODE', 'capture is for local use only');
      if (env.STORAGE_MODE === 'local') reject('STORAGE_MODE', 'local is for local use only');
      if (env.PAYMENTS_MODE === 'mock') reject('PAYMENTS_MODE', 'mock is for local use only');
    }

    if (env.APP_ENV === 'production') {
      if (env.PAYMENTS_MODE === 'test')
        reject('PAYMENTS_MODE', 'test is not allowed in production');
      if (key?.startsWith('sk_test_')) reject('PAYSTACK_SECRET_KEY', 'is a test key');
    } else {
      if (env.PAYMENTS_MODE === 'live')
        reject('PAYMENTS_MODE', 'live is only allowed in production');
      if (key?.startsWith('sk_live_')) reject('PAYSTACK_SECRET_KEY', 'is a live key');
    }

    if (env.PAYMENTS_MODE === 'test' && !key?.startsWith('sk_test_'))
      reject('PAYSTACK_SECRET_KEY', 'must be a test key when PAYMENTS_MODE is test');
    if (env.PAYMENTS_MODE === 'live' && !key?.startsWith('sk_live_'))
      reject('PAYSTACK_SECRET_KEY', 'must be a live key when PAYMENTS_MODE is live');
  });

export type Env = z.infer<typeof schema>;

/** Validates settings. Error text names the setting and never includes its value. */
export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = schema.safeParse(source);
  if (result.success) return result.data;
  const problems = result.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`);
  throw new Error(`Invalid environment settings:\n${problems.join('\n')}`);
}

let cached: Env | undefined;

/** Lazy, so that `next build` needs no runtime secrets. Startup calls it explicitly. */
export function getEnv(): Env {
  cached ??= parseEnv(process.env);
  return cached;
}
