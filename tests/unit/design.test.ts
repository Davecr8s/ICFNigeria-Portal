import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { colorPairs } from '@/ui/color-pairs';

const theme = readFileSync('src/ui/theme.css', 'utf8');

function luminance(token: string) {
  const hex = theme.match(new RegExp(`--color-${token}: #([0-9a-f]{6});`))?.[1];
  if (!hex) throw new Error(`No colour token named ${token}`);
  const [r, g, b] = [0, 2, 4].map((start) => {
    const value = parseInt(hex.slice(start, start + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

it.each(colorPairs)('$use: $foreground on $background is readable', (pair) => {
  const [dark, light] = [luminance(pair.foreground), luminance(pair.background)].sort(
    (a, b) => a - b,
  );
  const ratio = (light! + 0.05) / (dark! + 0.05);
  expect(ratio).toBeGreaterThanOrEqual(pair.kind === 'edge' ? 3 : 4.5);
  // The published figure is rounded down, so it never overstates the contrast.
  expect(pair.ratio).toBe(Math.floor(ratio * 100) / 100);
});

it.each([
  ['production', true],
  ['staging', false],
  ['development', false],
])('style guide in %s is hidden: %s', async (environment, hidden) => {
  vi.resetModules();
  vi.doMock('@/platform/config/env', () => ({ getEnv: () => ({ APP_ENV: environment }) }));
  vi.doMock('next/server', () => ({ connection: async () => undefined }));
  const { default: StyleGuidePage } = await import('@/app/style-guide/page');
  const queue = await import('@/app/style-guide/queue/page');
  const props = { searchParams: Promise.resolve({}) };
  if (hidden) await expect(queue.default(props)).rejects.toThrow(/404/);
  else expect(await queue.default(props)).toBeTruthy();
  if (hidden) expect(() => StyleGuidePage()).toThrow(/404/);
  else expect(StyleGuidePage()).toBeTruthy();
});
