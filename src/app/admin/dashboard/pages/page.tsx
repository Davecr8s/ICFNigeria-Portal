import type { Metadata } from 'next';
import { formatTime } from '@/app/format';
import { accessTo, labelOf } from '@/app/routes';
import { getPage, listPages } from '@/modules/website';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { Alert, Chip } from '@/ui/status';
import { fieldsOf, isPageId, pages, type PageId } from '@/website/pages/registry';
import type { EditorNews } from '../writing';
import { PageEditor } from './editor';

const path = '/admin/dashboard/pages';
type Query = { searchParams: Promise<{ page?: string | string[]; now?: string | string[] }> };

export async function generateMetadata({ searchParams }: Query): Promise<Metadata> {
  const { page } = await searchParams;
  return { title: isPageId(page) ? `${pages[page].label}: edit` : labelOf(path) };
}

export default async function PagesPage({ searchParams }: Query) {
  const actor = await requirePermission(...accessTo(path));
  const { page, now } = await searchParams;
  if (isPageId(page))
    return (
      <EditOne
        page={page}
        actor={actor}
        news={now === 'published' || now === 'restored' || now === 'discarded' ? now : undefined}
      />
    );
  const all = await listPages(getDatabase(), actor);
  return (
    <>
      <div className="grid gap-3">
        <h1 className="text-title">{labelOf(path)}</h1>
        <p className="max-w-prose">
          Choose a page to change its words. Nobody sees your changes until you publish them.
        </p>
      </div>
      <ul className="border-line divide-line rounded-panel divide-y border bg-white">
        {all.map(({ page: id, draft, published }) => (
          <li key={id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 p-5">
            <div className="min-w-0">
              <h2 className="text-heading">
                {/* A plain link: leaving the editor with the back button then asks about unsaved work. */}
                <a
                  href={`${path}?page=${id}`}
                  className="text-indigo hover:text-indigo-dark underline underline-offset-4"
                >
                  {pages[id].label}
                </a>
              </h2>
              <p className="text-muted mt-1">
                {published
                  ? `Published ${formatTime(published.at)} by ${published.by}`
                  : 'The first words, not changed here yet'}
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
        Questions, leaders, products, partners and slides are under Content. News and albums are not
        here yet. The Terms and the Privacy policy are left out, because ICF Nigeria has to approve
        their exact words.
      </p>
    </>
  );
}

async function EditOne({
  page,
  actor,
  news,
}: {
  page: PageId;
  actor: Awaited<ReturnType<typeof requirePermission>>;
  news?: EditorNews;
}) {
  const { words, base, draft, versions, unreadable } = await getPage(getDatabase(), actor, page);
  return (
    <>
      <div className="grid gap-3">
        <p>
          <a
            href={path}
            className="text-indigo hover:text-indigo-dark inline-block py-1 font-semibold underline underline-offset-4"
          >
            All pages
          </a>
        </p>
        <h1 className="text-title">{pages[page].label}</h1>
        <p className="max-w-prose">
          You change the words. Colours, pictures, buttons and the order of the page stay as they
          are.
        </p>
      </div>
      {unreadable && (
        <Alert tone="danger" title="The saved words could not be read">
          Visitors see the first words of this page, and so do you here. Restore an earlier version,
          or write the text again and publish it.
        </Alert>
      )}
      <PageEditor
        page={page}
        address={pages[page].address}
        fields={fieldsOf(page).map(([name, { part, label, hint, optional, kind }]) => ({
          name,
          part,
          label,
          hint,
          optional: Boolean(optional),
          kind,
        }))}
        words={words}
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
