import { randomUUID } from 'node:crypto';
import { getEligibility, matchReport, sendList, setEventRule } from '@/modules/education';
import type { Database } from '@/platform/database/client';
import { attendanceEntry, attendanceImport, registration } from '@/platform/database/schema';
import type { Actor } from '@/platform/permissions/policy';
import { approvedEvent } from './approved-event';

export type Attendee = {
  name: string;
  /** Minutes after the start, of an event of 90. */
  minutes: number;
  email?: string;
  memberId?: string;
  guestId?: string;
};

/** An invented event that is over, with its rule, the places and a report whose rows are all matched. */
export async function attendedEvent(
  db: Database,
  by: { team: Actor; director: Actor; rule: string },
  attendees: Attendee[] | ((eventId: string) => Promise<Attendee[]>),
  title = `Invented webinar ${randomUUID().slice(0, 8)}`,
) {
  const { team, director } = by;
  const startsAt = new Date('2026-03-14T17:00:00Z');
  const eventId = await approvedEvent(db, title, team.userId, director.userId, startsAt, true, 200);
  const people = typeof attendees === 'function' ? await attendees(eventId) : attendees;
  const rows = people.map((one) => ({
    ...one,
    email: one.email ?? `${randomUUID()}@example.test`,
  }));
  const places = await db
    .insert(registration)
    .values(
      rows.map(({ name, email, memberId, guestId }) => ({
        eventId,
        fullName: name,
        email,
        memberId,
        guestId,
      })),
    )
    .returning();
  const [report] = await db
    .insert(attendanceImport)
    .values({
      eventId,
      source: 'csv',
      contentSha256: randomUUID().replaceAll('-', '').repeat(2),
      importedBy: by.team.userId,
    })
    .returning();
  await db.insert(attendanceEntry).values(
    rows.map((one, index) => ({
      importId: report!.id,
      eventId,
      rowNumber: index + 2,
      reportedName: one.name,
      reportedEmail: one.email,
      joinedAt: startsAt,
      leftAt: new Date(startsAt.getTime() + one.minutes * 60_000),
    })),
  );
  await matchReport(db, by.team, { event: eventId });
  await setEventRule(db, by.team, { event: eventId, rule: by.rule, reason: 'For a test' });
  return { eventId, title, places: places.map(({ id }) => id) };
}

export const sendAttended = async (
  db: Database,
  by: Actor,
  eventId: string,
  more: Record<string, string> = {},
) =>
  sendList(db, by, {
    event: eventId,
    seen: (await getEligibility(db, by, eventId))!.seen,
    reason: 'For a test',
    ...more,
  });
