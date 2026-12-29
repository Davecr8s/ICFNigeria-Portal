import { expect, type Page } from '@playwright/test';
import { pdf } from '../sample-files';
import { signInAs } from './accounts';

const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });

/** Fills in and sends an application as a new applicant. */
export async function apply(page: Page, name: string, credential: 'none' | 'PCC') {
  const person = await signInAs(page.request, 'applicant');
  await page.goto('/application/form');
  await page.getByLabel('Full name').fill(name);
  await page.getByLabel('Phone').fill(`+44207${Math.floor(1e6 + Math.random() * 9e6)}`);
  await page.getByLabel('City or town').fill('Lagos');
  await page.getByLabel('Country').selectOption('NG');
  await page.getByRole('button', { name: 'Save and continue' }).click();
  await expect(heading(page, 'Your coaching')).toBeVisible();
  await page.getByRole('button', { name: 'Save and continue' }).click();
  await page.getByLabel('Your ICF credential').selectOption({ value: credential });
  await page.getByLabel('Are you a member of ICF Global?').selectOption('no');
  await page.getByRole('button', { name: 'Save and continue' }).click();
  await expect(heading(page, 'Your documents')).toBeVisible();
  if (credential !== 'none') await addDocument(page, 'old.pdf');
  return { ...person, reference: await send(page, 'Send application') };
}
async function addDocument(page: Page, name: string) {
  await page
    .getByLabel('Credential or supporting document')
    .setInputFiles({ name, mimeType: 'application/pdf', buffer: pdf() });
  await page.getByRole('button', { name: 'Send file' }).click();
  await expect(
    page.getByRole('listitem').filter({ hasText: name }).getByText('Checked', { exact: true }),
  ).toBeVisible({ timeout: 30_000 });
}
async function send(page: Page, button: string) {
  await page.goto('/application/form?step=review');
  for (const box of await page.getByRole('checkbox').all()) await box.check();
  await page.getByRole('button', { name: button }).click();
  await expect(page.getByText('Received and waiting for review').first()).toBeVisible();
  return (await page.getByText(/^APP-/).innerText()).trim();
}
export async function finding(page: Page, file: string, outcome: string) {
  const entry = page.getByRole('listitem').filter({ hasText: file });
  await entry.getByText(`Record a finding for ${file}`).click();
  await entry.getByLabel('Finding').selectOption(outcome);
  await entry.getByLabel('Reason').fill('Looked at the document');
  await entry.getByRole('button', { name: 'Record finding' }).click();
  await expect(entry.getByText(outcome, { exact: true }).first()).toBeVisible();
}
