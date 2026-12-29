import { isIP } from 'node:net';
import { z } from 'zod';

const placeholder = /change-me|replace-me|example/i;

/** Optional public link. Empty means ICF Nigeria has not confirmed it, so the page says it is unavailable. */
const publicLink = z
  .union([z.literal(''), z.url({ protocol: /^https$/, hostname: z.regexes.domain })])
  .optional()
  .transform((value) => value || undefined);

/** An address or a range such as 10.0.0.0/8. A range of everything would trust everybody. */
function isRange(entry: string): boolean {
  const [address = '', size, ...rest] = entry.split('/');
  const version = isIP(address);
  if (!version || rest.length) return false;
  if (size === undefined) return true;
  return /^\d{1,3}$/.test(size) && Number(size) >= 1 && Number(size) <= (version === 4 ? 32 : 128);
}

/** On this computer, or encrypted and with the name of the server checked. */
export function isPrivateConnection(address: string): boolean {
  // The error of an address that cannot be read would carry the address, with its password.
  if (!URL.canParse(address)) return false;
  const { hostname, searchParams } = new URL(address);
  if (['localhost', '127.0.0.1', '[::1]'].includes(hostname)) return true;
  const modes = searchParams.getAll('sslmode');
  return modes.length === 1 && modes[0] === 'verify-full' && !searchParams.has('ssl');
}

const schema = z
  .object({
    APP_ENV: z.enum(['development', 'test', 'staging', 'production']),
    APP_URL: z.url({ protocol: /^https?$/ }),
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    AUTH_SECRET: z.string().min(32),
    /** The host's own servers that pass requests on. Behind them the real address of a visitor is found. */
    TRUSTED_PROXIES: z
      .string()
      .default('')
      .transform((value) => value.split(',').flatMap((one) => one.trim() || []))
      .refine((all) => all.every(isRange), 'must list addresses or ranges, such as 10.0.0.0/8'),
    LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error', 'silent']).default('info'),
    EMAIL_MODE: z.enum(['disabled', 'capture', 'resend']).default('disabled'),
    RESEND_API_KEY: z
      .string()
      .optional()
      .transform((value) => value || undefined),
    /** The address that messages come from. Its domain must be confirmed at the service. */
    EMAIL_FROM: z
      .union([z.literal(''), z.email()])
      .optional()
      .transform((value) => value || undefined),
    /** The only people who may get an email from staging. */
    TESTER_EMAILS: z
      .string()
      .default('')
      .transform((value) => value.split(',').flatMap((one) => one.trim().toLowerCase() || []))
      .pipe(z.array(z.email()).max(25)),
    /** Asked before every page and address of staging. */
    SITE_PASSWORD: z
      .union([
        z.literal(''),
        z.string().regex(/^[\x21-\x7e]{16,200}$/, 'needs 16 characters or more, without spaces'),
      ])
      .optional()
      .transform((value) => value || undefined),
    STORAGE_MODE: z.enum(['disabled', 'local']).default('disabled'),
    SCAN_MODE: z.enum(['disabled', 'local']).default('disabled'),
    PAYMENTS_MODE: z.enum(['disabled', 'mock', 'test', 'live']).default('disabled'),
    PAYSTACK_SECRET_KEY: z
      .string()
      .optional()
      .transform((value) => value || undefined),
    PAYMENTS_WEBHOOK_SECRET: z
      .string()
      .optional()
      .transform((value) => value || undefined),
    APPLICATIONS_MODE: z.enum(['closed', 'open']).default('closed'),
    MEMBERSHIP_ALERT_EMAIL: z
      .union([z.literal(''), z.email()])
      .optional()
      .transform((value) => value || undefined),
    /** Where the form on the Support page leads. Without it the page says that the form is not open. */
    SUPPORT_EMAIL: z
      .union([z.literal(''), z.email()])
      .optional()
      .transform((value) => value || undefined),
    /** Where the form on the Contact page of the website leads. Without it the page says that the form is not open. */
    CONTACT_EMAIL: z
      .union([z.literal(''), z.email()])
      .optional()
      .transform((value) => value || undefined),
    PRIVACY_NOTICE_VERSION: z
      .union([z.literal(''), z.string().regex(/^[\w.-]{1,40}$/)])
      .optional()
      .transform((value) => value || undefined),
    IMPORTS_MODE: z.enum(['closed', 'open']).default('closed'),
    HISTORY_MODE: z.enum(['closed', 'open']).default('closed'),
    /** Lets Membership invite people to records that already exist. */
    INVITATIONS_MODE: z.enum(['closed', 'open']).default('closed'),
    STATUS_CHANGES_MODE: z.enum(['closed', 'open']).default('closed'),
    /** Lets the super admin see members and applications in the administrators' dashboard. */
    MEMBER_OVERSIGHT_MODE: z.enum(['closed', 'open']).default('closed'),
    /** Lets the super admin read enquiries in the dashboard. They are then kept until somebody marks them as answered. */
    ENQUIRIES_MODE: z.enum(['closed', 'open']).default('closed'),
    /** Counts how often each public page is opened, without cookies, and shows the totals in the dashboard. */
    PAGE_VIEWS_MODE: z.enum(['closed', 'open']).default('closed'),
    DIRECTORY_MODE: z.enum(['closed', 'open']).default('closed'),
    INVOICES_MODE: z.enum(['closed', 'open']).default('closed'),
    RENEWALS_MODE: z.enum(['closed', 'open']).default('closed'),
    CORRECTIONS_MODE: z.enum(['closed', 'open']).default('closed'),
    TRANSFERS_MODE: z.enum(['closed', 'open']).default('closed'),
    RECONCILIATION_MODE: z.enum(['closed', 'open']).default('closed'),
    EVENTS_MODE: z.enum(['closed', 'open']).default('closed'),
    ATTENDANCE_MODE: z.enum(['closed', 'open']).default('closed'),
    ELIGIBILITY_MODE: z.enum(['closed', 'open']).default('closed'),
    /** with_credit also lets the Education Director enter credit wording that someone authorised. */
    CERTIFICATES_MODE: z.enum(['closed', 'open', 'with_credit']).default('closed'),
    ZOOM_MODE: z.enum(['disabled', 'mock']).default('disabled'),
    MINUTES_MODE: z.enum(['closed', 'open']).default('closed'),
    /** with_recovery also lets an empty office be filled when nobody is left to ask in the usual way. */
    HANDOVER_MODE: z.enum(['closed', 'open', 'with_recovery']).default('closed'),
    /** preview does every step of a notice to members except sending it. */
    NOTICES_MODE: z.enum(['closed', 'preview', 'open']).default('closed'),
    RESOURCES_MODE: z.enum(['closed', 'open']).default('closed'),
    WEBSITE_URL: publicLink,
    JOIN_URL: publicLink,
    RENEW_URL: publicLink,
    EVENTS_URL: publicLink,
    PRIVACY_URL: publicLink,
  })
  .superRefine((env, ctx) => {
    const reject = (path: string, message: string) =>
      ctx.addIssue({ code: 'custom', path: [path], message });
    const deployed = env.APP_ENV === 'staging' || env.APP_ENV === 'production';
    // Draft rules may be tried on staging, behind its password and with emails to its testers only (decision 44).
    const live = env.APP_ENV === 'production';
    const key = env.PAYSTACK_SECRET_KEY;

    if (placeholder.test(env.AUTH_SECRET)) reject('AUTH_SECRET', 'still holds a template value');

    if (deployed) {
      if (!env.APP_URL.startsWith('https://')) reject('APP_URL', 'must use https when deployed');
      if (!isPrivateConnection(env.DATABASE_URL))
        reject('DATABASE_URL', 'must use sslmode=verify-full when deployed');
      if (!env.TRUSTED_PROXIES.length)
        reject(
          'TRUSTED_PROXIES',
          'is required when deployed, or limits for each visitor do not work',
        );
      if (env.EMAIL_MODE === 'capture') reject('EMAIL_MODE', 'capture is for local use only');
      if (env.STORAGE_MODE === 'local') reject('STORAGE_MODE', 'local is for local use only');
      if (env.SCAN_MODE === 'local') reject('SCAN_MODE', 'local is for local use only');
      if (env.PAYMENTS_MODE === 'mock') reject('PAYMENTS_MODE', 'mock is for local use only');
    }

    if (env.SITE_PASSWORD && placeholder.test(env.SITE_PASSWORD))
      reject('SITE_PASSWORD', 'still holds a template value');
    if (env.APP_ENV === 'staging' && !env.SITE_PASSWORD)
      reject('SITE_PASSWORD', 'is required on staging, which is not for the public');
    if (live && env.SITE_PASSWORD) reject('SITE_PASSWORD', 'is for staging only');
    // Real people would get no message, and nobody would notice.
    if (live && env.TESTER_EMAILS.length) reject('TESTER_EMAILS', 'is for staging only');

    if (env.EMAIL_MODE === 'resend') {
      if (!deployed) reject('EMAIL_MODE', 'resend is for staging only: use capture here');
      if (live) reject('EMAIL_MODE', 'must stay disabled until the email service is chosen (D18)');
      if (!/^re_\S{8,}$/.test(env.RESEND_API_KEY ?? ''))
        reject('RESEND_API_KEY', 'must be a key that starts with re_');
      if (!env.EMAIL_FROM) reject('EMAIL_FROM', 'is required to send email');
      if (env.APP_ENV === 'staging' && !env.TESTER_EMAILS.length)
        reject('TESTER_EMAILS', 'must name who may get an email from staging');
    }
    for (const name of ['MEMBERSHIP_ALERT_EMAIL', 'SUPPORT_EMAIL', 'CONTACT_EMAIL'] as const) {
      const mailbox = env[name];
      if (!mailbox) continue;
      if (
        env.APP_ENV === 'staging' &&
        env.EMAIL_MODE !== 'disabled' &&
        !env.TESTER_EMAILS.includes(mailbox.toLowerCase())
      )
        reject(name, 'must be one of TESTER_EMAILS on staging');
      if (deployed && /\.test$/i.test(mailbox))
        reject(name, 'a test address is for local use only');
    }

    // Real applications need every service and ICF Nigeria's approved privacy notice.
    if (env.APP_ENV === 'production' && env.APPLICATIONS_MODE === 'open') {
      const needed = {
        PRIVACY_URL: env.PRIVACY_URL,
        PRIVACY_NOTICE_VERSION: env.PRIVACY_NOTICE_VERSION,
        MEMBERSHIP_ALERT_EMAIL: env.MEMBERSHIP_ALERT_EMAIL,
        EMAIL_MODE: env.EMAIL_MODE !== 'disabled',
        STORAGE_MODE: env.STORAGE_MODE !== 'disabled',
        SCAN_MODE: env.SCAN_MODE !== 'disabled',
      };
      for (const [name, value] of Object.entries(needed))
        if (!value) reject(name, 'is required before applications can open');
    }

    // Who may suspend or close a membership is only a draft until the Board decides (D28).
    if (live && env.STATUS_CHANGES_MODE === 'open')
      reject('STATUS_CHANGES_MODE', 'must stay closed until the rules are approved (D28)');

    // The super admin has no business approval in the matrix that was drafted for ICF Nigeria. Staging waits too.
    if (deployed && env.MEMBER_OVERSIGHT_MODE === 'open')
      reject(
        'MEMBER_OVERSIGHT_MODE',
        'must stay closed until the President and the Secretary have approved it (D15, D28)',
      );

    // Keeps what visitors write for longer than the email needs. How long is not decided.
    if (deployed && env.ENQUIRIES_MODE === 'open')
      reject('ENQUIRIES_MODE', 'must stay closed until the privacy lead has approved it (D21)');

    // The privacy policy must say it first.
    if (deployed && env.PAGE_VIEWS_MODE === 'open')
      reject('PAGE_VIEWS_MODE', 'must stay closed until the privacy lead has approved it (D21)');

    // Which details members may see of each other is not decided.
    if (live && env.DIRECTORY_MODE === 'open')
      reject('DIRECTORY_MODE', 'must stay closed until its fields are approved (D05)');

    // Tiers, fees, terms and activation are not decided, so nobody may be billed or made a member by them.
    if (live && env.INVOICES_MODE === 'open')
      reject('INVOICES_MODE', 'must stay closed until fees and terms are approved (D02, D03)');

    // Dates, grace, lapsing and reminders are not decided, and January runs on the interim register (D01).
    if (live && env.RENEWALS_MODE === 'open')
      reject('RENEWALS_MODE', 'must stay closed until its dates are approved (D01, D03, D24)');
    if (env.RENEWALS_MODE === 'open' && env.INVOICES_MODE === 'closed')
      reject('RENEWALS_MODE', 'needs INVOICES_MODE to be open');

    // Instalments, extra money, refunds and their approvers are not decided.
    if (live && env.CORRECTIONS_MODE === 'open')
      reject('CORRECTIONS_MODE', 'must stay closed until its rules are approved (D07)');
    if (env.CORRECTIONS_MODE === 'open' && env.INVOICES_MODE === 'closed')
      reject('CORRECTIONS_MODE', 'needs INVOICES_MODE to be open');

    // Who proposes and who approves the owner of a bank transfer is a draft.
    if (live && env.TRANSFERS_MODE === 'open')
      reject('TRANSFERS_MODE', 'must stay closed until its approvers are ratified (D08, D27)');
    if (env.TRANSFERS_MODE === 'open' && env.INVOICES_MODE === 'closed')
      reject('TRANSFERS_MODE', 'needs INVOICES_MODE to be open');

    // Who agrees to a difference is a draft, and no real payout report or bank statement was tested yet.
    if (live && env.RECONCILIATION_MODE === 'open')
      reject('RECONCILIATION_MODE', 'must stay closed until its approvers are named (D30)');
    if (env.RECONCILIATION_MODE === 'open' && env.INVOICES_MODE === 'closed')
      reject('RECONCILIATION_MODE', 'needs INVOICES_MODE to be open');

    // The Board's rules for events were reported, not received in writing, and guests need an approved privacy notice.
    if (live && env.EVENTS_MODE === 'open')
      reject('EVENTS_MODE', 'must stay closed until its rules are confirmed in writing (D12)');

    // Reports name everyone who came. No real one was seen yet, and nobody has decided how long to keep them.
    if (live && env.ATTENDANCE_MODE === 'open')
      reject('ATTENDANCE_MODE', 'must stay closed until its rules are approved (D13, D21)');

    // The minimum attendance, how it is measured and who approves are not decided.
    if (live && env.ELIGIBILITY_MODE === 'open')
      reject('ELIGIBILITY_MODE', 'must stay closed until its rules are approved (D11)');
    if (env.ELIGIBILITY_MODE === 'open' && env.ATTENDANCE_MODE === 'closed')
      reject('ELIGIBILITY_MODE', 'needs ATTENDANCE_MODE to be open');

    // The wording, the signature, the approver and any credit are not decided.
    if (live && env.CERTIFICATES_MODE !== 'closed')
      reject('CERTIFICATES_MODE', 'must stay closed until its rules are approved (D11, D22)');
    if (env.CERTIFICATES_MODE !== 'closed' && env.ELIGIBILITY_MODE === 'closed')
      reject('CERTIFICATES_MODE', 'needs ELIGIBILITY_MODE to be open');
    // Who reads and approves minutes, and how long they are kept, is undecided.
    if (live && env.MINUTES_MODE === 'open')
      reject('MINUTES_MODE', 'must stay closed until its rules are approved (D14, D21)');
    // Who agrees to a handover, to support access and to a recovery is undecided.
    if (live && env.HANDOVER_MODE !== 'closed')
      reject('HANDOVER_MODE', 'must stay closed until its rules are approved (D15)');
    // Who approves a notice, and which wording and consent apply, is undecided. Staging never sends to many people.
    if (env.APP_ENV === 'staging' && env.NOTICES_MODE === 'open')
      reject('NOTICES_MODE', 'may only be closed or preview on staging: nothing is sent there');
    if (env.APP_ENV === 'production' && env.NOTICES_MODE !== 'closed')
      reject('NOTICES_MODE', 'must stay closed until its rules are approved (D21, D24)');
    if (live && env.RESOURCES_MODE === 'open')
      reject('RESOURCES_MODE', 'must stay closed until ICF Nigeria chooses the resources (D23)');
    if (deployed && env.ZOOM_MODE === 'mock')
      reject('ZOOM_MODE', 'mock is only for development and test');

    // An imported file holds many people's details, so it needs real storage and a real scanner.
    if (deployed && env.IMPORTS_MODE === 'open') {
      if (env.STORAGE_MODE === 'disabled')
        reject('STORAGE_MODE', 'is required before imports open');
      if (env.SCAN_MODE === 'disabled') reject('SCAN_MODE', 'is required before imports open');
    }

    // These start from a file, or make one. Without a real store and scanner they would only fail in front of a tester.
    if (env.APP_ENV === 'staging')
      for (const [name, mode] of Object.entries({
        TRANSFERS_MODE: env.TRANSFERS_MODE,
        RECONCILIATION_MODE: env.RECONCILIATION_MODE,
        ATTENDANCE_MODE: env.ATTENDANCE_MODE,
        CERTIFICATES_MODE: env.CERTIFICATES_MODE,
        MINUTES_MODE: env.MINUTES_MODE,
      }))
        if (mode !== 'closed' && (env.STORAGE_MODE === 'disabled' || env.SCAN_MODE === 'disabled'))
          reject(name, 'needs STORAGE_MODE and SCAN_MODE, which no service supplies yet (D19)');

    // Staging rehearses with invented files. Real history waits for the authorised migration (P38).
    if (env.APP_ENV === 'production' && env.HISTORY_MODE === 'open')
      reject('HISTORY_MODE', 'must stay closed until the authorised migration');
    // Nobody is invited to a record before both directors have signed the totals (P38, decision 40).
    if (live && env.INVITATIONS_MODE === 'open')
      reject('INVITATIONS_MODE', 'must stay closed until the totals of the move are signed');
    if (env.HISTORY_MODE === 'open' && env.IMPORTS_MODE === 'closed')
      reject('HISTORY_MODE', 'needs IMPORTS_MODE to be open');

    if (env.APP_ENV === 'production') {
      if (env.PAYMENTS_MODE === 'test')
        reject('PAYMENTS_MODE', 'test is not allowed in production');
    } else {
      if (env.PAYMENTS_MODE === 'live')
        reject('PAYMENTS_MODE', 'live is only allowed in production');
    }

    // Only recognised prefixes pass, so a live key of a newer type cannot slip into staging.
    const expected = env.APP_ENV === 'production' ? 'sk_live_' : 'sk_test_';
    if (key && !key.startsWith(expected))
      reject('PAYSTACK_SECRET_KEY', `must start with ${expected} in ${env.APP_ENV}`);
    if (!key && (env.PAYMENTS_MODE === 'test' || env.PAYMENTS_MODE === 'live'))
      reject('PAYSTACK_SECRET_KEY', 'is required for this PAYMENTS_MODE');

    // Its own secret, never the API key. The provider gives no way to tell a test one from a live one.
    const signing = env.PAYMENTS_WEBHOOK_SECRET;
    if (signing && (!/^whsec_\S{16,}$/.test(signing) || placeholder.test(signing)))
      reject('PAYMENTS_WEBHOOK_SECRET', 'must be a signing secret that starts with whsec_');
    if (!signing && (env.PAYMENTS_MODE === 'test' || env.PAYMENTS_MODE === 'live'))
      reject('PAYMENTS_WEBHOOK_SECRET', 'is required for this PAYMENTS_MODE');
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

const optional = z
  .string()
  .optional()
  .transform((value) => value || undefined);
const operations = z.object({
  APP_ENV: z.enum(['development', 'test', 'staging', 'production']),
  APP_URL: z.url({ protocol: /^https?$/ }),
  BACKUP_DIR: optional,
  /** Kept away from the portal itself: only the backup and restore commands get it. */
  BACKUP_KEY: optional.pipe(
    z
      .string()
      .regex(/^[0-9a-f]{64}$/, 'must be 64 characters from: openssl rand -hex 32')
      .refine((key) => new Set(key).size > 8, 'is not random')
      .optional(),
  ),
  /** Undecided (D20, D21). Empty means that no backup is ever removed. */
  BACKUP_KEEP_DAYS: optional.pipe(
    z
      .string()
      .regex(/^\d{1,4}$/)
      .transform(Number)
      .pipe(z.number().min(7).max(3650))
      .optional(),
  ),
  ALERT_EMAIL: optional.pipe(z.email().optional()),
  /** A file with the output of the portal and the worker, if the host writes one. */
  ERROR_LOG: optional,
  MONITOR_STATE: optional.transform((file) => file ?? '.data/monitor.json'),
});
export type OperationsEnv = z.infer<typeof operations>;

/** Settings of the backup and monitoring commands. The portal does not read them. Never shows a value. */
export function parseOperations(source: Record<string, string | undefined>): OperationsEnv {
  const result = operations.safeParse(source);
  if (result.success) return result.data;
  const problems = result.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`);
  throw new Error(`Invalid operations settings:\n${problems.join('\n')}`);
}
