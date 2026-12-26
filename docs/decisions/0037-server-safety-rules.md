# 37. Safety rules for a server

Status: accepted for the technical rules. Nothing about privacy is decided
Date: 26 December 2026
Type: architecture
Answers: the part of SEC-04 and SEC-06 that the portal can enforce. Prepares SEC-08, SEC-09 and D21, does not answer them
Decided by: the product lead, with the P34 plan. An independent reviewer has not looked at it (D16)

**Decision, the portal refuses to start when:**

- it runs on a server and `TRUSTED_PROXIES` does not name the host's own servers. Everything, such as `0.0.0.0/0`, is refused;
- it runs on a server and the database is elsewhere, without `sslmode=verify-full`;
- its database login owns tables, can create them, or can change the history. This holds in every environment.

**Why:** the first two were sentences in a document before, and a forgotten sentence protects nobody. The third protects the rules that live in the database (decision 9).

**Decision, network addresses:** read from the end of `X-Forwarded-For`, past the servers we trust. The sign-in library and our own limits use the same function. Visitors whose address cannot be told share one limit.

**Decision, links to choose a password:** only a fingerprint is stored, with a beginning of its own. The sign-in library also looks for the plain text that somebody sends. With the same beginning, a fingerprint read from the database would have worked as a link.
A link that was made before this change still works until it ends, and is cancelled in the same way.

**Decision, the server's console:** addresses, long numbers, links and logins are taken out of all text, and words inside objects are not written. A fault is found by its kind, code, place and reference.

**Decision, privacy:** [privacy.md](../privacy.md) is a draft for the privacy lead. No period for deletion is switched on, and no basis is chosen.

**Consequences:** the host must give a database certificate that can be checked, and the address ranges of its servers. A wrong setting stops the portal instead of weakening it. The host's log must still leave out query strings.

**Changed by:** nothing yet.
