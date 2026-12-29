import type { Metadata } from 'next';
import { formatTime } from '@/app/format';
import { accessTo, labelOf } from '@/app/routes';
import { listPictures } from '@/modules/website';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { refusals, type Refusal } from '@/platform/files/kinds';
import { uploadsReady } from '@/platform/files/upload';
import { Alert, Chip } from '@/ui/status';
import { addressIn, isPieceId, kindOf, kinds } from '@/website/lists/pieces';
import { isListId, isNew, lists } from '@/website/lists/registry';
import { isPageId, pages } from '@/website/pages/registry';
import { ownPictures } from '@/website/pictures/own';
import { ShownPicture } from '@/website/pictures/shown-picture';
import { AddToLibrary, PictureTools } from './tools';

const path = '/admin/dashboard/pictures';
export const metadata: Metadata = { title: labelOf(path) };

const nameOf = (id: string) =>
  isListId(id)
    ? lists[id].label
    : isPageId(id)
      ? pages[id].label
      : isPieceId(id)
        ? `${kinds[kindOf(id)].all} (${isNew(addressIn(id)) ? 'new' : addressIn(id).replaceAll('-', ' ')})`
        : id;
const thumbnail = 'bg-paper aspect-[4/3] object-contain';

/** Every picture that a page can show: the added ones, and those that are part of the project. */
export default async function PicturesPage() {
  const actor = await requirePermission(...accessTo(path));
  const added = await listPictures(getDatabase(), actor);
  return (
    <>
      <div className="grid gap-3">
        <h1 className="text-title">{labelOf(path)}</h1>
        <p className="max-w-prose">
          Add pictures here, then choose them under Content. Visitors see a picture only while a
          published page shows it.
        </p>
      </div>
      <section
        aria-labelledby="add"
        className="border-line rounded-panel grid gap-5 border bg-white p-5 md:p-6"
      >
        <h2 id="add" className="text-heading">
          Add a picture
        </h2>
        {uploadsReady() ? (
          <AddToLibrary />
        ) : (
          <Alert tone="warning" title="Pictures cannot be added yet">
            This server has no approved place for files, or no virus scanner.
          </Alert>
        )}
      </section>
      <section aria-labelledby="added" className="grid gap-4">
        <h2 id="added" className="text-heading">
          Added here
        </h2>
        {added.length === 0 ? (
          <p>No picture has been added yet.</p>
        ) : (
          <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {added.map((one) => (
              <li
                key={one.id}
                className="border-line rounded-panel grid content-start gap-3 border bg-white p-4"
              >
                {one.picture ? (
                  <ShownPicture picture={one.picture} sizes="320px" className={thumbnail} />
                ) : (
                  <div className="bg-paper aspect-[4/3]" />
                )}
                <h3 className="text-ink font-semibold wrap-anywhere">{one.description}</h3>
                {one.state === 'checking' && (
                  <p>
                    <Chip tone="warning" icon="clock">
                      Being checked
                    </Chip>
                  </p>
                )}
                {one.state === 'refused' && (
                  <p className="text-danger">
                    Refused. {refusals[one.refusal as Refusal] ?? ''} Nothing was kept.
                  </p>
                )}
                <p className="text-muted text-sm">
                  {one.width && `${one.width} × ${one.height} pixels. `}
                  Added {formatTime(one.addedAt)}
                  {one.addedBy && ` by ${one.addedBy}`}.
                </p>
                {one.state === 'ready' && (
                  <>
                    <p className="text-sm">
                      {one.published.length
                        ? `Visitors see it: ${one.published.map(nameOf).join(', ')}.`
                        : 'Visitors do not see it.'}
                      {one.drafts.length > 0 &&
                        ` In a draft: ${one.drafts.map(nameOf).join(', ')}.`}
                    </p>
                    <PictureTools
                      id={one.id}
                      description={one.description}
                      erasable={!one.published.length}
                    />
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="own" className="grid gap-4">
        <div className="grid gap-2">
          <h2 id="own" className="text-heading">
            Part of the website
          </h2>
          <p className="max-w-prose">
            You can use these on any page. They belong to the program, so you can take them off a
            page but not erase them here.
          </p>
        </div>
        {ownPictures.map(({ title, pictures }) => (
          <details key={title} className="border-line rounded-panel border bg-white">
            <summary className="text-ink min-h-11 cursor-pointer px-5 py-3 font-semibold">
              {title} ({pictures.length})
            </summary>
            <ul className="grid grid-cols-2 gap-4 p-5 pt-2 sm:grid-cols-3 xl:grid-cols-4">
              {pictures.map((picture) => (
                <li key={picture.id} className="grid content-start gap-2 text-sm">
                  <ShownPicture picture={picture} alt="" sizes="200px" className={thumbnail} />
                  {picture.description}
                </li>
              ))}
            </ul>
          </details>
        ))}
      </section>
    </>
  );
}
