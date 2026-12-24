# Decision records

| Record                                                                     | Type         | Status                                 |
| -------------------------------------------------------------------------- | ------------ | -------------------------------------- |
| [0001 One modular Next.js application](0001-modular-nextjs-application.md) | Architecture | Accepted                               |
| [0002 PostgreSQL with Drizzle](0002-postgresql-and-drizzle.md)             | Architecture | Accepted                               |
| [0003 Better Auth for sign-in](0003-better-auth.md)                        | Architecture | Accepted                               |
| [0004 Background jobs in PostgreSQL](0004-postgresql-job-queue.md)         | Architecture | Accepted                               |
| [0005 Hosting](0005-hosting.md)                                            | Architecture | Proposed, waiting for D17              |
| [0006 Outside services behind adapters](0006-provider-adapters.md)         | Architecture | Approach accepted, providers undecided |

**No policy decision has been recorded yet.** Questions waiting for ICF Nigeria are D01 to D29 in the
[requirements register](../requirements.md#5-decisions-needed). When one is answered, add a record here, link it from
that table, and update the affected statuses.

## Template

```markdown
# <number>. <title>

Status: proposed | accepted | replaced by <number>
Date:
Type: architecture | policy
Answers: <D number and requirement IDs>
Decided by: <role, and where the approval is kept>

**Decision:**

**Why:**

**Consequences:**
```

Name roles rather than people, and keep signed approvals outside the repository.
