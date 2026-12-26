import path from 'node:path';

/** What the last backup did. Times and sizes only. */
export type BackupStatus = {
  triedAt: string;
  /** The moment that the last good one holds. */
  goodAt?: string;
  id?: string;
  bytes?: number;
  seconds?: number;
  problem?: 'failed' | 'files_missing' | null;
};
export const statusFile = (directory: string, environment: string) =>
  path.join(directory, `${environment}-status.json`);
