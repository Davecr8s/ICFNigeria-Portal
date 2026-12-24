import { fileTypes, type FileType } from './kinds';

/** Keeps a name readable and harmless: no folders, control characters or text that reverses direction. */
export function safeName(name: string, type: FileType): string {
  const last = name.normalize('NFC').split(/[\\/]/).at(-1) ?? '';
  const stem = last
    .replace(/\.[^.]*$/, '')
    .replace(/[\p{C}\p{Zl}\p{Zp}<>:"|?*%;]/gu, '')
    .replace(/\s+/g, ' ')
    .replace(/^[. ]+|[. ]+$/g, '')
    .slice(0, 100)
    .trim();
  return `${stem || 'file'}.${fileTypes[type].extensions[0]}`;
}

/** Always a download, never shown inside the portal's own page. */
export function downloadHeader(name: string): string {
  const plain = name.normalize('NFKD').replace(/[^\w. ()-]/g, '_');
  const encoded = encodeURIComponent(name).replace(
    /['()*]/g,
    (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `attachment; filename="${plain}"; filename*=UTF-8''${encoded}`;
}
