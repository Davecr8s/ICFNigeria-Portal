import { and, eq, isNull, ne } from 'drizzle-orm';
import { z } from 'zod';
import { withinLimit } from '@/platform/auth/limits';
import type { Database, Executor, Transaction } from '@/platform/database/client';
import { member, memberProfile, memberRequest, storedFile } from '@/platform/database/schema';
import { removeFile } from '@/platform/files/retention';
import type { Actor, Permission } from '@/platform/permissions/policy';
import { decideOwnInStanding } from '@/platform/permissions/standing';
import { IdentityError } from './errors';
import {
  profileTasks,
  readProfile,
  versionOfProfile,
  type ProfileErrors,
  type ProfileFields,
} from './profile-fields';
import { audit, lockMember, openGlobalId, parse } from './shared';

const may = async (db: Executor, actor: Actor, permission: Permission) =>
  (await decideOwnInStanding(db, actor, permission, actor.userId)) === 'allowed';

const fieldsOf = (row: typeof memberProfile.$inferSelect | undefined): ProfileFields => ({
  biography: row?.biography ?? '',
  coachingNiche: row?.coachingNiche ?? '',
  linkedinUrl: row?.linkedinUrl ?? '',
  phone: row?.phone ?? '',
  city: row?.city ?? '',
  region: row?.region ?? '',
  country: row?.country ?? '',
  birthday: row?.birthday ?? '',
  showInDirectory: row?.showInDirectory ?? false,
  showEmail: row?.showEmail ?? false,
  showPhone: row?.showPhone ?? false,
});

const profileOf = async (db: Executor, memberId: string) =>
  (await db.select().from(memberProfile).where(eq(memberProfile.memberId, memberId)))[0];

/** The signed-in member's own profile: there is no id to pass in. */
export async function getOwnProfile(db: Database, actor: Actor) {
  if (!(await may(db, actor, 'own_profile:view'))) return null;
  const [own] = await db
    .select({ id: member.id })
    .from(member)
    .where(eq(member.userId, actor.userId));
  if (!own) return null;
  const row = await profileOf(db, own.id);
  const fields = fieldsOf(row);
  const [photo] = row?.photoFileId
    ? await db
        .select({ id: storedFile.id, status: storedFile.scanStatus })
        .from(storedFile)
        .where(and(eq(storedFile.id, row.photoFileId), isNull(storedFile.removedAt)))
    : [];
  const [asked] = await db
    .select({ id: memberRequest.id })
    .from(memberRequest)
    .where(
      and(
        eq(memberRequest.memberId, own.id),
        eq(memberRequest.kind, 'global_id'),
        isNull(memberRequest.settledAt),
      ),
    );
  const hasGlobalId = Boolean(asked) || (await openGlobalId(db, own.id)) !== undefined;
  const canEdit = await may(db, actor, 'own_profile:edit');
  return {
    memberId: own.id,
    fields,
    version: versionOfProfile(fields),
    /** `key` changes with the picture, so that a browser does not show the old one. */
    photo: photo ? { status: photo.status, key: photo.id.slice(0, 8) } : null,
    canEdit,
    tasks: canEdit
      ? profileTasks(fields, {
          hasPhoto: photo !== undefined && photo.status !== 'rejected',
          hasGlobalId,
        })
      : [],
  };
}
export type OwnProfile = NonNullable<Awaited<ReturnType<typeof getOwnProfile>>>;

/** Finds and locks the record of whoever is signed in. */
async function lockOwn(tx: Transaction, actor: Actor) {
  const [own] = await tx
    .select({ id: member.id })
    .from(member)
    .where(eq(member.userId, actor.userId));
  if (!own) throw new IdentityError('not_found');
  return lockMember(tx, own.id);
}
async function requireEdit(db: Database, actor: Actor) {
  if (!(await may(db, actor, 'own_profile:edit'))) throw new IdentityError('not_allowed');
  if (!(await withinLimit(db, 'saveProfile', actor.userId))) throw new IdentityError('too_many');
}

/** Saves the ordinary fields at once. Protected details are not fields here, so sending one does nothing. */
export async function updateOwnProfile(
  db: Database,
  actor: Actor,
  input: Record<string, unknown>,
): Promise<{ version: string } | { errors: ProfileErrors }> {
  await requireEdit(db, actor);
  const read = readProfile(input);
  if (!read.ok) return { errors: read.errors };
  const { fields } = read;
  return db.transaction(async (tx) => {
    const own = await lockOwn(tx, actor);
    // Asked again under the lock: a suspension may have come in between.
    if (!(await may(tx, actor, 'own_profile:edit'))) throw new IdentityError('not_allowed');
    const before = fieldsOf(await profileOf(tx, own.id));
    if (input.version !== versionOfProfile(before)) throw new IdentityError('changed');
    const changed = (Object.keys(fields) as (keyof ProfileFields)[]).filter(
      (name) => fields[name] !== before[name],
    );
    if (changed.length) {
      const values = {
        biography: fields.biography || null,
        coachingNiche: fields.coachingNiche || null,
        linkedinUrl: fields.linkedinUrl || null,
        phone: fields.phone || null,
        city: fields.city || null,
        region: fields.region || null,
        country: fields.country || null,
        birthday: fields.birthday || null,
        showInDirectory: fields.showInDirectory,
        showEmail: fields.showEmail,
        showPhone: fields.showPhone,
        updatedAt: new Date(),
      };
      await tx
        .insert(memberProfile)
        .values({ memberId: own.id, ...values })
        .onConflictDoUpdate({ target: memberProfile.memberId, set: values });
      // Which fields, never what they say.
      await audit(tx, actor.userId, own.id, 'profile.updated', {
        metadata: {
          fields: changed.join(' '),
          inDirectory: fields.showInDirectory,
          showsEmail: fields.showEmail,
          showsPhone: fields.showPhone,
        },
      });
    }
    return { version: versionOfProfile(fields) };
  });
}

/** Puts a new photo on the profile. It is shown once its check has passed. The old one is erased. */
export async function setOwnPhoto(db: Database, actor: Actor, input: unknown) {
  await requireEdit(db, actor);
  const { file } = parse(z.object({ file: z.uuid() }), input);
  await db.transaction(async (tx) => {
    const own = await lockOwn(tx, actor);
    const [found] = await tx
      .select({ id: storedFile.id })
      .from(storedFile)
      .where(
        and(
          eq(storedFile.id, file),
          eq(storedFile.kind, 'headshot'),
          eq(storedFile.uploadedBy, actor.userId),
          ne(storedFile.scanStatus, 'rejected'),
          isNull(storedFile.removedAt),
        ),
      );
    if (!found || (await tx.$count(memberProfile, eq(memberProfile.photoFileId, file))))
      throw new IdentityError('invalid_file');
    const old = (await profileOf(tx, own.id))?.photoFileId;
    await tx
      .insert(memberProfile)
      .values({ memberId: own.id, photoFileId: file })
      .onConflictDoUpdate({
        target: memberProfile.memberId,
        set: { photoFileId: file, updatedAt: new Date() },
      });
    if (old) await removeFile(tx, actor.userId, old, 'Replaced by the member');
    await audit(tx, actor.userId, own.id, 'profile.photo_added');
  });
}

export async function removeOwnPhoto(db: Database, actor: Actor) {
  await requireEdit(db, actor);
  await db.transaction(async (tx) => {
    const own = await lockOwn(tx, actor);
    const old = (await profileOf(tx, own.id))?.photoFileId;
    if (!old) return;
    await tx
      .update(memberProfile)
      .set({ photoFileId: null, updatedAt: new Date() })
      .where(eq(memberProfile.memberId, own.id));
    await removeFile(tx, actor.userId, old, 'Removed by the member');
    await audit(tx, actor.userId, own.id, 'profile.photo_removed');
  });
}
