import { publishedProducts } from '@/website/lists/published';
import { PageBody, PublicPageHero } from '@/website/page-hero';
import { CartContent } from '@/website/shop/cart';
import { shopPath } from '@/website/shop/products';

export const metadata = { title: 'Your cart' };

export default async function Page() {
  const products = await publishedProducts();
  return (
    <>
      <PublicPageHero
        title="Your cart"
        photo="development"
        crumbs={[{ label: 'Shop', href: shopPath }]}
      />
      <PageBody>
        <noscript>
          <p>The cart is kept in your browser and needs scripts to be switched on.</p>
        </noscript>
        <div className="website-needs-scripts">
          <CartContent products={products} />
        </div>
      </PageBody>
    </>
  );
}
