# Finance

Fee schedules, invoices, payments, allocations, receipts, bank matching and settlement. Fees and invoices exist.
Of payments, only the gateway contract and a mock exist so far.

- `fees.ts` prepares and approves fee schedules. `fee-rules.ts` holds the rules without a database.
- `eligibility.ts` reads the evidence, and `invoices.ts` works out, issues and voids invoices.
- Activation is in the identity module, because it changes the Chapter status.

**Playbook steps:** P15, P17–P21

Other code imports this module only through `index.ts`.
