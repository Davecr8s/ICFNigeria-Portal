import type { Metadata } from 'next';
import Link from 'next/link';
import { accessTo, labelOf } from '@/app/routes';
import {
  directoryCredentials,
  directoryOpen,
  directoryPageSize,
  getDirectoryEntry,
  IdentityError,
  readDirectorySearch,
  searchDirectory,
  type DirectorySearch,
} from '@/modules/identity';
import { countryName } from '@/modules/membership';
import { auditRefusal, requirePermission, requireStanding } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import type { Actor } from '@/platform/permissions/policy';
import { Button, buttonClass } from '@/ui/button';
import { Card } from '@/ui/card';
import { Field, SelectField } from '@/ui/field';
import { PageState } from '@/ui/page-state';
import type { SearchParams } from '@/ui/queue-state';
import { Chip } from '@/ui/status';
import { credentialName, EntryDetails, placeOf } from './entry';
import { Portrait } from './portrait';

export const metadata: Metadata = { title: labelOf('/member/directory') };

const path = '/member/directory';
const link = 'text-indigo inline-block py-1 font-semibold underline';

function hrefOf(search: DirectorySearch, change: { page?: number; person?: string } = {}) {
  const { page, ...words } = search;
  const query = new URLSearchParams(Object.entries(words).filter(([, value]) => value));
  const next = change.page ?? page;
  if (next > 1) query.set('page', String(next));
  if (change.person) query.set('person', change.person);
  const text = query.toString();
  return text ? `${path}?${text}` : path;
}

/** Null when this person has looked at very many entries. That is recorded. */
async function withinReason<T>(actor: Actor, load: () => Promise<T>): Promise<{ found: T } | null> {
  try {
    return { found: await load() };
  } catch (error) {
    if (!(error instanceof IdentityError && error.code === 'too_many')) throw error;
    await auditRefusal(actor, 'directory', 'hourly_limit');
    return null;
  }
}
const tooMany = (
  <PageState kind="error" title="You have looked at a lot of entries">
    To protect members&apos; details, the directory allows a limited number an hour. Try again
    later.
  </PageState>
);

export default async function DirectoryPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const actor = await requirePermission(...accessTo('/member/directory'));
  await requireStanding(actor, 'current');
  const title = <h1 className="text-title">{labelOf(path)}</h1>;
  if (!directoryOpen())
    return (
      <>
        {title}
        <PageState kind="notOpen" title="Not open yet">
          Members will be able to find each other here.
        </PageState>
      </>
    );

  const params = await searchParams;
  const search = readDirectorySearch(params);
  const db = getDatabase();
  if (typeof params.person === 'string') {
    const id = params.person;
    const answer = await withinReason(actor, () => getDirectoryEntry(db, actor, id));
    const entry = answer?.found;
    return (
      <>
        <p>
          <Link href={hrefOf(search)} prefetch={false} className={link}>
            Back to the directory
          </Link>
        </p>
        <h1 className="text-title wrap-anywhere">{entry?.name ?? labelOf(path)}</h1>
        {!answer && tooMany}
        {answer && !entry && (
          <PageState kind="empty" title="This person is not in the directory">
            Members choose whether they appear, and can change their mind.
          </PageState>
        )}
        {entry && (
          <Card title="About">
            <EntryDetails entry={entry} />
          </Card>
        )}
      </>
    );
  }

  const answer = await withinReason(actor, () => searchDirectory(db, actor, search));
  if (!answer)
    return (
      <>
        {title}
        {tooMany}
      </>
    );
  const { rows, total, countries, regions } = answer.found;
  const pages = Math.max(1, Math.ceil(total / directoryPageSize));
  const filters = [search.country, search.region, search.credential].filter(Boolean).length;
  const narrowed = Boolean(search.q) || filters > 0 || search.page > 1;
  return (
    <>
      {title}
      <p className="max-w-prose">
        Current members who chose to appear. Please use their details only to contact them yourself.
        To appear or to change what others see, open{' '}
        <Link
          href="/member/profile#showInDirectory"
          className="text-indigo font-semibold underline"
        >
          your profile
        </Link>
        .
      </p>
      <form
        key={hrefOf(search)}
        action={path}
        role="search"
        aria-label={labelOf(path)}
        className="grid gap-4"
      >
        <div className="grid items-end gap-4 sm:grid-cols-[minmax(0,1fr)_auto]">
          <Field
            label="Name or coaching niche"
            name="q"
            type="search"
            maxLength={100}
            defaultValue={search.q}
          />
          <Button type="submit">Search</Button>
        </div>
        <details open={filters > 0} className="border-line rounded-panel border bg-white px-4 py-1">
          <summary className="text-indigo min-h-11 cursor-pointer py-2.5 font-semibold underline">
            Filters{filters > 0 && ` (${filters} in use)`}
          </summary>
          <div className="grid gap-4 pt-1 pb-4 sm:grid-cols-3">
            <SelectField label="Country" name="country" defaultValue={search.country}>
              <option value="">All</option>
              {countries.map((code) => (
                <option key={code} value={code}>
                  {countryName(code)}
                </option>
              ))}
            </SelectField>
            <SelectField label="State or region" name="region" defaultValue={search.region}>
              <option value="">All</option>
              {regions.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </SelectField>
            <SelectField
              label="Verified credential"
              name="credential"
              defaultValue={search.credential}
            >
              <option value="">Any or none</option>
              {directoryCredentials.map((code) => (
                <option key={code} value={code}>
                  {credentialName(code)}
                </option>
              ))}
            </SelectField>
          </div>
        </details>
      </form>
      {rows.length > 0 ? (
        <section aria-labelledby="results" className="grid gap-4">
          <h2 id="results" className="text-heading">
            {total} {total === 1 ? 'member' : 'members'}
          </h2>
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {rows.map((row) => (
              <li
                key={row.id}
                className="border-line rounded-panel flex items-start gap-4 border bg-white p-4"
              >
                <Portrait id={row.id} name={row.name} has={row.hasPhoto} />
                <div className="grid min-w-0 justify-items-start gap-1">
                  <Link
                    href={hrefOf(search, { person: row.id })}
                    prefetch={false}
                    className={`${link} wrap-anywhere`}
                  >
                    {row.name}
                  </Link>
                  {row.niche && <p className="wrap-anywhere">{row.niche}</p>}
                  {placeOf(row) && (
                    <p className="text-muted text-sm wrap-anywhere">{placeOf(row)}</p>
                  )}
                  {row.credentials.length > 0 && (
                    <Chip tone="info">{row.credentials.join(', ')}</Chip>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <PageState
          kind="empty"
          title={narrowed ? 'Nobody matches this search' : 'Nobody has chosen to appear yet'}
          action={
            narrowed && (
              <Link href={path} prefetch={false} className={buttonClass('secondary')}>
                Clear search
              </Link>
            )
          }
        >
          {narrowed
            ? 'Try fewer words or filters. Some members choose not to appear.'
            : 'You can be the first: choose it on your profile.'}
        </PageState>
      )}
      {pages > 1 && (
        <nav aria-label="Directory pages" className="flex flex-wrap items-center gap-4">
          {search.page > 1 && (
            <Link
              href={hrefOf(search, { page: Math.min(search.page - 1, pages) })}
              prefetch={false}
              className={buttonClass('secondary')}
            >
              Previous
            </Link>
          )}
          <span>
            Page {Math.min(search.page, pages)} of {pages}
          </span>
          {search.page < pages && (
            <Link
              href={hrefOf(search, { page: search.page + 1 })}
              prefetch={false}
              className={buttonClass('secondary')}
            >
              Next
            </Link>
          )}
        </nav>
      )}
    </>
  );
}
