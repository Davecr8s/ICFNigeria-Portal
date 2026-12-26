# The steps of CI, run on the development computer

**This is not a CI run.** There is no hosted repository, so CI has never run. On 26 December 2026 the steps of `.github/workflows/ci.yml` were run on the development computer (Windows, Node 24, PostgreSQL 17) with the files of P37.

## Job "static", in a clean copy with a fresh install

| Step                               | Result                           |
| ---------------------------------- | -------------------------------- |
| `npm ci`                           | Passed, 0 known vulnerabilities  |
| `npm run format:check`             | Passed                           |
| `npm run lint`                     | Passed                           |
| `npm run typecheck`                | Passed                           |
| `npm run check:migrations`         | Passed, 28 migrations            |
| `npm run check:secrets`            | Passed, 769 files, nothing found |
| `npm run test:unit`                | Passed, 829 tests                |
| `npm audit --audit-level=moderate` | Passed, 0 known vulnerabilities  |

## Job "database-and-browser", as part of `npm run uat`

| Step                           | Result                                                                               |
| ------------------------------ | ------------------------------------------------------------------------------------ |
| Install PostgreSQL 17 programs | **Not run.** They are installed here already. The step is for Ubuntu and is untested |
| `npm run setup:local`          | **Not run.** It would replace the passwords of the local databases                   |
| `npm run test:integration`     | Passed, 959 tests, in three parts on databases of their own                          |
| `npm run build`                | Passed                                                                               |
| `npm run rehearse:operations`  | Passed: see the [report](operations.md)                                              |
| `npx playwright install`       | **Not run.** The browsers are installed here already                                 |
| `npm run test:e2e`             | Passed, 200 tests, 1 skipped: WebKit cannot imitate high contrast                    |

The first real run on a hosted repository can still find differences between Windows and Linux.
