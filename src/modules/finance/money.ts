/** "25,000.50" becomes 2500050n. Null when it is not a plain positive amount. Never goes through a float. */
export function parseAmount(text: string): bigint | null {
  const match = /^(\d{1,3}(?:,\d{3})+|\d{1,12})(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!match || match[0].length > 18) return null;
  const minor = BigInt(match[1]!.replaceAll(',', '') + (match[2] ?? '').padEnd(2, '0'));
  return minor > 0n ? minor : null;
}

/** 2500050n in NGN becomes "NGN 25,000.50". */
export function formatMoney(minor: bigint, currency: string): string {
  const size = minor < 0n ? -minor : minor;
  const whole = (size / 100n).toString().replace(/\B(?=(\d{3})+$)/g, ',');
  return `${currency} ${minor < 0n ? '-' : ''}${whole}.${(size % 100n).toString().padStart(2, '0')}`;
}
