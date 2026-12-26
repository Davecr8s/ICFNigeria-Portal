import { decisionStatusNames, decisionStatusTones } from '@/app/record-words';
import { decisionsAbout, type AboutRecord } from '@/modules/governance';
import { getDatabase } from '@/platform/database/client';
import type { Actor } from '@/platform/permissions/policy';
import { Card } from '@/ui/card';
import { Chip } from '@/ui/status';
import { day } from './staff/membership/members/request-card';

/**
 * Decisions of a meeting that were joined to this record. Only the number, the day, the status and the note that was
 * written for these staff. Shows nothing when there are none.
 */
export async function LinkedDecisions({
  actor,
  kind,
  id,
}: {
  actor: Actor;
  kind: AboutRecord;
  id: string;
}) {
  const rows = await decisionsAbout(getDatabase(), actor, kind, id);
  if (!rows.length) return null;
  return (
    <Card title="Decisions of a meeting">
      <ul className="grid gap-4">
        {rows.map((row) => (
          <li key={row.id} className="grid justify-items-start gap-1">
            <p className="text-ink font-semibold">
              {row.reference}, {day(row.decidedOn)}
            </p>
            <Chip tone={decisionStatusTones[row.status]}>{decisionStatusNames[row.status]}</Chip>
            <p className="wrap-anywhere">{row.note}</p>
          </li>
        ))}
      </ul>
    </Card>
  );
}
