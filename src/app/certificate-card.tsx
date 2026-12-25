import type { ReactNode } from 'react';
import type { OwnCertificate } from '@/modules/education';
import { Card } from '@/ui/card';
import { Chip } from '@/ui/status';
import { ownCertificateNames, ownCertificateTones } from './event-words';
import { formatDate } from './format';

/** One certificate, as its owner sees it. `children` is the way to download it. */
export function CertificateCard({
  certificate: one,
  children,
}: {
  certificate: Omit<OwnCertificate, 'fileId'>;
  children?: ReactNode;
}) {
  return (
    <Card
      title={one.eventTitle}
      status={<Chip tone={ownCertificateTones[one.state]}>{ownCertificateNames[one.state]}</Chip>}
    >
      <div className="grid justify-items-start gap-4">
        <p className="wrap-anywhere">
          Certificate {one.number} for {one.name}. Event on {formatDate(one.startsAt)}, issued on{' '}
          {formatDate(one.issuedAt)}.
        </p>
        {one.replaces && <p>It takes the place of {one.replaces}.</p>}
        {one.replacedBy && <p>Use {one.replacedBy} instead.</p>}
        {one.state === 'withdrawn' && <p>It is no longer valid. Please stop using it.</p>}
        {children}
      </div>
    </Card>
  );
}
