'use client';
import { unstable_rethrow } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/ui/button';
import { Dialog } from '@/ui/dialog';
import { Field, TextAreaField } from '@/ui/field';
import { Alert, Chip } from '@/ui/status';
import type { PageField } from '@/website/pages/fields';
import type { PageId, StoredWords } from '@/website/pages/registry';
import type { Doc } from '@/website/pages/rich';
import {
  discardAction,
  publishAction,
  restoreAction,
  saveDraftAction,
  type Refused,
} from './actions';
import { RichField } from './rich-field';

export type EditorNews = 'published' | 'restored' | 'discarded';
type EditorField = {
  name: string;
  part: string;
  label: string;
  hint?: string;
  optional: boolean;
  kind: PageField['kind'];
};
type Version = { version: number; note: string | null; when: string; by: string | null };

const newsWords: Record<EditorNews, string> = {
  published: 'Published. Visitors read these words now.',
  restored: 'The earlier words are back as a draft. Publish them when you are ready.',
  discarded: 'The draft is gone. These are the words that visitors read.',
};
const lost =
  'We could not tell whether this worked. Check your connection and try again. Your words are still here.';
const leave = 'You have words here that are not saved. Leave without saving them?';
const idOf = (name: string) => `field-${name}`;
/** Where a field gets its message, when the server refused it. */
const fieldWords: Partial<Record<Refused['code'], string>> = {
  missing: 'Fill this in.',
  long: 'This is too long.',
  link: 'A link in here is not allowed.',
  own_page: 'A link in here leads to a page that does not exist.',
  invalid_input: 'This cannot be used.',
};

/** Fills in the words of one page. The server checks everything again. */
export function PageEditor({
  page,
  address,
  fields,
  words,
  base: firstBase,
  news,
  draft,
  versions,
}: {
  page: PageId;
  address: string;
  fields: EditorField[];
  words: StoredWords;
  base: string;
  news?: EditorNews;
  /** Who saved the draft and when, if there is one. */
  draft?: string;
  versions: Version[];
}) {
  const typed = useRef<StoredWords>(words);
  const base = useRef(firstBase);
  const unsaved = useRef(false);
  const [status, setStatus] = useState(
    draft ?? 'No draft. These are the words that visitors read.',
  );
  const [hasDraft, setHasDraft] = useState(Boolean(draft));
  const [refused, setRefused] = useState<
    Refused | { error: string; fields: string[]; code?: never }
  >();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const newsRef = useRef<HTMLDivElement>(null);
  const here = `/admin/dashboard/pages?page=${page}`;

  useEffect(() => newsRef.current?.focus(), []);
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

  function change(name: string, value: string | Doc) {
    typed.current = { ...typed.current, [name]: value };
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
      const first = result.fields[0];
      if (first) document.getElementById(idOf(first))?.focus();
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

  const parts = [...new Set(fields.map(({ part }) => part))];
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
      {parts.map((part, index) => (
        <section
          key={part}
          aria-labelledby={`part-${index}`}
          className="border-line rounded-panel grid gap-6 border bg-white p-5 md:p-6"
        >
          <h2 id={`part-${index}`} className="text-heading">
            {part}
          </h2>
          {fields
            .filter((field) => field.part === part)
            .map(({ name, label, hint, optional, kind }) => {
              const shared = {
                id: idOf(name),
                label: optional ? `${label} (may stay empty)` : label,
                hint,
                error: errorOf(name),
              };
              const value = words[name]!;
              if (typeof value !== 'string')
                return (
                  <RichField
                    key={name}
                    {...shared}
                    value={value}
                    onChange={(next) => change(name, next)}
                  />
                );
              const box = {
                ...shared,
                defaultValue: value,
                onChange: (event: { target: { value: string } }) =>
                  change(name, event.target.value),
              };
              if (kind === 'text')
                return (
                  <TextAreaField
                    key={name}
                    {...box}
                    maxLength={1500}
                    rows={Math.min(8, Math.ceil(value.length / 70) + 1)}
                  />
                );
              return (
                <Field
                  key={name}
                  {...box}
                  type={kind === 'day' ? 'date' : 'text'}
                  maxLength={kind === 'line' ? 160 : undefined}
                  autoComplete="off"
                />
              );
            })}
        </section>
      ))}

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
                    if (done) go(`${here}&now=published`);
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
            The words that you have not published go, and you start again from what visitors read.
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
                      go(`${here}&now=discarded`);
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
            <p>This cannot be undone. The page itself stays as visitors see it.</p>
          </Dialog>
        </section>
      )}

      <section aria-labelledby="versions" className="grid gap-4">
        <h2 id="versions" className="text-heading">
          Earlier versions
        </h2>
        <ul className="border-line divide-line rounded-panel divide-y border bg-white">
          {versions.map(({ version, note: why, when, by }, index) => {
            const name = version ? `Version ${version}` : 'The first words';
            return (
              <li
                key={version}
                className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 p-5"
              >
                <div className="min-w-0">
                  <h3 className="text-ink flex flex-wrap items-center gap-3 font-semibold">
                    {name}
                    {index === 0 && <Chip tone="success">Visitors read this</Chip>}
                  </h3>
                  <p className="text-muted">
                    {when}
                    {by && ` by ${by}`}
                  </p>
                  {why && <p className="mt-1">{why}</p>}
                </div>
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
                        It takes the place of the words in the editor, also of a draft. Visitors see
                        no difference until you publish.
                      </p>
                    </Dialog>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}
