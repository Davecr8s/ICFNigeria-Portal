import type { Block, Doc } from '../pages/rich';
import { Line, saysNothing } from '../pages/rich-text';

/** The words of an article, larger than on other pages and with their headings directly below its title. */
export const ArticleText = ({ doc }: { doc: Doc }) => (
  <div className="mt-8 grid gap-5 text-lg leading-relaxed wrap-anywhere">
    <Parts content={doc.content} />
  </div>
);

const Parts = ({ content }: { content: Block[] }) =>
  content.map((part, at) => {
    switch (part.type) {
      case 'paragraph':
        return saysNothing(part.content) ? null : (
          <p key={at}>
            <Line content={part.content} />
          </p>
        );
      case 'heading': {
        if (saysNothing(part.content)) return null;
        const Title = part.attrs.level === 3 ? 'h2' : 'h3';
        return (
          <Title
            key={at}
            className={`font-display ${Title === 'h2' ? 'mt-4 text-2xl' : 'mt-2 text-xl'} leading-tight font-bold`}
          >
            <Line content={part.content} />
          </Title>
        );
      }
      case 'blockquote':
        return (
          <blockquote key={at} className="font-display text-2xl leading-snug font-bold">
            <Inside content={part.content} />
          </blockquote>
        );
      default: {
        const List = part.type === 'bulletList' ? 'ul' : 'ol';
        return (
          <List
            key={at}
            className={`grid ${List === 'ul' ? 'list-disc' : 'list-decimal'} gap-3 pl-6`}
          >
            {part.content.map((item, index) => (
              <li key={index}>
                <Inside content={item.content} />
              </li>
            ))}
          </List>
        );
      }
    }
  });

/** One paragraph stands in its quote or list as it is. More of them keep a distance. */
function Inside({ content }: { content: Block[] }) {
  const [only, ...more] = content;
  if (only?.type === 'paragraph' && !more.length) return <Line content={only.content} />;
  return (
    <div className="grid gap-3">
      <Parts content={content} />
    </div>
  );
}
