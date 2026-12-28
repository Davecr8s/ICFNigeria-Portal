import { albums, picturesOf } from '../gallery/albums';
import { heroSlides } from '../hero/slides';
import { leaders } from '../leadership/leaders';
import { articles } from '../news/articles';
import { partners } from '../partners/partners';
import { products } from '../shop/products';
import type { Picture } from './pictures';

type Known = Pick<Picture, 'id' | 'width' | 'height' | 'description'>;
/** `path.avif` and `path.webp`. */
const single = (path: string, known: Known): Picture => ({
  ...known,
  src: `${path}.webp`,
  avif: `${path}.avif`,
});
/** `path-small.avif`, `path-large.avif` and `path-large.webp`. */
const pair = (path: string, known: Known): Picture => ({
  ...known,
  src: `${path}-large.webp`,
  avif: `${path}-small.avif 640w, ${path}-large.avif ${known.width}w`,
});

const closed = {
  JOIN_URL: undefined,
  EVENTS_URL: undefined,
  APPLICATIONS_MODE: 'closed',
  EVENTS_MODE: 'closed',
} as const;

/** The pictures that are part of the project, by the part of the website they were made for. */
export const ownPictures: { title: string; pictures: Picture[] }[] = [
  {
    title: 'Leaders',
    pictures: leaders
      .flatMap(({ people }) => people)
      .map(({ id, name }) =>
        single(`/images/leaders/${id}`, {
          id: `leaders/${id}`,
          width: 558,
          height: 558,
          description: `Portrait of ${name}`,
        }),
      ),
  },
  {
    title: 'Partners',
    pictures: partners.map(({ name, logo, width, height, alt }) => ({
      id: `partners/${logo.replace(/\.webp$/, '')}`,
      width,
      height,
      description: alt ?? name,
      src: `/images/partners/${logo}`,
    })),
  },
  {
    title: 'Homepage slides',
    pictures: heroSlides(closed).map(({ photo, alt }) => ({
      id: `hero/${photo}`,
      width: 1800,
      height: 1500,
      description: alt,
      src: `/hero/website/${photo}-1800.webp`,
      avif: [390, 720, 768, 1080, 1800]
        .map((width) => `/hero/${photo}-${width}.avif ${width}w`)
        .join(', '),
    })),
  },
  {
    title: 'Shop',
    pictures: products.map(({ id, picture: { width, height, alt } }) =>
      single(`/images/shop/${id}`, { id: `shop/${id}`, width, height, description: alt }),
    ),
  },
  {
    title: 'News & Articles',
    pictures: [...new Map(articles.map(({ picture }) => [picture.file, picture])).values()].map(
      ({ file, width, height, alt }) =>
        pair(`/images/news/${file}`, { id: `news/${file}`, width, height, description: alt }),
    ),
  },
  ...albums.map((album) => ({
    title: `Gallery: ${album.title}`,
    pictures: picturesOf(album).map(({ path, width, height, alt }) =>
      pair(path, {
        id: path.replace('/images/', ''),
        width,
        height,
        description: alt,
      }),
    ),
  })),
];

const byId = new Map(ownPictures.flatMap(({ pictures }) => pictures).map((one) => [one.id, one]));
export const ownPicture = (id: string) => byId.get(id);
