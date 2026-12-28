'use client';
import {
  useEffect,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
} from 'react';
import { buttonClass } from '@/ui/button';
import { Icon } from '@/ui/icons';
import { PageLink } from '../navigation';
import { longest, shortest, type Result } from './engine';
import { countOf, NothingFound, ResultList } from './results';

const waitMs = 250;
const shown = 6;
type State =
  | { kind: 'idle' | 'loading' | 'error' | 'busy' }
  | { kind: 'done'; results: Result[]; total: number };

/** The search icon, and the panel that it opens below both rows. Before scripts load, the icon leads to `/search`. */
export function SearchBox() {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const icon = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    if (!open) return;
    const pressed = (event: PointerEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', pressed);
    return () => document.removeEventListener('pointerdown', pressed);
  }, [open]);

  const close = () => {
    setOpen(false);
    icon.current?.focus();
  };
  const onIcon = (event: MouseEvent) => {
    // A new tab is still possible.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    setOpen(!open);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || !open) return;
    event.preventDefault();
    close();
  };
  const onBlur = ({ relatedTarget }: FocusEvent) => {
    if (relatedTarget && !box.current?.contains(relatedTarget)) setOpen(false);
  };

  return (
    <div ref={box} onKeyDown={onKeyDown} onBlur={onBlur}>
      <PageLink
        ref={icon}
        href="/search"
        onClick={onIcon}
        aria-expanded={open}
        aria-controls={open ? 'website-search' : undefined}
        className="bg-indigo hover:bg-indigo-dark aria-expanded:bg-indigo-dark grid size-11 place-items-center rounded-full text-white transition-colors forced-colors:border"
      >
        <span className="sr-only">Search</span>
        <svg
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          aria-hidden="true"
          className="size-5"
        >
          <path d="M14 8.5a5.5 5.5 0 11-11 0 5.5 5.5 0 0111 0zM12.5 12.5L17 17" />
        </svg>
      </PageLink>
      {open && <Panel close={close} leave={() => setOpen(false)} />}
    </div>
  );
}

function Panel({ close, leave }: { close: () => void; leave: () => void }) {
  const [asked, setAsked] = useState({ words: '', waitMs: 0 });
  const [state, setState] = useState<State>({ kind: 'idle' });
  const panel = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const words = asked.words.trim();

  useEffect(() => input.current?.focus(), []);
  // Waits until the typing pauses. New words, or closing, cancel what is still on its way.
  useEffect(() => {
    const query = asked.words.trim();
    if (query.length < shortest) return;
    const stop = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/search/results?q=${encodeURIComponent(query)}`, {
          signal: stop.signal,
        });
        // The words were only signs, such as "??".
        if (response.status === 400) return setState({ kind: 'done', results: [], total: 0 });
        if (!response.ok) return setState({ kind: response.status === 429 ? 'busy' : 'error' });
        const answer = await response.json();
        if (!stop.signal.aborted) setState({ kind: 'done', ...answer });
      } catch {
        if (!stop.signal.aborted) setState({ kind: 'error' });
      }
    }, asked.waitMs);
    return () => {
      clearTimeout(timer);
      stop.abort();
    };
  }, [asked]);

  const ask = (next: string, waitMs: number) => {
    setAsked({ words: next, waitMs });
    setState({ kind: next.trim().length < shortest ? 'idle' : 'loading' });
  };
  /** Up and down move through the results. Safari does not reach links with Tab unless it is told to. */
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const stops = [
      input.current!,
      ...panel.current!.querySelectorAll<HTMLElement>('[data-results] a'),
    ];
    const at = stops.indexOf(document.activeElement as HTMLElement);
    const next = stops[at + (event.key === 'ArrowDown' ? 1 : -1)];
    if (at < 0) return;
    event.preventDefault();
    next?.focus();
  };

  return (
    <div
      id="website-search"
      role="search"
      aria-label="Website"
      ref={panel}
      onKeyDown={onKeyDown}
      className="website-search bg-graphite/80 absolute inset-x-0 top-full"
    >
      <div
        className={`px-gutter relative flex h-full flex-col items-center justify-center ${
          // A phone needs the room below, where its keyboard is. A larger screen shows answers under the field.
          state.kind === 'idle' ? '' : 'gap-4 max-lg:justify-start max-lg:pt-16 max-lg:pb-5'
        }`}
      >
        <form
          action="/search"
          onSubmit={(event) => {
            event.preventDefault();
            ask(asked.words, 0);
          }}
          className="w-full max-w-[86.4rem]"
        >
          <label htmlFor="website-search-words" className="sr-only">
            Search the website
          </label>
          <div className="relative">
            {/* Two lines, because a phone would cut the words of the field short. */}
            {!asked.words && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 grid content-center px-4 text-center leading-snug text-white/85 sm:hidden"
              >
                <span>What are you looking for?</span>
                <span className="text-sm">Search all of icfnigeria.org</span>
              </span>
            )}
            <input
              ref={input}
              id="website-search-words"
              name="q"
              type="text"
              inputMode="search"
              enterKeyHint="search"
              autoComplete="off"
              maxLength={longest}
              placeholder="What are you looking for? Search all of icfnigeria.org"
              value={asked.words}
              onChange={(event) => ask(event.target.value, waitMs)}
              className="rounded-control border-ink/50 bg-ink/50 focus-visible:outline-ink/50 min-h-14 w-full border px-4 text-center text-base text-white caret-white placeholder:text-white/85 placeholder:opacity-100 max-sm:min-h-16 max-sm:placeholder:text-transparent sm:text-lg"
            />
          </div>
          <button
            type="button"
            onClick={close}
            className="hover:bg-graphite rounded-control website-search-close absolute top-3 grid size-11 place-items-center text-white transition-colors focus-visible:outline-white"
          >
            <span className="sr-only">Close search</span>
            <Icon name="close" className="size-6" />
          </button>
        </form>
        {/* The answers stand on white: words straight on a see-through panel would be hard to read. */}
        <div
          className={
            state.kind === 'idle'
              ? ''
              : 'website-answers rounded-panel min-h-0 w-full max-w-[86.4rem] overflow-y-auto overscroll-contain bg-white px-4 py-3 shadow-lg md:px-6 md:py-4 lg:inset-x-gutter lg:absolute lg:top-[calc(50%+2.75rem)] lg:mx-auto lg:w-auto'
          }
        >
          <div role="status" className="text-muted empty:sr-only">
            {state.kind === 'loading' && 'Searching…'}
            {state.kind === 'done' && (state.total ? countOf(state.total) : <NothingFound />)}
          </div>
          <div role="alert" className="empty:sr-only">
            {(state.kind === 'error' || state.kind === 'busy') && (
              <div className="grid justify-items-start gap-3">
                <p>
                  {state.kind === 'busy'
                    ? 'That was a lot of searches. Wait a minute, then try again.'
                    : 'Search is not working at the moment. Check your connection and try again.'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    ask(asked.words, 0);
                    input.current?.focus();
                  }}
                  className={buttonClass('secondary')}
                >
                  Try again
                </button>
              </div>
            )}
          </div>
          {state.kind === 'done' && state.total > 0 && (
            <div
              data-results
              className="-mx-3 mt-2"
              onClick={(event) => {
                if ((event.target as Element).closest('a')) leave();
              }}
            >
              <ResultList results={state.results.slice(0, shown)} />
              {state.total > shown && (
                <a
                  href={`/search?q=${encodeURIComponent(words)}`}
                  className="text-indigo mx-3 mt-2 inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
                >
                  See all {state.total} results
                </a>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
