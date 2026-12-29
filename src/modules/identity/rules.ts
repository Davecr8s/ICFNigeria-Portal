import type {
  chapterStatuses,
  globalStatusCheck,
  memberRequestKinds,
} from '@/platform/database/schema';

export type ChapterStatus = (typeof chapterStatuses)[number];
export type RequestKind = (typeof memberRequestKinds)[number];

/**
 * DRAFT until ICF Nigeria answers D28: the steps that people may ask for. Every other step belongs to a
 * payment, a term, an application or a merge, and cannot be asked for here.
 */
const manualSteps: Partial<Record<ChapterStatus, readonly ChapterStatus[]>> = {
  active: ['suspended', 'closed'],
  suspended: ['active', 'closed'],
  lapsed: ['closed'],
};
export const statusChoices = (from: ChapterStatus) => manualSteps[from] ?? [];
/** What the super admin may ask for too (decision 53). Lifting a suspension stays with the Membership Director. */
export const endingSteps = ['suspended', 'closed'] as const satisfies readonly ChapterStatus[];

/** Why a step cannot be asked for, so that the answer is useful. */
export function refusedStep(
  from: ChapterStatus,
  to: ChapterStatus,
): 'needs_payment' | 'not_possible' | null {
  if (statusChoices(from).includes(to)) return null;
  return to === 'active' && (from === 'pending' || from === 'lapsed')
    ? 'needs_payment'
    : 'not_possible';
}

export type GlobalFinding = Pick<
  typeof globalStatusCheck.$inferSelect,
  'status' | 'validUntil' | 'reportDate' | 'source' | 'recordedAt'
>;

/** What evidence of a given day shows. Without an end date it is not plain, so it is never called valid. */
export const statusFromEvidence = (validUntil: string | null, evidenceOn: string) =>
  !validUntil ? 'unclear' : validUntil >= evidenceOn ? 'valid' : 'expired';

/** The newest finding, read today: a date that has passed is no longer valid, whatever the report said then. */
export function globalStatusNow(
  finding: GlobalFinding | undefined,
  today: string,
): GlobalFinding['status'] {
  if (!finding) return 'not_claimed';
  return finding.status === 'valid' && finding.validUntil && finding.validUntil < today
    ? 'expired'
    : finding.status;
}

/** One side of a possible merge, with only what the decision needs. */
export interface MergeSide {
  chapterId: string | null;
  chapterStatus: ChapterStatus;
  userId: string | null;
  verifiedGlobalId: string | null;
  claimedGlobalIds: readonly (string | null)[];
  /** This record was joined to another one. */
  joined: boolean;
  /** Other records were joined to this one. */
  hasJoined: boolean;
}

/** Why two records may not be joined yet. Anything here holds the request, whoever asks for it. */
export function mergeHolds(
  kept: MergeSide,
  duplicate: MergeSide,
  basis: string | null,
  hasFile: boolean,
): string[] {
  const idsOf = (side: MergeSide) =>
    [side.verifiedGlobalId, ...side.claimedGlobalIds].flatMap((id) =>
      id ? [id.trim().toUpperCase()] : [],
    );
  // At least one of the two must be verified. Two claims are only what somebody typed.
  const sharedId =
    (kept.verifiedGlobalId !== null && idsOf(duplicate).includes(kept.verifiedGlobalId)) ||
    (duplicate.verifiedGlobalId !== null && idsOf(kept).includes(duplicate.verifiedGlobalId));
  return [
    ...(kept.joined || duplicate.joined || duplicate.hasJoined ? ['already_joined'] : []),
    ...(kept.chapterId && duplicate.chapterId ? ['both_chapter_ids'] : []),
    ...(!kept.chapterId && duplicate.chapterId ? ['keep_the_other'] : []),
    ...(!duplicate.joined && duplicate.chapterStatus !== 'pending' ? ['both_were_members'] : []),
    ...(kept.verifiedGlobalId &&
    duplicate.verifiedGlobalId &&
    kept.verifiedGlobalId !== duplicate.verifiedGlobalId
      ? ['different_global_ids']
      : []),
    ...(kept.userId && duplicate.userId ? ['both_accounts'] : []),
    ...(basis === 'name_or_email' ? ['name_or_email_only'] : []),
    ...(basis === 'document' && !hasFile ? ['document_missing'] : []),
    ...(basis === 'global_id' && !sharedId ? ['no_shared_global_id'] : []),
  ];
}
