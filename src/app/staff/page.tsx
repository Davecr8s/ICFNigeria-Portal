import type { Metadata } from 'next';
import { requirePermission } from '@/platform/auth/access';
import { Message } from '@/ui/shell';
import { PageShell } from '../page-shell';
import { SignOutButton } from '../sign-out-button';
import { staffPermissions } from './permissions';

export const metadata: Metadata = { title: 'Staff workspace' };

export default async function StaffPage() {
  await requirePermission(...staffPermissions);
  return (
    <PageShell actions={<SignOutButton />}>
      <Message title="Staff workspace">
        <p>You are signed in. No workspace tools have opened yet.</p>
      </Message>
    </PageShell>
  );
}
