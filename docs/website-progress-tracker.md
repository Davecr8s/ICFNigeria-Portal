# Public website: progress

Only for W00 to W10. The portal keeps its own [log](implementation-log.md) and [requirements](requirements.md). The [plan](website-development-plan.md) describes the steps. Every step follows the [preservation policy](portal-preservation-policy.md).

| Step | Subject                                              | State                                                | Portal check        |
| ---- | ---------------------------------------------------- | ---------------------------------------------------- | ------------------- |
| W00  | Preservation audit, checkpoint, baseline             | Done 27 December 2026: [audit](website/w00-audit.md) | Only papers added   |
| W01  | Existing system audit and integration plan           | Done and approved 27 December 2026                   | Only papers changed |
| W02  | Global header and navigation                         | Not started                                          |                     |
| W03  | Website search                                       | Not started                                          |                     |
| W04  | Homepage hero and slider                             | Not started                                          |                     |
| W05  | Introduction and impact                              | Not started                                          |                     |
| W06  | Existing portal integration                          | Not started                                          |                     |
| W07  | News, ICW, membership steps and partners             | Not started                                          |                     |
| W08  | Public inner pages                                   | Not started                                          |                     |
| W09  | Global footer                                        | Not started                                          |                     |
| W10  | Testing, SEO, accessibility and deployment readiness | Not started                                          |                     |

## Approved changes to files of the portal

Each one gets a line here: the file, what changed, why, who approved it and when.

| File                          | What may change                                                    | Why                                      | Approved                       | Used in |
| ----------------------------- | ------------------------------------------------------------------ | ---------------------------------------- | ------------------------------ | ------- |
| `src/app/routes.ts`           | New lines for public pages in the list of open pages. Nothing else | A test needs every page in the list (F1) | Product lead, 27 December 2026 | Not yet |
| Browser tests of the homepage | Only checks of the homepage, each explained, never weaker          | The homepage will change (F3)            | Product lead, 27 December 2026 | Not yet |

## Needed

- From the product lead: the four answers in section 5 of the plan.
- From ICF Nigeria: confirmation of the scope, and the content in the [content register](content-migration-register.md).

## W01, 27 December 2026

Read: the parts of the project that the brief names, and 14 public pages and the page lists of icfnigeria.org. Written: the plan, the route register, the content register and this tracker, which was `docs/website/progress.md` before. Nothing was copied from the website. No code, test, setting or database changed.

Not checked: single articles, events and leaders' pages, how the website of today works behind its sign-in, its orders and its members' pages.

## At the end of each step

Write here: files changed, the output of both comparisons in the policy, results of the checks beside the baseline, what was not checked, and any change to a test with its reason.
