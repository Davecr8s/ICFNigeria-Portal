/** Beside content that ICF Nigeria has not approved. Such content never reaches production, so neither does this. */
export function Draft({ className = '' }: { className?: string }) {
  return (
    <span
      className={`border-warning text-warning bg-warning-soft inline-block border px-2 py-0.5 text-xs font-semibold ${className}`}
    >
      Draft, not approved
    </span>
  );
}
