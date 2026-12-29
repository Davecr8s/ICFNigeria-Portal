import { formatTime } from '@/app/format';
import { listPieces } from '@/modules/website';
import type { Actor } from '@/platform/permissions/policy';
import { getDatabase } from '@/platform/database/client';
import { buttonClass } from '@/ui/button';
import { Alert, Chip } from '@/ui/status';
import { kinds, type PieceKind } from '@/website/lists/pieces';
import { dayOf } from '@/website/news/paths';

const link = 'text-indigo hover:text-indigo-dark underline underline-offset-4';
const names = {
  article: { one: 'article', add: 'Write a new article' },
  album: { one: 'album', add: 'Make a new album' },
};

/** All articles or all albums, the newest first, with what visitors see of each. */
export async function Pieces({
  kind,
  actor,
  path,
  discarded,
}: {
  kind: PieceKind;
  actor: Actor;
  path: string;
  /** A new one was just thrown away. */
  discarded: boolean;
}) {
  const { one, add } = names[kind];
  const rows = (await listPieces(getDatabase(), actor, kind))
    .map((row) => ({ ...row, about: row.words.settings as Record<string, string> }))
    .sort((a, b) => sortKey(b.about).localeCompare(sortKey(a.about)));
  return (
    <>
      <div className="grid gap-3">
        <p>
          <a href={path} className={`${link} inline-block py-1 font-semibold`}>
            All content
          </a>
        </p>
        <h1 className="text-title">{kinds[kind].all}</h1>
        <p className="max-w-prose">{kinds[kind].about}.</p>
      </div>
      {discarded && <Alert tone="success" title="The draft is gone." />}
      <p>
        <a href={`${path}?new=${kind}`} className={buttonClass()}>
          {add}
        </a>
      </p>
      <ul className="border-line divide-line rounded-panel divide-y border bg-white">
        {rows.map(({ page: id, draft, published, withdrawn, isNew, about }) => (
          <li key={id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 p-5">
            <div className="min-w-0 flex-1 basis-64">
              <h2 className="text-ink font-semibold wrap-anywhere">
                <a href={`${path}?piece=${id}`} className={link}>
                  {about.title || `New ${one}, without a title yet`}
                </a>
              </h2>
              <p className="text-muted mt-1">
                {kind === 'article'
                  ? [dayOf({ date: about.date! }), about.category].filter(Boolean).join(' · ')
                  : [about.year, about.place].filter(Boolean).join(' · ')}
              </p>
              <p className="text-muted mt-1">
                {published
                  ? `${withdrawn ? 'Taken off' : 'Published'} ${formatTime(published.at)} by ${published.by}`
                  : isNew
                    ? 'Never published'
                    : 'As it was at first, not changed here yet'}
                {draft && `. Draft saved ${formatTime(draft.savedAt)} by ${draft.savedBy}`}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {draft && (
                <Chip tone="warning" icon="clock">
                  Draft waiting
                </Chip>
              )}
              {!isNew &&
                (withdrawn ? (
                  <Chip tone="neutral">Off the website</Chip>
                ) : (
                  <Chip tone="success">Published</Chip>
                ))}
              {kind === 'article' && !(about.approvedBy && about.approvedOn) && (
                <Chip tone="warning" icon="warning">
                  Approval missing
                </Chip>
              )}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

const sortKey = ({ date, year }: Record<string, string>) => date ?? year ?? '';
