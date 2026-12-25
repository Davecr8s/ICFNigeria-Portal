import { readFile } from 'node:fs/promises';
import path from 'node:path';
import PDFDocument from 'pdfkit';

/** Everything that a certificate says. Drawing the same content twice gives the same bytes. */
export type CertificateContent = {
  number: string;
  issuedAt: Date;
  recipientName: string;
  eventTitle: string;
  startsAt: Date;
  minutesAttended: number | null;
  title: string;
  lead: string;
  statement: string;
  signatoryName: string | null;
  signatoryRole: string | null;
  signature: Uint8Array | null;
  creditType: string | null;
  creditWording: string | null;
  isSample?: boolean;
};

/** The letters of Inter are spread over three files. Together they cover Yoruba, Igbo, Hausa and most of Europe. */
const parts = ['latin', 'latin-ext', 'vietnamese'] as const;
const assets = async () => {
  const [logo, ...fonts] = await Promise.all([
    readFile(path.join(process.cwd(), 'public', 'brand', 'icf-nigeria.png')),
    ...parts.map((part) =>
      readFile(path.join(process.cwd(), 'assets', 'fonts', `inter-${part}.ttf`)),
    ),
  ]);
  return { logo, fonts };
};

type Doc = InstanceType<typeof PDFDocument>;
// The package keeps the opened font to itself. Its version is fixed in package.json, and a test covers this.
type OpenedFont = { _font: { font: { hasGlyphForCodePoint(point: number): boolean } } };
const graphemes = new Intl.Segmenter('en', { granularity: 'grapheme' });

/** A letter that no font has. It is never left out quietly. */
export class UnprintableError extends Error {}

async function openDocument(info: PDFKit.DocumentInfo) {
  const { logo, fonts } = await assets();
  const doc = new PDFDocument({
    size: 'A4',
    layout: 'landscape',
    margin: 0,
    pdfVersion: '1.5',
    tagged: true,
    lang: 'en-NG',
    displayTitle: true,
    info,
    // Without a first font of its own, the package would open one that is never used.
    font: fonts[0] as unknown as string,
  });
  const has = parts.map((part, index) => {
    doc.registerFont(part, fonts[index]!);
    doc.font(part);
    const { font } = (doc as unknown as OpenedFont)._font;
    return (text: string) =>
      [...text].every((letter) => font.hasGlyphForCodePoint(letter.codePointAt(0)!));
  });
  /** Pieces of a text that one file can draw. A letter and its accents always stay together. */
  const split = (text: string) => {
    const pieces: { font: string; text: string }[] = [];
    for (const { segment } of graphemes.segment(text.normalize('NFC'))) {
      const last = pieces.at(-1);
      const index = has.findIndex((one) => one(segment));
      if (index < 0) throw new UnprintableError();
      if (last && has[parts.indexOf(last.font as (typeof parts)[number])]!(segment))
        last.text += segment;
      else pieces.push({ font: parts[index]!, text: segment });
    }
    return pieces;
  };
  return { doc, logo, split };
}

/** Whether every letter can be drawn. Asked before someone corrects a name. */
export async function isPrintable(...texts: string[]): Promise<boolean> {
  const { doc, split } = await openDocument({});
  try {
    texts.forEach(split);
    return true;
  } catch (error) {
    if (error instanceof UnprintableError) return false;
    throw error;
  } finally {
    doc.destroy();
  }
}

const indigo = '#2b3499';
const cyan = '#00aec7';
const ink = '#0f172a';
const muted = '#475569';
const width = 841.89;
const height = 595.28;

const dayOf = (at: Date) =>
  new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'Africa/Lagos' }).format(at);

export async function drawCertificate(content: CertificateContent): Promise<Buffer> {
  const { doc, logo, split } = await openDocument({
    Title: `${content.title}: ${content.eventTitle}`,
    Author: 'ICF Nigeria',
    Subject: `Certificate ${content.number}`,
    CreationDate: content.issuedAt,
  });
  const chunks: Buffer[] = [];
  const finished = new Promise<Buffer>((resolve, reject) => {
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });
  finished.catch(() => undefined); // The caller gets it below. Without this, an earlier error would hide it.
  try {
    draw(doc, logo, split, content);
  } catch (error) {
    doc.destroy();
    throw error;
  }
  doc.end();
  return finished;
}

function draw(
  doc: Doc,
  logo: Buffer,
  split: (text: string) => { font: string; text: string }[],
  content: CertificateContent,
) {
  const widthOf = (text: string, size: number) =>
    split(text).reduce(
      (sum, piece) => sum + doc.font(piece.font).fontSize(size).widthOfString(piece.text),
      0,
    );
  /** Lines that fit. A word that is too long by itself is cut between letters. */
  const wrap = (text: string, size: number, most: number) => {
    const lines: string[] = [];
    for (const word of text.trim().split(/\s+/)) {
      const longer = lines.length ? `${lines.at(-1)} ${word}` : word;
      if (lines.length && widthOf(longer, size) <= most) lines[lines.length - 1] = longer;
      else if (widthOf(word, size) <= most) lines.push(word);
      else {
        let rest = '';
        for (const { segment } of graphemes.segment(word)) {
          if (widthOf(rest + segment, size) > most) {
            lines.push(rest);
            rest = '';
          }
          rest += segment;
        }
        lines.push(rest);
      }
    }
    return lines;
  };
  const root = doc.struct('Document');
  doc.addStructure(root);
  const artifact = (paint: () => void) => {
    doc.markContent('Artifact', { type: 'Layout' });
    paint();
    doc.endMarkedContent();
  };
  type Place = { x: number; most: number; align: 'left' | 'center' };
  const middle: Place = { x: width / 2, most: 640, align: 'center' };
  /** Draws a text, smaller if it needs more lines than allowed, and returns where the next one can start. */
  const write = (
    tag: 'H1' | 'H2' | 'P',
    text: string,
    y: number,
    {
      size,
      colour = ink,
      lines = 1,
      least = 9,
    }: {
      size: number;
      colour?: string;
      lines?: number;
      least?: number;
    },
    place = middle,
  ) => {
    let used = size;
    while (used > least && wrap(text, used, place.most).length > lines) used -= 1;
    const rows = wrap(text, used, place.most);
    root.add(
      doc.struct(tag, { actual: `${text.normalize('NFC')} ` }, () => {
        rows.forEach((row, index) => {
          let x = place.align === 'center' ? place.x - widthOf(row, used) / 2 : place.x;
          for (const piece of split(row)) {
            doc.font(piece.font).fontSize(used).fillColor(colour);
            doc.text(piece.text, x, y + index * used * 1.3, { lineBreak: false });
            x += doc.widthOfString(piece.text);
          }
        });
      }),
    );
    return y + rows.length * used * 1.3;
  };

  artifact(() => {
    doc
      .rect(22, 22, width - 44, height - 44)
      .lineWidth(1.5)
      .stroke(indigo);
    doc.rect(22, 22, width - 44, 8).fill(indigo);
    doc.rect(22, 30, width - 44, 3).fill(cyan);
  });
  if (content.isSample)
    artifact(() => {
      doc.save();
      doc.rotate(-24, { origin: [width / 2, height / 2] });
      doc.font('latin').fontSize(150).fillColor('#e2e8f0');
      doc.text('SAMPLE', width / 2 - doc.widthOfString('SAMPLE') / 2, height / 2 - 90, {
        lineBreak: false,
      });
      doc.restore();
    });
  root.add(
    doc.struct('Figure', { alt: 'ICF Nigeria Chapter' }, () => {
      doc.image(logo, width / 2 - 75, 50, { fit: [150, 62], align: 'center' });
    }),
  );

  // Credit needs the room at the bottom.
  const gap = content.creditType ? 8 : 14;
  let y = write('H1', content.title, 126, { size: 30, colour: indigo, lines: 2 });
  y = write('P', content.lead, y + gap, { size: 13, colour: muted, lines: 2 });
  y = write('H2', content.recipientName, y + gap, { size: 34, lines: 1, least: 16 });
  y = write('P', content.statement, y + gap, { size: 13, colour: muted, lines: 2 });
  y = write('H2', content.eventTitle, y + gap, { size: 20, lines: 2, least: 12 });
  const minutes =
    content.minutesAttended === null ? '' : `. Attended for ${content.minutesAttended} minutes`;
  y = write('P', `${dayOf(content.startsAt)}${minutes}`, y + 6, { size: 13 });
  if (content.creditType)
    write('P', `${content.creditType}: ${content.creditWording}`, y + 8, {
      size: 12,
      lines: 3,
      least: 8,
    });

  const left: Place = { x: 62, most: 330, align: 'left' };
  write('P', `Issued on ${dayOf(content.issuedAt)}`, 508, { size: 11, colour: muted }, left);
  write('P', `Certificate ${content.number}`, 526, { size: 11, colour: ink }, left);
  if (content.signatoryName) {
    const right: Place = { x: width - 180, most: 230, align: 'center' };
    if (content.signature) {
      const picture = content.signature;
      root.add(
        doc.struct('Figure', { alt: `Signature of ${content.signatoryName}` }, () => {
          doc.image(Buffer.from(picture), width - 260, 442, {
            fit: [160, 52],
            align: 'center',
            valign: 'bottom',
          });
        }),
      );
    }
    artifact(() =>
      doc
        .moveTo(width - 290, 500)
        .lineTo(width - 70, 500)
        .lineWidth(0.75)
        .stroke(muted),
    );
    write('P', content.signatoryName, 508, { size: 12 }, right);
    write('P', content.signatoryRole!, 526, { size: 10, colour: muted }, right);
  }
  root.end();
}
