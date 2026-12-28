import type { Metadata } from 'next';
import type { ComponentType } from 'react';
import AboutPage from '@/app/(website)/about/page';
import ContactPage from '@/app/(website)/contact/page';
import FaqsPage from '@/app/(website)/faqs/page';
import CoachingWeekPage from '@/app/(website)/international-coaching-week/page';
import LeadershipPage from '@/app/(website)/leadership/page';
import DirectoryPage from '@/app/(website)/membership-directory/page';
import HomePage from '@/app/(website)/page';
import ShopPage from '@/app/(website)/shop/page';
import ProductPage from '@/app/(website)/shop/[item]/page';
import { accessTo, labelOf } from '@/app/routes';
import { SessionWatch } from '@/app/session-watch';
import { getPage, getVersion, WebsiteError, type SubjectId } from '@/modules/website';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { PageState } from '@/ui/page-state';
import { WebsiteFrame } from '@/website/frame';
import { isListId, type ListContent } from '@/website/lists/registry';
import { previewContent } from '@/website/pages/published';
import { isPageId } from '@/website/pages/registry';
import { PreviewBar } from './bar';

export const metadata: Metadata = {
  title: labelOf('/admin/preview'),
  robots: { index: false, follow: false },
};

const views: Record<SubjectId, ComponentType> = {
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
  const known = isPageId(page) || isListId(page);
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
    const { words, draft } = await getPage(db, actor, page);
    return {
      words,
      what: draft
        ? 'This is your draft. Visitors do not see it.'
        : 'There is no draft. This is what visitors see.',
    };
  } catch (error) {
    if (error instanceof WebsiteError) return null;
    throw error;
  }
}
