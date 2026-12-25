import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { Env } from '@/platform/config/env';
import { signNotice } from './notice-signature';

/** Integer minor units: NGN 1.00 is 100n. Never use floating point for money. */
export interface Money {
  amountMinor: bigint;
  currency: 'NGN';
}

export interface CheckoutRequest {
  /** Our unique reference for this payment attempt. */
  reference: string;
  amount: Money;
  /** The only personal detail that a provider is given. */
  payerEmail: string;
  returnUrl: string;
}

export interface VerifiedTransaction {
  reference: string;
  /** Anything that is not a clear yes or no is "pending", including an answer the adapter does not know. */
  status: 'pending' | 'succeeded' | 'failed';
  /** What the provider reports, which may not be what we asked for. */
  amount: { amountMinor: bigint; currency: string };
  /** When the provider says it was paid. Null if it does not say. */
  paidAt: Date | null;
}

/**
 * - refused: the provider answered and opened no checkout.
 * - unavailable: no clear answer. A checkout may exist, so the reference must be checked before another try.
 */
export class GatewayError extends Error {
  constructor(readonly code: 'refused' | 'unavailable') {
    super(code);
  }
}

export interface PaymentGateway {
  /** Stored with each attempt, so that only this provider is asked about it. */
  readonly name: string;
  /** Starts checkout on the provider's own page. Card details never reach the portal. */
  startCheckout(request: CheckoutRequest): Promise<{ checkoutUrl: string }>;
  /** Asks the provider directly. A browser redirect is never proof of payment. Null: unknown reference. */
  verify(reference: string): Promise<VerifiedTransaction | null>;
}

const reference = z.string().regex(/^[A-Za-z0-9.=-]{8,60}$/);
const checkoutRequest = z.object({
  reference,
  amount: z.object({ amountMinor: z.bigint().positive(), currency: z.literal('NGN') }),
  payerEmail: z.email().max(200),
  returnUrl: z.url({ protocol: /^https?$/ }),
});
/** Every adapter calls this first, so that a wrong request never leaves the portal. */
export function assertCheckout(request: CheckoutRequest): void {
  if (!checkoutRequest.safeParse(request).success) throw new GatewayError('refused');
}

export const practiceOutcomes = ['succeeded', 'failed', 'wrong_amount', 'wrong_currency'] as const;
export type PracticeOutcome = (typeof practiceOutcomes)[number];
type Stored = {
  amountMinor: string;
  returnUrl: string;
  outcome: PracticeOutcome | null;
  answeredAt?: string;
};

/**
 * A pretend provider for development and tests. It keeps its own small files, apart from the database, so that
 * the portal and the worker ask it as they would ask a real one. No money exists here.
 */
export class MockPaymentGateway implements PaymentGateway {
  readonly name = 'mock';
  constructor(private readonly root: string) {}

  private file(key: string) {
    return path.join(this.root, `${reference.parse(key)}.json`);
  }
  private async read(key: string): Promise<Stored | null> {
    if (!reference.safeParse(key).success) return null;
    try {
      return JSON.parse(await readFile(this.file(key), 'utf8')) as Stored;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw error;
    }
  }

  async startCheckout(request: CheckoutRequest) {
    assertCheckout(request);
    await mkdir(this.root, { recursive: true });
    const stored: Stored = {
      amountMinor: request.amount.amountMinor.toString(),
      returnUrl: request.returnUrl,
      outcome: null,
    };
    try {
      await writeFile(this.file(request.reference), JSON.stringify(stored), { flag: 'wx' });
    } catch (error) {
      // A reference that exists may have been opened by an earlier call, so it is not a plain refusal.
      if ((error as NodeJS.ErrnoException).code === 'EEXIST') throw new GatewayError('unavailable');
      throw error;
    }
    const url = new URL('/payment/practice', request.returnUrl);
    url.searchParams.set('attempt', request.reference);
    return { checkoutUrl: url.href };
  }

  async verify(key: string): Promise<VerifiedTransaction | null> {
    const stored = await this.read(key);
    if (!stored) return null;
    const { outcome } = stored;
    const asked = BigInt(stored.amountMinor);
    return {
      reference: key,
      status: outcome === null ? 'pending' : outcome === 'failed' ? 'failed' : 'succeeded',
      amount: {
        amountMinor: outcome === 'wrong_amount' ? asked + 1n : asked,
        currency: outcome === 'wrong_currency' ? 'USD' : 'NGN',
      },
      paidAt:
        outcome && outcome !== 'failed' && stored.answeredAt ? new Date(stored.answeredAt) : null,
    };
  }

  /** What the person chose on the practice page. Returns the address to go back to. */
  async settle(key: string, outcome: PracticeOutcome | null): Promise<string> {
    const stored = await this.read(key);
    if (!stored) throw new GatewayError('refused');
    if (outcome) {
      const partial = `${this.file(key)}.${randomUUID()}`;
      await writeFile(partial, JSON.stringify({ ...stored, outcome, answeredAt: new Date() }));
      await rename(partial, this.file(key));
    }
    return stored.returnUrl;
  }
}

/** The notice that the practice provider sends after a payment, signed in the way a real one signs it. */
export function practiceNotice(paid: string, secret: string) {
  const body = JSON.stringify({ event: 'charge.success', data: { id: paid, reference: paid } });
  return { body, signature: signNotice(Buffer.from(body), secret) };
}

type Settings = Pick<Env, 'PAYMENTS_MODE'> & Partial<Pick<Env, 'APP_ENV'>>;

/** The only provider that exists so far is the pretend one, which staging and production refuse. */
export const gatewayReady = (env: Settings) => env.PAYMENTS_MODE === 'mock';

export function createPracticeGateway(
  env: Settings,
  root = path.join('.data', env.APP_ENV === 'test' ? 'test/payments' : 'payments'),
): MockPaymentGateway {
  if (env.PAYMENTS_MODE !== 'mock') throw new Error('Practice payments are switched off');
  return new MockPaymentGateway(root);
}

export function createPaymentGateway(env: Settings): PaymentGateway {
  switch (env.PAYMENTS_MODE) {
    case 'mock':
      return createPracticeGateway(env);
    case 'disabled':
      throw new Error('Payments are disabled');
    case 'test':
    case 'live':
      throw new Error('The Paystack adapter waits for an approved account (D09)');
  }
}
