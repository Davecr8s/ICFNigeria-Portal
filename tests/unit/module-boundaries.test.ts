import { ESLint } from 'eslint';
import { expect, it } from 'vitest';

const eslint = new ESLint();
async function restricted(filePath: string, source: string) {
  const [result] = await eslint.lintText(`import '${source}';\n`, { filePath });
  return result!.messages.some((message) => message.ruleId === 'no-restricted-imports');
}

it('allows modules only through their public entry', async () => {
  expect(await restricted('src/app/x.ts', '@/modules/finance')).toBe(false);
  expect(await restricted('src/app/x.ts', '@/modules/finance/payment-gateway')).toBe(true);
  expect(await restricted('src/app/x.ts', '../modules/finance/payment-gateway')).toBe(true);
  expect(await restricted('src/modules/membership/x.ts', '@/modules/finance')).toBe(false);
  expect(await restricted('src/modules/membership/x.ts', '../finance/payment-gateway')).toBe(true);
  expect(await restricted('src/platform/x.ts', '@/modules/finance')).toBe(true);
}, 30_000);
