'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import type { FormState } from '@/app/action-form';
import { refused } from '@/app/refused';
import { financeProblems, invoiceHoldWords } from '@/app/finance-words';
import { formatDate } from '@/app/format';
import { accessTo } from '@/app/routes';
import {
  FinanceError,
  formatMoney,
  issueInvoice,
  previewInvoice,
  requestExemption,
  voidInvoice,
  withdrawExemption,
} from '@/modules/finance';
import { requireConfirmation, requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';

const list = '/staff/finance/invoices';
const create = '/staff/finance/invoices/new';

/** Reads one form for both steps, so that what is issued was read in the same way as the preview. */
function inputFrom(form: FormData) {
  const lines = [...form.entries()].flatMap(([name, value]) =>
    name.startsWith('quantity-') && String(value).trim()
      ? [{ rule: name.slice('quantity-'.length), quantity: Number(value) }]
      : [],
  );
  return { ...Object.fromEntries(form), lines };
}
const day = (date: string) => formatDate(new Date(`${date}T12:00Z`));

export type PreviewState = {
  error?: string;
  holds?: string[];
  preview?: {
    token: string;
    facts: [string, string][];
    lines: { key: string; words: string; amount: string }[];
    total: string;
  };
};

export async function previewInvoiceAction(_: PreviewState, form: FormData): Promise<PreviewState> {
  const actor = await requirePermission(...accessTo(create));
  try {
    const drawn = await previewInvoice(getDatabase(), actor, inputFrom(form));
    if (!drawn.bill || !drawn.token)
      return { holds: drawn.holds.map((hold) => invoiceHoldWords[hold]) };
    const { bill } = drawn;
    const { dues } = bill;
    return {
      preview: {
        token: drawn.token,
        facts: [
          ['For', `${drawn.beneficiary}, ${drawn.chapterId ?? 'no Chapter ID'}`],
          ['Paid by', drawn.paidBy],
          ...(dues
            ? ([
                [
                  'Membership year',
                  `${dues.renewalYear}, ${day(dues.termStartsOn)} to ${day(dues.termEndsOn)}`,
                ],
                ['Tier', dues.tierName],
              ] satisfies [string, string][])
            : []),
          ['Due', day(bill.dueOn)],
        ],
        lines: bill.lines.map((line) => ({
          key: line.ruleId,
          words: `${line.description}${line.quantity > 1 ? `, ${line.quantity} times` : ''}`,
          amount: formatMoney(line.amountMinor, bill.currency),
        })),
        total: formatMoney(bill.totalMinor, bill.currency),
      },
    };
  } catch (error) {
    if (!(error instanceof FinanceError)) throw error;
    return refused(financeProblems[error.code], error.code);
  }
}

export async function issueInvoiceAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission(...accessTo(create));
  let reference: string;
  try {
    reference = await issueInvoice(getDatabase(), actor, inputFrom(form));
  } catch (error) {
    if (!(error instanceof FinanceError)) throw error;
    return refused(financeProblems[error.code], error.code);
  }
  revalidatePath(list);
  redirect(`${list}?item=${encodeURIComponent(reference)}`);
}

export async function voidInvoiceAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission(...accessTo(list));
  requireConfirmation(actor, `${list}?item=${encodeURIComponent(String(form.get('reference')))}`);
  try {
    await voidInvoice(getDatabase(), actor, Object.fromEntries(form));
  } catch (error) {
    if (!(error instanceof FinanceError)) throw error;
    return refused(financeProblems[error.code], error.code);
  }
  revalidatePath(list);
  return { done: 'The invoice has been voided.' };
}

async function changeExemption(
  command: typeof requestExemption,
  form: FormData,
  done: string,
): Promise<FormState> {
  const actor = await requirePermission(...accessTo(list));
  try {
    await command(getDatabase(), actor, Object.fromEntries(form));
    return { done };
  } catch (error) {
    if (!(error instanceof FinanceError)) throw error;
    return refused(financeProblems[error.code], error.code);
  } finally {
    revalidatePath(list);
  }
}
export async function requestExemptionAction(_: FormState, form: FormData) {
  return changeExemption(requestExemption, form, 'The President has been asked to decide.');
}
export async function withdrawExemptionAction(_: FormState, form: FormData) {
  return changeExemption(withdrawExemption, form, 'The request has been withdrawn.');
}
