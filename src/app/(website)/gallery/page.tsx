import { yearsOf } from '@/website/gallery/albums';
import { albumPath, countOf, galleryPath } from '@/website/gallery/paths';
import { InPreparation } from '@/website/in-preparation';
import { publishedAlbums } from '@/website/lists/published';
import { PageBody, PublicPageHero } from '@/website/page-hero';
import { ShownPicture } from '@/website/pictures/shown-picture';

export const metadata = {
  title: 'Gallery',
  description: 'Photographs of the events of ICF Nigeria.',
};

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ year?: string | string[] }>;
}) {
  const albums = await publishedAlbums();
  if (albums.length === 0) return <InPreparation title="Gallery" />;
  const { year: asked } = await searchParams;
  const years = yearsOf(albums);
  const year = years.find((one) => String(one) === asked);
  const shown = albums.filter((album) => !year || album.year === year);
  return (
    <>
      <PublicPageHero title="Gallery" photo="anniversary" />
      <PageBody>
        <nav aria-label="Years">
          <ul className="flex flex-wrap gap-x-6">
            {[undefined, ...years].map((one) => (
              <li key={one ?? 'all'}>
                <a
                  href={one ? `${galleryPath}?year=${one}` : galleryPath}
                  aria-current={one === year ? 'true' : undefined}
                  className="text-ink hover:text-indigo aria-[current]:border-indigo aria-[current]:text-indigo flex min-h-11 items-center border-b-3 border-transparent font-semibold"
                >
                  {one ?? 'All years'}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <ul className="mt-10 grid gap-x-10 gap-y-14 md:grid-cols-2">
          {shown.map((album) => (
            <li key={album.address}>
              <a href={albumPath(album)} className="group block">
                {album.pictures[0] && (
                  <ShownPicture
                    picture={album.pictures[0]}
                    alt=""
                    sizes="(min-width: 1280px) 600px, (min-width: 768px) 45vw, 100vw"
                    className="aspect-[3/2] object-cover"
                    eager
                  />
                )}
                <h2 className="font-display group-hover:text-indigo mt-5 text-2xl leading-tight font-bold text-pretty underline-offset-4 group-hover:underline md:text-3xl">
                  {album.title}
                </h2>
              </a>
              <p className="mt-2 max-w-prose text-pretty">{album.summary}</p>
              <p className="text-muted mt-2">
                {album.year} · {album.place} · {countOf(album)}
              </p>
            </li>
          ))}
        </ul>
      </PageBody>
    </>
  );
}
