# Runbook: web address and certificate

For the person who holds the domain, and technical support. **DRAFT. Nothing here was done.** The address, the host and the holder of the domain are not decided (D17).

## Before anything changes

1. ICF Nigeria decides the address in writing. We propose a name under its own domain for the portal and another for staging. They are proposals, not addresses that exist.
2. Find out who can change the domain's records, and make sure that two people of ICF Nigeria can.
3. Write down every present record. **The website and the email of the domain must keep working:** only add records, and change none that exists.
4. The person named for D17 approves the exact records below. The developer never changes them.

## Records to add

| Record           | Name                            | Value                                        | When               |
| ---------------- | ------------------------------- | -------------------------------------------- | ------------------ |
| `A`, `AAAA`      | The staging name                | Address of the staging server                | After D17          |
| `A`, `AAAA`      | The portal's name               | Address of the production server             | After the go/no-go |
| `CAA`            | The two names                   | The certificate authority that the host uses | With the first     |
| SPF, DKIM, DMARC | What the email service asks for | Given by that service (D18)                  | After D18          |

Use a short lifetime (300 seconds) for the first days, so that a mistake is corrected quickly.

## Certificate

- The server in front of the portal gets it and renews it by itself. TLS 1.2 and 1.3 only.
- Port 80 only sends visitors to `https://`. The portal answers with HSTS, so browsers remember this. **Do not ask browsers to preload the domain:** that would bind the public website too.
- The portal's own port must not be reachable from the internet. `TRUSTED_PROXIES` names the server in front.
- The connection to a database on another computer needs a certificate too (`sslmode=verify-full`).
- The monitor warns 21 days before the certificate ends. Renewal normally happens 30 days before, so a warning means that renewal has failed: read the log of the server in front, then renew by hand.

## Check afterwards

1. `https://<name>/api/health` answers `ok`, from outside ICF Nigeria's network.
2. `http://<name>` goes to `https://`.
3. The public website opens, and an email to and from the domain arrives.
4. Staging asks search engines to stay away and holds invented data only.

## To go back

Remove the record that was added. The website and the email were not touched. Links from the website to the portal are added last, so that they never lead nowhere.
