import type { ReactNode } from 'react';
import { Icon, type IconName } from './icons';

const kinds = {
  empty: { icon: 'dash', color: 'text-muted' },
  pending: { icon: 'clock', color: 'text-warning' },
  notOpen: { icon: 'info', color: 'text-indigo' },
  error: { icon: 'warning', color: 'text-danger' },
} satisfies Record<string, { icon: IconName; color: string }>;

/**
 * What a page shows instead of content. Choose honestly: `empty` means we looked and found nothing,
 * `pending` means someone is working on it, `notOpen` means the feature does not exist yet, and
 * `error` means we could not find out. Use Skeleton while loading.
 */
export function PageState({
  kind,
  title,
  children,
  action,
}: {
  kind: keyof typeof kinds;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div
      role={kind === 'error' ? 'alert' : undefined}
      data-state={kind}
      className="border-line rounded-panel flex gap-4 border bg-white p-5 md:p-6"
    >
      <Icon name={kinds[kind].icon} className={`mt-0.5 size-6 ${kinds[kind].color}`} />
      <div className="grid justify-items-start gap-2">
        <p className="text-ink font-bold">{title}</p>
        {children && <div className="max-w-prose">{children}</div>}
        {action && <div className="mt-2">{action}</div>}
      </div>
    </div>
  );
}
