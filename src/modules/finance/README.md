# Finance

Fee schedules, invoices, payments, allocations, receipts, bank matching and settlement. Fees, invoices, online payments with a
practice provider, instalments, corrections and bank transfers exist. Receipts, payout reports, differences and reports exist too. **Nothing here can send money.**

- `fees.ts` prepares and approves fee schedules. `fee-rules.ts` holds the rules without a database.
- `eligibility.ts` reads the evidence, and `invoices.ts` works out, issues and voids invoices.
- `cycles.ts` holds the renewal dates, `renewals.ts` lets a member confirm dues and Finance issue for a group, and `exemptions.ts` excuses a balance.
- `payment-gateway.ts` is the contract for a provider, with the practice one. `payments.ts` starts attempts and asks the provider about them.
- `notice-signature.ts` checks who sent a payment notice, `notices.ts` takes notices in and follows them up, and `posting.ts` is the only
  way an online payment reaches an invoice.
- `instalments.ts` holds agreed parts, `corrections.ts` refunds, chargebacks and reversals, and `exceptions.ts` everything that needs a person.
  `approvals.ts` is the approval step that they share. `ledger.ts` reads the history of a person and of a payment.
- `statements.ts` reads bank statements, `transfers.ts` lists incoming lines, evidence and who works on them, and `matches.ts` holds proposals and
  both approvals. It is the only way a bank transfer reaches an invoice. `bank-lines.ts` says where a line stands.
- `receipts.ts` shows receipts. `payouts.ts` reads payout reports and agrees them with a bank line, `differences.ts` finds what does not agree and
  holds the explanations, and `reports.ts` holds the payment list, the bank totals and its exports and totals. None of them records a payment.
- Activation, renewing and lapsing are in the identity module, because they change the Chapter status.

**Playbook steps:** P15–P22

Other code imports this module only through `index.ts`.
