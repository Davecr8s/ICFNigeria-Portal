import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPaymentGateway, MockPaymentGateway } from '@/modules/finance';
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

describe('mock payments', () => {
  it('stay pending until settled and refuse a reused reference', async () => {
    const gateway = new MockPaymentGateway();
    const request = {
      reference: 'R1',
      amount: { amountMinor: 100n, currency: 'NGN' as const },
      payerEmail: 'a@example.test',
      returnUrl: 'http://localhost/return',
    };
    await gateway.startCheckout(request);
    expect((await gateway.verify('R1'))?.status).toBe('pending');
    await expect(gateway.startCheckout(request)).rejects.toThrow();
    gateway.settle('R1', 'succeeded');
    expect((await gateway.verify('R1'))?.status).toBe('succeeded');
    expect(await gateway.verify('unknown')).toBeNull();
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
