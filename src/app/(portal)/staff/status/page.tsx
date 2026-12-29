import type { Metadata } from 'next';
import { accessTo, labelOf } from '@/app/routes';
import { listStatusRequests, statusChangesOpen } from '@/modules/identity';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { Card } from '@/ui/card';
import { PageState } from '@/ui/page-state';
import { Alert } from '@/ui/status';
import { RequestCard, SettledRequests } from '../membership/members/request-card';
import { decideStatusAction, withdrawStatusAction } from './actions';

export const metadata: Metadata = { title: labelOf('/staff/status') };

export default async function StatusRequestsPage() {
  const actor = await requirePermission(...accessTo('/staff/status'));
  const { open, settled } = await listStatusRequests(getDatabase(), actor);
  return (
    <>
      <h1 className="text-title">{labelOf('/staff/status')}</h1>
      <p className="max-w-prose">
        The Membership Director or the super admin asks. You decide whether a membership is
        suspended, reopened or closed.
      </p>
      {!statusChangesOpen() && (
        <Alert tone="info" title="Status changes are closed">
          They open once ICF Nigeria has approved the rules.
        </Alert>
      )}
      {open.length === 0 && <PageState kind="empty" title="Nothing is waiting for you" />}
      {open.map((request) => (
        <RequestCard
          key={request.id}
          request={request}
          decide={decideStatusAction}
          withdraw={withdrawStatusAction}
        />
      ))}
      {settled.length > 0 && (
        <Card title="Latest decisions">
          <SettledRequests requests={settled} />
        </Card>
      )}
    </>
  );
}
