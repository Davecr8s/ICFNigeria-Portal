import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { anchorOf, mayShow } from '@/app/legal';
import { privacy } from '@/app/privacy/words';
import { openRoutes } from '@/app/routes';
import { topics } from '@/app/support/answers';
import { terms } from '@/app/terms-and-conditions/words';
import { questionGroups } from '@/website/faqs/questions';
import { albumPath, albums } from '@/website/gallery/albums';
import { impact, introduction } from '@/website/home/words';
import { firstArticles } from '@/website/lists/first';
import { articlePath, publishedArticles } from '@/website/news/articles';
import { publicContent } from '@/website/search/content';
import { find, indexOf, nearlySame, plain, type Entry } from '@/website/search/engine';
import { createSearchLimit } from '@/website/search/limit';
import { productPath, products } from '@/website/shop/products';

// Website step W03: search over public words.
const settings = {
  APP_ENV: 'test',
  APPLICATIONS_MODE: 'open',
  EVENTS_MODE: 'open',
  JOIN_URL: undefined,
  EVENTS_URL: undefined,
} as const;
const content = publicContent(settings);
const index = indexOf(content);
const search = (query: string) => find(index, query);
const first = (query: string) => search(query)[0]?.href;

const entry = (title: string, more: Partial<Entry> = {}): Entry => ({
  title,
  href: `/${title}`,
  category: 'Example',
  summary: 'Nothing special.',
  ...more,
});

describe('what search finds', () => {
  it.each([
    ['How to join', '/#how-to-join'],
    ['Leadership', '/leadership'],
    ['membership directory', '/membership-directory'],
    ['apply for membership', '/join'],
    ['news', '/news-and-articles'],
    ['coaching week', '/international-coaching-week'],
    ['events', '/events'],
    ['gallery', '/gallery'],
    ['shop', '/shop'],
    ['faq', '/faqs'],
    ['contact us', '/contact'],
    ['support', '/support'],
    ['terms and conditions', '/terms-and-conditions'],
    ['privacy', '/privacy'],
    ['find a coach', '/membership-directory'],
    ['log in', '/sign-in'],
    ['lost my phone', '/support#signing-in'],
    ['delete my account', '/privacy#data-correction-and-deletion-requests'],
  ])('"%s" leads to %s first', (query, href) => {
    expect(first(query)).toBe(href);
  });

  it('does not mind capitals, accents, signs, half words and one wrong letter', () => {
    const usual = first('receipt');
    expect(usual).toBe('/faqs#payments');
    for (const query of ['RECEIPT', '  réceipt?! ', 'receip', 'receipts', 'reciept', 'recepit'])
      expect(first(query), query).toBe(usual);
    expect(nearlySame('coach', 'couch')).toBe(true);
    expect(nearlySame('coach', 'coaches')).toBe(false);
    expect(nearlySame('coach', 'roach')).toBe(false);
    expect(plain('Terms & Conditions’ Ọjọ́')).toBe('terms conditions ojo');
  });

  it('puts an exact title first, then words in titles, then other names, then the text', () => {
    const order = [
      entry('Text', { text: ['It is about listening.'] }),
      entry('Names', { keywords: 'listening' }),
      entry('A day of listening well'),
      entry('Listening', { summary: 'x' }),
    ];
    expect(find(indexOf(order), 'listening').map(({ title }) => title)).toEqual([
      'Listening',
      'A day of listening well',
      'Names',
      'Text',
    ]);
  });

  it('puts what people can use now before drafts and pages without words', () => {
    const order = [
      entry('Coaching one', { note: 'In preparation' }),
      entry('Coaching two', { note: 'Draft' }),
      entry('Coaching three'),
    ];
    const titles = (query: string) => find(indexOf(order), query).map(({ title }) => title);
    expect(titles('coaching')[0]).toBe('Coaching three');
    // An exact title still wins.
    expect(titles('coaching one')[0]).toBe('Coaching one');
    expect(first('apply for')).toBe('/join');
  });

  it('shows the part of a page that answers, never more than a few lines', () => {
    const long = `${'One thing follows another here. '.repeat(20)}A walrus appears. ${'More words. '.repeat(40)}`;
    const [found] = find(indexOf([entry('Long', { text: ['First part.', long] })]), 'walrus');
    expect(found!.description).toMatch(/^A walrus appears\./);
    for (const query of ['membership', 'portal', 'payment', 'data'])
      for (const { description } of search(query)) expect(description.length).toBeLessThan(175);
  });

  it('finds nothing where nothing fits, and never guesses', () => {
    for (const query of ['xyzzy', 'Ada Example', '??', '', '   ', '<script>', '%'])
      expect(search(query), query).toEqual([]);
  });

  it('does not show the other names it searches', () => {
    const [found] = find(indexOf([entry('Page', { keywords: 'secretword' })]), 'secretword');
    expect(JSON.stringify(found)).not.toContain('secretword');
  });
});

describe('what search may find', () => {
  it('is only on pages that everybody may open, at places that exist', () => {
    const places: Record<string, string[]> = {
      '/': ['how-to-join', introduction.id, impact.id, 'our-partners'],
      '/support': topics.map(({ id }) => id),
      '/terms-and-conditions': terms.map(({ title }) => anchorOf(title)),
      '/privacy': privacy.map(({ title }) => anchorOf(title)),
      '/faqs': questionGroups.map(({ id }) => id),
    };
    const patterns = new Map([
      ...publishedArticles(settings, firstArticles()).map((one) => [
        articlePath(one),
        '/news-and-articles/[address]',
      ]),
      ...albums.map((one) => [albumPath(one), '/gallery/[album]']),
      ...products.map((one) => [productPath(one), '/shop/[item]']),
    ] as [string, string][]);
    expect(content.length).toBeGreaterThan(80);
    for (const { href } of content) {
      const [path, place] = href.split('#') as [string, string?];
      expect(openRoutes, href).toContain(patterns.get(path) ?? path);
      expect(path).not.toMatch(/^\/(api|account|style-guide|no-access|go)\b/);
      if (place) expect(places[path], href).toContain(place);
    }
    expect(readFileSync('src/app/(website)/page.tsx', 'utf8')).toContain('id="how-to-join"');
  });

  it('leaves out legal drafts in production, and marks them elsewhere', () => {
    const live = publicContent({ ...settings, APP_ENV: 'production' });
    expect(mayShow({ APP_ENV: 'production' }, null)).toBe(false);
    expect(JSON.stringify(live)).not.toMatch(/To be decided|\/privacy|\/terms-and-conditions/);
    const drafts = content.filter(({ href }) => /^\/(privacy|terms)/.test(href));
    expect(drafts).toHaveLength(terms.length + privacy.length + 2);
    for (const { note } of drafts) expect(note).toBe('Draft');
  });

  it('says that news and the gallery are being prepared when everything was taken off', () => {
    const nothing = publicContent(settings, undefined, undefined, [], []);
    expect(nothing.filter(({ note }) => note === 'In preparation').map(({ href }) => href)).toEqual(
      ['/news-and-articles', '/gallery'],
    );
    expect(nothing.some(({ href }) => /^\/(news-and-articles|gallery)\//.test(href))).toBe(false);
  });

  it('says of a page without approved words only that it is being prepared', () => {
    const waiting = content.filter(({ note }) => note === 'In preparation');
    // When a page gets its approved words, its entry has to follow.
    const pages = ['about', 'leadership', 'membership-directory', 'shop', 'faqs', 'contact'].filter(
      (name) =>
        readFileSync(`src/app/(website)/${name}/page.tsx`, 'utf8').includes('<InPreparation'),
    );
    expect(waiting.map(({ href }) => href).sort()).toEqual(pages.map((name) => `/${name}`).sort());
    for (const { summary, text } of waiting) {
      expect(summary).toMatch(/^This page is being prepared\./);
      expect(text).toBeUndefined();
    }
  });

  it('follows what is open, and the addresses that ICF Nigeria set', () => {
    const closed = publicContent({
      ...settings,
      APPLICATIONS_MODE: 'closed',
      EVENTS_MODE: 'closed',
    });
    const at = (list: Entry[], href: string) => list.find((one) => one.href === href)?.summary;
    expect(at(closed, '/join')).toBe('Applications are not open here yet.');
    expect(at(closed, '/events')).toBe('Events are not open here yet.');
    const elsewhere = publicContent({
      ...settings,
      JOIN_URL: 'https://www.example.test/join',
      EVENTS_URL: 'https://www.example.test/events',
    });
    expect(at(elsewhere, 'https://www.example.test/join')).toBeDefined();
    expect(at(elsewhere, '/events')).toBeUndefined();
  });
});

describe('the limit on searches', () => {
  it('counts each network for a minute, and cannot fill the memory', () => {
    let now = 0;
    const limit = createSearchLimit(() => now);
    for (let i = 0; i < 120; i++) expect(limit.allows('a')).toBe(true);
    expect(limit.allows('a')).toBe(false);
    expect(limit.allows('b')).toBe(true);
    now = 60_001;
    expect(limit.allows('a')).toBe(true);
    for (let i = 0; i < 10_500; i++) limit.allows(`n${i}`);
    expect(limit.size()).toBe(10_000);
  });
});
