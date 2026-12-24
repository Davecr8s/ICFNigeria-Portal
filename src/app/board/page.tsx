import type { Metadata } from 'next';
import { requirePermission } from '@/platform/auth/access';
import { Message, Shell } from '@/ui/shell';
import { SignOutButton } from '../sign-out-button';

export const metadata: Metadata = { title: 'Board overview' };

export default async function BoardPage() {
  await requirePermission('board_overview:view');
  return (
    <Shell actions={<SignOutButton />}>
      <Message title="Board overview">
        <p>You are signed in. Board reports have not opened yet.</p>
      </Message>
    </Shell>
  );
}
