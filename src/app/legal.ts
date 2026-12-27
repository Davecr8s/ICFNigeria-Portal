import type { Env } from '@/platform/config/env';

/** A list, words that only ICF Nigeria can supply, or a paragraph. */
export type LegalPart = string | { list: string[] } | { open: string };
export type LegalSection = { title: string; parts: LegalPart[] };

/** Filled in only once ICF Nigeria approved the exact words in writing. See docs/decisions/0045. */
export type Approval = { by: string; on: string; version: string } | null;
export const approvals: Record<'terms' | 'privacy', Approval> = { terms: null, privacy: null };

/** Draft words may be read and discussed everywhere except where they would look binding. */
export const mayShow = ({ APP_ENV }: Pick<Env, 'APP_ENV'>, approval: Approval) =>
  approval !== null || APP_ENV !== 'production';

export const anchorOf = (title: string) =>
  title
    .toLowerCase()
    .replace(/[^a-z]+/g, '-')
    .replace(/^-|-$/g, '');
