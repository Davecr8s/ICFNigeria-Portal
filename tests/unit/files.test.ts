import sharp from 'sharp';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { createFileLink, isFileLinkValid, linkSeconds } from '@/platform/files/access';
import { detectType, extensionMatches, inspect, rebuildImage } from '@/platform/files/inspect';
import { fileKinds, kindRules } from '@/platform/files/kinds';
import { downloadHeader, safeName } from '@/platform/files/names';
import { keepDays } from '@/platform/files/retention';
import { createScanner } from '@/platform/files/scanner';
import { actorWith } from '../actor';
import { jpg, pdf, png, program, testVirus } from '../sample-files';

vi.mock('@/platform/config/env', () => ({
  getEnv: () => ({ AUTH_SECRET: 's'.repeat(40), APP_ENV: 'test' }),
}));

let photo: Buffer;
let drawing: Buffer;
beforeAll(async () => {
  [photo, drawing] = await Promise.all([jpg(), png()]);
});

describe('what a file really is', () => {
  it('comes from its contents, not its name', () => {
    expect(detectType(pdf())).toBe('application/pdf');
    expect(detectType(photo)).toBe('image/jpeg');
    expect(detectType(drawing)).toBe('image/png');
    for (const other of [program, Buffer.from('<svg/>'), Buffer.from('<html>'), Buffer.alloc(0)])
      expect(detectType(other)).toBeNull();
    expect(detectType(Buffer.from('Name,Email\nAda,'))).toBe('text/csv');
    expect(detectType(Buffer.from('\n <!doctype html>'))).toBeNull();
    // A program hidden behind a comment line is not a PDF.
    expect(detectType(Buffer.concat([program, pdf()]))).toBeNull();
  });

  it('must agree with the name', () => {
    expect(extensionMatches('a.PDF', 'application/pdf')).toBe(true);
    expect(extensionMatches('a.jpeg', 'image/jpeg')).toBe(true);
    for (const name of ['a.pdf.exe', 'a', 'pdf', 'a.png', 'a.pdf ', ''])
      expect(extensionMatches(name, 'application/pdf'), name).toBe(false);
  });
});

describe('inspection', () => {
  it('accepts sound files', async () => {
    expect(await inspect(pdf(), 'application/pdf')).toBeNull();
    expect(await inspect(photo, 'image/jpeg')).toBeNull();
    expect(await inspect(drawing, 'image/png')).toBeNull();
  });

  it.each([
    ['a cut-off document', () => pdf().subarray(0, 40), 'application/pdf', 'damaged'],
    ['a locked document', () => pdf('/Encrypt 5 0 R'), 'application/pdf', 'locked'],
    [
      'a document with a script',
      () => pdf('/OpenAction<</JS(x)>>'),
      'application/pdf',
      'active_content',
    ],
    ['a disguised script', () => pdf('/#4a#61vaScript 3 0 R'), 'application/pdf', 'active_content'],
    [
      'a document that starts a program',
      () => pdf('/A<</S/Launch>>'),
      'application/pdf',
      'active_content',
    ],
    ['a hidden attachment', () => pdf('/EmbeddedFiles 3 0 R'), 'application/pdf', 'active_content'],
    ['a cut-off photo', () => photo.subarray(0, photo.length / 2), 'image/jpeg', 'damaged'],
    ['a cut-off picture', () => drawing.subarray(0, drawing.length - 20), 'image/png', 'damaged'],
    [
      'something added after a picture',
      () => Buffer.concat([drawing, program]),
      'image/png',
      'damaged',
    ],
    ['a photo called a document', () => photo, 'application/pdf', 'wrong_type'],
  ] as const)('refuses %s', async (_name, bytes, type, expected) => {
    expect(await inspect(bytes(), type)).toBe(expected);
  });

  it('refuses a small file that unpacks into an enormous picture', async () => {
    const huge = await sharp({
      create: { width: 10_000, height: 6_000, channels: 3, background: '#fff' },
    })
      .png()
      .toBuffer();
    expect(huge.length).toBeLessThan(5_000_000);
    expect(await inspect(huge, 'image/png')).toBe('damaged');
  });

  it('draws a headshot again without its hidden details', async () => {
    expect(photo.includes('SAMPLE CAMERA')).toBe(true);
    const { body, type } = await rebuildImage(photo);
    expect(type).toBe('image/jpeg');
    expect(Buffer.from(body).includes('SAMPLE CAMERA')).toBe(false);
    expect((await sharp(body).metadata()).exif).toBeUndefined();
  });

  it('finds the test virus', async () => {
    const scanner = createScanner({ SCAN_MODE: 'local' });
    expect(await scanner.scan(Buffer.concat([pdf(), Buffer.from(testVirus)]))).toBe('infected');
    expect(await scanner.scan(pdf())).toBe('clean');
  });
});

describe('names', () => {
  it.each([
    ['../../etc/passwd.pdf', 'passwd.pdf'],
    ['C:\\Users\\Ada\\certificate.pdf', 'certificate.pdf'],
    ['a\r\nSet-Cookie: x=1.pdf', 'aSet-Cookie x=1.pdf'],
    ['report\u202Efdp.exe.pdf', 'reportfdp.exe.pdf'],
    ['"; drop.pdf', 'drop.pdf'],
    ['.pdf', 'file.pdf'],
    ['...', 'file.pdf'],
    ['Adé  résumé.PDF', 'Adé résumé.pdf'],
    [`${'x'.repeat(300)}.pdf`, `${'x'.repeat(100)}.pdf`],
  ])('%j is kept as %j', (given, kept) => {
    expect(safeName(given, 'application/pdf')).toBe(kept);
  });

  it('are always sent as a download', () => {
    const header = downloadHeader(safeName('Adé "x"\r\n.pdf', 'application/pdf'));
    expect(header).toMatch(/^attachment; filename="[\w. ()-]+"; filename\*=UTF-8''[\w.%-]+$/);
  });
});

describe('download links', () => {
  const actor = actorWith(['member']);
  const id = '3f0c1f5e-0000-4000-8000-000000000001';
  const now = 1_800_000_000_000;
  const query = new URL(createFileLink(actor, id, now), 'http://localhost').searchParams;
  const change = (name: string, value: string) => {
    const copy = new URLSearchParams(query);
    copy.set(name, value);
    return copy;
  };

  it('work for two minutes', () => {
    expect(isFileLinkValid(actor, id, query, now)).toBe(true);
    expect(isFileLinkValid(actor, id, query, now + linkSeconds * 1000 - 1000)).toBe(true);
    expect(isFileLinkValid(actor, id, query, now + linkSeconds * 1000)).toBe(false);
  });

  it('fail for another session, another file or any change', () => {
    expect(isFileLinkValid({ ...actor, sessionId: 'other' }, id, query, now)).toBe(false);
    expect(isFileLinkValid(actor, id.replace('1', '2'), query, now)).toBe(false);
    expect(isFileLinkValid(actor, id, new URLSearchParams(), now)).toBe(false);
    expect(isFileLinkValid(actor, id, change('key', ''), now)).toBe(false);
    expect(
      isFileLinkValid(actor, id, change('until', `${Number(query.get('until')) + 60}`), now),
    ).toBe(false);
    expect(isFileLinkValid(actor, id, change('until', 'NaN'), now)).toBe(false);
  });
});

it('keeps every period undecided until the privacy lead signs off', () => {
  expect(Object.keys(keepDays)).toEqual([...fileKinds]);
  expect(Object.values(keepDays).every((days) => days === null)).toBe(true);
});

it('accepts only documents and pictures, up to ten megabytes, and text only for imports and bank statements', () => {
  for (const kind of fileKinds) {
    expect(kindRules[kind].maxBytes).toBeLessThanOrEqual(10 * 1024 * 1024);
    for (const type of kindRules[kind].types)
      expect(
        [
          'import_source',
          'history_source',
          'bank_statement',
          'payout_report',
          'attendance_report',
        ].includes(kind)
          ? ['text/csv']
          : ['application/pdf', 'image/jpeg', 'image/png'],
      ).toContain(type);
  }
});
