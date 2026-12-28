import { expect, test, type Page } from '@playwright/test';
import { shot } from './shot';

// Website step W04: the slides at the top of the homepage.
const slides = [
  ['Empowering Coaches. Transforming Lives.', 'Discover ICF Nigeria', '/about'],
  ['Great Coaching Starts With Connection.', 'Become a Member', '/#how-to-join'],
  ['Learn More. Grow Further.', 'Explore Events', '/events'],
  ['Leadership That Inspires Change.', 'Meet Our Leadership', '/leadership'],
  ['Find Your Coaching Community.', 'Apply for Membership', '/join'],
] as const;
const noAvif =
  'This engine on Windows shows no AVIF pictures and takes the WebP copy, unlike Safari itself';
const hero = (page: Page) => page.getByRole('region', { name: 'Introduction to ICF Nigeria' });
const heading = (page: Page) => hero(page).getByRole('heading');
const button = (page: Page, name: string | RegExp) => hero(page).getByRole('button', { name });
const shows = (page: Page, number: number) =>
  expect(heading(page)).toHaveText(slides[number - 1]![0]);
/** Moves the clock of the page. The slider looks at it four times a second. */
const wait = (page: Page, seconds: number) => page.clock.runFor(seconds * 1000);
/** Photographs of the slides. entry.spec.ts names every photograph that a phone gets, also those further down. */
const files = (page: Page) => {
  const seen: string[] = [];
  page.on('request', (request) => {
    const { pathname } = new URL(request.url());
    if (/^\/hero\/(?!website\/(conversation|listening)-)/.test(pathname))
      seen.push(pathname.split('/').at(-1)!);
  });
  return seen;
};
/** What the brief asks for: 200 pixels on a phone, 500 on a tablet, 700 on a computer. */
const heightAt = (width: number) => (width < 640 ? 200 : width < 1024 ? 500 : 700);
/** Before scripts are ready the slider stands still, as for people who ask for less movement. */
const ready = (page: Page) =>
  expect
    .poll(() =>
      button(page, 'Next slide').evaluate((one) =>
        Object.keys(one).some((key) => key.startsWith('__reactProps')),
      ),
    )
    .toBe(true);
/** The page with a clock of ours, ready for use, and with the pointer away from the slides. */
async function openWithClock(page: Page) {
  await page.clock.install();
  await page.goto('/');
  await ready(page);
}

test('five slides, each with its words, its link and its photograph', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('ICF Nigeria');
  for (const [at, [words, label, href]] of slides.entries()) {
    await button(page, `Slide ${at + 1}: ${words}`).click();
    await shows(page, at + 1);
    await expect(hero(page).getByRole('group', { name: `${at + 1} of 5` })).toBeVisible();
    // Only the slide that shows can be reached.
    await expect(hero(page).getByRole('link')).toHaveCount(1);
    await expect(hero(page).getByRole('link', { name: label })).toHaveAttribute('href', href);
    await expect
      .poll(() =>
        hero(page)
          .getByRole('img')
          .evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0),
      )
      .toBe(true);
  }
  const alts = await hero(page)
    .locator('img')
    .evaluateAll((all) => all.map((image) => image.getAttribute('alt')!));
  expect(new Set(alts).size).toBe(5);
  for (const alt of alts) expect(alt).not.toMatch(/ICF|member|leader(?!ing|ship)|board of/i);
});

test('each link opens a page that exists', async ({ page }) => {
  for (const [at, [words, label, href]] of slides.entries()) {
    await page.goto('/');
    await button(page, `Slide ${at + 1}: ${words}`).click();
    await hero(page).getByRole('link', { name: label }).click();
    await expect(page).toHaveURL(new RegExp(`${href.replace('/', '\\/')}$`));
    expect((await page.request.get(href)).status(), href).toBe(200);
    if (href.includes('#'))
      await expect(page.getByRole('heading', { name: 'How to join' })).toBeInViewport();
  }
});

test('the slides change by themselves every seven seconds and start again after the last', async ({
  page,
}) => {
  await openWithClock(page);
  await wait(page, 5);
  await shows(page, 1);
  for (const next of [2, 3, 4, 5, 1]) {
    await wait(page, 7.25);
    await shows(page, next);
  }
});

test('the pointer does not stop the slides, wherever it rests', async ({ page }) => {
  await openWithClock(page);
  await heading(page).hover();
  await wait(page, 7.25);
  await shows(page, 2);
  await button(page, 'Next slide').hover();
  await wait(page, 7.25);
  await shows(page, 3);
  await hero(page).getByRole('link').hover();
  await wait(page, 7.25);
  await shows(page, 4);
});

test('the slides wait for the keyboard, an open menu, search and a reader further down', async ({
  page,
}) => {
  await openWithClock(page);
  await page.keyboard.press('Tab');
  await hero(page).getByRole('link').focus();
  await wait(page, 30);
  await shows(page, 1);
  await hero(page)
    .getByRole('link')
    .evaluate((link) => (link as HTMLElement).blur());

  await page.getByRole('banner').locator('summary:visible', { hasText: 'About Us' }).click();
  await wait(page, 30);
  await shows(page, 1);
  await page.keyboard.press('Escape');
  await page.getByRole('banner').getByRole('link', { name: 'Search' }).click();
  await wait(page, 30);
  await shows(page, 1);
  await page.keyboard.press('Escape');
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  await wait(page, 7.5);
  await shows(page, 2);
  await page.evaluate(() => scrollTo(0, 1100));
  await wait(page, 30);
  await shows(page, 2);
});

test('arrows and markers choose a slide, which gets its seven seconds before the next', async ({
  page,
}) => {
  await openWithClock(page);
  // There is nothing to press to make them move.
  await expect(button(page, /play|pause/i)).toHaveCount(0);
  await expect(hero(page).getByRole('button')).toHaveCount(7);
  for (const [name, chosen, next] of [
    ['Next slide', 2, 3],
    ['Previous slide', 2, 3],
    [/^Slide 5/, 5, 1],
    ['Previous slide', 5, 1],
  ] as const) {
    await wait(page, 5);
    await button(page, name).click();
    await shows(page, chosen);
    await wait(page, 6);
    await shows(page, chosen);
    await wait(page, 1.5);
    await shows(page, next);
  }
  await expect(button(page, /^Slide 1/)).toHaveAttribute('aria-current', 'true');
  await expect(hero(page).locator('button[aria-current]')).toHaveCount(1);
});

test('by keyboard alone: every control works and can be seen', async ({ page }) => {
  await openWithClock(page);
  await page.keyboard.press('Tab');
  await button(page, 'Next slide').focus();
  // Screen readers hear a slide that somebody chose, never one that came by itself.
  const place = hero(page).locator('[aria-live]');
  await expect(place).toHaveAttribute('aria-live', 'off');
  await page.keyboard.press('Enter');
  await shows(page, 2);
  await expect(place).toHaveAttribute('aria-live', 'polite');
  const outline = await button(page, 'Next slide').evaluate((one) => {
    const { outlineStyle, outlineWidth } = getComputedStyle(one);
    return [outlineStyle, parseFloat(outlineWidth)];
  });
  expect(outline).toEqual(['solid', 3]);
  await button(page, 'Previous slide').focus();
  await page.keyboard.press('Space');
  await shows(page, 1);
  await button(page, 'Previous slide').evaluate((one) => (one as HTMLElement).blur());
  await wait(page, 7.5);
  await shows(page, 2);
  await expect(place).toHaveAttribute('aria-live', 'off');
});

test('less movement: the slides stand still until somebody chooses one', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.install();
  await page.goto('/');
  await ready(page);
  await wait(page, 30);
  await shows(page, 1);
  await button(page, 'Next slide').click();
  await shows(page, 2);
  const times = await hero(page)
    .getByRole('group', { name: '2 of 5' })
    .evaluate((slide) =>
      [slide, slide.querySelector('.website-hero-words')!].flatMap((one) => {
        const { transitionDuration, transitionDelay } = getComputedStyle(one);
        return `${transitionDuration},${transitionDelay}`.split(',').map(parseFloat);
      }),
    );
  for (const seconds of times) expect(seconds).toBeLessThan(0.001);
});

test('a finger moves the slides sideways, and still scrolls the page', async ({ browser }) => {
  const context = await browser.newContext({
    baseURL: process.env.APP_URL,
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });
  const page = await context.newPage();
  await page.goto('/');
  await ready(page);
  const swipe = (x: number, y: number) =>
    hero(page).evaluate(
      (area, [x, y]) => {
        const send = (type: string, clientX: number, clientY: number) =>
          area.dispatchEvent(
            new PointerEvent(type, {
              bubbles: true,
              pointerType: 'touch',
              isPrimary: true,
              clientX,
              clientY,
            }),
          );
        send('pointerdown', 200, 300);
        send('pointerup', 200 + x!, 300 + y!);
      },
      [x, y],
    );
  await swipe(-120, 10);
  await shows(page, 2);
  await swipe(120, -10);
  await shows(page, 1);
  for (const [x, y] of [
    [-20, 0],
    [-60, 200],
    [0, -200],
  ] as const)
    await swipe(x, y);
  await shows(page, 1);
  expect(await hero(page).evaluate((area) => getComputedStyle(area).touchAction)).toContain(
    'pan-y',
  );
  await context.close();
});

for (const width of [320, 390, 640, 768, 1024, 1440, 1920, 2560])
  test(`${heightAt(width)} pixels high, edge to edge, with every word inside, at ${width} pixels`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await ready(page);
    for (let at = 1; at <= 5; at++) {
      await button(page, new RegExp(`^Slide ${at}:`)).click();
      await shows(page, at);
      await expect
        .poll(() =>
          hero(page)
            .getByRole('img')
            .evaluate((one: HTMLImageElement) => one.naturalWidth),
        )
        .toBeGreaterThan(0);
      const seen = await hero(page).evaluate((area) => {
        const box = area.getBoundingClientRect();
        const header = document.querySelector('header')!.getBoundingClientRect();
        const slide = area.querySelector('[data-on]')!;
        const image = slide.querySelector('img')!;
        // On a phone the paragraph is only read out.
        const words = [...slide.querySelectorAll('h2, p, a')]
          .map((one) => one.getBoundingClientRect())
          .filter((one) => one.width > 1);
        const controls = area.querySelector('.website-hero-markers')!.getBoundingClientRect();
        const [previous, next] = ['Previous slide', 'Next slide'].map((name) =>
          area.querySelector(`[aria-label="${name}"]`)!.getBoundingClientRect(),
        );
        const logo = document.querySelector('header img')!.getBoundingClientRect();
        return {
          height: box.height,
          gap: Math.abs(box.top - header.bottom),
          left: box.left,
          right: document.documentElement.clientWidth - box.right,
          fit: getComputedStyle(image).objectFit,
          image: [image.clientWidth - box.width, image.clientHeight - box.height],
          above: Math.min(...words.map(({ top }) => top)) - box.top,
          below: controls.top - Math.max(...words.map(({ bottom }) => bottom)),
          count: words.length,
          // How much the drawing of the photograph is larger than one that is exactly as wide as the screen.
          zoom: Math.max(box.width / 1800, box.height / 1500) / (box.width / 1800),
          ratio: image.naturalWidth / image.naturalHeight,
          sides: [previous!.left - box.left, box.right - next!.right],
          middle: Math.abs((previous!.top + previous!.bottom) / 2 - (box.top + box.bottom) / 2),
          free: [
            Math.min(...words.map(({ left }) => left)) - previous!.right,
            next!.left - Math.max(...words.map(({ right }) => right)),
          ],
          line: Math.abs(words[0]!.left - logo.left),
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        };
      });
      const where = `slide ${at}`;
      expect(seen.height, where).toBe(heightAt(width));
      expect(seen.gap, where).toBeLessThan(1);
      expect([seen.left, seen.right], where).toEqual([0, 0]);
      expect([seen.fit, ...seen.image], where).toEqual(['cover', 0, 0]);
      // The whole width of the photograph, never enlarged beyond it.
      expect(seen.zoom, where).toBe(1);
      expect(seen.ratio, where).toBeCloseTo(1.2, 2);
      expect(seen.sides, where).toEqual([0, 0]);
      expect(seen.middle, where).toBeLessThan(1);
      for (const room of seen.free) expect(room, where).toBeGreaterThanOrEqual(4);
      expect(seen.count, where).toBe(width < 640 ? 2 : 3);
      // On a tablet the upper part belongs to the faces.
      expect(seen.above, where).toBeGreaterThanOrEqual(heightAt(width) === 500 ? 130 : 12);
      expect(seen.below, where).toBeGreaterThanOrEqual(0);
      // Below 1400 pixels the words make room for the arrow.
      if (width >= 1440) expect(seen.line, where).toBeLessThan(1.5);
      expect(seen.overflow, where).toBeLessThanOrEqual(0);
    }
    // Large enough for a finger, and apart from each other.
    for (const one of await hero(page).getByRole('button').all()) {
      const box = (await one.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(24);
      expect(box.height).toBeGreaterThanOrEqual(width < 640 ? 32 : 44);
    }
  });

test('the headlines are 30% larger on a computer, each half on one line', async ({ page }) => {
  for (const [width, size] of [
    [390, 21.59],
    [768, 40.768],
    [1024, 1.3 * 47.424],
    [1366, 1.3 * 56],
    [1920, 1.3 * 56],
  ] as const) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    const seen = await hero(page).evaluate((area) =>
      [...area.querySelectorAll('h2')].map((one) => {
        const { fontSize, lineHeight } = getComputedStyle(one);
        return { size: parseFloat(fontSize), lines: one.clientHeight / parseFloat(lineHeight) };
      }),
    );
    expect(seen).toHaveLength(5);
    for (const one of seen) {
      expect(one.size, `at ${width}`).toBeCloseTo(size, 1);
      expect(Math.round(one.lines), `lines at ${width}`).toBe(2);
    }
  }
});

test('enlarged text makes the slides higher and cuts nothing off', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/');
  await page.evaluate(() => (document.documentElement.style.fontSize = '32px'));
  const seen = await hero(page).evaluate((area) => {
    const box = area.getBoundingClientRect();
    const words = [...area.querySelectorAll('h2, p, a')].map((one) => one.getBoundingClientRect());
    return {
      height: box.height,
      inside: words.every(({ top, bottom }) => top >= box.top && bottom <= box.bottom),
      beside: Math.max(...words.map(({ right }) => right)) - box.right,
    };
  });
  expect(seen.height).toBeGreaterThan(200);
  expect(seen.inside).toBe(true);
  expect(seen.beside).toBeLessThanOrEqual(0);
});

for (const width of [320, 390, 639, 768, 1024, 1440, 1920, 2560])
  // The first slide has the longest line, the fourth the longest paragraph.
  for (const slide of [1, 4])
    test(`words of slide ${slide} stay readable on a white photograph at ${width} pixels`, async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/');
      await button(page, new RegExp(`^Slide ${slide}:`)).click();
      await shows(page, slide);
      const spots = await hero(page).evaluate((area) => {
        const box = area.getBoundingClientRect();
        for (const picture of area.querySelectorAll<HTMLElement>('.website-hero-picture'))
          picture.style.background = 'white';
        for (const image of area.querySelectorAll('img')) image.style.visibility = 'hidden';
        const seen = [...area.querySelectorAll('[data-on] :is(h2, p), button')].filter(
          (one) => one.getBoundingClientRect().width > 1,
        );
        const found = seen.map((one) => {
          // The letters themselves, not the empty rest of their line.
          const range = document.createRange();
          range.selectNodeContents(one);
          const { x, y, width, height } = range.getBoundingClientRect();
          // WCAG: 3 to 1 for the signs on buttons and for bold letters from 18.66 pixels, otherwise 4.5 to 1.
          const large = one.matches('h2') && parseFloat(getComputedStyle(one).fontSize) >= 18.66;
          const needs = large || one.matches('button') ? 3 : 4.5;
          return { x: x - box.x, y: y - box.y, width, height, needs };
        });
        for (const one of area.querySelectorAll<HTMLElement>('.website-hero-words, button > *'))
          one.style.visibility = 'hidden';
        return found;
      });
      const picture = (await hero(page).screenshot()).toString('base64');
      const lowest = await page.evaluate(
        async ([picture, spots]) => {
          const image = new Image();
          image.src = `data:image/png;base64,${picture}`;
          await image.decode();
          const canvas = document.createElement('canvas');
          canvas.width = image.width;
          canvas.height = image.height;
          const paper = canvas.getContext('2d')!;
          paper.drawImage(image, 0, 0);
          const light = (part: number) =>
            part / 255 <= 0.04045 ? part / 255 / 12.92 : ((part / 255 + 0.055) / 1.055) ** 2.4;
          // Some screens draw two dots for each pixel.
          const dots = devicePixelRatio;
          return spots.map(({ x, y, width, height }) => {
            const { data } = paper.getImageData(x * dots, y * dots, width * dots, height * dots);
            let brightest = 0;
            for (let at = 0; at < data.length; at += 4)
              brightest = Math.max(
                brightest,
                0.2126 * light(data[at]!) +
                  0.7152 * light(data[at + 1]!) +
                  0.0722 * light(data[at + 2]!),
              );
            return 1.05 / (brightest + 0.05);
          });
        },
        [picture, spots] as const,
      );
      expect(lowest.length).toBe(width < 640 ? 8 : 9);
      for (const [at, contrast] of lowest.entries())
        expect(contrast, `part ${at + 1}`).toBeGreaterThanOrEqual(spots[at]!.needs);
    });

test('the first photograph comes first, the others only before their turn', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', noAvif);
  const seen = files(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.install();
  await page.goto('/', { waitUntil: 'networkidle' });
  expect(await hero(page).locator('img').getAttribute('fetchpriority')).toBe('high');
  expect(seen).toEqual(['networking-390.avif']);
  await wait(page, 5);
  await expect.poll(() => seen).toEqual(['networking-390.avif', 'coaching-390.avif']);
  await shows(page, 1);
});

test('each screen gets a photograph as sharp as itself', async ({ browser, browserName }) => {
  test.skip(browserName !== 'chromium', noAvif);
  for (const [width, deviceScaleFactor, file] of [
    [1024, 1, 'networking-1080.avif'],
    [1920, 1, 'networking-1800.avif'],
    [768, 2, 'networking-1800.avif'],
  ] as const) {
    const context = await browser.newContext({
      viewport: { width, height: 900 },
      deviceScaleFactor,
    });
    const page = await context.newPage();
    const seen = files(page);
    await page.goto(process.env.APP_URL!);
    await expect.poll(() => seen, `${width} at ${deviceScaleFactor}`).toContain(file);
    expect(seen[0], 'first').toBe(file);
    await context.close();
  }
});

test('nothing on the page moves while it loads or while slides change', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Only Chromium measures this');
  await page.addInitScript(() => {
    const kept = window as unknown as { shift: number };
    kept.shift = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries())
        kept.shift += (entry as never as { value: number }).value;
    }).observe({ type: 'layout-shift', buffered: true });
  });
  await openWithClock(page);
  for (const next of [2, 3, 4]) {
    await wait(page, 7.25);
    await shows(page, next);
  }
  expect(await page.evaluate(() => (window as unknown as { shift: number }).shift)).toBeLessThan(
    0.01,
  );
});

test('without scripts the first slide and its link stay, without dead buttons', async ({
  browser,
}) => {
  const context = await browser.newContext({
    baseURL: process.env.APP_URL,
    javaScriptEnabled: false,
  });
  const page = await context.newPage();
  await page.goto('/');
  await shows(page, 1);
  await expect(hero(page).getByRole('button')).toHaveCount(0);
  await hero(page).getByRole('link', { name: 'Discover ICF Nigeria' }).click();
  await expect(page).toHaveURL(/\/about$/);
  await context.close();
});

test('the section of the portal stands below the slides, as it was', async ({ page }) => {
  await page.goto('/');
  const main = page.getByRole('main');
  await expect(
    main.getByRole('heading', { name: 'Connect with your coaching community.' }),
  ).toBeVisible();
  await expect(main.getByRole('region', { name: 'Your membership' })).toBeVisible();
  await expect(main.getByRole('group', { name: 'Photographs' })).toBeVisible();
  await expect(main.getByRole('heading', { name: 'How to join' })).toBeVisible();
});

test('pictures of the slides', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const [device, width, height] of [
    ['phone', 390, 844],
    ['tablet', 768, 1024],
    ['desktop', 1440, 900],
    ['wide', 1920, 1080],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    for (let at = 1; at <= 5; at++) {
      await button(page, new RegExp(`^Slide ${at}:`)).click();
      await shows(page, at);
      const image = hero(page).getByRole('img');
      await expect.poll(() => image.evaluate((one: HTMLImageElement) => one.complete)).toBe(true);
      await shot(page, `w04-slide-${at}-${device}`);
    }
  }
});
