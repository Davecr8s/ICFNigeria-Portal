# Evidence of P30-A: joining and the first sign-in

27 December 2026, on the developer's computer, with invented people and a practice payment provider. No email left the computer. No owner has accepted anything.

## Journeys

| Journey                                                               | Shown by                                                                                                                     |
| --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| New person: sign-in page, email link, password, five steps, reference | `tests/e2e/application.spec.ts`, "a person applies on a phone"                                                               |
| Leaves and returns, two tabs, an old draft                            | `tests/e2e/application.spec.ts`, "two tabs"; `tests/integration/applications.test.ts`, "keeps a draft"                       |
| Question from Membership, reply, approval by the Director only        | `tests/e2e/review.spec.ts`, "Membership asks"                                                                                |
| Decline without the reason                                            | `tests/e2e/review.spec.ts`, "the Director declines"                                                                          |
| Approval, invoice, a payment that fails, a payment that succeeds      | `tests/e2e/review.spec.ts`, "a new person without a Global ID". The Chapter ID is invented, because its format waits for D06 |
| Existing member asks for an account and claims the record             | `tests/e2e/activation.spec.ts`, `tests/integration/account-requests.test.ts`                                                 |
| Unknown person asks, and gets the same answer                         | The same two files                                                                                                           |
| Nobody approves their own application or request                      | `tests/integration/review.test.ts`, `tests/integration/account-requests.test.ts`                                             |
| Closed features say "Not open yet"                                    | `tests/e2e/entry.spec.ts`, `tests/e2e/activation.spec.ts`                                                                    |

## Pictures

Phone, tablet and computer. The complete run takes them, so they are with its other pictures.

| Page                   | Phone                                               | Tablet                                                | Computer                                                 |
| ---------------------- | --------------------------------------------------- | ----------------------------------------------------- | -------------------------------------------------------- |
| Sign-in                | [Phone](../p36/p30a-sign-in-phone.webp)             | [Tablet](../p36/p30a-sign-in-tablet.webp)             | [Computer](../p36/p30a-sign-in-desktop.webp)             |
| Application form       | [Phone](../p36/p30a-wizard-phone.webp)              | [Tablet](../p36/p30a-wizard-tablet.webp)              | [Computer](../p36/p30a-wizard-desktop.webp)              |
| Applicant's page       | [Phone](../p36/p30a-applicant-dashboard-phone.webp) | [Tablet](../p36/p30a-applicant-dashboard-tablet.webp) | [Computer](../p36/p30a-applicant-dashboard-desktop.webp) |
| Approval, the Director | [Phone](../p36/p30a-director-approval-phone.webp)   | [Tablet](../p36/p30a-director-approval-tablet.webp)   | [Computer](../p36/p30a-director-approval-desktop.webp)   |
| Account request        |                                                     |                                                       | [Computer](../p36/p30a-account-request.webp)             |
