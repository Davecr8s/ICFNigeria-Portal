# Rules for contributors and coding agents

ICF Nigeria Membership and Operations Portal. Read this file, `docs/requirements.md`,
`docs/open-questions.md` and `docs/implementation-log.md` before changing code.

## Working method

- Work on one approved playbook step at a time. Present a plan first and wait for approval.
- Do not widen release scope or add features without a decision record in `docs/decisions/`.
- Do not invent fees, tiers, dates, thresholds, approvers or statistics. If a policy is missing, leave the
  feature disabled and add the question to `docs/open-questions.md`.
- Never claim a test ran unless it ran. Record outcomes and limits in `docs/implementation-log.md`.
- Commits, pushes, deployments, paid services, live payments and real data need a person's explicit approval.

## Data and secrets

- Use synthetic data only (`@example.test`). Never commit member, bank or discovery data, or put it in prompts.
- Secrets live in untracked `.env*` files or the host's secret store. Only `.env.example` is committed.
- Do not log personal data. Log internal ids and outcomes.
- `images/` is untracked because usage rights are not confirmed. Do not use those photos in the product.

## Code

- `src/app` holds routes, `src/modules` business logic, `src/platform` shared technical services and
  `src/ui` shared components. `platform` and `ui` never import from `modules` or `app`.
- Import a module only through `@/modules/<name>`. Lint enforces this.
- Every protected page, server action and query calls `requirePermission`. Hiding a link is not access control.
- Permissions are denied unless granted in `src/platform/permissions/policy.ts`.
- Write the audit event in the same transaction as the change it describes.
- Queue emails and other side effects with `enqueue(tx, ...)` in that transaction. Handlers must tolerate repeats.
- Money is an integer in minor units (`bigint`) with a currency. Times are stored in UTC.
- A browser redirect never proves payment. Only a server-side check with the provider does.
- Validate all outside input with Zod.
- Change the database by editing `schema.ts`, running `npm run db:generate` and reviewing the SQL. Never edit an
  applied migration. Prefer changes that keep the previous app version working.

## Before handing over

Run `npm run format:check`, `lint`, `typecheck`, `test`, `build` and `test:e2e`. Never weaken a test to make it pass.
