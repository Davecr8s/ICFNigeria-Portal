import type { MessageKind } from './kinds';

const escape = (text: string) =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

const font = 'font-family:Arial,Helvetica,sans-serif';
const paragraph = (text: string) =>
  `<p style="margin:0 0 16px;font-size:16px;line-height:1.5;color:#1f2433">${text}</p>`;

/** The same words as a page and as plain text. No pictures, so nothing is blocked or tracks the reader. */
export function renderMessage(
  kind: Pick<MessageKind, 'subject' | 'heading' | 'paragraphs' | 'action' | 'quotes'>,
  link: string | null,
  /** For someone without an account. */
  guest = false,
  /** What a visitor wrote. Always shown as plain words, never as a link or a style. */
  quoted: readonly string[] = [],
): { subject: string; text: string; html: string } {
  const label = kind.action?.label;
  const [first = '', ...rest] = [...kind.paragraphs, ...quoted];
  const about = quoted.length
    ? kind.quotes === 'contact_enquiry'
      ? 'an enquiry from the Contact page of the website'
      : 'a question from its Support page'
    : guest
      ? 'a place on an event that was asked for with this address'
      : 'your account';
  const footer = `Sent by the ICF Nigeria Portal about ${about}. The portal never asks for your password or a code by email.`;
  const text = [
    kind.heading,
    first,
    ...(link && label ? [`${label}:\n${link}`] : []),
    ...rest,
    footer,
  ]
    .join('\n\n')
    .concat('\n');
  const button =
    link && label
      ? `<p style="margin:24px 0"><a href="${escape(link)}" style="display:inline-block;padding:14px 24px;border-radius:6px;background:#2f2a7c;color:#ffffff;font-size:16px;font-weight:bold;text-decoration:none">${escape(label)}</a></p>${paragraph(`If the button does not work, copy this address into your browser:<br><a href="${escape(link)}" style="color:#2f2a7c;word-break:break-all">${escape(link)}</a>`)}`
      : '';
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(kind.subject)}</title>
</head>
<body style="margin:0;background:#ffffff;${font}">
<main style="max-width:560px;margin:0 auto;padding:32px 20px">
<p style="margin:0 0 24px;font-size:16px;font-weight:bold;color:#2f2a7c">ICF Nigeria Portal</p>
<h1 style="margin:0 0 16px;font-size:24px;line-height:1.3;color:#1f2433">${escape(kind.heading)}</h1>
${paragraph(escape(first))}
${button}
${rest.map((line) => paragraph(escape(line))).join('\n')}
<p style="margin:32px 0 0;padding-top:16px;border-top:1px solid #6b7280;font-size:14px;line-height:1.5;color:#4b5163">${escape(footer)}</p>
</main>
</body>
</html>
`;
  return { subject: kind.subject, text, html };
}
