# Runbook: payment notices

For the Finance Director and the technical contact. Open **Finance**, then **Payment notices** or **Online payments**. Choose "Needs checking".

| What you see                                  | What it means                                          | What to do                                                                                                                               |
| --------------------------------------------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| "Waiting for the provider"                    | The provider has not given a final answer              | Wait. If it stays for hours, see whether the provider has an outage, then **Check again**                                                |
| "The provider did not confirm it"             | The notice said paid, but the provider says otherwise  | Look at the provider's own page, then **Check again**                                                                                    |
| "The invoice owes less than was paid"         | Perhaps paid twice, or a bank transfer settled it      | Tell the member not to pay again. Then follow the [corrections runbook](corrections.md)                                                  |
| "The invoice was cancelled"                   | The money arrived after the invoice was voided         | As above                                                                                                                                 |
| "Another amount or currency"                  | It does not match the invoice                          | Compare with the provider. It cannot be checked again. Then follow the [corrections runbook](corrections.md)                             |
| "Never started a payment with this reference" | A payment made outside the portal, or a shared account | Look for it at the provider. If many appear, tell the technical contact                                                                  |
| "A refund" or "A dispute"                     | The provider returned money or was asked to            | The balance has not changed. Act on it at the provider in time. Then ask for a correction: see the [corrections runbook](corrections.md) |

**Check again** only asks the provider. It needs a reason and is recorded in the audit history.

## For the technical contact

- **Many refused notices in the log** (`payment notice refused`): `wrong_signature` means another secret, or a forgery. `wrong_time` means the server
  clock is wrong, or an old notice was sent again. `no_signature` may mean the older header. The log never holds the secret or the notice.
- **The provider is down:** jobs try again for about six hours. After that the worker still looks every minute. Nothing needs to be entered by hand.
- **Changing the secret:** create a new one at the provider, change `PAYMENTS_WEBHOOK_SECRET`, restart the portal, then end the old one. While both exist
  the provider signs with both.
- **Switching off:** `PAYMENTS_MODE=disabled`. The address then answers 503, and the provider tries again later. Payments made in the meantime are recorded
  once it is on again: open ones when the worker asks, those over three days old with **Check again**.
