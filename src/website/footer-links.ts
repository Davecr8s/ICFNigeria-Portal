import type { Env } from '@/platform/config/env';
import { howToJoin, websiteMenu, type MenuLink } from './menu';

/** The words that the product lead gave for the bottom of every page, on 28 December 2026. */
export const copyright =
  '© 2027 ICF Nigeria Charter Chapter. | Developed by: Davecr8s Expressions UK';

export const legalLinks: MenuLink[] = [
  { label: 'Support', href: '/support' },
  { label: 'Terms & Conditions', href: '/terms-and-conditions' },
  { label: 'Privacy', href: '/privacy' },
];

/** The three lists of the footer. Joining and events lead where the menu above leads. */
export function footerGroups(
  env: Pick<Env, 'JOIN_URL' | 'APPLICATIONS_MODE' | 'EVENTS_URL' | 'EVENTS_MODE'>,
): { title: string; links: MenuLink[] }[] {
  const { utility } = websiteMenu(env);
  return [
    {
      title: 'About',
      links: [
        { label: 'ICF Nigeria', href: '/about' },
        { label: 'Leadership', href: '/leadership' },
        { label: 'Our Impact', href: '/#our-impact' },
        { label: 'FAQs', href: '/faqs' },
        { label: 'Contact Us', href: '/contact' },
      ],
    },
    {
      title: 'Membership',
      links: [
        { label: 'Membership Directory', href: '/membership-directory' },
        { label: 'How to Join', href: howToJoin },
        { label: 'Apply for Membership', href: utility[1]!.href },
        { label: 'Sign In', href: '/sign-in' },
        { label: 'Membership Support', href: '/support' },
      ],
    },
    {
      title: 'Resources',
      links: [
        { label: 'News & Articles', href: '/news-and-articles' },
        { label: 'Events', href: utility[2]!.href },
        { label: 'International Coaching Week', href: '/international-coaching-week' },
        { label: 'Gallery', href: '/gallery' },
        { label: 'Shop', href: '/shop' },
      ],
    },
  ];
}
