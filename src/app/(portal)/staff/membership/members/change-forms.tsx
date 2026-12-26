import type { ReactNode } from 'react';
import { ActionForm } from '@/app/action-form';
import { UploadForm } from '@/app/files/upload-form';
import {
  chapterStatusNames,
  invitationsOpen,
  statusChoices,
  statusChangesOpen,
  type MemberView,
  type RequestKind,
} from '@/modules/identity';
import { credentials } from '@/modules/membership';
import { decide, type Actor } from '@/platform/permissions/policy';
import { Field, SelectField, TextAreaField } from '@/ui/field';
import { cancelInviteAction, inviteMemberAction, requestChangeAction } from './actions';
import { basisNames } from './messages';

function Reveal({ label, children }: { label: string; children: ReactNode }) {
  return (
    <details className="border-line border-t pt-2">
      <summary className="text-indigo min-h-11 cursor-pointer py-2 font-semibold underline">
        {label}
      </summary>
      <div className="grid gap-4 py-3">{children}</div>
    </details>
  );
}
const Reason = ({ hint }: { hint?: string }) => (
  <TextAreaField
    label="Reason"
    hint={hint ?? 'Say what you checked and how.'}
    name="reason"
    minLength={5}
    maxLength={1000}
    required
  />
);
export const GlobalIdFields = () => (
  <>
    <Field label="ICF Global ID" name="value" maxLength={40} autoComplete="off" required />
    <Field
      label="Date of the evidence"
      hint="The day the certificate or report describes."
      name="evidenceOn"
      type="date"
      required
    />
    <Field
      label="Valid until"
      hint="Leave empty if the evidence does not say."
      name="validUntil"
      type="date"
    />
  </>
);
export const CredentialFields = () => (
  <>
    <SelectField label="Credential" name="value" defaultValue="" required>
      <option value="" disabled>
        Choose
      </option>
      {Object.entries(credentials).map(([value, label]) => (
        <option key={value} value={value}>
          {label}
        </option>
      ))}
    </SelectField>
    <Field
      label="Valid until"
      hint="Leave empty if the evidence does not say."
      name="validUntil"
      type="date"
    />
  </>
);

export const NameField = () => (
  <Field
    label="Correct full name"
    hint="As it should appear on the membership record."
    name="value"
    maxLength={120}
    autoComplete="off"
    required
  />
);

/** Every form here only asks. Another person approves before the record changes. */
export function ChangeForms({ person, actor }: { person: MemberView; actor: Actor }) {
  const can = (permission: Parameters<typeof decide>[1]) => decide(actor, permission) === 'allowed';
  const waiting = new Set(
    person.requests.filter((request) => request.open).map((request) => request.kind),
  );
  const ask = (kind: RequestKind, label: string, fields: ReactNode, note?: string) =>
    !waiting.has(kind) && (
      <Reveal key={kind} label={label}>
        {note && <p className="max-w-prose">{note}</p>}
        <UploadForm
          kind="credential"
          attach={requestChangeAction}
          optional
          submit="Ask for approval"
          added="Sent. Someone else must approve it."
        >
          <input type="hidden" name="kind" value={kind} />
          <input type="hidden" name="member" value={person.id} />
          {fields}
          <Reason />
        </UploadForm>
      </Reveal>
    );
  const steps = statusChoices(person.status);
  return (
    <div className="grid">
      {can('identity:prepare') && (
        <>
          {ask(
            'global_id',
            person.global.verified ? 'Change or renew the ICF Global ID' : 'Add an ICF Global ID',
            <GlobalIdFields />,
            'The Chapter ID stays the same.',
          )}
          {person.global.verified && ask('global_id_end', 'Remove the ICF Global ID', null)}
          {ask('credential', 'Change the credential', <CredentialFields />)}
          {ask('full_name', 'Correct the name', <NameField />)}
          {ask(
            'merge',
            'Join a duplicate to this record',
            <>
              <Field
                label="Number of the duplicate"
                hint="Its record number, or its Chapter ID."
                name="other"
                minLength={4}
                maxLength={60}
                autoComplete="off"
                required
              />
              <SelectField
                label="What shows that it is one person"
                name="basis"
                defaultValue=""
                required
              >
                <option value="" disabled>
                  Choose
                </option>
                {Object.entries(basisNames).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </SelectField>
            </>,
            'This record stays. The duplicate is closed and linked to it, and nothing is deleted. This cannot be undone.',
          )}
          {!person.accountEmail &&
            person.chapterId &&
            invitationsOpen() &&
            ask(
              'link_account',
              'Offer to an existing account',
              <Field
                label="Email of the account"
                name="value"
                type="email"
                maxLength={254}
                autoComplete="off"
                required
              />,
              'For someone who already signs in here. After approval they confirm that the record is theirs.',
            )}
          {person.accountEmail &&
            ask(
              'recover_email',
              'The member lost their email',
              <Field
                label="New email"
                name="value"
                type="email"
                maxLength={254}
                autoComplete="off"
                required
              />,
              'Use this only when they cannot sign in to change it themselves. After approval, both addresses get a message. The new one must be confirmed.',
            )}
        </>
      )}
      {can('chapter_status:request') &&
        steps.length > 0 &&
        (statusChangesOpen() ? (
          ask(
            'chapter_status',
            'Suspend, lift a suspension or close',
            <SelectField label="New Chapter status" name="value" defaultValue="" required>
              <option value="" disabled>
                Choose
              </option>
              {steps.map((status) => (
                <option key={status} value={status}>
                  {chapterStatusNames[status]}
                </option>
              ))}
            </SelectField>,
            'The President decides.',
          )
        ) : (
          <p className="border-line text-muted border-t py-3">
            Suspending, lifting a suspension and closing are not open yet. ICF Nigeria has not
            approved the rules.
          </p>
        ))}
      {can('identity:approve') &&
        !person.accountEmail &&
        person.chapterId &&
        (person.invite ? (
          <Reveal label="Cancel the invitation">
            <ActionForm
              action={cancelInviteAction}
              submit="Cancel the invitation"
              variant="secondary"
            >
              <input type="hidden" name="member" value={person.id} />
            </ActionForm>
          </Reveal>
        ) : !invitationsOpen() ? (
          <p className="border-line text-muted border-t py-3">
            Invitations are not open yet. They open after both directors have signed the totals of
            the move to the portal.
          </p>
        ) : (
          <Reveal label="Invite the member to this record">
            <p className="max-w-prose">
              They get an email, choose a password and confirm that the record is theirs.
            </p>
            <ActionForm action={inviteMemberAction} submit="Send the invitation">
              <input type="hidden" name="member" value={person.id} />
              <Field
                label="Email"
                name="email"
                type="email"
                maxLength={254}
                defaultValue={person.contactEmail ?? ''}
                autoComplete="off"
                required
              />
              <Reason hint="Say how you know that this address belongs to the member." />
            </ActionForm>
          </Reveal>
        ))}
    </div>
  );
}
