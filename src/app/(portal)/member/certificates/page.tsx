import type { Metadata } from 'next';
import { requirePermission, requireStanding } from '@/platform/auth/access';
import { PageState } from '@/ui/page-state';
import { accessTo, labelOf } from '@/app/routes';

export const metadata: Metadata = { title: labelOf('/member/certificates') };

export default async function CertificatesPage() {
  const actor = await requirePermission(...accessTo('/member/certificates'));
  await requireStanding(actor, 'current');
  return (
    <>
      <h1 className="text-title">{labelOf('/member/certificates')}</h1>
      <PageState kind="notOpen" title="Not open yet">
        Certificates issued to you will appear here.
      </PageState>
    </>
  );
}
