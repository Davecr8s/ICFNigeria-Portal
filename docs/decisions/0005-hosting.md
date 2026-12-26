# 5. Hosting

Status: **proposed**. Waiting for the infrastructure review and D17
Date: 24 December 2026
Type: architecture
Answers: D17, OPS-01, OPS-02
Decided by: Board, on IT advice

**What we found:** the public website is WordPress with WooCommerce on Hostinger. Hostinger says its web and cloud Node.js
plans do not support always-running background workers. Its information on PostgreSQL for those plans is inconsistent.

**Proposal:** a separate Linux virtual server for the portal, running the app, worker and a reverse proxy, with staging and
production kept apart. It can be with Hostinger or another provider, in ICF Nigeria's name. Compare a managed database with
one on our own server for cost, backups and location during the review.

**Why:** the portal needs an always-running worker, PostgreSQL 17 and control of backups. The invoice already allows for a
virtual server. Keeping it off the website's account limits damage if either is compromised.

**Compared on 26 December 2026:** [three options with prices](../hosting-options.md), for the Board.

**Rejected:** running inside WordPress (weak separation from a public site with plugins), and the website's shared plan (no
worker).

**Consequences:** someone must patch and monitor the server. Nothing has been bought. The build is a plain Node.js process,
so the provider can change.
