import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createNoticeLimit, refusedNotices } from '@/modules/finance/notice-limit';
import { checkSignature, signNotice, toleranceSeconds } from '@/modules/finance/notice-signature';
import { readNotice } from '@/modules/finance/notices';

// Invented secrets and notices, in the form that Paystack documents (decision 20).
const secret = 'whsec_invented_for_tests_only_0001';
const now = Date.parse('2026-12-25T10:00:00Z');
const seconds = now / 1000;
const raw = Buffer.from(
  '{"event":"charge.success","data":{"id":1,"reference":"PAY-1","fee":1.50}}',
);
const sign = (time: number | string, body: Buffer, key: string) =>
  createHmac('sha512', key).update(`${time}.${body.toString()}`).digest('hex');
const good = sign(seconds, raw, secret);
const check = (header: string | null, body: Buffer = raw) =>
  checkSignature(body, header, secret, now);

describe('the signature of a payment notice', () => {
  it('is accepted when it was made with our secret over the time and the exact body', () => {
    expect(check(`t=${seconds},v1=whk_abc:${good}`)).toBeNull();
    expect(check(`t=${seconds}, v1=whk_abc:${good}, v2=later`)).toBeNull();
    expect(check(signNotice(raw, secret, now))).toBeNull();
  });

  it('is accepted beside another one while the secret is being changed', () => {
    const other = sign(seconds, raw, 'whsec_invented_for_tests_only_0002');
    expect(check(`t=${seconds},v1=whk_old:${other},v1=whk_new:${good}`)).toBeNull();
    expect(check(`t=${seconds},v1=whk_old:${other},v1=whk_new:${other}`)).toBe('wrong_signature');
  });

  it.each([
    ['is missing', null],
    ['is empty', ''],
    ['has no time', `v1=whk_abc:${good}`],
    ['has two times', `t=${seconds},t=${seconds},v1=whk_abc:${good}`],
    ['has a time that is no number', `t=1e9,v1=whk_abc:${good}`],
    ['has no key', `t=${seconds},v1=${good}`],
    ['is in capitals', `t=${seconds},v1=whk_abc:${good.toUpperCase()}`],
    ['is cut short', `t=${seconds},v1=whk_abc:${good.slice(0, 64)}`],
    ['is the older kind', createHmac('sha512', secret).update(raw).digest('hex')],
    ['is far too long', `t=${seconds},v1=whk_abc:${good},x=${'x'.repeat(3000)}`],
  ])('is refused when it %s', (_what, header) => {
    expect(check(header)).toBe('no_signature');
  });

  it('is refused when the body, the time or the secret differs', () => {
    const header = `t=${seconds},v1=whk_abc:${good}`;
    // The same JSON written another way is another body.
    const rewritten = Buffer.from(JSON.stringify(JSON.parse(raw.toString())));
    expect(check(header, rewritten)).toBe('wrong_signature');
    expect(check(`t=${seconds + 1},v1=whk_abc:${good}`)).toBe('wrong_signature');
    const forged = sign(seconds, raw, 'whsec_somebody_else_entirely');
    expect(check(`t=${seconds},v1=whk_abc:${forged}`)).toBe('wrong_signature');
  });

  it('is refused more than five minutes before or after our time', () => {
    const at = (time: number) => check(`t=${time},v1=whk_abc:${sign(time, raw, secret)}`);
    expect(toleranceSeconds).toBe(300);
    for (const difference of [-300, 0, 300]) expect(at(seconds + difference)).toBeNull();
    for (const difference of [-301, 301, -86_400])
      expect(at(seconds + difference)).toBe('wrong_time');
  });
});

describe('reading a payment notice', () => {
  const read = (body: unknown) => readNotice(Buffer.from(JSON.stringify(body)));

  it('keeps only its kind, its reference and a key', () => {
    expect(
      read({
        event: 'charge.success',
        data: { id: 7, reference: 'PAY-1', amount: 5, customer: { email: 'a@example.test' } },
      }),
    ).toEqual({ key: 'charge.success:7:PAY-1', kind: 'charge.success', reference: 'PAY-1' });
  });

  it('finds the payment behind a refund or a dispute', () => {
    expect(
      read({ event: 'refund.processed', data: { id: 1, transaction_reference: 'PAY-2' } }),
    ).toMatchObject({ kind: 'refund.processed', reference: 'PAY-2' });
    expect(
      read({
        event: 'charge.dispute.create',
        data: { id: 2, transaction: { reference: 'PAY-3' } },
      }),
    ).toMatchObject({ reference: 'PAY-3' });
  });

  it('tells apart two payments whose numbers are too long for JSON', () => {
    const body = (id: string, reference: string) =>
      readNotice(
        Buffer.from(`{"event":"charge.success","data":{"id":${id},"reference":"${reference}"}}`),
      );
    expect(body('9007199254740993', 'PAY-A').key).not.toBe(body('9007199254740992', 'PAY-B').key);
  });

  it('never fails, and never keeps what it does not know', () => {
    for (const body of ['', 'not json', '[]', '{"event":5}', '{"event":"<b>x</b>"}'])
      expect(readNotice(Buffer.from(body))).toMatchObject({ kind: 'unreadable', reference: null });
    expect(
      read({
        event: 'charge.success',
        data: { id: 1, reference: 'Ada Example, ada@example.test' },
      }),
    ).toMatchObject({ kind: 'charge.success', reference: null });
  });
});

describe('the limit on refused notices', () => {
  const { max, seconds } = refusedNotices;
  it('blocks one address after too many, says so once, and forgets after the time', () => {
    let now = 1_000_000;
    const limit = createNoticeLimit(() => now);
    const answers = Array.from({ length: max + 5 }, () => limit.refused('a'));
    expect(answers.filter(Boolean)).toHaveLength(1);
    expect(answers[max - 1]).toBe(true);
    expect([limit.blocked('a'), limit.blocked('b')]).toEqual([true, false]);
    now += seconds * 1000 - 1;
    expect(limit.blocked('a')).toBe(true);
    now += 1;
    expect(limit.blocked('a')).toBe(false);
    expect(limit.refused('a')).toBe(false);
  });
  it('keeps a bounded number of addresses, and drops the oldest first', () => {
    const limit = createNoticeLimit(() => 0);
    for (let one = 0; one < max; one += 1) limit.refused('first');
    for (let one = 0; one < 10_000; one += 1) limit.refused(String(one));
    expect(limit.size()).toBe(10_000);
    expect(limit.blocked('first')).toBe(false);
  });
});
