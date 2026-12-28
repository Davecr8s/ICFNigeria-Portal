import type { Env } from '@/platform/config/env';
import { addedPictures, publishedContent } from '../pages/published';
import { ownPicture } from '../pictures/own';
import { picturesInList, type ListContent, type ListId } from './registry';
import { leadersOf, partnersOf, productsOf, slidesOf, topicsOf, type FindPicture } from './views';

/** Our own pictures, and the added ones that this list shows. */
async function finderFor(id: ListId, content: ListContent): Promise<FindPicture> {
  const added = await addedPictures(picturesInList(id, content).map(([, picture]) => picture));
  return (picture) => added.get(picture) ?? ownPicture(picture);
}

async function read(id: ListId) {
  const content = await publishedContent(id);
  return [content, await finderFor(id, content)] as const;
}

// What visitors see of each list: the last published version, or the first one from the project.
export const publishedQuestions = async () => topicsOf(await publishedContent('questions'));
export const publishedLeaders = async () => leadersOf(...(await read('leaders')));
export const publishedPartners = async (env: Pick<Env, 'APP_ENV'>) =>
  partnersOf(...(await read('partners')), env);
export const publishedSlides = async (env: Parameters<typeof slidesOf>[2]) =>
  slidesOf(...(await read('slides')), env);
export const publishedProducts = async () => productsOf(...(await read('products')));
