# Release notes

**Not released.** Both releases are a [No-go](release-decision.md) and are held. These notes describe what would be offered, so that the owners can judge it. No version number is given before a release is approved. The build is the last commit of this project: see the [change log](../CHANGELOG.md).

Everything below was tried with invented people on one computer. "Closed" means that a server refuses the feature until ICF Nigeria has decided its rules.

## Release 1A: membership and finance

**What people would notice**

| Who                  | What they can do                                                                                                                                                  |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Applicant            | Apply with documents, answer questions, see the decision, pay an invoice                                                                                          |
| Member               | Keep one Chapter ID, renew, see balance and receipts, change their own details, find other members, ask about their data                                          |
| Membership           | Review applications in one list, check Global reports, join double records with two people, follow up unpaid members                                              |
| Finance              | Issue invoices from approved fees, see who a payment is for, match unknown transfers with the President, correct payments, compare payouts and the bank, download |
| President, Secretary | Give and remove access together. A removed person is signed out at once                                                                                           |
| Board                | See totals, without names                                                                                                                                         |

**What an engineer has to do:** 28 database changes in order, one portal, one background worker, a nightly backup and a monitor. See [staging from nothing](handover/staging.md) and [environments](environments.md).

## Release 1B: education and governance

| Who                | What they can do                                                                                 |
| ------------------ | ------------------------------------------------------------------------------------------------ |
| Member, guest      | See events, take a place, open their own certificate                                             |
| Education          | Prepare events, add an attendance file, settle unclear cases, prepare certificates, read reports |
| Approvers          | Approve events and lists of people who qualify. Nobody approves their own work                   |
| Secretary          | Keep minutes and decisions, with every version. The Board reads only what was opened to it       |
| Officers           | Hand over an office. The old session ends, open cases move, and the history stays                |
| Members, by notice | Get a notice inside the portal after a second person approved it, and open member resources      |

Release 1B needs a live and accepted Release 1A.

## What does not work, or is not proven

1. **No service is connected:** hosting, Paystack, email, file storage, virus scanning and Zoom. Each was tried with a stand-in only.
2. **Nobody can sign in on a server** before an email service is connected (D18).
3. **A new person cannot become active** before the format of the Chapter ID is decided (D06).
4. **Members who lose both their phone and their backup codes stay locked out** (DEF-39-01). They are told to contact Membership, who cannot reset it.
5. Two small faults in the look of pages: DEF-39-03 and DEF-35-15.
6. No real file of the bank, Paystack, Zoom, ICF Global or the Master List was ever read.
7. No independent person has reviewed security, privacy or use with a screen reader.

All of them, with who can end each: [known limits](handover/known-limits.md).

## Defaults that ICF Nigeria has not approved

Fees, dates, part payments, refunds, reminders, who approves what, the attendance that a certificate needs, its words, who reads minutes, and how long records are kept. Each has a place in the portal and a question on the [Gate 0 sheet](gate-0.md). Until it is answered, that feature stays closed on a server.

## Going back

A build can be replaced by the one before it, on the same database: practised on the computer with the build before this one. After real people have used the portal, a restore of an old backup would lose what they did. See [when to go back](runbooks/cutover.md#when-to-go-back).
