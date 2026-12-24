'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useRef } from 'react';
import { Icon } from './icons';

type Item = { label: string; href: string };
type Props = { label: string; items: Item[]; current?: string };

function Items({ items, current, onChoose }: Omit<Props, 'label'> & { onChoose?: () => void }) {
  return (
    <ul className="grid gap-1">
      {items.map((item) => (
        <li key={item.href}>
          <Link
            href={item.href}
            onClick={onChoose}
            aria-current={item.href === current ? 'page' : undefined}
            className="rounded-control text-ink hover:bg-line aria-[current=page]:bg-ink flex min-h-11 items-center border-l-4 border-transparent px-3 font-medium aria-[current=page]:border-cyan aria-[current=page]:font-bold aria-[current=page]:text-white"
          >
            {item.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** A sidebar on wide screens and a menu on small ones. Works before scripts load. */
export function Navigation({ label, items, current: given }: Props) {
  const pathname = usePathname();
  const current = given ?? pathname;
  const menu = useRef<HTMLDetailsElement>(null);
  return (
    <nav aria-label={label}>
      <details ref={menu} className="border-control rounded-control border bg-white lg:hidden">
        <summary className="text-ink flex min-h-11 cursor-pointer list-none items-center gap-2 px-3 font-semibold [&::-webkit-details-marker]:hidden">
          <Icon name="menu" />
          {label}
        </summary>
        <div className="border-line border-t p-2">
          <Items
            items={items}
            current={current}
            onChoose={() => menu.current?.removeAttribute('open')}
          />
        </div>
      </details>
      <div className="hidden lg:block">
        <Items items={items} current={current} />
      </div>
    </nav>
  );
}
