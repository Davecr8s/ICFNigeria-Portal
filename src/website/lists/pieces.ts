import { albums } from '../gallery/albums';
import { galleryPath } from '../gallery/paths';
import { articles } from '../news/articles';
import { newsPath } from '../news/paths';
import { categories, docOfParts } from '../news/types';
import type { Entry, ListShapeOf } from './registry';

/** Content of which there can be any number, each with an address, a draft and versions of its own. */
export type PieceKind = 'article' | 'album';
export type PieceId = `${PieceKind}:${string}`;

type Kind = ListShapeOf & {
  /** All of them together. */
  all: string;
  about: string;
  path: string;
  settings: NonNullable<ListShapeOf['settings']>;
};

/** The name of a field is stored with each version, so never change one. */
export const kinds: Record<PieceKind, Kind> = {
  article: {
    all: 'News & Articles',
    about: 'Every article has a draft of its own. The newest one leads the homepage',
    path: newsPath,
    one: 'article',
    name: [],
    settings: {
      title: { kind: 'line', label: 'Title' },
      category: { kind: 'choice', label: 'Category', options: categories },
      date: {
        kind: 'day',
        label: 'Day of publication',
        hint: 'The newest day comes first. A later day does not hide the article until then.',
      },
      author: {
        kind: 'line',
        label: 'Author',
        hint: 'Only somebody who really wrote it.',
        optional: true,
      },
      excerpt: {
        kind: 'text',
        label: 'Short introduction',
        hint: 'One or two sentences for the list of articles and for search engines. The page of the article does not show it.',
      },
      picture: { kind: 'picture', label: 'Photograph', least: 1200, words: 'alt' },
      alt: {
        kind: 'line',
        label: 'What the photograph shows',
        hint: 'For people who cannot see it.',
      },
      body: { kind: 'rich', label: 'Article', long: true },
      approvedBy: {
        kind: 'line',
        label: 'Who at ICF Nigeria approved the words and the photograph',
        hint: 'Their name or office. Without it the live website does not show the article. After a change of meaning, ask again.',
        optional: true,
        group: 'approval',
      },
      approvedOn: {
        kind: 'day',
        label: 'Day of the approval',
        optional: true,
        group: 'approval',
      },
    },
    fields: {},
    most: 0,
  },
  album: {
    all: 'Gallery',
    about: 'Every album has a draft of its own',
    path: galleryPath,
    one: 'photograph',
    name: ['alt'],
    settings: {
      title: { kind: 'line', label: 'Title' },
      year: { kind: 'year', label: 'Year', hint: 'The newest year comes first.' },
      place: { kind: 'line', label: 'Place' },
      summary: {
        kind: 'text',
        label: 'In one or two sentences',
        hint: 'Search engines show this too.',
      },
    },
    fields: {
      picture: { kind: 'picture', label: 'Photograph', least: 1200, words: 'alt' },
      alt: {
        kind: 'line',
        label: 'What the photograph shows',
        hint: 'For people who cannot see it. Name nobody who did not agree to it.',
      },
    },
    least: 1,
    most: 100,
  },
};
export const pieceKinds = Object.keys(kinds) as PieceKind[];
export const isPieceKind = (value: unknown): value is PieceKind =>
  typeof value === 'string' && Object.hasOwn(kinds, value);

export const kindOf = (id: PieceId) => id.slice(0, id.indexOf(':')) as PieceKind;
/** The last part of the address that visitors see. */
export const addressIn = (id: PieceId) => id.slice(id.indexOf(':') + 1);
export const isPieceId = (value: unknown): value is PieceId =>
  typeof value === 'string' && /^(article|album):(?=.{1,120}$)[a-z0-9]+(-[a-z0-9]+)*$/.test(value);
export const pathOf = (id: PieceId) => `${kinds[kindOf(id)].path}/${addressIn(id)}`;

const dayIn = (words: string) => new Date(`${words} UTC`).toISOString().slice(0, 10);
/** Those that came with the project, in their order. Each stays as it is until somebody publishes another version. */
type Own = [PieceId, { settings: Entry['values']; items: Entry[] }];
const own = new Map<PieceId, Own[1]>([
  ...articles.map((one): Own => [
    `article:${one.address}`,
    {
      settings: {
        title: one.title,
        category: one.category,
        date: one.date,
        author: one.author ?? '',
        excerpt: one.excerpt,
        picture: `news/${one.picture.file}`,
        alt: one.picture.alt,
        body: docOfParts(one.body),
        approvedBy: one.approval?.by ?? '',
        approvedOn: one.approval ? dayIn(one.approval.on) : '',
      },
      items: [],
    },
  ]),
  ...albums.map(({ address, title, year, place, summary, photos }): Own => [
    `album:${address}`,
    {
      settings: { title, year: String(year), place, summary },
      items: photos.map(([file, , , alt]) => ({
        id: `photo-${file}`,
        values: { picture: `gallery/${address}/${file}`, alt },
      })),
    },
  ]),
]);
export const ownPieces = (kind: PieceKind) => [...own.keys()].filter((id) => kindOf(id) === kind);
export const ownPiece = (id: PieceId) => own.get(id);
