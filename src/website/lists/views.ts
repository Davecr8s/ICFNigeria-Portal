import { eventsLink } from '@/app/events/events-link';
import { joinLink } from '@/app/join/join-link';
import { mayShow } from '@/app/legal';
import type { Env } from '@/platform/config/env';
import { textsOf, type Doc } from '../pages/rich';
import { partnerApproval } from '../partners/partners';
import { logoSize, type Picture } from '../pictures/pictures';
import type { ShownAlbum } from '../gallery/albums';
import { dayOf } from '../news/paths';
import type { ShownArticle } from '../news/types';
import { isEmpty } from './fields';
import { addressIn, type PieceId } from './pieces';
import type { Entry, ListContent } from './registry';

/** Finds a picture by its number. It finds nothing for one that was erased. */
export type FindPicture = (id: string) => Picture | undefined;

/** Fields are checked by their kind before they get here. */
const text = ({ values }: Entry, key: string) => values[key] as string;
const doc = ({ values }: Entry, key: string) => values[key] as Doc;

export type ShownTopic = {
  id: string;
  title: string;
  questions: {
    id: string;
    question: string;
    answer: Doc;
    /** The answer without its formatting. */
    words: string[];
    link?: { label: string; href: string };
  }[];
};
export const topicsOf = ({ groups }: ListContent): ShownTopic[] =>
  groups
    .filter(({ items }) => items.length)
    .map((group) => ({
      id: group.id,
      title: group.values.title as string,
      questions: group.items.map((item) => ({
        id: item.id,
        question: text(item, 'question'),
        answer: doc(item, 'answer'),
        words: textsOf(doc(item, 'answer')),
        link: text(item, 'link')
          ? { label: text(item, 'linkLabel'), href: text(item, 'link') }
          : undefined,
      })),
    }));

export type ShownLeader = {
  id: string;
  name: string;
  credential: string;
  office: string;
  profile?: Doc;
  picture?: Picture;
};
export const leadersOf = (
  { groups }: ListContent,
  find: FindPicture,
): { id: string; heading: string; people: ShownLeader[] }[] =>
  groups
    .filter(({ items }) => items.length)
    .map((group) => ({
      id: group.id,
      heading: group.values.heading as string,
      people: group.items.map((item) => ({
        id: item.id,
        name: text(item, 'name'),
        credential: text(item, 'credential'),
        office: text(item, 'office'),
        profile: isEmpty(doc(item, 'profile')) ? undefined : doc(item, 'profile'),
        picture: find(text(item, 'picture')),
      })),
    }));

export type ShownPartner = {
  id: string;
  name: string;
  src: string;
  width: number;
  height: number;
  alt: string;
  website: string;
};
/** A partner of one year is not shown as a partner of the next. */
export const partnersOf = (
  { settings, groups }: ListContent,
  find: FindPicture,
  env: Pick<Env, 'APP_ENV'>,
  approval = partnerApproval,
): ShownPartner[] =>
  !mayShow(env, approval)
    ? []
    : groups
        .flatMap(({ items }) => items)
        .filter((item) => item.values.year === settings.year)
        .flatMap((item) => {
          const picture = find(text(item, 'picture'));
          if (!picture) return [];
          return {
            id: item.id,
            name: text(item, 'name'),
            alt: text(item, 'alt'),
            website: text(item, 'website'),
            src: picture.src,
            // Those of our own already have the size that somebody chose for each.
            ...(picture.id.startsWith('partners/')
              ? { width: picture.width, height: picture.height }
              : logoSize(picture)),
          };
        });

type Links = Pick<Env, 'JOIN_URL' | 'APPLICATIONS_MODE' | 'EVENTS_URL' | 'EVENTS_MODE'>;
export type ShownSlide = {
  id: string;
  /** Two lines on a wide screen. */
  heading: [string, string];
  copy: string;
  link: { label: string; href: string };
  picture?: Picture;
  alt: string;
};
export const slidesOf = ({ groups }: ListContent, find: FindPicture, env: Links): ShownSlide[] => {
  // An address that ICF Nigeria set for joining or events goes first.
  const own: Record<string, string | undefined> = {
    '/join': joinLink(env),
    '/events': eventsLink(env),
  };
  return groups
    .flatMap(({ items }) => items)
    .map((item) => ({
      id: item.id,
      heading: [text(item, 'heading1'), text(item, 'heading2')],
      copy: text(item, 'copy'),
      link: { label: text(item, 'linkLabel'), href: own[text(item, 'link')] ?? text(item, 'link') },
      picture: find(text(item, 'picture')),
      alt: text(item, 'alt'),
    }));
};

export type ShownProduct = {
  id: string;
  title: string;
  category: string;
  priceMinor: bigint;
  earlierMinor?: bigint;
  summary: string;
  text: Doc;
  picture?: Picture;
  alt: string;
};
/** A draft may still have no price. It counts as nothing here, and cannot be published. */
export const productsOf = ({ groups }: ListContent, find: FindPicture): ShownProduct[] =>
  groups
    .flatMap(({ items }) => items)
    .map((item) => ({
      id: item.id,
      title: text(item, 'title'),
      category: text(item, 'category'),
      priceMinor: BigInt(text(item, 'price') || 0),
      earlierMinor: text(item, 'earlier') ? BigInt(text(item, 'earlier')) : undefined,
      summary: text(item, 'summary'),
      text: doc(item, 'text'),
      picture: find(text(item, 'picture')),
      alt: text(item, 'alt'),
    }));

export function articleOf(id: PieceId, content: ListContent, find: FindPicture): ShownArticle {
  const own = { id, values: content.settings };
  const [by, on] = [text(own, 'approvedBy'), text(own, 'approvedOn')];
  return {
    address: addressIn(id),
    title: text(own, 'title'),
    category: text(own, 'category'),
    date: text(own, 'date'),
    author: text(own, 'author') || undefined,
    excerpt: text(own, 'excerpt'),
    picture: find(text(own, 'picture')),
    alt: text(own, 'alt'),
    body: doc(own, 'body'),
    approval: by && on ? { by, on: dayOf({ date: on }), version: '1' } : null,
  };
}

export function albumOf(id: PieceId, content: ListContent, find: FindPicture): ShownAlbum {
  const own = { id, values: content.settings };
  return {
    address: addressIn(id),
    title: text(own, 'title'),
    year: Number(text(own, 'year')),
    place: text(own, 'place'),
    summary: text(own, 'summary'),
    pictures: content.groups
      .flatMap(({ items }) => items)
      .flatMap((item) => {
        const picture = find(text(item, 'picture'));
        return picture ? { ...picture, description: text(item, 'alt') } : [];
      }),
  };
}
