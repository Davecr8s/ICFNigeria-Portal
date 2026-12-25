import type { Metadata } from 'next';
import Link from 'next/link';
import { ActionForm } from '@/app/action-form';
import { countsWords, requestNames, requestTones } from '@/app/event-words';
import { formatDate } from '@/app/format';
import { accessTo, labelOf } from '@/app/routes';
import { eligibilityOpen, listAllRules } from '@/modules/education';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { Card } from '@/ui/card';
import { Field, SelectField } from '@/ui/field';
import { Chip } from '@/ui/status';
import { Table } from '@/ui/table';
import { proposeRuleAction, withdrawRuleAction } from '../events/actions';
import { EligibilityClosed, Reason } from '../events/parts';

const path = '/staff/education/rules';
export const metadata: Metadata = { title: labelOf(path) };

export default async function RulesPage() {
  const actor = await requirePermission(...accessTo(path));
  const rules = await listAllRules(getDatabase(), actor);
  return (
    <>
      <p>
        <Link
          href="/staff/education"
          className="text-indigo inline-block py-1 font-semibold underline underline-offset-4"
        >
          Back to Education
        </Link>
      </p>
      <h1 className="text-title">{labelOf(path)}</h1>
      <p className="max-w-prose">
        A rule says how long someone must attend to qualify for a certificate. It counts only after
        approval, and never changes. A new version does not touch events that have the old one.
      </p>
      <EligibilityClosed />
      <Table
        caption="Rules"
        rows={rules}
        rowKey={(row) => row.id}
        empty="None yet"
        columns={[
          { header: 'Rule', cell: (row) => `${row.name}, version ${row.version}` },
          {
            header: 'At least',
            cell: (row) => <span className="whitespace-nowrap">{row.minutes} min</span>,
          },
          { header: 'What counts', cell: countsWords },
          { header: 'Asked by', cell: (row) => `${row.by}, ${formatDate(row.at)}` },
          {
            header: 'Status',
            cell: (row) =>
              row.state ? (
                <div className="grid justify-items-start gap-2">
                  <Chip tone={requestTones[row.state]}>{requestNames[row.state]}</Chip>
                  {row.state === 'waiting' && (
                    <ActionForm
                      action={withdrawRuleAction}
                      submit="Withdraw"
                      about={row.name}
                      variant="secondary"
                    >
                      <input type="hidden" name="rule" value={row.id} />
                    </ActionForm>
                  )}
                </div>
              ) : (
                'Never approved'
              ),
          },
        ]}
      />
      {eligibilityOpen() && (
        <Card title="Ask for a rule">
          <ActionForm action={proposeRuleAction} submit="Send for approval">
            <p>Use what ICF Nigeria decided (D11). The same name makes the next version.</p>
            <Field
              label="Name"
              name="name"
              minLength={3}
              maxLength={100}
              autoComplete="off"
              required
            />
            <Field
              label="Minutes someone must attend"
              hint="Whole minutes. Never rounded in anyone's favour."
              name="minutes"
              type="number"
              min={1}
              max={1440}
              required
            />
            <SelectField label="What counts" name="counts" defaultValue="scheduled" required>
              <option value="scheduled">Only the planned time</option>
              <option value="all">All time in the session</option>
            </SelectField>
            <Reason hint="Who decided it, and when." />
          </ActionForm>
        </Card>
      )}
    </>
  );
}
