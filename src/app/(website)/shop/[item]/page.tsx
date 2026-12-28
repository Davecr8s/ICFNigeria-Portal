import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { publishedProducts } from '@/website/lists/published';
import { PageBody, PublicPageHero } from '@/website/page-hero';
import { RichText } from '@/website/pages/rich-text';
import { ShownPicture } from '@/website/pictures/shown-picture';
import { AddToCart, CartLink } from '@/website/shop/cart';
import { Price } from '@/website/shop/price';
import { shopPath } from '@/website/shop/products';

type Props = { params: Promise<{ item: string }> };
const find = async ({ params }: Props) => {
  const { item } = await params;
  return (await publishedProducts()).find(({ id }) => id === item);
};

export async function generateMetadata(props: Props): Promise<Metadata> {
  const product = await find(props);
  return product ? { title: product.title, description: product.summary } : {};
}

export default async function Page(props: Props) {
  const product = await find(props);
  if (!product) notFound();
  const known = (await publishedProducts()).map(({ id }) => id);
  return (
    <>
      <PublicPageHero
        title={product.title}
        photo="development"
        crumbs={[{ label: 'Shop', href: shopPath }]}
      />
      <PageBody>
        <div className="grid gap-10 md:grid-cols-2 md:gap-16 lg:gap-24">
          <div className="website-portal grid place-items-center p-8 md:p-14">
            {product.picture && (
              <ShownPicture
                picture={product.picture}
                alt={product.alt}
                sizes="(min-width: 768px) 420px, 80vw"
                className="website-shop-cover"
              />
            )}
          </div>
          <div className="grid content-start gap-5">
            <p className="text-muted">{product.category}</p>
            <RichText
              doc={product.text}
              className="max-w-prose text-lg leading-relaxed text-pretty"
            />
            <Price product={product} />
            <div className="flex flex-wrap items-start gap-4">
              <AddToCart id={product.id} title={product.title} known={known} />
              <div className="website-needs-scripts">
                <CartLink known={known} />
              </div>
            </div>
            <p className="border-line border-t pt-5">
              You can fill a cart, but online payment is not open yet. To ask for a copy,{' '}
              <a
                href="/contact"
                className="text-indigo hover:text-indigo-dark font-semibold underline underline-offset-4"
              >
                contact us
              </a>
              .
            </p>
          </div>
        </div>
      </PageBody>
    </>
  );
}
