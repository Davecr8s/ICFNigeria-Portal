# Privacy: draft for the privacy lead

Status: **draft, nothing here is decided** (D21). A Word version for ICF Nigeria is in `docs/privacy-pack`, outside Git. Change both together.

## How to use this pack

This pack is for the person ICF Nigeria appoints as privacy lead (decision D21). It lists the personal data the portal is built to hold, proposes how requests and deletion could work, and lists what only ICF Nigeria can decide.

- It is a draft by the developer. It is not legal advice and not a certificate of compliance. Have a qualified adviser confirm it.
- Words in the column "To decide" are open questions. Nothing was chosen for you, and the portal deletes nothing on a schedule.
- The portal holds invented people only. No real record may be entered until the questions marked "Before real data" are answered in writing.
- Write no member's details into this document.

## What the law asks, in short

Taken from the Nigeria Data Protection Act 2023 ("the Act", Official Gazette No. 119, 1 July 2023) and the General Application and Implementation Directive 2025 ("GAID") of the Nigeria Data Protection Commission ("the Commission"). Read the full text before relying on a line here. Check also whether the Commission has changed or added to the directive since.

| Subject           | What it says                                                                                                                                                                                                                                                                                                                                                           | Where                                           |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| Lawful basis      | Each use needs one: consent, a contract with the person, a legal duty, a vital interest, a public task, or a legitimate interest that does not override the person's rights                                                                                                                                                                                            | Act s. 25                                       |
| Notice            | Before collecting data, tell people who you are, the basis and purpose, who receives it, their rights, how long it is kept, and that they may complain to the Commission                                                                                                                                                                                               | Act s. 27                                       |
| Keeping           | No longer than needed. Where no law sets a time, not later than six calendar months after the purpose has ended, except to defend a legal claim or for due diligence                                                                                                                                                                                                   | Act s. 24(1)(d); GAID art. 49(3) and (4)        |
| Impact assessment | Needed before processing that is likely to be a high risk. The directive also makes it compulsory in listed cases. They include software for communicating with people, highly personal data, e-commerce and sending data abroad. It is filed with the Commission before processing starts, and signed by a data protection officer whom the Commission has accredited | Act s. 28; GAID art. 28(3), (9) and (12)        |
| Registration      | An organisation "of major importance" registers with the Commission and appoints a data protection officer. Handling the data of more than 200 people in six months, or working in education, is on the list. Some bodies are exempt, such as community-based associations                                                                                             | Act s. 32 and 44; GAID art. 8 and 9, schedule 7 |
| Suppliers         | A written agreement with each supplier that handles data for you, and proof that it meets the Act                                                                                                                                                                                                                                                                      | Act s. 29; GAID art. 34                         |
| Data sent abroad  | Allowed only with adequate protection or one of the listed conditions, and the reason must be recorded                                                                                                                                                                                                                                                                 | Act s. 41 to 43; GAID art. 45                   |
| Rights            | People can ask for confirmation, a copy, correction, deletion or a limit "without constraint or unreasonable delay", and can object or withdraw consent. We found no fixed number of days for answering these requests                                                                                                                                                 | Act s. 34 to 38; GAID art. 36 to 38 and 49(2)   |
| A breach          | Tell the Commission within 72 hours of learning of a breach that is likely to put people at risk. Tell the people themselves immediately if the risk is high. Keep a record of every breach                                                                                                                                                                            | Act s. 40; GAID art. 33                         |

## Personal data in the portal

"Possible basis" is a starting point for the privacy lead, not a finding. Every group also needs a purpose in the privacy notice.

| Kind of data                       | What it holds                                                                                                                                             | Who can see it                                                                              | Possible basis                                  | How long: to decide                                                                                                                                                                     |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Account and sign-in                | Name, email, password fingerprint, two-step secret (encrypted), sessions with network address and browser                                                 | The person. Name and email also for Membership and the officers who give access             | Contract                                        | After the account closes. Sessions themselves end within 8 hours                                                                                                                        |
| Application                        | Answers, credentials claimed, uploaded documents, declarations, review notes                                                                              | The applicant and Membership                                                                | Steps before a contract                         | For an approved, a declined and an unfinished application. For the uploaded documents. If a contract did not follow, GAID art. 21(2) says six months unless there is a justified reason |
| Member record                      | Name, contact, Chapter ID, Global ID and validity, credentials, status and its history                                                                    | The member and Membership. Finance sees what it needs                                       | Contract                                        | After membership ends. Whether a short record is kept for good                                                                                                                          |
| Profile and directory              | Phone, place, birthday, photo, biography, niche, LinkedIn. Everyone starts hidden                                                                         | The member. Other current members only what the member shows. Nobody else sees the birthday | Consent for the directory                       | When membership ends or the member hides it. Whether a birthday is needed at all (D05)                                                                                                  |
| Dues and payments                  | Invoices, payments, receipts, refunds, bank lines with payer names. No card details                                                                       | The payer or member, and Finance. Two approvers for a bank transfer                         | Contract; legal duty for accounts               | The period that tax and company law require. Ask the accountant                                                                                                                         |
| Uploaded lists and earlier records | Old member lists, ICF Global reports, forms, payments and bank statements                                                                                 | The people who prepare and approve each file                                                | Legitimate interest                             | How soon each file is erased after the move                                                                                                                                             |
| Events, members and guests         | Name, email, registration, joining time, attendance, eligibility, certificate                                                                             | The person, Education. A certificate opens for its owner only                               | Contract; legitimate interest                   | Attendance details, and certificates. Guests who never confirm their place                                                                                                              |
| Minutes and decisions              | Names in minutes, attachments, a register of decisions                                                                                                    | Secretary, President, and the Board by rule. Never members                                  | Legitimate interest                             | See D14                                                                                                                                                                                 |
| Notices and messages               | Which message went to whom, and when it was opened                                                                                                        | The person. Staff see totals only                                                           | Contract; consent for anything optional         | With the account                                                                                                                                                                        |
| Privacy requests                   | What was asked and answered                                                                                                                               | The person and Membership                                                                   | Legal duty                                      | Long enough to prove the answer                                                                                                                                                         |
| Questions to support               | Name, email, subject and message from the Support page. The portal erases them once the email to support has gone                                         | Whoever reads the support mailbox                                                           | Legitimate interest, or steps before a contract | How long the mailbox keeps them. The portal keeps only the number, day and category                                                                                                     |
| Enquiries from the website         | Name, email, subject, message and, if given, telephone from the Contact page. The portal erases them once the email to the mailbox for enquiries has gone | Whoever reads that mailbox                                                                  | Legitimate interest, or steps before a contract | How long the mailbox keeps them. The portal keeps only the number, day and category                                                                                                     |
| Audit history                      | Who did what, to which record, when and why. It holds numbers, not names, but a reason that somebody typed may name a person                              | President and Secretary. Technical entries for IT                                           | Legal duty; legitimate interest                 | How long, and where the second copy is kept. The portal cannot change or delete it                                                                                                      |
| Server logs and backups            | Events by number. Backups hold everything above                                                                                                           | IT and the host                                                                             | Legitimate interest                             | How long backups are kept. Deleted data lives on in them until then                                                                                                                     |

The portal has no field for health, religion, ethnic origin or politics. An uploaded document, minutes or a free-text answer could still contain such "sensitive" data (Act s. 30 and 65).

Cookies: the portal sets only those needed to sign in. It has no analytics or advertising. The cart of the shop is kept in the visitor’s own browser and never sent to us. The Contact page of the website shows a Google map: Google gets the network address and browser of each visitor and may set cookies. The privacy lead decides whether visitors must agree first (D21). GAID art. 19 separates necessary cookies from all others. Confirm whether the notice must still mention them.

## Draft process: a person asks about their data

1. A person signs in, opens "Your privacy" and asks for a correction, a copy, deletion or a limit. Contact details, photo and directory choices they change themselves, at once.
2. Membership gets a message. The request is given to one person, never to the one who asked.
3. Somebody who writes by email or letter instead: Membership checks who they are without asking for more documents than needed, and keeps the same record of dates and answer.
4. The person who handles it finds the records with the table above. For a copy, use a common electronic format and leave out other people's details.
5. The privacy lead is asked first when deletion is refused, when accounts or a legal claim are involved, or when the request came with a complaint.
6. The Membership Director closes the request with a written answer: what was done, or why not, and that the person can complain to the Commission. The portal keeps every step and date.

## Draft process: how long data is kept

1. The privacy lead writes one period for each row of the table, with its reason.
2. The developer enters the periods for files and shows how many files each would remove, before anything is removed.
3. A second person approves the first deletion.
4. From then on the portal removes files past their period each day, and records that it did.
5. Records other than files need a separate approved change. The portal cannot delete business records today, by design. Making a person's record anonymous may fit better than deleting it, because accounts and audit must still add up.

## What the portal does not do yet

| Gap                                                                                                                    | What it needs                                                  |
| ---------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Guests of events have no account, so they cannot use "Your privacy"                                                    | A contact address in the notice, and somebody who answers it   |
| No separate choice for "I object" or "I withdraw consent". People can hide themselves in the directory, or use "limit" | The privacy lead to say if a separate choice is needed         |
| The privacy lead has no role in the portal and does not see requests                                                   | A decision whether they need one (D15, D21)                    |
| No date by which a request must be answered, and no reminder                                                           | The number of days that ICF Nigeria promises                   |
| A copy of somebody's data is put together by hand                                                                      | Accept for the first release, or approve an export             |
| No list of breaches in the portal                                                                                      | Keep one outside it. The Act requires a record of every breach |

## Checklist for each supplier

One column for each supplier. None is chosen. None may receive real data before every line has an answer.

| Question                                                          | Host and database (D17) | Email (D18) | Files and scanning (D19) | Payments (D09) | Events, such as Zoom (D13) |
| ----------------------------------------------------------------- | ----------------------- | ----------- | ------------------------ | -------------- | -------------------------- |
| Name and address of the company                                   |                         |             |                          |                |                            |
| Contract is in ICF Nigeria's name                                 |                         |             |                          |                |                            |
| Decides itself (controller) or acts for us (processor)            |                         |             |                          |                |                            |
| Country where data is stored, and from where staff can reach it   |                         |             |                          |                |                            |
| If abroad: which ground of s. 41 to 43, and where it is recorded  |                         |             |                          |                |                            |
| Written data processing agreement with the points of GAID art. 34 |                         |             |                          |                |                            |
| Registered with the Commission, or why not                        |                         |             |                          |                |                            |
| Its own suppliers are listed, and it tells us of new ones         |                         |             |                          |                |                            |
| Encrypts data when stored and when sent. Who holds the keys       |                         |             |                          |                |                            |
| Two-step sign-in and named accounts for its staff and ours        |                         |             |                          |                |                            |
| Backups: how often, where, how long, and tested                   |                         |             |                          |                |                            |
| Tells us of a breach without delay. Within how many hours         |                         |             |                          |                |                            |
| Helps with copies, corrections and deletion                       |                         |             |                          |                |                            |
| Returns and deletes everything at the end, with proof             |                         |             |                          |                |                            |
| Approved by the privacy lead: name and date                       |                         |             |                          |                |                            |

## Checklist: who decides, and who only processes

A controller decides why and how data is used. A processor handles it for somebody else (Act s. 65). The last column is what we expect. The privacy lead must confirm each line.

| Who                               | What they do                                                           | Expected, to confirm                                                                            |
| --------------------------------- | ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| ICF Nigeria                       | Decides about members, dues, events and minutes                        | Controller                                                                                      |
| ICF Global                        | Sends reports about credentials and membership, and receives questions | A controller of its own. Is an agreement needed, and on what ground does data cross the border? |
| Davecr8s Expressions Ltd          | Builds and may support the portal                                      | Processor once it can reach real data. Needs a written agreement first                          |
| Host, email, storage and scanning | Keep or carry data for the portal                                      | Processors                                                                                      |
| Payment provider and banks        | Take payments under their own rules                                    | Probably controllers of their own for payments. To confirm                                      |
| Zoom                              | Runs the meeting and reports who came                                  | To confirm from its terms                                                                       |
| WhatsApp groups                   | Run outside the portal, which never changes them                       | To decide who is responsible for them                                                           |

## Decisions for the privacy lead

An empty answer means the matter blocks what is named in the third column.

| No. | Question                                                                                                | Blocks                                                        | Answer, name and date |
| --- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | --------------------- |
| 1   | Who is the privacy lead, and who stands in?                                                             | Before real data                                              |                       |
| 2   | Must ICF Nigeria register with the Commission, and in which class? Does an exemption apply?             | Before real data                                              |                       |
| 3   | Is a data protection officer needed, and who?                                                           | Before real data                                              |                       |
| 4   | Is an impact assessment needed? Who writes it, which accredited officer signs it, and when is it filed? | Before real data. The directive says before processing starts |                       |
| 5   | Approved privacy notice, with its version and address                                                   | Applications, events                                          |                       |
| 6   | The basis and purpose for each row of the data table                                                    | Before real data                                              |                       |
| 7   | How long each row is kept                                                                               | Before real data. Until then nothing is deleted               |                       |
| 8   | Days to answer a request, and who answers guests                                                        | Applications, events                                          |                       |
| 9   | Each supplier approved, with its agreement and country                                                  | Use of that supplier                                          |                       |
| 10  | Ground for data that goes to or comes from another country, ICF Global included                         | Imports, hosting                                              |                       |
| 11  | Words for consent to the directory and to optional messages                                             | Directory. Optional messages stay off                         |                       |
| 12  | May lapsed and pending members get notices? (D24)                                                       | Notices                                                       |                       |
| 13  | Who tells the Commission and the people about a breach within 72 hours, also at a weekend?              | Before real data                                              |                       |
| 14  | How long earlier records are kept once they are moved                                                   | Migration                                                     |                       |
| 15  | Who may see the audit history, and how long is it kept?                                                 | Before real data                                              |                       |

## Sources

- Nigeria Data Protection Act 2023, Act No. 37, Official Gazette No. 119 of 1 July 2023: https://ncc.gov.ng/media/801/view
- General Application and Implementation Directive 2025, Nigeria Data Protection Commission: https://ndpc.gov.ng/wp-content/uploads/2025/07/NDP-ACT-GAID-2025-MARCH-20TH.pdf
- Both were read on 26 December 2026.
