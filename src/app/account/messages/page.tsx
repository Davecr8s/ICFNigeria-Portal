import type { Metadata } from 'next';
import Link from 'next/link';
import { ActionForm } from '@/app/action-form';
import { formatTime } from '@/app/format';
import { PageShell } from '@/app/page-shell';
import { getInbox, inboxSize, openOwnNotice } from '@/modules/notifications';
import { requireActor } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { Card } from '@/ui/card';
import { PageState } from '@/ui/page-state';
import { Chip } from '@/ui/status';
import { AccountActions } from '../account-actions';
import { markMessagesReadAction } from './actions';

export const metadata: Metadata = { title: 'Messages' };

const link = 'text-indigo inline-block py-1 font-semibold underline underline-offset-4';

export default async function MessagesPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requireActor();
  const wanted = (await searchParams)?.notice;
  if (wanted) {
    const notice = await openOwnNotice(getDatabase(), actor, wanted);
    const back = (
      <Link href="/account/messages" className={link}>
        All messages
      </Link>
    );
    return (
      <PageShell actions={<AccountActions />}>
        <div className="gap-stack mx-auto grid max-w-3xl">
          {notice ? (
            <>
              {back}
              <h1 className="text-title wrap-anywhere">{notice.title}</h1>
              <Card title="Notice from ICF Nigeria">
                <p className="max-w-prose wrap-anywhere whitespace-pre-line">{notice.body}</p>
                <p className="text-muted mt-4 text-sm">{formatTime(notice.sentAt)}</p>
              </Card>
            </>
          ) : (
            <>
              <h1 className="text-title">Messages</h1>
              <PageState kind="empty" title="This notice is not open to you" action={back} />
            </>
          )}
        </div>
      </PageShell>
    );
  }
  const messages = await getInbox(getDatabase(), actor);
  return (
    <PageShell actions={<AccountActions />}>
      <div className="gap-stack mx-auto grid max-w-3xl">
        <h1 className="text-title">Messages</h1>
        <p>
          About your account, membership, applications and files. The portal sends no news or
          marketing.
        </p>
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
                      {message.notice && (
                        // Opening it marks it as read, so it is never opened in advance.
                        <Link
                          href={`/account/messages?notice=${message.id}`}
                          prefetch={false}
                          className={`${link} wrap-anywhere`}
                        >
                          {message.notice}
                        </Link>
                      )}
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
