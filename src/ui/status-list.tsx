import { Chip } from './status';

/** Names what a page will report. Never use it to stand in for a zero. */
export function StatusList({ items, status }: { items: string[]; status: string }) {
  return (
    <ul>
      {items.map((item) => (
        <li
          key={item}
          className="border-line flex min-h-12 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t py-2 first:border-t-0"
        >
          <span className="text-ink font-medium">{item}</span>
          <Chip tone="neutral">{status}</Chip>
        </li>
      ))}
    </ul>
  );
}
