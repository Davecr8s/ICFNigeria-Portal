export type ReleaseFacts = {
  environment: 'staging' | 'production';
  /** The commit that would go out, and the one that the approval names. */
  commit: string;
  approvedCommit?: string;
  approvedBy?: string;
  /** Changes that are in no commit. */
  uncommitted: number;
  migrationProblems: number;
  /** False only for a server that never ran the portal. */
  hasRecords: boolean;
  /** Of the last whole backup, in hours. */
  backupHours?: number;
  /** The go or no-go of the release: see tests/release. */
  readiness: 'Go' | 'No-go';
};

/** Every reason against a release. It never releases anything: an empty list lets a person go on. */
export function reasonsAgainst(facts: ReleaseFacts): string[] {
  const { commit, approvedCommit, approvedBy, backupHours } = facts;
  const production = facts.environment === 'production';
  return [
    !approvedBy?.trim() && 'Nobody is named who approved it (RELEASE_APPROVED_BY)',
    (!approvedCommit || !/^[0-9a-f]{40}$/.test(approvedCommit) || approvedCommit !== commit) &&
      'The approval is not for this commit (RELEASE_COMMIT)',
    facts.uncommitted > 0 && `${facts.uncommitted} files have changes that are in no commit`,
    facts.migrationProblems > 0 && 'A change to the database was not reviewed',
    facts.hasRecords &&
      !(backupHours !== undefined && backupHours >= 0 && backupHours <= 2) &&
      'There is no whole backup of the last two hours',
    production && facts.readiness !== 'Go' && 'The go/no-go checklist says No-go',
  ].filter((reason): reason is string => Boolean(reason));
}
