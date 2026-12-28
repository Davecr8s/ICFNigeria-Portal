import { eventsLink } from '@/app/events/events-link';
import { joinLink } from '@/app/join/join-link';
import type { Env } from '@/platform/config/env';

export type MenuLink = { label: string; href: string };
export type MenuEntry = MenuLink | { label: string; items: MenuLink[] };

export const howToJoin = '/#how-to-join';

/** The menus of the public website. An address that ICF Nigeria set for joining or events goes before our own page. */
export function websiteMenu(
  env: Pick<Env, 'JOIN_URL' | 'APPLICATIONS_MODE' | 'EVENTS_URL' | 'EVENTS_MODE'>,
) {
  // Our own page says so itself while it is closed.
  const apply = joinLink(env) ?? '/join';
  const events = eventsLink(env) ?? '/events';
  const utility: MenuLink[] = [
    { label: 'How to Join', href: howToJoin },
    { label: 'Apply for Membership', href: apply },
    { label: 'Events', href: events },
  ];
  const main: MenuEntry[] = [
    { label: 'Home', href: '/' },
    {
      label: 'About Us',
      items: [
        { label: 'ICF Nigeria', href: '/about' },
        { label: 'Leadership', href: '/leadership' },
      ],
    },
    {
      label: 'Membership',
      items: [
        { label: 'Membership Directory', href: '/membership-directory' },
        { label: 'How to Become a Member', href: howToJoin },
        { label: 'Apply for Membership', href: apply },
      ],
    },
    {
      label: 'Resources',
      items: [
        { label: 'News & Articles', href: '/news-and-articles' },
        { label: 'Events', href: events },
        { label: 'Gallery', href: '/gallery' },
        { label: 'Shop', href: '/shop' },
      ],
    },
    { label: 'Events', href: events },
    { label: 'FAQs', href: '/faqs' },
    { label: 'Contact Us', href: '/contact' },
  ];
  return { utility, main };
}
