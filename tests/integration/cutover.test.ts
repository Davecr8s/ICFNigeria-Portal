import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { getDatabase } from '@/platform/database/client';
import { member, memberInvite } from '@/platform/database/schema';
import { readImports, readTotals, readUse, writeTotals } from '../../scripts/cutover-facts';
import { createPerson } from './people';

const db = getDatabase();
const client = new Client({ connectionString: process.env.DATABASE_URL });
beforeAll(() => client.connect());
afterAll(() => client.end());

const tag = () => randomUUID().slice(0, 8).toUpperCase();
async function record(email: string | null) {
  const id = tag();
  const [row] = await db
    .insert(member)
    .values({ fullName: `Moved ${id} Example`, chapterId: `CUT-${id}`, contactEmail: email })
    .returning();
  return row!;
}

describe('the counts of the move (MIG-04)', () => {
  it('counts what people did since a moment, and nothing before it', async () => {
    const [inviter, person] = [await createPerson('membership_director'), await createPerson()];
    const row = await record(null);
    const before = new Date();
    await db.insert(memberInvite).values({
      ...{ memberId: row.id, userId: person.id, invitedBy: inviter.id, reason: 'test' },
      expiresAt: new Date(Date.now() + 60_000),
    });
    expect((await readUse(client, before)).invitations).toBeGreaterThanOrEqual(1);
    expect((await readUse(client)).invitations).toBeGreaterThanOrEqual(1);
    expect(await readUse(client, new Date(Date.now() + 60_000))).toEqual({
      ...{ invitations: 0, members: 0, applications: 0, payments: 0, memberships: 0 },
      accounts: 0,
    });
  });

  it('counts who can be invited, and who must be contacted another way', async () => {
    const before = (await readTotals(client)).people;
    const own = `${tag()}@example.test`;
    const shared = `${tag()}@example.test`;
    const known = await createPerson();
    const first = await record(own);
    // The same address in other letters is the same address.
    await record(shared);
    await record(shared.toLowerCase());
    await record(known.email);
    await record(null);
    const after = (await readTotals(client)).people;
    expect([
      after.ready - before.ready,
      after.shared - before.shared,
      after.without - before.without,
    ]).toEqual([1, 3, 1]);
    // Someone who has an account is not counted again.
    await db.update(member).set({ userId: known.id }).where(eq(member.id, first.id));
    expect((await readTotals(client)).people.ready).toBe(before.ready);
  });

  it('writes counts and record numbers, never a name or an address', async () => {
    const row = await record(`${tag()}@example.test`);
    const text = writeTotals(await readTotals(client));
    expect(text).not.toContain(row.fullName);
    expect(text).not.toContain('@');
    expect(text).toContain('| Member records |');
    expect((await readImports(client)).openImports).toBeGreaterThanOrEqual(0);
  });

  it('answers as a command, changes nothing, and refuses what it does not know', () => {
    const ask = (...args: string[]) => {
      const done = spawnSync(
        process.execPath,
        ['--import', 'tsx', 'scripts/check-cutover.ts', ...args],
        { encoding: 'utf8', env: process.env },
      );
      return { code: done.status, text: `${done.stdout}${done.stderr}` };
    };
    const first = ask('first');
    expect(first.code).toBe(1);
    expect(first.text).toContain('This is test: a rehearsal, never the move');
    expect(first.text).toContain('INVITATIONS_MODE must be closed');
    expect(first.text).not.toMatch(/postgres(ql)?:\/\//);
    expect(ask('payments').text).toMatch(/CO-04 Payment provider/);
    expect(ask('back', 'icf-production-20270201T081530Z-ab12cd').text).toMatch(/not the name/);
    for (const wrong of [['go'], ['remaining', 'everything']]) expect(ask(...wrong).code).toBe(1);
  }, 60_000);
});
