# Website

The words of the public pages that the super admin can edit: drafts, publishing, and every published version. Which pages and places there are is
in [the registry](../../website/pages/registry.ts), which holds no data and no access. This module is the only one that reads anything
from `src/website`.

- `readPublishedPages` is for visitors and asks for no permission. It never returns a draft.
- Everything else needs `website:edit`, and publishing `website:publish`.
- A published version cannot be changed or deleted. The database refuses it.

See [decision 50](../../../docs/decisions/0050-editing-the-pages.md).

**Website step:** A2

Other code imports this module only through `index.ts`.
