/** Holds the space of loading content. Screen readers hear the label once. */
export function Skeleton({ label, lines = 3 }: { label: string; lines?: number }) {
  return (
    <div role="status" className="grid gap-3">
      <span className="sr-only">{label}</span>
      {Array.from({ length: lines }, (_, index) => (
        <span
          key={index}
          aria-hidden="true"
          className="bg-line rounded-control h-4 animate-pulse last:w-2/3 forced-colors:border"
        />
      ))}
    </div>
  );
}
