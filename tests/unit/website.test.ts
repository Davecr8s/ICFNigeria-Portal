import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { openRoutes, protectedRoutes } from '@/app/routes';
import { websiteMenu } from '@/website/menu';

const filesIn = (folder: string) =>
  readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .filter((file) => /\.(tsx?|css)$/.test(file))
    .map((file) => `${folder}/${file.replaceAll('\\', '/')}`);
const website = [...filesIn('src/website'), ...filesIn('src/app/(website)')];
const read = (file: string) => readFileSync(file, 'utf8');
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
        expect(from, file).not.toMatch(private_);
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
});
