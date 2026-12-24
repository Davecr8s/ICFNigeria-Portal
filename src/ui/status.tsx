import type { ReactNode } from 'react';
import { Icon, type IconName } from './icons';

const tones = {
  success: { color: 'border-success bg-success-soft text-success', icon: 'check' },
  warning: { color: 'border-warning bg-warning-soft text-warning', icon: 'warning' },
  danger: { color: 'border-danger bg-danger-soft text-danger', icon: 'blocked' },
  info: { color: 'border-info bg-info-soft text-info', icon: 'info' },
  neutral: { color: 'border-control bg-white text-body', icon: 'dash' },
} satisfies Record<string, { color: string; icon: IconName }>;

export type Tone = keyof typeof tones;

/** A status label. The words and icon carry the meaning; colour only supports them. */
export function Chip({ tone, icon, children }: { tone: Tone; icon?: IconName; children: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-control border px-2 py-0.5 text-sm font-semibold wrap-normal ${tones[tone].color}`}
    >
      <Icon name={icon ?? tones[tone].icon} className="size-4" />
      {children}
    </span>
  );
}

/** For a message that appears after an action, place it inside an element with role="alert" or "status". */
export function Alert({
  tone,
  title,
  children,
}: {
  tone: Tone;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className={`rounded-panel flex gap-3 border p-4 ${tones[tone].color}`}>
      <Icon name={tones[tone].icon} className="mt-0.5 size-5" />
      <div className="grid min-w-0 gap-1">
        <p className="font-bold">{title}</p>
        {children && <div className="text-body">{children}</div>}
      </div>
    </div>
  );
}
