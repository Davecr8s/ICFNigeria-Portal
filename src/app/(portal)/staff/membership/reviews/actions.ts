'use server';
import { revalidatePath } from 'next/cache';
import type { FormState } from '@/app/action-form';
import { accessTo } from '@/app/routes';
import { closeReview, IdentityError } from '@/modules/identity';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { problems } from '../members/messages';

const path = '/staff/membership/reviews';

export async function closeReviewAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission(...accessTo(path));
  try {
    await closeReview(getDatabase(), actor, Object.fromEntries(form));
    return { done: 'Your decision is recorded. No status was changed.' };
  } catch (error) {
    if (!(error instanceof IdentityError)) throw error;
    return { error: problems[error.code] };
  } finally {
    revalidatePath(path);
  }
}
