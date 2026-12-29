'use client';
import { useEffect, useState, type ReactNode } from 'react';
import { Button } from '@/ui/button';
import { Field, SelectField, TextAreaField } from '@/ui/field';
import { Icon } from '@/ui/icons';
import { koboOf, nairaOf, type ListField, type Value } from '@/website/lists/values';
import type { Entry, Group, ListContent, ListedId, Values } from '@/website/lists/registry';
import type { Picture } from '@/website/pictures/pictures';
import { ShownPicture } from '@/website/pictures/shown-picture';
import { RichField } from '../pages/rich-field';
import {
  idOf,
  useWriting,
  Writing,
  type EditorNews,
  type EditorVersion,
  type PieceState,
} from '../writing';
import { PictureField, Picker } from './picture-field';

type Fields = [string, ListField][];
/** What the screen needs to know about a list, an article or an album. */
export type ListShape = {
  id: ListedId;
  one: string;
  name: readonly string[];
  fields: Fields;
  group?: { one: string; name: string; fields: Fields };
  settings?: Fields;
  most: number;
  /** New entries start with their pictures, several at a time. */
  byPicture?: boolean;
};

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const blank = (fields: Fields): Values =>
  Object.fromEntries(
    fields.map(([key, { kind }]) => [
      key,
      kind === 'rich' ? { type: 'doc', content: [{ type: 'paragraph' }] } : '',
    ]),
  );
/** The server replaces this number with a lasting one at the first publication. */
const freshId = () => `new-${crypto.randomUUID().replaceAll('-', '').slice(0, 16)}`;
const moved = <Row,>(rows: Row[], from: number, to: number) => {
  const next = [...rows];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
};

type Frame = {
  /** The address of this editor. */
  here: string;
  address: string;
  base: string;
  news?: EditorNews;
  draft?: string;
  versions: EditorVersion[];
  piece?: PieceState;
};

/** Fills in one list: entries can be added, changed, put in another order and taken out. */
export function ListEditor({
  shape,
  content,
  pictures,
  ...frame
}: Frame & {
  shape: ListShape;
  content: ListContent;
  /** Those that the list shows now. */
  pictures: Picture[];
}) {
  return (
    <Writing page={shape.id} words={content} {...frame}>
      <Entries shape={shape} first={content} pictures={pictures} />
    </Writing>
  );
}

function Entries({
  shape,
  first,
  pictures,
}: {
  shape: ListShape;
  first: ListContent;
  pictures: Picture[];
}) {
  const { change, errorOf, wrong } = useWriting<ListContent>();
  const [content, setContent] = useState(first);
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const [known, setKnown] = useState(() => new Map(pictures.map((one) => [one.id, one])));
  const [said, setSaid] = useState('');
  /** The group that several pictures are chosen for. */
  const [choosing, setChoosing] = useState<string>();
  const [removed, setRemoved] = useState<{ entry: Entry; group: string; at: number }>();
  /** The part of the page to move to once it is there. */
  const [focus, setFocus] = useState<{ on: string }>();
  useEffect(() => {
    if (focus) document.getElementById(focus.on)?.focus();
  }, [focus]);

  function update(step: (before: ListContent) => ListContent) {
    setContent(step);
    change(step);
  }
  const updateGroup = (id: string, step: (before: Group) => Group) =>
    update((before) => ({
      ...before,
      groups: before.groups.map((one) => (one.id === id ? step(one) : one)),
    }));
  const setValue = (group: string, entry: string, values: Values) =>
    updateGroup(group, (before) => ({
      ...before,
      items: before.items.map((one) =>
        one.id === entry ? { ...one, values: { ...one.values, ...values } } : one,
      ),
    }));

  const nameOf = (entry: Entry) =>
    shape.name
      .map((key) => entry.values[key])
      .join(' ')
      .trim() || `New ${shape.one}`;
  const count = content.groups.reduce((sum, { items }) => sum + items.length, 0);
  const toggle = (id: string, on: boolean) =>
    setOpen((before) => {
      const next = new Set(before);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  function add(group: Group) {
    const id = freshId();
    updateGroup(group.id, (before) => ({
      ...before,
      items: [...before.items, { id, values: blank(shape.fields) }],
    }));
    toggle(id, true);
    setFocus({ on: idOf(`${id}.${shape.fields[0]![0]}`) });
    setSaid('');
  }
  function addPictures(group: string, chosen: Picture[]) {
    const items = chosen.map((picture): Entry => ({
      id: freshId(),
      values: {
        ...blank(shape.fields),
        picture: picture.id,
        alt: picture.description.slice(0, 160),
      },
    }));
    setKnown((before) => new Map([...before, ...chosen.map((one) => [one.id, one] as const)]));
    updateGroup(group, (before) => ({ ...before, items: [...before.items, ...items] }));
    setChoosing(undefined);
    setFocus({ on: `open-${items[0]!.id}` });
    setSaid(`${items.length} added at the end.`);
  }
  function remove(group: Group, at: number) {
    const entry = group.items[at]!;
    updateGroup(group.id, (before) => ({
      ...before,
      items: before.items.filter((one) => one.id !== entry.id),
    }));
    toggle(entry.id, false);
    setRemoved({ entry, group: group.id, at });
    setFocus({ on: 'undo-remove' });
    setSaid('');
  }
  function bringBack() {
    if (!removed) return;
    const { entry, group, at } = removed;
    updateGroup(group, (before) => ({ ...before, items: before.items.toSpliced(at, 0, entry) }));
    setRemoved(undefined);
    setFocus({ on: `open-${entry.id}` });
    setSaid(`${nameOf(entry)} is back.`);
  }
  /** Keeps the keyboard on the arrow that was pressed. */
  function move(rows: { id: string }[], at: number, to: number, name: string, step: () => void) {
    if (to < 0 || to >= rows.length) return;
    step();
    setFocus({ on: `${to < at ? 'up' : 'down'}-${rows[at]!.id}` });
    setSaid(`${name}: now number ${to + 1} of ${rows.length}.`);
  }

  const renderFields = (
    entry: string,
    fields: Fields,
    values: Values,
    set: (values: Values) => void,
  ): ReactNode =>
    fields.map(([key, field]) => {
      const place = `${entry}.${key}`;
      const chosen = values[key]!;
      return (
        <OneField
          key={key}
          id={idOf(place)}
          field={field}
          error={errorOf(place)}
          value={chosen}
          picture={typeof chosen === 'string' ? known.get(chosen) : undefined}
          onChange={(value) => set({ [key]: value })}
          onChoose={(picture) => {
            if (picture) setKnown((before) => new Map(before).set(picture.id, picture));
            const describe = field.kind === 'picture' ? field.words : undefined;
            set({
              [key]: picture?.id ?? '',
              ...(describe && picture && { [describe]: picture.description.slice(0, 160) }),
            });
          }}
        />
      );
    });

  const item = (group: Group, entry: Entry, at: number) => {
    const name = nameOf(entry);
    const shown = open.has(entry.id) || wrong.some((place) => place.startsWith(`${entry.id}.`));
    const pictureKey = shape.fields.find(([, { kind }]) => kind === 'picture')?.[0];
    const picture = pictureKey ? known.get(entry.values[pictureKey] as string) : undefined;
    const order = (to: number) => () =>
      move(group.items, at, to, name, () =>
        updateGroup(group.id, (before) => ({ ...before, items: moved(before.items, at, to) })),
      );
    return (
      <li key={entry.id} className="grid">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 md:px-5">
          {pictureKey && (
            <div className="border-line grid size-14 shrink-0 place-items-center overflow-hidden border bg-white p-0.5">
              {picture && (
                <ShownPicture
                  picture={picture}
                  alt=""
                  sizes="56px"
                  className="max-h-full object-contain"
                />
              )}
            </div>
          )}
          <h3 className="text-ink min-w-0 flex-1 basis-40 font-semibold wrap-anywhere">{name}</h3>
          <div className="flex items-center gap-1">
            <Arrow
              id={`up-${entry.id}`}
              way="up"
              name={name}
              off={at === 0}
              onClick={order(at - 1)}
            />
            <Arrow
              id={`down-${entry.id}`}
              way="down"
              name={name}
              off={at === group.items.length - 1}
              onClick={order(at + 1)}
            />
            <Button
              id={`open-${entry.id}`}
              variant="secondary"
              aria-expanded={shown}
              onClick={() => toggle(entry.id, !shown)}
            >
              {shown ? 'Close' : 'Edit'}
              <span className="sr-only">: {name}</span>
            </Button>
          </div>
        </div>
        {shown && (
          <div className="border-line bg-paper grid gap-6 border-t p-4 md:p-6">
            {renderFields(entry.id, shape.fields, entry.values, (values) =>
              setValue(group.id, entry.id, values),
            )}
            {shape.group && content.groups.length > 1 && (
              <SelectField
                label={`${capital(shape.group.one)} that it stands in`}
                value={group.id}
                onChange={(event) => {
                  const to = event.target.value;
                  update((before) => {
                    const now = before.groups
                      .flatMap(({ items }) => items)
                      .find((one) => one.id === entry.id)!;
                    return {
                      ...before,
                      groups: before.groups.map((one) => ({
                        ...one,
                        items: [
                          ...one.items.filter(({ id }) => id !== entry.id),
                          ...(one.id === to ? [now] : []),
                        ],
                      })),
                    };
                  });
                  setFocus({ on: `open-${entry.id}` });
                  setSaid(`${name}: moved.`);
                }}
              >
                {content.groups.map((one) => (
                  <option key={one.id} value={one.id}>
                    {(one.values[shape.group!.name] as string) || `New ${shape.group!.one}`}
                  </option>
                ))}
              </SelectField>
            )}
            <div>
              <Button variant="secondary" onClick={() => remove(group, at)}>
                Remove this {shape.one}
              </Button>
            </div>
          </div>
        )}
      </li>
    );
  };

  return (
    <>
      <p role="status" className="sr-only">
        {said}
      </p>
      {removed && (
        <div className="border-indigo rounded-panel flex flex-wrap items-center justify-between gap-4 border bg-white p-4">
          <p>
            Removed: <strong className="text-ink">{nameOf(removed.entry)}</strong>. Visitors still
            see it until you publish.
          </p>
          <Button id="undo-remove" variant="secondary" onClick={bringBack}>
            Bring it back
          </Button>
        </div>
      )}
      {shape.settings && (
        <section
          aria-label="Settings"
          className="border-line rounded-panel grid gap-6 border bg-white p-5 md:p-6"
        >
          {renderFields('settings', shape.settings, content.settings, (values) =>
            update((before) => ({ ...before, settings: { ...before.settings, ...values } })),
          )}
        </section>
      )}
      {/* An article has no entries, only fields of its own. */}
      {(shape.most ? content.groups : []).map((group, at) => {
        const title =
          shape.group && ((group.values[shape.group.name] as string) || `New ${shape.group.one}`);
        const order = (to: number) => () =>
          move(content.groups, at, to, title!, () =>
            update((before) => ({ ...before, groups: moved(before.groups, at, to) })),
          );
        return (
          <section
            key={group.id}
            aria-label={title ?? capital(shape.one)}
            className="border-line rounded-panel border bg-white"
          >
            {shape.group && (
              <div className="border-line grid gap-4 border-b p-4 md:p-5">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <h2 className="text-heading min-w-0 flex-1 basis-40 wrap-anywhere">{title}</h2>
                  <div className="flex items-center gap-1">
                    <Arrow
                      id={`up-${group.id}`}
                      way="up"
                      name={title!}
                      off={at === 0}
                      onClick={order(at - 1)}
                    />
                    <Arrow
                      id={`down-${group.id}`}
                      way="down"
                      name={title!}
                      off={at === content.groups.length - 1}
                      onClick={order(at + 1)}
                    />
                  </div>
                </div>
                {renderFields(group.id, shape.group.fields, group.values, (values) =>
                  updateGroup(group.id, (before) => ({
                    ...before,
                    values: { ...before.values, ...values },
                  })),
                )}
                {group.items.length === 0 && (
                  <div className="flex flex-wrap items-center gap-4">
                    <p>Visitors do not see an empty {shape.group.one}.</p>
                    <Button
                      variant="secondary"
                      onClick={() => {
                        update((before) => ({
                          ...before,
                          groups: before.groups.filter(({ id }) => id !== group.id),
                        }));
                        // Its last entry has nowhere to come back to.
                        setRemoved((before) => (before?.group === group.id ? undefined : before));
                        setFocus({ on: 'add-group' });
                        setSaid(`${title} is removed.`);
                      }}
                    >
                      Remove this {shape.group.one}
                    </Button>
                  </div>
                )}
              </div>
            )}
            {group.items.length > 0 && (
              <ul className="divide-line divide-y">
                {group.items.map((entry, index) => item(group, entry, index))}
              </ul>
            )}
            <div className={`p-4 md:p-5 ${group.items.length ? 'border-line border-t' : ''}`}>
              {count < shape.most ? (
                shape.byPicture ? (
                  <Button variant="secondary" onClick={() => setChoosing(group.id)}>
                    Add photographs
                  </Button>
                ) : (
                  <Button variant="secondary" onClick={() => add(group)}>
                    Add a {shape.one}
                    {title && <span className="sr-only">: {title}</span>}
                  </Button>
                )
              ) : (
                <p>
                  {shape.most} is the most here. Remove a {shape.one} before you add another.
                </p>
              )}
            </div>
          </section>
        );
      })}
      {choosing && (
        <Picker
          most={shape.most - count}
          onClose={() => setChoosing(undefined)}
          onChoose={(chosen) => addPictures(choosing, chosen)}
        />
      )}
      {shape.group && (
        <div>
          <Button
            id="add-group"
            variant="secondary"
            onClick={() => {
              const id = freshId();
              update((before) => ({
                ...before,
                groups: [...before.groups, { id, values: blank(shape.group!.fields), items: [] }],
              }));
              setFocus({ on: idOf(`${id}.${shape.group!.name}`) });
            }}
          >
            Add a {shape.group.one}
          </Button>
        </div>
      )}
    </>
  );
}

function Arrow({
  id,
  way,
  name,
  off,
  onClick,
}: {
  id: string;
  way: 'up' | 'down';
  name: string;
  off: boolean;
  onClick: () => void;
}) {
  return (
    <button
      id={id}
      type="button"
      aria-label={`Move ${way}: ${name}`}
      // Not switched off, so that the keyboard keeps its place at the top and the bottom.
      aria-disabled={off || undefined}
      onClick={onClick}
      className="rounded-control text-ink hover:bg-line aria-disabled:text-control grid size-11 place-items-center forced-colors:border"
    >
      <Icon name="right" className={`size-5 ${way === 'up' ? '-rotate-90' : 'rotate-90'}`} />
    </button>
  );
}

function OneField({
  id,
  field,
  error,
  value,
  picture,
  onChange,
  onChoose,
}: {
  id: string;
  field: ListField;
  error?: string;
  value: Value;
  picture?: Picture;
  onChange: (value: Value) => void;
  onChoose: (picture: Picture | undefined) => void;
}) {
  const shared = {
    id,
    label: field.optional ? `${field.label} (may stay empty)` : field.label,
    hint: field.hint,
    error,
  };
  if (typeof value !== 'string') return <RichField {...shared} value={value} onChange={onChange} />;
  switch (field.kind) {
    case 'picture':
      return (
        <PictureField
          {...shared}
          least={field.least}
          optional={Boolean(field.optional)}
          chosen={value !== ''}
          picture={picture}
          onChoose={onChoose}
        />
      );
    case 'choice':
      return (
        <SelectField {...shared} value={value} onChange={(event) => onChange(event.target.value)}>
          <option value="">{field.optional ? 'None' : 'Choose one'}</option>
          {field.options.map((one) => (
            <option key={one}>{one}</option>
          ))}
        </SelectField>
      );
    case 'text':
      return (
        <TextAreaField
          {...shared}
          value={value}
          maxLength={1500}
          rows={Math.min(8, Math.ceil(value.length / 70) + 1)}
          onChange={(event) => onChange(event.target.value)}
        />
      );
    case 'price':
      return (
        <Field
          {...shared}
          inputMode="numeric"
          value={nairaOf(value)}
          maxLength={14}
          autoComplete="off"
          onChange={(event) => onChange(koboOf(event.target.value))}
        />
      );
    case 'day':
      return (
        <Field
          {...shared}
          type="date"
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      );
    default:
      return (
        <Field
          {...shared}
          inputMode={field.kind === 'year' ? 'numeric' : undefined}
          spellCheck={field.kind === 'link' ? false : undefined}
          value={value}
          maxLength={{ line: 160, link: 500, year: 4, rich: undefined }[field.kind]}
          autoComplete="off"
          onChange={(event) => onChange(event.target.value)}
        />
      );
  }
}
