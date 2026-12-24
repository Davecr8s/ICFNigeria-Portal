# 16. Member profile, directory and privacy requests

Status: accepted for invented data. The fields shown wait for D05, who handles privacy requests for D15 and D21
Date: 24 December 2026
Type: policy and architecture
Answers: MEM-13, MEM-15, the P14 part of MEM-18 and the request part of SEC-08. Builds on decisions 9, 11 and 15
Decided by: product lead on 24 December 2026, by approving the P14 plan. D02, D03, D05, D15, D21 and D28 still belong to ICF Nigeria

**Decision, the profile:**

- A member changes their photo, biography, niche, LinkedIn, phone, city, state or region, country, birthday and sharing choices alone, at once.
- A name joins the Global ID and credential: it needs a document and the Membership Director's approval. An approved name also changes the name
  on the account. The Chapter ID never changes.
- Tier and eligibility cannot be changed (D02). A member can report a mistake as a privacy request.
- Nothing is compulsory. Missing details are listed as optional tasks, and nothing is filled in for the member.
- A birthday is never shown to anyone but the member, staff included. There is no choice to share it.
- A suspended or closed member can read their profile and send privacy requests, but not edit.

**Decision, the directory (draft until D05):**

| Question                | Rule                                                                                                      |
| ----------------------- | --------------------------------------------------------------------------------------------------------- |
| Who can search          | A member who is Active with a term that covers today. No staff or Board role opens it                     |
| Who appears             | The same, and only after they chose it. Everyone starts hidden                                            |
| Always shown            | Name, photo, biography, niche, place, LinkedIn, credential verified by Membership and still valid         |
| Shown by choice         | The confirmed email they sign in with; the phone                                                          |
| Never shown             | Birthday, Chapter ID, Global ID, claims, status, term, tier, payments, documents, the original photo file |
| In a list of results    | No biography, LinkedIn, email or phone. Those need the person's own page                                  |
| How much one person can | 60 searches and 60 opened entries an hour. Reaching the limit is audited                                  |

`DIRECTORY_MODE` is closed by default. **Staging and production refuse to start with it open** until D05 is answered.

The rules are in one database query, read on every request. A hidden email or phone is emptied in the database, so the app never holds it.
Other members get only a small copy of a photo, from an address that checks both people each time. There is no export, bulk list or public
API, and pages tell search engines to stay away. The limits are technical defaults, not ICF Nigeria decisions.

**Decision, privacy requests:** anyone who can sign in may ask for a correction, a copy, deletion or a limit on use, with one open request of
each kind. Membership gives it to someone; only the Membership Director answers, after a recent password and code. Nobody handles their own.
The database refuses that too, and keeps every step. The portal changes, copies and deletes nothing by itself: retention waits for D21.

**Decision, photos:** replacing or removing a photo erases the old file, because the member asked for it. No other file is erased by this step.

**Why:** starting hidden cannot expose anyone by surprise, but it means the directory starts almost empty. Membership can ask members to
opt in. Keeping contact details out of lists makes copying slow.

**Consequences:**

- Limits slow copying down but cannot stop a member who writes down what they see. Members should be told this in the privacy notice.
- Opening one entry is not recorded; reaching the limit is.
- When the only Membership Director asks something, a second Director must answer it.
- An answer has no deadline and no attached file. The privacy lead must set both rules (D21).
- To go back to P13, redeploy the previous build and leave the new tables. P13 cannot show or decide a waiting name correction, so settle
  those first.
