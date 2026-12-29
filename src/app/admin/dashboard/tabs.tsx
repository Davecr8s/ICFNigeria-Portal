'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useRef } from 'react';
import { Icon } from '@/ui/icons';

type Item = { label: string; href: string };

/** What the dashboard itself holds. A part gets its place here when it is built. */
const own: Item[] = [
  { label: 'Overview', href: '/admin/dashboard' },
  { label: 'Pages', href: '/admin/dashboard/pages' },
  { label: 'Content', href: '/admin/dashboard/content' },
  { label: 'Pictures', href: '/admin/dashboard/pictures' },
  { label: 'Members', href: '/admin/dashboard/members' },
  { label: 'Applications', href: '/admin/dashboard/applications' },
  { label: 'Enquiries', href: '/admin/dashboard/enquiries' },
  { label: 'Page views', href: '/admin/dashboard/page-views' },
  { label: 'Change history', href: '/admin/dashboard/history' },
];

function List({ items, onChoose }: { items: Item[]; onChoose?: () => void }) {
  const pathname = usePathname();
  return (
    <ul className="grid gap-1">
      {items.map(({ label, href }) => (
        <li key={href}>
          <Link
            href={href}
            onClick={onChoose}
            aria-current={href === pathname ? 'page' : undefined}
            className="rounded-control text-ink hover:bg-line aria-[current=page]:border-cyan aria-[current=page]:bg-ink flex min-h-11 items-center border-l-4 border-transparent px-3 font-medium aria-[current=page]:font-bold aria-[current=page]:text-white"
          >
            {label}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function Groups({ tools, onChoose }: { tools: Item[]; onChoose?: () => void }) {
  return (
    <>
      <List items={own} onChoose={onChoose} />
      {tools.length > 0 && (
        <>
          <p className="text-muted border-line mt-4 border-t px-3 pt-4 pb-1 text-sm font-semibold">
            Portal tools
          </p>
          <List items={tools} onChoose={onChoose} />
        </>
      )}
    </>
  );
}

/** Tabs on the left, or one button above the page where the screen is small. Works before scripts load. */
export function DashboardTabs({ tools }: { tools: Item[] }) {
  const menu = useRef<HTMLDetailsElement>(null);
  return (
    <nav aria-label="Dashboard">
      <details ref={menu} className="border-control rounded-control border bg-white lg:hidden">
        <summary className="text-ink flex min-h-11 cursor-pointer list-none items-center gap-2 px-3 font-semibold [&::-webkit-details-marker]:hidden">
          <Icon name="menu" />
          Dashboard menu
        </summary>
        <div className="border-line border-t p-2">
          <Groups tools={tools} onChoose={() => menu.current?.removeAttribute('open')} />
        </div>
      </details>
      <div className="hidden lg:block">
        <Groups tools={tools} />
      </div>
    </nav>
  );
}
