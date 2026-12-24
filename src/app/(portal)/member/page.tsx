import type { Metadata } from 'next';
import Link from 'next/link';
import { accessTo, labelOf } from '@/app/routes';
import { requirePermission } from '@/platform/auth/access';
import { buttonClass } from '@/ui/button';
import { Card } from '@/ui/card';
import { PageState } from '@/ui/page-state';
import { StatusList } from '@/ui/status-list';

export const metadata: Metadata = { title: labelOf('/member') };

export default async function MemberPage() {
  await requirePermission(...accessTo('/member'));
  return (
    <>
      <h1 className="text-title">{labelOf('/member')}</h1>
      <PageState
        kind="notOpen"
        title="Membership services are not open here yet"
        action={
          <Link href="/member/profile" className={buttonClass('secondary')}>
            View your profile
          </Link>
        }
      >
        Keep following ICF Nigeria&apos;s usual instructions for renewals and events.
      </PageState>
      <Card title="At a glance">
        <StatusList
          items={[
            'Membership status',
            'Next action',
            'Amount due and date',
            'Application progress',
            'Upcoming learning',
            'Profile tasks',
          ]}
          status="Not open yet"
        />
      </Card>
    </>
  );
}
