import type { Metadata } from 'next';
import Link from 'next/link';
import { accessTo, labelOf } from '@/app/routes';
import {
  findBeneficiaries,
  formatMoney,
  getBeneficiary,
  getFeeChoices,
  invoicesOpen,
} from '@/modules/finance';
import { chapterStatusNames, recordNumber } from '@/modules/identity';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { Button } from '@/ui/button';
import { Card } from '@/ui/card';
import { Field, SelectField } from '@/ui/field';
import { PageState } from '@/ui/page-state';
import type { SearchParams } from '@/ui/queue-state';
import { Alert } from '@/ui/status';
import { InvoiceForm } from './invoice-form';

export const metadata: Metadata = { title: labelOf('/staff/finance/invoices/new') };

const path = '/staff/finance/invoices/new';
const link = 'text-indigo inline-block py-1 font-semibold underline';
const text = (value: string | string[] | undefined) =>
  typeof value === 'string' ? value.slice(0, 100) : '';

export default async function NewInvoicePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const actor = await requirePermission(...accessTo(path));
  const params = await searchParams;
  const db = getDatabase();
  const heading = (
    <>
      <p>
        <Link href="/staff/finance/invoices" className={link}>
          Back to invoices
        </Link>
      </p>
      <h1 className="text-title">{labelOf(path)}</h1>
      {!invoicesOpen() && (
        <Alert tone="info" title="Invoices are closed">
          You can look at a preview, but nothing can be issued until ICF Nigeria has approved its
          fees and terms.
        </Alert>
      )}
    </>
  );

  const person = text(params.member) ? await getBeneficiary(db, actor, text(params.member)) : null;
  if (!person) {
    const q = text(params.q);
    const found = await findBeneficiaries(db, actor, q);
    return (
      <>
        {heading}
        <Card title="Who is it for?">
          <form
            action={path}
            role="search"
            aria-label="Members"
            className="flex flex-wrap items-end gap-4"
          >
            <div className="min-w-60 grow">
              <Field
                label="Name or Chapter ID"
                name="q"
                type="search"
                defaultValue={q}
                minLength={2}
                maxLength={100}
                required
              />
            </div>
            <Button type="submit">Search</Button>
          </form>
          {found.length > 0 && (
            <ul className="divide-line mt-5 divide-y">
              {found.map((row) => (
                <li key={row.id} className="py-2">
                  <Link href={`${path}?member=${row.id}`} className={`${link} wrap-anywhere`}>
                    {row.name}
                  </Link>
                  <p className="text-muted text-sm">
                    {row.chapterId ?? `No Chapter ID, record ${recordNumber(row.id)}`}.{' '}
                    {chapterStatusNames[row.status]}.
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>
        {q && found.length === 0 && <PageState kind="empty" title="No matches" />}
      </>
    );
  }

  const { years, others } = await getFeeChoices(db, actor);
  const replaces = text(params.replaces);
  const shared = { member: person.id, replaces };
  return (
    <>
      {heading}
      <Card title={person.name}>
        <p>
          {person.chapterId ?? `No Chapter ID, record ${recordNumber(person.id)}`}.{' '}
          {chapterStatusNames[person.status]}.{' '}
          <Link href={path} className={link}>
            Choose someone else
          </Link>
        </p>
        {replaces && <p className="mt-2">This invoice replaces one that was voided.</p>}
      </Card>
      <Card title="Membership dues">
        <p className="mb-4 max-w-prose">
          The portal works out the tier and the amount from the approved fees and the reviewed
          evidence. They cannot be typed in.
        </p>
        {years.length === 0 ? (
          <p>No approved dues are in force today.</p>
        ) : (
          <InvoiceForm {...shared} kind="dues">
            <SelectField label="Membership year" name="schedule" defaultValue={years[0]!.id}>
              {years.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.year}: {row.name}, version {row.version}
                </option>
              ))}
            </SelectField>
          </InvoiceForm>
        )}
      </Card>
      <Card title="Something other than dues">
        <p className="mb-4 max-w-prose">Paying this never starts or renews a membership.</p>
        {others.length === 0 ? (
          <p>No other approved fees are in force today.</p>
        ) : (
          <InvoiceForm {...shared} kind="other">
            {others.map((rule) => (
              <Field
                key={rule.id}
                label={`How many: ${rule.description}`}
                hint={`${formatMoney(rule.amountMinor, rule.currency)} each. ${rule.schedule}.`}
                name={`quantity-${rule.id}`}
                type="number"
                min={1}
                max={100}
              />
            ))}
          </InvoiceForm>
        )}
      </Card>
    </>
  );
}
