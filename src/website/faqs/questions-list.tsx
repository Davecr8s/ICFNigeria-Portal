'use client';
import { useEffect, useRef, useState } from 'react';
import { Field } from '@/ui/field';
import { Icon } from '@/ui/icons';
import { PageState } from '@/ui/page-state';
import type { QuestionGroup } from './questions';

const plain = (text: string) => text.replaceAll('’', "'").toLowerCase();

/** Every question is on the page from the start, so it also works without scripts. Typing leaves out what does not fit. */
export function QuestionsList({ groups }: { groups: QuestionGroup[] }) {
  const [typed, setTyped] = useState('');
  const field = useRef<HTMLInputElement>(null);
  // On a slow connection people type before the scripts are here.
  useEffect(() => setTyped(field.current?.value ?? ''), []);
  const words = plain(typed).split(/\s+/).filter(Boolean);
  const shown = groups
    .map((group) => ({
      ...group,
      questions: group.questions.filter(({ question, answer }) => {
        const text = plain([group.title, question, ...answer].join(' '));
        return words.every((word) => text.includes(word));
      }),
    }))
    .filter(({ questions }) => questions.length > 0);
  const count = shown.reduce((sum, { questions }) => sum + questions.length, 0);
  return (
    <div className="grid gap-10 lg:grid-cols-[18rem_minmax(0,1fr)] lg:gap-16">
      <div>
        <div className="website-faqs-tools grid gap-6">
          <div className="website-needs-scripts" role="search" aria-label="Questions">
            <Field
              ref={field}
              label="Search the questions"
              type="search"
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              maxLength={80}
              autoComplete="off"
            />
            <p role="status" className="text-muted mt-2 text-sm empty:sr-only">
              {words.length > 0 && (count === 1 ? '1 question fits' : `${count} questions fit`)}
            </p>
          </div>
          <nav aria-label="Topics">
            <ul className="max-lg:columns-2 max-lg:gap-x-8">
              {shown.map(({ id, title }) => (
                <li key={id} className="break-inside-avoid">
                  <a
                    href={`#${id}`}
                    className="text-ink hover:text-indigo flex min-h-11 items-center py-1 leading-snug font-semibold underline-offset-4 hover:underline"
                  >
                    {title}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </div>
      <div className="grid content-start gap-12">
        {shown.length === 0 && (
          <PageState kind="empty" title="No question fits">
            Try other words, or{' '}
            <a
              href="/contact"
              className="text-indigo hover:text-indigo-dark font-semibold underline underline-offset-4"
            >
              write to us
            </a>
            .
          </PageState>
        )}
        {shown.map(({ id, title, questions }) => (
          <section key={id} id={id} aria-labelledby={`${id}-title`}>
            <h2 id={`${id}-title`} className="text-title">
              {title}
            </h2>
            <div className="border-line mt-3 border-b">
              {questions.map(({ question, answer, link }) => (
                <details key={question} className="group border-line border-t">
                  <summary className="text-ink hover:text-indigo flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 py-3 text-lg font-semibold [&::-webkit-details-marker]:hidden">
                    {question}
                    <Icon name="right" className="size-4 rotate-90 group-open:-rotate-90" />
                  </summary>
                  <div className="grid max-w-prose gap-3 pb-5">
                    {answer.map((line) => (
                      <p key={line} className="text-pretty">
                        {line}
                      </p>
                    ))}
                    {link && (
                      <p>
                        <a
                          href={link.href}
                          className="text-indigo hover:text-indigo-dark inline-block py-1 font-semibold underline underline-offset-4"
                        >
                          {link.label}
                        </a>
                      </p>
                    )}
                  </div>
                </details>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
