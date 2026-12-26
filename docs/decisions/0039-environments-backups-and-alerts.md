# 39. Environments, backups, alerts and a change of the secret

Status: accepted
Date: 26 December 2026
Type: architecture
Answers: the technical part of OPS-01, OPS-03, OPS-04 and OPS-06. Does not answer D17 (host), D18 and D19 (services), D20 (limits, contacts) or D21 (how long)
Decided by: the product lead, with the P37 plan

**Decision, environments:** each database says once which environment it belongs to (`environment_mark`). The portal, the worker, the migration, the backup and the monitor refuse one of another environment. A restored copy of production can therefore never send emails or take payments elsewhere.

**Decision, backups:** one command writes an encrypted folder with every record and private file of one moment, and opens it again. Each part has its own key and signature, so a changed, shortened or exchanged part does not open. A restore needs an empty place and compares everything. Old ones are removed only after ICF Nigeria has set a period, and three whole ones always stay.

**Rejected:** a ready program such as restic or pgBackRest. Each is good, but adds something to install and learn before a host is chosen. With a managed database its own backups come on top of ours, not in their place.

**Decision, alerts:** a small command looks every five minutes, apart from the portal and the worker. It tells once when something starts, again every 4 hours (urgent) or 24 hours (soon), and once when it is over. Alerts hold counts and never a person, an amount or a reference. The end code of the command lets the host tell somebody when email itself has failed.

**Decision, the secret:** `AUTH_SECRET` is changed during a short stop, and stored codes are encrypted again. The sign-in library can use an old and a new one side by side, but then the previous version of the portal cannot read what was written, and going back would lock officers out.

**Decision, database changes:** every migration is recorded with a fingerprint in `db/reviewed-migrations.json`. One that can lose records, or stop the previous version, is refused until a person has written why it is safe.

**Decision, releases:** no program deploys. `npm run check:release` only says what speaks against a release: no named approval for exactly this commit, no backup of the last two hours, an unreviewed change, or a no-go for production.

**Consequences:** two people must keep the backup key, because nobody can recover it. The host must run the backup and the monitor on a schedule, and needs PostgreSQL's own programs. When a storage service is chosen, the backup of files must be extended and practised again. A monitor on the same server is silent when that server is down, so the host's own check of `/api/health` from outside is needed as well.

**Changed by:** nothing yet.
