import { existsSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { isOwnPage } from '@/app/own-page';
import { rebuildImage, sizeOf } from '@/platform/files/inspect';
import {
  countIsWrong,
  firstList,
  firstLists,
  linksInList,
  listIds,
  listOf,
  lists,
  missingInList,
  newId,
  picturesInList,
  readList,
  withLastingIds,
  wrongPrices,
  type ListContent,
  type ListId,
} from '@/website/lists/registry';
import { koboOf, nairaOf } from '@/website/lists/values';
import { leadersOf, productsOf, slidesOf, topicsOf } from '@/website/lists/views';
import { originalWords, pageIds } from '@/website/pages/registry';
import { docOf } from '@/website/pages/rich';
import { ownPicture, ownPictures } from '@/website/pictures/own';
import { addedPicture, isAdded, logoSize } from '@/website/pictures/pictures';
import { ShownPicture } from '@/website/pictures/shown-picture';
import { publicContent } from '@/website/search/content';

// Dashboard step A3.1: what may enter a list, and what visitors get of it. Everything added here is invented.
const uuid = '1a2b3c4d-0000-4000-8000-000000000000';
/** The first entry of a list with other values. */
const withValues = (id: ListId, values: object): ListContent => {
  const first = firstList(id);
  const [group, ...groups] = first.groups;
  const [entry, ...items] = group!.items;
  const changed = { ...entry!, values: { ...entry!.values, ...values } };
  return { ...first, groups: [{ ...group!, items: [changed, ...items] }, ...groups] };
};
const problemOf = (work: () => unknown) => {
  try {
    work();
    return 'none';
  } catch (error) {
    const { field, problem } = error as { field: string; problem: string };
    return `${field} ${problem}`;
  }
};
const wrong = (id: ListId, values: object) =>
  problemOf(() => readList(id, withValues(id, values))).replace(/^.*\./, '');

describe('the first version of each list', () => {
  it.each(listIds)('is complete, and can be read and published as it is: %s', (id) => {
    const first = firstList(id);
    expect(readList(id, JSON.parse(JSON.stringify(first)))).toEqual(first);
    expect(missingInList(id, first)).toEqual([]);
    expect(countIsWrong(id, first)).toBe(false);
    expect(wrongPrices(id, first)).toEqual([]);
    expect(withLastingIds(id, first)).toEqual(first);
    for (const [place, href] of linksInList(id, first))
      if (href.startsWith('/'))
        expect(isOwnPage(new URL(href, 'https://own.invalid').pathname), place).toBe(true);
    for (const [place, picture] of picturesInList(id, first))
      expect(ownPicture(picture), place).toBeDefined();
  });

  it('has a name that no page has, because both are stored side by side', () => {
    expect(listIds.filter((id) => (pageIds as string[]).includes(id))).toEqual([]);
    for (const id of listIds) {
      expect(id).toMatch(/^[a-zA-Z]{1,40}$/);
      const { fields, name } = listOf(id);
      for (const key of name) expect(Object.keys(fields)).toContain(key);
      // The server looks for pictures by this name.
      for (const [key, { kind }] of Object.entries(fields))
        expect(kind === 'picture', `${id}.${key}`).toBe(key === 'picture');
    }
    expect(() => originalWords('products' as never)).toThrow();
  });
});

describe('what may enter a list', () => {
  it('is refused with the place it stands in', () => {
    expect(wrong('partners', { website: 'http://example.test' })).toBe('website link');
    expect(wrong('partners', { website: '/about' })).toBe('website link');
    expect(wrong('partners', { website: 'javascript:alert(1)' })).toBe('website link');
    expect(wrong('partners', { year: '1926' })).toBe('year number');
    expect(wrong('partners', { picture: '../../etc/passwd' })).toBe('picture invalid');
    expect(wrong('partners', { picture: 'https://example.test/a.png' })).toBe('picture invalid');
    expect(wrong('slides', { link: 'javascript:alert(1)' })).toBe('link link');
    expect(wrong('leaders', { credential: 'Doctor' })).toBe('credential invalid');
    expect(wrong('leaders', { name: 'x'.repeat(161) })).toBe('name long');
    expect(wrong('leaders', { name: 5 })).toBe('name invalid');
    expect(wrong('questions', { answer: '<b>x</b>' })).toBe('answer invalid');
    expect(wrong('leaders', { picture: uuid })).toBe('none');
  });

  it.each(['-100', '4150.5', '0', '000', '50', '41e2', '415001', 'x', '1'.repeat(30), 5, null])(
    'is no price: %s',
    (price) => {
      expect(wrong('products', { price })).toMatch(/^price (number|invalid)$/);
    },
  );

  it('drops what no list knows, and fills in what is missing', () => {
    const [group] = firstList('partners').groups;
    const read = readList('partners', {
      settings: { year: '2026', other: 'x' },
      more: true,
      groups: [{ ...group, secret: 1, items: [{ id: 'one', values: { name: ' A  b ', x: 1 } }] }],
    });
    expect(read).toEqual({
      settings: { year: '2026' },
      groups: [
        {
          id: 'all',
          values: {},
          items: [
            { id: 'one', values: { name: 'A b', picture: '', alt: '', website: '', year: '' } },
          ],
        },
      ],
    });
  });

  it('is refused when its shape is wrong', () => {
    const [group] = firstList('partners').groups;
    const twice = { id: 'one', values: {} };
    for (const stored of [
      null,
      'x',
      [],
      {},
      { settings: {}, groups: 'x' },
      { settings: {}, groups: [] },
      { settings: {}, groups: [group, { ...group, id: 'second', items: [] }] },
      { settings: {}, groups: [{ ...group, items: [twice, twice] }] },
      { settings: {}, groups: [{ ...group, items: [{ id: 'all', values: {} }] }] },
      { settings: {}, groups: [{ ...group, items: [{ id: 'A b', values: {} }] }] },
      { settings: {}, groups: [{ ...group, items: [{ id: 'one' }] }] },
      { settings: {}, groups: [{ ...group, items: [{ id: 'settings', values: {} }] }] },
      { settings: {}, groups: [{ ...group, items: Array(501).fill(twice) }] },
    ])
      expect(problemOf(() => readList('partners', stored))).toBe(' invalid');
  });
});

describe('before a list is published', () => {
  it('names everything that is still empty, and both halves of a link', () => {
    const empty = { question: '', answer: docOf([' ']), linkLabel: 'More', link: '' };
    expect(missingInList('questions', withValues('questions', empty))).toEqual([
      'understanding-coaching-1.question',
      'understanding-coaching-1.answer',
      'understanding-coaching-1.link',
    ]);
    const { groups, ...rest } = firstList('questions');
    const unnamed = { ...rest, groups: [{ ...groups[0]!, values: { title: '' } }] };
    expect(missingInList('questions', unnamed)).toEqual(['understanding-coaching.title']);
    expect(missingInList('partners', { ...firstList('partners'), settings: { year: '' } })).toEqual(
      ['settings.year'],
    );
  });

  it('counts the entries: at least one slide and at most eight', () => {
    const first = firstList('slides');
    const of = (count: number): ListContent => ({
      ...first,
      groups: [
        {
          ...first.groups[0]!,
          items: Array.from({ length: count }, (_, at) => ({
            ...first.groups[0]!.items[0]!,
            id: `s-${at}`,
          })),
        },
      ],
    });
    expect([0, 1, 8, 9].map((count) => countIsWrong('slides', of(count)))).toEqual([
      true,
      false,
      false,
      true,
    ]);
  });

  it('refuses a reduction that is none', () => {
    const at = 'impact-magazine-2026.earlier';
    expect(wrongPrices('products', withValues('products', { earlier: '415000' }))).toEqual([at]);
    expect(wrongPrices('products', withValues('products', { earlier: '400000' }))).toEqual([at]);
    expect(wrongPrices('products', withValues('products', { earlier: '415100' }))).toEqual([]);
    expect(wrongPrices('products', withValues('products', { earlier: '' }))).toEqual([]);
  });

  it('gives a new entry a lasting address from its name, which no other entry or page has', () => {
    const first = firstList('products');
    const [group] = first.groups;
    const entry = (number: string, title: string) => ({
      id: newId(`${number}`.repeat(16)),
      values: { ...group!.items[0]!.values, title },
    });
    const named = withLastingIds('products', {
      ...first,
      groups: [
        {
          ...group!,
          items: [
            ...group!.items,
            entry('1', 'Cart'),
            entry('2', 'Impact Magazine 2026'),
            entry('3', 'Où est l’âme? A “Guide”'),
            entry('4', '???'),
            entry('5', 'x'.repeat(150)),
          ],
        },
      ],
    });
    const ids = named.groups[0]!.items.map(({ id }) => id);
    expect(ids).toEqual([
      'impact-magazine-2026',
      'impact-magazine-2025',
      'the-world-of-coaching',
      'cart-2',
      'impact-magazine-2026-2',
      'ou-est-lame-a-guide',
      'product',
      'x'.repeat(60),
    ]);
    // Once published it never changes, whatever the title says later.
    expect(withLastingIds('products', named)).toEqual(named);
    expect(readList('products', named)).toEqual(named);
  });
});

describe('prices in the editor', () => {
  it('are typed in naira and kept in kobo, exactly', () => {
    for (const typed of ['4150', '4,150', '₦4,150', ' 4 150 ', '4150.00'])
      expect(koboOf(typed)).toBe('415000');
    expect(koboOf('90071992547409931')).toBe('9007199254740993100');
    expect(koboOf('')).toBe('');
    for (const typed of ['4150.50', '-5', 'free', '1e3']) expect(koboOf(typed)).toBe(typed);
    for (const typed of ['4', '41', '4150', '4.', 'free'])
      expect(nairaOf(koboOf(typed))).toBe(typed);
  });
});

describe('what visitors get', () => {
  const env = { APP_ENV: 'test', APPLICATIONS_MODE: 'closed', EVENTS_MODE: 'closed' } as const;

  it('leaves out empty topics, empty profiles and pictures that are gone', () => {
    const questions = firstList('questions');
    const bare = { ...questions.groups[0]!, id: 'bare', items: [] };
    const topics = topicsOf({ ...questions, groups: [bare, ...questions.groups] });
    expect(topics).toHaveLength(12);
    expect(topics[0]!.questions[0]!.link).toBeUndefined();
    const [{ people }] = leadersOf(withValues('leaders', { picture: uuid }), ownPicture) as [
      ReturnType<typeof leadersOf>[number],
    ];
    expect(people[0]!.picture).toBeUndefined();
    expect(people[1]!.picture!.src).toBe('/images/leaders/habiba-balogun.webp');
    expect(people.map(({ profile }) => Boolean(profile))).toEqual([
      true,
      true,
      false,
      false,
      false,
    ]);
  });

  it('keeps prices exact, also in an unfinished draft', () => {
    const [one] = productsOf(withValues('products', { price: '', earlier: '' }), ownPicture);
    expect(one).toMatchObject({ priceMinor: 0n, earlierMinor: undefined });
    const [other] = productsOf(firstList('products'), ownPicture);
    expect(other).toMatchObject({ priceMinor: 415_000n, earlierMinor: 500_000n });
  });

  it('leads a slide to the address that ICF Nigeria set for events', () => {
    const slides = withValues('slides', { link: '/events' });
    const EVENTS_URL = 'https://www.example.test/events';
    expect(slidesOf(slides, ownPicture, env as never)[0]!.link.href).toBe('/events');
    expect(slidesOf(slides, ownPicture, { ...env, EVENTS_URL } as never)[0]!.link.href).toBe(
      EVENTS_URL,
    );
  });

  it('is found by the search, and what was taken out is not', () => {
    const { groups, settings } = withValues('products', { summary: 'About a quokka' });
    const [group] = groups;
    const [one, , three] = group!.items;
    const products = { settings, groups: [{ ...group!, items: [one!, three!] }] };
    const titles = publicContent(env as never, undefined, { ...firstLists(), products }).filter(
      ({ category }) => category === 'Shop',
    );
    expect(titles.map(({ title }) => title)).toEqual([
      'Shop',
      'Impact Magazine 2026',
      'The World of Coaching: An African Experience',
    ]);
    expect(titles[1]!.summary).toBe('About a quokka');
  });
});

describe('the pictures', () => {
  it('of our own exist, each with a name, a description and its files', () => {
    const all = ownPictures.flatMap(({ pictures }) => pictures);
    expect(new Set(all.map(({ id }) => id)).size).toBe(all.length);
    for (const { id, src, avif, description } of all) {
      expect(readList('partners', withValues('partners', { picture: id }))).toBeDefined();
      expect(isAdded(id)).toBe(false);
      expect(description.length, id).toBeGreaterThan(2);
      const files = [src, ...(avif ? avif.split(', ').map((copy) => copy.split(' ')[0]!) : [])];
      for (const file of files) expect(existsSync(`public${file}`), file).toBe(true);
    }
  });

  it('that were added offer no copy larger than themselves', () => {
    const copies = (width: number, height: number) =>
      addedPicture({ id: uuid, description: 'x', width, height });
    expect(copies(1600, 800).webp!.match(/\d+w/g)).toEqual(['400w', '800w', '1200w', '1600w']);
    expect(copies(2560, 1280)).toMatchObject({ width: 1800, height: 900 });
    expect(copies(1000, 2000).webp!.match(/\d+w/g)).toEqual(['200w', '400w', '600w', '900w']);
    expect(copies(120, 60)).toMatchObject({ width: 120, height: 60 });
    expect(copies(120, 60).webp).toBe(`/api/website-picture/${uuid}?size=400 120w`);
    const html = renderToStaticMarkup(
      createElement(ShownPicture, { picture: copies(120, 60), alt: '"><script>' }),
    );
    expect(html).not.toContain('<script>');
  });

  it('of logos look equally large, whatever their shape', () => {
    expect(logoSize({ width: 1000, height: 100 })).toEqual({ width: 137, height: 14 });
    expect(logoSize({ width: 500, height: 500 })).toEqual({ width: 59, height: 59 });
    expect(logoSize({ width: 200, height: 100 })).toEqual({ width: 92, height: 46 });
  });

  it('are drawn again: large, see-through where they were, and without hidden details', async () => {
    const wide = { width: 3000, height: 1500, channels: 4 as const, background: '#2f2a7c00' };
    const logo = await rebuildImage(await sharp({ create: wide }).png().toBuffer(), 'image/png');
    expect(logo.type).toBe('image/png');
    expect(await sizeOf(logo.body)).toEqual({ width: 2560, height: 1280 });
    expect((await sharp(logo.body).stats()).isOpaque).toBe(false);
    const photo = await sharp({ create: { ...wide, channels: 3, background: '#2f2a7c' } })
      .withExif({ IFD0: { Make: 'SAMPLE CAMERA' } })
      .jpeg()
      .toBuffer();
    const drawn = await rebuildImage(photo, 'image/jpeg');
    expect(drawn.type).toBe('image/jpeg');
    expect((await sharp(drawn.body).metadata()).exif).toBeUndefined();
    // Other kinds stay as they were: smaller, and never see-through.
    const small = await rebuildImage(await sharp({ create: wide }).png().toBuffer());
    expect(small.type).toBe('image/jpeg');
    expect(await sizeOf(small.body)).toEqual({ width: 1600, height: 800 });
  });
});

it('names the shop nowhere as a place to pay', () => {
  expect(JSON.stringify(lists)).not.toMatch(/paystack|checkout/i);
});
