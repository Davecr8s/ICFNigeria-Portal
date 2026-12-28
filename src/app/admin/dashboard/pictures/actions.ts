'use server';
import { revalidatePath } from 'next/cache';
import type { FormState } from '@/app/action-form';
import { accessTo } from '@/app/routes';
import { describePicture, erasePicture, listPictures, WebsiteError } from '@/modules/website';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { ownPictures } from '@/website/pictures/own';
import type { Picture } from '@/website/pictures/pictures';

const path = '/admin/dashboard/pictures';
export type Shelf = { title: string; pictures: Picture[] };

/** Everything that can be chosen for a page now, the added pictures first. */
export async function readShelvesAction(): Promise<Shelf[]> {
  const actor = await requirePermission(...accessTo(path));
  const added = (await listPictures(getDatabase(), actor)).flatMap(({ picture }) => picture ?? []);
  return [...(added.length ? [{ title: 'Added here', pictures: added }] : []), ...ownPictures];
}

/** How the check of one picture stands. */
export async function readStateAction(id: string): Promise<'checking' | 'ready' | 'refused'> {
  const actor = await requirePermission(...accessTo(path));
  const row = (await listPictures(getDatabase(), actor)).find((one) => one.id === id);
  return row?.state ?? 'refused';
}

const problems: Partial<Record<WebsiteError['code'], string>> = {
  not_allowed: 'Your role does not allow this.',
  invalid_input: 'Write a few words first.',
  not_found: 'This picture is no longer there. Reload the page.',
  in_use: 'Visitors still see this picture. Take it off the page first, and publish that.',
};
async function answer(work: () => Promise<void>): Promise<FormState> {
  try {
    await work();
  } catch (error) {
    if (!(error instanceof WebsiteError)) throw error;
    return { error: problems[error.code] ?? 'This did not work. Nothing was changed.' };
  }
  revalidatePath(path);
  return {};
}

export async function describeAction(input: unknown) {
  const actor = await requirePermission(...accessTo(path));
  return answer(() => describePicture(getDatabase(), actor, input));
}

export async function eraseAction(input: unknown) {
  const actor = await requirePermission(...accessTo(path));
  return answer(() => erasePicture(getDatabase(), actor, input));
}
