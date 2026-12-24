import type { Metadata } from 'next';
import { requirePermission } from '@/platform/auth/access';
import { Message, Shell } from '@/ui/shell';
import { SignOutButton } from '../sign-out-button';

export const metadata: Metadata = { title: 'Your membership' };

export default async function MemberPage() {
  await requirePermission('member_area:view');
  return (
    <Shell actions={<SignOutButton />}>
      <Message title="Your membership">
        <p>You are signed in. Membership services have not opened yet.</p>
      </Message>
    </Shell>
  );
}
