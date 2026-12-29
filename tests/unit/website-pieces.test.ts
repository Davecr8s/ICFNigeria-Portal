import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { changeTarget } from '@/app/admin/dashboard/change-words';
import { isOwnPage } from '@/app/own-page';
import { albums, yearsOf } from '@/website/gallery/albums';
import { countOf } from '@/website/gallery/paths';
import { PhotoGrid } from '@/website/gallery/photo-grid';
import { firstAlbums, firstArticles } from '@/website/lists/first';
import {
  addressIn,
  isPieceId,
  kinds,
  ownPieces,
  pathOf,
  pieceKinds,
  type PieceId,
} from '@/website/lists/pieces';
import {
  countIsWrong,
  firstPiece,
  isListId,
  isNew,
  lastingName,
  linksInList,
  missingInList,
  picturesInList,
  readList,
  withLastingIds,
  type ListContent,
} from '@/website/lists/registry';
import { articleOf } from '@/website/lists/views';
import { ArticleText } from '@/website/news/article-text';
import { articles } from '@/website/news/articles';
import { isPageId } from '@/website/pages/registry';
import { docOf, longestArticle, longestText, textOf, type Doc } from '@/website/pages/rich';
import { ownPicture } from '@/website/pictures/own';
import { addedPicture } from '@/website/pictures/pictures';

// Dashboard step A3.2: articles and albums, each with a draft and an address of its own. What is added is invented.
const rows = vi.hoisted(() => ({
  pages: vi.fn(),
  pieces: vi.fn(),
  pictures: vi.fn(),
  count: vi.fn(),
}));
vi.mock('@/modules/website', () => ({
  readPublishedPages: rows.pages,
  readPublishedPieces: rows.pieces,
  readPictures: rows.pictures,
  countPublications: rows.count,
}));
vi.mock('@/platform/config/env', () => ({
  getEnv: () => ({ APP_ENV: 'test', APPLICATIONS_MODE: 'off', EVENTS_MODE: 'off' }),
}));
vi.mock('@/platform/database/client', () => ({ getDatabase: () => ({}) }));
const log = vi.hoisted(() => ({ error: vi.fn() }));
vi.mock('@/platform/logging/logger', () => ({ logger: log }));
vi.mock('@/website/search/events', () => ({ publicEvents: async () => [] }));

const fresh: PieceId = 'article:new-0123456789abcdef';
const withSettings = (id: PieceId, settings: object): ListContent => {
  const first = firstPiece(id);
  return { ...first, settings: { ...first.settings, ...settings } };
};
const problemOf = (id: PieceId, settings: object) => {
  try {
    readList(id, withSettings(id, settings));
    return 'none';
  } catch (error) {
    const { field, problem } = error as { field: string; problem: string };
    return `${field} ${problem}`;
  }
};
const row = (page: string, words: object, day: number, more: object = {}) => ({
  page,
  version: 1,
  words,
  withdrawn: Object.keys(words).length === 0,
  since: new Date(Date.UTC(2027, 0, day)),
  ...more,
});

describe('the articles and albums of the project', () => {
  it.each(pieceKinds.flatMap(ownPieces))('can be read and published as it is: %s', (id) => {
    const first = firstPiece(id);
    expect(readList(id, first)).toEqual(first);
    expect(missingInList(id, first)).toEqual([]);
    expect(countIsWrong(id, first)).toBe(false);
    expect(withLastingIds(id, first)).toEqual(first);
    expect(isPieceId(id)).toBe(true);
    expect(isOwnPage(pathOf(id))).toBe(true);
    for (const [place, href] of linksInList(id, first)) expect(href, place).toMatch(/^(https:|\/)/);
    const pictures = picturesInList(id, first);
    expect(pictures.length).toBeGreaterThan(0);
    for (const [place, picture] of pictures) expect(ownPicture(picture), place).toBeDefined();
  });

  it('keep every word, day and photograph', () => {
    expect(ownPieces('article')).toHaveLength(8);
    firstArticles().forEach((shown, index) => {
      const { address, title, date, author, category, excerpt, approval, body } = articles[index]!;
      expect(shown).toMatchObject({ address, title, date, author, category, excerpt, approval });
      const words = body.flatMap((part) =>
        typeof part === 'string'
          ? [part]
          : 'list' in part
            ? part.list
            : ['heading' in part ? part.heading : part.quote],
      );
      expect(textOf(shown.body)).toBe(words.join('\n'));
    });
    expect(firstAlbums().map(({ pictures }) => pictures.map((one) => one.description))).toEqual(
      albums.map(({ photos }) => photos.map(([, , , alt]) => alt)),
    );
    expect(yearsOf(firstAlbums())).toEqual([2026, 2025]);
  });
});

describe('the name of an article or album', () => {
  it('is only of a kind that exists, and never that of a page or a list', () => {
    for (const id of ['article:a', 'album:icw-2026', fresh]) {
      expect(isPieceId(id), id).toBe(true);
      expect(isPageId(id) || isListId(id), id).toBe(false);
    }
    for (const id of [
      'article:',
      'article',
      'news:a',
      'article:A',
      'article:a b',
      'article:a--b',
      'article:../a',
      'article:a:b',
      `article:${'a'.repeat(121)}`,
      ' article:a',
      5,
      null,
    ])
      expect(isPieceId(id), String(id)).toBe(false);
    expect(isNew(addressIn(fresh))).toBe(true);
    expect(isNew('new-year')).toBe(false);
  });

  it('is made from the title and is used once', () => {
    expect(lastingName('Coaches’ Café: a “New” Year!', 'article', new Set())).toBe(
      'coaches-cafe-a-new-year',
    );
    expect(lastingName('A', 'article', new Set(['a', 'a-2']))).toBe('a-3');
    expect(lastingName('…', 'article', new Set())).toBe('article');
    // It must never look like one that was not published yet.
    expect(lastingName('New 0123456789', 'article', new Set())).toBe('article-new-0123456789');
  });
});

describe('what may enter an article or album', () => {
  it('is refused with the place it stands in', () => {
    expect(problemOf(fresh, { category: 'Gossip' })).toBe('settings.category invalid');
    expect(problemOf(fresh, { date: '2027-02-30' })).toBe('settings.date invalid');
    expect(problemOf(fresh, { date: 'soon' })).toBe('settings.date invalid');
    expect(problemOf(fresh, { title: 'x'.repeat(161) })).toBe('settings.title long');
    expect(problemOf(fresh, { picture: '../secret' })).toBe('settings.picture invalid');
    expect(problemOf(fresh, { body: '<b>x</b>' })).toBe('settings.body invalid');
    const evil = [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }];
    const body = {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'x', marks: evil }] }],
    };
    expect(problemOf(fresh, { body })).toBe('settings.body link');
    expect(problemOf('album:icw-2026', { year: '1926' })).toBe('settings.year number');
  });

  it('can be longer in an article than anywhere else, but not without an end', () => {
    expect(problemOf(fresh, { body: docOf(['x'.repeat(longestText + 1)]) })).toBe('none');
    expect(problemOf(fresh, { body: docOf(['x'.repeat(longestArticle + 1)]) })).toBe(
      'settings.body long',
    );
  });

  it('has to be complete, except the author and the approval, of which half is not enough', () => {
    const settings = Object.keys(kinds.article.settings).map((key) => `settings.${key}`);
    const optional = ['author', 'approvedBy', 'approvedOn'].map((key) => `settings.${key}`);
    expect(missingInList(fresh, firstPiece(fresh))).toEqual(
      settings.filter((key) => !optional.includes(key)),
    );
    expect(
      missingInList('article:icw-2025', withSettings('article:icw-2025', { approvedOn: '' })),
    ).toEqual(['settings.approvedOn']);
    const none = { approvedBy: '', approvedOn: '' };
    expect(missingInList('article:icw-2025', withSettings('article:icw-2025', none))).toEqual([]);
    expect(
      articleOf('article:a', withSettings('article:icw-2025', none), ownPicture).approval,
    ).toBeNull();
  });

  it('is an album only with a photograph, and with no more than a hundred', () => {
    const album = firstPiece('album:icw-2026');
    const items = (length: number) =>
      Array.from({ length }, (_, at) => ({ ...album.groups[0]!.items[0]!, id: `photo-${at}` }));
    const having = (length: number) => ({
      ...album,
      groups: [{ ...album.groups[0]!, items: items(length) }],
    });
    expect([0, 1, 100, 101].map((many) => countIsWrong('album:icw-2026', having(many)))).toEqual([
      true,
      false,
      false,
      true,
    ]);
    // An article has none at all.
    expect(countIsWrong(fresh, having(1))).toBe(true);
  });
});

describe('what visitors get', () => {
  afterEach(() => {
    vi.clearAllMocks();
    vi.resetModules();
  });
  async function load() {
    rows.pages.mockResolvedValue([]);
    rows.pictures.mockResolvedValue([]);
    rows.count.mockResolvedValue(1);
    return import('@/website/lists/published');
  }
  const live = { APP_ENV: 'production' } as const;
  const here = { APP_ENV: 'test' } as const;

  it('puts a new article in its place, the last one first on the same day, and leaves out what was taken off', async () => {
    const { publishedNews } = await load();
    const like = firstPiece('article:icw-2025');
    const on = (title: string, date: string) => ({
      ...like,
      settings: { ...like.settings, title, date },
    });
    rows.pieces.mockResolvedValue([
      row('article:a', on('Older entry', '2026-12-24'), 1),
      row('article:b', on('Later entry', '2026-12-24'), 2),
      row('article:icw-2025', {}, 3),
      row('article:icf-nigeria-2026-chapter-milestones', on('Changed', '2027-01-01'), 4),
    ]);
    const news = await publishedNews(live);
    expect(news.slice(0, 4).map(({ title }) => title)).toEqual([
      'Changed',
      'Later entry',
      'Older entry',
      articles[0]!.title,
    ]);
    expect(news).toHaveLength(9);
    expect(news.some(({ address }) => address === 'icw-2025')).toBe(false);
  });

  it('keeps an article without an approval off the live website only', async () => {
    const { publishedNews } = await load();
    const words = withSettings('article:icw-2025', {
      title: 'Waiting',
      approvedBy: '',
      approvedOn: '',
    });
    rows.pieces.mockResolvedValue([row('article:waiting', words, 1)]);
    expect((await publishedNews(live)).map(({ title }) => title)).not.toContain('Waiting');
    expect((await publishedNews(here)).map(({ title }) => title)).toContain('Waiting');
  });

  it('puts albums by year, and leaves out a photograph that is gone', async () => {
    const { publishedAlbums } = await load();
    const album = firstPiece('album:icw-2025');
    const id = '1a2b3c4d-0000-4000-8000-000000000000';
    const [kept] = album.groups[0]!.items;
    const words = {
      settings: { ...album.settings, year: '2026', title: 'New' },
      groups: [
        {
          ...album.groups[0]!,
          items: [
            { id: 'one', values: { picture: id, alt: 'Erased' } },
            { id: 'two', values: { ...kept!.values, alt: 'Other words' } },
          ],
        },
      ],
    };
    rows.pieces.mockResolvedValue([row('album:new', words, 1)]);
    const all = await publishedAlbums();
    expect(all.map(({ title }) => title)).toEqual(['New', albums[0]!.title, albums[1]!.title]);
    expect(all[0]!.pictures.map(({ description }) => description)).toEqual(['Other words']);
    expect(countOf(all[0]!)).toBe('1 photograph');
    rows.pictures.mockResolvedValue([
      addedPicture({ id, width: 900, height: 600, description: 'x' }),
    ]);
    expect((await publishedAlbums())[0]!.pictures).toHaveLength(2);
  });

  it('falls back to those of the project and logs it, when the database or a version cannot be read', async () => {
    const { publishedAlbums, publishedNews } = await load();
    rows.pieces.mockResolvedValue([
      row('article:icw-2025', { groups: 'secret' }, 1),
      row('article:other', { groups: 'secret' }, 1),
    ]);
    expect(await publishedNews(here)).toHaveLength(8);
    expect(log.error).toHaveBeenCalledTimes(2);
    rows.pieces.mockRejectedValue(new Error('select secret'));
    expect(await publishedAlbums()).toHaveLength(2);
    expect(log.error).toHaveBeenCalledTimes(3);
    expect(JSON.stringify(log.error.mock.calls)).not.toContain('secret');
  });

  it('is searched as soon as it is published, without reading everything for each question', async () => {
    await load();
    rows.pieces.mockResolvedValue([]);
    const { searchWebsite } = await import('@/website/search/search');
    expect((await searchWebsite('zanzibar'))!.total).toBe(0);
    const words = withSettings('article:icw-2025', { body: docOf(['About Zanzibar']) });
    rows.pieces.mockImplementation(async (_: unknown, kind: string) =>
      kind === 'article' ? [row('article:sea', words, 1)] : [],
    );
    const before = rows.pieces.mock.calls.length;
    expect((await searchWebsite('zanzibar'))!.total).toBe(0);
    expect(rows.pieces).toHaveBeenCalledTimes(before);
    rows.count.mockResolvedValue(2);
    expect((await searchWebsite('zanzibar'))!.results[0]!.href).toBe('/news-and-articles/sea');
    // Without the database it answers from what it knew, and does not remember a half answer.
    rows.count.mockRejectedValue(new Error('gone'));
    expect((await searchWebsite('zanzibar'))!.total).toBe(1);
    rows.count.mockResolvedValue(3);
    rows.pieces.mockRejectedValue(new Error('gone'));
    expect((await searchWebsite('zanzibar'))!.total).toBe(0);
    rows.pieces.mockImplementation(async (_: unknown, kind: string) =>
      kind === 'article' ? [row('article:sea', words, 1)] : [],
    );
    expect((await searchWebsite('zanzibar'))!.total).toBe(1);
  });
});

describe('how it looks', () => {
  it('writes an article with its headings below the title, and never with code', () => {
    const doc = {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text: 'Big' }] },
        { type: 'heading', attrs: { level: 4 }, content: [{ type: 'text', text: 'Small' }] },
        { type: 'paragraph' },
        { type: 'blockquote', content: docOf(['Said']).content },
        {
          type: 'orderedList',
          content: [{ type: 'listItem', content: docOf(['One', '<script>x</script>']).content }],
        },
      ],
    } as Doc;
    const html = renderToStaticMarkup(createElement(ArticleText, { doc }));
    expect(html).toMatch(/<h2[^>]*>Big<\/h2><h3[^>]*>Small<\/h3><blockquote[^>]*>Said</);
    expect(html).toContain('<ol');
    expect(html).toContain('&lt;script&gt;');
    expect(html).not.toMatch(/<p[^>]*><\/p>|<script/);
  });

  it('opens an added photograph from its own address, also twice in one album', () => {
    const one = addedPicture({
      id: '1a2b3c4d-0000-4000-8000-000000000000',
      width: 2000,
      height: 1000,
      description: 'A hill',
    });
    const html = renderToStaticMarkup(createElement(PhotoGrid, { pictures: [one, one] }));
    expect(
      html.match(
        /<a href="\/api\/website-picture\/1a2b3c4d-0000-4000-8000-000000000000\?size=1800"/g,
      ),
    ).toHaveLength(2);
    expect(html).not.toContain('undefined');
  });

  it('names an article in the change history by its address', () => {
    const about = (targetId: string) =>
      changeTarget({ target: null, targetType: 'website_article', targetId } as never);
    expect(about('article:a-very-long-title-of-an-article-that-goes-on')).toBe(
      'website article: a very long title of an article that goes on',
    );
    expect(about(fresh)).toBe('website article: not published yet');
  });
});
