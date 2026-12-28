import { expect, test, type Page } from '@playwright/test';
import { shot } from './shot';

// Website step W05: the introduction and the impact of coaching, below the slides of the homepage.
const intro = (page: Page) =>
  page.getByRole('region', { name: 'A coaching community that empowers you to thrive' });
const impact = (page: Page) =>
  page.getByRole('region', { name: 'Experience Coaching for Yourself' });

test('both sections say exactly what the brief says, and no figure', async ({ page }) => {
  await page.goto('/');
  const read = async (section: ReturnType<typeof intro>) =>
    (await section.locator('p, h2, h3, a').allTextContents()).map((words) => words.trim());
  expect(await read(intro(page))).toEqual([
    'Welcome to ICF Nigeria Chapter',
    'A coaching community that empowers you to thrive',
    'At ICF Nigeria Charter Chapter, we bring coaches together to learn, connect and grow. Through professional development, meaningful relationships and a shared commitment to coaching excellence, we create an environment where coaches can thrive personally and professionally.',
    'Whether you are beginning your coaching journey or building on years of experience, there is an opportunity to grow alongside a community that understands your ambition.',
    'Discover ICF Nigeria',
  ]);
  const said = await read(impact(page));
  expect(said).toEqual([
    'Our Impact',
    'Experience Coaching for Yourself',
    'A powerful conversation can change the way you see a challenge, make a decision or approach your future.',
    'Across businesses, relationships and individual lives, professional coaching helps people discover new possibilities, build confidence and turn their intentions into meaningful action.',
    'Personal Growth',
    'Gain clarity, strengthen self-awareness and take purposeful steps towards your goals.',
    'Leadership Development',
    'Build confidence, develop stronger relationships and lead with greater intention.',
    'Organisational Performance',
    'Support more effective communication, collaboration and professional development.',
    'Explore Our Coaching Community',
    'Learn More About Coaching',
  ]);
  expect(said.join(' ')).not.toMatch(/\d|%|accredited|testimonial/i);
});

test('the sections stand between the slides and the section of the portal, with headings in order', async ({
  page,
}) => {
  await page.goto('/');
  const headings = await page
    .getByRole('main')
    .getByRole('heading')
    .evaluateAll((all) => all.map((one) => `${one.tagName} ${one.textContent!.trim()}`));
  expect(headings).toEqual([
    'H1 ICF Nigeria',
    'H2 Empowering Coaches. Transforming Lives.',
    'H2 A coaching community that empowers you to thrive',
    'H2 Experience Coaching for Yourself',
    'H3 Personal Growth',
    'H3 Leadership Development',
    'H3 Organisational Performance',
    'H2 Connect with your coaching community.',
    'H2 Your membership',
    'H2 ICF Portal - How to join',
    'H3 1. Apply',
    'H3 2. Review',
    'H3 3. Pay',
    'H2 News & Articles',
    'H3 From Difficult Conversations to Courageous Leadership: Developing People, Delivering Results',
    'H2 International Coaching Week',
    'H2 How to Become a Member of ICF Nigeria Charter Chapter',
    'H3 Create Your Account',
    'H3 Apply for Membership',
    'H3 Get Approved, Then Pay',
    'H3 Get Onboarded',
    'H2 Our Partners',
  ]);
  for (const alt of await page
    .locator('#about-icf-nigeria img, #our-impact img')
    .evaluateAll((all) => all.map((image) => image.getAttribute('alt')!))) {
    expect(alt.length).toBeGreaterThan(20);
    expect(alt).not.toMatch(/ICF|member|leader|client/i);
  }
});

test('every link opens the page of the brief', async ({ page }) => {
  for (const [section, label, href, title] of [
    [intro, 'Discover ICF Nigeria', '/about', 'About ICF Nigeria'],
    [impact, 'Explore Our Coaching Community', '/membership-directory', 'Membership Directory'],
    [impact, 'Learn More About Coaching', '/faqs', 'Frequently Asked Questions'],
  ] as const) {
    await page.goto('/');
    await section(page).getByRole('link', { name: label }).click();
    await expect(page).toHaveURL(new RegExp(`${href}$`));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
  }
});

test('search finds both sections and leads to them', async ({ page }) => {
  for (const [words, title, section] of [
    ['organisational performance', 'Our Impact', impact],
    ['about icf nigeria', 'Welcome to ICF Nigeria Chapter', intro],
    ['welcome to icf nigeria', 'Welcome to ICF Nigeria Chapter', intro],
  ] as const) {
    await page.goto(`/search?q=${encodeURIComponent(words)}`);
    await page.getByRole('main').getByRole('link', { name: title }).first().click();
    await expect(section(page).getByRole('heading', { level: 2 })).toBeInViewport();
  }
});

for (const width of [320, 390, 768, 1024, 1440, 1920, 2560])
  test(`both sections fit, undistorted, at ${width} pixels`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    for (const section of [intro(page), impact(page)]) {
      const image = section.getByRole('img');
      await image.scrollIntoViewIfNeeded();
      await expect
        .poll(() => image.evaluate((one: HTMLImageElement) => one.naturalWidth))
        .toBeGreaterThan(0);
      const seen = await section.evaluate((area) => {
        const limit = document.documentElement.clientWidth;
        const image = area.querySelector('img')!;
        const box = image.getBoundingClientRect();
        const logo = document.querySelector('header img')!.getBoundingClientRect();
        const words = [...area.querySelectorAll('p, h2, h3, a')].map((one) => {
          const range = document.createRange();
          range.selectNodeContents(one);
          return range.getBoundingClientRect();
        });
        return {
          out: words.filter(({ left, right }) => left < 0 || right > limit).length,
          // The name of the first section stands on its photograph on purpose.
          onPhoto: words
            .slice(area.id === 'about-icf-nigeria' ? 1 : 0)
            .filter(
              (one) =>
                one.left < box.right - 1 &&
                one.right > box.left + 1 &&
                one.top < box.bottom - 1 &&
                one.bottom > box.top + 1,
            ).length,
          line: Math.abs((area.id === 'about-icf-nigeria' ? box : words[0]!).left - logo.left),
          fit: getComputedStyle(image).objectFit,
          photo: [box.width, box.height],
          edge: limit - box.right,
          enlarged: Math.max(box.width / image.naturalWidth, box.height / image.naturalHeight),
          page: document.documentElement.scrollWidth - limit,
        };
      });
      expect([seen.out, seen.onPhoto, seen.fit, seen.page]).toEqual([0, 0, 'cover', 0]);
      expect(seen.line).toBeLessThan(2);
      expect(Math.min(...seen.photo)).toBeGreaterThan(200);
      expect(seen.enlarged, 'not drawn larger than it is').toBeLessThanOrEqual(1.05);
    }
    // The second photograph leaves the page on the right.
    const right = await impact(page)
      .getByRole('img')
      .evaluate((one) => document.documentElement.clientWidth - one.getBoundingClientRect().right);
    expect(Math.abs(right)).toBeLessThan(1);
  });

test('the name of the first section stands on the top left corner of its photograph', async ({
  page,
}) => {
  for (const [width, size, space] of [
    [390, 24, 32],
    [768, 25.008, 48],
    [1024, 29.744, 64],
    [1440, 36, 64],
  ] as const) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    const label = intro(page).getByText('Welcome to ICF Nigeria Chapter');
    const [name, photo] = [
      (await label.boundingBox())!,
      (await intro(page).getByRole('img').boundingBox())!,
    ];
    expect([name.x - photo.x, name.y - photo.y]).toEqual([0, 0]);
    expect(name.width).toBeLessThan(photo.width);
    expect(name.height, 'one line').toBeLessThan(45);
    // Half of the space that stood after the slides and after the button before.
    await expect(intro(page)).toHaveCSS('padding-top', `${space}px`);
    await expect(intro(page)).toHaveCSS('padding-bottom', `${space}px`);
    await expect(label).toHaveCSS('background-color', 'rgb(31, 40, 115)');
    await expect(label).toHaveCSS('color', 'rgb(255, 255, 255)');
    // Half of the 72 pixels that it had before, in the same letters.
    const heading = intro(page).getByRole('heading');
    // Safari's engine rounds the last digits in another way.
    expect(await heading.evaluate((one) => parseFloat(getComputedStyle(one).fontSize))).toBeCloseTo(
      size,
      2,
    );
    await expect(heading).toHaveCSS('font-family', /^"?Inter Variable/);
  }
});

for (const width of [390, 768, 1024, 1440])
  test(`the three areas follow the photograph, each with its words below, at ${width} pixels`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    const seen = await impact(page).evaluate((area) => {
      const box = (one: Element) => one.getBoundingClientRect();
      const list = area.querySelector('ul')!;
      const above = Math.max(
        ...[...area.firstElementChild!.children].map((one) => box(one).bottom),
      );
      return {
        gap: box(list).top - above,
        areas: [...list.children].map((one) => {
          const [name, words] = [box(one.querySelector('h3')!), box(one.querySelector('p')!)];
          const { borderRightWidth, borderBottomWidth, borderRightColor, borderBottomColor } =
            getComputedStyle(one);
          return {
            top: box(one).top,
            height: box(one).height,
            under: words.top >= name.bottom && Math.abs(words.left - name.left) < 1,
            right: parseFloat(borderRightWidth),
            bottom: parseFloat(borderBottomWidth),
            colours: [borderRightColor, borderBottomColor],
          };
        }),
      };
    });
    expect(Math.abs(seen.gap)).toBeLessThan(1);
    expect(seen.areas.map(({ under }) => under)).toEqual([true, true, true]);
    const row = width >= 768;
    expect(new Set(seen.areas.map(({ top }) => top)).size).toBe(row ? 1 : 3);
    expect(seen.areas.map(({ right }) => right)).toEqual(row ? [1, 1, 0] : [0, 0, 0]);
    expect(seen.areas.map(({ bottom }) => bottom)).toEqual(row ? [0, 0, 0] : [1, 1, 0]);
    // At half strength.
    for (const { colours } of seen.areas.slice(0, 2))
      expect(colours[row ? 0 : 1]).toMatch(/[/,] ?0\.5\)$/);
    if (row) expect(new Set(seen.areas.map(({ height }) => height)).size).toBe(1);
  });

test('enlarged text stays on the screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/');
  await page.evaluate(() => (document.documentElement.style.fontSize = '32px'));
  for (const section of [intro(page), impact(page)])
    expect(
      await section.evaluate((area) =>
        [...area.querySelectorAll('p, h2, h3, a')]
          .filter((one) => {
            const box = one.getBoundingClientRect();
            return box.right > innerWidth + 1 || one.scrollWidth > one.clientWidth + 1;
          })
          .map((one) => one.textContent),
      ),
    ).toEqual([]);
});

test('the dark section uses approved colours, and its links can be seen by keyboard', async ({
  page,
}) => {
  await page.goto('/');
  const colours = await impact(page).evaluate((area) => {
    const style = (one: Element) => getComputedStyle(one);
    return {
      ground: style(area).backgroundColor,
      words: [
        ...new Set([...area.querySelectorAll('h2, h3, li p')].map((one) => style(one).color)),
      ],
    };
  });
  expect(colours).toEqual({ ground: 'rgb(15, 23, 41)', words: ['rgb(255, 255, 255)'] });
  await page.keyboard.press('Tab');
  for (const link of await impact(page).getByRole('link').all()) {
    await link.focus();
    // The colour fades in.
    await expect(link).toHaveCSS('outline-color', 'rgb(0, 172, 199)');
    await expect(link).toHaveCSS('outline-width', '3px');
  }
});

test('the photographs wait until somebody comes near, and nothing moves when they arrive', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Only Chromium measures movement');
  await page.addInitScript(() => {
    const kept = window as unknown as { shift: number };
    kept.shift = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries())
        kept.shift += (entry as never as { value: number }).value;
    }).observe({ type: 'layout-shift', buffered: true });
  });
  await page.goto('/');
  for (const section of [intro(page), impact(page)])
    await expect(section.getByRole('img')).toHaveAttribute('loading', 'lazy');
  for (let at = 0; at < 12; at++) {
    await page.mouse.wheel(0, 500);
    await page.waitForTimeout(120);
  }
  expect(await page.evaluate(() => (window as unknown as { shift: number }).shift)).toBeLessThan(
    0.01,
  );
});

test('pictures of the introduction and the impact', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const [device, width, height] of [
    ['phone', 390, 844],
    ['tablet', 768, 1024],
    ['desktop', 1440, 900],
    ['wide', 1920, 1080],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    for (const image of [intro(page).getByRole('img'), impact(page).getByRole('img')]) {
      await image.scrollIntoViewIfNeeded();
      await expect
        .poll(() => image.evaluate((one: HTMLImageElement) => one.naturalWidth))
        .toBeGreaterThan(0);
    }
    await page.evaluate(() => scrollTo(0, 0));
    await shot(page, `w05-${device}`);
  }
});
