# Runbook: certificates

For the Education Director, the Education team and the Membership Director. **Draft until D11 and D22.** Rules behind it: [decision 31](../decisions/0031-certificates.md).

## What has to be approved, and by whom

| What                                             | Prepared by             | Approved by, by default                             |
| ------------------------------------------------ | ----------------------- | --------------------------------------------------- |
| Attendance rule                                  | Education               | Membership Director, or the President with a reason |
| Design: words, who signs, picture of a signature | Education               | The same                                            |
| List of people who qualify                       | Education               | The same. **The approval makes the certificates**   |
| Correction or withdrawal                         | Education               | The same, never the person on the certificate       |
| Words about credit                               | Education Director only | The same, shown apart from the list                 |

ICF Nigeria has not named the approver or the words (D11). Before the first real certificate it must also approve the design in writing, and whoever signs must agree in writing that the portal prints their signature.

## Credit

**The portal never awards CCE or any other credit, and never works it out.** A certificate names credit only if all four are there: the type, the exact words, who authorised them and when, and a proof. A second setting must allow it as well. If one is missing, the certificate says nothing.

## The approver checks

1. Is the event right, and has it ended?
2. Who is on the list by exception, and why?
3. Are there words about credit? Read the proof.
4. Open the sample. Are the name of the event and the signature right?
5. Am I on the list, or did I help to make it? Then somebody else decides.

## Afterwards

| What                                    | Do this                                                                                                      |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| It says that it could not be made       | Read the reason. After "Try again" fails too, ask IT. A letter that cannot be printed needs a correction     |
| A name is wrong                         | Ask for a correction. The new certificate has a new number, and each names the other                         |
| It should never have been given         | Ask for a withdrawal, with the reason                                                                        |
| Somebody outside asks if one is genuine | Search the number under "Certificates" and answer only "valid" or "not valid". There is no public page (D33) |
| Somebody without an account lost theirs | Their private link is in the message about it. A new address needs a check of who they are                   |

An approved list cannot be taken back as a whole. Each certificate is withdrawn by itself.

## For the technical contact

`CERTIFICATES_MODE` is `closed`, `open` or `with_credit`. The code refuses the last two on production, and on staging until files can be stored (D19). Closing it stops new ones. Certificates that exist can still be opened.
