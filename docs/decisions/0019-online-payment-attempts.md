# 19. Starting an online payment

Status: accepted for invented data, with a practice provider only. The provider and its account wait for D09, part payment for D07
Date: 25 December 2026
Type: architecture and policy
Answers: FIN-04, part of FIN-05, and SEC-06. Builds on decisions 6, 9, 17 and 18
Decided by: product lead on 25 December 2026, by approving the P17 plan. D07 and D09 still belong to ICF Nigeria

**Decision, the provider:** the portal talks to any payment provider through one small interface: start a checkout, and ask about a reference. Only a
practice provider exists. The Paystack adapter is built once ICF Nigeria confirms who owns the account, test access and the channels (D09). Live
payment is switched off in the code, whatever the settings say.

**Decision, an attempt:** the server creates it for one issued invoice and fixes its purpose, beneficiary, payer, exact amount, currency and unique
reference. The database refuses to change them. The browser sends only the invoice and who pays. The provider receives the amount, the reference, the
payer's email and the address to return to, and nothing else.

**Decision, who and how much (draft until D07):** only the member may start a payment, for their own invoice, and may name another person or a
company as payer. It is always for the whole balance. The portal has no public payment link.

**Decision, confirming:** the return to the portal is only a hint and shows "Verifying payment". The server asks the provider, from the page and from the
worker. Only "succeeded" with the same reference, amount and currency confirms an attempt. Another amount or currency is held for Finance. Any status
the portal does not know means "wait". Nobody can confirm an attempt by hand.

**Decision, time and retries:**

- An invoice has one open attempt. Pressing twice returns the same one.
- A checkout stays open for 30 minutes and expires only after a last check. If the provider is silent it stays open, because it may have been paid.
- A failed or expired attempt is checked every hour for three more days. If it turns out to be paid, Finance sees it as late.
- While a confirmed or held attempt is not settled, the invoice cannot be paid online again or voided, an exemption cannot be approved, reminders stop
  and the member does not lapse.

**A confirmed attempt changes no balance and no membership.** P18 posts the payment.

**Why:** money must never be taken twice because of a double click, a slow provider or a closed browser, and never be credited because a web address says
so. Keeping the attempt apart from the payment lets each rule be checked by the database.

**Consequences:**

- Someone who picked the wrong payer must let the attempt fail or run out before starting again.
- A held attempt has no way out until P19 and P20 are built.
- The portal cannot close a checkout at the provider. A person who keeps an old page open could pay twice. Finance sees it, and a refund is P19.
- When the Paystack adapter is built: confirm its documentation again, limit the channels to those approved, decide whether a restricted key is
  accepted, map every status, and run the same contract tests. Paystack's published specification of 17 December 2026 asks for amounts in the
  smallest unit, allows letters, digits and `-`, `.`, `=` in a reference, and refuses a reference used before.
- To go back to P16, set `PAYMENTS_MODE=disabled` and redeploy the previous build. The new columns can stay.
