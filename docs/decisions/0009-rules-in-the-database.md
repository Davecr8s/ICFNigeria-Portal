# 9. Rules held in the database

Status: accepted
Date: 24 December 2026
Type: architecture
Answers: MEM-05, MEM-06, MEM-09, FIN-02, FIN-06, FIN-08, FIN-09, EDU-08, SEC-03. No ICF Nigeria decision
Decided by: product lead, with the P07 plan

**Decision:** PostgreSQL itself refuses duplicates, changed history, unapproved money and self-approval, using keys, checks and
triggers (migrations `0002` and `0003`). Undecided rules are left empty rather than guessed. Where a rule is open, the
stricter reading applies.

**Why:** screens, jobs, imports and support scripts all reach the same data. One mistake in any of them must not post money twice
or rewrite a record.

**Consequences:**

- Application code still checks permission and ownership, writes the audit event and gives clear messages. The database does not
  check which role may approve what, beyond confirming that the person holds the role they act in.
- The requester can never approve (D27). If ICF Nigeria lets the Finance Director do both, a small migration is needed.
- A gateway payment stays on the invoice it was started for, and an exemption or refund always needs approval (D07). Chargebacks
  need it too, though the bank may already have taken the money. Confirm this with Finance before P19.
- Fees other than "other" must come from an approved schedule. Importing old invoices (P23) may need its own approved route.
- A mistaken record is ended, voided or replaced. Erasing a person's data on request (D21) needs its own reviewed procedure.
- `btree_gist`, a standard PostgreSQL extension, stops terms from overlapping. The database owner must be allowed to add it, so
  check this with the chosen host (D17).

## Moving forward and back

1. `0002` and `0003` only add. The previous version ran against the new tables without change.
2. To go back, redeploy the previous build and leave the tables in place.
3. A migration that fails is undone as a whole. Correct it and run it again.
4. A fault found later is fixed by a new migration. An applied one is never edited.
5. To change a column: add the new one, write to both, copy old rows, switch reading, and remove the old one in a later release.
   Copying into a protected table needs a migration that lifts its trigger and restores it in the same transaction.
6. Before any staging or production run: take a backup, and rehearse the migration on a restored copy.
