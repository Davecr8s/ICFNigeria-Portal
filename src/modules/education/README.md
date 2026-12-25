# Education

Events, places on them, attendance files and a practice Zoom. Matching attendance and certificates follow.

- `events.ts`: drafts, pictures, joining details, changes and what staff see.
- `requests.ts`, `approvals.ts`: who is asked, who may decide or step in, publishing and cancelling.
- `places.ts`: what members and visitors see, and places for members and guests.
- `attendance-rows.ts`: reads a file with the chosen columns, date order and time zone. No database.
- `attendance.ts`: trial run, adding, replacing and showing reports.
- `zoom.ts`: what the portal needs from Zoom, and the practice Zoom.
- `zoom-sync.ts`: the tasks that make Zoom follow the portal, and what Education sees of them.

Rules: [decision 28](../../../docs/decisions/0028-events.md) and [decision 29](../../../docs/decisions/0029-zoom-and-attendance.md). What is known about Zoom: [zoom.md](../../../docs/zoom.md).

**Playbook steps:** P26–P30

Other code imports this module only through `index.ts`.
