# Where the portal could run: a comparison for the Board

**For decision D17. Nothing was bought or reserved.** Read on 26 December 2026 from the providers' own pages. Prices are in US dollars, without tax, and change often. Check them again before paying.

**What the portal needs:** a program that is always on, a second one for background work, a PostgreSQL 17 database, private storage for files, and backups in another place. Staging needs the same, separately.

|                            | A. One rented server (Hostinger VPS)                               | B. Server and managed database (DigitalOcean)                                 | C. Fully managed (Render)                                                          |
| -------------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Who looks after the system | We, or somebody ICF Nigeria pays: updates, database, firewall      | We for the server. The provider for the database                              | The provider for nearly everything                                                 |
| Database backups           | Ours, every night. The provider adds a weekly copy of the server   | The provider's, back to any moment of the last 7 days, and ours               | The provider's, back to any moment of the last 3 or 7 days, and ours               |
| Records lost at worst      | One day                                                            | Minutes                                                                       | Minutes                                                                            |
| Published monthly price    | 2 processors, 8 GB: $8.99 for the first 24 months, then $14.99 [1] | Database with 2 GB: $30.45 [2]. Server: price not read, the page did not open | Portal and worker with 2 GB: $25 each. Database with 2 GB: $40. Team plan: $25 [3] |
| Staging as well            | A second small server                                              | A second small server and database                                            | Smaller sizes: from $7 for each program and $19 for a database                     |
| Nearest places             | Europe. None in Africa was found                                   | London, Amsterdam, Frankfurt. None in Africa [4]                              | Frankfurt. None in Africa                                                          |
| Main risk                  | If nobody keeps it up to date, it becomes unsafe                   | Two things to look after                                                      | The highest price, and the most work to leave                                      |

Private file storage, email and virus scanning cost extra in every option (D18, D19). We have not compared those yet.

## Our recommendation

**B, if somebody is paid to look after the server. C, if nobody is.** The portal will hold payments and people's documents, and losing a whole day of payments is worse than the difference in price. A is the cheapest and works, but only with a named person who updates it every month.

This is advice from the developer. The independent IT reviewer (D16) should confirm it, and the privacy lead must agree, because in all three **the data would leave Nigeria** (D21).

## What the Board is asked to decide

1. Which option, and the yearly budget.
2. Who opens the account. It must be in ICF Nigeria's name, with two people who can sign in and an address that is not personal.
3. The web address of the portal, and who may change the domain's records.
4. Who looks after it each month, and who is called when it stops (D20).
5. How much may be lost and how long it may be away (D20). See [backups](runbooks/backups.md).

## Sources

1. [Hostinger VPS](https://www.hostinger.com/vps-hosting)
2. [DigitalOcean managed databases](https://www.digitalocean.com/pricing/managed-databases), [backups included](https://docs.digitalocean.com/products/databases/postgresql/details/pricing/)
3. [Render pricing](https://render.com/pricing.md), [regions](https://render.com/docs/llms-full.txt)
4. [DigitalOcean regions](https://docs.digitalocean.com/platform/regional-availability/)
