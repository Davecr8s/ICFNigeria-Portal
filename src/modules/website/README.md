# Website

The words, lists and pictures of the public pages that the super admin can edit: drafts, publishing, and every published version. What there is to
edit is in the registries of the [pages](../../website/pages/registry.ts) and [lists](../../website/lists/registry.ts), which hold no
access. `subjects.ts` treats both alike. This module is the only one that reads anything from `src/website`.

- `readPublishedPages` is for visitors and asks for no permission. It never returns a draft.
- Everything else needs `website:edit`, and publishing `website:publish`.
- `readPictureCopy` gives visitors an added picture only while a published page shows it. `erasePicture` refuses while one does.
- A published version cannot be changed or deleted. The database refuses it.

See [decision 50](../../../docs/decisions/0050-editing-the-pages.md) and [decision 51](../../../docs/decisions/0051-lists-and-pictures.md).

**Website steps:** A2 and A3.1

Other code imports this module only through `index.ts`.
