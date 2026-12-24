# 1. One modular Next.js application

Status: accepted, 23 December 2026

**Decision:** build one Next.js and TypeScript application with a separate worker process, divided into modules with lint-enforced boundaries.

**Why:** the proposal favours a modular application over microservices. Membership, invoices, payments and audit need shared transactions, and one application is cheaper to run and hand over.

**Consequences:** modules can be separated later through their public entry files. TypeScript stays on 6.0 and ESLint on 9 until the lint tools support newer versions.
