import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { albumPath, countOf, galleryPath } from '@/website/gallery/paths';
import { PhotoGrid } from '@/website/gallery/photo-grid';
import { publishedAlbums } from '@/website/lists/published';
import { PageBody, PublicPageHero } from '@/website/page-hero';

type Props = { params: Promise<{ album: string }> };
const find = async ({ params }: Props) => {
  const { album } = await params;
  return (await publishedAlbums()).find(({ address }) => address === album);
};

export async function generateMetadata(props: Props): Promise<Metadata> {
  const album = await find(props);
  return album ? { title: album.title, description: album.summary } : {};
}

export default async function Page(props: Props) {
  const album = await find(props);
  if (!album) notFound();
  const others = (await publishedAlbums()).filter(({ address }) => address !== album.address);
  return (
    <>
      <PublicPageHero
        title={album.title}
        photo={album.year === 2026 ? 'stage' : 'anniversary'}
        crumbs={[{ label: 'Gallery', href: galleryPath }]}
      />
      <PageBody>
        <p className="text-ink max-w-3xl text-xl leading-relaxed text-pretty">{album.summary}</p>
        <p className="text-muted mt-2">
          {album.year} · {album.place} · {countOf(album)}
        </p>
        <PhotoGrid pictures={album.pictures} />
        {others.length > 0 && (
          <section aria-labelledby="others" className="border-line mt-14 border-t pt-8">
            <h2 id="others" className="text-title">
              More albums
            </h2>
            <ul className="mt-2">
              {others.map((one) => (
                <li key={one.address}>
                  <a
                    href={albumPath(one)}
                    className="text-indigo hover:text-indigo-dark inline-block py-2 font-semibold underline underline-offset-4"
                  >
                    {one.title}
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}
      </PageBody>
    </>
  );
}
