const listItem = /<p\b[^>]*MsoListParagraph[^>]*>([\s\S]*?)<\/p>/gi;
const marker = /<!(?:--)?\[if !supportLists\](?:--)?>([\s\S]*?)<!(?:--)?\[endif\](?:--)?>/i;
const wordsOf = (html: string) => html.replace(/<[^>]*>/g, '').replace(/&nbsp;|\s/g, '');

/**
 * Prepares what somebody pastes, above all from Word: lists that Word writes as paragraphs with a dot become lists,
 * large headings become the two sizes that exist here, and styles go. This is for the look only. What may enter a text
 * is decided by the editor, and once more by the server.
 */
export function tidyPaste(html: string): string {
  const items = html.replace(listItem, (_, inner: string) => {
    const sign = wordsOf(marker.exec(inner)?.[1] ?? '');
    const list = /^\(?[\da-z]{1,4}[.)]$/i.test(sign) ? 'ol' : 'ul';
    return `<${list}><li><p>${inner.replace(marker, '')}</p></li></${list}>`;
  });
  return (
    items
      // Neighbours are one list.
      .replace(/<\/(ul|ol)>\s*<\1>/g, '')
      .replace(/<(style|xml|script)\b[\s\S]*?<\/\1>/gi, '')
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/(<[^>]*?)\sstyle=("[^"]*"|'[^']*')/gi, '$1')
      .replace(/<(\/?)h[12]\b/gi, '<$1h3')
      .replace(/<(\/?)h[56]\b/gi, '<$1h4')
  );
}
