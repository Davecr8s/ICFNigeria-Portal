import type { Env } from '@/platform/config/env';
import { publishedArticles } from '../news/articles';
import {
  addedPictures,
  isPreview,
  publishedContent,
  publishedPieces,
  type StoredPieces,
} from '../pages/published';
import { ownPicture } from '../pictures/own';
import { picturesInList, type ListContent, type ListedId, type ListId } from './registry';
import type { PieceKind } from './pieces';
import {
  albumOf,
  articleOf,
  leadersOf,
  partnersOf,
  productsOf,
  slidesOf,
  topicsOf,
  type FindPicture,
} from './views';

/** Our own pictures, and the added ones that this list shows. */
async function finderFor(all: { id: ListedId; content: ListContent }[]): Promise<FindPicture> {
  const added = await addedPictures(
    all.flatMap(({ id, content }) => picturesInList(id, content).map(([, picture]) => picture)),
  );
  return (picture) => added.get(picture) ?? ownPicture(picture);
}

async function read(id: ListId) {
  const content = await publishedContent(id);
  return [content, await finderFor([{ id, content }])] as const;
}

// What visitors see of each list: the last published version, or the first one from the project.
export const publishedQuestions = async () => topicsOf(await publishedContent('questions'));
export const publishedLeaders = async () => leadersOf(...(await read('leaders')));
export const publishedPartners = async (env: Pick<Env, 'APP_ENV'>) =>
  partnersOf(...(await read('partners')), env);
export const publishedSlides = async (env: Parameters<typeof slidesOf>[2]) =>
  slidesOf(...(await read('slides')), env);
export const publishedProducts = async () => productsOf(...(await read('products')));

async function readPieces(kind: PieceKind, said?: StoredPieces) {
  const all = await publishedPieces(kind, said);
  return [all, await finderFor(all)] as const;
}
/** Newest first. The live website leaves out what ICF Nigeria has not approved, but the preview shows it. */
export async function publishedNews(env: Pick<Env, 'APP_ENV'>, said?: StoredPieces) {
  const [all, find] = await readPieces('article', said);
  return publishedArticles(
    isPreview() ? { APP_ENV: 'development' } : env,
    all.map(({ id, content }) => articleOf(id, content, find)),
  );
}
/** The newest year first. */
export async function publishedAlbums(said?: StoredPieces) {
  const [all, find] = await readPieces('album', said);
  return all
    .map(({ id, content }) => albumOf(id, content, find))
    .sort((one, other) => other.year - one.year);
}
