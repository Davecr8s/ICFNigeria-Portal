import type { getChangeHistory } from '@/modules/governance';

type Change = Awaited<ReturnType<typeof getChangeHistory>>['rows'][number];

/** `role.removal_reviewed` becomes "Role: removal reviewed", as in the audit history of the portal. */
export function changeWords(action: string) {
  const words = action.replace('.', ': ').replaceAll('_', ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** `article:icw-2025` becomes "icw 2025", because its kind stands before it. A new draft has only a number. */
const addressWords = (id: string) => {
  const address = id.slice(id.indexOf(':') + 1);
  return address.startsWith('new-') ? 'not published yet' : address.replaceAll('-', ' ');
};

/** The person it was about, or the kind of record with the start of its number. */
export const changeTarget = ({ target, targetType, targetId }: Change) =>
  target ??
  (targetId.includes(':')
    ? `${targetType.replaceAll('_', ' ')}: ${addressWords(targetId)}`
    : `${targetType.replaceAll('_', ' ')} ${targetId.length > 30 ? targetId.slice(0, 8) : targetId.replaceAll('_', ' ')}`);
