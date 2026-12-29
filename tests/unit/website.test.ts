import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { openRoutes, protectedRoutes } from '@/app/routes';
import { copyright, footerGroups, legalLinks } from '@/website/footer-links';
import { heroSlides } from '@/website/hero/slides';
import { websiteMenu } from '@/website/menu';

const filesIn = (folder: string) =>
  readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .filter((file) => /\.(tsx?|css)$/.test(file))
    .map((file) => `${folder}/${file.replaceAll('\\', '/')}`);
const website = [
  ...filesIn('src/website'),
  ...filesIn('src/app/(website)'),
  ...filesIn('src/app/(checkout)'),
];
const read = (file: string) => readFileSync(file, 'utf8');
/** Approved by name with the plan of W03, and for these files only. */
const exceptions: Record<string, string[]> = {
  'src/website/search/events.ts': ['@/modules/education', '@/platform/database/client'],
  'src/app/(website)/search/results/route.ts': ['@/platform/auth/network'],
  // W08: whether the form is open, and the names of its subjects. The form itself sends to `/api/contact`.
  'src/app/(website)/contact/page.tsx': ['@/modules/notifications', '@/platform/messages/support'],
  // A2 and A3: what was published last, for every visitor, how many times, and the added pictures in it. Drafts stay behind the permission.
  'src/website/pages/published.ts': [
    '@/modules/website',
    '@/platform/database/client',
    '@/platform/logging/logger',
  ],
};
const closed = {
  APPLICATIONS_MODE: 'closed',
  EVENTS_MODE: 'closed',
  JOIN_URL: undefined,
  EVENTS_URL: undefined,
} as const;

describe('the public website', () => {
  it('reads nothing of the portal: no members, money, files, accounts or database', () => {
    expect(website.length).toBeGreaterThan(15);
    const private_ =
      /(modules\/|platform\/(?!config\/env|limits)|drizzle|server-only|next\/headers|\(portal\))/;
    for (const file of website)
      for (const [, from] of read(file).matchAll(/(?:from|import)\s*\(?\s*'([^']+)'/g))
        if (!exceptions[file]?.includes(from!)) expect(from, file).not.toMatch(private_);
  });

  it('takes three things from the portal: the public events, the published words and the pictures on them', () => {
    for (const [file, allowed] of Object.entries(exceptions))
      for (const from of allowed) expect(read(file), file).toContain(`from '${from}'`);
    const events = read('src/website/search/events.ts');
    expect(events).toMatch(/import \{ listPublicEvents \} from '@\/modules\/education'/);
    // The connection goes to that list and nowhere else.
    expect(events.match(/getDatabase\(\)/g)).toHaveLength(1);
    const published = read('src/website/pages/published.ts');
    expect(published).toMatch(
      /import \{\s+countPublications,\s+readPictures,\s+readPublishedPages,\s+readPublishedPieces,\s+type SubjectId,\s+\} from '@\/modules\/website'/,
    );
    expect(published.match(/getDatabase\(\)/g)).toHaveLength(4);
    expect(published).toContain('readPublishedPieces(getDatabase(), kind)');
    expect(published).toContain('countPublications(getDatabase())');
    expect(published).toContain('readPublishedPages(getDatabase())');
    expect(published).toContain('readPictures(getDatabase(), added)');
    expect(events).toContain('listPublicEvents(getDatabase())');
    expect(read('src/app/(website)/search/results/route.ts')).toMatch(
      /import \{ networkOf \} from '@\/platform\/auth\/network'/,
    );
  });

  it('gives its styles only to pages with its own header', () => {
    const css = read('src/website/website.css').replace(/\/\*[\s\S]*?\*\//g, '');
    const rules = [...css.matchAll(/([^{}]+)\{/g)].map(([, rule]) =>
      rule!.split(';').at(-1)!.trim(),
    );
    for (const rule of rules)
      expect(rule).toMatch(
        /^(@media|@keyframes website-|from$|html:has\(\.website-header\)|\.website-)/,
      );
    const users = readdirSync('src', { recursive: true, encoding: 'utf8' })
      .filter((file) => /\.tsx?$/.test(file) && read(`src/${file}`).includes('website.css'))
      .map((file) => file.replaceAll('\\', '/'));
    expect(users).toEqual(['website/frame.tsx']);
  });

  it('leads only to pages that exist and that everybody may open', () => {
    const { utility, main } = websiteMenu(closed);
    const all = [...utility, ...main.flatMap((entry) => ('href' in entry ? [entry] : entry.items))];
    expect(all).toHaveLength(16);
    for (const { href } of all) {
      const path = href.split('#')[0]!;
      expect(openRoutes, href).toContain(path);
      expect(protectedRoutes.map((route) => route.path as string)).not.toContain(path);
    }
  });

  it('has a footer with the words and the links of the brief, each to a page that everybody may open', () => {
    const groups = footerGroups(closed);
    expect(groups.map(({ title, links }) => [title, ...links.map(({ label }) => label)])).toEqual([
      ['About', 'ICF Nigeria', 'Leadership', 'Our Impact', 'FAQs', 'Contact Us'],
      [
        'Membership',
        'Membership Directory',
        'How to Join',
        'Apply for Membership',
        'Sign In',
        'Membership Support',
      ],
      ['Resources', 'News & Articles', 'Events', 'International Coaching Week', 'Gallery', 'Shop'],
    ]);
    for (const { href } of [...groups.flatMap(({ links }) => links), ...legalLinks])
      expect(openRoutes, href).toContain(href.split('#')[0]);
    expect(copyright).toBe(
      '© 2027 ICF Nigeria Charter Chapter. | Developed by: Davecr8s Expressions UK',
    );
    expect(read('src/website/footer.tsx') + read('src/website/footer-links.ts')).not.toMatch(
      /localhost|https?:/,
    );
  });

  it('offers the way to the administrators on the sign-in page only', () => {
    const users = readdirSync('src', { recursive: true, encoding: 'utf8' })
      .map((file) => file.replaceAll('\\', '/'))
      .filter((file) => /\.tsx?$/.test(file) && read(`src/${file}`).includes('footer="sign-in"'));
    expect(users).toEqual(['app/sign-in/page.tsx']);
  });

  it('follows the addresses that ICF Nigeria set for joining and events', () => {
    const { utility } = websiteMenu({
      ...closed,
      JOIN_URL: 'https://www.example.test/join',
      EVENTS_URL: 'https://www.example.test/events',
    });
    expect(utility.map(({ href }) => href)).toEqual([
      '/#how-to-join',
      'https://www.example.test/join',
      'https://www.example.test/events',
    ]);
  });

  it('has slides whose photographs exist and whose links everybody may open', () => {
    const slides = heroSlides(closed);
    expect(slides).toHaveLength(5);
    for (const { photo, link, alt } of slides) {
      for (const width of [390, 720, 768, 1080, 1800])
        expect(existsSync(`public/hero/${photo}-${width}.avif`), photo).toBe(true);
      expect(existsSync(`public/hero/website/${photo}-1800.webp`), photo).toBe(true);
      expect(openRoutes, link.href).toContain(link.href.split('#')[0]);
      expect(alt.length).toBeGreaterThan(20);
    }
    const own = heroSlides({
      ...closed,
      JOIN_URL: 'https://www.example.test/join',
      EVENTS_URL: 'https://www.example.test/events',
    }).map(({ link }) => link.href);
    expect(own).toEqual([
      '/about',
      '/#how-to-join',
      'https://www.example.test/events',
      '/leadership',
      'https://www.example.test/join',
    ]);
  });
});
