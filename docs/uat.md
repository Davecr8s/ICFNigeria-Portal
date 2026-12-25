# User acceptance testing

**No acceptance test has been run.** This explains how they will be run and recorded. The developer has rehearsed the Release 1A cases: see the
[UAT register](uat-register.md). A rehearsal is not acceptance.

- Each requirement has one acceptance test ID in [traceability.csv](traceability.csv): `MEM-01` is tested by `UAT-MEM-01`.
- The scenario to perform is the "Acceptance scenario" in the [requirements register](requirements.md#2-requirements-matrix).
- The `evidence` column lists automated tests that already cover part of a requirement. They do not replace acceptance.

## The rehearsal

`npm run uat` builds the portal, empties the local test database, runs every case of `tests/uat/cases.ts` and rewrites the register and its
[evidence](evidence/p24/results.json). It takes several minutes and stops with an error if a case failed or did not run.

- "Passed" needs every test named for the case to have run and passed. A missing or skipped test makes it "Not run". A unit test holds both files to this.
- "Blocked" means that nobody can perform it yet, and says why.
- A failure stays in the register after it is corrected. A failed case counts as blocking until somebody rates it as a defect.
- "Owner acceptance" is never filled in by the command. Owners record it as below.
- The case IDs (`UAT-1A-01`) are for the rehearsal and for the owners' session. The IDs per requirement (`UAT-MEM-01`) stay as they are.

## Running a test

1. Use staging with synthetic data, on the build being considered for release. Record its commit.
2. The owner's nominee performs the scenario; a developer may assist but not decide the result.
3. Record the test ID, date, build, tester's role, expected result, actual result and evidence location.
4. Set `result` in `traceability.csv` to `Passed`, `Failed` or `Blocked`. Leave it `Not run` until then.

| Severity | Meaning                                                                          | Release                                        |
| -------- | -------------------------------------------------------------------------------- | ---------------------------------------------- |
| Blocking | Wrong money, lost or exposed data, wrong access, or a core journey cannot finish | No release                                     |
| Major    | A core journey needs a workaround                                                | Owner and technical reviewer decide in writing |
| Minor    | Little effect on the task                                                        | May be scheduled                               |

## End-to-end journeys

These combine requirements in the order people experience them (proposal §11).

| ID         | Journey                                                                                  | Requirements                             | Release | Result  |
| ---------- | ---------------------------------------------------------------------------------------- | ---------------------------------------- | ------- | ------- |
| UAT-E2E-01 | Apply, supply more information, be approved, pay, activate and receive a Chapter ID      | MEM-01 to MEM-05, FIN-02, FIN-05, FIN-10 | 1A      | Not run |
| UAT-E2E-02 | Existing member links a Global ID, changes tier and renews with the same Chapter ID      | MEM-05 to MEM-12, FIN-01                 | 1A      | Not run |
| UAT-E2E-03 | Company transfer without a name is queued, matched, approved by two people and receipted | FIN-04, FIN-08, FIN-10                   | 1A      | Not run |
| UAT-E2E-04 | Part, failed, repeated, forged and wrong-amount payments all leave correct balances      | FIN-05 to FIN-07                         | 1A      | Not run |
| UAT-E2E-05 | A month's payments reconcile to settlement and bank totals, and the export agrees        | FIN-11 to FIN-14                         | 1A      | Not run |
| UAT-E2E-06 | Interim January records are imported once, with no repeated receipt                      | MIG-03 to MIG-06                         | 1A      | Not run |
| UAT-E2E-07 | An officer's access is approved, used, revoked and refused at once                       | GOV-05, SEC-01 to SEC-03                 | 1A      | Not run |
| UAT-E2E-08 | Backup is restored and a payment outage is handled                                       | OPS-03, OPS-04, OPS-06                   | 1A      | Not run |
| UAT-E2E-09 | One realistic webinar from registration to approved, corrected certificates              | EDU-01 to EDU-11                         | 1B      | Not run |
| UAT-E2E-10 | Leadership handover with minutes, open cases and history kept                            | GOV-03 to GOV-06                         | 1B      | Not run |

## Sign-off

Proposed owners are in `traceability.csv` and are not yet confirmed (D16). Membership signs identity, membership and
renewals. Finance signs the ledger and reconciliation. Education signs events and certificates. A qualified IT reviewer
signs security and operations. The Board or its delegate gives final acceptance.
