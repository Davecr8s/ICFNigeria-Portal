import { readdirSync, readFileSync } from 'node:fs';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { openRoutes } from '@/app/routes';
import { linkTo, returnTo } from '@/app/sign-in/return-to';
import { topics as supportTopics } from '@/app/support/answers';
import { messageKinds } from '@/platform/messages/kinds';
import { renderMessage } from '@/platform/messages/render';
import { enquiryReference, enquiryTopics, quoteEnquiry } from '@/platform/messages/support';
import { questionGroups } from '@/website/faqs/questions';
import { albums, picturesOf, yearsOf } from '@/website/gallery/albums';
import { firstArticles } from '@/website/lists/first';
import { leaders } from '@/website/leadership/leaders';
import { articles } from '@/website/news/articles';
import { hrefOf, listArticles, perPage, readFilter, relatedTo } from '@/website/news/list';
import { categories, type ShownArticle } from '@/website/news/types';
import {
  countOf,
  mostOfOne,
  priceOf,
  products,
  readCart,
  shopPath,
  totalOf,
} from '@/website/shop/products';

// Website step W08: the inner pages.
const sizeOf = async (file: string) => {
  const { width, height, exif, xmp, iptc } = await sharp(`public${file}`).metadata();
  return { width, height, told: Boolean(exif || xmp || iptc) };
};

describe('coming back after signing in', () => {
  it('leads to the member directory and nowhere else', () => {
    expect(returnTo('/member/directory')).toBe('/member/directory');
    for (const other of [
      undefined,
      '',
      '/',
      '/staff',
      '/member/directory/',
      '/member/directory?person=1',
      '/MEMBER/directory',
      ' /member/directory',
      '//bad.example.test',
      '//bad.example.test/member/directory',
      '/\\bad.example.test',
      'https://bad.example.test/member/directory',
      'javascript:alert(1)',
      ['/member/directory'],
      { toString: () => '/member/directory' },
    ])
      expect(returnTo(other), String(other)).toBeUndefined();
    expect(linkTo('/member/directory')).toBe('/go?next=%2Fmember%2Fdirectory');
  });
});

describe('the list of articles', () => {
  const all = Array.from({ length: 14 }, (_, index): ShownArticle => ({
    ...firstArticles()[0]!,
    address: `example-${index + 1}`,
    title: index === 3 ? 'The café’s walrus' : `Example ${index + 1}`,
    category: categories[index % 2]!,
  }));
  const none = { words: '', page: 1 };

  it('shows every article once, over as many pages as are needed', () => {
    const seen = [1, 2, 3].flatMap((page) => listArticles(all, { ...none, page }).articles);
    expect(seen).toEqual(all);
    expect(listArticles(all, none)).toMatchObject({ total: 14, pages: 3, page: 1 });
    // One page too far is the last one, and nothing found is still one page.
    expect(listArticles(all, { ...none, page: 99 })).toMatchObject({ page: 3 });
    expect(listArticles([], none)).toMatchObject({ total: 0, pages: 1, page: 1, articles: [] });
    expect(listArticles(all.slice(0, perPage), none).pages).toBe(1);
  });

  it('keeps to a category and to all the words, without minding accents and capitals', () => {
    const { articles: news } = listArticles(all, { ...none, category: categories[0] });
    expect(new Set(news.map(({ category }) => category))).toEqual(new Set([categories[0]]));
    const found = (words: string) =>
      listArticles(all, { ...none, words }).articles.map(({ address }) => address);
    for (const words of ["CAFE'S", 'walrus café', '  Walrus '])
      expect(found(words), words).toEqual(['example-4']);
    expect(found('walrus tractor')).toEqual([]);
  });

  it('understands only its own questions in the address, and writes them the same way', () => {
    expect(readFilter({ category: 'Secrets', words: ['a', 'b'], page: '-2' })).toEqual(none);
    for (const page of ['0', 'x', '1.5', '99999', '1e3']) expect(readFilter({ page }).page).toBe(1);
    expect(readFilter({ words: 'x'.repeat(500) }).words).toHaveLength(80);
    const filter = { category: categories[1], words: 'a & b=c', page: 2 };
    const address = new URL(hrefOf('/news', filter), 'https://www.example.test');
    expect(readFilter(Object.fromEntries(address.searchParams))).toEqual(filter);
    expect(hrefOf('/news', none)).toBe('/news');
  });

  it('suggests other articles, of the same kind first, and never the same one', () => {
    const related = relatedTo(all[2]!, all);
    expect(related.map(({ address }) => address)).toEqual(['example-1', 'example-5', 'example-7']);
    expect(relatedTo(all[0]!, all.slice(0, 1))).toEqual([]);
    for (const article of articles) expect(categories).toContain(article.category);
  });
});

describe('the pictures of the pages', () => {
  it('has each photograph of an album in three files, of the size written down, with nothing hidden inside', async () => {
    expect(yearsOf(albums)).toEqual([2026, 2025]);
    for (const album of albums) {
      const files = readdirSync(`public/images/gallery/${album.address}`);
      expect(files).toHaveLength(album.photos.length * 3);
      for (const { path, width, height, alt } of picturesOf(album)) {
        for (const kind of ['large.avif', 'large.webp'])
          expect(await sizeOf(`${path}-${kind}`), `${path}-${kind}`).toEqual({
            width,
            height,
            told: false,
          });
        expect(await sizeOf(`${path}-small.avif`)).toMatchObject({ width: 640, told: false });
        expect(alt.length, path).toBeGreaterThan(15);
      }
      expect(new Set(album.photos.map(([, , , alt]) => alt)).size).toBe(album.photos.length);
    }
  }, 30_000);

  it('names nobody on a photograph of an event', () => {
    const names = leaders.flatMap(({ people }) => people.flatMap(({ name }) => name.split(' ')));
    const words = albums.flatMap(({ photos }) => photos.flatMap(([, , , alt]) => alt.split(/\W+/)));
    expect(names.filter((name) => words.includes(name))).toEqual([]);
  });

  it('has one portrait for each leader, and no other', async () => {
    const people = leaders.flatMap((group) => group.people);
    expect(people).toHaveLength(14);
    expect(readdirSync('public/images/leaders').sort()).toEqual(
      people.flatMap(({ id }) => [`${id}.avif`, `${id}.webp`]).sort(),
    );
    for (const { id } of people)
      expect((await sizeOf(`/images/leaders/${id}.webp`)).told).toBe(false);
    // Nobody confirmed when a term begins or ends.
    expect(JSON.stringify(people.map(({ office }) => office))).not.toMatch(/\d/);
  });

  it('has the cover of each product in its size', async () => {
    for (const { id, picture } of products)
      for (const kind of ['avif', 'webp'])
        expect(await sizeOf(`/images/shop/${id}.${kind}`), id).toMatchObject({
          width: picture.width,
          height: picture.height,
        });
  });
});

describe('the cart', () => {
  const known = products.map(({ id }) => id);
  const [magazine, , book] = products as [(typeof products)[0], unknown, (typeof products)[0]];

  it('has the confirmed prices, and adds them up exactly', () => {
    expect(products.map(({ priceMinor }) => priceOf(priceMinor))).toEqual([
      '₦4,150',
      '₦4,150',
      '₦9,960',
    ]);
    const cart = { [magazine.id]: 3, [book.id]: 2 };
    expect(priceOf(totalOf(cart, products))).toBe('₦32,370');
    expect(countOf(cart)).toBe(5);
    expect(totalOf({}, products)).toBe(0n);
  });

  it('believes nothing that the browser kept, except numbers of our own products', () => {
    for (const kept of [null, '', 'null', '7', '[]', '{', '"x"', '{"other":2}'])
      expect(readCart(kept, known), String(kept)).toEqual({});
    for (const count of [0, -1, 1.5, '2', null, {}])
      expect(readCart(JSON.stringify({ [book.id]: count }), known), String(count)).toEqual({});
    expect(readCart(JSON.stringify({ [book.id]: 2, other: 1 }), known)).toEqual({ [book.id]: 2 });
    expect(readCart(JSON.stringify({ [book.id]: 5000 }), known)).toEqual({ [book.id]: mostOfOne });
  });

  it('cannot order or pay: the shop sends nothing and leads to no payment', () => {
    const folder = 'src/website/shop';
    const code = readdirSync(folder)
      .map((file) => readFileSync(`${folder}/${file}`, 'utf8'))
      .join('\n');
    expect(code).not.toMatch(
      /fetch\(|XMLHttpRequest|sendBeacon|<form|formAction|https?:|paystack/i,
    );
    expect(openRoutes.filter((route) => route.startsWith(shopPath))).toEqual([
      '/shop',
      '/shop/cart',
      '/shop/[item]',
    ]);
  });
});

describe('frequently asked questions', () => {
  const questions = questionGroups.flatMap((group) => group.questions);

  it('has twelve topics, each with questions, and none twice', () => {
    expect(questionGroups).toHaveLength(12);
    expect(new Set(questionGroups.map(({ id }) => id)).size).toBe(12);
    for (const { id, questions } of questionGroups) expect(questions.length, id).toBeGreaterThan(0);
    expect(new Set(questions.map(({ question }) => question)).size).toBe(questions.length);
  });

  it('leads only to pages that everybody may open, and to ICF itself', () => {
    const places = [
      'how-to-join',
      ...questionGroups.map(({ id }) => id),
      ...supportTopics.map(({ id }) => id),
    ];
    for (const { link } of questions) {
      if (!link) continue;
      if (link.href.startsWith('https:')) {
        expect(new URL(link.href).hostname).toBe('coachingfederation.org');
        continue;
      }
      const [path, place] = link.href.split('#');
      expect(openRoutes, link.href).toContain(path || '/faqs');
      if (place) expect(places, link.href).toContain(place);
    }
  });

  it('gives no fee, no limit and no day, because none is approved', () => {
    for (const { question, answer } of questions)
      expect(answer.join(' '), question).not.toMatch(
        /₦|\$|naira|\bdollars?\b|\d+ (days|weeks|months)|refundable/i,
      );
  });
});

describe('the email with an enquiry', () => {
  const enquiry = {
    id: '1a2b3c4d-0000-4000-8000-000000000000',
    category: 'partnership' as const,
    fullName: '<b>Ada</b> Example',
    email: 'ada@example.test',
    phone: '+234 000 000 0000',
    subject: 'A partnership',
    message: 'First line\n<a href="https://bad.example.test">second</a>',
    createdAt: new Date(),
    erasedAt: null,
    settledAs: null,
    settledBy: null,
  };

  it('repeats the words of a visitor as plain words only, and is not mixed up with support', () => {
    const { html, text, subject } = renderMessage(
      messageKinds['contact.asked'],
      null,
      false,
      quoteEnquiry(enquiry),
    );
    expect(enquiryReference(enquiry.id)).toBe('CE-1A2B3C4D');
    for (const line of [
      'CE-1A2B3C4D',
      'ada@example.test',
      '+234 000 000 0000',
      enquiryTopics.partnership,
      'First line',
    ])
      expect(text).toContain(line);
    expect(html).toContain('&lt;a href=&quot;https://bad.example.test&quot;&gt;second');
    expect(html).not.toMatch(/<a |<b>/);
    // A subject can be read on a locked phone.
    expect(subject).toBe('An enquiry from the Contact page');
    expect(text).not.toContain('Support page');
    expect(quoteEnquiry({ ...enquiry, phone: null }).join()).not.toContain('Telephone');
  });
});

describe('the top of a page', () => {
  it('is on every inner page of the website', () => {
    const pages = readdirSync('src/app/(website)', { recursive: true, encoding: 'utf8' })
      .filter((file) => file.endsWith('page.tsx') && file !== 'page.tsx')
      .map((file) => `src/app/(website)/${file.replaceAll('\\', '/')}`)
      .concat('src/app/(checkout)/shop/cart/page.tsx');
    expect(pages).toHaveLength(14);
    for (const page of [...pages, 'src/app/events/page.tsx', 'src/app/events/[id]/page.tsx'])
      expect(readFileSync(page, 'utf8'), page).toContain('<PublicPageHero');
  });
});
