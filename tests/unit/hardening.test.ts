import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { problemsOf } from '@/modules/membership/import-rows';
import { parseEnv } from '@/platform/config/env';
import { writeCsv } from '@/platform/files/csv';
import { describeError, keepConsoleSafe } from '@/platform/logging/safe-console';
import { config, proxy } from '@/proxy';

// Step P34. Each test failed before the finding with its number in docs/security-review-p34.md was corrected.
const server = {
  APP_ENV: 'production',
  APP_URL: 'https://portal.invalid',
  DATABASE_URL: 'postgresql://app:pw@db.invalid:5432/icf?sslmode=verify-full',
  AUTH_SECRET: 'a'.repeat(64),
  TRUSTED_PROXIES: '10.0.0.0/8, fd00::/8',
};

describe('settings of a server (P34-01, P34-02)', () => {
  it('must name the servers that pass requests on', () => {
    expect(parseEnv(server).TRUSTED_PROXIES).toEqual(['10.0.0.0/8', 'fd00::/8']);
    for (const APP_ENV of ['staging', 'production'])
      for (const value of [undefined, '', ' , '])
        expect(() => parseEnv({ ...server, APP_ENV, TRUSTED_PROXIES: value })).toThrow(
          'TRUSTED_PROXIES: is required',
        );
    // A mistake here would trust everybody.
    for (const value of ['0.0.0.0/0', '::/0', 'proxy.invalid', '10.0.0.0/33', '10.0.0.0/8/8', '*'])
      expect(() => parseEnv({ ...server, TRUSTED_PROXIES: value }), value).toThrow(
        'TRUSTED_PROXIES',
      );
    expect(parseEnv({ ...server, APP_ENV: 'development', TRUSTED_PROXIES: '' })).toMatchObject({
      TRUSTED_PROXIES: [],
    });
  });

  it('must encrypt the connection to the database and check who answers', () => {
    const at = (rest: string) => ({ ...server, DATABASE_URL: `postgresql://app:pw@${rest}` });
    for (const rest of [
      'db.invalid/icf',
      'db.invalid/icf?sslmode=disable',
      'db.invalid/icf?sslmode=prefer',
      'db.invalid/icf?sslmode=require',
      'db.invalid/icf?sslmode=no-verify',
      'db.invalid/icf?sslmode=verify-full&sslmode=disable',
      'db.invalid/icf?sslmode=verify-full&ssl=false',
      'localhost.invalid/icf',
    ]) {
      expect(() => parseEnv(at(rest)), rest).toThrow('DATABASE_URL: must use sslmode=verify-full');
      expect(() => parseEnv(at(rest)), rest).not.toThrow('app:pw');
    }
    for (const rest of ['localhost/icf', '127.0.0.1:5432/icf', '[::1]/icf'])
      expect(parseEnv(at(rest)).APP_ENV).toBe('production');
    expect(parseEnv({ ...at('db.invalid/icf'), APP_ENV: 'test' }).APP_ENV).toBe('test');
  });
});

describe('formulas in other forms (P34-05)', () => {
  const wide = ['\uff1d1+1', '\uff0b1', '\uff0d1', '\uff201', ' \uff1dA1'];
  it('are plain text in a download', () => {
    for (const value of wide) expect(writeCsv([[value]]), value).toContain(`'${value}`);
    expect(writeCsv([['Ada Example']])).toBe('\ufeffAda Example\r\n');
  });
  it('are refused in an import', () => {
    for (const value of wide)
      expect(problemsOf('master_list', { fullName: value.trim() }), value).toContain('formula');
  });
});

describe('what a page may load', () => {
  it('is only our own, except the map of Google on the Contact page', () => {
    const policy = (path: string) =>
      proxy(new NextRequest(`http://localhost${path}`)).headers.get('content-security-policy')!;
    for (const path of [
      '/',
      '/contact/',
      '/contact/x',
      '/Contact',
      '/support',
      '/sign-in',
      '/member',
    ])
      expect(policy(path), path).not.toMatch(/frame-src|https?:/);
    const allowed = policy('/contact').match(/https?:[^ ;]+/g);
    expect(allowed).toEqual(['https://www.google.com/maps/embed']);
    expect(policy('/contact')).toContain('; frame-src https://www.google.com/maps/embed;');
    expect(policy('/contact')).toContain("frame-ancestors 'none'");
  });
});

describe('pages fetched ahead (P34-06)', () => {
  it('get the same protection as every other page', () => {
    expect(JSON.stringify(config.matcher)).not.toContain('prefetch');
    const request = (path: string) =>
      new NextRequest(`http://localhost${path}`, {
        headers: { purpose: 'prefetch', 'next-router-prefetch': '1' },
      });
    expect(proxy(request('/sign-in')).headers.get('content-security-policy')).toContain('nonce-');
    expect(proxy(request('/staff?item=%00')).status).toBe(400);
  });
});

describe('what the server writes (P34-08)', () => {
  const written = (...values: unknown[]) => {
    const lines: unknown[] = [];
    const write = (...given: unknown[]) => void lines.push(...given);
    const target = { error: write, warn: write, log: write, info: write };
    keepConsoleSafe(target);
    for (const level of ['error', 'warn', 'log', 'info'] as const) target[level](...values);
    return lines.map(String).join('\n');
  };
  const hidden = /ada@|0123456|s3cret|Ada Ex/;

  it('hides addresses, numbers, links and logins in the text of any error', () => {
    for (const text of [
      'No account for ada@example.test',
      'Cannot call +234 801 234 5678 or 0123456789',
      'Failed: /reset-password?token=s3cret0123456',
      'connect postgresql://app:s3cret@db.invalid:5432/icf',
    ]) {
      expect(describeError(new Error(text)), text).not.toMatch(/ada@|801 234|0123456|s3cret/);
      expect(written(text), text).not.toMatch(/ada@|801 234|0123456|s3cret/);
    }
    let broken: Error | undefined;
    try {
      JSON.parse('Ada Example');
    } catch (error) {
      broken = error as Error;
    }
    expect(broken!.message).toMatch(hidden); // The language itself repeats the text.
    expect(describeError(broken!)).not.toMatch(hidden);
  });

  it('writes the names of details, not their words', () => {
    const text = written({ email: 'ada@example.test', name: 'Ada Example', code: 'E_ONE', at: 7 });
    expect(text).not.toMatch(hidden);
    expect(text).toMatch(/name.*code.*E_ONE.*7/s);
  });

  it('keeps what is needed to find a fault', () => {
    const line = '2026-12-26T10:00:00.000Z listening on 127.0.0.1:5432, build 1234567';
    expect(written(line)).toContain(line);
  });
});
