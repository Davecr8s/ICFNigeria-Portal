import type { Metadata } from 'next';
import type { ComponentType } from 'react';
import AboutPage from '@/app/(website)/about/page';
import ContactPage from '@/app/(website)/contact/page';
import GalleryPage from '@/app/(website)/gallery/page';
import AlbumPage from '@/app/(website)/gallery/[album]/page';
import FaqsPage from '@/app/(website)/faqs/page';
import CoachingWeekPage from '@/app/(website)/international-coaching-week/page';
import LeadershipPage from '@/app/(website)/leadership/page';
import DirectoryPage from '@/app/(website)/membership-directory/page';
import NewsPage from '@/app/(website)/news-and-articles/page';
import ArticlePage from '@/app/(website)/news-and-articles/[address]/page';
import HomePage from '@/app/(website)/page';
import ShopPage from '@/app/(website)/shop/page';
import ProductPage from '@/app/(website)/shop/[item]/page';
import { accessTo, labelOf } from '@/app/routes';
import { SessionWatch } from '@/app/session-watch';
import { getPage, getVersion, WebsiteError, type SubjectId } from '@/modules/website';
import { requirePermission } from '@/platform/auth/access';
import { getEnv } from '@/platform/config/env';
import { getDatabase } from '@/platform/database/client';
import { PageState } from '@/ui/page-state';
import { WebsiteFrame } from '@/website/frame';
import { addressIn, isPieceId, kindOf, kinds, type PieceId } from '@/website/lists/pieces';
import { publishedNews } from '@/website/lists/published';
import { isListId, type ListContent, type ListId } from '@/website/lists/registry';
import { perPage } from '@/website/news/list';
import { previewContent } from '@/website/pages/published';
import { isPageId, type PageId } from '@/website/pages/registry';
import { PreviewBar } from './bar';

export const metadata: Metadata = {
  title: labelOf('/admin/preview'),
  robots: { index: false, follow: false },
};

const views: Record<PageId | ListId, ComponentType> = {
  home: HomePage,
  about: AboutPage,
  directory: DirectoryPage,
  coachingWeek: CoachingWeekPage,
  leadership: LeadershipPage,
  shop: ShopPage,
  contact: ContactPage,
  faqs: FaqsPage,
  questions: FaqsPage,
  leaders: LeadershipPage,
  partners: HomePage,
  slides: HomePage,
  products: ShopPage,
};

/** The real page with the words of the draft, or of an earlier version. Only for people who may edit it. */
export default async function PreviewPage({
  searchParams,
}: {
  searchParams: Promise<{
    page?: string | string[];
    version?: string | string[];
    item?: string | string[];
  }>;
}) {
  const actor = await requirePermission(...accessTo('/admin/preview'));
  const { page, version: asked, item } = await searchParams;
  const version = typeof asked === 'string' && /^\d{1,6}$/.test(asked) ? Number(asked) : undefined;
  const known = isPageId(page) || isListId(page) || isPieceId(page);
  const shown = known ? await contentFor(actor, page, version) : null;
  if (!known || !shown)
    return (
      <WebsiteFrame>
        <h1 className="sr-only">{labelOf('/admin/preview')}</h1>
        <PageState kind="empty" title="There is nothing to preview here">
          <a href="/admin/dashboard/pages" className="text-indigo underline">
            Choose a page
          </a>
        </PageState>
      </WebsiteFrame>
    );
  previewContent(page, shown.words);
  if (isPieceId(page))
    return <PiecePreview id={page} what={shown.what} version={version} item={item} />;
  const View = views[page];
  // Each product has a page of its own.
  const products =
    page === 'products' ? (shown.words as ListContent).groups.flatMap(({ items }) => items) : [];
  const product = products.find(({ id }) => id === item);
  const address = `/admin/preview?page=${page}${version === undefined ? '' : `&version=${version}`}`;
  return (
    <>
      <SessionWatch />
      <PreviewBar
        what={shown.what}
        back={
          isListId(page)
            ? `/admin/dashboard/content?list=${page}`
            : `/admin/dashboard/pages?page=${page}`
        }
        more={
          products.length
            ? [
                { label: 'The shop', href: address, on: !product },
                ...products.map(({ id, values }) => ({
                  label: (values.title as string) || 'New product',
                  href: `${address}&item=${id}`,
                  on: id === product?.id,
                })),
              ]
            : undefined
        }
      />
      <WebsiteFrame>
        {product ? <ProductPage params={Promise.resolve({ item: product.id })} /> : <View />}
      </WebsiteFrame>
    </>
  );
}

/** An article or album on its own page, and in the list of all of them. */
async function PiecePreview({
  id,
  what,
  version,
  item,
}: {
  id: PieceId;
  what: string;
  version?: number;
  item?: string | string[];
}) {
  const kind = kindOf(id);
  const inList = item === 'all';
  const address = `/admin/preview?page=${id}${version === undefined ? '' : `&version=${version}`}`;
  // The list opens where this article stands. An older one is not on its first page.
  const at =
    kind === 'article' && inList
      ? (await publishedNews(getEnv())).findIndex((one) => one.address === addressIn(id))
      : 0;
  return (
    <>
      <SessionWatch />
      <PreviewBar
        what={what}
        back={`/admin/dashboard/content?piece=${id}`}
        more={[
          { label: kind === 'article' ? 'The article' : 'The album', href: address, on: !inList },
          { label: kinds[kind].all, href: `${address}&item=all`, on: inList },
        ]}
      />
      <WebsiteFrame>
        {kind === 'article' ? (
          inList ? (
            <NewsPage
              searchParams={Promise.resolve({ page: String(Math.floor(at / perPage) + 1) })}
            />
          ) : (
            <ArticlePage params={Promise.resolve({ address: addressIn(id) })} />
          )
        ) : inList ? (
          <GalleryPage searchParams={Promise.resolve({})} />
        ) : (
          <AlbumPage params={Promise.resolve({ album: addressIn(id) })} />
        )}
      </WebsiteFrame>
    </>
  );
}

async function contentFor(
  actor: Awaited<ReturnType<typeof requirePermission>>,
  page: SubjectId,
  version?: number,
) {
  const db = getDatabase();
  try {
    if (version !== undefined)
      return {
        words: await getVersion(db, actor, page, version),
        what: version ? `This is version ${version}.` : 'This is how it was at first.',
      };
    const { words, draft, state } = await getPage(db, actor, page);
    return {
      words,
      what: draft
        ? 'This is your draft. Visitors do not see it.'
        : state === 'shown'
          ? 'There is no draft. This is what visitors see.'
          : 'Visitors do not see it.',
    };
  } catch (error) {
    if (error instanceof WebsiteError) return null;
    throw error;
  }
}
