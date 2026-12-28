import sharp from 'sharp';
import { fileTypes, type FileType, type Refusal } from './kinds';

const startsWith = (bytes: Uint8Array, signature: readonly number[]) =>
  signature.every((byte, index) => bytes[index] === byte);
const textIn = (bytes: Uint8Array) => Buffer.from(bytes).toString('latin1');

const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const pngEnd = Buffer.from([0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82]);

/** What the file really is, from its first bytes. The name and the browser's claim are not trusted. */
export function detectType(bytes: Uint8Array): FileType | null {
  if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) return 'application/pdf';
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith(bytes, png)) return 'image/png';
  // Web pages and drawings are text too, but never a table.
  return /^\s*[^\s<]/.test(readText(bytes) ?? '') ? 'text/csv' : null;
}

/** Plain UTF-8 text without the control characters that programs and other formats contain. */
export function readText(bytes: Uint8Array): string | null {
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(text) ? null : text;
  } catch {
    return null;
  }
}

export function extensionMatches(name: string, type: FileType): boolean {
  const extension = /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase() ?? '';
  return (fileTypes[type].extensions as readonly string[]).includes(extension);
}

/**
 * Looks for plain signs only. A PDF can hide things in compressed parts, which is why a real scanner is
 * still needed before real uploads (D19).
 */
function inspectPdf(bytes: Uint8Array): Refusal | null {
  const text = textIn(bytes);
  if (!text.slice(-2048).includes('%%EOF') || !/\bobj\b/.test(text)) return 'damaged';
  // `#4a` style escapes can spell the same name another way.
  const names = text.replace(/#([0-9a-f]{2})/gi, (_, hex: string) =>
    String.fromCharCode(Number.parseInt(hex, 16)),
  );
  if (/\/Encrypt\b/.test(names)) return 'locked';
  if (/\/(JavaScript|JS|Launch|EmbeddedFiles?|RichMedia|XFA)\b/.test(names))
    return 'active_content';
  return null;
}

// A small file can unpack into an enormous picture and use up the memory.
const largestPicture = 50_000_000;
const open = (bytes: Uint8Array) =>
  sharp(bytes, { limitInputPixels: largestPicture, failOn: 'error', animated: false });

async function inspectImage(bytes: Uint8Array, type: FileType): Promise<Refusal | null> {
  // Nothing may follow the end of a PNG. Phones add their own data after a JPG, so that is allowed.
  if (type === 'image/png' && !Buffer.from(bytes).subarray(-12).equals(pngEnd)) return 'damaged';
  try {
    const { format } = await open(bytes).metadata();
    if (`image/${format}` !== type) return 'wrong_type';
    await open(bytes).stats(); // Reads every pixel, so a cut-off picture fails here.
    return null;
  } catch {
    return 'damaged';
  }
}

export async function inspect(bytes: Uint8Array, type: FileType): Promise<Refusal | null> {
  if (detectType(bytes) !== type) return 'wrong_type';
  // Text cannot run. Its rows are checked by the import that uses it.
  if (type === 'text/csv') return null;
  return type === 'application/pdf' ? inspectPdf(bytes) : inspectImage(bytes, type);
}

/** For a place as wide as a screen. A PNG stays one, so that a logo keeps its see-through parts. */
async function rebuildLarge(bytes: Uint8Array, type: FileType) {
  const picture = open(bytes)
    .rotate()
    .resize({ width: 2560, height: 2560, fit: 'inside', withoutEnlargement: true });
  const body = await (
    type === 'image/png' ? picture.png() : picture.jpeg({ quality: 90 })
  ).toBuffer();
  return { type, body };
}

/** Draws the picture again. Location, camera details and anything hidden in the file are left behind. */
export async function rebuildImage(
  bytes: Uint8Array,
  /** Its own type, if it stays large. */
  large?: FileType,
): Promise<{ type: FileType; body: Uint8Array }> {
  if (large) return rebuildLarge(bytes, large);
  const body = await open(bytes)
    .rotate() // Applies the camera's rotation before that detail is dropped.
    .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
    .flatten({ background: '#ffffff' })
    .jpeg({ quality: 85 })
    .toBuffer();
  return { type: 'image/jpeg', body };
}

/** For a wide place on a page. */
export const wideCopy = (bytes: Uint8Array, size: 400 | 800 | 1200 | 1800 = 1200) =>
  open(bytes)
    .resize({ width: size, height: size, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer();

/** How large a checked picture is. */
export async function sizeOf(bytes: Uint8Array) {
  const { width, height } = await open(bytes).metadata();
  return { width, height };
}

/** A small square copy for lists and pages, so the full picture never leaves for another member. */
export const smallCopy = (bytes: Uint8Array) =>
  open(bytes).resize({ width: 400, height: 400, fit: 'cover' }).webp({ quality: 80 }).toBuffer();
