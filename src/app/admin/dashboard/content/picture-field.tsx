'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/ui/button';
import { Field } from '@/ui/field';
import { Icon } from '@/ui/icons';
import type { Picture } from '@/website/pictures/pictures';
import { ShownPicture } from '@/website/pictures/shown-picture';
import { readShelvesAction, type Shelf } from '../pictures/actions';
import { AddPicture } from '../pictures/add-picture';

/** Shows the picture of one place, and lets somebody choose another. */
export function PictureField({
  id,
  label,
  hint,
  error,
  least,
  optional,
  chosen,
  picture,
  onChoose,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  /** The width that this place needs to look sharp. */
  least: number;
  optional: boolean;
  /** Whether a picture was chosen, also one that is no longer there. */
  chosen: boolean;
  picture?: Picture;
  onChoose: (picture: Picture | undefined) => void;
}) {
  const [open, setOpen] = useState(false);
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ');
  // A few pixels less are not visible.
  const small = picture && picture.width < least * 0.9;
  return (
    <div role="group" aria-labelledby={`${id}-label`} className="grid gap-1.5">
      <span id={`${id}-label`} className="text-ink font-semibold">
        {label}
      </span>
      {hint && (
        <p id={`${id}-hint`} className="text-muted text-sm">
          {hint}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-5">
        {picture ? (
          <div className="border-line w-44 border bg-white p-2">
            <ShownPicture picture={picture} sizes="176px" className="aspect-[4/3] object-contain" />
          </div>
        ) : (
          <p>{chosen ? 'This picture is no longer there.' : 'No picture chosen.'}</p>
        )}
        <div className="flex flex-wrap gap-3">
          <Button
            id={id}
            variant="secondary"
            aria-describedby={describedBy || undefined}
            onClick={() => setOpen(true)}
          >
            Choose a picture
          </Button>
          {optional && chosen && (
            <Button variant="quiet" onClick={() => onChoose(undefined)}>
              Remove picture
            </Button>
          )}
        </div>
      </div>
      {small && (
        <p role="status" className="text-ink flex items-start gap-1.5 text-sm font-semibold">
          <Icon name="warning" />
          This picture is {picture.width} pixels wide. This place needs about {least}, so it may
          look blurred.
        </p>
      )}
      {error && (
        <p
          id={`${id}-error`}
          className="text-danger flex items-start gap-1.5 text-sm font-semibold"
        >
          <Icon name="warning" />
          {error}
        </p>
      )}
      {open && (
        <Picker
          onClose={() => setOpen(false)}
          onChoose={(one) => {
            onChoose(one[0]!);
            setOpen(false);
          }}
        />
      )}
    </div>
  );
}

const plain = (text: string) => text.toLowerCase();

/** All pictures, read again each time it opens. One press chooses one, or `most` of them can be marked first. */
export function Picker({
  most,
  onChoose,
  onClose,
}: {
  most?: number;
  onChoose: (pictures: Picture[]) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [shelves, setShelves] = useState<Shelf[]>();
  const [failed, setFailed] = useState(false);
  const [typed, setTyped] = useState('');
  const [marked, setMarked] = useState<Picture[]>([]);
  const press = (picture: Picture) => {
    if (!most) return onChoose([picture]);
    setMarked((before) =>
      before.some(({ id }) => id === picture.id)
        ? before.filter(({ id }) => id !== picture.id)
        : before.length < most
          ? [...before, picture]
          : before,
    );
  };
  const read = () =>
    readShelvesAction().then(
      (all) => {
        setFailed(false);
        setShelves(all);
      },
      () => setFailed(true),
    );
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    void read();
    return () => dialog?.close();
  }, []);

  const words = plain(typed).split(/\s+/).filter(Boolean);
  const shown = shelves
    ?.map((shelf) => ({
      ...shelf,
      pictures: shelf.pictures.filter(({ description }) =>
        words.every((word) => plain(`${shelf.title} ${description}`).includes(word)),
      ),
    }))
    .filter(({ pictures }) => pictures.length);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      className="rounded-panel text-body backdrop:bg-ink/60 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-5xl overflow-y-auto bg-white p-5 md:p-6"
    >
      <div className="flex items-start justify-between gap-4">
        <h2 id={titleId} className="text-heading pt-2">
          {most ? 'Choose photographs' : 'Choose a picture'}
        </h2>
        <button
          type="button"
          onClick={() => ref.current?.close()}
          aria-label="Close"
          className="rounded-control text-ink hover:bg-line grid size-11 shrink-0 place-items-center forced-colors:border"
        >
          <Icon name="close" />
        </button>
      </div>
      <div className="mt-3 grid gap-6">
        <details className="border-line rounded-panel border">
          <summary className="text-ink min-h-11 cursor-pointer px-4 py-2.5 font-semibold">
            Add a new picture
          </summary>
          <div className="p-4 pt-2">
            <AddPicture onReady={read} />
          </div>
        </details>
        <div className="max-w-md">
          <Field
            label="Search by what the pictures show"
            type="search"
            value={typed}
            maxLength={80}
            autoComplete="off"
            onChange={(event) => setTyped(event.target.value)}
          />
        </div>
        <p role="status" className="empty:hidden">
          {failed
            ? 'The pictures could not be read. Close this and try again.'
            : !shown
              ? 'Reading the pictures…'
              : shown.length === 0
                ? 'No picture fits these words.'
                : ''}
        </p>
        {shown?.map(({ title, pictures }) => (
          <section key={title} aria-label={title} className="grid gap-3">
            <h3 className="text-ink font-semibold">{title}</h3>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {pictures.map((picture) => (
                <li key={picture.id}>
                  <button
                    type="button"
                    aria-pressed={most ? marked.some(({ id }) => id === picture.id) : undefined}
                    onClick={() => press(picture)}
                    className="border-line rounded-control hover:border-indigo aria-pressed:border-indigo aria-pressed:ring-indigo relative grid h-full w-full content-start gap-2 border bg-white p-2 text-left text-sm aria-pressed:ring-2"
                  >
                    {marked.some(({ id }) => id === picture.id) && (
                      <span className="bg-indigo absolute top-1 right-1 grid size-7 place-items-center rounded-full text-white">
                        <Icon name="check" />
                      </span>
                    )}
                    <ShownPicture
                      picture={picture}
                      alt=""
                      sizes="180px"
                      className="bg-paper aspect-[4/3] object-contain"
                    />
                    {picture.description}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      {most && (
        <div className="border-line sticky -bottom-5 -mx-5 mt-6 -mb-5 flex flex-wrap items-center gap-4 border-t bg-white p-4 md:-bottom-6 md:-mx-6 md:-mb-6 md:px-6">
          <Button disabled={!marked.length} onClick={() => onChoose(marked)}>
            {marked.length === 1 ? 'Add 1 photograph' : `Add ${marked.length} photographs`}
          </Button>
          <p role="status">{marked.length === most && `More than ${most} do not fit.`}</p>
        </div>
      )}
    </dialog>
  );
}
