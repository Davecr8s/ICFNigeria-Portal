'use client';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, type FocusEvent, type KeyboardEvent, type ReactNode } from 'react';
import { Icon } from '@/ui/icons';
import type { MenuEntry, MenuLink } from './menu';

/** The page itself, or one below it. A place on the homepage is never "here". */
const isHere = (href: string, pathname: string) =>
  href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);

/** A link that knows whether it leads to this page. */
export function PageLink({
  href,
  className,
  children,
}: {
  href: string;
  className: string;
  children: ReactNode;
}) {
  const here = isHere(href, usePathname());
  return (
    <a href={href} aria-current={here ? 'page' : undefined} className={className}>
      {children}
    </a>
  );
}

function Chevron({ className }: { className: string }) {
  return <Icon name="right" className={`size-4 rotate-90 transition-transform ${className}`} />;
}

const summary = 'flex cursor-pointer list-none items-center [&::-webkit-details-marker]:hidden';
const top =
  'hover:text-indigo border-y-3 border-transparent px-2.5 font-semibold whitespace-nowrap text-ink transition-colors xl:px-3.5';
const topHere = 'aria-[current=page]:border-b-indigo aria-[current=page]:text-indigo';
const row =
  'text-ink hover:bg-paper hover:text-indigo flex min-h-11 items-center border-l-3 border-transparent py-2 pr-4 pl-3.25 font-medium aria-[current=page]:border-indigo aria-[current=page]:text-indigo aria-[current=page]:font-semibold';

/**
 * The main menu. It is made of `details`, so it opens by mouse, touch and keyboard before scripts load. Scripts add
 * closing: with Escape, by a press elsewhere, after a choice and when the keyboard moves on. A menu that was opened that
 * early stays open, which is why React must not compare the attribute.
 */
export function MainNavigation({
  entries,
  phoneOnly,
  tight,
}: {
  entries: MenuEntry[];
  /** What the bar above has no room for on a small screen. */
  phoneOnly: ReactNode;
  /** Leaves the word "Menu" to screen readers where a narrow phone has no room for it. */
  tight: boolean;
}) {
  const pathname = usePathname();
  const nav = useRef<HTMLElement>(null);
  const openOnes = () => [...(nav.current?.querySelectorAll('details[open]') ?? [])];
  const closeAll = () => openOnes().forEach((menu) => menu.removeAttribute('open'));

  useEffect(() => {
    const pressed = (event: PointerEvent) => {
      for (const menu of nav.current?.querySelectorAll('details[open]') ?? [])
        if (!menu.contains(event.target as Node)) menu.removeAttribute('open');
    };
    document.addEventListener('pointerdown', pressed);
    return () => document.removeEventListener('pointerdown', pressed);
  }, []);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') return;
    // The innermost one first: a group in the phone menu, then the menu.
    const menu = openOnes().at(-1);
    if (!menu) return;
    menu.removeAttribute('open');
    menu.querySelector('summary')?.focus();
  };
  const onBlur = ({ relatedTarget }: FocusEvent) => {
    if (relatedTarget && !nav.current?.contains(relatedTarget)) closeAll();
  };
  // A page that has its own place in the menu does not mark the group that also names it.
  const own = new Set(entries.flatMap((entry) => ('href' in entry ? [entry.href] : [])));
  const holdsHere = (items: MenuLink[]) =>
    items.some(({ href }) => !own.has(href) && isHere(href, pathname));
  const links = (items: MenuLink[], className: string) =>
    items.map(({ label, href }) => (
      <li key={label} onClick={closeAll}>
        <PageLink href={href} className={className}>
          {label}
        </PageLink>
      </li>
    ));

  return (
    <nav ref={nav} aria-label="Main" onKeyDown={onKeyDown} onBlur={onBlur}>
      <details suppressHydrationWarning className="group/menu lg:hidden">
        <summary
          className={`${summary} border-control rounded-control text-ink min-h-11 gap-2 border px-3 font-semibold`}
        >
          <Icon name="menu" className="size-5 group-open/menu:hidden" />
          <Icon name="close" className="hidden size-5 group-open/menu:block" />
          <span className={tight ? 'max-[24.5rem]:sr-only' : ''}>Menu</span>
        </summary>
        <div className="website-drop website-drawer border-line absolute inset-x-0 top-full overflow-y-auto overscroll-contain border-y bg-white shadow-lg">
          <ul className="divide-line px-gutter mx-auto max-w-7xl divide-y py-2">
            {entries.map((entry) =>
              'href' in entry ? (
                links([entry], `${row} -mx-4 font-semibold`)
              ) : (
                <li key={entry.label}>
                  <details
                    suppressHydrationWarning
                    name="website-phone-group"
                    className="group/part"
                  >
                    <summary
                      className={`${summary} text-ink min-h-11 justify-between py-2 font-semibold`}
                    >
                      {entry.label}
                      <Chevron className="group-open/part:-rotate-90" />
                    </summary>
                    <ul className="pb-2">{links(entry.items, row)}</ul>
                  </details>
                </li>
              ),
            )}
          </ul>
          <div className="px-gutter bg-paper border-line border-t py-4" onClick={closeAll}>
            {phoneOnly}
          </div>
        </div>
      </details>
      <ul className="hidden items-stretch lg:flex">
        {entries.map((entry) =>
          'href' in entry ? (
            links([entry], `${top} ${topHere} flex h-20 items-center`)
          ) : (
            <li key={entry.label} className="relative">
              <details suppressHydrationWarning name="website-group" className="group/part">
                <summary
                  data-here={holdsHere(entry.items) || undefined}
                  className={`${summary} ${top} group-open/part:text-indigo data-here:border-b-indigo data-here:text-indigo h-20 gap-1.5`}
                >
                  {entry.label}
                  <Chevron className="group-open/part:-rotate-90" />
                </summary>
                <ul className="website-drop border-line rounded-control absolute top-full left-0 min-w-60 border bg-white py-2 shadow-lg">
                  {links(entry.items, row)}
                </ul>
              </details>
            </li>
          ),
        )}
      </ul>
    </nav>
  );
}
