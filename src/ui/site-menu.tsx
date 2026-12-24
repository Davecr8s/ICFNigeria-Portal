'use client';
import { useRef } from 'react';
import { Icon } from './icons';

export type MenuItem = { label: string; href: string };

const link =
  'rounded-control text-ink hover:text-indigo flex min-h-11 items-center px-3 font-semibold hover:underline underline-offset-4';

/** Opens without scripts. Scripts only add closing on Escape and after a choice. */
export function SiteMenu({ items }: { items: MenuItem[] }) {
  const menu = useRef<HTMLDetailsElement>(null);
  const close = () => menu.current?.removeAttribute('open');
  const links = items.map((item) => (
    <li key={item.href}>
      <a href={item.href} onClick={close} className={link}>
        {item.label}
      </a>
    </li>
  ));
  return (
    <nav aria-label="Main">
      <details
        ref={menu}
        className="group md:hidden"
        onKeyDown={(event) => {
          if (event.key !== 'Escape') return;
          close();
          menu.current?.querySelector('summary')?.focus();
        }}
      >
        <summary className="border-control rounded-control text-ink flex min-h-11 cursor-pointer list-none items-center gap-2 border px-3 font-semibold [&::-webkit-details-marker]:hidden">
          <Icon name="menu" className="size-5 group-open:hidden" />
          <Icon name="close" className="hidden size-5 group-open:block" />
          Menu
        </summary>
        <ul className="border-line px-gutter absolute inset-x-0 top-full z-10 border-y bg-white py-3">
          {links}
        </ul>
      </details>
      <ul className="hidden items-center gap-2 md:flex">{links}</ul>
    </nav>
  );
}
