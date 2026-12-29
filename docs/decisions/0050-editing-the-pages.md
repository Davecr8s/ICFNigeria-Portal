# 50. Editing the pages of the website

Status: accepted by the product lead for development on this computer (dashboard step A2). ICF Nigeria has not yet said who may publish in its name
Date: 28 December 2026

## Context

The words of the website stood in the program, so every change needed somebody with the code. The product lead asked for editing like in a word processor, with the words of today already there. [Record 49](0049-what-the-dashboard-may-do.md) allowed the editor Tiptap. This record ends the rule "no content management system and no new table" of [record 46](0046-public-website.md).

## Decision

- **The words change, the design does not.** Each page is divided into named places. [The registry](../../src/website/pages/registry.ts) lists them, with the words that a place has until something is published. Buttons, colours, pictures and the order stay in the program.
- **The super admin publishes alone.** The product lead decided it on 28 December 2026. Editing and publishing are two permissions, so that a second person can be put between them later without new code.
- **Two tables.** `website_draft` holds one draft for each page. `website_version` holds every published version; the database refuses to change or delete one. The words of today are not in a table: they are "the first words" and can always be restored.
- **Text is kept as a list of known parts, not as HTML.** Paragraphs, two sizes of heading, bold, italic, lists, quotes and links. The server refuses everything else, and the pages are built from the parts. Code in a text can therefore never run.
- **Links** lead to a page of this website that visitors can open, to an address with https, or to an email address.
- **A window with old words cannot save.** Each save gives the draft a new mark, and the server compares it.
- **The preview is the real page**, with other words for that one request. It asks for the same permission.
- **If published words cannot be read**, visitors see the first words and the fault is logged.

## Rejected

- **A ready-made content system.** It brings a second sign-in, a second set of roles and its own database.
- **HTML from the editor.** It would have to be cleaned on every page, and one gap would let code run for every visitor.
- **Looser security rules for the editor.** They were not needed: its styles are in our own stylesheet.
- **The right to delete drafts.** The portal may delete nothing but sign-in records. A finished draft is emptied instead.

## Consequences

- Each page of the website that can be edited reads the database once. Before, only events and search did.
- Published words exist only in the database. They are in its backup, and not in the code. Moving them to a server is a step of its own.
- The name of a place is stored with each version and must never change.
- Questions, leaders, products, partners, slides and pictures followed in A3.1: [record 51](0051-lists-and-pictures.md). News and albums followed in A3.2: [record 52](0052-articles-and-albums.md). The Terms and the Privacy policy stay out, because ICF Nigeria approves their exact words.
