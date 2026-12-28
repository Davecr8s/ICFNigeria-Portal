'use client';
import { useSyncExternalStore } from 'react';
import { Button } from '@/ui/button';

const small = 'icf-phone-width';
const never = () => () => undefined;

/** Says that this is not the real page, and shows it at the width of a phone in a window of its own. */
export function PreviewBar({ what, back }: { what: string; back: string }) {
  const inSmall = useSyncExternalStore(
    never,
    () => window.name === small,
    () => false,
  );
  return (
    <aside aria-label="Preview" className="bg-warning-soft border-warning border-b-2 print:hidden">
      <div className="px-gutter mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-3 py-3">
        <p>
          <strong className="text-ink">Preview.</strong> {what}
        </p>
        {!inSmall && (
          <div className="flex flex-wrap items-center gap-3">
            <span className="max-md:hidden">
              <Button
                variant="secondary"
                onClick={() =>
                  window.open(window.location.href, small, 'popup,width=390,height=800')?.focus()
                }
              >
                Show at phone width
              </Button>
            </span>
            <a
              href={back}
              className="text-indigo hover:text-indigo-dark inline-block py-2 font-semibold underline underline-offset-4"
            >
              Back to the editor
            </a>
          </div>
        )}
      </div>
    </aside>
  );
}
