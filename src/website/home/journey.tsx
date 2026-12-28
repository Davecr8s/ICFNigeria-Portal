import type { ReactNode } from 'react';

/**
 * The way to membership, as the portal does it: an ICF Global ID is not required, and nobody pays before approval.
 * If those rules change, change these words with them. `JoiningSteps` tells the same in three steps.
 */
export const journey = {
  id: 'membership-journey',
  heading: 'How to Become a Member of ICF Nigeria Charter Chapter',
  steps: [
    ['Create Your Account', 'Register with your email address.'],
    [
      'Apply for Membership',
      'Send your details and documents. Add your ICF Global ID if you have one.',
    ],
    [
      'Get Approved, Then Pay',
      'The Membership team checks your application. If you are approved, you receive an invoice.',
    ],
    ['Get Onboarded', 'Your membership starts once your payment is confirmed.'],
  ],
  /** Below the button of the section of the portal. */
  note: 'No ICF Global ID? You can still apply.',
} as const;

const icons: ReactNode[] = [
  // Identification card
  <>
    <rect x="5" y="11" width="38" height="26" rx="3" />
    <circle cx="16" cy="21" r="4" />
    <path d="M9.5 31.5c1-4 3.5-5.5 6.5-5.5s5.5 1.5 6.5 5.5M28 20h10M28 27h7" />
  </>,
  // Application form with a pen
  <>
    <path d="M35 21V8a3 3 0 00-3-3H11a3 3 0 00-3 3v32a3 3 0 003 3h12" />
    <path d="M15 14h13M15 21h13M15 28h7M28 43l1.5-6.5L39 27l5 5-9.5 9.5z" />
  </>,
  // Approved document and payment card
  <>
    <path d="M33 20V8a3 3 0 00-3-3H10a3 3 0 00-3 3v29a3 3 0 003 3h6" />
    <path d="M13 15l4 4 8-8" />
    <rect x="21" y="26" width="23" height="16" rx="2.5" />
    <path d="M21 32h23M26 37h5" />
  </>,
  // Verified member
  <>
    <circle cx="20" cy="15" r="8" />
    <path d="M5 42c1-10 7-14.5 15-14.5 3 0 5.5.6 7.7 1.8" />
    <circle cx="35" cy="35" r="8" />
    <path d="M31.5 35l2.5 2.5 4.5-5" />
  </>,
];

/** A short overview. The section of the portal further up keeps `#how-to-join`. */
export function Journey() {
  const { id, heading, steps } = journey;
  return (
    <section
      id={id}
      aria-labelledby={`${id}-heading`}
      className="on-ink bg-indigo-dark text-white print:bg-white print:text-black"
    >
      <div className="px-gutter mx-auto max-w-7xl pt-14 pb-10 md:pt-16 md:pb-12">
        <h2
          id={`${id}-heading`}
          className="font-display max-w-3xl text-4xl leading-none font-black tracking-tight text-balance md:text-5xl"
        >
          {heading}
        </h2>
        <ol className="mt-10 grid gap-x-10 gap-y-8 sm:grid-cols-2 md:mt-14 lg:grid-cols-4">
          {steps.map(([name, words], at) => (
            <li key={name} className="flex flex-wrap items-start gap-x-5 gap-y-3 sm:block">
              <div className="flex items-center gap-5">
                <svg
                  viewBox="0 0 48 48"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  className="text-cyan size-14 shrink-0 lg:size-16"
                >
                  {icons[at]}
                </svg>
                {/* Leads to the next step. */}
                {at < steps.length - 1 && (
                  <span aria-hidden="true" className="hidden h-px flex-1 bg-white/40 lg:block" />
                )}
              </div>
              <div className="min-w-0 flex-1 basis-48 wrap-anywhere sm:mt-2">
                {/* The list already counts for people who listen to the page. */}
                <p aria-hidden="true" className="text-cyan font-semibold">
                  0{at + 1}
                </p>
                <h3 className="font-display mt-1 text-xl leading-snug font-bold">{name}</h3>
                <p className="mt-2 max-w-sm text-pretty">{words}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
