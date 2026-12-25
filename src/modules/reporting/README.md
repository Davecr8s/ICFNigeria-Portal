# Reporting

The figures on the Membership, Finance, approval and Board pages, and the measures of proposal section 11. It stores nothing and changes nothing.

- `figures.ts` is the one register of figures: meaning, period, source, owner, next action, permission and where the figure leads. A figure for
  staff calls the same list that its link opens. The Board's figures come from functions that return totals only, and have no link.
- `measures.ts` names each measure and its owner. It has no baselines and no targets, because nobody has agreed any (D29).

To add a figure, add it here. Do not count something on a page by itself. See [decision 24](../../../docs/decisions/0024-dashboards.md).

**Playbook steps:** P22, P33, P39

Other code imports this module only through `index.ts`.
