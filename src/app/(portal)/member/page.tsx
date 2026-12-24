import type { Metadata } from 'next';
import Link from 'next/link';
import { accessTo, labelOf } from '@/app/routes';
import { chapterStatusNames, getOwnRecord } from '@/modules/identity';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { buttonClass } from '@/ui/button';
import { Card } from '@/ui/card';
import { PageState } from '@/ui/page-state';
import { StatusList } from '@/ui/status-list';

export const metadata: Metadata = { title: labelOf('/member') };

export default async function MemberPage() {
  const actor = await requirePermission(...accessTo('/member'));
  const record = await getOwnRecord(getDatabase(), actor);
  return (
    <>
      <h1 className="text-title">{labelOf('/member')}</h1>
      {record && (
        <Card title="Your membership">
          <p className="wrap-anywhere">
            Chapter status: <strong>{chapterStatusNames[record.status]}</strong>
            {record.chapterId && `. Chapter ID: ${record.chapterId}`}
          </p>
        </Card>
      )}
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
