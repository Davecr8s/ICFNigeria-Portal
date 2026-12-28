import { expect, test, type Page } from '@playwright/test';
import { shot } from './shot';

// Website step W07: news, International Coaching Week, the way to membership and partners.
const region = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const news = (page: Page) => region(page, 'News & Articles');
const week = (page: Page) => region(page, 'International Coaching Week');
const journey = (page: Page) =>
  region(page, 'How to Become a Member of ICF Nigeria Charter Chapter');
const partners = (page: Page) => region(page, 'Our Partners');
const newest =
  'From Difficult Conversations to Courageous Leadership: Developing People, Delivering Results';

test('the four parts follow the section of the portal, in this order', async ({ page }) => {
  await page.goto('/');
  const ids = await page
    .getByRole('main')
    .locator('section[id]')
    .evaluateAll((all) => all.map(({ id }) => id));
  expect(ids).toEqual([
    'about-icf-nigeria',
    'our-impact',
    'news',
    'international-coaching-week',
    'membership-journey',
    'our-partners',
  ]);
});

test('the newest article leads, three more follow, and every link opens its article', async ({
  page,
}) => {
  await page.goto('/');
  await expect(news(page).getByRole('heading', { level: 3 })).toHaveText(newest);
  await expect(news(page).locator('time')).toHaveText([
    '24 December 2026',
    '17 December 2026',
    '14 December 2026',
    '13 December 2026',
  ]);
  // ICF Nigeria approved them, so no mark of a draft is left.
  await expect(page.getByText(/draft/i)).toHaveCount(0);
  await news(page)
    .getByRole('link', { name: `Read more: ${newest}` })
    .click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(newest);
  await page.goto('/');
  await news(page).getByRole('link', { name: 'View All Articles' }).click();
  await expect(page).toHaveURL(/\/news-and-articles$/);
  // Six on the first page, the newest of them above the others, and two on the second.
  const hrefs = new Set<string>();
  const titles = page.getByRole('main').locator('h2, h3').getByRole('link');
  for (const [path, count] of [
    ['/news-and-articles', 6],
    ['/news-and-articles?page=2', 2],
  ] as const) {
    await page.goto(path);
    await expect(titles).toHaveCount(count);
    for (const link of await titles.all()) hrefs.add((await link.getAttribute('href'))!);
  }
  expect(hrefs.size).toBe(8);
  for (const href of hrefs) {
    const answer = await page.request.get(href);
    expect(answer.status(), href).toBe(200);
  }
  expect((await page.request.get('/news-and-articles/no-such-article')).status()).toBe(404);
});

test('an article shows its day, its author if known, its picture and its parts', async ({
  page,
}) => {
  await page.goto(
    '/news-and-articles/the-manager-as-a-coach-leadership-for-the-future-of-work-yetunde-anibaba-impact-magazine-2025',
  );
  const main = page.getByRole('main');
  await expect(main.getByText('30 November 2026 · Yetunde Anibaba')).toBeVisible();
  const words = main.getByRole('article');
  await expect(words.getByRole('heading', { level: 2 })).toHaveCount(5);
  await expect(main.locator('blockquote')).toContainText('say less and listen more');
  await expect(words.getByRole('listitem')).toHaveCount(8);
  const image = words.getByRole('img');
  await expect.poll(() => image.evaluate((one: HTMLImageElement) => one.naturalWidth)).not.toBe(0);
  await main.getByRole('link', { name: 'News & Articles' }).click();
  await expect(page).toHaveURL(/\/news-and-articles$/);
});

test('International Coaching Week has its page, with the confirmed day and place', async ({
  page,
}) => {
  await page.goto('/');
  await expect(week(page)).toContainText('Conference: 11 May 2027, Eko Convention Center');
  await week(page).getByRole('link', { name: 'Explore International Coaching Week' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('International Coaching Week');
  await expect(page.getByRole('main')).toContainText('once ICF Nigeria has confirmed it');
  await expect(page.getByRole('main')).toContainText(
    'Conference: 11 May 2027, Eko Convention Center',
  );
  await page.getByRole('link', { name: 'A Decade of Impact' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('A Decade of Impact');
});

test('four steps stand by themselves, without a button', async ({ page }) => {
  await page.goto('/');
  await expect(journey(page).getByRole('listitem').getByRole('heading')).toHaveText([
    'Create Your Account',
    'Apply for Membership',
    'Get Approved, Then Pay',
    'Get Onboarded',
  ]);
  await expect(journey(page).getByRole('link')).toHaveCount(0);
  await expect(journey(page)).not.toContainText('No ICF Global ID');
});

for (const width of [320, 390, 768, 1024, 1440])
  test(`the section of the portal: grey, its name on the photograph, steps below, at ${width} pixels`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    const section = page.locator('.website-portal');
    await expect(page.locator('#how-to-join')).toHaveCount(1);
    const name = section.getByRole('heading', { name: 'ICF Portal - How to join' });
    await expect(name).toHaveCSS('background-color', 'rgb(43, 55, 155)');
    await expect(name).toHaveCSS('color', 'rgb(255, 255, 255)');
    await expect(name).toHaveCSS('text-transform', 'uppercase');
    const note = section.getByText('No ICF Global ID? You can still apply.');
    await expect(note).toHaveCSS('color', 'rgb(82, 90, 102)');
    const seen = await section.evaluate((area) => {
      const box = (query: string) => area.querySelector(query)!.getBoundingClientRect();
      const [name, photo, steps] = [
        box('#how-to-join-heading'),
        box('#how-to-join img'),
        box('ol'),
      ];
      // What the browser really paints, whichever way it writes the colour.
      const paper = document.createElement('canvas').getContext('2d')!;
      paper.fillStyle = getComputedStyle(area).backgroundColor;
      paper.fillRect(0, 0, 1, 1);
      return {
        corner: [name.top - photo.top, photo.right - name.right],
        narrower: name.width < photo.width,
        line: name.height,
        gap: steps.top - photo.bottom,
        wide: [area.getBoundingClientRect().left, area.getBoundingClientRect().width - innerWidth],
        grey: [...paper.getImageData(0, 0, 1, 1).data],
      };
    });
    for (const one of [...seen.corner, seen.gap]) expect(Math.abs(one)).toBeLessThan(1);
    expect([seen.narrower, ...seen.wide]).toEqual([true, 0, 0]);
    expect(seen.line, 'one line').toBeLessThan(50);
    for (const part of seen.grey.slice(0, 3)) {
      expect(part).toBeGreaterThan(225);
      expect(part).toBeLessThan(240);
    }
    // The words stand beside or below the button, never above it.
    const button = section.getByRole('link', { name: 'Apply for Membership' }).last();
    const [first, second] = [(await button.boundingBox())!, (await note.boundingBox())!];
    expect(second.x >= first.x + first.width || second.y >= first.y + first.height).toBe(true);
  });

test('where applications are closed the section promises none', async ({ page }) => {
  await page.goto('http://localhost:3211');
  await expect(
    page.locator('.website-portal').getByRole('link', { name: 'Apply for Membership' }).last(),
  ).toHaveAttribute('href', 'https://www.example.test/join');
});

test('search finds articles, the feature and partners', async ({ page }) => {
  for (const [words, title, address] of [
    ['courageous leadership', newest, /\/news-and-articles\/from-difficult/],
    ['coaching week', 'International Coaching Week', /\/international-coaching-week$/],
    ['huawei', 'Our Partners', /\/#our-partners$/],
  ] as const) {
    await page.goto(`/search?q=${encodeURIComponent(words)}`);
    await page.getByRole('main').getByRole('link', { name: title }).first().click();
    await expect(page).toHaveURL(address);
  }
});

const place = (page: Page) =>
  partners(page)
    .locator('.website-partners-track')
    .evaluate((strip) => new DOMMatrix(getComputedStyle(strip).transform).m41);
const away = (page: Page) => page.mouse.move(5, 5);
/** How far the logos go in a part of a second. */
async function travelled(page: Page) {
  const before = await place(page);
  await page.waitForTimeout(500);
  return before - (await place(page));
}
async function toPartners(page: Page) {
  await page.goto('/');
  await partners(page).scrollIntoViewIfNeeded();
  await away(page);
  await expect.poll(() => place(page)).toBeLessThan(-1);
}

test('the logos move without an end, and wait for the pointer and the keyboard', async ({
  page,
}) => {
  await toPartners(page);
  expect(await travelled(page)).toBeGreaterThan(5);
  const strip = partners(page).locator('.website-partners-window');
  await strip.hover();
  await expect.poll(() => travelled(page)).toBe(0);
  await away(page);
  await expect.poll(() => travelled(page)).toBeGreaterThan(5);

  // Only the logos are to be seen.
  await expect(partners(page).getByRole('button')).toHaveCount(0);
  await expect(partners(page).getByRole('heading')).toHaveClass('sr-only');
  await page.keyboard.press('Tab');
  const link = partners(page).getByRole('link', { name: 'Deekay Group of Companies' });
  await link.focus();
  await expect(link).toBeFocused();
  await expect(link).toBeInViewport({ ratio: 1 });
  expect(await travelled(page)).toBe(0);
});

test('the end of the logos meets their beginning without a jump or a gap', async ({ page }) => {
  await page.setViewportSize({ width: 2560, height: 900 });
  await toPartners(page);
  const seen = await partners(page)
    .locator('.website-partners-track')
    .evaluate((strip) => {
      const [motion] = strip.getAnimations();
      motion!.pause();
      const round = Number(motion!.effect!.getTiming().duration);
      const first = (time: number) => {
        motion!.currentTime = time;
        // The logos on the screen, whichever copy they belong to.
        return [...strip.querySelectorAll('img')]
          .map((one) => ({ box: one.getBoundingClientRect(), src: one.getAttribute('src') }))
          .filter(({ box }) => box.right > 0 && box.left < innerWidth)
          .map(({ box, src }) => `${src} ${Math.round(box.left)}`);
      };
      const lists = [...strip.querySelectorAll('ul')].map((one) => one.getBoundingClientRect());
      const start = first(0);
      const end = first(round - 0.01);
      return {
        start,
        end,
        widths: lists.map(({ width }) => Math.round(width)),
        edge: strip.scrollWidth,
      };
    });
  expect(seen.start.length).toBeGreaterThan(8);
  expect(seen.end).toEqual(seen.start);
  expect(new Set(seen.widths).size).toBe(1);
  // At the end of a round the last copy still reaches beyond the screen.
  expect(seen.edge - seen.widths[0]!).toBeGreaterThan(2560);
});

test('a finger pushes the logos, and does not open a website by it', async ({
  browser,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Only Chromium lets a test move a finger');
  const context = await browser.newContext({
    baseURL: process.env.APP_URL,
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });
  const page = await context.newPage();
  await toPartners(page);
  const box = (await partners(page).locator('.website-partners-window').boundingBox())!;
  const y = box.y + box.height / 2;
  const before = await place(page);
  const wire = await context.newCDPSession(page);
  const touch = (type: string, x?: number) =>
    wire.send('Input.dispatchTouchEvent', {
      type: type as 'touchStart',
      touchPoints: x === undefined ? [] : [{ x, y }],
    });
  await touch('touchStart', 340);
  for (const x of [300, 240, 180, 100]) await touch('touchMove', x);
  const pushed = before - (await place(page));
  expect(pushed).toBeGreaterThan(200);
  expect(pushed).toBeLessThan(300);
  // Held still, until the finger leaves.
  expect(await travelled(page)).toBe(0);
  await touch('touchEnd');
  await expect.poll(() => travelled(page)).toBeGreaterThan(5);
  expect(context.pages()).toHaveLength(1);
  await context.close();
});

test('people who ask for less movement, or have no scripts, see all logos in rows', async ({
  browser,
}) => {
  for (const options of [{ reducedMotion: 'reduce' }, { javaScriptEnabled: false }] as const) {
    const context = await browser.newContext({ baseURL: process.env.APP_URL, ...options });
    const page = await context.newPage();
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/');
      const logos = partners(page).locator('img:visible');
      await expect(logos).toHaveCount(17);
      for (const logo of await logos.all()) {
        const { x, width: wide } = (await logo.boundingBox())!;
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x + wide).toBeLessThanOrEqual(width);
      }
    }
    await context.close();
  }
});

test('the logos are grey, and only the one under the pointer or the keyboard has its colours', async ({
  page,
}) => {
  await toPartners(page);
  const colours = () =>
    partners(page)
      .locator('img')
      .evaluateAll((all) =>
        all
          .filter((one) => getComputedStyle(one).filter !== 'grayscale(1)')
          .map((one) => one.getAttribute('src')),
      );
  expect(await colours()).toEqual([]);
  const window = (await partners(page).locator('.website-partners-window').boundingBox())!;
  // The strip stops under the pointer. Then the pointer goes onto a logo.
  await page.mouse.move(window.x + window.width / 2, window.y + 2);
  await expect.poll(() => travelled(page)).toBe(0);
  const at = await partners(page)
    .locator('img')
    .evaluateAll((all) => {
      const one = all.find((image) => image.getBoundingClientRect().left > innerWidth / 3)!;
      const { x, y, width, height } = one.getBoundingClientRect();
      return { x: x + width / 2, y: y + height / 2, src: one.getAttribute('src') };
    });
  await page.mouse.move(at.x, at.y);
  await expect.poll(colours).toEqual([at.src]);
  await away(page);
  await expect.poll(colours).toEqual([]);
  await page.keyboard.press('Tab');
  await partners(page).getByRole('link', { name: 'Huawei' }).focus();
  await expect.poll(colours).toEqual(['/images/partners/huawei.webp']);
});

test('people who listen to the page hear every partner once', async ({ page }) => {
  await page.goto('/');
  await expect(partners(page).getByRole('list')).toHaveCount(1);
  await expect(partners(page).getByRole('img')).toHaveCount(17);
  const links = partners(page).getByRole('link');
  await expect(links).toHaveCount(7);
  for (const link of await links.all()) {
    await expect(link).toHaveAccessibleName(/\(opens in a new tab\)$/);
    await expect(link).toHaveAttribute('rel', 'noreferrer');
  }
  // Copies can neither be heard nor reached.
  expect(
    await partners(page)
      .locator('[aria-hidden="true"]')
      .evaluateAll((all) =>
        all.every((copy) =>
          [...copy.querySelectorAll('a, img')].every(
            (one) => one.getAttribute('alt') === '' || (one as HTMLElement).tabIndex === -1,
          ),
        ),
      ),
  ).toBe(true);
});

for (const width of [320, 390, 768, 1024, 1440, 2560])
  test(`everything fits, undistorted, at ${width} pixels`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    for (const image of [news(page).getByRole('img'), week(page).getByRole('img')]) {
      await image.scrollIntoViewIfNeeded();
      await expect
        .poll(() => image.evaluate((one: HTMLImageElement) => one.naturalWidth))
        .toBeGreaterThan(0);
    }
    const box = async (part: ReturnType<typeof news>) => (await part.boundingBox())!;
    const [left, right] = [await box(news(page)), await box(week(page))];
    if (width >= 1024) {
      // Beside each other, about 60 to 40, and equally high.
      expect(left.width / (left.width + right.width)).toBeCloseTo(0.6, 1);
      expect([right.y, right.height]).toEqual([left.y, left.height]);
    } else expect(right.y).toBeGreaterThanOrEqual(left.y + left.height);
    const seen = await page.evaluate(() => {
      const parts = ['news', 'international-coaching-week', 'membership-journey', 'our-partners'];
      const cover = document.querySelector('#international-coaching-week img')!;
      const picture = document.querySelector<HTMLImageElement>('#news img')!;
      return {
        page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        out: parts.flatMap((id) =>
          [...document.querySelectorAll(`#${id} :is(h2, h3, p, a, time):not(.sr-only)`)]
            .filter((one) => !one.closest('.website-partners-window'))
            .filter((one) => {
              const { left, right } = one.getBoundingClientRect();
              return left < 0 || right > innerWidth || one.scrollWidth > one.clientWidth + 1;
            })
            .filter((one) => getComputedStyle(one).display !== 'inline')
            .map((one) => one.textContent),
        ),
        fit: getComputedStyle(cover).objectFit,
        // The featured picture is shown whole.
        ratio:
          picture.clientWidth / picture.clientHeight - picture.naturalWidth / picture.naturalHeight,
      };
    });
    expect([seen.page, seen.out, seen.fit]).toEqual([0, [], 'cover']);
    expect(Math.abs(seen.ratio)).toBeLessThan(0.03);
  });

test('enlarged text stays on the screen, on the homepage and in an article', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const path of ['/', '/news-and-articles', '/news-and-articles/icw-2025']) {
    await page.goto(path);
    await page.evaluate(() => (document.documentElement.style.fontSize = '32px'));
    const parts =
      path === '/' ? '#news, #international-coaching-week, #membership-journey' : 'main';
    const out = await page
      .locator(parts)
      .evaluateAll((all) =>
        all.flatMap((area) =>
          [...area.querySelectorAll('p, h1, h2, h3, a, li')]
            .filter((one) => one.getBoundingClientRect().right > innerWidth + 1)
            .map((one) => `${one.tagName} ${one.textContent!.slice(0, 40)}`),
        ),
      );
    expect(out, path).toEqual([]);
  }
});

test('nothing comes from another website, and pictures wait until somebody comes near', async ({
  page,
}) => {
  const others: string[] = [];
  page.on('request', (request) => {
    if (!request.url().startsWith(process.env.APP_URL!) && !request.url().startsWith('data:'))
      others.push(request.url());
  });
  for (const path of ['/', '/news-and-articles', '/international-coaching-week']) {
    await page.goto(path);
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(300);
  }
  expect(others).toEqual([]);
  await page.goto('/');
  for (const image of await page.locator('#news img, #our-partners img').all())
    await expect(image).toHaveAttribute('loading', 'lazy');
});

test('pictures of the new parts and pages', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  for (const [device, width, height] of [
    ['phone', 390, 844],
    ['tablet', 768, 1024],
    ['desktop', 1440, 900],
    ['wide', 1920, 1080],
  ] as const) {
    await page.setViewportSize({ width, height });
    for (const [name, path] of [
      ['home', '/'],
      ['news', '/news-and-articles'],
      ['article', '/news-and-articles/icw-2025'],
      ['week', '/international-coaching-week'],
    ] as const) {
      await page.goto(path);
      // The logos never stand still, so the page is scrolled instead of each picture.
      const height = await page.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0; y < height; y += 700) {
        await page.evaluate((y) => scrollTo(0, y), y);
        await page.waitForTimeout(50);
      }
      await page.waitForLoadState('networkidle');
      await page.evaluate(() => scrollTo(0, 0));
      await shot(page, `w07-${name}-${device}`);
    }
  }
});
