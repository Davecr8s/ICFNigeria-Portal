import type { Metadata } from 'next';
import { requirePermission } from '@/platform/auth/access';
import { PageState } from '@/ui/page-state';
import { accessTo, labelOf } from '@/app/routes';

export const metadata: Metadata = { title: labelOf('/member/certificates') };

export default async function CertificatesPage() {
  await requirePermission(...accessTo('/member/certificates'));
  return (
    <>
      <h1 className="text-title">{labelOf('/member/certificates')}</h1>
      <PageState kind="notOpen" title="Not open yet">
        Certificates issued to you will appear here.
      </PageState>
    </>
  );
}
