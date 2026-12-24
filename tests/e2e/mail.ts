import { readdir, readFile, stat } from 'node:fs/promises';
import { expect } from '@playwright/test';
import type { EmailMessage } from '../../src/platform/email/email';

const folder = '.data/test/email';

/** The worker saves each email as a file instead of sending it. Newest first. */
export async function emailsTo(address: string): Promise<EmailMessage[]> {
  const names = await readdir(folder).catch(() => []);
  const saved = await Promise.all(
    names
      .filter((name) => name.endsWith('.json'))
      .map(async (name) => ({
        ...(JSON.parse(await readFile(`${folder}/${name}`, 'utf8')) as EmailMessage),
        at: (await stat(`${folder}/${name}`)).mtimeMs,
      })),
  );
  return saved.filter(({ to }) => to === address).sort((a, b) => b.at - a.at);
}

export async function linkSentTo(email: string) {
  let text = '';
  await expect
    .poll(async () => (text = (await emailsTo(email))[0]?.text ?? ''), { timeout: 20_000 })
    .toContain('http');
  return text.match(/https?:\S+/)![0];
}
