import { existsSync, readFileSync } from 'node:fs';
import { getTableConfig, PgTable } from 'drizzle-orm/pg-core';
import { expect, it } from 'vitest';
import * as schema from '@/platform/database/schema';

function parseCsvLine(line: string): string[] {
  return [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map((m) =>
    (m[1] ?? m[2] ?? '').replaceAll('""', '"'),
  );
}

it('gives every requirement one owner, phase and test ID', () => {
  const register = readFileSync('docs/requirements.md', 'utf8')
    .split(/\r?\n/)
    .filter((line) => /^\| (MEM|FIN|EDU|GOV|SEC|MIG|UX|OPS)-\d\d /.test(line))
    .map((line) => line.split('|').map((cell) => cell.trim()))
    .map((c) => ({ id: c[1], title: c[2], phase: c[6], steps: c[7], status: c[9] }));
  const [, ...lines] = readFileSync('docs/traceability.csv', 'utf8').trim().split(/\r?\n/);
  const rows = lines.map(parseCsvLine);

  expect(register.length).toBeGreaterThan(0);
  expect(
    rows.map(([id, title, , phase, steps, , status]) => ({ id, title, phase, steps, status })),
  ).toEqual(register);
  for (const [id, , owner, , , testId, , evidence, result] of rows) {
    expect(owner, id).toBeTruthy();
    expect(testId).toBe(`UAT-${id}`);
    expect(['Not run', 'Passed', 'Failed', 'Blocked'], id).toContain(result);
    for (const file of evidence!.split('; ').filter(Boolean))
      expect(existsSync(file), file).toBe(true);
  }
});

it('tracks every open decision on the Gate 0 sheet', () => {
  const ids = (file: string) =>
    [...readFileSync(file, 'utf8').matchAll(/^\| (D\d\d) /gm)].map((match) => match[1]).sort();
  expect(ids('docs/gate-0.md')).toEqual(ids('docs/requirements.md'));
});

it('describes every table and column in the data dictionary', () => {
  const dictionary = readFileSync('docs/data-dictionary.md', 'utf8');
  for (const table of Object.values(schema)) {
    if (!(table instanceof PgTable)) continue;
    const { name, columns } = getTableConfig(table);
    const section = dictionary.split(`### \`${name}\`\n`)[1]?.split(/\n##/)[0];
    expect(section, name).toBeDefined();
    for (const column of columns)
      expect(section, `${name}.${column.name}`).toContain(`\`${column.name}\``);
  }
});

it('lists every direct package in the dependency record', () => {
  const { dependencies, devDependencies } = JSON.parse(readFileSync('package.json', 'utf8'));
  const record = readFileSync('docs/dependencies.md', 'utf8');
  for (const name of Object.keys({ ...dependencies, ...devDependencies }))
    expect(record).toContain(`\`${name}\``);
});
