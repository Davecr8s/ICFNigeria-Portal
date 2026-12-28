import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { tidyPaste } from '@/app/admin/dashboard/pages/paste';
import { isOwnPage } from '@/app/own-page';
import { completeLink, readLink } from '@/website/pages/links';
import {
  allOriginals,
  fieldsOf,
  missingIn,
  originalWords,
  pageIds,
  pages,
  readWords,
  WordsError,
} from '@/website/pages/registry';
import { docOf, linksOf, richText, textOf, type Doc } from '@/website/pages/rich';
import { RichText } from '@/website/pages/rich-text';
import { publicContent } from '@/website/search/content';
import { find, indexOf } from '@/website/search/engine';

// Dashboard step A2: what may enter the words of a page, and what comes out.
const rows = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock('@/modules/website', () => ({ readPublishedPages: rows.read }));
vi.mock('@/platform/database/client', () => ({ getDatabase: () => ({}) }));
const log = vi.hoisted(() => ({ error: vi.fn() }));
vi.mock('@/platform/logging/logger', () => ({ logger: log }));

const doc = (...content: unknown[]) => ({ type: 'doc', content });
const paragraph = (text: string, marks?: unknown[]) => ({
  type: 'paragraph',
  content: [{ type: 'text', text, ...(marks && { marks }) }],
});
const linkTo = (href: string) => doc(paragraph('here', [{ type: 'link', attrs: { href } }]));
const html = (value: unknown) =>
  renderToStaticMarkup(createElement(RichText, { doc: value as Doc, className: 'p' }));

describe('a link in the text', () => {
  it.each([
    'javascript:alert(1)',
    ' JaVaScRiPt:alert(1)',
    'java\nscript:alert(1)',
    'data:text/html,<script>1</script>',
    'vbscript:x',
    'http://example.test/',
    '//evil.test',
    '/\\evil.test',
    '\\\\evil.test',
    'https://icfnigeria.test@evil.test/',
    'https://localhost/',
    'ftp://example.test',
    'mailto:nobody',
    'mailto:ada@example.test?bcc=all@example.test',
    '#here',
    'about',
    '',
    `https://example.test/${'a'.repeat(500)}`,
  ])('is refused: %s', (href) => {
    expect(readLink(href)).toBeUndefined();
    expect(richText.safeParse(linkTo(href)).success).toBe(false);
  });

  it.each([
    ['/events', '/events'],
    ['/#our-impact', '/#our-impact'],
    ['https://example.test/a?b=1#c', 'https://example.test/a?b=1#c'],
    ['mailto:ada@example.test', 'mailto:ada@example.test'],
  ])('is accepted: %s', (href, read) => {
    expect(readLink(href)).toBe(read);
    expect(linksOf(richText.parse(linkTo(href)))).toEqual([read]);
  });

  it('is completed where people leave out the beginning', () => {
    expect(completeLink('www.example.test')).toBe('https://www.example.test');
    expect(completeLink(' example.test/a ')).toBe('https://example.test/a');
    expect(completeLink('ada@example.test')).toBe('mailto:ada@example.test');
    expect(completeLink('/events')).toBe('/events');
    expect(completeLink('javascript:alert(1)')).toBe('javascript:alert(1)');
  });

  it('may lead to our own pages for visitors, and to no other address of ours', () => {
    for (const path of ['/', '/about', '/events', '/gallery/any-album', '/shop/any-item', '/join'])
      expect(isOwnPage(path), path).toBe(true);
    for (const path of [
      '/abuot',
      '/admin',
      '/admin/dashboard',
      '/staff',
      '/member/directory',
      '/api/health',
      '/account/security',
      '/style-guide',
      '/go',
      '/gallery/a/b',
    ])
      expect(isOwnPage(path), path).toBe(false);
  });
});

describe('formatted text', () => {
  it('refuses every kind of content that is not on the list', () => {
    for (const bad of [
      doc({ type: 'image', attrs: { src: 'https://example.test/x.png' } }),
      doc({ type: 'codeBlock', content: [{ type: 'text', text: 'x' }] }),
      doc({ type: 'html', html: '<script>1</script>' }),
      doc({ type: 'heading', attrs: { level: 1 }, content: [] }),
      doc({ type: 'heading', attrs: { level: 2 }, content: [] }),
      doc(paragraph('x', [{ type: 'underline' }])),
      doc(paragraph('x', [{ type: 'textStyle', attrs: { color: 'red' } }])),
      doc({ type: 'paragraph', content: [{ type: 'text', text: { evil: 1 } }] }),
      doc(),
      { type: 'paragraph' },
      'text',
      null,
    ])
      expect(richText.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
  });

  it('drops details it does not know, and signs nobody can see', () => {
    const read = richText.parse(
      doc({
        type: 'paragraph',
        attrs: { style: 'color:red', onclick: 'alert(1)' },
        content: [
          {
            type: 'text',
            text: 'a\u0000b\ud800c',
            marks: [
              {
                type: 'link',
                attrs: { href: 'https://example.test/', class: 'x', onclick: 'alert(1)' },
              },
            ],
          },
        ],
      }),
    );
    expect(read).toEqual(
      doc(paragraph('abc', [{ type: 'link', attrs: { href: 'https://example.test/' } }])),
    );
  });

  it('refuses text that is too long or nested without end', () => {
    expect(richText.safeParse(docOf(['a'.repeat(10_000)])).success).toBe(true);
    expect(richText.safeParse(docOf(['a'.repeat(10_001)])).success).toBe(false);
    let deep: unknown = paragraph('x');
    for (let i = 0; i < 3000; i++) deep = { type: 'blockquote', content: [deep] };
    expect(richText.safeParse(doc(deep)).success).toBe(false);
  });

  it('becomes plain HTML in which nothing can run', () => {
    expect(html(docOf(['<script>alert(1)</script> & "x"']))).toBe(
      '<p class="p">&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;x&quot;</p>',
    );
    const bold = { type: 'bold' };
    const link = { type: 'link', attrs: { href: '/events' } };
    const out = html(
      doc(
        { type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text: 'Title' }] },
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'See ' },
            { type: 'text', text: 'our ', marks: [link] },
            { type: 'text', text: 'events', marks: [link, bold, { type: 'italic' }] },
            { type: 'hardBreak' },
            { type: 'text', text: 'soon' },
          ],
        },
        { type: 'bulletList', content: [{ type: 'listItem', content: [paragraph('one')] }] },
        { type: 'orderedList', content: [{ type: 'listItem', content: [paragraph('two')] }] },
        { type: 'blockquote', content: [paragraph('three')] },
        { type: 'paragraph' },
      ),
    ).replace(/ class="[^"]*"/g, '');
    // One link, although only a part of it is bold, and no empty paragraph at the end.
    expect(out).toBe(
      '<h3>Title</h3><p>See <a href="/events">our <strong><em>events</em></strong></a><br/>soon</p>' +
        '<ul><li><p>one</p></li></ul><ol><li><p>two</p></li></ol><blockquote><p>three</p></blockquote>',
    );
  });
});

describe('text from Word', () => {
  const word = (sign: string, text: string) =>
    `<p class=MsoListParagraphCxSpFirst style='text-indent:-.25in;mso-list:l0 level1 lfo1'><![if !supportLists]><span style='font-family:Symbol'>${sign}<span style='font:7.0pt "Times New Roman"'>&nbsp;&nbsp; </span></span><![endif]>${text}</p>`;

  it('keeps headings, lists and bold, and loses styles and hidden parts', () => {
    const out = tidyPaste(
      `<html><head><style>p{color:red}</style><xml><o:x>1</o:x></xml></head><body><!--StartFragment--><h1 style="color:red">Big</h1><h5>Little</h5><p class="MsoNormal" style='margin:0'><b>Bold</b></p>${word('·', 'one')}\n${word('·', 'two')}${word('1.', 'first')}<!--EndFragment--></body></html>`,
    );
    expect(out).toContain('<h3>Big</h3><h4>Little</h4>');
    expect(out).toContain('<b>Bold</b>');
    expect(out).toContain('<ul><li><p>one</p></li><li><p>two</p></li></ul><ol><li><p>first</p>');
    expect(out).not.toMatch(/style|<xml|StartFragment|supportLists|·/);
  });
});

describe('the pages that can be edited', () => {
  it('are pages for visitors, and their first words pass every rule', () => {
    expect(pageIds).toHaveLength(8);
    for (const id of pageIds) {
      expect(isOwnPage(pages[id].address), id).toBe(true);
      const words = originalWords(id);
      expect(readWords(id, words)).toEqual(words);
      expect(missingIn(id, words), id).toEqual([]);
      for (const [key] of fieldsOf(id)) expect(key).toMatch(/^[a-z][a-zA-Z0-9]*$/);
    }
  });

  it('take a new place from the project, ignore unknown ones, and name the field that is wrong', () => {
    const words = readWords('leadership', { closing: ' A  new\nline ', other: 'x' });
    expect(words).toEqual({ ...originalWords('leadership'), closing: 'A new line' });
    const wrong = (value: unknown) => {
      try {
        readWords('contact', value);
      } catch (error) {
        return error instanceof WordsError && [error.field, error.problem];
      }
    };
    expect(wrong({ moreHeading: 'a'.repeat(161) })).toEqual(['moreHeading', 'long']);
    expect(wrong({ moreText: linkTo('javascript:alert(1)') })).toEqual(['moreText', 'link']);
    expect(wrong({ moreText: 'plain' })).toEqual(['moreText', 'invalid']);
    expect(wrong(null)).toEqual(['', 'invalid']);
    expect(() => readWords('coachingWeek', { conferenceDay: '2027-02-30' })).toThrow(WordsError);
  });

  it('need all words of a group or none, and only optional places may be empty', () => {
    const about = originalWords('about');
    expect(missingIn('about', { ...about, whoHeading: ' ', whoMore: '' })).toEqual(['whoHeading']);
    expect(missingIn('about', { ...about, whoText: docOf([' ']) })).toEqual(['whoText']);
    expect(missingIn('about', { ...about, offer3Name: '' })).toEqual(['offer3Name']);
    expect(missingIn('about', { ...about, offer3Name: '', offer3Words: '' })).toEqual([]);
    expect(missingIn('about', { ...about, offer1Name: '', offer1Words: '' })).toHaveLength(2);
    const week = { ...originalWords('coachingWeek'), conferenceDay: '' };
    expect(missingIn('coachingWeek', week)).toEqual(['conferenceDay']);
  });
});

describe('what visitors read', () => {
  const load = async () => (await import('@/website/pages/published')).publishedWords;

  it('is the published text, and the first words where there is none', async () => {
    rows.read.mockResolvedValue([
      { page: 'leadership', version: 2, words: { closing: 'Say hello' } },
      { page: 'sample', version: 1, words: {} },
    ]);
    const words = await load();
    expect((await words('leadership')).closing).toBe('Say hello');
    expect(await words('about')).toEqual(originalWords('about'));
    expect(log.error).not.toHaveBeenCalled();
  });

  it('falls back to the first words and logs it, without the text, when something is wrong', async () => {
    const words = await load();
    rows.read.mockResolvedValue([
      { page: 'contact', version: 3, words: { moreText: linkTo('javascript:secret') } },
    ]);
    expect(await words('contact')).toEqual(originalWords('contact'));
    expect(log.error).toHaveBeenCalledTimes(1);
    rows.read.mockRejectedValue(new Error('select secret'));
    expect(await words('home')).toEqual(originalWords('home'));
    expect(log.error).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(log.error.mock.calls)).not.toContain('secret');
  });

  it('is found by search as soon as it changes', () => {
    const settings = {
      APP_ENV: 'test',
      APPLICATIONS_MODE: 'open',
      EVENTS_MODE: 'open',
      JOIN_URL: undefined,
      EVENTS_URL: undefined,
    } as const;
    const words = allOriginals();
    for (const id of pageIds) {
      const [key, field] = fieldsOf(id).findLast(([, { kind }]) => kind !== 'day')!;
      const changed = {
        ...words,
        [id]: { ...words[id], [key]: field.kind === 'rich' ? docOf(['Zanzibar']) : 'Zanzibar' },
      };
      expect(find(indexOf(publicContent(settings, words)), 'Zanzibar'), id).toEqual([]);
      const found = find(indexOf(publicContent(settings, changed)), 'Zanzibar');
      expect(
        found.map(({ href }) => href.split('#')[0]),
        `${id} ${key}`,
      ).toEqual([pages[id].address]);
    }
    expect(textOf(words.home.welcomeText)).toContain('Whether you are beginning');
  });
});
