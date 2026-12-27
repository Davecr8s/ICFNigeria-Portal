import type { ComponentProps } from 'react';

const base =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-control px-5 py-2 text-center font-semibold transition-colors disabled:cursor-not-allowed disabled:border-transparent disabled:bg-line disabled:text-muted aria-disabled:cursor-wait aria-disabled:border-transparent aria-disabled:bg-line aria-disabled:text-muted forced-colors:border';
const variants = {
  primary: 'bg-indigo text-white hover:bg-indigo-dark active:bg-ink',
  secondary: 'border border-control bg-white text-ink hover:border-ink active:bg-line',
  quiet:
    'text-indigo underline underline-offset-4 hover:text-indigo-dark active:text-ink disabled:no-underline',
  danger: 'bg-danger text-white hover:bg-danger-dark active:bg-ink',
  quietOnInk: 'text-white underline underline-offset-4 hover:text-cyan disabled:no-underline',
  onInk: 'bg-cyan text-ink hover:bg-white active:bg-line',
};

export type ButtonVariant = keyof typeof variants;

export function buttonClass(variant: ButtonVariant = 'primary') {
  return `${base} ${variants[variant]}`;
}

/** `busy` keeps the button in place while something is sent. A disabled one would lose the keyboard's position. */
export function Button({
  variant,
  busy = false,
  className = '',
  type = 'button',
  ...props
}: ComponentProps<'button'> & { variant?: ButtonVariant; busy?: boolean }) {
  return (
    <button
      {...props}
      {...(busy && { 'aria-disabled': true, onClick: (event) => event.preventDefault() })}
      type={type}
      className={`${buttonClass(variant)} ${className}`}
    />
  );
}
