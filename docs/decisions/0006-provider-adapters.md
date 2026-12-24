# 6. Outside services behind adapters

Status: adapter approach accepted; **providers undecided**
Date: 24 December 2026
Type: architecture
Answers: D09, D13, D18 and D19 remain open
Decided by: product lead for the approach; Board for each provider

**Decision:** payments, email, private files and attendance each sit behind a small interface owned by the portal. Deployed
environments refuse the local versions, and an unconfigured service fails rather than pretending to work.

**Requirements for any provider:** account in ICF Nigeria's name, two-step verification, separate test and live credentials,
an agreed data location, and an export route.

**Notes for later steps:**

- **Email:** send portal messages from a subdomain so that Zoho mail on the main domain is not disturbed. Set up SPF, DKIM
  and DMARC.
- **Files:** prefer storage that follows the widely supported S3 interface, private by default, with scanning before release.
- **Payments:** Paystack now offers restricted API keys and a separate webhook signing secret with a new, timestamped
  `Paystack-Signature` header. Older examples may be out of date. Confirm key prefixes, algorithm, time limit and retries from
  the current developer documentation in step P17. Until then the app accepts only `sk_test_` keys outside production and
  `sk_live_` keys in production, and refuses any other type.

**Consequences:** a provider can be replaced without changing business rules.
