'use server';
import { revalidatePath } from 'next/cache';
import type { FormState } from '@/app/action-form';
import { financeProblems } from '@/app/finance-words';
import { accessTo } from '@/app/routes';
import {
  addEvidence,
  assignTransfer,
  decideMatch,
  discardStatementFile,
  FinanceError,
  importStatement,
  markPayout,
  proposeMatch,
  saveLayout,
  unmarkPayout,
  withdrawMatch,
} from '@/modules/finance';
import { requireConfirmation, requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';

/** Every command checks the permission, the record and the person again. */
async function run(work: () => Promise<string>): Promise<FormState> {
  try {
    return { done: await work() };
  } catch (error) {
    if (!(error instanceof FinanceError)) throw error;
    const words = financeProblems[error.code];
    return { error: error.detail ? `${words} See: ${error.detail}.` : words };
  } finally {
    revalidatePath('/staff', 'layout');
  }
}

const statements = '/staff/finance/statements';
export async function importStatementAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission(...accessTo(statements));
  return run(async () => {
    const result = await importStatement(getDatabase(), actor, Object.fromEntries(form));
    return `Added ${result.added} new lines, ${result.incoming} of them money in. ${result.alreadyKnown} were already known.`;
  });
}
export async function discardStatementAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission(...accessTo(statements));
  return run(async () => {
    await discardStatementFile(getDatabase(), actor, Object.fromEntries(form));
    return 'Thrown away.';
  });
}

export async function saveLayoutAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission(...accessTo('/staff/finance/statements/columns'));
  return run(async () => {
    await saveLayout(getDatabase(), actor, Object.fromEntries(form));
    return 'Kept for this account. You can add the statement now.';
  });
}

const evidence = '/staff/finance/evidence';
export async function addEvidenceAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission(...accessTo(evidence));
  return run(
    async () => `Added as ${await addEvidence(getDatabase(), actor, Object.fromEntries(form))}.`,
  );
}

const transfers = '/staff/finance/transfers';
export async function proposeMatchAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission(...accessTo(transfers));
  const amounts = form.getAll('amount').map(String);
  const shares = form
    .getAll('invoice')
    .map((invoice, index) => ({ invoice: String(invoice), amount: amounts[index] ?? '' }));
  const input = { ...Object.fromEntries(form), shares, evidence: form.getAll('evidence') };
  return run(async () => {
    await proposeMatch(getDatabase(), actor, input);
    return 'Sent to the Finance Director and the President.';
  });
}
export async function withdrawMatchAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission(...accessTo(transfers));
  return run(async () => {
    await withdrawMatch(getDatabase(), actor, Object.fromEntries(form));
    return 'Withdrawn.';
  });
}
export async function assignTransferAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission(...accessTo(transfers));
  return run(async () => {
    await assignTransfer(getDatabase(), actor, Object.fromEntries(form));
    return 'Given to that person.';
  });
}
export async function markPayoutAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission(...accessTo(transfers));
  return run(async () => {
    await markPayout(getDatabase(), actor, Object.fromEntries(form));
    return 'Marked as a payout.';
  });
}
export async function unmarkPayoutAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission(...accessTo(transfers));
  return run(async () => {
    await unmarkPayout(getDatabase(), actor, Object.fromEntries(form));
    return 'It is a transfer to allocate again.';
  });
}

const approvals = '/staff/transfers';
export async function decideMatchAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission(...accessTo(approvals));
  requireConfirmation(actor, approvals);
  return run(async () => {
    const result = await decideMatch(getDatabase(), actor, Object.fromEntries(form));
    return result === 'recorded'
      ? 'Both have approved. The payment is recorded.'
      : result === 'waiting'
        ? 'Your approval is recorded. The other person must still approve.'
        : 'Sent back to Finance.';
  });
}
