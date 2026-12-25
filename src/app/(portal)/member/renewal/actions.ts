'use server';
import { revalidatePath } from 'next/cache';
import type { FormState } from '@/app/action-form';
import { accessTo } from '@/app/routes';
import { confirmDues, FinanceError } from '@/modules/finance';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';

const path = '/member/renewal';

export async function confirmDuesAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission(...accessTo(path));
  try {
    await confirmDues(getDatabase(), actor, Object.fromEntries(form));
  } catch (error) {
    if (!(error instanceof FinanceError)) throw error;
    revalidatePath(path);
    return {
      error:
        error.code === 'changed'
          ? 'Your dues changed since you opened this page. Check them again.'
          : 'You cannot confirm these dues now. Reload the page to see why.',
    };
  }
  revalidatePath(path);
  return {};
}
