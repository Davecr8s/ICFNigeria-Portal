# 11. Private files, background jobs and messages

Status: accepted for the design. Providers wait for D18 and D19, retention periods for D21
Date: 24 December 2026
Type: architecture
Answers: SEC-07, OPS-05. Builds on decisions 4 and 6
Decided by: product lead, with the P09 plan

**Decision, files:**

- Six kinds of private file exist: credential, headshot, minutes, financial evidence, receipt and certificate. Anything else is refused.
- PDF, JPG and PNG only, up to 10 MB, or 5 MB for a headshot. The contents must match the name.
- A new file goes into quarantine. The worker scans and inspects it, then releases it or erases it. A refused file leaves only a record.
- Headshots are drawn again as new pictures, which removes hidden details such as the place they were taken.
- A file opens only through the record that uses it. One list in `src/platform/files/access.ts` says who may open what.
- A download link lasts two minutes and works only in that person's own session. Permission is checked again when it is used. Expired,
  copied, forbidden and missing all give the same answer.
- Nothing is deleted on a schedule. Each kind has a place for its period, and all stay undecided until the privacy lead signs off (D21).

**Decision, jobs and messages:**

- A job carries one internal reference and nothing else. Names, addresses and words are looked up when it runs.
- One-time links are made at the moment of sending and are never stored with the message.
- Each message has one permanent key, used on every attempt. A failed job is tried 12 more times over about six hours, then waits on
  the Background jobs page for the super admin. Trying again needs a reason and is recorded.
- Subjects are neutral, there are no attachments, and details are shown only after signing in.
- Optional messages, such as news, need the person's recorded agreement and a separate sending stream. None exist yet.

**Decision, safety on real servers:** staging and production refuse the local stand-ins. Without a real storage and scanning service,
uploads are refused. Without an email service, messages wait and are shown as waiting.

**Why:** these files hold identity, money and private minutes. A leaked link, a hidden script or a second copy of a message must not be
possible by accident.

**Consequences:**

- **The local scanner recognises only the standard test virus.** It proves the steps, not that a file is safe. Real uploads stay
  closed until D19.
- Our own PDF check finds plain signs of scripts and attachments. It cannot see inside compressed parts, so D19 needs a real scanner.
- If the worker stops just after the provider accepts an email, only the provider can prevent a second copy. **The provider chosen in
  D18 must accept a unique key for each message.** An attempt may carry a new link, so "key already used" must count as sent.
- Staff access to files follows the draft role matrix (D15).
- Each feature that uses files must add its link to the access list, with a test for every role.
- To go back, redeploy the previous build and leave the new tables. Messages queued by this version wait up to 14 days for it to return.
