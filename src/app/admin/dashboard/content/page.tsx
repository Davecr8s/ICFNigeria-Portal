import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { formatTime } from '@/app/format';
import { accessTo, labelOf } from '@/app/routes';
import { getPage, listLists, readPictures, WebsiteError } from '@/modules/website';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { Alert, Chip } from '@/ui/status';
import {
  isPieceId,
  isPieceKind,
  kindOf,
  kinds,
  pathOf,
  pieceKinds,
  type PieceId,
} from '@/website/lists/pieces';
import {
  isListId,
  listOf,
  lists,
  newId,
  picturesInList,
  shapeOf,
  type ListId,
} from '@/website/lists/registry';
import { ownPicture } from '@/website/pictures/own';
import { readNews, type EditorNews } from '../news';
import { ListEditor } from './list-editor';
import { Pieces } from './pieces';

const path = '/admin/dashboard/content';
type Name = 'list' | 'kind' | 'piece' | 'new' | 'now';
type Query = { searchParams: Promise<Partial<Record<Name, string | string[]>>> };
const back =
  'text-indigo hover:text-indigo-dark inline-block py-1 font-semibold underline underline-offset-4';

export async function generateMetadata({ searchParams }: Query): Promise<Metadata> {
  const { list, kind, piece } = await searchParams;
  if (isListId(list)) return { title: `${lists[list].label}: edit` };
  if (isPieceId(piece)) return { title: `${kinds[kindOf(piece)].all}: edit` };
  return { title: isPieceKind(kind) ? kinds[kind].all : labelOf(path) };
}

export default async function ContentPage({ searchParams }: Query) {
  const actor = await requirePermission(...accessTo(path));
  const { list, kind, piece, new: asked, now } = await searchParams;
  const news = readNews(now);
  // Only a number to keep the first draft by. Nothing is stored until somebody saves.
  if (isPieceKind(asked))
    redirect(
      `${path}?piece=${asked}:${newId(crypto.randomUUID().replaceAll('-', '').slice(0, 16))}`,
    );
  if (isListId(list)) return <EditOne id={list} actor={actor} news={news} />;
  if (isPieceId(piece)) return <EditOne id={piece} actor={actor} news={news} />;
  if (isPieceKind(kind))
    return <Pieces kind={kind} actor={actor} path={path} discarded={news === 'discarded'} />;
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
        {pieceKinds.map((id) => (
          <li key={id} className="p-5">
            <h2 className="text-heading">
              <a
                href={`${path}?kind=${id}`}
                className="text-indigo hover:text-indigo-dark underline underline-offset-4"
              >
                {kinds[id].all}
              </a>
            </h2>
            <p className="mt-1">{kinds[id].about}</p>
          </li>
        ))}
      </ul>
    </>
  );
}

async function EditOne({
  id,
  actor,
  news,
}: {
  id: ListId | PieceId;
  actor: Awaited<ReturnType<typeof requirePermission>>;
  news?: EditorNews;
}) {
  const db = getDatabase();
  const { words, base, draft, versions, unreadable, state, hasFirst } = await getPage(
    db,
    actor,
    id,
  ).catch((error: unknown) => {
    if (error instanceof WebsiteError && error.code === 'not_found') notFound();
    throw error;
  });
  const { one, name, fields, group, settings, most } = shapeOf(id);
  const used = picturesInList(id, words).map(([, picture]) => picture);
  const kind = isPieceId(id) ? kindOf(id) : undefined;
  const all = kind ? `${path}?kind=${kind}` : path;
  return (
    <>
      <div className="grid gap-3">
        <p>
          <a href={all} className={back}>
            {kind ? kinds[kind].all : 'All content'}
          </a>
        </p>
        <h1 className="text-title wrap-anywhere">
          {isListId(id) ? listOf(id).label : (words.settings.title as string) || `New ${kind}`}
        </h1>
        <p className="max-w-prose wrap-anywhere">
          {isListId(id)
            ? `${listOf(id).about}.`
            : state === 'new'
              ? `Nobody else sees this ${kind} until you publish it.`
              : `Its address: ${pathOf(id)}`}
        </p>
      </div>
      {unreadable && (
        <Alert tone="danger" title="What was saved could not be read">
          You see the first version here. Restore an earlier version, or change this one and publish
          it.
        </Alert>
      )}
      {kind === 'article' && !(words.settings.approvedBy && words.settings.approvedOn) && (
        <Alert tone="warning" title="The live website does not show this article yet">
          Write below who at ICF Nigeria approved it, and on which day. Then publish it.
        </Alert>
      )}
      <ListEditor
        shape={{
          id,
          one,
          name,
          fields: Object.entries(fields),
          group: group && { ...group, fields: Object.entries(group.fields) },
          settings: settings && Object.entries(settings),
          most,
          byPicture: kind === 'album',
        }}
        content={words}
        pictures={[
          ...(await readPictures(db, used)),
          ...new Set(used.flatMap((picture) => ownPicture(picture) ?? [])),
        ]}
        here={isListId(id) ? `${path}?list=${id}` : `${path}?piece=${id}`}
        address={isListId(id) ? listOf(id).address : pathOf(id)}
        base={base}
        news={news}
        draft={draft && `Draft saved ${formatTime(draft.savedAt)} by ${draft.savedBy}`}
        versions={[
          ...versions.map(({ version, note, publishedAt, publishedBy, withdrawn }) => ({
            version,
            note,
            when: formatTime(publishedAt),
            by: publishedBy,
            withdrawn,
          })),
          ...(hasFirst
            ? [{ version: 0, note: null, when: 'Before the first change', by: null }]
            : []),
        ]}
        piece={kind && { what: kind, state, all: `${all}&now=discarded` }}
      />
    </>
  );
}
