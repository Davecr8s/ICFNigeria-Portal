import type { Metadata } from 'next';
import Link from 'next/link';
import { DownloadButton } from '@/app/files/download-button';
import { accessTo, labelOf } from '@/app/routes';
import { listMemberResources, resourcesOpen } from '@/modules/notifications';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { buttonClass } from '@/ui/button';
import { Card } from '@/ui/card';
import { PageState } from '@/ui/page-state';

const path = '/member/resources';
export const metadata: Metadata = { title: labelOf(path) };

export default async function MemberResourcesPage() {
  const actor = await requirePermission(...accessTo(path));
  const rows = await listMemberResources(getDatabase(), actor);
  const back = (
    <Link href="/member" className={buttonClass('secondary')}>
      {labelOf('/member')}
    </Link>
  );
  return (
    <>
      <h1 className="text-title">{labelOf(path)}</h1>
      {!rows ? (
        <PageState
          kind={resourcesOpen() ? 'empty' : 'notOpen'}
          title={
            resourcesOpen()
              ? 'Only members whose membership is current can open these'
              : 'Resources are not open here yet'
          }
          action={back}
        />
      ) : rows.length === 0 ? (
        <PageState kind="empty" title="There are no resources at the moment" action={back} />
      ) : (
        rows.map((row) => (
          <Card
            key={row.id}
            title={row.title}
            action={
              row.url ? (
                <a
                  href={row.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonClass('secondary')}
                >
                  Open<span className="sr-only"> {row.title}</span>
                </a>
              ) : (
                <DownloadButton fileId={row.fileId!} name={row.title} />
              )
            }
          >
            <p className="wrap-anywhere">{row.description}</p>
            {row.url && (
              <p className="text-muted text-sm wrap-anywhere">
                On another website, {new URL(row.url).hostname}. It opens in a new tab.
              </p>
            )}
          </Card>
        ))
      )}
    </>
  );
}
