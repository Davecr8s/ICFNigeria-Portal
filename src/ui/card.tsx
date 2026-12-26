import type { ReactNode } from 'react';

export function Card({
  title,
  level: Heading = 'h2',
  status,
  children,
  action,
}: {
  title: string;
  /** Use h3 when the card sits under another heading. */
  level?: 'h2' | 'h3';
  status?: ReactNode;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className="border-line rounded-panel flex flex-col gap-4 border bg-white p-5 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Heading className="text-heading min-w-0">{title}</Heading>
        {status}
      </div>
      <div className="grow">{children}</div>
      {action && <div>{action}</div>}
    </section>
  );
}
