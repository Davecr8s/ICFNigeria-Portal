import { and, asc, eq, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { withinLimit } from '@/platform/auth/limits';
import { getEnv } from '@/platform/config/env';
import type { Database, Executor } from '@/platform/database/client';
import { member, memberProfile, storedFile, user } from '@/platform/database/schema';
import { smallCopy } from '@/platform/files/inspect';
import { sha256 } from '@/platform/files/upload';
import type { Actor } from '@/platform/permissions/policy';
import { decideOwnInStanding, inTermToday } from '@/platform/permissions/standing';
import { createStorage, type PrivateStorage } from '@/platform/storage/storage';
import { IdentityError } from './errors';

export const directoryPageSize = 12;
/** Only credentials that Membership has verified can be searched for. */
export const directoryCredentials = ['ACC', 'PCC', 'MCC'] as const;
export const directoryOpen = () => getEnv().DIRECTORY_MODE === 'open';

/** The person asking must be a current member. Read from the database every time. */
export const mayUseDirectory = async (db: Executor, actor: Actor) =>
  directoryOpen() &&
  (await decideOwnInStanding(db, actor, 'directory:view', actor.userId)) === 'allowed';

async function requireDirectory(
  db: Database,
  actor: Actor,
  limit: 'searchDirectory' | 'openDirectoryEntry',
) {
  if (!directoryOpen()) throw new IdentityError('closed');
  if (!(await mayUseDirectory(db, actor))) throw new IdentityError('not_allowed');
  if (!(await withinLimit(db, limit, actor.userId))) throw new IdentityError('too_many');
}

/** Who appears: a current member with an account, who chose it. The one place that decides. */
const listed = and(
  eq(member.chapterStatus, 'active'),
  sql`"member"."user_id" is not null`,
  inTermToday,
  eq(memberProfile.showInDirectory, true),
)!;

const verified = sql`from verified_credential c where c.member_id = "member"."id" and c.ended_at is null
  and (c.valid_until is null or c.valid_until >= (now() at time zone 'Africa/Lagos')::date)`;
const hasPhoto = sql<boolean>`exists (select 1 from stored_file f where f.id = "member_profile"."photo_file_id"
  and f.kind = 'headshot' and f.scan_status = 'clean' and f.removed_at is null)`;

/** The only columns that a list may hold. Contact details need the person's own page. */
const cardColumns = {
  id: member.id,
  name: member.fullName,
  niche: memberProfile.coachingNiche,
  city: memberProfile.city,
  region: memberProfile.region,
  country: memberProfile.country,
  credentials: sql<
    string[]
  >`coalesce((select array_agg(c.credential order by c.credential) ${verified}), '{}')`,
  hasPhoto,
};
/** DRAFT until D05. A hidden email or phone becomes empty in the database, so it never reaches the app. */
const entryColumns = {
  ...cardColumns,
  biography: memberProfile.biography,
  linkedin: memberProfile.linkedinUrl,
  email: sql<
    string | null
  >`case when ${memberProfile.showEmail} and ${user.emailVerified} then ${user.email} end`,
  phone: sql<string | null>`case when ${memberProfile.showPhone} then ${memberProfile.phone} end`,
};

const entries = (db: Executor, wanted: SQL) =>
  db
    .select(entryColumns)
    .from(member)
    .innerJoin(memberProfile, eq(memberProfile.memberId, member.id))
    .innerJoin(user, eq(user.id, member.userId))
    .where(wanted);
export type DirectoryEntry = Awaited<ReturnType<typeof entries>>[number];

const short = z.string().trim().max(100).catch('');
const searchInput = z.object({
  q: short,
  country: short,
  region: short,
  credential: z.enum(['', ...directoryCredentials]).catch(''),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
});
export type DirectorySearch = z.infer<typeof searchInput>;
/** Reads an address. Anything malformed is left out. */
export const readDirectorySearch = (input: Record<string, unknown>): DirectorySearch =>
  searchInput.parse(input);

export async function searchDirectory(db: Database, actor: Actor, input: Record<string, unknown>) {
  await requireDirectory(db, actor, 'searchDirectory');
  const { q, country, region, credential, page } = readDirectorySearch(input);
  const text = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
  const wanted = and(
    listed,
    q
      ? sql`(${member.fullName} ilike ${text} or ${memberProfile.coachingNiche} ilike ${text})`
      : undefined,
    country ? eq(memberProfile.country, country) : undefined,
    region ? eq(memberProfile.region, region) : undefined,
    credential ? sql`exists (select 1 ${verified} and c.credential = ${credential})` : undefined,
  )!;
  const rows = await db
    .select(cardColumns)
    .from(member)
    .innerJoin(memberProfile, eq(memberProfile.memberId, member.id))
    .where(wanted)
    .orderBy(asc(sql`lower(${member.fullName})`), asc(member.id))
    .limit(directoryPageSize)
    .offset((page - 1) * directoryPageSize);
  const [count] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(member)
    .innerJoin(memberProfile, eq(memberProfile.memberId, member.id))
    .where(wanted);
  // Only places where someone can be found, so that no choice leads nowhere by itself.
  const places = await db
    .selectDistinct({ country: memberProfile.country, region: memberProfile.region })
    .from(member)
    .innerJoin(memberProfile, eq(memberProfile.memberId, member.id))
    .where(listed);
  const distinct = (values: (string | null)[]) =>
    [...new Set(values.flatMap((value) => value ?? []))].sort((a, b) => a.localeCompare(b, 'en'));
  return {
    rows,
    total: count!.total,
    countries: distinct(places.map((place) => place.country)),
    regions: distinct(places.map((place) => place.region)),
  };
}

/** One person's entry. Null for everyone who is not listed, whatever the reason. */
export async function getDirectoryEntry(
  db: Database,
  actor: Actor,
  id: string,
): Promise<DirectoryEntry | null> {
  await requireDirectory(db, actor, 'openDirectoryEntry');
  if (!z.uuid().safeParse(id).success) return null;
  const [entry] = await entries(db, and(listed, eq(member.id, id))!);
  return entry ?? null;
}

/** What other members would see of the signed-in member, whether or not they are listed now. */
export async function getOwnEntry(db: Database, actor: Actor): Promise<DirectoryEntry | null> {
  if ((await decideOwnInStanding(db, actor, 'own_profile:view', actor.userId)) !== 'allowed')
    return null;
  const [entry] = await entries(db, eq(member.userId, actor.userId));
  return entry ?? null;
}

/**
 * A small copy of a member's photo: their own, or that of someone listed. Decided on every request. The full
 * picture and its file number are never given to another member.
 */
export async function readPhoto(
  db: Database,
  actor: Actor,
  id: string,
  storage: PrivateStorage = createStorage(getEnv()),
): Promise<Uint8Array | null> {
  if (!z.uuid().safeParse(id).success) return null;
  const [row] = await db
    .select({
      ownerId: member.userId,
      listed: sql<boolean>`coalesce(${listed}, false)`,
      key: storedFile.storageKey,
      sha256: storedFile.releasedSha256,
    })
    .from(member)
    .innerJoin(memberProfile, eq(memberProfile.memberId, member.id))
    .innerJoin(storedFile, eq(storedFile.id, memberProfile.photoFileId))
    .where(and(eq(member.id, id), hasPhoto));
  if (!row) return null;
  const own = (await decideOwnInStanding(db, actor, 'own_profile:view', row.ownerId)) === 'allowed';
  if (!own && !(row.listed && (await mayUseDirectory(db, actor)))) return null;
  const body = await storage.get(row.key);
  if (!body || sha256(body) !== row.sha256) return null;
  return smallCopy(body);
}
