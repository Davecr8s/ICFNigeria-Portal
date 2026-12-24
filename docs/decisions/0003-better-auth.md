# 3. Better Auth for sign-in

Status: accepted, 23 December 2026

**Decision:** use Better Auth with email and password, two-step verification and sessions stored in PostgreSQL. Roles and permissions are our own code.

**Why:** accounts stay in ICF Nigeria's database with no per-user fee, and sessions can be ended immediately.

**Consequences:** we are responsible for prompt security updates. Public registration stays off until step P10.
