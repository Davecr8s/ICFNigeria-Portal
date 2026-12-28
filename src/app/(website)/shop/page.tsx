import { PageBody, PublicPageHero } from '@/website/page-hero';
import { publishedWords } from '@/website/pages/published';
import { OnePicture } from '@/website/picture';
import { AddToCart, CartLink } from '@/website/shop/cart';
import { Price } from '@/website/shop/price';
import { productPath, products } from '@/website/shop/products';

export const metadata = {
  title: 'Shop',
  description: 'Impact Magazine and books on coaching from ICF Nigeria.',
};

export default async function Page() {
  const words = await publishedWords('shop');
  return (
    <>
      <PublicPageHero title="Shop" photo="development" />
      <PageBody>
        <div className="flex flex-wrap items-center justify-between gap-x-10 gap-y-5">
          <p className="text-ink max-w-2xl text-xl leading-relaxed text-pretty">
            {words.introduction}
          </p>
          <div className="website-needs-scripts">
            <CartLink />
          </div>
        </div>
        <ul className="mt-10 grid gap-x-10 gap-y-14 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((product) => (
            <li key={product.id} className="grid content-start gap-4">
              <div className="website-portal grid aspect-[4/5] place-items-center p-8">
                <OnePicture
                  path={`/images/shop/${product.id}`}
                  {...product.picture}
                  className="website-shop-cover"
                />
              </div>
              <div className="grid gap-2">
                <p className="text-muted">{product.category}</p>
                <h2 className="font-display text-2xl leading-tight font-bold text-pretty">
                  <a
                    href={productPath(product)}
                    className="hover:text-indigo underline-offset-4 hover:underline"
                  >
                    {product.title}
                  </a>
                </h2>
                <p className="text-pretty">{product.summary}</p>
                <Price product={product} />
              </div>
              <AddToCart id={product.id} title={product.title} />
            </li>
          ))}
        </ul>
        <p className="border-line mt-14 max-w-prose border-t pt-6">
          Online payment for the shop is not open yet. The shop is separate from membership: nothing
          here pays your dues.
        </p>
      </PageBody>
    </>
  );
}
