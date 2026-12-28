'use client';
import { Field, TextAreaField } from '@/ui/field';
import type { PageField } from '@/website/pages/fields';
import type { PageId, StoredWords } from '@/website/pages/registry';
import type { Doc } from '@/website/pages/rich';
import { idOf, useWriting, Writing, type EditorNews, type EditorVersion } from '../writing';
import { RichField } from './rich-field';

type EditorField = {
  name: string;
  part: string;
  label: string;
  hint?: string;
  optional: boolean;
  kind: PageField['kind'];
};

/** Fills in the words of one page. */
export function PageEditor({
  page,
  fields,
  words,
  ...frame
}: {
  page: PageId;
  address: string;
  fields: EditorField[];
  words: StoredWords;
  base: string;
  news?: EditorNews;
  draft?: string;
  versions: EditorVersion[];
}) {
  return (
    <Writing page={page} here={`/admin/dashboard/pages?page=${page}`} words={words} {...frame}>
      <Parts fields={fields} words={words} />
    </Writing>
  );
}

function Parts({ fields, words }: { fields: EditorField[]; words: StoredWords }) {
  const { change, errorOf } = useWriting<StoredWords>();
  const parts = [...new Set(fields.map(({ part }) => part))];
  const set = (name: string, value: string | Doc) =>
    change((before) => ({ ...before, [name]: value }));
  return parts.map((part, index) => (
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
                onChange={(next) => set(name, next)}
              />
            );
          const box = {
            ...shared,
            defaultValue: value,
            onChange: (event: { target: { value: string } }) => set(name, event.target.value),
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
  ));
}
