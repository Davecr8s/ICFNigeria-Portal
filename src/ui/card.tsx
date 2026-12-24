import type { ReactNode } from 'react';

export function Card({
  title,
  status,
  children,
  action,
}: {
  title: string;
  status?: ReactNode;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className="border-line rounded-panel flex flex-col gap-4 border bg-white p-5 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-heading">{title}</h3>
        {status}
      </div>
      <div className="grow">{children}</div>
      {action && <div>{action}</div>}
    </section>
  );
}
