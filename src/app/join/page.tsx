import type { Metadata } from 'next';
import { PageState } from '@/ui/page-state';
import { JoiningSteps } from '../joining-steps';
import { PageShell } from '../page-shell';

export const metadata: Metadata = { title: 'Join' };

export default function JoinPage() {
  return (
    <PageShell>
      <h1 className="text-title mb-6">Join ICF Nigeria</h1>
      <PageState kind="notOpen" title="Applications are not open here yet">
        No application can be sent through the portal for now.
      </PageState>
      <h2 className="text-heading mt-12">How it will work</h2>
      <JoiningSteps />
    </PageShell>
  );
}
