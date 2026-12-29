'use server';
import { accessTo } from '@/app/routes';
import { isOwnPage } from '@/app/own-page';
import {
  discardDraft,
  publishPage,
  restoreVersion,
  saveDraft,
  WebsiteError,
  withdrawPiece,
  type WebsiteProblem,
} from '@/modules/website';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';

const problems: Record<WebsiteProblem, string> = {
  not_allowed: 'Your role does not allow this.',
  invalid_input: 'Something in the text cannot be used here. Nothing was changed.',
  not_found: 'This is no longer there. Reload the page.',
  changed_elsewhere:
    'This page was changed in another window, or by somebody else. Nothing was overwritten. Copy your words to a safe place, then reload the page.',
  link: 'One of the links leads to a place that is not allowed. Use a page of this website, an address that begins with https:// or an email address.',
  own_page:
    'One of the links leads to a page that this website does not have. Open the page you mean, and copy what follows the name of the website.',
  long: 'This text is too long. Shorten it, then try again.',
  missing: 'Some places are still empty. Fill them in, then publish.',
  nothing_new: 'These are the words that visitors read already. There is nothing to publish.',
  number: 'One of the numbers cannot be used. Nothing was changed.',
  count: 'There are too few or too many entries for visitors. Nothing was published.',
  price: 'An earlier price is not higher than the price. Correct it, then publish.',
  picture: 'One of the pictures cannot be shown yet, or no longer. Nothing was published.',
  in_use: 'Visitors still see this picture. Take it off the page first.',
};

export type Refused = { error: string; code: WebsiteProblem; fields: string[] };
const answer = async <Result extends object>(
  work: () => Promise<Result>,
): Promise<Result | Refused> => {
  try {
    return await work();
  } catch (error) {
    if (!(error instanceof WebsiteError)) throw error;
    return { error: problems[error.code], code: error.code, fields: error.fields };
  }
};

export async function saveDraftAction(input: unknown) {
  const actor = await requirePermission(...accessTo('/admin/dashboard/pages'));
  return answer(() => saveDraft(getDatabase(), actor, input, isOwnPage));
}

export async function publishAction(input: unknown) {
  const actor = await requirePermission('website:publish');
  return answer(() => publishPage(getDatabase(), actor, input, isOwnPage));
}

export async function withdrawAction(input: unknown) {
  const actor = await requirePermission('website:publish');
  return answer(async () => {
    await withdrawPiece(getDatabase(), actor, input);
    return { done: true };
  });
}

export async function restoreAction(input: unknown) {
  const actor = await requirePermission(...accessTo('/admin/dashboard/pages'));
  return answer(async () => {
    await restoreVersion(getDatabase(), actor, input);
    return { done: true };
  });
}

export async function discardAction(input: unknown) {
  const actor = await requirePermission(...accessTo('/admin/dashboard/pages'));
  return answer(async () => {
    await discardDraft(getDatabase(), actor, input);
    return { done: true };
  });
}
