# Runbook: verification of people

For the Membership Director and Membership support. **The rules are a draft until D02, D04, D06, D10 and D15.** Rules behind it: [decision 13](../decisions/0013-application-review.md) and [decision 15](../decisions/0015-identity-and-status.md).

## Evidence for an application

| The applicant says                | What must be there before an approval                                                     |
| --------------------------------- | ----------------------------------------------------------------------------------------- |
| "I have an ICF credential"        | A document that you accepted. You recorded a finding on every document                    |
| "I am a member of ICF Global"     | The same                                                                                  |
| "I am not a member of ICF Global" | Nothing more. A person can join without a Global ID, if the approved rules allow it (D02) |
| Nothing clear                     | Ask for more information                                                                  |

A finding is about the document only. It does not verify the credential or the ICF Global ID on the member record. That is a change of its own, below.

| Finding               | Use it when                                                                                          |
| --------------------- | ---------------------------------------------------------------------------------------------------- |
| Document accepted     | It names the person, what they claim, and a period that covers today. You can say how you checked it |
| Document unclear      | Something cannot be read, or the name differs. Ask the applicant                                     |
| Document not accepted | It shows something else, or has ended. Say why                                                       |

**Which source counts for ICF Global is not decided (D04).** Until then, write down where you looked and on which day.

## Is it the same person?

The portal shows records that share a name, email address, phone or ICF Global ID. **None of these proves it.**

1. Compare at least two facts that only that person would know or have, such as an old receipt number and the earlier address.
2. Ask the person, through the address that ICF Nigeria already had.
3. Two records of one person: a colleague asks to join them, the Director decides. The duplicate is closed, linked and kept. It cannot be undone.
4. Not sure? Leave both. Two records can be joined later. One record of two people cannot be taken apart.

## The ICF Global ID on a member record

1. Ask for the change with the document, the day it describes and until when it is valid.
2. The portal refuses an ID that another person has. Find out whose it is before anything else.
3. The Director decides. The old value ends and stays in the history. The Chapter ID never changes.

The Global status, the Chapter status and what somebody owes are three separate things. Changing one never changes another.

## After a report of ICF Global

Open "ICF Global mismatches" on the Membership page. For each person: is the report newer than what we have, and is it the same person? Then ask for the change. A person who is missing from the report is not "expired": the report may be incomplete.

## Chapter ID

New IDs wait for the format (D06). Until then nobody new can become active, also when they have paid. Do not promise an ID or a day.

## For the technical contact

`APPLICATIONS_MODE=closed` stops new applications. Those that were sent can still be reviewed. `INVITATIONS_MODE=closed` stops new invitations.
