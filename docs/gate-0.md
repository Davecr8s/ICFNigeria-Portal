# Gate 0 decision sheet

**Gate status: NOT PASSED.** Prepared 24 December 2026. No answer has been received from ICF Nigeria.

Gate 0 confirms that the design, owners and evidence are ready before business features are built (proposal §10). Our
recommendations below are suggestions, not policy. Until the approver answers, every value is **Unconfirmed** and the
related feature stays unbuilt or switched off.

## 1. Exit conditions

| #   | Condition                                         | Evidence required             | Responsible                    | State                            |
| --- | ------------------------------------------------- | ----------------------------- | ------------------------------ | -------------------------------- |
| 1   | Proposal and requirements accepted                | Written Board approval (D26)  | Board                          | Not received                     |
| 2   | Owners and sign-off people named                  | Names against each role (D16) | Board                          | Not received                     |
| 3   | Workflows and role matrix agreed                  | Signatures in section 7       | All owners                     | Drafts ready                     |
| 4   | Sample records reviewed                           | Section 4 complete            | Membership, Finance, Education | Not received                     |
| 5   | Infrastructure reviewed                           | Section 5 complete            | IT or website custodian        | Public facts only; access needed |
| 6   | Policies decided, or their features formally held | Sections 2 and 3              | Named approvers                | None decided                     |
| 7   | Release acceptance suite agreed                   | Section 6                     | All owners                     | Draft ready                      |

## 2. Business policy decisions

| ID  | Exactly what we need                                                                                                                     | Our recommendation                                                                                     | Approver                                     | Answer                                                                                                      |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | -------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| D01 | Approval of the January payment route, interim register, keepers and reference format                                                    | Approve the January pack                                                                               | Board                                        | Unconfirmed                                                                                                 |
| D02 | Each tier, who qualifies, its 2027 amount, and what happens when Global status is expired or unclear                                     | One signed fee table; hold unclear cases for review                                                    | Board                                        | Unconfirmed                                                                                                 |
| D03 | Term start and end, due date, grace period, when membership lapses, cost of late renewal, and every condition for activation             | Activate only on approval plus the required verified payment                                           | Board                                        | Unconfirmed                                                                                                 |
| D05 | Which profile fields are compulsory, and which the directory shows by default                                                            | Compulsory only where a process needs it; contact details and birthday hidden by default               | Membership Director, privacy lead            | Unconfirmed                                                                                                 |
| D06 | Chapter ID format; whether lapsed members and unpaid Global affiliates receive one                                                       | A plain sequence with no tier, year or personal detail inside it                                       | Membership Director, IT                      | Unconfirmed                                                                                                 |
| D07 | Whether part payment is allowed, any minimum, and its effect on activation; handling of overpayment; who approves exemptions and refunds | Finance requests and a different person approves                                                       | Board                                        | Unconfirmed                                                                                                 |
| D08 | Joint Finance Director and President approval, whether it applies at every amount, and named stand-ins                                   | Every amount at first; review after one renewal cycle                                                  | Board                                        | Unconfirmed                                                                                                 |
| D10 | Whether the Board approves memberships or only sees decisions, and whether a declined person may apply again                             | Membership Director decides; Board sees totals and the decision register                               | Board                                        | Product lead: the Director decides and the Board sees the result. Board's written confirmation not received |
| D11 | Minimum attendance, how it is measured, template, credit wording, and whether one, any or all named people approve                       | One named approver and one stand-in, neither being the submitter                                       | Board, Education Director                    | Unconfirmed                                                                                                 |
| D12 | Who approves events, what the public sees, whether non-members may register, and capacity limits                                         | Education drafts; a second person publishes                                                            | Board                                        | Unconfirmed                                                                                                 |
| D14 | Who approves and who may read minutes, and how long they are kept                                                                        | Secretary and Board only until decided otherwise                                                       | Board                                        | Unconfirmed                                                                                                 |
| D23 | Which member resources belong in Release 1B                                                                                              | A short protected list, or none                                                                        | Membership Director                          | Unconfirmed                                                                                                 |
| D24 | Reminder dates, wording and consent; fields in the unpaid-member export                                                                  | Email reminders about dues only; name, contact and status in the export                                | Membership Director, privacy lead            | Unconfirmed                                                                                                 |
| D25 | Acceptance of the portal's reconciliation report where the bank statement cannot show member and purpose                                 | Accept, after testing with a sample statement                                                          | Finance Director                             | Unconfirmed                                                                                                 |
| D27 | Whether the Finance Director may both propose and approve a match                                                                        | Name a second Finance person to prepare matches                                                        | President                                    | Unconfirmed                                                                                                 |
| D28 | Who may suspend, close or reopen a membership, on what grounds, and how it is appealed                                                   | Board decision with a written reason                                                                   | Board                                        | Unconfirmed                                                                                                 |
| D29 | Target times for applications, payment exceptions and certificates                                                                       | Record actual times for one cycle before setting targets                                               | Membership, Finance and Education Directors  | Unconfirmed                                                                                                 |
| D30 | Who may accept a difference between payments, payouts and the bank                                                                       | Finance explains it with evidence and the President accepts it, as built in the draft                  | Finance Director, President                  | Unconfirmed                                                                                                 |
| D31 | Legal name, address, registration or tax details, and wording on a receipt                                                               | Use the details on ICF Nigeria's registration papers. Until then receipts say only "ICF Nigeria"       | Finance Director                             | Unconfirmed                                                                                                 |
| D32 | Stand-ins for approving the January register, if a director is in it or added a sheet                                                    | Name a second person for each role before the register is final. Each must hold the role in the portal | Finance Director, Membership Director, Board | Unconfirmed                                                                                                 |

## 3. Ownership, technical and privacy decisions

| ID  | Exactly what we need                                                                                    | Our recommendation                                       | Approver                        | Answer                                                             |
| --- | ------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- | ------------------------------- | ------------------------------------------------------------------ |
| D04 | Which Master List is authoritative; Global report format and frequency                                  | One named keeper and one dated file                      | Membership Director             | Unconfirmed                                                        |
| D09 | Payment account owner, test access, supported channels, and settlement reports                          | Account held by ICF Nigeria with two authorised officers | Board                           | Unconfirmed                                                        |
| D13 | Zoom account owner, licence, meeting or webinar, and report access                                      | Begin with CSV reports                                   | Education Director              | Unconfirmed                                                        |
| D15 | The [role matrix](role-matrix.md), delegations, stand-ins and access authorisation                      | Ratify for the first release, review after three months  | Board                           | Unconfirmed                                                        |
| D16 | Names for each owner, a qualified IT reviewer and a Board delegate                                      | IT reviewer independent of the developer                 | Board                           | Unconfirmed                                                        |
| D17 | Hosting provider and region, portal address, DNS and website access                                     | Accounts in ICF Nigeria's name                           | Board, on IT advice             | Unconfirmed                                                        |
| D18 | Email provider, sending domain, Membership alert mailbox                                                | An address on ICF Nigeria's domain                       | Board, on IT advice             | Unconfirmed                                                        |
| D19 | Private file storage and malware scanning                                                               | Same region as the database where possible               | Board, on IT and privacy advice | Unconfirmed                                                        |
| D20 | Acceptable data loss and downtime, member numbers and busiest day, support hours, incident contacts     | Decide after the infrastructure review                   | Board                           | Unconfirmed                                                        |
| D21 | Named privacy lead, notice, purposes, how long each kind of record is kept, and hosting outside Nigeria | Appoint before any real sample is shared                 | Board                           | Unconfirmed                                                        |
| D22 | Logo, colours, fonts and permission for photographs                                                     | Supply official brand files                              | Board                           | Logo, colours and photographs reported approved; fonts unconfirmed |
| D26 | Written approval of the proposal and requirements                                                       | Approve scope now, policies as they are settled          | Board                           | Unconfirmed                                                        |

## 4. Sample records

Samples must be **anonymised by ICF Nigeria before they are sent**: replace names, emails, phone numbers, IDs and bank
references, and keep the layout, blanks and mistakes. Agree the transfer method with the privacy lead first.

| Sample                                   | Provider   | What it must show                                                       | State        |
| ---------------------------------------- | ---------- | ----------------------------------------------------------------------- | ------------ |
| Master List, about 20 rows               | Membership | All columns, blanks, a possible duplicate, a member without a Global ID | Not received |
| Global report, about 20 rows             | Membership | Valid and expired members, date of report                               | Not received |
| Join form                                | Membership | Every question asked today                                              | Not received |
| Payment history                          | Finance    | Full, part and company payments                                         | Not received |
| Bank statement and settlement report     | Finance    | Real column layout and narration length                                 | Not received |
| Zoom registration and attendance reports | Education  | One session with repeat and late joins                                  | Not received |
| Certificate                              | Education  | Current wording and layout                                              | Not received |

## 5. Infrastructure review

| Question                                                                    | Answer                                                                                  | Evidence                          |
| --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | --------------------------------- |
| What runs the public website, and who maintains it?                         | Partly known: WordPress with WooCommerce. Maintainer unknown                            | Public homepage, 24 December 2026 |
| Who controls hosting, the domain and DNS?                                   | Partly known: hosted by Hostinger, with DNS on its name servers. Account holder unknown | Public DNS and page headers       |
| Can a portal address be added, with secure certificates?                    | Unknown                                                                                 |                                   |
| Which service sends ICF Nigeria email, and can the domain be authenticated? | Partly known: Zoho Mail receives it. SPF exists; no DMARC record was found              | Public DNS                        |
| What backups exist today, and has one been restored?                        | Unknown                                                                                 |                                   |
| Who can reach the payment and Zoom accounts, and are any logins shared?     | Unknown                                                                                 |                                   |
| Is a staging location available?                                            | Unknown                                                                                 |                                   |
| Where may personal data be hosted?                                          | Unknown                                                                                 |                                   |

## 6. Release acceptance suite

The proposed suite is every `UAT-` test in [traceability.csv](traceability.csv) for that release, plus the
[end-to-end journeys](uat.md#end-to-end-journeys): UAT-E2E-01 to 08 for Release 1A, and 09 and 10 for Release 1B. A release needs
every test passed, no blocking defect, and the owners' signatures.

## 7. Signatures

Signing confirms the listed items, not the undecided policies. Keep signed copies outside this repository.

| Role                  | Confirms                                        | Name | Signature | Date |
| --------------------- | ----------------------------------------------- | ---- | --------- | ---- |
| Membership Director   | Workflows 1 and 2, statuses, member permissions |      |           |      |
| Finance Director      | Workflow 3, finance permissions                 |      |           |      |
| Education Director    | Workflow 4, event and certificate permissions   |      |           |      |
| Secretary             | Workflow 5, minutes and handover permissions    |      |           |      |
| President             | Workflows 3 and 5, access authorisation         |      |           |      |
| Qualified IT reviewer | Infrastructure review, technical decisions      |      |           |      |
| Privacy lead          | Sample handling, privacy decisions              |      |           |      |
| Board or delegate     | Scope, owners, acceptance suite and Gate 0      |      |           |      |

## 8. What may proceed before the gate

| May proceed, on synthetic data                                    | Must wait                                                                      |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Two-step verification setup, password reset screens, session list | Role granting and handover (D15)                                               |
| Neutral design components and accessibility                       | Brand, logo and photographs (D22)                                              |
| Job monitoring and failure handling                               | Choosing or paying for email, storage or hosting (D17 to D19)                  |
| File type checks and access tests with local storage              | Accepting real uploads (D19, D21)                                              |
| Table designs that hold any approved rule                         | Fee values, term dates, activation, lapse and refund behaviour (D02, D03, D07) |
| Mock payment tests                                                | Paystack connection (D09)                                                      |

These may start only with the product lead's approval of each step. They do not count as acceptance of Gate 0.
