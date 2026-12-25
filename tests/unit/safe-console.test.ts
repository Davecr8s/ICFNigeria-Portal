import { DrizzleQueryError } from 'drizzle-orm/errors';
import { describe, expect, it } from 'vitest';
import { describeError, keepConsoleSafe } from '@/platform/logging/safe-console';

const email = 'ada@example.test';
const failed = () =>
  new DrizzleQueryError(
    'select "id" from "user" where "email" = $1',
    [email],
    Object.assign(new Error(`Key (email)=(${email}) already exists.`), {
      code: '23505',
      severity: 'ERROR',
      detail: email,
    }),
  );

describe('what the server writes about an error (SEC-02)', () => {
  it('names a database error by its code and place, never by its values', () => {
    const text = describeError(failed());
    expect(text).toContain('a database query failed');
    expect(text).toContain('code: 23505');
    expect(text).toContain('safe-console.test.ts');
    expect(text).not.toMatch(/ada@|select|Key \(/);
    // Also when something else was thrown because of it.
    expect(describeError(new Error(`Not saved: ${email}`, { cause: failed() }))).not.toContain(
      email,
    );
  });

  it('keeps the message and the reference of other errors', () => {
    const error = Object.assign(new Error('The setting is missing'), { digest: '12345' });
    expect(describeError(error)).toMatch(/^Error: The setting is missing\n {2}reference: 12345\n/);
  });

  it('covers everything the framework writes to the console', () => {
    const written: unknown[] = [];
    const target = {
      error: (...values: unknown[]) => void written.push(...values),
      warn: (...values: unknown[]) => void written.push(...values),
    };
    keepConsoleSafe(target);
    target.error('⨯', failed());
    target.warn('⨯', { error: { deeper: failed() } }, 7);
    expect(written).toHaveLength(5);
    expect(written[0]).toBe('⨯');
    expect(written.map(String).join('\n')).not.toContain(email);
  });
});
