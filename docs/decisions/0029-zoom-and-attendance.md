# 29. Zoom and attendance files

Status: accepted for invented data. Closed on staging and production until ICF Nigeria answers D13 and D21
Date: 25 December 2026
Type: architecture
Answers: part of EDU-04 and EDU-05. D13 stays open
Decided by: the product lead, by approving the P27 plan

**Decision, attendance:** it comes from a file, and needs no connection to Zoom. Education says which row holds the headings, what each column holds, how dates are written and the time zone. A trial run shows good rows, rows with a problem and the reason. Nothing is saved until someone adds it.

**Decision, no guessing:** the portal suggests columns, but never picks the date order or the time zone. A time that happened twice, or never, because the clocks changed is a problem row. Rows with a problem stay out only with a reason. If most times are not those of the event, someone must confirm that they are right.

**Decision, versions:** the same file is taken once, for one event. A corrected file replaces the earlier one with a reason, and both stay, with the original file and its fingerprint. Once anyone was judged by a report, it cannot be replaced. The database holds these rules too.

**Decision, who:** only the Education Director and the Education team can add or read attendance.

**Decision, Zoom:** only a practice Zoom exists. The portal is right about who has a place, and Zoom follows. Each session and each registration has one task that says what Zoom should know. A job reads the present state, looks whether Zoom has it already, and only then asks. So a repeat or a lost answer does not register anyone twice.

**Decision, failures:** after three tries without an answer, or one refusal, the task stands in a list with its reason and "Try again". The portal keeps to three registration requests a day for one person and session, because Zoom allows no more. A failure never takes away a place.

**Decision, sessions made by hand:** Education can keep the number of a session that someone made in Zoom. The portal then sends nothing to it.

**Decision, switches:** `ATTENDANCE_MODE` and `ZOOM_MODE` are off by default. Staging and production refuse to start with either of them on.

**Why:** we could not test a real account, and Zoom's documents leave open what happens to a repeated registration. A file works with any plan.

**Consequences:**

- The practice Zoom proves our own rules, not how Zoom behaves. See the [table of what is known](../zoom.md).
- The person who adds a file must know its time zone.
- Nobody is matched, no minutes are added up and nobody qualifies yet. That is P28.
- Attendance files are kept until D21 says how long.
- **To go back to P26:** switch both settings off. The older build also works on the new tables.
