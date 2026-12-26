# 41. Guides, training and technical handover

Status: accepted by the product lead with the P39 plan. ICF Nigeria has approved no guide
Date: 26 December 2026

## Context

OPS-11 asks for guides, training and a handover that work without the developer. Guides grow old with each change of the portal, and nobody notices.

## Decision

- The Markdown files in this project are the master. ICF Nigeria gets Word copies, made from them. A copy is never edited by itself.
- In a guide, bold words are words on the screen. A test looks for each of them in the program, compares the page tables with the real permissions, and follows every link.
- A guide says what to do. The rules and the reasons are in one runbook for each subject, and the guide links to it.
- `npm run guides:pictures` takes the pictures from a throwaway copy with invented people. It refuses a portal that does not say that its data is invented.
- There are no help pages in the portal. That would be new scope.
- A rule that ICF Nigeria has not approved is named with its open decision. Unknown names, hours and figures say "Not confirmed" or "Not recorded".

## Consequences

- Changing a button breaks the test until the guide is right. The pictures are not compared: take them again when a page changes.
- The test finds words anywhere in the program, not on the right page. A person still has to read the guide beside the portal.
- Nobody has been trained, and no second engineer has followed the papers.
