import { randomUUID } from 'node:crypto';
import type { Env } from '@/platform/config/env';

/** Integer minor units: NGN 1.00 is 100n. Never use floating point for money. */
export interface Money {
  amountMinor: bigint;
  currency: 'NGN';
}

export interface CheckoutRequest {
  /** Our unique reference for this payment attempt. */
  reference: string;
  amount: Money;
  payerEmail: string;
  returnUrl: string;
}

export interface VerifiedTransaction {
  reference: string;
  status: 'pending' | 'succeeded' | 'failed';
  amount: Money;
}

export interface PaymentGateway {
  /** Starts checkout on the provider's own page. Card details never reach the portal. */
  startCheckout(request: CheckoutRequest): Promise<{ checkoutUrl: string }>;
  /** Asks the provider directly. A browser redirect is never proof of payment. */
  verify(reference: string): Promise<VerifiedTransaction | null>;
}

/** In-memory stand-in. Payments stay pending until a test settles them. */
export class MockPaymentGateway implements PaymentGateway {
  private readonly attempts = new Map<string, VerifiedTransaction>();

  async startCheckout(request: CheckoutRequest) {
    if (request.amount.amountMinor <= 0n) throw new Error('Amount must be positive');
    if (this.attempts.has(request.reference)) throw new Error('Reference already used');
    this.attempts.set(request.reference, {
      reference: request.reference,
      status: 'pending',
      amount: request.amount,
    });
    const url = new URL(request.returnUrl);
    url.searchParams.set('mock_checkout', randomUUID());
    return { checkoutUrl: url.href };
  }

  async verify(reference: string) {
    return this.attempts.get(reference) ?? null;
  }

  settle(reference: string, status: 'succeeded' | 'failed') {
    const attempt = this.attempts.get(reference);
    if (!attempt) throw new Error('Unknown reference');
    this.attempts.set(reference, { ...attempt, status });
  }
}

export function createPaymentGateway(env: Pick<Env, 'PAYMENTS_MODE'>): PaymentGateway {
  switch (env.PAYMENTS_MODE) {
    case 'mock':
      return new MockPaymentGateway();
    case 'disabled':
      throw new Error('Payments are disabled');
    case 'test':
    case 'live':
      throw new Error('The Paystack adapter has not been built yet (playbook step P17)');
  }
}
