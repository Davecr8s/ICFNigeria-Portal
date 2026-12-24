# 2. PostgreSQL 17 with Drizzle

Status: accepted, 23 December 2026

**Decision:** use PostgreSQL 17, Drizzle 0.45 and reviewed SQL migrations. The app runs under a restricted database role.

**Why:** the ledger needs constraints, locking and exact transactions, and Drizzle keeps the SQL visible. When chosen, Prisma's latest CLI (8) and client (7) were on different major versions.

**Consequences:** Drizzle has not reached 1.0, so read its release notes before upgrading. Changing this later would be costly.
