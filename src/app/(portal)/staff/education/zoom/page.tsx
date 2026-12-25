import type { Metadata } from 'next';
import Link from 'next/link';
import { ActionForm } from '@/app/action-form';
import { practiceNames, zoomErrors, zoomTaskOf } from '@/app/event-words';
import { formatTime } from '@/app/format';
import { accessTo, labelOf } from '@/app/routes';
import {
  getPracticeAnswer,
  listZoomTasks,
  zoomReady,
  type PracticeAnswer,
} from '@/modules/education';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { Card } from '@/ui/card';
import { SelectField } from '@/ui/field';
import { Alert } from '@/ui/status';
import { Table } from '@/ui/table';
import { retryZoomAction, setPracticeAnswerAction } from '../events/actions';
import { PracticeNote } from '../events/parts';

const path = '/staff/education/zoom';
export const metadata: Metadata = { title: labelOf(path) };
const link = 'text-indigo inline-block py-1 font-semibold underline underline-offset-4';

/** From Zoom's own documents, read on 25 December 2026. The details and sources are in docs/zoom.md. */
const abilities = [
  {
    what: 'Make, change and cancel a meeting',
    says: 'Yes',
    prove: 'A Zoom app that an account administrator has allowed to do this',
  },
  {
    what: 'Register people for a meeting',
    says: 'Yes, if the host has a paid licence. Three requests a day for one person',
    prove: "The host's licence, and what happens when the same address is sent twice",
  },
  {
    what: 'Webinars',
    says: 'Yes, with a paid plan and the Webinar add-on',
    prove: 'That ICF Nigeria has the add-on',
  },
  {
    what: 'Fetch the attendance report',
    says: 'Yes, from the Pro plan. Email addresses are often empty',
    prove: 'The plan, and one report with the names and addresses replaced',
  },
  {
    what: 'Attendance from a file',
    says: 'Zoom lets the host download a report',
    prove: 'Which headings and time zone the file of this account has',
  },
];

export default async function ZoomPage() {
  const actor = await requirePermission(...accessTo(path));
  const tasks = await listZoomTasks(getDatabase(), actor);
  const ready = zoomReady();
  const failed = tasks.filter((task) => task.status === 'failed');
  const waiting = tasks.filter((task) => task.status !== 'failed');
  const eventLink = (task: (typeof tasks)[number]) => (
    <Link href={`/staff/education/events?event=${task.eventId}`} className={link}>
      {task.title}
    </Link>
  );
  return (
    <>
      <p>
        <Link href="/staff/education" className={link}>
          Back to Education
        </Link>
      </p>
      <h1 className="text-title">{labelOf(path)}</h1>
      {ready ? (
        <PracticeNote />
      ) : (
        <Alert tone="info" title="The connection to Zoom is off">
          ICF Nigeria has not confirmed its Zoom account yet (D13). Make sessions in Zoom by hand,
          and add attendance from a file.
        </Alert>
      )}
      <Table
        caption="Failed"
        rows={failed}
        rowKey={(row) => row.id}
        empty="Nothing has failed"
        columns={[
          { header: 'Event', cell: eventLink },
          { header: 'What', cell: zoomTaskOf },
          { header: 'Why', cell: (row) => zoomErrors[row.error ?? ''] ?? 'Not known' },
          { header: 'Last try', cell: (row) => formatTime(row.updatedAt) },
          {
            header: 'Next step',
            cell: (row) =>
              ready ? (
                <ActionForm
                  action={retryZoomAction}
                  submit="Try again"
                  about={`${row.title}: ${zoomTaskOf(row)}`}
                  variant="secondary"
                >
                  <input type="hidden" name="task" value={row.id} />
                </ActionForm>
              ) : (
                'Zoom is off'
              ),
          },
        ]}
      />
      <p>A failure here never takes away a place in the portal.</p>
      <Table
        caption="Waiting"
        rows={waiting}
        rowKey={(row) => row.id}
        empty="Nothing is waiting"
        columns={[
          { header: 'Event', cell: eventLink },
          { header: 'What', cell: zoomTaskOf },
          { header: 'Since', cell: (row) => formatTime(row.updatedAt) },
          { header: 'Tries', numeric: true, cell: (row) => row.attempts },
        ]}
      />
      {ready && <Practice answer={await getPracticeAnswer(actor)} />}
      <Table
        caption="What Zoom can do"
        rows={abilities}
        rowKey={(row) => row.what}
        empty="None"
        columns={[
          { header: 'Task', cell: (row) => row.what },
          { header: 'Zoom’s documents say', cell: (row) => row.says },
          { header: 'ICF Nigeria still has to show', cell: (row) => row.prove },
          {
            header: 'In the portal',
            cell: (row) =>
              row.what === 'Attendance from a file'
                ? 'Built. Works without a connection'
                : row.what === 'Fetch the attendance report'
                  ? 'Off, not built'
                  : 'Off. Tried with a practice Zoom only',
          },
        ]}
      />
    </>
  );
}

const Practice = ({ answer }: { answer: PracticeAnswer }) => (
  <Card title="Choose how the practice Zoom behaves">
    <ActionForm action={setPracticeAnswerAction} submit="Change it" variant="secondary">
      <SelectField key={answer} label="Practice Zoom" name="answer" defaultValue={answer}>
        {Object.entries(practiceNames).map(([value, name]) => (
          <option key={value} value={value}>
            {name}
          </option>
        ))}
      </SelectField>
    </ActionForm>
  </Card>
);
