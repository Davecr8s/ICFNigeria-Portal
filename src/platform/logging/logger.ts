import pino, { type DestinationStream } from 'pino';

const sensitive = [
  'password',
  'secret',
  'token',
  'authorization',
  'cookie',
  'email',
  'phone',
  'url',
  'text',
  'DATABASE_URL',
  'AUTH_SECRET',
  'NEW_AUTH_SECRET',
  'BACKUP_KEY',
  'PAYSTACK_SECRET_KEY',
  'PAYMENTS_WEBHOOK_SECRET',
  'signature',
];

/**
 * Structured logs. Redaction is a safety net two levels deep, not permission to
 * log personal data: log internal ids and outcomes.
 */
export function createLogger(level: string, destination?: DestinationStream) {
  return pino(
    {
      level,
      base: { app: 'icf-portal' },
      redact: {
        paths: sensitive.flatMap((key) => [key, `*.${key}`, `*.*.${key}`]),
        censor: '[redacted]',
      },
    },
    destination,
  );
}

export const logger = createLogger(process.env.LOG_LEVEL || 'info');
