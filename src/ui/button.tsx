import type { ComponentProps } from 'react';

const base =
  'inline-flex min-h-11 items-center justify-center rounded-control px-5 font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60';
const variants = {
  primary: 'bg-teal text-white hover:bg-teal-dark',
  secondary: 'border border-control bg-white text-ink hover:bg-paper',
};

export function buttonClass(variant: keyof typeof variants = 'primary') {
  return `${base} ${variants[variant]}`;
}

export function Button({
  variant,
  className = '',
  ...props
}: ComponentProps<'button'> & { variant?: keyof typeof variants }) {
  return <button {...props} className={`${buttonClass(variant)} ${className}`} />;
}
