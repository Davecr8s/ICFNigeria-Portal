import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { needsDocument, readAnswers } from '@/modules/membership/fields';
import { coachingWeek } from '@/website/home/coaching-week-words';
import { journey } from '@/website/home/journey';
import { articles, dayOf, publishedArticles } from '@/website/news/articles';
import { firstArticles } from '@/website/lists/first';
import { LatestNews } from '@/website/news/latest';
import type { Article, ShownArticle } from '@/website/news/types';
import { OurPartners } from '@/website/partners/our-partners';
import { firstList, type ListContent } from '@/website/lists/registry';
import { partnersOf } from '@/website/lists/views';
import { partnerApproval, partners, partnerYear } from '@/website/partners/partners';
import { ownPicture } from '@/website/pictures/own';
import { publicContent } from '@/website/search/content';

// Website step W07: news, International Coaching Week, the way to membership and partners.
const here = { APP_ENV: 'test' } as const;
const shownPartners = (
  env: Parameters<typeof partnersOf>[2],
  content: ListContent = firstList('partners'),
  approval: typeof partnerApproval | null = partnerApproval,
) => partnersOf(content, ownPicture, env, approval);
const live = { APP_ENV: 'production' } as const;
const wordsOf = ({ body }: Article) =>
  body
    .flatMap((part) =>
      typeof part === 'string'
        ? [part]
        : 'list' in part
          ? part.list
          : ['heading' in part ? part.heading : part.quote],
    )
    .join(' ');

describe('news and articles', () => {
  it('has every file of the folder in its list, once', () => {
    const files = readdirSync('src/website/news/articles').map((file) => file.replace(/\.ts$/, ''));
    expect(articles.map(({ address }) => address).sort()).toEqual(files.sort());
    for (const { address } of articles) expect(address).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it('is complete: a real day, words of the article itself, and its pictures', () => {
    for (const article of articles) {
      const { address, date, excerpt, picture, source, author } = article;
      expect(new Date(date).toISOString().slice(0, 10), address).toBe(date);
      expect(wordsOf(article), address).toContain(excerpt);
      expect(excerpt.length, address).toBeLessThan(320);
      expect(picture.alt.length, address).toBeGreaterThan(20);
      expect(source).toBe(`https://icfnigeria.org/${address}/`);
      // The account that typed an article in is not its author.
      expect(author ?? '').not.toMatch(/tech|admin/i);
      for (const end of ['small.avif', 'large.avif', 'large.webp'])
        expect(existsSync(`public/images/news/${picture.file}-${end}`), address).toBe(true);
    }
    expect(dayOf({ date: '2026-12-01' })).toBe('1 December 2026');
  });

  it('puts the newest first, so that a new article takes the first place by itself', () => {
    const days = publishedArticles(here, firstArticles()).map(({ date }) => date);
    expect(days).toEqual([...days].sort().reverse());
    const added = {
      ...firstArticles()[0]!,
      address: 'new',
      title: 'A new one',
      date: '2027-02-01',
    };
    const list = publishedArticles(here, [...firstArticles(), added]);
    expect(list[0]).toBe(added);
    const html = renderToStaticMarkup(createElement(LatestNews, { articles: list }));
    expect(html).toContain('A new one');
    // One with its picture and three more.
    expect(html.match(/<time/g)).toHaveLength(4);
  });

  it('keeps drafts out of production, and shows what ICF Nigeria approved', () => {
    const draft = { ...firstArticles()[3]!, address: 'draft', approval: null };
    expect(publishedArticles(here, [draft])).toEqual([draft]);
    expect(publishedArticles(live, [draft])).toEqual([]);
    expect(publishedArticles(live, [...firstArticles(), draft])).toHaveLength(8);
    const html = (list: ShownArticle[]) =>
      renderToStaticMarkup(createElement(LatestNews, { articles: list }));
    expect(html([draft])).toContain('Draft, not approved');
    expect(html(firstArticles())).not.toContain('Draft');
    expect(renderToStaticMarkup(createElement(LatestNews, { articles: [] }))).toBe('');
    const settings = { APPLICATIONS_MODE: 'open', EVENTS_MODE: 'open' } as const;
    const words = { JOIN_URL: undefined, EVENTS_URL: undefined };
    const found = JSON.stringify(publicContent({ ...settings, ...words, ...live }));
    for (const { address } of articles) expect(found).toContain(address);
    expect(found).toMatch(/Our Partners.*Huawei/);
  });

  it('names 17 sponsors of 2026 in both articles, as ICF Nigeria decided', () => {
    const said = articles.map(wordsOf).join(' ');
    expect(said.match(/17 corporate sponsors/g)).toHaveLength(2);
    expect(said).not.toContain('15 corporate sponsors');
    // From 4 to 17.
    expect(said).toContain('325% growth in corporate sponsorship');
    expect(said).not.toContain('275%');
  });
});

describe('International Coaching Week', () => {
  it('names the confirmed day and place, and promises nothing else', () => {
    const { name, day, place } = coachingWeek.when;
    expect([name, dayOf({ date: day }), place]).toEqual([
      'Conference',
      '11 May 2027',
      'Eko Convention Center',
    ]);
    const said = `${coachingWeek.text} ${coachingWeek.news}`;
    expect(said).not.toMatch(/\d|register|sponsor|speaker/i);
  });
});

describe('the way to membership', () => {
  it('says what the portal does: no ICF Global ID is required to apply', () => {
    const without = { credential: 'none', globalMember: 'no', globalId: '' };
    const answers = readAnswers('global', without);
    expect(answers.ok).toBe(true);
    expect(needsDocument(without)).toBe(false);
    expect(journey.note).toBe('No ICF Global ID? You can still apply.');
    const said = journey.steps.flat().join(' ');
    expect(said).toContain('Add your ICF Global ID if you have one.');
    expect(said).not.toMatch(/must|required|obtain|dues/i);
  });

  it('puts approval before the invoice, and membership after a confirmed payment', () => {
    const said = journey.steps.flat().join(' ');
    const order = ['Register', 'Apply', 'checks', 'approved', 'invoice', 'starts', 'confirmed'];
    const places = order.map((word) => said.indexOf(word));
    expect(places).not.toContain(-1);
    expect(places).toEqual([...places].sort((one, other) => one - other));
  });
});

describe('partners', () => {
  it('shows each logo of 2026 once, from a file of ours in its own proportions', () => {
    expect(partnerYear).toBe(2026);
    const shown = shownPartners(here);
    expect(shown).toHaveLength(17);
    expect(new Set(shown.map(({ src }) => src)).size).toBe(17);
    expect(new Set(shown.map(({ name }) => name)).size).toBe(17);
    expect(readdirSync('public/images/partners').sort()).toEqual(
      partners.map(({ logo }) => logo).sort(),
    );
    for (const { src, width, height, website } of shown) {
      const logo = src.replace('/images/partners/', '');
      const file = readFileSync(`public/images/partners/${logo}`);
      expect(statSync(`public/images/partners/${logo}`).size, logo).toBeLessThan(40_000);
      // Lossless WebP: 14 bits each for width and height, less one.
      expect(file.toString('latin1', 12, 16), logo).toBe('VP8L');
      const bits = file.readUInt32LE(21);
      const [realWidth, realHeight] = [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1];
      expect(realWidth, logo).toBeGreaterThanOrEqual(width);
      // Half a pixel of rounding.
      expect(Math.abs(height - (width * realHeight) / realWidth), logo).toBeLessThan(0.8);
      if (website) expect(website).toMatch(/^https:\/\//);
    }
  });

  it('leaves out other years, and all of them in production until approved', () => {
    const first = firstList('partners');
    const [one, two] = first.groups[0]!.items;
    const next = { ...two!, values: { ...two!.values, year: '2027' } };
    const both = { ...first, groups: [{ ...first.groups[0]!, items: [one!, next] }] };
    expect(shownPartners(here, both).map(({ id }) => id)).toEqual([one!.id]);
    const moved = { ...both, settings: { year: '2027' } };
    expect(shownPartners(here, moved).map(({ id }) => id)).toEqual([two!.id]);
    expect(shownPartners(live, first, null)).toEqual([]);
    expect(shownPartners(live)).toHaveLength(17);
    expect(renderToStaticMarkup(createElement(OurPartners, { partners: [] }))).toBe('');
  });
});
