# Education

Events, places on them, attendance files, a practice Zoom, who qualifies, and certificates.

- `events.ts`: drafts, pictures, joining details, changes and what staff see.
- `requests.ts`, `approvals.ts`: who is asked, who may decide or step in, publishing and cancelling.
- `places.ts`: what members and visitors see, and places for members and guests.
- `attendance-rows.ts`: reads a file with the chosen columns, date order and time zone. No database.
- `attendance.ts`: trial run, adding, replacing and showing reports.
- `attendance-count.ts`: exact matches, time that counts and the result for one person. No database.
- `matching.ts`: who each row belongs to, and the history of the answers.
- `rules.ts`: attendance rules with versions, and the rule of an event.
- `eligibility.ts`: results, exceptions and lists for approval.
- `qualify-approval.ts`: who approves rules, designs, lists and changes, and who stands in.
- `designs.ts`: the words and signature of certificates, with versions.
- `certificate-document.ts`: draws the PDF, and knows which letters it can print. No database.
- `certificates.ts`: issuing, the job that makes the PDF, corrections, withdrawals and what owners see.
- `report-count.ts`: what each figure of the reports counts. No database.
- `reports.ts`: reports, what needs attention, the two files, the Board's sums and a member's own past events.
- `zoom.ts`: what the portal needs from Zoom, and the practice Zoom.
- `zoom-sync.ts`: the tasks that make Zoom follow the portal, and what Education sees of them.

Rules: [decision 28](../../../docs/decisions/0028-events.md), [29](../../../docs/decisions/0029-zoom-and-attendance.md), [30](../../../docs/decisions/0030-who-qualifies.md), [31](../../../docs/decisions/0031-certificates.md) and [32](../../../docs/decisions/0032-education-reports.md). What is known about Zoom: [zoom.md](../../../docs/zoom.md).

**Playbook steps:** P26–P30

Other code imports this module only through `index.ts`.
