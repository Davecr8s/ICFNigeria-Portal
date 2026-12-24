import type { Metadata } from 'next';
import { listOwnPrivacy, privacyKindNames, privacyStatusNames } from '@/modules/identity';
import { requireActor } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { Card } from '@/ui/card';
import { SelectField, TextAreaField } from '@/ui/field';
import { Chip } from '@/ui/status';
import { ActionForm } from '../../action-form';
import { formatDate } from '../../format';
import { PageShell } from '../../page-shell';
import { PrivacyNote } from '../../privacy-note';
import { AccountActions } from '../account-actions';
import { askPrivacyAction, withdrawPrivacyAction } from './actions';
import { privacyTones } from './tones';

export const metadata: Metadata = { title: 'Your privacy' };

export default async function PrivacyPage() {
  const actor = await requireActor();
  const requests = await listOwnPrivacy(getDatabase(), actor);
  return (
    <PageShell actions={<AccountActions />}>
      <div className="gap-stack mx-auto grid max-w-3xl">
        <h1 className="text-title">Your privacy</h1>
        <PrivacyNote />
        <Card title="Ask about your data">
          <div className="grid gap-5">
            <p className="max-w-prose">
              A person at ICF Nigeria reads each request and answers here. Nothing is deleted
              automatically, and some records may have to be kept.
            </p>
            <ActionForm action={askPrivacyAction} submit="Send the request">
              <SelectField label="What do you need?" name="kind" defaultValue="" required>
                <option value="" disabled>
                  Choose
                </option>
                {Object.entries(privacyKindNames).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </SelectField>
              <TextAreaField
                label="Details"
                hint="Say which information you mean. Do not include passwords, card numbers or codes."
                name="details"
                minLength={10}
                maxLength={2000}
                required
              />
            </ActionForm>
          </div>
        </Card>
        <Card title="Your requests">
          {requests.length === 0 ? (
            <p>You have not sent any.</p>
          ) : (
            <ul className="divide-line divide-y">
              {requests.map((request) => (
                <li key={request.id} className="grid justify-items-start gap-2 py-4">
                  <div className="flex w-full flex-wrap items-center justify-between gap-2">
                    <p className="text-ink font-semibold">{privacyKindNames[request.kind]}</p>
                    <Chip tone={privacyTones[request.status]}>
                      {privacyStatusNames[request.status]}
                    </Chip>
                  </div>
                  <p className="text-muted text-sm">
                    Sent {formatDate(request.createdAt)}
                    {request.settledAt && `. Settled ${formatDate(request.settledAt)}`}
                  </p>
                  <p className="wrap-anywhere whitespace-pre-line">{request.details}</p>
                  {request.answer && (
                    <p className="text-ink wrap-anywhere whitespace-pre-line">
                      <strong>Answer:</strong> {request.answer}
                    </p>
                  )}
                  {!request.settledAt && (
                    <ActionForm
                      action={withdrawPrivacyAction}
                      submit="Withdraw"
                      about={privacyKindNames[request.kind]}
                      variant="secondary"
                    >
                      <input type="hidden" name="request" value={request.id} />
                    </ActionForm>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </PageShell>
  );
}
