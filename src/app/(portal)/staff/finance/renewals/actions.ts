'use server';
import { revalidatePath } from 'next/cache';
import type { FormState } from '@/app/action-form';
import { financeProblems } from '@/app/finance-words';
import { accessTo } from '@/app/routes';
import { FinanceError, issueRenewals } from '@/modules/finance';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';

const path = '/staff/finance/renewals';

export async function issueRenewalsAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission(...accessTo(path));
  try {
    const { issued, skipped } = await issueRenewals(getDatabase(), actor, {
      people: form.getAll('people'),
    });
    return {
      done: `Issued: ${issued}.${skipped ? ` Left out because something changed: ${skipped}.` : ''}`,
    };
  } catch (error) {
    if (!(error instanceof FinanceError)) throw error;
    return {
      error:
        error.code === 'invalid_input'
          ? 'Choose at least one person.'
          : financeProblems[error.code],
    };
  } finally {
    revalidatePath(path);
  }
}
