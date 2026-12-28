import type { Metadata } from 'next';
import { formatTime } from '@/app/format';
import { accessTo, labelOf } from '@/app/routes';
import { getPage, listLists, readPictures } from '@/modules/website';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { Alert, Chip } from '@/ui/status';
import { isListId, listOf, lists, picturesInList, type ListId } from '@/website/lists/registry';
import { ownPicture } from '@/website/pictures/own';
import type { EditorNews } from '../writing';
import { ListEditor } from './list-editor';

const path = '/admin/dashboard/content';
type Query = { searchParams: Promise<{ list?: string | string[]; now?: string | string[] }> };

export async function generateMetadata({ searchParams }: Query): Promise<Metadata> {
  const { list } = await searchParams;
  return { title: isListId(list) ? `${lists[list].label}: edit` : labelOf(path) };
}

export default async function ContentPage({ searchParams }: Query) {
  const actor = await requirePermission(...accessTo(path));
  const { list, now } = await searchParams;
  if (isListId(list))
    return (
      <EditOne
        list={list}
        actor={actor}
        news={now === 'published' || now === 'restored' || now === 'discarded' ? now : undefined}
      />
    );
  const all = await listLists(getDatabase(), actor);
  return (
    <>
      <div className="grid gap-3">
        <h1 className="text-title">{labelOf(path)}</h1>
        <p className="max-w-prose">
          Choose what to change. You can add, edit, reorder and remove. Nobody sees your changes
          until you publish them.
        </p>
      </div>
      <ul className="border-line divide-line rounded-panel divide-y border bg-white">
        {all.map(({ page: id, draft, published }) => (
          <li key={id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 p-5">
            <div className="min-w-0">
              <h2 className="text-heading">
                {/* A plain link: leaving the editor with the back button then asks about unsaved work. */}
                <a
                  href={`${path}?list=${id}`}
                  className="text-indigo hover:text-indigo-dark underline underline-offset-4"
                >
                  {lists[id].label}
                </a>
              </h2>
              <p className="mt-1">{lists[id].about}</p>
              <p className="text-muted mt-1">
                {published
                  ? `Published ${formatTime(published.at)} by ${published.by}`
                  : 'As it was at first, not changed here yet'}
                {draft && `. Draft saved ${formatTime(draft.savedAt)} by ${draft.savedBy}`}
              </p>
            </div>
            {draft ? (
              <Chip tone="warning" icon="clock">
                Draft waiting
              </Chip>
            ) : (
              <Chip tone="success">Published</Chip>
            )}
          </li>
        ))}
      </ul>
      <p className="text-muted max-w-prose">
        News, articles and the albums of the gallery are not here yet.
      </p>
    </>
  );
}

async function EditOne({
  list,
  actor,
  news,
}: {
  list: ListId;
  actor: Awaited<ReturnType<typeof requirePermission>>;
  news?: EditorNews;
}) {
  const db = getDatabase();
  const { words, base, draft, versions, unreadable } = await getPage(db, actor, list);
  const { label, about, address, one, name, fields, group, settings, most } = listOf(list);
  const used = picturesInList(list, words).map(([, picture]) => picture);
  return (
    <>
      <div className="grid gap-3">
        <p>
          <a
            href={path}
            className="text-indigo hover:text-indigo-dark inline-block py-1 font-semibold underline underline-offset-4"
          >
            All content
          </a>
        </p>
        <h1 className="text-title">{label}</h1>
        <p className="max-w-prose">{about}.</p>
      </div>
      {unreadable && (
        <Alert tone="danger" title="The saved list could not be read">
          Visitors see the first version of this list, and so do you here. Restore an earlier
          version, or change this one and publish it.
        </Alert>
      )}
      <ListEditor
        shape={{
          id: list,
          one,
          name,
          fields: Object.entries(fields),
          group: group && { ...group, fields: Object.entries(group.fields) },
          settings: settings && Object.entries(settings),
          most,
        }}
        content={words}
        pictures={[
          ...(await readPictures(db, used)),
          ...new Set(used.flatMap((id) => ownPicture(id) ?? [])),
        ]}
        address={address}
        base={base}
        news={news}
        draft={draft && `Draft saved ${formatTime(draft.savedAt)} by ${draft.savedBy}`}
        versions={[
          ...versions.map(({ version, note, publishedAt, publishedBy }) => ({
            version,
            note,
            when: formatTime(publishedAt),
            by: publishedBy,
          })),
          { version: 0, note: null, when: 'Before the first change', by: null },
        ]}
      />
    </>
  );
}
