# Governance

Board minutes, the decision register and the list of approvals made in the portal. Leadership handover (P32) and more Board
oversight (P33) are not built yet.

- `minutes.ts`: versions, sending, approval, closing to the Board, and who opened what.
- `decisions.ts`: decisions, their versions, joins to an approval, and the register as a file.
- `shared.ts`: the switch, permission checks, filters and audit events that both use.

The database function `minutes_shared_version` is the only rule for what the Board reads. Use it; do not write it again.
Who does what is in [decision 33](../../../docs/decisions/0033-minutes-and-decisions.md).

**Playbook steps:** P31–P33

Other code imports this module only through `index.ts`.
