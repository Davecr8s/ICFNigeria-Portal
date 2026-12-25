# 20. Payment notices and posting

Status: accepted for invented data, with a practice provider only. The provider's account waits for D09, and corrections for D07
Date: 25 December 2026
Type: architecture and policy
Answers: FIN-05, FIN-06, part of MEM-04, MEM-11 and FIN-10. Builds on decisions 6, 9, 17, 18 and 19
Decided by: product lead on 25 December 2026, by approving the P18 plan. D07 and D09 still belong to ICF Nigeria

**Decision, who sent it:** a notice counts only with a valid `Paystack-Signature`. That header holds a time and one or more HMAC-SHA512
signatures over the time, a full stop and the body exactly as it arrived, made with a signing secret that starts with `whsec_`. The time may differ
from ours by 300 seconds at most. The older `X-Paystack-Signature` is refused: Paystack calls it deprecated, and it has no time, so an old
notice could be sent again. The practice provider signs in the same way. Every environment has its own secret, `PAYMENTS_WEBHOOK_SECRET`.

**Decision, what it proves:** only that we should ask. The server asks the provider, and only its answer, with the same reference, amount and
currency, confirms a payment. Of the notice we keep its kind, reference, key and result. We never keep or use its amounts, names or metadata.

**Decision, posting:** one function posts, for the notice, the member's page, the worker and Finance alike. It locks the invoice, then the attempt, and
writes the payment, its share of the invoice, a receipt number, the audit entry, the message and the job that looks at the membership in one
transaction. The database allows one payment for each attempt and each provider reference.

**Decision, what is held (draft until D07):**

| Case                                                                        | Result                                             |
| --------------------------------------------------------------------------- | -------------------------------------------------- |
| Another amount or currency                                                  | Held for good. Its way out is P19                  |
| The invoice was cancelled, or owes less than was paid                       | Held. No refund, credit or overpayment is assumed  |
| A signed notice about a reference that we never made                        | Held                                               |
| A notice says paid, but the provider says failed, or nothing for three days | Held. It closes by itself if a payment follows     |
| A refund, dispute or reversal                                               | Held until P19. The posted payment does not change |
| Any other kind of notice                                                    | Recorded, with nothing to do                       |

**Decision, checking again:** the Finance Director may ask the provider again, with a reason. Nobody can enter a payment or an answer by hand.

**Decision, receipts:** each posted payment gets a number such as `RCT-000001` now. The receipt document is P21. Neither says that the money has reached
ICF Nigeria's bank.

**Why:** notices arrive twice, late, out of order or not at all, and anyone can call a public address. If every path ends in the same locked step and
the provider always decides, none of that can add money or activate anyone.

**Consequences:**

- Losing every notice does not lose a payment, because the worker still asks about open attempts. It is only slower.
- Numbers can have gaps, because a number that was drawn in a failed transaction is not used again.
- Refund and dispute notices stay on Finance's list until P19 exists.
- When the Paystack adapter is built, check on a real test account: that this header is sent, the names of the events and where they keep the
  reference, whether the answer says "test" or "live" (it must fit the environment), and the time of payment. The rules above come from search
  summaries of Paystack's own pages, because its site refuses automated reading.
- To go back to P17: set `PAYMENTS_MODE=disabled` and redeploy the previous build. Posted payments stay and are still counted. The new columns can stay.

**Sources, read on 25 December 2026:** [webhooks](https://paystack.com/docs/v2/developer-tools/integration/webhooks),
[signing secrets](https://support.paystack.com/en/articles/11633026), [verifying payments](https://paystack.com/docs/payments/verify-payments/) and the
[published specification](https://github.com/PaystackOSS/openapi).
