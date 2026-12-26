/** Adds an invented file to the portal the way officers do, for the rehearsals. */
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { Database } from '../src/platform/database/client';

export const naira = (rows: number, amount: string) => ({
  stated_rows_NGN: String(rows),
  stated_amount_NGN: amount,
});
export const roles = [
  'membership_support',
  'membership_director',
  'finance_support',
  'finance_director',
] as const;

/** Loaded late, because the portal reads its settings when its code is loaded. */
export async function createImporter() {
  const [membership, schema, storages, uploads, checks, scanners] = await Promise.all([
    import('../src/modules/membership'),
    import('../src/platform/database/schema'),
    import('../src/platform/storage/storage'),
    import('../src/platform/files/upload'),
    import('../src/platform/files/check'),
    import('../src/platform/files/scanner'),
  ]);
  type Actor = Parameters<typeof membership.startImport>[1];
  type Source = keyof typeof membership.importSourceNames;
  type Step = {
    file: string;
    source: Source;
    fileDate: string;
    extra?: Record<string, string>;
    /** Who a possible duplicate is, by the Chapter ID a person confirmed. */
    same?: string;
    /** The Director says that every possible duplicate is a person of their own. */
    newPeople?: boolean;
    /** Where the invented file is, if not among those of the migration. */
    folder?: string;
    /** Leave a difference in money unexplained, as when nobody knows the reason. */
    unexplained?: boolean;
  };

  /** Four invented people, one for each part in the approvals. */
  const staff = Object.fromEntries(
    roles.map((role) => [
      role,
      {
        userId: randomUUID(),
        sessionId: 'rehearsal',
        roles: [role],
        mfaEnabled: true,
        mfaVerified: true,
        confirmedAt: new Date(),
        delegated: [],
      } satisfies Actor,
    ]),
  ) as unknown as Record<(typeof roles)[number], Actor>;
  const addStaff = async (db: Database) => {
    for (const role of roles) {
      const id = staff[role].userId;
      await db
        .insert(schema.user)
        .values({ id, name: `Invented ${role}`, email: `${id}@example.test`, emailVerified: true });
      await db.insert(schema.roleAssignment).values({ userId: id, role, grantReason: 'rehearsal' });
    }
  };

  async function load(target: Database, files: string, step: Step, text?: string) {
    const people = ['master_list', 'global_report', 'historic_form'].includes(step.source);
    const [adds, approves] = people
      ? [staff.membership_support, staff.membership_director]
      : [staff.finance_support, staff.finance_director];
    const storage = storages.createStorage({ STORAGE_MODE: 'local' }, files);
    const bytes = text
      ? new TextEncoder().encode(text)
      : new Uint8Array(
          readFileSync(`tests/fixtures/${step.folder ?? 'migration'}/${step.file}.csv`),
        );
    const kind = people ? 'import_source' : 'history_source';
    const name = `${step.file}.csv`;
    const file = await uploads.receiveUpload(target, adds, { kind, name, bytes }, storage);
    if (!file.ok) throw new Error(file.problem);
    const scanner = scanners.createScanner({ SCAN_MODE: 'local' });
    await checks.createFileCheck(target, storage, scanner)(file);
    const reference = await membership.startImport(target, adds, {
      file: file.fileId,
      source: step.source,
      versionLabel: step.file,
      fileDate: step.fileDate,
    });
    const see = async (list: 'duplicate' | '' = '', actor = adds) =>
      (await membership.getImport(target, actor, { reference, list, page: 1 }, storage))!;
    const form = async (more: object) => ({
      reference,
      version: (await see()).version,
      reason: 'Rehearsal with invented files',
      ...more,
    });
    const { matching, id } = await see();
    const columns = Object.fromEntries(
      matching!.fields.map((field) => [`column_${field.name}`, field.chosen]),
    );
    await membership.matchColumns(
      target,
      adds,
      await form({ ...columns, dateFormat: 'dmy', ...step.extra }),
      storage,
    );
    await membership.createImportRun(target, storage)({ importId: id });
    if (step.same || step.newPeople)
      for (const row of (await see('duplicate')).rows) {
        const who = row.candidates.find((one) => one.person.chapterId === step.same);
        await membership.decideRow(
          target,
          staff.membership_director,
          await form({
            row: row.id,
            choice: step.newPeople ? 'new_person' : `same_person:${who!.memberId}`,
          }),
        );
      }
    const before = await see();
    if (before.money && !before.money.agrees && !step.unexplained)
      await membership.explainDifference(target, adds, await form({}));
    if (!before.isInterim) await membership.approveImport(target, approves, await form({}));
    return see('', approves);
  }
  return { membership, schema, storages, uploads, staff, addStaff, load };
}
export type Importer = Awaited<ReturnType<typeof createImporter>>;
export type Step = Parameters<Importer['load']>[2];
