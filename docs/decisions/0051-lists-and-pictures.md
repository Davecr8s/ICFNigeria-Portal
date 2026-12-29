# 51. Lists and pictures of the website

Status: accepted by the product lead for development on this computer (dashboard step A3.1). ICF Nigeria has not yet said who may publish in its name
Date: 28 December 2026

## Context

[Record 50](0050-editing-the-pages.md) made the words of the pages editable. The questions, leaders, partners, slides and publications, and every picture, still stood in the program.

## Decision

- **A list is saved whole**, in the same two tables as a page, with the same draft, preview, publishing and restoring. A list has one draft, so moving, adding and removing appear together.
- **The lists of today are the first version.** They stay in the program and can always be restored.
- **A new entry gets its lasting name when it is first published**, made from its title. A product keeps its address when its title changes.
- **A picture goes the way of every other file**: private storage, quarantine, the check for harmful programs, and drawing it again, which drops hidden details such as the place it was taken. The new kind is `website_picture`. It keeps up to 2560 pixels, and a PNG keeps its see-through parts.
- **Every picture needs a description** and a confirmation that the people in it agree, for a child a parent or guardian. The time of the confirmation is kept.
- **Visitors open an added picture only while a published page shows it.** They get a smaller copy from our own address, never the file. Everybody else gets "not found".
- **A picture can be erased once no published page shows it.** Publishing and erasing cannot happen at the same moment. An earlier version that had the picture cannot be published until another one is chosen.
- **Prices are shown, not charged.** Nothing can be bought until the payment provider is connected.

## Rejected

- **A table for each list.** Five tables would need five ways to draft, publish and restore.
- **Public storage for pictures.** A picture would stay open after it was taken off the website.
- **Erasing by itself when a page changes.** Restoring an earlier version would then lose its pictures without a warning.

## Consequences

- An added picture passes through the application each time a browser does not have it yet. If that becomes slow with many visitors, copies can be kept nearer to them.
- Taking a leader or picture off a page does not erase it from earlier versions. The picture can be erased. Words in published versions cannot.
- The pictures that came with the program can be used, but not erased from the dashboard.
- A picture that somebody saved from the website stays with them. No erasure can reach it.
- Uploads on a real server wait for storage and a scanner (D19).
- Articles and albums followed in A3.2, each with its own draft: [record 52](0052-articles-and-albums.md).
