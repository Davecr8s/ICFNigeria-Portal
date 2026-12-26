/** Counts for the move. Read only, and never a name, an address or an amount of one person. */
import type { Client } from 'pg';
import { parts, type Part, type Use } from './cutover-rules';

const everything = new Date(0);

export async function readUse(client: Client, since: Date = everything): Promise<Use> {
  const { rows } = await client.query<Use>(
    `select
      (select count(*) from member_invite where created_at > $1)::int as invitations,
      (select count(*) from member_invite where answer = 'accepted' and answered_at > $1)::int as members,
      (select count(*) from application where updated_at > $1)::int as applications,
      (select count(*) from payment where created_at > $1)::int as payments,
      (select count(*) from membership_term where created_at > $1)::int as memberships,
      (select count(*) from account where provider_id = 'credential' and created_at > $1)::int as accounts`,
    [since],
  );
  return rows[0]!;
}

export async function readImports(client: Client) {
  const { rows } = await client.query<{ source: string; on: string }>(
    `select b.source, to_char(max(c.approved_at) at time zone 'UTC', 'YYYY-MM-DD') as on
       from import_commit c join import_batch b on b.id = c.import_id
      group by b.source
      union all
     select 'interim_renewals', to_char(max(created_at) at time zone 'UTC', 'YYYY-MM-DD')
       from interim_renewal having count(*) > 0`,
  );
  const added = (Object.keys(parts) as Part[]).flatMap((part) => {
    const found = rows.find((row) => row.source === parts[part]);
    return found ? [{ part, on: found.on }] : [];
  });
  const open = await client.query<{ count: number }>(
    `select count(*)::int as count from import_batch where status not in ('committed', 'cancelled')`,
  );
  return { added, openImports: open.rows[0]!.count };
}

const table = (heads: string[], rows: unknown[][]) =>
  [heads, heads.map(() => '---'), ...rows].map((row) => `| ${row.join(' | ')} |`).join('\n');
const list = async (client: Client, sql: string) =>
  (await client.query<unknown[]>({ text: sql, rowMode: 'array' })).rows;
/** Minor units to a plain number with two decimals, without rounding. */
const amount = (name: string) => `to_char(${name} / 100.0, 'FM999999999999990.00')`;

/** The newest Master List that was approved, and the newest check of each file. */
const newestList = `newest as (
  select c.check_id from import_commit c join import_batch b on b.id = c.import_id
   where b.source = 'master_list' order by b.file_date desc, c.approved_at desc limit 1)`;

/** Everything that both directors compare with the sources, and what waits. */
export async function readTotals(client: Client) {
  const people = await client.query<{
    members: number;
    ids: number;
    listed: number;
    gone: string[];
    ready: number;
    shared: number;
    without: number;
    accounts: number;
  }>(`with ${newestList},
    listed as (select distinct btrim(r.data->>'chapterId') as id from import_row r join newest using (check_id)
                where coalesce(btrim(r.data->>'chapterId'), '') <> ''),
    free as (select m.id, lower(btrim(coalesce(m.contact_email, ''))) as email from member m
              where m.chapter_id is not null and m.user_id is null
                and not exists (select 1 from member_merge j where j.duplicate_member_id = m.id)),
    sorted as (select free.*, count(*) over (partition by email) as same,
                      exists (select 1 from "user" u where lower(u.email) = free.email) as known from free)
    select (select count(*) from member)::int as members,
      (select count(*) from member where chapter_id is not null)::int as ids,
      (select count(*) from listed)::int as listed,
      (select coalesce(array_agg(upper(left(id::text, 8)) order by id), '{}') from member
        where chapter_id is not null and exists (select 1 from newest)
          and chapter_id not in (select id from listed)) as gone,
      (select count(*) from sorted where email <> '' and same = 1 and not known)::int as ready,
      (select count(*) from sorted where email <> '' and (same > 1 or known))::int as shared,
      (select count(*) from sorted where email = '')::int as without,
      (select count(*) from member where user_id is not null)::int as accounts`);
  return {
    people: people.rows[0]!,
    files: await list(
      client,
      `select b.reference, b.source, b.file_date::text, p.rows,
              count(*) filter (where o.outcome not in ('no_change', 'left_out')),
              count(*) filter (where o.outcome = 'no_change'), count(*) filter (where o.outcome = 'left_out')
         from import_commit c join import_batch b on b.id = c.import_id
         join import_report p on p.check_id = c.check_id
         left join import_row_outcome o on o.commit_id = c.id
        group by b.id, p.rows, c.approved_at order by c.approved_at`,
    ),
    waiting: await list(
      client,
      `select b.reference, b.source, r.result, coalesce(why.reason, 'none given'), count(distinct r.id)
         from import_commit c join import_batch b on b.id = c.import_id
         join import_row_outcome o on o.commit_id = c.id and o.outcome = 'left_out'
         join import_row r on r.id = o.row_id
         left join lateral jsonb_array_elements_text(r.reasons) as why(reason) on true
        group by b.id, r.result, why.reason, c.approved_at order by c.approved_at, r.result, why.reason`,
    ),
    money: await list(
      client,
      `select 'Earlier payments', to_char(paid_on, 'YYYY') as period, currency, count(*), ${amount('sum(amount_minor)')}
         from earlier_payment group by 2, 3
        union all select case when amount_minor < 0 then 'Opening balances, credit' else 'Opening balances, owed' end,
              as_at::text, currency, count(*), ${amount('sum(amount_minor)')} from opening_balance group by 1, 2, 3
        union all select 'Register: dues asked for', renewal_year::text, currency, count(*), ${amount('sum(amount_minor)')}
              from interim_renewal group by 2, 3
        union all select 'Register: payments counted', to_char(paid_on, 'YYYY'), currency, count(*), ${amount('sum(amount_minor)')}
              from interim_payment group by 2, 3
        union all select 'Register: owner not known', to_char(paid_on, 'YYYY'), currency, count(*), ${amount('sum(amount_minor)')}
              from interim_unmatched group by 2, 3
        order by 1, 2, 3`,
    ),
  };
}

const words = (name: unknown) => String(name).replaceAll('_', ' ');
export function writeTotals({
  people,
  files,
  waiting,
  money,
}: Awaited<ReturnType<typeof readTotals>>) {
  const { gone } = people;
  return [
    '## Files that were added',
    files.length
      ? table(
          ['File', 'Kind', 'Date of the file', 'Rows', 'Added', 'No change', 'Left out'],
          files.map(([reference, source, ...rest]) => [reference, words(source), ...rest]),
        )
      : 'None.',
    '## Money',
    money.length ? table(['What', 'Period', 'Currency', 'Records', 'Total'], money) : 'None.',
    '## Rows that wait',
    'Each needs an answer from its owner, unless a newer file has settled it. A row with two reasons is counted under both.',
    waiting.length
      ? table(
          ['File', 'Kind', 'Result', 'Reason', 'Rows'],
          waiting.map(([reference, source, result, reason, count]) => [
            reference,
            words(source),
            result,
            words(reason),
            count,
          ]),
        )
      : 'None.',
    '## People',
    table(
      ['What', 'Number'],
      [
        ['Member records', people.members],
        ['With a Chapter ID', people.ids],
        ['Chapter IDs in the newest Master List', people.listed],
        ['Records here that the newest Master List no longer has', gone.length],
        ['Can be invited: an email of their own', people.ready],
        ['Membership contacts them: the email is shared, or already has an account', people.shared],
        ['Membership contacts them: no email', people.without],
        ['Already open their own record', people.accounts],
      ],
    ),
    ...(gone.length
      ? [
          `Nothing was removed or changed for those that the newest list no longer has. The Membership Director decides about each. Their record numbers: ${gone.slice(0, 50).join(', ')}${gone.length > 50 ? `, and ${gone.length - 50} more` : ''}.`,
        ]
      : []),
  ].join('\n\n');
}
