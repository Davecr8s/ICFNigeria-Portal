import { useId, type ComponentProps } from 'react';

export function Field({ label, ...props }: ComponentProps<'input'> & { label: string }) {
  const id = useId();
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-ink font-semibold">
        {label}
      </label>
      <input
        {...props}
        id={id}
        className="rounded-control border-control text-ink min-h-11 border bg-white px-3"
      />
    </div>
  );
}
