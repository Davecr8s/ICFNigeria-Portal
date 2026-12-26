# Runbook: failed background jobs

For the super admin (IT). Open **Background jobs** in the staff menu. It shows counts and references, never people or contents.

| What you see                                               | What it means                                       | What to do                                                                                      |
| ---------------------------------------------------------- | --------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| "Jobs are not being picked up"                             | The worker has stopped                              | Restart the worker. Waiting jobs start by themselves                                            |
| "Waiting for an email service"                             | No email service is connected (D18)                 | Nothing is lost. Messages go out once one is connected                                          |
| "Trying again later"                                       | An attempt failed and another is planned            | Wait. Look at the service if the number keeps growing                                           |
| "Did not accept it"                                        | The email service refused 13 attempts               | Check the service and its limits, then choose **Try again**                                     |
| "Service is not connected"                                 | Storage or scanning settings are missing            | Fix the settings, restart the worker, then **Try again**                                        |
| "Stored file could not be found"                           | The file is missing from storage                    | Do not try again until storage is checked. Ask the person to add a new                          |
| "Not the one that was added"                               | The file changed while it waited                    | Treat it as a security incident. Do not try again                                               |
| "Payment provider did not answer" or "has not decided yet" | A payment notice waited about six hours             | Nothing is lost: the worker keeps asking. See the [payment notices runbook](payment-notices.md) |
| "Email from the previous version"                          | An old email used up its attempts during an upgrade | Ask the person to request a new one                                                             |

**Try again** needs a reason and is recorded in the audit history. It cannot send a message that was already sent.

- An attempt is repeated up to 12 times over about six hours. Failed jobs then wait 90 days.
- Reset and confirmation emails older than 24 hours are dropped, because they would only confuse. The person asks again.
- After a long outage the worker finds forgotten work within three minutes of starting.
- The monitor sends an alert when work has failed or waits too long. No server runs it yet and nobody is named to receive it (OPS-04, D20). Until then, look at the page daily.
