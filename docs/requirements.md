# Requirements register (initial)

Taken from the 23 December 2026 technical proposal, which remains the scope authority. This is a first pass at theme
level. Playbook step P00 breaks it into testable requirements with acceptance scenarios for sign-off.

Status: **Foundation** means the technical base exists and is tested, not that the requirement is delivered.

| ID     | Requirement                                                             | Proposal | Release | Steps        | Status      |
| ------ | ----------------------------------------------------------------------- | -------- | ------- | ------------ | ----------- |
| MEM-01 | Online application, eligibility review and approval trail               | 4A       | 1A      | P10, P11     | Not started |
| MEM-02 | Permanent Chapter ID, optional verified Global ID, no automatic merging | 4, 8     | 1A      | P12, P13     | Not started |
| MEM-03 | Global report import with review of mismatches                          | 4B, 8    | 1A      | P12          | Not started |
| MEM-04 | Annual renewal and reminders that stop after payment                    | 4B       | 1A      | P16          | Not started |
| MEM-05 | Self-service profile with protected fields                              | 4C       | 1A      | P14          | Not started |
| MEM-06 | Member-only directory with contact privacy                              | 4C       | 1A      | P14          | Not started |
| FIN-01 | Dues calculated from approved, versioned fees; unchangeable invoices    | 5        | 1A      | P15          | Not started |
| FIN-02 | Payer and beneficiary recorded separately, with purpose                 | 5        | 1A      | P15, P17     | Not started |
| FIN-03 | Provider-verified payments posted exactly once                          | 5        | 1A      | P17, P18     | Not started |
| FIN-04 | Part payments, refunds and reversals as linked entries                  | 5        | 1A      | P19          | Not started |
| FIN-05 | Unmatched transfers with joint approval                                 | 5        | 1A      | P20          | Not started |
| FIN-06 | Receipts, settlement matching and exports                               | 5        | 1A      | P21          | Not started |
| EDU-01 | Event calendar and registration                                         | 6        | 1B      | P26          | Not started |
| EDU-02 | Zoom or CSV attendance matching and eligibility                         | 6        | 1B      | P27, P28     | Not started |
| EDU-03 | Approved certificates with traceable corrections                        | 6        | 1B      | P29          | Not started |
| GOV-01 | Read-only Board dashboards                                              | 7        | 1A, 1B  | P22, P33     | Not started |
| GOV-02 | Restricted minutes and decision register                                | 7        | 1B      | P31          | Not started |
| GOV-03 | Approved leadership handover and access removal                         | 7        | 1A, 1B  | P08, P32     | Not started |
| SEC-01 | Verified accounts, secure sessions, staff two-step verification         | 9        | 1A      | P08          | Foundation  |
| SEC-02 | Least-privilege access enforced on the server                           | 7, 9     | 1A      | P08          | Foundation  |
| SEC-03 | Protected audit history                                                 | 7, 9     | 1A      | P08          | Foundation  |
| SEC-04 | Private, scanned files                                                  | 9        | 1A      | P09          | Not started |
| MIG-01 | Rehearsed, reconciled and approved data migration                       | 8        | 1A      | P23, P38     | Not started |
| MIG-02 | Interim renewal register and later import                               | 10       | 1A      | P16, P24     | Not started |
| UX-01  | Accessible, responsive, low-bandwidth interface                         | 3, 9     | 1A      | P04–P06, P35 | Foundation  |
| OPS-01 | Separate development, staging and live environments                     | 9        | 1A      | P03, P37     | Foundation  |
| OPS-02 | Durable jobs and notifications                                          | 3, 9     | 1A      | P09          | Foundation  |
| OPS-03 | Backups, tested restore, monitoring and incident response               | 9        | 1A      | P37          | Not started |
