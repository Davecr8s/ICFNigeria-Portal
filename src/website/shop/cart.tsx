'use client';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Button, buttonClass } from '@/ui/button';
import { SelectField } from '@/ui/field';
import { PageState } from '@/ui/page-state';
import type { ShownProduct } from '../lists/views';
import { ShownPicture } from '../pictures/shown-picture';
import {
  cartPath,
  countOf,
  mostOfOne,
  priceOf,
  productPath,
  readCart,
  shopPath,
  totalOf,
  type Cart,
} from './products';

const key = 'icf-nigeria-shop-cart';
const changed = 'website:cart';

/** The browser may refuse to keep anything. The cart then stays empty, and nothing breaks. */
function kept(): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}
function keep(cart: Cart): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(cart));
    window.dispatchEvent(new Event(changed));
    return true;
  } catch {
    return false;
  }
}
function follow(tell: () => void) {
  window.addEventListener(changed, tell);
  // Another tab.
  window.addEventListener('storage', tell);
  return () => {
    window.removeEventListener(changed, tell);
    window.removeEventListener('storage', tell);
  };
}
const waiting = 'waiting';
/** Undefined until the browser was asked, because the server cannot know. */
function useCart(known: readonly string[]): Cart | undefined {
  const text = useSyncExternalStore(follow, kept, () => waiting);
  return text === waiting ? undefined : readCart(text, known);
}

/** `known` are the numbers of the products on sale. */
export function CartLink({ known }: { known: readonly string[] }) {
  const cart = useCart(known);
  const count = cart ? countOf(cart) : 0;
  return (
    <a href={cartPath} className={buttonClass('secondary')}>
      View cart{count > 0 && ` (${count})`}
    </a>
  );
}

export function AddToCart({
  id,
  title,
  known,
}: {
  id: string;
  title: string;
  known: readonly string[];
}) {
  const [said, setSaid] = useState<'added' | 'full' | 'refused'>();
  useEffect(() => {
    if (!said) return;
    const timer = setTimeout(() => setSaid(undefined), 6000);
    return () => clearTimeout(timer);
  }, [said]);
  function add() {
    const cart = readCart(kept(), known);
    const count = cart[id] ?? 0;
    if (count >= mostOfOne) return setSaid('full');
    setSaid(keep({ ...cart, [id]: count + 1 }) ? 'added' : 'refused');
  }
  return (
    <div className="website-needs-scripts">
      <Button onClick={add}>
        Add to cart<span className="sr-only">: {title}</span>
      </Button>
      <p role="status" className="text-ink mt-2 font-semibold empty:sr-only">
        {said === 'added' && (
          <>
            Added.{' '}
            <a
              href={cartPath}
              className="text-indigo hover:text-indigo-dark underline underline-offset-4"
            >
              See your cart
            </a>
          </>
        )}
        {said === 'full' && `Your cart already holds ${mostOfOne} of these.`}
        {said === 'refused' && 'Your browser does not allow a cart to be kept.'}
      </p>
    </div>
  );
}

/** The cart, up to the point where paying would begin. There it says plainly that nothing can be bought yet. */
export function CartContent({ products }: { products: ShownProduct[] }) {
  const cart = useCart(products.map(({ id }) => id));
  if (!cart) return <p role="status">Opening your cart…</p>;
  const lines = products.filter(({ id }) => cart[id]);
  const change = (id: string, count: number) => {
    const next = { ...cart };
    if (count) next[id] = count;
    else delete next[id];
    keep(next);
  };
  if (lines.length === 0)
    return (
      <PageState
        kind="empty"
        title="Your cart is empty"
        action={
          <a href={shopPath} className={buttonClass()}>
            Go to the shop
          </a>
        }
      />
    );
  return (
    <div className="grid gap-10 lg:grid-cols-[7fr_5fr] lg:items-start lg:gap-16">
      <ul className="divide-line border-line divide-y border-y">
        {lines.map((product) => {
          const count = cart[product.id]!;
          return (
            <li key={product.id} className="grid grid-cols-[5rem_1fr] gap-5 py-6 sm:gap-8">
              {product.picture ? (
                <ShownPicture picture={product.picture} alt="" sizes="80px" />
              ) : (
                <span />
              )}
              <div className="grid content-start gap-3">
                <h2 className="text-heading">
                  <a
                    href={productPath(product)}
                    className="hover:text-indigo underline-offset-4 hover:underline"
                  >
                    {product.title}
                  </a>
                </h2>
                <p>{priceOf(product.priceMinor)} each</p>
                <div className="flex flex-wrap items-end gap-4">
                  <div className="w-24">
                    <SelectField
                      label="Quantity"
                      aria-label={`Quantity of ${product.title}`}
                      value={count}
                      onChange={(event) => change(product.id, Number(event.target.value))}
                    >
                      {Array.from({ length: mostOfOne }, (_, index) => (
                        <option key={index} value={index + 1}>
                          {index + 1}
                        </option>
                      ))}
                    </SelectField>
                  </div>
                  <Button variant="quiet" onClick={() => change(product.id, 0)}>
                    Remove<span className="sr-only"> {product.title}</span>
                  </Button>
                </div>
                <p className="text-ink font-bold">{priceOf(product.priceMinor * BigInt(count))}</p>
              </div>
            </li>
          );
        })}
      </ul>
      <section aria-labelledby="payment" className="grid gap-5">
        <p className="border-ink flex items-baseline justify-between gap-4 border-t-4 pt-4">
          <span className="text-heading">Total</span>
          <span role="status" className="text-ink text-2xl font-bold">
            {priceOf(totalOf(cart, products))}
          </span>
        </p>
        <h2 id="payment" className="text-title">
          Payment
        </h2>
        <PageState
          kind="notOpen"
          title="Not available to buy here yet"
          action={
            <a href="/contact" className={buttonClass()}>
              Contact Us
            </a>
          }
        >
          Online payment for the shop is not open. Nothing has been ordered or charged. Write to us
          if you would like a copy. Your cart stays in this browser.
        </PageState>
      </section>
    </div>
  );
}
