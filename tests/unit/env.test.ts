import { describe, expect, it } from 'vitest';
import { parseEnv } from '@/platform/config/env';

const base = {
  APP_ENV: 'development',
  APP_URL: 'http://localhost:3000',
  DATABASE_URL: 'postgresql://app:pw@localhost:5432/icf_dev',
  AUTH_SECRET: 'a'.repeat(64),
};
const production = {
  ...base,
  APP_ENV: 'production',
  APP_URL: 'https://portal.invalid',
  TRUSTED_PROXIES: '10.0.0.0/8',
};
const staging = { ...production, APP_ENV: 'staging' };
const opening = {
  ...production,
  APPLICATIONS_MODE: 'open',
  PRIVACY_URL: 'https://icf.invalid/privacy',
  PRIVACY_NOTICE_VERSION: '1',
  MEMBERSHIP_ALERT_EMAIL: 'team@icf.invalid',
};

describe('parseEnv', () => {
  it('accepts valid settings and disables services by default', () => {
    for (const settings of [base, staging, production]) {
      expect(parseEnv(settings)).toMatchObject({
        PAYMENTS_MODE: 'disabled',
        EMAIL_MODE: 'disabled',
        STORAGE_MODE: 'disabled',
        SCAN_MODE: 'disabled',
        APPLICATIONS_MODE: 'closed',
        IMPORTS_MODE: 'closed',
        HISTORY_MODE: 'closed',
        INVITATIONS_MODE: 'closed',
        STATUS_CHANGES_MODE: 'closed',
        DIRECTORY_MODE: 'closed',
        INVOICES_MODE: 'closed',
        RENEWALS_MODE: 'closed',
        CORRECTIONS_MODE: 'closed',
        TRANSFERS_MODE: 'closed',
        RECONCILIATION_MODE: 'closed',
      });
    }
    expect(
      parseEnv({
        ...production,
        PAYMENTS_MODE: 'live',
        PAYSTACK_SECRET_KEY: 'sk_live_x',
        PAYMENTS_WEBHOOK_SECRET: 'whsec_invented_0123456789',
      }),
    ).toMatchObject({ PAYMENTS_MODE: 'live' });
  });

  it('opens applications in staging with the placeholder, but never in production', () => {
    expect(parseEnv({ ...staging, APPLICATIONS_MODE: 'open' }).APPLICATIONS_MODE).toBe('open');
    for (const name of [
      'PRIVACY_URL',
      'PRIVACY_NOTICE_VERSION',
      'MEMBERSHIP_ALERT_EMAIL',
      'EMAIL_MODE',
      'STORAGE_MODE',
      'SCAN_MODE',
    ])
      expect(() => parseEnv({ ...opening, [name]: undefined }), name).toThrow(
        `${name}: is required`,
      );
  });

  it('opens earlier records only with imports, and never in production', () => {
    const open = { IMPORTS_MODE: 'open', HISTORY_MODE: 'open' };
    expect(parseEnv({ ...base, ...open }).HISTORY_MODE).toBe('open');
    expect(() => parseEnv({ ...base, HISTORY_MODE: 'open' })).toThrow('needs IMPORTS_MODE');
    expect(parseEnv({ ...base, INVITATIONS_MODE: 'open' }).INVITATIONS_MODE).toBe('open');
    for (const settings of [staging, production])
      expect(() => parseEnv({ ...settings, INVITATIONS_MODE: 'open' })).toThrow(
        'INVITATIONS_MODE: must stay closed until the totals of the move are signed',
      );
    expect(() => parseEnv({ ...production, ...open })).toThrow('HISTORY_MODE: must stay closed');
  });

  it('opens imports outside this computer only with storage and scanning', () => {
    expect(parseEnv({ ...base, IMPORTS_MODE: 'open' }).IMPORTS_MODE).toBe('open');
    for (const settings of [staging, production])
      for (const name of ['STORAGE_MODE', 'SCAN_MODE'])
        expect(() => parseEnv({ ...settings, IMPORTS_MODE: 'open' })).toThrow(
          `${name}: is required before imports open`,
        );
  });

  it('keeps status changes closed outside this computer until the rules are approved', () => {
    expect(parseEnv(base).STATUS_CHANGES_MODE).toBe('closed');
    expect(parseEnv({ ...base, STATUS_CHANGES_MODE: 'open' }).STATUS_CHANGES_MODE).toBe('open');
    for (const settings of [staging, production])
      expect(() => parseEnv({ ...settings, STATUS_CHANGES_MODE: 'open' })).toThrow('D28');
  });

  it('keeps the member directory closed outside this computer until its fields are approved', () => {
    expect(parseEnv({ ...base, DIRECTORY_MODE: 'open' }).DIRECTORY_MODE).toBe('open');
    for (const settings of [staging, production])
      expect(() => parseEnv({ ...settings, DIRECTORY_MODE: 'open' })).toThrow('D05');
  });

  it('keeps invoices closed outside this computer until fees and terms are approved', () => {
    expect(parseEnv({ ...base, INVOICES_MODE: 'open' }).INVOICES_MODE).toBe('open');
    for (const settings of [staging, production])
      expect(() => parseEnv({ ...settings, INVOICES_MODE: 'open' })).toThrow('D02');
  });

  it('keeps renewals closed outside this computer, and wherever invoices are closed', () => {
    const open = { INVOICES_MODE: 'open', RENEWALS_MODE: 'open' };
    expect(parseEnv({ ...base, ...open }).RENEWALS_MODE).toBe('open');
    expect(() => parseEnv({ ...base, RENEWALS_MODE: 'open' })).toThrow('needs INVOICES_MODE');
    for (const settings of [staging, production])
      expect(() => parseEnv({ ...settings, ...open })).toThrow('RENEWALS_MODE: must stay closed');
  });

  it('keeps corrections and instalments closed outside this computer, and without invoices', () => {
    const open = { INVOICES_MODE: 'open', CORRECTIONS_MODE: 'open' };
    expect(parseEnv({ ...base, ...open }).CORRECTIONS_MODE).toBe('open');
    expect(() => parseEnv({ ...base, CORRECTIONS_MODE: 'open' })).toThrow('needs INVOICES_MODE');
    for (const settings of [staging, production])
      expect(() => parseEnv({ ...settings, ...open })).toThrow(
        'CORRECTIONS_MODE: must stay closed',
      );
  });

  it('keeps bank transfers closed outside this computer, and without invoices', () => {
    const open = { INVOICES_MODE: 'open', TRANSFERS_MODE: 'open' };
    expect(parseEnv({ ...base, ...open }).TRANSFERS_MODE).toBe('open');
    expect(() => parseEnv({ ...base, TRANSFERS_MODE: 'open' })).toThrow('needs INVOICES_MODE');
    for (const settings of [staging, production])
      expect(() => parseEnv({ ...settings, ...open })).toThrow('TRANSFERS_MODE: must stay closed');
  });

  it('keeps payouts and differences closed outside this computer, and without invoices', () => {
    const open = { INVOICES_MODE: 'open', RECONCILIATION_MODE: 'open' };
    expect(parseEnv({ ...base, ...open }).RECONCILIATION_MODE).toBe('open');
    expect(() => parseEnv({ ...base, RECONCILIATION_MODE: 'open' })).toThrow('needs INVOICES_MODE');
    for (const settings of [staging, production])
      expect(() => parseEnv({ ...settings, ...open })).toThrow(
        'RECONCILIATION_MODE: must stay closed',
      );
  });

  it('keeps attendance files and Zoom off outside this computer', () => {
    expect(parseEnv(base)).toMatchObject({ ATTENDANCE_MODE: 'closed', ZOOM_MODE: 'disabled' });
    expect(parseEnv({ ...base, ATTENDANCE_MODE: 'open' }).ATTENDANCE_MODE).toBe('open');
    expect(parseEnv({ ...base, ZOOM_MODE: 'mock' }).ZOOM_MODE).toBe('mock');
    for (const settings of [staging, production]) {
      expect(() => parseEnv({ ...settings, ATTENDANCE_MODE: 'open' })).toThrow('D13');
      expect(() => parseEnv({ ...settings, ZOOM_MODE: 'mock' })).toThrow('ZOOM_MODE');
    }
    expect(() => parseEnv({ ...base, ZOOM_MODE: 'live' })).toThrow('ZOOM_MODE');
  });

  it('keeps deciding who qualifies closed until ICF Nigeria has made the rules', () => {
    const open = { ATTENDANCE_MODE: 'open', ELIGIBILITY_MODE: 'open' };
    expect(parseEnv(base).ELIGIBILITY_MODE).toBe('closed');
    expect(parseEnv({ ...base, ...open }).ELIGIBILITY_MODE).toBe('open');
    expect(() => parseEnv({ ...base, ELIGIBILITY_MODE: 'open' })).toThrow('ATTENDANCE_MODE');
    for (const settings of [staging, production])
      expect(() => parseEnv({ ...settings, ...open })).toThrow('D11');
  });

  it('keeps certificates closed until ICF Nigeria has decided what they say', () => {
    const eligible = { ATTENDANCE_MODE: 'open', ELIGIBILITY_MODE: 'open' };
    expect(parseEnv(base).CERTIFICATES_MODE).toBe('closed');
    expect(() => parseEnv({ ...base, CERTIFICATES_MODE: 'open' })).toThrow('ELIGIBILITY_MODE');
    for (const mode of ['open', 'with_credit']) {
      expect(parseEnv({ ...base, ...eligible, CERTIFICATES_MODE: mode }).CERTIFICATES_MODE).toBe(
        mode,
      );
      for (const settings of [staging, production])
        expect(() => parseEnv({ ...settings, CERTIFICATES_MODE: mode })).toThrow('D22');
    }
  });

  it('keeps minutes closed outside this computer until ICF Nigeria decides who reads them', () => {
    expect(parseEnv(base).MINUTES_MODE).toBe('closed');
    expect(parseEnv({ ...base, MINUTES_MODE: 'open' }).MINUTES_MODE).toBe('open');
    for (const settings of [staging, production])
      expect(() => parseEnv({ ...settings, MINUTES_MODE: 'open' })).toThrow('D14');
  });

  it('keeps handovers closed outside this computer until ICF Nigeria decides who agrees', () => {
    expect(parseEnv(base).HANDOVER_MODE).toBe('closed');
    for (const mode of ['open', 'with_recovery']) {
      expect(parseEnv({ ...base, HANDOVER_MODE: mode }).HANDOVER_MODE).toBe(mode);
      for (const settings of [staging, production])
        expect(() => parseEnv({ ...settings, HANDOVER_MODE: mode })).toThrow('D15');
    }
  });

  it('lets staging rehearse notices to members, never send them, and keeps production closed', () => {
    expect(parseEnv(base).NOTICES_MODE).toBe('closed');
    for (const mode of ['preview', 'open']) {
      expect(parseEnv({ ...base, NOTICES_MODE: mode }).NOTICES_MODE).toBe(mode);
      expect(() => parseEnv({ ...production, NOTICES_MODE: mode })).toThrow('D24');
    }
    expect(parseEnv({ ...staging, NOTICES_MODE: 'preview' }).NOTICES_MODE).toBe('preview');
    expect(() => parseEnv({ ...staging, NOTICES_MODE: 'open' })).toThrow('nothing is sent');
  });

  it('keeps resources for members closed outside this computer until ICF Nigeria chooses them', () => {
    expect(parseEnv(base).RESOURCES_MODE).toBe('closed');
    for (const settings of [staging, production])
      expect(() => parseEnv({ ...settings, RESOURCES_MODE: 'open' })).toThrow('D23');
  });

  it('keeps events closed outside this computer until the rules are confirmed in writing', () => {
    expect(parseEnv(base).EVENTS_MODE).toBe('closed');
    expect(parseEnv({ ...base, EVENTS_MODE: 'open' }).EVENTS_MODE).toBe('open');
    for (const settings of [staging, production])
      expect(() => parseEnv({ ...settings, EVENTS_MODE: 'open' })).toThrow('D12');
  });

  it('treats an empty public link as not confirmed', () => {
    const env = parseEnv({ ...base, JOIN_URL: '', EVENTS_URL: 'https://www.example.test/events' });
    expect(env.JOIN_URL).toBeUndefined();
    expect(env.EVENTS_URL).toBe('https://www.example.test/events');
  });

  it.each([
    ['missing database', { ...base, DATABASE_URL: undefined }, 'DATABASE_URL'],
    ['insecure public link', { ...base, JOIN_URL: 'http://icf.invalid' }, 'JOIN_URL'],
    ['script as a public link', { ...base, WEBSITE_URL: 'javascript:alert(1)' }, 'WEBSITE_URL'],
    ['short secret', { ...base, AUTH_SECRET: 'short' }, 'AUTH_SECRET'],
    ['template secret', { ...base, AUTH_SECRET: 'change-me-'.repeat(5) }, 'AUTH_SECRET'],
    [
      'live key in development',
      { ...base, PAYSTACK_SECRET_KEY: 'sk_live_x' },
      'PAYSTACK_SECRET_KEY',
    ],
    [
      'live key in staging',
      { ...staging, PAYSTACK_SECRET_KEY: 'sk_live_x' },
      'PAYSTACK_SECRET_KEY',
    ],
    [
      'unrecognised key type in staging',
      { ...staging, PAYSTACK_SECRET_KEY: 'rk_x' },
      'PAYSTACK_SECRET_KEY',
    ],
    [
      'test key in production',
      { ...production, PAYSTACK_SECRET_KEY: 'sk_test_x' },
      'PAYSTACK_SECRET_KEY',
    ],
    ['live payments in staging', { ...staging, PAYMENTS_MODE: 'live' }, 'PAYMENTS_MODE'],
    ['test payments in production', { ...production, PAYMENTS_MODE: 'test' }, 'PAYMENTS_MODE'],
    ['mock payments in production', { ...production, PAYMENTS_MODE: 'mock' }, 'PAYMENTS_MODE'],
    ['live mode without a key', { ...production, PAYMENTS_MODE: 'live' }, 'PAYSTACK_SECRET_KEY'],
    [
      'live mode without a signing secret',
      { ...production, PAYMENTS_MODE: 'live', PAYSTACK_SECRET_KEY: 'sk_live_x' },
      'PAYMENTS_WEBHOOK_SECRET',
    ],
    [
      'an API key as signing secret',
      { ...base, PAYMENTS_WEBHOOK_SECRET: 'sk_test_0123456789abcdef' },
      'PAYMENTS_WEBHOOK_SECRET',
    ],
    [
      'a short signing secret',
      { ...base, PAYMENTS_WEBHOOK_SECRET: 'whsec_x' },
      'PAYMENTS_WEBHOOK_SECRET',
    ],
    ['captured email in staging', { ...staging, EMAIL_MODE: 'capture' }, 'EMAIL_MODE'],
    ['local files in production', { ...production, STORAGE_MODE: 'local' }, 'STORAGE_MODE'],
    ['local files in staging', { ...staging, STORAGE_MODE: 'local' }, 'STORAGE_MODE'],
    ['the stand-in scanner in staging', { ...staging, SCAN_MODE: 'local' }, 'SCAN_MODE'],
    ['the stand-in scanner in production', { ...production, SCAN_MODE: 'local' }, 'SCAN_MODE'],
    [
      'a test mailbox in staging',
      { ...staging, MEMBERSHIP_ALERT_EMAIL: 'a@example.test' },
      'MEMBERSHIP_ALERT_EMAIL',
    ],
    [
      'a mailbox that is not one',
      { ...base, MEMBERSHIP_ALERT_EMAIL: 'x' },
      'MEMBERSHIP_ALERT_EMAIL',
    ],
    ['plain http in production', { ...production, APP_URL: 'http://portal.invalid' }, 'APP_URL'],
  ])('rejects %s', (_name, settings, field) => {
    expect(() => parseEnv(settings)).toThrow(field);
  });

  it('never prints a rejected value', () => {
    try {
      parseEnv({ ...base, PAYSTACK_SECRET_KEY: 'sk_live_abc123' });
      expect.unreachable();
    } catch (error) {
      expect(String(error)).not.toContain('abc123');
    }
  });
});
