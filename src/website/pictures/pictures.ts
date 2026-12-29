/** A picture that a page can show: one of the project's own, or one that the super admin added. */
export type Picture = {
  /** `leaders/ada-example` for one of our own, or the number of an added one. */
  id: string;
  /** Of the largest copy. */
  width: number;
  height: number;
  /** What it shows, for people who cannot see it. A page may say it in other words. */
  description: string;
  src: string;
  /** Other copies, as `srcset` has them. */
  avif?: string;
  webp?: string;
};

/** The address of the last and largest copy in a `srcset`. */
export const largestAvif = (copies: string) => copies.split(', ').at(-1)!.split(' ')[0]!;

const added = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
/** Whether this is the number of an added picture, and not the name of one of our own. */
export const isAdded = (id: string) => added.test(id);

export const copySizes = [400, 800, 1200, 1800] as const;
export type CopySize = (typeof copySizes)[number];
export const isCopySize = (size: number): size is CopySize =>
  (copySizes as readonly number[]).includes(size);

/** How wide the copy is that fits into a square of this size. */
const widthOf = (size: number, { width, height }: { width: number; height: number }) =>
  Math.round(width * Math.min(1, size / Math.max(width, height)));

export function addedPicture(row: {
  id: string;
  width: number;
  height: number;
  description: string;
}): Picture {
  const address = (size: number) => `/api/website-picture/${row.id}?size=${size}`;
  const largest = Math.max(row.width, row.height);
  const sizes = copySizes.filter((size, index) => index === 0 || copySizes[index - 1]! < largest);
  const last = sizes.at(-1)!;
  const width = widthOf(last, row);
  return {
    id: row.id,
    description: row.description,
    width,
    height: Math.max(1, Math.round((row.height * width) / row.width)),
    src: address(last),
    webp: sizes.map((size) => `${address(size)} ${widthOf(size, row)}w`).join(', '),
  };
}

/** The size of a logo on the page, so that wide and tall logos look equally large. */
export function logoSize({ width, height }: Pick<Picture, 'width' | 'height'>) {
  const [widest, highest, area] = [137, 59, 4200];
  const scale = Math.min(Math.sqrt(area / (width * height)), widest / width, highest / height);
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}
