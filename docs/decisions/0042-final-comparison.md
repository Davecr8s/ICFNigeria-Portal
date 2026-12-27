# 42. The final comparison and the decision

Status: accepted by the product lead with the P40 plan. ICF Nigeria has signed nothing
Date: 26 December 2026

## Context

P40 asks for a comparison of the portal with every section of the proposal and every requirement, and for a formal go or no-go. Work that passed the developer's tests is easily taken for finished work.

## Decision

- Every requirement has one of five results. "Built, not accepted" was added to the four that the playbook names, because work that passed only the developer's cases is neither delivered nor blocked.
- "Delivered and verified" is worked out, never typed: the owner accepted it in `traceability.csv`, every decision that it needs is confirmed, and every service that it needs was tested for real.
- A requirement is "Blocked" when a part of its own words cannot exist without ICF Nigeria, such as a server, an account, a name or an approval, also when the rest is built.
- "Deferred" needs a decision record. Nothing is deferred.
- The conditions of a release come from the checklists of 1A and 1B. The President, the Secretary and the ratified approvers of certificates were added to the people who sign.
- Without a signed Go of the Board, or the person it names in writing, both releases are held.
- Ideas for Release 2 are on a page of their own, and a test keeps them out of the requirements and the cases.

## Consequences

- `npm run readiness` refuses to write a paper that claims more than the records do.
- A signature is noted in `tests/release/gate.ts` or `gate-1b.ts` with its day and place. The signed paper stays outside the project.
- A Go still permits no deployment, no real record, no invitation and no payment.
