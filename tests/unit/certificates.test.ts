import { describe, expect, it } from 'vitest';
import {
  drawCertificate,
  isPrintable,
  UnprintableError,
  type CertificateContent,
} from '@/modules/education/certificate-document';
import { newNumber } from '@/modules/education/certificates';
import { pdfText } from '../pdf-text';

// Every name and word here is invented.
const content: CertificateContent = {
  number: '2026-AAAAA-BBBBB',
  issuedAt: new Date('2026-12-25T23:30:00Z'),
  recipientName: 'Ọláwálé Ńkẹ́m Example',
  eventTitle: 'Listening (part 2) \\ practice',
  startsAt: new Date('2026-12-02T23:30:00Z'),
  minutesAttended: null,
  title: 'Invented certificate',
  lead: 'This paper says that',
  statement: 'came to',
  signatoryName: 'Bola Example',
  signatoryRole: 'Education Director',
  signature: null,
  creditType: null,
  creditWording: null,
};

describe('the PDF of a certificate', () => {
  it('says exactly what it was given, with days as in Lagos', async () => {
    const body = await drawCertificate(content);
    expect(body.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pdfText(body)).toEqual([
      'Invented certificate',
      'This paper says that',
      'Ọláwálé Ńkẹ́m Example'.normalize('NFC'),
      'came to',
      'Listening (part 2) \\ practice',
      '3 December 2026',
      'Issued on 26 December 2026',
      'Certificate 2026-AAAAA-BBBBB',
      'Bola Example',
      'Education Director',
    ]);
  });

  it('adds minutes, credit and nobody to sign only when told', async () => {
    const more = { minutesAttended: 60, creditType: 'Practice', creditWording: 'Invented words' };
    const words = pdfText(await drawCertificate({ ...content, ...more, signatoryName: null }));
    expect(words).toContain('3 December 2026. Attended for 60 minutes');
    expect(words).toContain('Practice: Invented words');
    expect(words).not.toContain('Education Director');
  });

  it('gives the same bytes again, so that a repeated job changes nothing', async () => {
    const [first, second] = [await drawCertificate(content), await drawCertificate(content)];
    expect(first.equals(second)).toBe(true);
    const other = await drawCertificate({ ...content, recipientName: 'Ada Example' });
    expect(first.equals(other)).toBe(false);
  });

  it('stays on one page with the longest words that fit in the forms', async () => {
    const long = await drawCertificate({
      ...content,
      recipientName: 'W'.repeat(200),
      eventTitle: 'W'.repeat(150),
      title: 'W'.repeat(60),
      lead: 'W'.repeat(160),
      statement: 'W'.repeat(200),
    });
    expect(long.toString('latin1').match(/\/Type \/Page\b/g)).toHaveLength(1);
  });

  it('prints Nigerian and European letters, and stops at any other', async () => {
    for (const name of ['Ẹ̀bùn Ṣọlá', 'Ngọzị Ụ́zọ̀ma', 'Ɗan Ƙwari Ƴar Ɓala', 'Zoë Łukasz Şen', 'n̄ ṣ́'])
      expect(await isPrintable(name, name.normalize('NFD')), name).toBe(true);
    for (const name of ['李 Example', 'Ada 🎓', 'عائشة'])
      expect(await isPrintable(name), name).toBe(false);
    await expect(drawCertificate({ ...content, recipientName: '李' })).rejects.toThrow(
      UnprintableError,
    );
  });
});

it('numbers certificates by year, and in a way nobody can guess', () => {
  const numbers = Array.from({ length: 500 }, () => newNumber(new Date('2026-05-01')));
  for (const one of numbers)
    expect(one).toMatch(/^2026-[0-9A-HJKMNP-TV-Z]{5}-[0-9A-HJKMNP-TV-Z]{5}$/);
  expect(new Set(numbers).size).toBe(500);
});
