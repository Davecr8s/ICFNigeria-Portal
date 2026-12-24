import type { Metadata } from 'next';
import { ActionForm } from '@/app/action-form';
import { formatTime } from '@/app/format';
import { PageShell } from '@/app/page-shell';
import { getInbox, inboxSize } from '@/modules/notifications';
import { requireActor } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { Card } from '@/ui/card';
import { Chip } from '@/ui/status';
import { AccountActions } from '../account-actions';
import { markMessagesReadAction } from './actions';

export const metadata: Metadata = { title: 'Messages' };

export default async function MessagesPage() {
  const actor = await requireActor();
  const messages = await getInbox(getDatabase(), actor);
  return (
    <PageShell actions={<AccountActions />}>
      <div className="gap-stack mx-auto grid max-w-3xl">
        <h1 className="text-title">Messages</h1>
        <p>About your account, applications and files. The portal sends no news or marketing.</p>
        <Card title="Your messages">
          {messages.length === 0 ? (
            <p>You have no messages.</p>
          ) : (
            <div className="grid gap-5">
              <ul className="divide-line divide-y">
                {messages.map((message) => (
                  <li
                    key={message.id}
                    className="flex flex-wrap items-start justify-between gap-3 py-3"
                  >
                    <div className="min-w-0">
                      <p className="text-ink font-semibold">{message.heading}</p>
                      {message.fileName && <p className="wrap-anywhere">{message.fileName}</p>}
                      {message.detail && <p>{message.detail}</p>}
                      <p className="text-muted text-sm">{formatTime(message.createdAt)}</p>
                    </div>
                    {!message.readAt && <Chip tone="info">New</Chip>}
                  </li>
                ))}
              </ul>
              {messages.length === inboxSize && <p>Older messages are not shown.</p>}
              {messages.some((message) => !message.readAt) && (
                <ActionForm
                  action={markMessagesReadAction}
                  submit="Mark all as read"
                  variant="secondary"
                />
              )}
            </div>
          )}
        </Card>
      </div>
    </PageShell>
  );
}
