/**
 * One look at everything that can go wrong. The host's schedule runs it every five minutes, apart from the portal and
 * the worker, so that it still runs when they do not.
 *
 * It ends with 0 when all is well, 1 when something needs a person soon, and 2 when it is urgent, so that the host can
 * tell somebody even when the portal's own email is what failed. It writes one line for each alert.
 */
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { getEnv, parseOperations } from '../src/platform/config/env';
import { assertOwnDatabase } from '../src/platform/config/startup';
import { getDatabase } from '../src/platform/database/client';
import { createEmailSender, emailReady } from '../src/platform/email/email';
import { decideAlerts, writeAlert, type Open } from './alerts';
import {
  alertRules,
  checkBackups,
  checkCertificate,
  checkDatabase,
  checkDisk,
  checkErrors,
  checkPortal,
  type AlertKey,
  type Found,
} from './checks';
import { loadEnvFile } from './load-env';

loadEnvFile('.env.local');
const settings = parseOperations(process.env);
const env = getEnv();
const stateFile = path.resolve(settings.MONITOR_STATE);

type State = { open: Open; logRead: number };
let state: State = { open: {}, logRead: 0 };
try {
  state = JSON.parse(readFileSync(stateFile, 'utf8')) as State;
} catch {
  // The first look.
}

const fromDatabase: AlertKey[] = [
  ...(['worker.silent', 'jobs.late', 'jobs.failed', 'payments.check', 'payments.notices'] as const),
  ...(['payments.provider', 'mail.late', 'mail.failed', 'zoom.failed', 'files.late'] as const),
];
let unknown: AlertKey[] = [];
const db = getDatabase();
const records = async (): Promise<Found> => {
  try {
    await assertOwnDatabase(db, env.APP_ENV);
    return await checkDatabase(db);
  } catch (error) {
    if (/belongs to/.test(`${error}`)) throw error;
    unknown = fromDatabase;
    return { 'database.silent': 1 };
  } finally {
    await db.$client.end();
  }
};

const log = checkErrors(settings.ERROR_LOG, state.logRead);
const found: Found = Object.assign(
  {},
  log.found,
  checkBackups(settings),
  ...(await Promise.all([
    checkPortal(env.APP_URL),
    records(),
    checkDisk([process.cwd(), ...(settings.BACKUP_DIR ? [settings.BACKUP_DIR] : [])]),
    checkCertificate(env.APP_URL),
  ])),
) as Found;

const now = new Date();
const { next, tell } = decideAlerts(state.open, found, now, unknown);
const canSend = Boolean(settings.ALERT_EMAIL) && emailReady(env);
let unsent = 0;
for (const told of tell) {
  const { subject, text } = writeAlert(env.APP_ENV, told);
  console.log(JSON.stringify({ alert: told.key, kind: told.kind, count: told.count, subject }));
  if (!canSend) continue;
  try {
    await createEmailSender(env).send({
      key: `alert-${told.key}-${told.kind}-${now.getTime()}`,
      stream: 'transactional',
      to: settings.ALERT_EMAIL!,
      subject,
      text,
      html: `<!doctype html><html lang="en"><title>${subject}</title><body><pre style="white-space:pre-wrap">${text}</pre></body></html>`,
    });
  } catch {
    unsent += 1;
    // Told again at the next look.
    if (told.kind === 'over') next[told.key] = state.open[told.key];
    else delete next[told.key];
  }
}
if (unsent) console.log(JSON.stringify({ alert: 'not_sent', count: unsent }));

mkdirSync(path.dirname(stateFile), { recursive: true });
writeFileSync(`${stateFile}.new`, JSON.stringify({ open: next, logRead: log.to }));
renameSync(`${stateFile}.new`, stateFile);

const openNow = Object.keys(found).filter((key) => found[key as AlertKey]) as AlertKey[];
const urgent = openNow.some((key) => alertRules[key].level === 'urgent');
console.log(
  JSON.stringify({ environment: env.APP_ENV, open: openNow.length, urgent, sent: canSend }),
);
process.exitCode = urgent || unsent ? 2 : openNow.length ? 1 : 0;
