# 7. Design system

Status: accepted. The brand is recorded in [decision 8](0008-brand.md)
Date: 24 December 2026
Type: architecture
Answers: UX-01; UX-03 remains open
Decided by: product lead

**Decision:** central tokens in `src/ui/theme.css`, our own small component set in `src/ui`, and a style guide route that production
refuses to serve. No component library or icon package.

**Why:** the portal needs few components, and the browser already supplies dialogs, menus and form controls. Plain image tags are
used because the framework's image component writes inline styles that our security policy blocks.

**Consequences:** we maintain accessibility ourselves, so each new component needs a style guide entry and a keyboard test. Images
must be resized before they are added.
