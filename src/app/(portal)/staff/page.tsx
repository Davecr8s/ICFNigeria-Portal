import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { accessTo, labelOf, staffWorkspaces } from '@/app/routes';
import { requirePermission } from '@/platform/auth/access';
import { buttonClass } from '@/ui/button';
import { PageState } from '@/ui/page-state';

export const metadata: Metadata = { title: labelOf('/staff') };

export default async function StaffPage() {
  const actor = await requirePermission(...accessTo('/staff'));
  const workspaces = staffWorkspaces(actor);
  if (workspaces.length === 1) redirect(workspaces[0]!.path);
  return (
    <>
      <h1 className="text-title">{labelOf('/staff')}</h1>
      {workspaces.length > 0 ? (
        <ul className="flex flex-wrap gap-4">
          {workspaces.map(({ path, label }) => (
            <li key={path}>
              <Link href={path} className={buttonClass('secondary')}>
                {label}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <PageState kind="notOpen" title="System tools are not open yet">
          Monitoring and settings are managed outside the portal for now.
        </PageState>
      )}
    </>
  );
}
