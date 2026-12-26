# UAT register, Release 1A

Made by `npm run uat`. Do not edit it by hand: change `tests/uat/cases.ts` and run the command again.

**This is a rehearsal by the developer, with invented data and a practice payment provider, on one computer.** It is not
acceptance. No ICF owner has performed a case, so every row says "Not run" under Owner acceptance, and the pilot is not
approved. How owners accept a case is in [uat.md](uat.md).

| Developer run | Cases |
| ------------- | ----- |
| Passed        | 23    |
| Failed        | 0     |
| Blocked       | 4     |
| Not run       | 0     |

- Run on: 2026-12-26T13:44:30.377Z
- Build: commit `e303015` with changes that were not committed yet, source fingerprint `b92e3e520a1ebdd8`
- Cases with an open blocking defect: 0
- Evidence: [each test with its result](evidence/p24/results.json)

"Passed" means that every test named for the case ran and passed. If one was missing or skipped, the case says "Not run".

## Cases

| Test ID   | Requirements                   | Case                                                                                      | Expected                                                                                                                                              | Observed by the developer                                                                                                                    | Developer run | Open defect | Accepted by         | Owner acceptance |
| --------- | ------------------------------ | ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | ----------- | ------------------- | ---------------- |
| UAT-1A-01 | MEM-01, MEM-02                 | **Joining.** A new application alerts Membership                                          | One application, one confirmation and one alert. It appears in the Membership queue                                                                   | One application was kept, with one confirmation and one alert, and it was in the queue                                                       | Passed        | None        | Membership Director | Not run          |
| UAT-1A-02 | MEM-03, MEM-04                 | **Joining.** Membership asks for more information, then decides                           | The question and the answer are kept with person, time and reason. Only the Director can approve                                                      | Every step was kept with its person, time and reason. Support was refused                                                                    | Passed        | None        | Membership Director | Not run          |
| UAT-1A-03 | MEM-04, MEM-05, MEM-06         | **Joining.** An approved member without a Global ID is activated and keeps the Chapter ID | Active only after the whole of the dues is settled. One Chapter ID, the same in both years                                                            | The person became active once, after the last payment, and had the same Chapter ID after renewal                                             | Passed        | None        | Membership Director | Not run          |
| UAT-1A-04 | MEM-05, MEM-06, MEM-10, MEM-14 | **Identity.** A verified Global ID changes the tier, not the Chapter ID                   | The next dues follow the new tier. The Chapter ID, the history and the first invoice stay as they were                                                | The invented dues went from 200.00 to 100.00. The Chapter ID, history and first invoice did not change                                       | Passed        | None        | Membership Director | Not run          |
| UAT-1A-05 | MEM-08                         | **Identity.** A possible duplicate is held for a person to decide                         | Both are held. Neither record changes and nothing is joined automatically                                                                             | Both were held with the reason shown. No record changed                                                                                      | Passed        | None        | Membership Director | Not run          |
| UAT-1A-06 | MEM-05, MEM-11, MEM-17, FIN-10 | **Renewal.** A member renews, from the start of the year to the receipt                   | One invoice and one new period with the same Chapter ID. The person leaves the unpaid list                                                            | One invoice, one new period, the same Chapter ID, and no longer on the unpaid list                                                           | Passed        | None        | Membership Director | Not run          |
| UAT-1A-07 | MEM-10, FIN-01, FIN-05         | **Renewal.** A wrong fee or a wrong amount is refused                                     | No invoice comes of a wrong fee. Money that does not match is held for Finance and settles nothing                                                    | Each wrong fee was refused. Each wrong amount was held and the invoice stayed unpaid                                                         | Passed        | None        | Finance Director    | Not run          |
| UAT-1A-08 | FIN-05, FIN-06                 | **Payments.** A failed or pending payment settles nothing                                 | The return page settles nothing. Only the answer of the provider does, and a late payment is still noticed                                            | Nothing was settled before the provider answered. The late payment was noticed                                                               | Passed        | None        | Finance Director    | Not run          |
| UAT-1A-09 | FIN-07                         | **Payments.** A part payment needs an agreed plan and leaves the exact balance            | Refused without a plan. With one, the balance is right to the kobo after each part                                                                    | Refused without a plan. Every balance was exact                                                                                              | Passed        | None        | Finance Director    | Not run          |
| UAT-1A-10 | FIN-05, FIN-06                 | **Payments.** The same signed notice counts once, and a forged one never                  | One payment and one receipt. Nothing of a forged notice is kept                                                                                       | One payment and one receipt after all copies. The forged ones were refused                                                                   | Passed        | None        | Finance Director    | Not run          |
| UAT-1A-11 | FIN-04, FIN-08, FIN-10         | **Transfers.** One company transfer pays for several members after two approvals          | Nothing counts after one approval. After two, each member has their own share and receipt                                                             | Nothing counted after one approval. After two, each member had a share and a receipt                                                         | Passed        | None        | Finance Director    | Not run          |
| UAT-1A-12 | FIN-08, FIN-13                 | **Transfers.** A transfer that nobody recognises counts for nobody                        | It stays in the list of money without an owner and changes no balance                                                                                 | It stayed in the list, and every balance was the same with and without it                                                                    | Passed        | None        | Finance Director    | Not run          |
| UAT-1A-13 | FIN-10, FIN-11, FIN-12         | **Reconciliation.** A sample month agrees with the figures worked out by hand             | Received 7,002.00, refunded 500.50, fees 45.02, unknown 700.00, in the bank 7,156.48, still owed 1,001.00                                             | Every figure was the same, to the kobo, in all five places                                                                                   | Passed        | None        | Finance Director    | Not run          |
| UAT-1A-14 | SEC-02, SEC-05                 | **Security.** Each role reaches only its own pages, records and downloads                 | Everything that is not granted is refused on the server                                                                                               | Every page, record and download that was not granted was refused                                                                             | Passed        | None        | IT reviewer         | Not run          |
| UAT-1A-15 | SEC-07                         | **Security.** Private files open only to the right people                                 | Only the owner and the staff who need it can open it. The unsafe file is erased                                                                       | Everyone else was refused, and the unsafe file was erased                                                                                    | Passed        | None        | IT reviewer         | Not run          |
| UAT-1A-16 | SEC-01                         | **Security.** Staff need a second step to sign in                                         | No staff page opens without it. A code or a backup code works once                                                                                    | Staff pages stayed closed until it was set up. Used codes were refused                                                                       | Passed        | None        | IT reviewer         | Not run          |
| UAT-1A-17 | GOV-05, SEC-01                 | **Security.** Access that is taken away stops at once, also in an open browser            | The next click is refused and every session of that person has ended                                                                                  | The next click was refused, and no session was left                                                                                          | Passed        | None        | IT reviewer         | Not run          |
| UAT-1A-18 | OPS-05                         | **Messages.** An email that fails is tried again and arrives once                         | It is tried again and sent once. One that fails for good waits for the super admin, with a reason to retry                                            | One copy was sent in each case. The failed one waited for the super admin                                                                    | Passed        | None        | IT reviewer         | Not run          |
| UAT-1A-19 | MIG-05, MIG-06                 | **January register.** The January register is added once, after both directors approve    | Nothing is added after one approval. After two, everything is added together and the member sees their old receipt number. The second time is refused | Nothing was added after one approval. After two, all of it was, and the member saw the old receipt number. The second time was refused       | Passed        | None        | Finance Director    | Not run          |
| UAT-1A-20 | MEM-11, MEM-12, MIG-05, MIG-06 | **January register.** Nobody in the January register is billed twice                      | No second invoice, reminder or unpaid line. The bank lines cannot be counted again                                                                    | None was made, and the bank lines were marked as part of the January register                                                                | Passed        | None        | Finance Director    | Not run          |
| UAT-1A-21 | FIN-05, FIN-06                 | **Payments.** A payment through the test mode of the real provider                        | The same results as with the practice provider                                                                                                        | Test access to the payment provider has not been given (D09). A practice provider was used in every other case                               | Blocked       | None        | Finance Director    | Not run          |
| UAT-1A-22 | OPS-05                         | **Messages.** A real email reaches a real mailbox                                         | Each arrives once, is readable, and is not marked as spam                                                                                             | No email service or sending address has been chosen (D18)                                                                                    | Blocked       | None        | IT reviewer         | Not run          |
| UAT-1A-23 | OPS-03                         | **Recovery.** A backup of staging is restored in time                                     | Records and private files are complete, within the agreed time                                                                                        | There is no staging server and no agreed recovery time (D17, D20). A restore on the development computer is in docs/evidence/p25/recovery.md | Blocked       | None        | IT reviewer         | Not run          |
| UAT-1A-24 | MIG-05, MIG-06                 | **January register.** The real January register agrees with the bank                      | The totals agree, or each difference is explained in writing                                                                                          | The register does not exist yet (D01), and real records may be used only in the authorised migration (P38)                                   | Blocked       | None        | Finance Director    | Not run          |
| UAT-1A-25 | FIN-06, SEC-01                 | **Security.** A flood of forged payment notices cannot stop the real ones                 | Every signed notice of the provider is taken. The other address must wait. The real payment is still recorded once                                    | All 200 were taken, the other address had to wait, and the worker recorded the payment once                                                  | Passed        | None        | IT reviewer         | Not run          |
| UAT-1A-26 | SEC-01, SEC-02, SEC-06         | **Security.** Hostile requests change nothing and reveal nothing                          | Each is refused or shown as plain text, with no detail of the server and no secret                                                                    | Nothing changed, nothing ran, and no secret or server detail was found                                                                       | Passed        | None        | IT reviewer         | Not run          |
| UAT-1A-27 | UX-01, UX-02                   | **Usability.** The portal works on a phone, by keyboard and on a slow connection          | Nothing is cut off, everything can be reached and seen, and each page opens                                                                           | Nothing stuck out, every control was reached with a visible focus, and each page opened. The times are in docs/evidence/p25/usability.md     | Passed        | None        | IT reviewer         | Not run          |

The proposed owners are not confirmed yet (D16).

## Steps and evidence

### UAT-1A-01 A new application alerts Membership

1. Confirm an email address, fill in the application on a phone, leave, return and send it
2. Press Send five times at once

| Test                                                                            | File                                     | Result |
| ------------------------------------------------------------------------------- | ---------------------------------------- | ------ |
| a person applies on a phone: starts, leaves, resumes, sends once and follows it | `tests/e2e/application.spec.ts`          | Passed |
| happens once when asked five times at once, with one confirmation and one alert | `tests/integration/applications.test.ts` | Passed |

### UAT-1A-02 Membership asks for more information, then decides

1. Ask the applicant a question, answer it as the applicant, and approve as the Director
2. Try to approve as Membership support

| Test                                                                        | File                               | Result |
| --------------------------------------------------------------------------- | ---------------------------------- | ------ |
| Membership asks, the applicant replies, and only the Director approves      | `tests/e2e/review.spec.ts`         | Passed |
| asks, hears back and approves, with person, time and reason at each step    | `tests/integration/review.test.ts` | Passed |
| allows support to prepare but never to decide, and refuses every other role | `tests/integration/review.test.ts` | Passed |

### UAT-1A-03 An approved member without a Global ID is activated and keeps the Chapter ID

1. Approve a person without an ICF Global ID and issue the dues
2. Pay part, then the rest
3. Renew the person in the next year

| Test                                                                                      | File                                  | Result |
| ----------------------------------------------------------------------------------------- | ------------------------------------- | ------ |
| follows reviewed evidence for new and renewing members                                    | `tests/integration/invoicing.test.ts` | Passed |
| waits for the whole of the dues, then happens once, with its proof                        | `tests/integration/invoicing.test.ts` | Passed |
| keeps the Chapter ID of a member without a Global ID who links one later and changes tier | `tests/integration/renewals.test.ts`  | Passed |

### UAT-1A-04 A verified Global ID changes the tier, not the Chapter ID

1. Link a Global ID to a member who had none, with evidence and a second person
2. Renew for the next year
3. Correct a Global ID as the member, with a document

| Test                                                                                      | File                                 | Result |
| ----------------------------------------------------------------------------------------- | ------------------------------------ | ------ |
| keeps the Chapter ID of a member without a Global ID who links one later and changes tier | `tests/integration/renewals.test.ts` | Passed |
| changes a Global ID and keeps the Chapter ID, the history and the invoices                | `tests/integration/identity.test.ts` | Passed |
| a member corrects their Global ID, the Director approves, and the Chapter ID stays        | `tests/e2e/identity.spec.ts`         | Passed |

### UAT-1A-05 A possible duplicate is held for a person to decide

1. Send an application with the details of an existing member
2. Ask to join two records whose details do not agree

| Test                                                                      | File                                 | Result |
| ------------------------------------------------------------------------- | ------------------------------------ | ------ |
| needs the duplicates checked, and refuses a second record for one person  | `tests/integration/review.test.ts`   | Passed |
| holds and audits every suspicious one, and changes nothing                | `tests/integration/identity.test.ts` | Passed |
| a doubtful duplicate is held, and only the reason to refuse it is offered | `tests/e2e/identity.spec.ts`         | Passed |

### UAT-1A-06 A member renews, from the start of the year to the receipt

1. Approve the dates of a renewal year
2. Confirm the dues as a member, five times at once, and pay
3. Download the list of unpaid members

| Test                                                                          | File                                 | Result |
| ----------------------------------------------------------------------------- | ------------------------------------ | ------ |
| a renewal year runs from its dates to a renewed member, and the unpaid list   | `tests/e2e/renewals.spec.ts`         | Passed |
| runs from the changed tier through a part payment to one new period           | `tests/integration/renewals.test.ts` | Passed |
| gives one invoice however often dues are confirmed, and none without a person | `tests/integration/renewals.test.ts` | Passed |

### UAT-1A-07 A wrong fee or a wrong amount is refused

1. Try to bill with an outdated, future, stopped or unapproved fee
2. Let the provider report another amount, then another currency

| Test                                                   | File                                  | Result          |
| ------------------------------------------------------ | ------------------------------------- | --------------- |
| refuse an outdated, future, stopped or unapproved fee  | `tests/integration/invoicing.test.ts` | Passed          |
| is held, never guessed, when the evidence is not plain | `tests/integration/invoicing.test.ts` | Passed          |
| holds a payment with *                                 | `tests/integration/payments.test.ts`  | Passed (2 of 2) |
| is a hold when the provider answers *                  | `tests/integration/posting.test.ts`   | Passed (3 of 3) |

### UAT-1A-08 A failed or pending payment settles nothing

1. Return from the payment page before the provider has confirmed
2. Let a payment fail, then try again
3. Let one run out of time and be paid late

| Test                                                                               | File                                 | Result |
| ---------------------------------------------------------------------------------- | ------------------------------------ | ------ |
| a member pays online, and only the provider can confirm it                         | `tests/e2e/payments.spec.ts`         | Passed |
| lets a person try again after a failure, and records a failure that turns out paid | `tests/integration/payments.test.ts` | Passed |
| expires only after a last check, and still notices a late payment                  | `tests/integration/payments.test.ts` | Passed |

### UAT-1A-09 A part payment needs an agreed plan and leaves the exact balance

1. Try to pay a part without a plan
2. Agree a plan with a second person and pay its parts in order

| Test                                                                          | File                                    | Result |
| ----------------------------------------------------------------------------- | --------------------------------------- | ------ |
| is refused without an approved arrangement, by the portal and by the database | `tests/integration/corrections.test.ts` | Passed |
| takes the approved parts in order and shows the exact balance after each      | `tests/integration/corrections.test.ts` | Passed |
| parts, a refund and money that does not agree go through two people           | `tests/e2e/corrections.spec.ts`         | Passed |

### UAT-1A-10 The same signed notice counts once, and a forged one never

1. Send the same signed payment notice ten times at once, then again later
2. Send a forged, a changed and an old one

| Test                                                                             | File                                | Result |
| -------------------------------------------------------------------------------- | ----------------------------------- | ------ |
| posts a correct payment once for ten copies at the same time, and for later ones | `tests/integration/posting.test.ts` | Passed |
| refuses what is forged, changed, old or too long, and keeps nothing of it        | `tests/integration/posting.test.ts` | Passed |
| Finance can only ask the provider again, and a forged notice is refused          | `tests/e2e/payments.spec.ts`        | Passed |

### UAT-1A-11 One company transfer pays for several members after two approvals

1. Add a bank statement with one transfer from a company
2. Propose the members it pays for, with evidence
3. Approve as the Finance Director, then as the President

| Test                                                                         | File                                  | Result          |
| ---------------------------------------------------------------------------- | ------------------------------------- | --------------- |
| one company transfer for two members goes from the statement to two receipts | `tests/e2e/transfers.spec.ts`         | Passed          |
| record one company payment for several members, once, with *                 | `tests/integration/transfers.test.ts` | Passed (2 of 2) |
| needs two people, whatever roles one person holds                            | `tests/integration/transfers.test.ts` | Passed          |

### UAT-1A-12 A transfer that nobody recognises counts for nobody

1. Add a statement with an unknown transfer
2. Leave it, and look at the balances

| Test                                                                  | File                                       | Result |
| --------------------------------------------------------------------- | ------------------------------------------ | ------ |
| leaves an unknown transfer unallocated for as long as nobody knows    | `tests/integration/transfers.test.ts`      | Passed |
| never offers a match by itself, even when the name and the amount fit | `tests/integration/transfers.test.ts`      | Passed |
| agrees with a sample month worked out by hand                         | `tests/integration/reconciliation.test.ts` | Passed |

### UAT-1A-13 A sample month agrees with the figures worked out by hand

1. Enter one invented month: two online payments, a company transfer, a part payment, a refund, provider fees and an unknown transfer
2. Compare the screen, both downloads, the receipts, the accounts and the bank with the sheet

| Test                                                                                | File                                       | Result |
| ----------------------------------------------------------------------------------- | ------------------------------------------ | ------ |
| agrees with a sample month worked out by hand                                       | `tests/integration/reconciliation.test.ts` | Passed |
| gives the same sums on the screen, in the file, on the receipts and in the accounts | `tests/integration/reconciliation.test.ts` | Passed |
| a payment goes from the receipt to the payout, the bank line and the report         | `tests/e2e/reconciliation.spec.ts`         | Passed |

### UAT-1A-14 Each role reaches only its own pages, records and downloads

1. Open every protected page as a visitor and as each role
2. Ask for the record of another person as each role
3. Try a download without permission, a reason or a recent sign-in check

| Test                                                                      | File                                 | Result |
| ------------------------------------------------------------------------- | ------------------------------------ | ------ |
| visitors are refused every protected page                                 | `tests/e2e/portal.spec.ts`           | Passed |
| applicant opens only its own pages, and its menu matches                  | `tests/e2e/portal.spec.ts`           | Passed |
| member opens only its own pages, and its menu matches                     | `tests/e2e/portal.spec.ts`           | Passed |
| membership_director opens only its own pages, and its menu matches        | `tests/e2e/portal.spec.ts`           | Passed |
| membership_support opens only its own pages, and its menu matches         | `tests/e2e/portal.spec.ts`           | Passed |
| finance_director opens only its own pages, and its menu matches           | `tests/e2e/portal.spec.ts`           | Passed |
| finance_support opens only its own pages, and its menu matches            | `tests/e2e/portal.spec.ts`           | Passed |
| education_director opens only its own pages, and its menu matches         | `tests/e2e/portal.spec.ts`           | Passed |
| education_team opens only its own pages, and its menu matches             | `tests/e2e/portal.spec.ts`           | Passed |
| president opens only its own pages, and its menu matches                  | `tests/e2e/portal.spec.ts`           | Passed |
| vice_president opens only its own pages, and its menu matches             | `tests/e2e/portal.spec.ts`           | Passed |
| board_member opens only its own pages, and its menu matches               | `tests/e2e/portal.spec.ts`           | Passed |
| secretary opens only its own pages, and its menu matches                  | `tests/e2e/portal.spec.ts`           | Passed |
| it_admin opens only its own pages, and its menu matches                   | `tests/e2e/portal.spec.ts`           | Passed |
| are refused for every role and kind, and the owner is allowed by role     | `tests/integration/security.test.ts` | Passed |
| need the permission, a recent confirmation and a reason, and are recorded | `tests/integration/security.test.ts` | Passed |

### UAT-1A-15 Private files open only to the right people

1. Open a private file as its owner, another member, a visitor and each staff role
2. Add a file with the test virus

| Test                                                                       | File                              | Result            |
| -------------------------------------------------------------------------- | --------------------------------- | ----------------- |
| a file is checked, downloaded by its owner only, and announced in Messages | `tests/e2e/files.spec.ts`         | Passed            |
| a file with the test virus is refused, erased and explained                | `tests/e2e/files.spec.ts`         | Passed            |
| *: only its owner and the staff who need it                                | `tests/integration/files.test.ts` | Passed (13 of 13) |

### UAT-1A-16 Staff need a second step to sign in

1. Sign in as staff without two-step verification
2. Set it up, then use a code, a used code and a backup code

| Test                                                                          | File                                 | Result |
| ----------------------------------------------------------------------------- | ------------------------------------ | ------ |
| staff without two-step verification are held back                             | `tests/e2e/access.spec.ts`           | Passed |
| staff set up two-step verification, then sign in with a code or a backup code | `tests/e2e/account.spec.ts`          | Passed |
| asks for a code at sign-in, and refuses a wrong or repeated one               | `tests/integration/security.test.ts` | Passed |

### UAT-1A-17 Access that is taken away stops at once, also in an open browser

1. Give an officer access with two approvals and leave their browser open
2. Remove the access, then click in the open browser

| Test                                                                      | File                               | Result |
| ------------------------------------------------------------------------- | ---------------------------------- | ------ |
| two officers give access, one removes it, and the open browser is refused | `tests/e2e/account.spec.ts`        | Passed |
| works at once, ends every session, and is reviewed by the other officer   | `tests/integration/access.test.ts` | Passed |

### UAT-1A-18 An email that fails is tried again and arrives once

1. Let the email service fail, then recover
2. Let two workers send the same message
3. Let a message fail for good

| Test                                                                               | File                                 | Result |
| ---------------------------------------------------------------------------------- | ------------------------------------ | ------ |
| tries again after a failure, with the same key and no copy of the provider’s words | `tests/integration/messages.test.ts` | Passed |
| sends once when two workers and repeats try                                        | `tests/integration/messages.test.ts` | Passed |
| wait for the super admin, who queues one again with a reason                       | `tests/integration/messages.test.ts` | Passed |

### UAT-1A-19 The January register is added once, after both directors approve

1. Add and check the three sheets as Finance support, and ask for approval
2. Approve as the Membership Director, then as the Finance Director
3. Look as a member in the register
4. Try to add the same register again

| Test                                                                                  | File                                 | Result |
| ------------------------------------------------------------------------------------- | ------------------------------------ | ------ |
| the January register is added once, after two directors who added no sheet approve it | `tests/e2e/history.spec.ts`          | Passed |
| goes in whole after two directors, and every figure can be worked out by hand         | `tests/integration/register.test.ts` | Passed |
| is refused a second time, by year and by every reference                              | `tests/integration/register.test.ts` | Passed |
| is undone as a whole when the last step fails                                         | `tests/integration/register.test.ts` | Passed |

### UAT-1A-20 Nobody in the January register is billed twice

1. Open the renewal year of a register that was added
2. Look for invoices, reminders and unpaid lines for the people in it
3. Add the bank statement that holds the January payments

| Test                                                                      | File                                 | Result |
| ------------------------------------------------------------------------- | ------------------------------------ | ------ |
| sends no invoice, reminder or unpaid line to somebody in the register     | `tests/integration/register.test.ts` | Passed |
| refuses a register with somebody who already has an invoice for that year | `tests/integration/register.test.ts` | Passed |
| does not count a bank line that the register counted                      | `tests/integration/register.test.ts` | Passed |
| never adds counted money without its renewal, nor bills anyone twice      | `tests/integration/register.test.ts` | Passed |

### UAT-1A-25 A flood of forged payment notices cannot stop the real ones

1. Send 200 signed notices from one address, then 20 forged ones from another
2. Send a real notice from the address that must wait

| Test                                                                       | File                                | Result |
| -------------------------------------------------------------------------- | ----------------------------------- | ------ |
| makes an address wait after many forged notices, and never a busy provider | `tests/integration/posting.test.ts` | Passed |
| refuses what is forged, changed, old or too long, and keeps nothing of it  | `tests/integration/posting.test.ts` | Passed |

### UAT-1A-26 Hostile requests change nothing and reveal nothing

1. Send the forms and downloads of the portal from another website
2. Put hostile text in the address of every page, and in a name
3. Read everything that is sent to the browser

| Test                                                                     | File                       | Result          |
| ------------------------------------------------------------------------ | -------------------------- | --------------- |
| no address that changes something accepts a request from another website | `tests/e2e/safety.spec.ts` | Passed          |
| a form of the portal, sent from another website, changes nothing         | `tests/e2e/safety.spec.ts` | Passed          |
| the code sent to browsers holds no secret and no server code             | `tests/e2e/safety.spec.ts` | Passed          |
| strange addresses never break a page of *                                | `tests/e2e/safety.spec.ts` | Passed (6 of 6) |
| words that look like code stay words                                     | `tests/e2e/safety.spec.ts` | Passed          |
| damaged requests get a short answer without details of the server        | `tests/e2e/safety.spec.ts` | Passed          |
| private pages are not kept by browsers, and hold no password or session  | `tests/e2e/safety.spec.ts` | Passed          |

### UAT-1A-27 The portal works on a phone, by keyboard and on a slow connection

1. Open every page of five roles at 320, 390, 640, 768 and 1440 pixels
2. Go through each page with the Tab key only
3. Sign in and open the member pages on a simulated slow connection

| Test                                                        | File                          | Result          |
| ----------------------------------------------------------- | ----------------------------- | --------------- |
| every page of * fits five sizes, and has a title of its own | `tests/e2e/usability.spec.ts` | Passed (6 of 6) |
| the pages of * work by keyboard, with a visible focus       | `tests/e2e/usability.spec.ts` | Passed (6 of 6) |
| a member can use the portal on a slow connection            | `tests/e2e/usability.spec.ts` | Passed          |

## Defects

| ID        | Case      | Severity | Found                                                                 | Problem                                                                                                                                                               | State                                                                                                                         |
| --------- | --------- | -------- | --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| DEF-24-01 | UAT-1A-19 | Blocking | While the January step was built, before the first full run           | A register without any unmatched money could never be approved: an empty Unmatched sheet did not count as agreeing with a stated total of nothing                     | Fixed. A stated total of 0 rows and 0.00 now agrees with an empty sheet. Covered by tests/integration/register.test.ts        |
| DEF-24-02 | UAT-1A-20 | Minor    | First full run                                                        | Two test files used the same membership years, so their invented fees overlapped and two tests stopped early. The portal was right to refuse the overlap              | Fixed. Each file has years of its own now                                                                                     |
| DEF-24-03 | UAT-1A-14 | Minor    | First full run                                                        | The page test took the new January register page for a home page of its own, and expected another start page for two roles. The portal opened the right one           | Fixed. The test now reads which pages are home pages from the list of pages                                                   |
| DEF-24-04 | UAT-1A-14 | Minor    | Second full run                                                       | The test that asks for every record as every role ran past its limit of 5 seconds, because the other tests leave many records. Nothing was opened to the wrong person | Fixed. The test may take 30 seconds. What it checks is the same                                                               |
| DEF-25-01 | UAT-1A-26 | Blocking | In the recovery rehearsal of P25, while the database was switched off | When a database query failed, the server wrote the query with its values to its log. A value can be an email address or a name. Only invented people were involved    | Fixed. Errors are written by their kind, code and place only. Covered by tests/unit/safe-console.test.ts and by the rehearsal |
| DEF-25-02 | UAT-1A-25 | Major    | Known since P18, corrected in P25                                     | Anyone could send refused payment notices without limit, which could fill the log                                                                                     | Fixed. An address must wait after 20 refused notices in a minute. Covered by tests/integration/posting.test.ts                |
| DEF-25-03 | UAT-1A-26 | Minor    | First run of the new security tests                                   | An address with a zero character caused a server error, and strange text in the address of a file could enter the audit history                                       | Fixed. Such an address is refused, and the history keeps only what is shaped like an ID                                       |
| DEF-25-04 | UAT-1A-27 | Minor    | First run of the slow connection test                                 | After a correct password the Sign in button looked ready again for some seconds while the next page was loading, so people could press it twice                       | Fixed. The button says "Please wait" until the next page is there                                                             |
| DEF-25-05 | UAT-1A-27 | Minor    | Accessibility scan of every page in P25                               | A page that was not found inside the signed-in area had two main regions, one inside the other, which confuses screen readers                                         | Fixed. It has a message of its own inside the frame. Covered by tests/e2e/usability.spec.ts                                   |

The severities are explained in [uat.md](uat.md).

## Failures

Every failure of any run of this suite, also after it was corrected.

| Run                      | Test                                                                                                                   | What it said                                                                                               |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| 2026-12-25T13:10:23.667Z | tests/integration/register.test.ts > sends no invoice, reminder or unpaid line to somebody in the register             | Error: overlaps                                                                                            |
| 2026-12-25T13:10:23.667Z | tests/integration/register.test.ts > refuses a register with somebody who already has an invoice for that year         | Error: overlaps                                                                                            |
| 2026-12-25T13:10:23.667Z | tests/e2e/portal.spec.ts > membership_director opens only its own pages, and its menu matches                          | Error: membership_director /staff                                                                          |
| 2026-12-25T13:10:23.667Z | tests/e2e/portal.spec.ts > finance_support opens only its own pages, and its menu matches                              | Error: finance_support /staff                                                                              |
| 2026-12-25T13:18:24.217Z | tests/integration/security.test.ts > are refused for every role and kind, and the owner is allowed by role             | TestTimeoutError: Test timed out in 5000ms.                                                                |
| 2026-12-25T19:44:49.888Z | tests/e2e/payments.spec.ts > nothing can be paid where online payment is switched off                                  | Error: expect(locator).toBeVisible() failed                                                                |
| 2026-12-25T19:44:49.888Z | tests/e2e/safety.spec.ts > no address that changes something accepts a request from another website                    | Error: /api/guest-certificate from https://attacker.example                                                |
| 2026-12-26T06:17:30.319Z | tests/integration/renewals.test.ts > holds only the approved details of unpaid people, and is recorded with its reason | AssertionError: expected '\ufeffName,Email,Phone,Chapter status…' not to match /INV-\|NGN\|20000\|200\.00/ |
| 2026-12-26T06:17:30.319Z | tests/e2e/payments.spec.ts > a member pays online, and only the provider can confirm it                                | Error: expect(locator).toBeVisible() failed                                                                |
| 2026-12-26T08:34:16.514Z | tests/integration/posting.test.ts > makes an address wait after many forged notices, and never a busy provider         | AssertionError: expected Set{ 401, 429 } to deeply equal Set{ 401 }                                        |
| 2026-12-26T08:34:16.514Z | tests/integration/posting.test.ts > saves the notice and its job together, so that an interruption loses neither       | AssertionError: expected 429 to be 503 // Object.is equality                                               |
| 2026-12-26T08:34:16.514Z | tests/integration/posting.test.ts > never comes from the notice itself                                                 | AssertionError: expected 429 to be 200 // Object.is equality                                               |
| 2026-12-26T08:34:16.514Z | tests/integration/posting.test.ts > is a hold when the provider answers wrong_amount                                   | AssertionError: expected [] to deeply equal [ 'held' ]                                                     |
| 2026-12-26T08:34:16.514Z | tests/integration/posting.test.ts > is a hold when the provider answers wrong_currency                                 | AssertionError: expected [] to deeply equal [ 'held' ]                                                     |
| 2026-12-26T08:34:16.514Z | tests/integration/posting.test.ts > is a hold when the provider answers failed                                         | AssertionError: expected [] to deeply equal [ 'held' ]                                                     |
| 2026-12-26T08:34:16.514Z | tests/integration/posting.test.ts > is a hold for a reference that the portal never made                               | AssertionError: expected [] to deeply equal [ 'held' ]                                                     |
| 2026-12-26T08:34:16.514Z | tests/integration/posting.test.ts > is a hold for a refund or a dispute, and nothing for what does not matter          | AssertionError: expected 429 to be 200 // Object.is equality                                               |
| 2026-12-26T08:34:16.514Z | tests/integration/posting.test.ts > when the person comes back first, and the notice follows                           | AssertionError: expected [] to deeply equal [ 'posted' ]                                                   |
| 2026-12-26T08:34:16.514Z | tests/integration/posting.test.ts > when notice, page and worker all come at once                                      | TypeError: Cannot read properties of undefined (reading 'id')                                              |
| 2026-12-26T08:34:16.514Z | tests/integration/posting.test.ts > when a success comes after a failure, and the held notice closes by itself         | AssertionError: expected [] to deeply equal [ 'held' ]                                                     |
| 2026-12-26T08:34:16.514Z | tests/integration/posting.test.ts > between the answer and the payment leave nothing half done, and are made good      | TypeError: Cannot destructure property 'id' of '(intermediate value)' as it is undefined.                  |
| 2026-12-26T08:34:16.514Z | tests/integration/posting.test.ts > of the provider are waited out, and the worker finds a notice whose job gave up    | AssertionError: expected [] to deeply equal [ 'provider_silent' ]                                          |
| 2026-12-26T08:34:16.514Z | tests/integration/posting.test.ts > is held when the same invoice was paid twice, also at the same moment              | AssertionError: expected [] to deeply equal [ 'held' ]                                                     |
| 2026-12-26T08:34:16.514Z | tests/integration/posting.test.ts > is held when a transfer covered the invoice, or it was cancelled                   | AssertionError: expected [] to deeply equal [ 'held' ]                                                     |
| 2026-12-26T08:34:16.514Z | tests/integration/posting.test.ts > only passes on what the provider says, and keeps the reason                        | TypeError: Cannot destructure property 'id' of '(intermediate value)' as it is undefined.                  |
| 2026-12-26T08:34:16.514Z | tests/integration/posting.test.ts > is only for the Finance Director, with a reason, and never for a held amount       | TypeError: Cannot destructure property 'id' of '(intermediate value)' as it is undefined.                  |
| 2026-12-26T08:34:16.514Z | tests/e2e/portal.spec.ts > a member sees their own account and no invented figures                                     | Error: expect(locator).toContainText(expected) failed                                                      |
| 2026-12-26T11:26:03.989Z | tests/e2e/access.spec.ts > staff without two-step verification are held back                                           | Error: expect(locator).toBeEmpty() failed                                                                  |
