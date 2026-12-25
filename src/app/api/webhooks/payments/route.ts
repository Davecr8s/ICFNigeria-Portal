import {
  createPaymentGateway,
  largestNotice,
  noticeLimit,
  noticeSecret,
  receiveNotice,
  refusedNotices,
  signatureHeader,
} from '@/modules/finance';
import { getEnv } from '@/platform/config/env';
import { getDatabase } from '@/platform/database/client';
import { logger } from '@/platform/logging/logger';

export const dynamic = 'force-dynamic';

const answer = (status: number, headers: Record<string, string> = {}) =>
  new Response(null, { status, headers: { 'Cache-Control': 'no-store', ...headers } });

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
 * even then a notice only makes the worker ask the provider. Refusals say nothing about the reason. An address that
 * sends many refused ones must wait. A real notice refused meanwhile is sent again, and the worker asks anyway.
 */
export async function POST(request: Request) {
  const secret = noticeSecret();
  // The provider tries again later. Meanwhile the worker still asks about open payments.
  if (!secret) return answer(503);
  const address = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  if (noticeLimit.blocked(address))
    return answer(429, { 'Retry-After': String(refusedNotices.seconds) });
  const refuse = (status: number) => {
    if (noticeLimit.refused(address)) logger.warn('too many refused payment notices');
    return answer(status);
  };
  const signature = request.headers.get(signatureHeader);
  if (!signature) return refuse(401);
  try {
    const raw = await readBody(request);
    if (!raw) return refuse(413);
    const { name } = createPaymentGateway(getEnv());
    const result = await receiveNotice(getDatabase(), name, secret, raw, signature);
    return result === 'refused' ? refuse(401) : answer(200);
  } catch (error) {
    logger.error({ err: (error as Error).name }, 'payment notice not saved');
    return answer(503);
  }
}
