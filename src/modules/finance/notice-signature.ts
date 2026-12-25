import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * The scheme that Paystack documents today for `Paystack-Signature` (decision 20): `t=<unix seconds>` and one or
 * more `v1=<key id>:<signature>`, separated by commas. The signature is a hex HMAC-SHA512 of `t`, a full stop and the
 * body exactly as it arrived, keyed with the whole signing secret. The older `X-Paystack-Signature` is not accepted: it
 * has no time, so an old notice could be sent again.
 */
export const signatureHeader = 'paystack-signature';
export const toleranceSeconds = 300;
const longestHeader = 2000;

export type SignatureProblem = 'no_signature' | 'wrong_time' | 'wrong_signature';

const digest = (secret: string, time: string, raw: Uint8Array) =>
  createHmac('sha512', secret).update(`${time}.`).update(raw).digest();

function read(header: string | null) {
  if (!header || header.length > longestHeader) return null;
  const times: string[] = [];
  const signatures: Buffer[] = [];
  for (const part of header.split(',')) {
    const [name, value = ''] = part.trim().split(/=(.*)/s);
    if (name === 't') times.push(value);
    // During a change of secret there are two, one for each. Only ours has to match.
    const found = name === 'v1' && /^whk_[^:]*:([0-9a-f]{128})$/.exec(value);
    if (found) signatures.push(Buffer.from(found[1]!, 'hex'));
  }
  const [time] = times;
  return times.length === 1 && /^\d{1,12}$/.test(time!) && signatures.length
    ? { time: time!, signatures }
    : null;
}

/** Says what is wrong, for the log only. Null: this notice was signed with our secret, a few minutes ago at most. */
export function checkSignature(
  raw: Uint8Array,
  header: string | null,
  secret: string,
  now = Date.now(),
): SignatureProblem | null {
  const signed = read(header);
  if (!signed) return 'no_signature';
  if (Math.abs(Math.floor(now / 1000) - Number(signed.time)) > toleranceSeconds)
    return 'wrong_time';
  const expected = digest(secret, signed.time, raw);
  return signed.signatures.some((one) => timingSafeEqual(one, expected)) ? null : 'wrong_signature';
}

/** For the practice provider and tests: signs a notice as a real provider would. */
export function signNotice(raw: Uint8Array, secret: string, now = Date.now()): string {
  const time = String(Math.floor(now / 1000));
  return `t=${time},v1=whk_practice:${digest(secret, time, raw).toString('hex')}`;
}
