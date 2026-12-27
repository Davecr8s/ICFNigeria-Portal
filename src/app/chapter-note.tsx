/** Shown wherever somebody signs in or asks to join, because the two memberships are easy to confuse. */
export function ChapterNote({ onInk = false }: { onInk?: boolean }) {
  return (
    <p className={onInk ? 'text-white' : 'text-muted'}>
      This portal is for ICF Nigeria chapter membership. It is separate from ICF Global membership,
      which you hold and renew with ICF Global.
    </p>
  );
}
