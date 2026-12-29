# Website

The words, lists, articles, albums and pictures of the public pages that the super admin can edit: drafts, publishing, and every published version. What there is to
edit is in the registries of the [pages](../../website/pages/registry.ts) and [lists](../../website/lists/registry.ts), which hold no
access. Articles and albums are in [pieces](../../website/lists/pieces.ts), each with a draft of its own. `subjects.ts` treats all alike. This module is the only one that reads anything from `src/website`.

- `readPublishedPages`, `readPublishedPieces` and `countPublications` are for visitors and ask for no permission. They never return a draft.
- `withdrawPiece` takes an article or album off with an empty version. Nothing is deleted.
- Everything else needs `website:edit`, and publishing `website:publish`.
- `readPictureCopy` gives visitors an added picture only while a published page shows it. `erasePicture` refuses while one does.
- A published version cannot be changed or deleted. The database refuses it.

- `countPageView` is for visitors too. It believes nothing that it gets and stores daily totals only. `getPageViews` needs `page_view_totals:view`.

See [decision 50](../../../docs/decisions/0050-editing-the-pages.md) , [decision 51](../../../docs/decisions/0051-lists-and-pictures.md) and [decision 52](../../../docs/decisions/0052-articles-and-albums.md).

For page views, see [decision 56](../../../docs/decisions/0056-counting-page-views.md).

**Website steps:** A2, A3.1, A3.2 and A5.2

Other code imports this module only through `index.ts`.
