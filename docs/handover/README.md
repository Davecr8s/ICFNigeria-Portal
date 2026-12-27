# Technical handover: start here

For an engineer who has never seen this project, and for whoever checks that work. Written so that nobody has to ask the first developer. Where something is unknown, it says so.

**State on 26 December 2026:** built and tested on one computer with invented data. **No server, address, service account or real record exists.** Both releases are a [No-go](../release-1a-readiness.md). No step may be taken for ICF Nigeria without the approvals in [AGENTS.md](../../AGENTS.md).

## Read in this order

| Order | Paper                                                                            | It answers                                                        |
| ----- | -------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| 1     | [README](../../README.md)                                                        | How do I start it on my computer?                                 |
| 2     | [Rules](../../AGENTS.md)                                                         | What may I do, and what needs approval?                           |
| 3     | [Architecture](../architecture.md), [decisions](../decisions/README.md)          | How is it built, and why?                                         |
| 4     | [Contracts](../contracts.md)                                                     | Which commands and addresses are there, and what do they promise? |
| 5     | [Data dictionary](../data-dictionary.md)                                         | What does each table and column mean?                             |
| 6     | [Roles](../role-matrix.md), [security](../security.md)                           | Who may do what, and what do we defend against?                   |
| 7     | [Known limits and open matters](known-limits.md)                                 | What does not work, and what is not proven?                       |
| 8     | [Settings](settings.md)                                                          | What is open, closed, draft or approved?                          |
| 9     | [Implementation log](../implementation-log.md), [change log](../../CHANGELOG.md) | What happened, and when?                                          |

The end of the first build: [comparison with the proposal](../release-comparison.md), [decision](../release-decision.md), [release notes](../release-notes.md), [evidence index](../release-evidence.md), [launch checklist](../release-launch-checklist.md), [sign-off pack](../release-sign-off.md) and a [proposal for Release 2](../release-2-proposal.md).

## Do

| Task                                    | Paper                                                 |
| --------------------------------------- | ----------------------------------------------------- |
| Set up a new staging, and restore it    | [Staging from nothing](staging.md)                    |
| Release                                 | [Environments and deployment](../environments.md)     |
| Back up and restore                     | [Backups](../runbooks/backups.md)                     |
| Handle an incident                      | [Running the portal](../runbooks/operations.md)       |
| Change a secret                         | [Secrets](../runbooks/secrets.md)                     |
| Move real records, once, after approval | [Moving to the portal](../runbooks/cutover.md)        |
| Repair a failed job                     | [Failed jobs](../runbooks/failed-jobs.md)             |
| Solve a problem on your own computer    | [Local development](../runbooks/local-development.md) |

## Evidence

| What was tested                                        | Where                                                                                                                                                                                                         |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Every requirement, with the cases and their results    | [UAT register](../uat-register.md), [every test](../evidence/p36/results.json)                                                                                                                                |
| Owner, step and test of each requirement               | [Traceability](../traceability.csv)                                                                                                                                                                           |
| A move, a busy day, an outage, a restore, the way back | [Migration](../evidence/p36/migration.md), [recovery](../evidence/p36/recovery.md), [operations](../evidence/p36/operations.md), [cutover](../evidence/p36/cutover.md), [staging](../evidence/p36/staging.md) |
| Setting up and restoring from these papers             | [Practice of 26 December 2026](../evidence/p39/setup-and-restore.md)                                                                                                                                          |
| Security and privacy                                   | [Review of Release 1A](../security-review-1a.md), [later review](../security-review-p34.md)                                                                                                                   |
| Screens, keyboard and speed                            | [Accessibility review](../accessibility-review-p35.md)                                                                                                                                                        |

All of it is the developer's own work. Nobody independent has checked it, and no owner has accepted anything.

## Who holds what

- [Accounts and their owners](accounts-and-owners.md): names of services, never a secret.
- [Support](../runbooks/support.md): who answers what, and where support ends.
- [Measures](measures.md): what will be compared, by whom and when.
- [Training](../training/README.md) and [guides](../guides/README.md): for the people of ICF Nigeria.

## The day the work passes to another engineer

Do this together with the person who leaves, and write down the day beside each line.

- [ ] ICF Nigeria decided in writing who owns the source code and where it is kept. Today it is only on the developer's computer, without a hosted copy.
- [ ] The new engineer has their own login everywhere. No login or password was passed on.
- [ ] They followed the README and [staging from nothing](staging.md) alone, and wrote down each place where they had to ask. Those places were corrected.
- [ ] They restored a backup of staging and compared it.
- [ ] Every account in the [inventory](accounts-and-owners.md) has two holders at ICF Nigeria.
- [ ] The access of the person who leaves was removed everywhere, and the secrets they knew were changed.
- [ ] The private papers in the folders that Git ignores were handed over: Word packs, templates of the January register, source pictures. **They exist only on the developer's computer.**
- [ ] Both read [known limits](known-limits.md) and agree who works on each line.
