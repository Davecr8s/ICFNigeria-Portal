import { priceOf } from './products';

export function Price({ product }: { product: { priceMinor: bigint; earlierMinor?: bigint } }) {
  return (
    <p className="flex flex-wrap items-baseline gap-x-3">
      <span className="text-ink text-xl font-bold">
        <span className="sr-only">Price: </span>
        {priceOf(product.priceMinor)}
      </span>
      {product.earlierMinor && (
        <s className="text-muted">
          <span className="sr-only">Earlier price: </span>
          {priceOf(product.earlierMinor)}
        </s>
      )}
    </p>
  );
}
