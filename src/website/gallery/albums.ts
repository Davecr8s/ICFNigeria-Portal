import type { Picture } from '../pictures/pictures';

type Photo = [file: string, width: number, height: number, alt: string];

export type Album = {
  /** The last part of its address, and its folder in `public/images/gallery`. */
  address: string;
  title: string;
  year: number;
  place: string;
  summary: string;
  photos: Photo[];
};

/**
 * Photographs of real events, from the two collections on icfnigeria.org. The product lead reported on 28 December 2026
 * that they may be used and that the people in them agree. Pictures of school classes were left out: children need the
 * agreement of their guardians. Descriptions name nobody. Never add a generated picture here. New albums are made in the
 * dashboard, where these can be changed too.
 */
export const albums: Album[] = [
  {
    address: 'icw-2026',
    title: 'ICW 2026 Conference: From Authority to Influence',
    year: 2026,
    place: 'The Civic Centre',
    summary:
      'Speakers, conversations and awards at the conference of International Coaching Week 2026.',
    photos: [
      ['01', 1280, 885, 'Eleven people in a row on the stage of the conference'],
      ['02', 1280, 854, 'A speaker in red glasses making a point with both hands'],
      ['03', 1280, 854, 'Two hosts with microphones talking on stage'],
      ['04', 1280, 854, 'A speaker at the lectern of the Civic Centre'],
      ['05', 900, 1350, 'A speaker standing at the lectern with a microphone'],
      ['06', 1280, 639, 'Three people in armchairs on the stage of the conference'],
      ['07', 1280, 854, 'A trainer beside a screen, with people listening at tables'],
      ['08', 1280, 854, 'A speaker in blue explaining something with a raised hand'],
      ['09', 1280, 854, 'Two people in conversation on stage behind blue and white flowers'],
      ['10', 1280, 854, 'A guest asking a question from the audience'],
      ['11', 1280, 854, 'A guest in a jacket speaking into a microphone in the hall'],
      ['12', 1280, 854, 'Two guests smiling at a table with flowers'],
      ['13', 1280, 854, 'Guests in the audience raising their hands'],
      ['14', 1280, 854, 'Guests around a blue table in a full hall'],
      ['15', 1280, 854, 'The full hall, seen from the back, during a speech'],
      ['16', 1280, 854, 'Rows of guests following a session'],
      ['17', 1280, 854, 'Four people at a table with laptops'],
      ['18', 1280, 854, 'A man in a bow tie answering reporters with microphones'],
      ['19', 1280, 854, 'Five people in front of the wall of International Coaching Week'],
      ['20', 1280, 854, 'Four people smiling with their arms around each other'],
      ['21', 1280, 854, 'Eight people on stage with awards of glass'],
      ['22', 1280, 854, 'A guest receiving an award of glass on stage'],
      ['23', 1280, 854, 'Awards of glass standing on a table'],
      ['24', 1280, 854, 'Two people showing Impact Magazine beside a shelf of copies'],
    ],
  },
  {
    address: 'icw-2025',
    title: 'International Coaching Week 2025 & ICFN@10',
    year: 2025,
    place: 'Alliance Française, Ikoyi, and the gala night',
    summary:
      'The Impact Conference and the gala night with which the chapter marked its tenth anniversary.',
    photos: [
      ['01', 1280, 854, 'A man on stage pointing to the title of the Impact Conference'],
      ['02', 1280, 854, 'A speaker at a wooden lectern beside a screen'],
      ['03', 1280, 854, 'A speaker with a microphone between white flowers'],
      ['04', 900, 1350, 'A guest standing with a raised finger while asking a question'],
      ['05', 1280, 854, 'A speaker in white answering a question on stage'],
      ['06', 1280, 854, 'A speaker in a green and red dress holding a microphone'],
      ['07', 1280, 854, 'A speaker in a dark suit explaining something with his hands'],
      ['08', 900, 1350, 'A speaker in an armchair with a microphone'],
      ['09', 1280, 854, 'Two guests in red seats following the programme'],
      ['10', 1280, 854, 'Two guests laughing in the audience'],
      ['11', 1280, 854, 'A guest applauding in the hall'],
      ['12', 1280, 854, 'Guests on their feet applauding'],
      ['13', 1280, 854, 'Guests signing in at a table with yellow flowers'],
      ['14', 1280, 854, 'Two guests laughing together in front of a wall of photographs'],
      ['15', 1280, 854, 'Five people in front of a wall of photographs from earlier years'],
      ['16', 1280, 854, 'Nine people smiling in front of a wall of photographs'],
      ['17', 1280, 854, 'Five people standing together outdoors with badges'],
      ['18', 1280, 854, 'A group taking a picture of themselves in front of the conference wall'],
      ['19', 1280, 960, 'People in festive dress cutting the anniversary cake together'],
      ['20', 1280, 960, 'Four people in festive dress at the gala night'],
      ['21', 1280, 960, 'Four people smiling closely together at the gala night'],
      ['22', 1280, 960, 'Three people in colourful dress at the gala night'],
      ['23', 900, 1200, 'Three people in long patterned dresses at the gala night'],
      ['24', 1280, 960, 'Five people standing on a lawn in front of a yellow building'],
    ],
  },
];

export { albumPath, galleryPath } from './paths';

/** An album as pages show it. The first photograph is its cover. */
export type ShownAlbum = Omit<Album, 'photos'> & { pictures: Picture[] };
export const yearsOf = (all: Pick<Album, 'year'>[]) =>
  [...new Set(all.map(({ year }) => year))].sort((one, other) => other - one);

/** The files of each photograph. */
export const picturesOf = ({ address, photos }: Album) =>
  photos.map(([file, width, height, alt]) => ({
    path: `/images/gallery/${address}/${file}`,
    width,
    height,
    alt,
  }));
