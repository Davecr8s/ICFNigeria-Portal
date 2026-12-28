import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { accessTo, openRoutes, protectedRoutes } from '@/app/routes';
import { measures } from '@/modules/reporting';
import { decide } from '@/platform/permissions/policy';
import type { Role } from '@/platform/permissions/roles';
import { pictures } from '../../scripts/guide-pages';
import { actorWith } from '../actor';

const read = (file: string) => readFileSync(file, 'utf8');
const papersIn = (folder: string) =>
  readdirSync(folder)
    .filter((file) => file.endsWith('.md'))
    .map((file) => `${folder}/${file}`);
const guides = papersIn('docs/guides');
const papers = [
  ...guides,
  ...papersIn('docs/runbooks'),
  ...papersIn('docs/handover'),
  ...papersIn('docs/training'),
  'README.md',
  'CHANGELOG.md',
  'docs/contracts.md',
  'docs/architecture.md',
  'docs/environments.md',
  'docs/operations.md',
];

/** One space for every gap, and one kind of quotation mark. */
const plain = (text: string) =>
  text
    .replace(/&apos;|&rsquo;|[’‘]/g, "'")
    .replace(/&quot;|[“”]/g, '"')
    .replaceAll('&amp;', '&')
    .replace(/\{' '\}/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const screens = plain(
  readdirSync('src', { recursive: true, encoding: 'utf8' })
    .filter((file) => /\.tsx?$/.test(file))
    .map((file) => read(`src/${file}`))
    .join('\n'),
);
/** The cells of a table that follows a heading, without the head. */
const tableAfter = (text: string, heading: string) =>
  text
    .split(`${heading}\n`)[1]!
    .split(/\n#/)[0]!
    .split(/\r?\n/)
    .filter((line) => line.startsWith('|'))
    .slice(2)
    .map((line) =>
      line
        .split('|')
        .slice(1, -1)
        .map((cell) => cell.trim()),
    );

describe('the guides', () => {
  it.each(guides.filter((file) => !file.endsWith('README.md')))(
    '%s prints in bold only words that the portal shows',
    (file) => {
      const bold = [...read(file).matchAll(/\*\*(.+?)\*\*/g)].map((match) => plain(match[1]!));
      expect(bold.length).toBeGreaterThan(5);
      expect(bold.filter((words) => !screens.includes(words))).toEqual([]);
    },
  );

  const readers: [string, Role, Role?][] = [
    ['member', 'member'],
    ['membership', 'membership_director', 'membership_support'],
    ['finance', 'finance_director', 'finance_support'],
    ['education', 'education_director', 'education_team'],
    ['secretary', 'secretary'],
    ['president', 'president'],
    ['board', 'board_member', 'vice_president'],
    ['super-admin', 'it_admin'],
  ];
  const opened = (role: Role) =>
    protectedRoutes
      .filter(({ path }) => path !== '/payment/practice')
      .filter(({ path }) => accessTo(path).some((p) => decide(actorWith([role]), p) === 'allowed'))
      .map(({ label }) => label as string);

  it.each(readers)('%s lists exactly the pages that its reader can open', (guide, main, helper) => {
    const rows = tableAfter(read(`docs/guides/${guide}.md`), '## Your pages');
    const reachable = [...opened(main), ...(guide === 'member' ? opened('applicant') : [])];
    expect(rows.map(([page]) => page).sort()).toEqual([...new Set(reachable)].sort());
    if (!helper) return;
    const both = rows.filter((row) => row.length < 3 || row[2] === 'Both').map(([page]) => page);
    expect(both.sort()).toEqual([...new Set(opened(helper))].sort());
  });

  it('uses every picture once, and has a file and words for each', () => {
    const used = guides.flatMap((file) =>
      [...read(file).matchAll(/!\[(.*?)\]\(pictures\/(.+?)\.webp\)/g)].map((match) => {
        expect(match[1], match[2]).toBeTruthy();
        return match[2]!;
      }),
    );
    const files = readdirSync('docs/guides/pictures').map((file) => file.replace(/\.webp$/, ''));
    const listed = pictures.map(({ name }) => name).sort();
    expect(used.sort()).toEqual(listed);
    expect(files.sort()).toEqual(listed);
  });
});

describe('the papers', () => {
  it.each(papers)('%s has no dead link', (file) => {
    const slug = (heading: string) =>
      heading
        .toLowerCase()
        .replace(/[`*]|\[|\]\(.*?\)/g, '')
        .replace(/[^\p{L}\p{N}\s_-]/gu, '')
        .trim()
        .replace(/\s/g, '-');
    const dead = [...read(file).matchAll(/\]\(([^)\s]+)\)/g)]
      .map((match) => match[1]!)
      .filter((link) => !/^(https?|mailto):/.test(link))
      .filter((link) => {
        const [path, anchor] = link.split('#') as [string, string?];
        const target = path ? resolve(dirname(file), path) : file;
        if (!existsSync(target)) return true;
        if (!anchor) return false;
        const headings = [...read(target).matchAll(/^#+ (.+)$/gm)].map((match) => slug(match[1]!));
        return !headings.includes(anchor);
      });
    expect(dead).toEqual([]);
  });

  it('describe every endpoint, and none that is gone', () => {
    const files = readdirSync('src/app', { recursive: true, encoding: 'utf8' })
      .map((file) => file.replaceAll('\\', '/'))
      .filter((file) => file.endsWith('/route.ts'));
    const real = files.flatMap((file) => {
      const address = `/${file.replace(/\/route\.ts$/, '')}`
        .replace(/\/\([^)]+\)/g, '')
        .replace(/\[\.\.\..+\]/, '*');
      if (address.endsWith('*')) return [address];
      const methods = [
        ...read(`src/app/${file}`).matchAll(/^export .*?\b(GET|POST|PUT|DELETE)\b/gm),
      ];
      return methods.map((method) => `${method[1]} ${address}`);
    });
    const told = tableAfter(read('docs/contracts.md'), '## HTTP endpoints').map(([endpoint]) =>
      endpoint!.replaceAll('`', ''),
    );
    expect(real.length).toBeGreaterThanOrEqual(
      openRoutes.filter((r) => r.startsWith('/api')).length,
    );
    expect(told.sort()).toEqual(real.sort());
  });

  it('give the state of every feature that can be switched', () => {
    const switches = new Set(
      read('src/platform/config/env.ts').match(/\b[A-Z]+(?:_[A-Z]+)*_MODE\b/g),
    );
    const told = read('docs/handover/settings.md');
    expect(switches.size).toBeGreaterThan(10);
    expect([...switches].filter((name) => !told.includes(`\`${name}\``))).toEqual([]);
  });

  it('name an owner for every measure, and invent no starting figure', () => {
    const rows = tableAfter(read('docs/handover/measures.md'), '## The measures');
    expect(rows).toHaveLength(measures.length);
    for (const [measure, owner, start, , , review] of rows) {
      expect(owner, measure).toMatch(/Director$|^IT administrator$/);
      expect(start, measure).toBe('Not recorded');
      expect(review, measure).toBeTruthy();
    }
  });
});
