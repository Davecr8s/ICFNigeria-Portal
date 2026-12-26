import { exportInvoices, exportReport, FinanceError } from '@/modules/finance';
import { auditRefusal, getActor } from '@/platform/auth/access';
import { getEnv } from '@/platform/config/env';
import { getDatabase } from '@/platform/database/client';
import { downloadHeader } from '@/platform/files/names';
import { decide } from '@/platform/permissions/policy';
import { readForm } from '../form';

export const dynamic = 'force-dynamic';

const plain = (text: string, status: number) =>
  new Response(text, {
    status,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
  });
const goTo = (path: string) =>
  new Response(null, { status: 303, headers: { Location: `${getEnv().APP_URL}${path}` } });

/** Downloads a finance report. A form post, because it records a reason. */
export async function POST(request: Request) {
  if (request.headers.get('origin') !== getEnv().APP_URL) return plain('Refused.', 403);
  const actor = await getActor();
  if (!actor) return goTo('/sign-in');
  if (decide(actor, 'finance_report:export') !== 'allowed') {
    await auditRefusal(actor, 'permission', 'finance_report:export');
    return goTo('/no-access');
  }
  const form = await readForm(request);
  if (!form) return plain('Go back and try again.', 400);
  const input = Object.fromEntries(form);
  const invoices = input.report === 'invoices';
  try {
    const { name, body } = await (invoices ? exportInvoices : exportReport)(
      getDatabase(),
      actor,
      input,
    );
    return new Response(body, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': downloadHeader(name),
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    if (!(error instanceof FinanceError)) throw error;
    if (error.code === 'confirmation_needed')
      return goTo(
        `/account/confirm?next=${encodeURIComponent(invoices ? '/staff/finance/invoices' : '/staff/finance/reports')}`,
      );
    return plain('This report is not available. Go back, check the form and try again.', 400);
  }
}
