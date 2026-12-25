import {
  createPaymentGateway,
  largestNotice,
  noticeSecret,
  receiveNotice,
  signatureHeader,
} from '@/modules/finance';
import { getEnv } from '@/platform/config/env';
import { getDatabase } from '@/platform/database/client';
import { logger } from '@/platform/logging/logger';

export const dynamic = 'force-dynamic';

const answer = (status: number) =>
  new Response(null, { status, headers: { 'Cache-Control': 'no-store' } });

/** The body exactly as it arrived, because the signature covers its bytes. Null as soon as it is too long. */
async function readBody(request: Request): Promise<Uint8Array | null> {
  const parts: Uint8Array[] = [];
  let length = 0;
  const reader = request.body?.getReader();
  for (let part = await reader?.read(); part && !part.done; part = await reader!.read()) {
    length += part.value.length;
    if (length > largestNotice) {
      await reader!.cancel();
      return null;
    }
    parts.push(part.value);
  }
  return Buffer.concat(parts);
}

/**
 * Payment notices from the provider. Anyone can call this address, so nothing counts without a valid signature, and
 * even then a notice only makes the worker ask the provider. Refusals say nothing about the reason.
 */
export async function POST(request: Request) {
  const secret = noticeSecret();
  // The provider tries again later. Meanwhile the worker still asks about open payments.
  if (!secret) return answer(503);
  const signature = request.headers.get(signatureHeader);
  if (!signature) return answer(401);
  try {
    const raw = await readBody(request);
    if (!raw) return answer(413);
    const { name } = createPaymentGateway(getEnv());
    const result = await receiveNotice(getDatabase(), name, secret, raw, signature);
    return answer(result === 'refused' ? 401 : 200);
  } catch (error) {
    logger.error({ err: (error as Error).name }, 'payment notice not saved');
    return answer(503);
  }
}
