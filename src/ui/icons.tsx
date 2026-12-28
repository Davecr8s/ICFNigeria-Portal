const paths = {
  check: 'M4 10.5l4 4 8-9',
  clock: 'M10 5.5V10l3 2M17.5 10a7.5 7.5 0 11-15 0 7.5 7.5 0 0115 0z',
  warning: 'M10 7.5v4M10 14.2v.1M10 2.5l8 14.5H2z',
  blocked: 'M4.7 4.7l10.6 10.6M17.5 10a7.5 7.5 0 11-15 0 7.5 7.5 0 0115 0z',
  info: 'M10 9v5M10 6v.1M17.5 10a7.5 7.5 0 11-15 0 7.5 7.5 0 0115 0z',
  dash: 'M5 10h10',
  close: 'M5 5l10 10M15 5L5 15',
  menu: 'M3 5.5h14M3 10h14M3 14.5h14',
  left: 'M12.5 4l-6 6 6 6',
  right: 'M7.5 4l6 6-6 6',
  eye: 'M1.8 10S4.8 4.5 10 4.5 18.2 10 18.2 10 15.2 15.5 10 15.5 1.8 10 1.8 10zM12.5 10a2.5 2.5 0 11-5 0 2.5 2.5 0 015 0z',
  eyeOff:
    'M1.8 10S4.8 4.5 10 4.5 18.2 10 18.2 10 15.2 15.5 10 15.5 1.8 10 1.8 10zM12.5 10a2.5 2.5 0 11-5 0 2.5 2.5 0 015 0zM3.5 16.5l13-13',
};

export type IconName = keyof typeof paths;

/** Decorative: always place it beside text, or name the button that holds it. */
export function Icon({ name, className = 'size-5' }: { name: IconName; className?: string }) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <path d={paths[name]} />
    </svg>
  );
}
