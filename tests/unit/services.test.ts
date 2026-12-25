import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createPaymentGateway,
  createPracticeGateway,
  gatewayReady,
  MockPaymentGateway,
  type CheckoutRequest,
} from '@/modules/finance';
import { createEmailSender, type EmailMessage } from '@/platform/email/email';
import { createScanner } from '@/platform/files/scanner';
import { createLogger } from '@/platform/logging/logger';
import { createStorage } from '@/platform/storage/storage';

let directory: string;
beforeAll(async () => {
  directory = await mkdtemp(path.join(tmpdir(), 'icf-'));
});
afterAll(() => rm(directory, { recursive: true, force: true }));

const message: EmailMessage = {
  key: 'test.kind-1',
  stream: 'transactional',
  to: 'a@example.test',
  subject: 's',
  text: 't',
  html: '<!doctype html><body>t</body>',
};

describe('unconfigured services', () => {
  it('fail instead of pretending to work', async () => {
    await expect(createEmailSender({ EMAIL_MODE: 'disabled' }).send(message)).rejects.toThrow();
    expect(() => createStorage({ STORAGE_MODE: 'disabled' })).toThrow();
    expect(() => createScanner({ SCAN_MODE: 'disabled' })).toThrow();
    for (const PAYMENTS_MODE of ['disabled', 'test', 'live'] as const)
      expect(() => createPaymentGateway({ PAYMENTS_MODE })).toThrow();
  });
});

describe('email capture', () => {
  it('writes a page and a copy, once for each key', async () => {
    const outbox = path.join(directory, 'email');
    const sender = createEmailSender({ EMAIL_MODE: 'capture' }, outbox);
    await sender.send(message);
    await sender.send({ ...message, text: 'a second attempt' });
    expect((await readdir(outbox)).sort()).toEqual(['test.kind-1.html', 'test.kind-1.json']);
    expect(JSON.parse(await readFile(path.join(outbox, 'test.kind-1.json'), 'utf8'))).toEqual(
      message,
    );
    expect(await readFile(path.join(outbox, 'test.kind-1.html'), 'utf8')).toContain('not sent');
  });
});

describe('local storage', () => {
  it('stores, reads and deletes', async () => {
    const storage = createStorage({ STORAGE_MODE: 'local' }, directory);
    await storage.put('receipts/one.pdf', Buffer.from('x'));
    expect(Buffer.from((await storage.get('receipts/one.pdf'))!).toString()).toBe('x');
    await storage.delete('receipts/one.pdf');
    expect(await storage.get('receipts/one.pdf')).toBeNull();
    await storage.delete('receipts/one.pdf'); // Repeating it is harmless.
  });

  it.each(['../secret', 'a/../../b', '/etc/passwd', 'C:\\x', 'a\\b', '', 'a//b'])(
    'rejects key %j',
    async (key) => {
      const storage = createStorage({ STORAGE_MODE: 'local' }, directory);
      await expect(storage.get(key)).rejects.toThrow('Invalid storage key');
    },
  );
});

// Every payment adapter must pass these. The Paystack adapter joins the list when it exists (D09).
const adapters = [
  ['mock', () => new MockPaymentGateway(path.join(directory, 'payments'))],
] as const;
describe.each(adapters)('payment gateway contract: %s', (_name, make) => {
  let count = 0;
  const request = (more: Partial<CheckoutRequest> = {}): CheckoutRequest => ({
    reference: `PAY-CONTRACT-${(count += 1)}`,
    amount: { amountMinor: 123_450n, currency: 'NGN' },
    payerEmail: 'payer@example.test',
    returnUrl: 'http://localhost/payment?attempt=x&returned=1',
    ...more,
  });

  it('opens a checkout that stays pending until the provider settles it', async () => {
    const [gateway, asked] = [make(), request()];
    const { checkoutUrl } = await gateway.startCheckout(asked);
    expect(new URL(checkoutUrl).protocol).toMatch(/^https?:$/);
    // The address goes through the browser, so it must not carry the amount or the payer.
    expect(checkoutUrl).not.toMatch(/123450|payer/);
    expect(await gateway.verify(asked.reference)).toEqual({
      reference: asked.reference,
      status: 'pending',
      amount: asked.amount,
      paidAt: null,
    });
    expect(await gateway.verify('PAY-NEVER-USED')).toBeNull();
  });

  it('never opens a second checkout for one reference', async () => {
    const [gateway, asked] = [make(), request()];
    const results = await Promise.allSettled([1, 2, 3].map(() => gateway.startCheckout(asked)));
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    // Not "refused": an earlier call may have opened it, so the reference must be checked first.
    await expect(gateway.startCheckout(asked)).rejects.toMatchObject({ code: 'unavailable' });
  });

  it.each<[string, Partial<CheckoutRequest>]>([
    ['no amount', { amount: { amountMinor: 0n, currency: 'NGN' } }],
    ['a negative amount', { amount: { amountMinor: -1n, currency: 'NGN' } }],
    ['another currency', { amount: { amountMinor: 1n, currency: 'USD' as 'NGN' } }],
    ['a reference that is a path', { reference: '../../secret' }],
    ['an underscore in the reference', { reference: 'PAY_CONTRACT_1' }],
    ['a short reference', { reference: 'R1' }],
    ['no email', { payerEmail: '' }],
    ['a script as return address', { returnUrl: 'javascript:alert(1)' }],
  ])('refuses a request with %s before anything is sent', async (_what, more) => {
    const gateway = make();
    const asked = request(more);
    await expect(gateway.startCheckout(asked)).rejects.toMatchObject({ code: 'refused' });
    expect(await gateway.verify(asked.reference)).toBeNull();
  });
});

describe('practice payments', () => {
  it('report what was chosen, also to another process', async () => {
    const root = path.join(directory, 'payments');
    for (const [outcome, status, amountMinor, currency] of [
      ['succeeded', 'succeeded', 100n, 'NGN'],
      ['failed', 'failed', 100n, 'NGN'],
      ['wrong_amount', 'succeeded', 101n, 'NGN'],
      ['wrong_currency', 'succeeded', 100n, 'USD'],
    ] as const) {
      const reference = `PAY-${outcome.replace('_', '-')}`;
      const returnUrl = 'http://localhost/back';
      await new MockPaymentGateway(root).startCheckout({
        reference,
        amount: { amountMinor: 100n, currency: 'NGN' },
        payerEmail: 'a@example.test',
        returnUrl,
      });
      expect(await new MockPaymentGateway(root).settle(reference, outcome)).toBe(returnUrl);
      expect(await new MockPaymentGateway(root).verify(reference)).toEqual({
        reference,
        status,
        amount: { amountMinor, currency },
        paidAt: status === 'succeeded' ? expect.any(Date) : null,
      });
    }
  });
  it('exist only where they are switched on', () => {
    for (const PAYMENTS_MODE of ['disabled', 'test', 'live'] as const) {
      expect(gatewayReady({ PAYMENTS_MODE })).toBe(false);
      expect(() => createPracticeGateway({ PAYMENTS_MODE })).toThrow();
    }
  });
});

describe('logger', () => {
  it('redacts sensitive fields', () => {
    let output = '';
    const log = createLogger('info', { write: (line: string) => void (output += line) });
    log.info({ password: 'hidden1', user: { email: 'hidden2' }, a: { b: { token: 'hidden3' } } });
    expect(output).toContain('[redacted]');
    expect(output).not.toMatch(/hidden\d/);
  });
});
