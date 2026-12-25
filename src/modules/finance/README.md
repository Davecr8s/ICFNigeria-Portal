# Finance

Fee schedules, invoices, payments, allocations, receipts, bank matching and settlement. Fees and invoices exist.
Of payments, only the gateway contract and a mock exist so far.

- `fees.ts` prepares and approves fee schedules. `fee-rules.ts` holds the rules without a database.
- `eligibility.ts` reads the evidence, and `invoices.ts` works out, issues and voids invoices.
- `cycles.ts` holds the renewal dates, `renewals.ts` lets a member confirm dues and Finance issue for a group, and `exemptions.ts` excuses a balance.
- Activation, renewing and lapsing are in the identity module, because they change the Chapter status.

**Playbook steps:** P15–P21

Other code imports this module only through `index.ts`.
