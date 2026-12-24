'use client';
import Link from 'next/link';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Icon } from './icons';

/** Give it a `key` per item, so that opening another item moves focus to its heading. */
export function DetailPane({
  title,
  closeHref,
  children,
}: {
  title: string;
  closeHref: string;
  children: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const id = useId();
  useEffect(() => heading.current?.focus(), []);
  return (
    <section
      aria-labelledby={id}
      className="border-line rounded-panel grid content-start gap-4 self-start border bg-white p-5 md:p-6"
    >
      <Link
        href={closeHref}
        className="text-indigo inline-flex min-h-11 items-center gap-1 justify-self-start font-semibold underline underline-offset-4"
      >
        <Icon name="left" />
        Back to the list
      </Link>
      <h2 ref={heading} id={id} tabIndex={-1} className="text-heading">
        {title}
      </h2>
      {children}
    </section>
  );
}
