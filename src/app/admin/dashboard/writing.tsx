'use client';
import { unstable_rethrow } from 'next/navigation';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/ui/button';
import { Dialog } from '@/ui/dialog';
import { Field } from '@/ui/field';
import { Alert, Chip } from '@/ui/status';
import type { SubjectId } from '@/modules/website';
import {
  discardAction,
  publishAction,
  restoreAction,
  saveDraftAction,
  withdrawAction,
  type Refused,
} from './pages/actions';
import type { EditorNews } from './news';

export type { EditorNews };

export type EditorVersion = {
  version: number;
  note: string | null;
  when: string;
  by: string | null;
  /** An article or album was taken off the website with it. */
  withdrawn?: boolean;
};
/** What an article or album has beyond a page or a list. */
export type PieceState = {
  what: 'article' | 'album';
  state: 'new' | 'shown' | 'withdrawn';
  /** All articles or albums, to go to when nothing of this one is left. */
  all: string;
};

const newsWords: Record<EditorNews, string> = {
  published: 'Published. Visitors read these words now.',
  restored: 'The earlier words are back as a draft. Publish them when you are ready.',
  discarded: 'The draft is gone. These are the words that visitors read.',
  withdrawn: 'It is off the website. Publish it to bring it back at the same address.',
};
const lost =
  'We could not tell whether this worked. Check your connection and try again. Your words are still here.';
const leave = 'You have words here that are not saved. Leave without saving them?';
/** The place of a field, as a refusal names it, on the page. */
export const idOf = (name: string) => `field-${name}`;
/** Where a field gets its message, when the server refused it. */
const fieldWords: Partial<Record<Refused['code'], string>> = {
  missing: 'Fill this in.',
  long: 'This is too long.',
  link: 'A link in here is not allowed.',
  own_page: 'A link in here leads to a page that does not exist.',
  invalid_input: 'This cannot be used.',
  number: 'Use only a whole number, as in the hint.',
  price: 'This has to be higher than the price. Leave it empty if there was no higher one.',
  picture:
    'This picture is still being checked, or it was erased. Wait a moment, or choose another.',
};

/** What the fields inside get. */
export type WritingTools<Content> = {
  change: (update: (before: Content) => Content) => void;
  errorOf: (place: string) => string | undefined;
  /** The places that the server refused. */
  wrong: string[];
};
// Every editor puts in and takes out its own kind of content.
const Tools = createContext<WritingTools<never> | null>(null);
export const useWriting = <Content,>() => useContext(Tools) as unknown as WritingTools<Content>;

/**
 * Around the fields of one page or one list: saving, preview, publishing, earlier versions, and the warning before unsaved
 * work is lost. The server checks everything again.
 */
export function Writing<Content extends object>({
  page,
  here,
  address,
  words,
  base: firstBase,
  news,
  draft,
  versions,
  piece,
  children,
}: {
  page: SubjectId;
  /** The address of this editor. */
  here: string;
  /** Where visitors see it. */
  address: string;
  words: Content;
  base: string;
  news?: EditorNews;
  /** Who saved the draft and when, if there is one. */
  draft?: string;
  versions: EditorVersion[];
  piece?: PieceState;
  children: ReactNode;
}) {
  const typed = useRef<Content>(words);
  const base = useRef(firstBase);
  const unsaved = useRef(false);
  const [status, setStatus] = useState(
    draft ??
      (piece?.state === 'new'
        ? 'New. Nothing is saved yet.'
        : piece?.state === 'withdrawn'
          ? `Visitors do not see this ${piece.what}.`
          : 'No draft. These are the words that visitors read.'),
  );
  const [hasDraft, setHasDraft] = useState(Boolean(draft));
  const [refused, setRefused] = useState<
    Refused | { error: string; fields: string[]; code?: never }
  >();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [reason, setReason] = useState('');
  const newsRef = useRef<HTMLDivElement>(null);

  useEffect(() => newsRef.current?.focus(), []);
  // Only once the message is there: an entry of a list opens for it first.
  useEffect(() => {
    const first = refused?.fields[0];
    if (first) document.getElementById(idOf(first))?.focus();
  }, [refused]);
  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (unsaved.current) event.preventDefault();
    };
    // Links inside the dashboard change the page without unloading it, so the browser would not ask.
    const click = (event: MouseEvent) => {
      const link = (event.target as Element).closest?.('a[href]');
      if (!unsaved.current || !link || link.getAttribute('href')!.startsWith('#')) return;
      if (link.getAttribute('target') === '_blank' || event.ctrlKey || event.metaKey) return;
      if (window.confirm(leave)) unsaved.current = false;
      else {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener('beforeunload', beforeUnload);
    document.addEventListener('click', click, true);
    return () => {
      window.removeEventListener('beforeunload', beforeUnload);
      document.removeEventListener('click', click, true);
    };
  }, []);

  function change(update: (before: Content) => Content) {
    typed.current = update(typed.current);
    if (!unsaved.current) {
      unsaved.current = true;
      setStatus('Not saved yet');
    }
  }

  function go(to: string) {
    unsaved.current = false;
    window.location.assign(to);
  }

  /** Runs one action at a time. Returns its result, or nothing when it was refused. */
  async function run<Result extends object>(work: () => Promise<Result | Refused>) {
    if (busy) return;
    setBusy(true);
    setRefused(undefined);
    try {
      const result = await work();
      if (!('error' in result)) return result as Result;
      setRefused(result);
    } catch (error) {
      unstable_rethrow(error);
      setRefused({ error: lost, fields: [] });
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    const sent = typed.current;
    const saved = await run(() => saveDraftAction({ page, base: base.current, words: sent }));
    if (!saved) return false;
    base.current = saved.base;
    setHasDraft(true);
    // Somebody may have gone on typing while it was being saved.
    unsaved.current = typed.current !== sent;
    const time = saved.savedAt.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    setStatus(
      unsaved.current ? 'Not saved yet' : `Draft saved at ${time}. Visitors do not see it.`,
    );
    return true;
  }

  const errorOf = (name: string) =>
    refused?.code && refused.fields.includes(name) ? fieldWords[refused.code] : undefined;

  return (
    <>
      {news && (
        <div ref={newsRef} tabIndex={-1} role="status" className="focus:outline-none">
          <Alert tone="success" title={newsWords[news]}>
            {news === 'published' && (
              <a href={address} className="text-indigo underline">
                See the page
              </a>
            )}
          </Alert>
        </div>
      )}
      <Tools
        value={{ change, errorOf, wrong: refused?.fields ?? [] } as unknown as WritingTools<never>}
      >
        {children}
      </Tools>

      <div className="website-writing-bar border-control rounded-panel grid gap-3 border bg-white p-2.5 sm:p-4">
        <div role="alert" className="empty:hidden">
          {refused && <Alert tone="danger" title={refused.error} />}
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 max-sm:gap-x-2">
          <Button variant="secondary" onClick={save} busy={busy} className="max-sm:px-3">
            Save draft
          </Button>
          <Button
            variant="secondary"
            busy={busy}
            className="max-sm:px-3"
            onClick={async () => {
              if (!unsaved.current || (await save())) go(`/admin/preview?page=${page}`);
            }}
          >
            Preview
          </Button>
          <Dialog
            trigger="Publish"
            triggerVariant="primary"
            title="Publish these words?"
            actions={
              <>
                <Button
                  type="submit"
                  busy={busy}
                  onClick={async () => {
                    const done = await run(() =>
                      publishAction({ page, base: base.current, words: typed.current, note }),
                    );
                    // A new article gets its lasting name now, and the editor its address.
                    if (done) go(`${here.replace(page, done.page)}&now=published`);
                  }}
                >
                  Publish now
                </Button>
                <Button type="submit" variant="secondary">
                  Go back
                </Button>
              </>
            }
          >
            <div className="grid gap-4">
              {piece?.state === 'new' && (
                <p>
                  The address of the {piece.what} is made from its title now. It stays the same,
                  also when you change the title later.
                </p>
              )}
              {piece?.what === 'article' && (
                <p>The live website shows an article only when it says who approved it and when.</p>
              )}
              <p>
                Every visitor reads them at once. The words from before stay in the list of earlier
                versions, and you can bring them back.
              </p>
              <Field
                label="What did you change? (may stay empty)"
                hint="Only people who may see the change history read this."
                value={note}
                maxLength={200}
                autoComplete="off"
                onChange={(event) => setNote(event.target.value)}
              />
            </div>
          </Dialog>
          <p role="status" className="text-muted text-sm">
            {status}
          </p>
        </div>
      </div>

      {hasDraft && (
        <section aria-labelledby="draft" className="grid justify-items-start gap-3">
          <h2 id="draft" className="text-heading">
            Throw the draft away
          </h2>
          <p className="max-w-prose">
            {piece?.state === 'new'
              ? `This ${piece.what} was not published yet, so all of it goes.`
              : 'The words that you have not published go, and you start again from what was published last.'}
          </p>
          <Dialog
            trigger="Discard draft"
            title="Discard the draft?"
            actions={
              <>
                <Button
                  type="submit"
                  variant="danger"
                  onClick={async () => {
                    if (await run(() => discardAction({ page, base: base.current })))
                      go(piece?.state === 'new' ? piece.all : `${here}&now=discarded`);
                  }}
                >
                  Discard it
                </Button>
                <Button type="submit" variant="secondary">
                  Keep it
                </Button>
              </>
            }
          >
            <p>
              This cannot be undone.{' '}
              {piece?.state === 'new'
                ? `This ${piece.what} was never published, so nothing of it is left.`
                : 'What visitors see stays as it is.'}
            </p>
          </Dialog>
        </section>
      )}

      {piece?.state === 'shown' && (
        <section aria-labelledby="withdraw" className="grid justify-items-start gap-3">
          <h2 id="withdraw" className="text-heading">
            Take it off the website
          </h2>
          <p className="max-w-prose">
            Visitors no longer find this {piece.what}. Its versions stay here, and you can publish
            it again at the same address.
          </p>
          <Dialog
            trigger="Take it off"
            title={`Take this ${piece.what} off the website?`}
            actions={
              <>
                <Button
                  type="submit"
                  variant="danger"
                  onClick={async () => {
                    // What was typed here is kept as the draft.
                    if (unsaved.current && !(await save())) return;
                    if (await run(() => withdrawAction({ page, base: base.current, reason })))
                      go(`${here}&now=withdrawn`);
                  }}
                >
                  Take it off now
                </Button>
                <Button type="submit" variant="secondary">
                  Keep it
                </Button>
              </>
            }
          >
            <div className="grid gap-4">
              <p>
                This happens at once. Links from other websites then lead to a page that says that
                it was not found.
              </p>
              <Field
                label="Why?"
                hint="Only people who may see the change history read this."
                value={reason}
                maxLength={200}
                autoComplete="off"
                onChange={(event) => setReason(event.target.value)}
              />
            </div>
          </Dialog>
        </section>
      )}

      {versions.length > 0 && (
        <section aria-labelledby="versions" className="grid gap-4">
          <h2 id="versions" className="text-heading">
            Earlier versions
          </h2>
          <ul className="border-line divide-line rounded-panel divide-y border bg-white">
            {versions.map(({ version, note: why, when, by, withdrawn }, index) => {
              const name = version ? `Version ${version}` : 'The first words';
              return (
                <li
                  key={version}
                  className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 p-5"
                >
                  <div className="min-w-0">
                    <h3 className="text-ink flex flex-wrap items-center gap-3 font-semibold">
                      {name}
                      {withdrawn ? (
                        <Chip tone="neutral">Taken off the website</Chip>
                      ) : (
                        index === 0 && <Chip tone="success">Visitors read this</Chip>
                      )}
                    </h3>
                    <p className="text-muted">
                      {when}
                      {by && ` by ${by}`}
                    </p>
                    {why && <p className="mt-1">{why}</p>}
                  </div>
                  {!withdrawn && (
                    <div className="flex flex-wrap items-center gap-4">
                      <a
                        href={`/admin/preview?page=${page}&version=${version}`}
                        className="text-indigo hover:text-indigo-dark inline-block py-2 font-semibold underline underline-offset-4"
                      >
                        Look at it<span className="sr-only">: {name}</span>
                      </a>
                      {(index > 0 || hasDraft) && (
                        <Dialog
                          trigger="Restore"
                          title={`Restore: ${name.toLowerCase()}?`}
                          actions={
                            <>
                              <Button
                                type="submit"
                                onClick={async () => {
                                  if (
                                    await run(() =>
                                      restoreAction({ page, base: base.current, version }),
                                    )
                                  )
                                    go(`${here}&now=restored`);
                                }}
                              >
                                Put it back as a draft
                              </Button>
                              <Button type="submit" variant="secondary">
                                Go back
                              </Button>
                            </>
                          }
                        >
                          <p>
                            It takes the place of the words in the editor, also of a draft. Visitors
                            see no difference until you publish.
                          </p>
                        </Dialog>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </>
  );
}
