import type { Metadata } from 'next';
import { requirePermission, requireStanding } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { certificatesOpen, listOwnCertificates } from '@/modules/education';
import { CertificateCard } from '@/app/certificate-card';
import { DownloadButton } from '@/app/files/download-button';
import { PageState } from '@/ui/page-state';
import { accessTo, labelOf } from '@/app/routes';

export const metadata: Metadata = { title: labelOf('/member/certificates') };

export default async function CertificatesPage() {
  const actor = await requirePermission(...accessTo('/member/certificates'));
  await requireStanding(actor, 'current');
  const certificates = await listOwnCertificates(getDatabase(), actor);
  return (
    <>
      <h1 className="text-title">{labelOf('/member/certificates')}</h1>
      {certificates.length > 0 ? (
        certificates.map((one) => (
          <CertificateCard key={one.id} certificate={one}>
            {one.fileId && (
              <DownloadButton fileId={one.fileId} name={`certificate ${one.number}`} />
            )}
          </CertificateCard>
        ))
      ) : certificatesOpen() ? (
        <PageState kind="empty" title="You have no certificates yet">
          A certificate appears here once ICF Nigeria has approved who qualifies.
        </PageState>
      ) : (
        <PageState kind="notOpen" title="Not open yet">
          Certificates issued to you will appear here.
        </PageState>
      )}
    </>
  );
}
