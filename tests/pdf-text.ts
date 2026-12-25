/** The words of a PDF that `certificate-document.ts` drew, in reading order, as a screen reader gets them. */
export function pdfText(body: Uint8Array): string[] {
  const raw = Buffer.from(body).toString('latin1');
  return [...raw.matchAll(/\/ActualText \(((?:\\[\s\S]|[^\\)])*)\)/g)].map(([, text]) => {
    const plain = text!.replace(/\\([nrtbf()\\])/g, (_, one: string) => {
      const named: Record<string, string> = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' };
      return named[one] ?? one;
    });
    const bytes = Buffer.from(plain, 'latin1');
    return (
      bytes[0] === 0xfe && bytes[1] === 0xff
        ? bytes.subarray(2).swap16().toString('utf16le')
        : plain
    ).trim();
  });
}
