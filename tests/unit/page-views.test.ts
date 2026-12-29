import { describe, expect, it } from 'vitest';
import { openRoutes, protectedRoutes } from '@/app/routes';
import { topOf } from '@/app/admin/dashboard/page-views/scale';
import { isCounted, sourceOf } from '@/website/views/kinds';

// Dashboard step A5.2: which addresses are counted, and what is said about where a visit came from.
const example = (route: string) =>
  route
    .replace('/events/[id]', '/events/11111111-2222-4333-8444-555555555555')
    .replace(/\[\w+\]/, 'one-of-them');

describe('which pages are counted', () => {
  it('is only public pages, and every other address is named here', () => {
    const pages = openRoutes.filter((route) => !route.startsWith('/api/'));
    expect(pages.filter((route) => isCounted(example(route)))).toEqual([
      '/',
      '/about',
      '/leadership',
      '/membership-directory',
      '/news-and-articles',
      '/news-and-articles/[address]',
      '/international-coaching-week',
      '/gallery',
      '/gallery/[album]',
      '/shop',
      '/shop/[item]',
      '/faqs',
      '/contact',
      '/join',
      '/events',
      '/events/[id]',
      '/support',
      '/terms-and-conditions',
      '/privacy',
    ]);
    for (const { path } of protectedRoutes) expect(isCounted(example(path)), path).toBe(false);
  });

  it('leaves out what is behind an address, and anything odd', () => {
    for (const path of [
      '',
      'about',
      '/about/',
      '/about?name=ada',
      '/contact#form',
      '/events/place?token=secret',
      '/news-and-articles/Ada Example',
      '/news-and-articles/a/b',
      `/shop/${'x'.repeat(121)}`,
      '/\nabout',
      '/about\n',
      '//example.test',
    ])
      expect(isCounted(path), JSON.stringify(path)).toBe(false);
  });
});

describe('where a visit came from', () => {
  it.each([
    ['', 'direct'],
    ['not an address', 'direct'],
    ['http://localhost:3000/about', 'site'],
    ['https://www.google.com/', 'search'],
    ['https://google.com.ng/search?q=private', 'search'],
    ['android-app://com.google.android.googlequicksearchbox/', 'search'],
    ['https://www.bing.com/', 'search'],
    ['https://duckduckgo.com/', 'search'],
    ['https://mail.google.com/', 'other'],
    ['https://www.linkedin.com/feed', 'social'],
    ['https://lnkd.in/x', 'social'],
    ['https://l.facebook.com/', 'social'],
    ['https://t.co/x', 'social'],
    ['android-app://com.linkedin.android/', 'social'],
    ['https://coachingfederation.org/', 'other'],
    // Names that only look like one.
    ['https://notgoogle.com/', 'other'],
    ['https://www.google.com.example.test/', 'other'],
    ['https://netflix.com/', 'other'],
    ['http://localhost:3210/about', 'other'],
  ])('%s is %s', (referrer, source) => {
    expect(sourceOf(referrer, 'localhost:3000')).toBe(source);
  });
});

it('writes round numbers beside the chart', () => {
  expect([1, 2, 3, 5, 7, 10, 11, 39, 41, 100, 101, 5999].map(topOf)).toEqual([
    2, 2, 4, 6, 10, 10, 20, 40, 60, 100, 200, 6000,
  ]);
});
