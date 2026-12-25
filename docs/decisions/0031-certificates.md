# 31. Certificates

Status: built as a draft. Closed on staging and production until ICF Nigeria answers D11 and D22
Date: 25 December 2026
Type: policy and architecture
Answers: EDU-08, EDU-09, EDU-11 and the rest of EDU-07. D11, D22 and D33 stay open
Changes: in [decision 30](0030-who-qualifies.md), an approved list now issues certificates
Decided by: the product lead, by approving the P29 plan. The policy defaults below belong to ICF Nigeria

**Decision, designs:** the layout is fixed, with the approved logo. A design holds the title, the words before and after the name, who signs with which role, a picture of the signature if there is one, and whether minutes are printed. A second person approves it. It never changes; new words are a new version. A sample can be read before that. It is marked "Sample" and names an invented person.

**Decision, issuing:** Education chooses an approved design when it sends the list. Approving the list issues the certificates in the same step. A list without a design, such as one from before P29, issues none. The database compares every certificate with what was approved: person, event, design, minutes and credit.

**Decision, numbers:** the year and ten random characters, such as `2026-7K3QF-M2XWP`. A number does not say how many there are, and cannot be guessed.

**Decision, the PDF:** a background job makes one private file for each certificate. A repeat, a second worker or a stop halfway leaves one certificate, one file and one message. After three failures it stands in a list with "Try again". A letter that cannot be printed stops the certificate; it is never left out.

**Decision, delivery:** the email holds a link, never the PDF. A member signs in. Someone without an account uses their private link, which opens only their own certificate.

**Decision, corrections and withdrawals:** Education asks, with a reason. Someone else decides, who is not the person on the certificate. An approval ends the certificate. A correction makes a new one, with a new number, and each names the other. The owner sees the old one as "Replaced" or "Withdrawn" and can no longer open it. Education keeps every version.

**Decision, credit:** certificates say nothing about credit unless the Education Director enters all four: the type, the exact words, who authorised them and a proof. The approver sees these apart from the list. The words of a design may not mention credit. A second setting must allow this.

**Not built:** a public page to check a certificate. The proposal does not have it, and nobody approved it. It is question D33.

**Defaults that ICF Nigeria must confirm:**

| Question                                                           | Default                                                    |
| ------------------------------------------------------------------ | ---------------------------------------------------------- |
| Who approves designs, lists, corrections and withdrawals (D11)     | Membership Director. The President stands in with a reason |
| Is one approval enough (D11)                                       | Yes                                                        |
| Are minutes printed (D11)                                          | No                                                         |
| Words, who signs, and the signature (D11, D22)                     | No default. A signature needs that person's agreement      |
| Types of credit and their words (D11)                              | None                                                       |
| Can someone whose membership ended open earlier certificates (D11) | No. We suggest allowing it: they earned them               |

**Decision, package:** `pdfkit` 0.21.0 draws the PDF. The version is fixed, because the check for missing letters reads something inside it. It cannot read the packed font files of the website, so `assets/fonts` holds the same Inter files unpacked, with their licence.

**Decision, switch:** `CERTIFICATES_MODE` is `closed` by default, and needs `ELIGIBILITY_MODE`. `open` issues certificates and `with_credit` also allows credit. Staging and production refuse both.

**Why:** a certificate leaves the portal for good. So what it says is approved before it exists, and an error leaves a trail instead of a second paper that nobody can explain.

**Consequences:**

- A PDF that someone downloaded cannot be called back. Without D33, an outsider must ask ICF Nigeria whether it is still valid.
- An approved list still cannot be taken back as a whole. Each certificate is withdrawn by itself.
- **To go back to P28:** set `CERTIFICATES_MODE` to `closed`. Issued certificates stay and can still be opened. The older build also runs on the new tables, but cannot issue there.
