import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { anchorOf, approvals, mayShow } from '@/app/legal';
import { privacy } from '@/app/privacy/words';
import { topics } from '@/app/support/answers';
import { terms } from '@/app/terms-and-conditions/words';
import { messageKinds } from '@/platform/messages/kinds';
import { renderMessage } from '@/platform/messages/render';
import { quoteRequest, supportReference } from '@/platform/messages/support';

// Playbook step P30-B: Support, the terms and the privacy policy.
const environment = vi.hoisted(() => ({ APP_ENV: 'production' }));
vi.mock('@/platform/config/env', () => ({ getEnv: () => environment }));
vi.mock('next/server', () => ({ connection: async () => undefined }));
vi.mock('@/website/frame', () => ({
  WebsiteFrame: ({ children }: { children: unknown }) => children,
}));
vi.mock('@/ui/navigation', () => ({ Navigation: () => null }));
afterEach(() => {
  environment.APP_ENV = 'production';
});

const documents = [
  ['terms-and-conditions', terms, 19],
  ['privacy', privacy, 20],
] as const;

describe('the terms and the privacy policy', () => {
  it('are not approved by anybody yet', () => {
    // Change this only together with a written approval of ICF Nigeria.
    expect(approvals).toEqual({ terms: null, privacy: null });
  });

  it.each(documents)('%s never shows draft words in production', async (path, sections) => {
    const { default: Page } = await import(`../../src/app/${path}/page.tsx`);
    const words = async () => {
      const { type, props } = await Page();
      return renderToStaticMarkup(type(props));
    };
    const live = await words();
    expect(live).toContain('Not published yet');
    expect(live).not.toContain(sections[1]!.title);
    environment.APP_ENV = 'staging';
    const draft = await words();
    expect(draft).toContain('Draft for review. Not approved, and not in force');
    expect(draft).not.toMatch(/Last updated/);
    for (const { title } of sections) expect(draft).toContain(title);
  });

  it('show approved words everywhere, with their date', () => {
    const approval = { by: 'Example', on: '1 January 2030', version: '1' };
    expect(mayShow({ APP_ENV: 'production' }, approval)).toBe(true);
    expect(mayShow({ APP_ENV: 'production' }, null)).toBe(false);
    for (const APP_ENV of ['development', 'test', 'staging'] as const)
      expect(mayShow({ APP_ENV }, null)).toBe(true);
  });

  it.each(documents)(
    '%s has every section once, with an address of its own',
    (_, sections, count) => {
      expect(sections).toHaveLength(count);
      expect(new Set(sections.map(({ title }) => anchorOf(title))).size).toBe(count);
      for (const { title, parts } of sections) expect(parts.length, title).toBeGreaterThan(0);
    },
  );

  it('promise nothing that nobody decided', () => {
    const all = JSON.stringify([terms, privacy, topics]);
    expect(all).not.toMatch(
      /₦|NGN|\bN\d|@|\+234|within \d+ (working )?days|certified|fully compl/i,
    );
    // Every gap that needs a person is marked, so that it cannot be missed.
    for (const title of [
      'Refund and cancellation policies',
      'Limitation of liability',
      'Governing law',
    ])
      expect(JSON.stringify(terms.find((one) => one.title === title)), title).toContain('"open"');
    for (const title of ['Data storage and retention', 'Privacy contact information'])
      expect(JSON.stringify(privacy.find((one) => one.title === title)), title).toContain('"open"');
  });
});

describe('the help answers', () => {
  it('cover twelve topics, each with an answer', () => {
    expect(topics).toHaveLength(12);
    expect(new Set(topics.map(({ id }) => id)).size).toBe(12);
    for (const { title, answers } of topics) expect(answers.length, title).toBeGreaterThan(0);
  });

  it('name buttons and pages by the words that the portal really shows', () => {
    const guide = readFileSync('docs/guides/member.md', 'utf8');
    const form = readFileSync('src/app/sign-in/sign-in-form.tsx', 'utf8');
    const quoted = topics.flatMap(({ answers }) =>
      answers.flatMap(({ answer }) => answer.flatMap((line) => line.match(/“[^”]+”/g) ?? [])),
    );
    const elsewhere = ['Show', 'Not open yet'];
    const unknown = [...new Set(quoted)]
      .map((one) => one.slice(1, -1))
      .filter((one) => !elsewhere.includes(one) && !guide.includes(one) && !form.includes(one));
    expect(unknown).toEqual([]);
  });
});

describe('the email to support', () => {
  const question = {
    id: '1a2b3c4d-0000-4000-8000-000000000000',
    category: 'payments' as const,
    fullName: '<b>Ada</b> Example',
    email: 'ada@example.test',
    subject: 'No receipt',
    message: 'First line\n<a href="https://bad.example.test">second</a>',
    createdAt: new Date(),
    erasedAt: null,
  };

  it('repeats the words of a visitor as plain words only', () => {
    const { html, text, subject } = renderMessage(
      messageKinds['support.asked'],
      null,
      false,
      quoteRequest(question),
    );
    expect(supportReference(question.id)).toBe('SR-1A2B3C4D');
    for (const line of ['SR-1A2B3C4D', 'ada@example.test', 'Payments and receipts', 'First line'])
      expect(text).toContain(line);
    expect(html).toContain('&lt;a href=&quot;https://bad.example.test&quot;&gt;second');
    expect(html).not.toMatch(/<a |<b>/);
    // A subject can be read on a locked phone.
    expect(subject).toBe('A question from the Support page');
    expect(text).toContain('about a question from its Support page');
  });
});
