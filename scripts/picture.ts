import { createHash } from 'node:crypto';
import type { Client } from 'pg';

export type Picture = { tables: number; rows: number; rules: number; sha: string };

/** A fingerprint of every row of every table, and of the rules that protect them. */
export async function pictureWith(client: Client): Promise<Picture> {
  const { rows: tables } = await client.query<{ name: string }>(
    `select format('%I.%I', schemaname, tablename) as name from pg_tables
     where schemaname in ('public', 'drizzle', 'pgboss') order by 1`,
  );
  const hash = createHash('sha256');
  let count = 0;
  for (const table of tables) {
    const { rows } = await client.query<{ n: string; md5: string }>(
      `select count(*)::text as n, md5(coalesce(string_agg(t::text, E'\\n' order by t::text collate "C"), '')) as md5 from ${table.name} t`,
    );
    count += Number(rows[0]!.n);
    hash.update(`${table.name} ${rows[0]!.n} ${rows[0]!.md5}\n`);
  }
  const { rows: rules } = await client.query<{ rule: string }>(`
    select pg_get_triggerdef(oid) as rule from pg_trigger where not tgisinternal
    union all select conrelid::regclass || ' ' || pg_get_constraintdef(oid) from pg_constraint where conrelid <> 0
    union all select format('%s %s %s', table_schema || '.' || table_name, grantee, privilege_type)
      from information_schema.role_table_grants where grantee = 'icf_app'`);
  // A restore writes the same rule with fewer brackets: ((a OR b) OR c) comes back as (a OR b OR c).
  // The brackets go first and the rules are sorted after that, or the same rules come in another order.
  const plain = rules.map((one) => String(one.rule).replace(/[()\s]/g, '')).sort();
  hash.update(JSON.stringify(plain));
  return { tables: tables.length, rows: count, rules: rules.length, sha: hash.digest('hex') };
}
