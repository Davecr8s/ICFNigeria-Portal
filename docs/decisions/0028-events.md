# 28. Events

Status: built as a draft. Closed on staging and production until ICF Nigeria confirms D12 in writing and approves a privacy notice
Date: 25 December 2026
Type: policy and architecture
Answers: part of D12, EDU-01, EDU-02, EDU-03
Decided by: the Board, as reported by the product lead on 25 December 2026, for the approver, the public view, places for people without a membership, and limited places. The product lead for the stand-ins and the rest of the P26 plan. No signed record has been received

**Decision, who approves:** Education prepares an event. The Membership Director approves or returns it, approves later changes, and cancels it. Nobody decides about an event they helped to prepare.

**Decision, stand-ins:** while the Membership Director is away, the Finance Director, the Education Director or the super admin may decide. They say why, the record keeps it, and the Membership Director is told. The super admin
gets this one power, not access to everything. The President and Secretary still have to agree to it, because it changes the role matrix.

**Decision, what an approval covers:** the exact text, times, places, audience and picture with its description. Later, the times, host, description, places and picture can change, and each change waits hidden for a new approval.
For another title or audience, cancel the event and make a new one.

**Decision, people without a membership:** an approved event may be open to them. They give a name and an email address, and have a place only once they use the emailed link. They get no Chapter record, account or member access. The same link later shows
how to join, and cancels the place.

**Decision, places:** every event needs a number of places. The last one goes to one person, whoever asks at the same moment.

**Our defaults until ICF Nigeria answers:** no waiting list, so a cancelled place opens again; first come, first served, for members and others alike; nothing is deleted automatically.

**Decision, time:** stored in UTC, typed and shown in Lagos time with its name. A reader elsewhere also sees their own time.

**Decision, joining details:** a separate table, only for people with a place and Education. Emails say that something changed and lead to a private page. They do not name the event. A link or key of the host is refused, and there is no field for Zoom
account details. These details need no approval, because the public never sees them.

**Decision, learning credit:** there is no field for it. An event that mentions CCE or credit cannot be sent for approval. The list of attendance rules is empty until D11.

**Decision, switch:** `EVENTS_MODE` is closed by default. While closed, Education can prepare and the Membership Director can decide, but nobody else sees an event. The home page says "Not open yet".

**Why:** a mistake in a public event reaches many people at once, and a leaked joining link cannot be called back. So a second person reads each version, and as few people as possible hold the link.

**Consequences:**

- The word check catches common phrases, not every way to promise credit. The approver must still read the text.
- A person with a place can pass the link on. P27 can give each person their own.
- An event holds at most 1,000 places, because everyone with a place gets a message about a change.
- Details of people without a membership stay until D12 and D21 say how long. This must be settled before events open.
- **To go back to P25:** set `EVENTS_MODE=closed`. The older build also works on the new tables, but cannot send a message to a guest.
