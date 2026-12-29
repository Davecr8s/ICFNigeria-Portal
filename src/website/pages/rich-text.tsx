import { Fragment, type ReactNode } from 'react';
import type { Block, Doc, Inline } from './rich';

export const saysNothing = (content: Inline[] = []) =>
  !content.some((one) => one.type === 'text' && one.text.trim());
const linkOf = (one: Inline) =>
  one.type === 'text'
    ? one.marks?.flatMap((mark) => (mark.type === 'link' ? [mark.attrs.href] : []))[0]
    : undefined;

function Words({ one }: { one: Inline }) {
  if (one.type === 'hardBreak') return <br />;
  let words: ReactNode = one.text;
  if (one.marks?.some(({ type }) => type === 'italic')) words = <em>{words}</em>;
  if (one.marks?.some(({ type }) => type === 'bold')) words = <strong>{words}</strong>;
  return words;
}

/** Neighbours with the same address become one link, also when only one word of it is bold. */
export function Line({ content = [], onInk = false }: { content?: Inline[]; onInk?: boolean }) {
  const runs: { href?: string; parts: Inline[] }[] = [];
  for (const one of content) {
    const href = linkOf(one);
    const last = runs.at(-1);
    if (last && last.href === href) last.parts.push(one);
    else runs.push({ href, parts: [one] });
  }
  return runs.map(({ href, parts }, index) => {
    const words = parts.map((one, at) => <Words key={at} one={one} />);
    return href ? (
      <a
        key={index}
        href={href}
        className={`font-semibold underline underline-offset-4 ${onInk ? 'hover:no-underline' : 'text-indigo hover:text-indigo-dark'}`}
      >
        {words}
      </a>
    ) : (
      <Fragment key={index}>{words}</Fragment>
    );
  });
}

function Blocks({
  content,
  className,
  onInk,
}: {
  content: Block[];
  className: string;
  onInk: boolean;
}) {
  return content.map((one, index) => {
    switch (one.type) {
      case 'paragraph':
        return saysNothing(one.content) ? null : (
          <p key={index} className={className}>
            <Line content={one.content} onInk={onInk} />
          </p>
        );
      case 'heading': {
        if (saysNothing(one.content)) return null;
        const Title = one.attrs.level === 3 ? 'h3' : 'h4';
        return (
          <Title
            key={index}
            className={`mt-7 font-bold ${one.attrs.level === 3 ? 'font-display text-xl' : 'text-lg'} ${onInk ? '' : 'text-ink'}`}
          >
            <Line content={one.content} onInk={onInk} />
          </Title>
        );
      }
      case 'blockquote':
        return (
          <blockquote
            key={index}
            className={`${className} border-cyan border-l-4 pl-5 *:first:mt-0`}
          >
            <Blocks content={one.content} className="mt-3" onInk={onInk} />
          </blockquote>
        );
      default: {
        const List = one.type === 'bulletList' ? 'ul' : 'ol';
        return (
          <List
            key={index}
            className={`${className} space-y-1.5 pl-6 ${List === 'ul' ? 'list-disc' : 'list-decimal'}`}
          >
            {one.content.map((item, at) => (
              <li key={at} className="*:first:mt-0">
                <Blocks content={item.content} className="mt-2" onInk={onInk} />
              </li>
            ))}
          </List>
        );
      }
    }
  });
}

/**
 * Formatted text from the page editor. It is built piece by piece from the few kinds that are allowed, so no code in a
 * text can ever run. `className` is what each paragraph of this place looks like.
 */
export function RichText({
  doc,
  className,
  onInk = false,
}: {
  doc: Doc;
  className: string;
  /** Light words on a dark area. */
  onInk?: boolean;
}) {
  return <Blocks content={doc.content} className={className} onInk={onInk} />;
}
