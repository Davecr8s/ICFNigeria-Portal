# 4. Background jobs in PostgreSQL

Status: accepted, 23 December 2026

**Decision:** use pg-boss with a separate worker process.

**Why:** a job commits or rolls back with the change that caused it, and there is no extra service to run.

**Consequences:** delivery is at least once, so handlers must tolerate repeats. Queue tables are created during migration, because the running app cannot change the schema.
