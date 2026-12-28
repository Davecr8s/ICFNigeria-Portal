/**
 * The first catalogue: the dashboard changes it. Prices were confirmed by the product lead on 28 December 2026. Nothing can be bought here: the cart is
 * a list in the visitor's own browser, and no order or payment exists. Publications are not membership dues.
 */
export type Product = {
  /** The last part of its address, and the name of its picture. */
  id: string;
  title: string;
  category: 'Magazine' | 'Book';
  /** In kobo. */
  priceMinor: bigint;
  /** Before the reduction, in kobo. */
  earlierMinor: bigint;
  summary: string;
  text: string[];
  picture: { width: number; height: number; alt: string };
};

export const products: Product[] = [
  {
    id: 'impact-magazine-2026',
    title: 'Impact Magazine 2026',
    category: 'Magazine',
    priceMinor: 415_000n,
    earlierMinor: 500_000n,
    summary: 'The magazine of ICF Nigeria for International Coaching Week 2026.',
    text: [
      'Impact is the yearly magazine of ICF Nigeria, published for International Coaching Week. The issue of May 2026 carries the theme of that year’s conference, “From Authority to Influence”.',
    ],
    picture: {
      width: 800,
      height: 1131,
      alt: 'Cover of Impact Magazine, May 2026, with a golden chess queen',
    },
  },
  {
    id: 'impact-magazine-2025',
    title: 'Impact Magazine 2025',
    category: 'Magazine',
    priceMinor: 415_000n,
    earlierMinor: 500_000n,
    summary: 'The magazine of ICF Nigeria for the tenth anniversary of the chapter.',
    text: [
      'Impact is the yearly magazine of ICF Nigeria, published for International Coaching Week. The issue of May 2025 marks ten years of the chapter.',
    ],
    picture: {
      width: 800,
      height: 1131,
      alt: 'Cover of Impact Magazine, May 2025, with a tree in blossom',
    },
  },
  {
    id: 'the-world-of-coaching',
    title: 'The World of Coaching: An African Experience',
    category: 'Book',
    priceMinor: 996_000n,
    earlierMinor: 1_200_000n,
    summary: 'Coaching in Africa, where traditional values meet modern practice.',
    text: [
      'This book explores how coaching is practised in Africa, and how traditional African values and modern techniques enrich each other. It is written for coaches, for leaders and for anyone interested in personal growth.',
    ],
    picture: {
      width: 434,
      height: 742,
      alt: 'The book The World of Coaching, with a map of Africa made of photographs on its cover',
    },
  },
];

export const shopPath = '/shop';
export const cartPath = '/shop/cart';
export const productPath = ({ id }: Pick<Product, 'id'>) => `${shopPath}/${id}`;
export const mostOfOne = 20;

const naira = new Intl.NumberFormat('en-NG', { maximumFractionDigits: 0 });
/** Whole naira, as every price here. */
export const priceOf = (minor: bigint) => `₦${naira.format(minor / 100n)}`;

export type Cart = Record<string, number>;

/**
 * Reads what the browser kept. Anything that is not a product on sale, by its number in `known`, or not a sensible
 * number, is left out.
 */
export function readCart(kept: string | null, known: readonly string[]): Cart {
  let value: unknown;
  try {
    value = JSON.parse(kept ?? '{}');
  } catch {
    return {};
  }
  if (typeof value !== 'object' || value === null) return {};
  const cart: Cart = {};
  for (const id of known) {
    const count: unknown = Object.hasOwn(value, id) ? (value as Cart)[id] : undefined;
    if (Number.isInteger(count) && Number(count) > 0) cart[id] = Math.min(Number(count), mostOfOne);
  }
  return cart;
}

export const countOf = (cart: Cart) => Object.values(cart).reduce((sum, count) => sum + count, 0);
export const totalOf = (cart: Cart, products: readonly Pick<Product, 'id' | 'priceMinor'>[]) =>
  products.reduce((sum, { id, priceMinor }) => sum + priceMinor * BigInt(cart[id] ?? 0), 0n);
