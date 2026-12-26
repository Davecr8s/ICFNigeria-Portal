import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ActionForm } from '@/app/action-form';
import { formatDate, formatTime } from '@/app/format';
import { accessTo, labelOf } from '@/app/routes';
import { getAccessOverview, requestableRoles } from '@/modules/governance';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { recentlyConfirmed } from '@/platform/permissions/policy';
import { roleNames } from '@/platform/permissions/roles';
import { buttonClass } from '@/ui/button';
import { Card } from '@/ui/card';
import { Field, SelectField, TextAreaField } from '@/ui/field';
import { PageState } from '@/ui/page-state';
import { Chip } from '@/ui/status';
import {
  decideAction,
  removeRoleAction,
  requestResetAction,
  requestRoleAction,
  reviewRemovalAction,
} from './actions';

export const metadata: Metadata = { title: labelOf('/staff/access') };

const period = (startsAt: Date | null, endsAt: Date | null) =>
  `From ${startsAt ? formatDate(startsAt) : 'approval'}${endsAt ? ` until ${formatDate(new Date(endsAt.getTime() - 1))}` : ', no end date'}`;

function Reason({ id }: { id: string }) {
  return (
    <TextAreaField
      id={`reason-${id}`}
      label="Reason"
      name="reason"
      rows={2}
      minLength={5}
      maxLength={500}
      required
    />
  );
}

/** Keeps a form out of the way until it is wanted. */
function Reveal({ label, about, children }: { label: string; about: string; children: ReactNode }) {
  return (
    <details>
      <summary className="text-indigo min-h-11 cursor-pointer py-2 font-semibold underline">
        {label}
        <span className="sr-only"> {about}</span>
      </summary>
      <div className="pt-3">{children}</div>
    </details>
  );
}

export default async function StaffAccessPage() {
  const actor = await requirePermission(...accessTo('/staff/access'));
  const { people, requests, removals, canChange } = await getAccessOverview(getDatabase(), actor);
  const ready = recentlyConfirmed(actor);

  return (
    <>
      <h1 className="text-title">{labelOf('/staff/access')}</h1>
      <p className="max-w-prose">
        The President and the Secretary give access together: one asks and the other approves.
        Either can remove access at once. When it concerns the President or the Secretary, the super
        admin approves instead.
      </p>
      {!ready && (
        <PageState
          kind="pending"
          title="Confirm it is you to make changes"
          action={
            <Link href="/account/confirm?next=/staff/access" className={buttonClass()}>
              Confirm
            </Link>
          }
        >
          You can read this page now.
        </PageState>
      )}

      <Card title="Waiting for a decision">
        {requests.length === 0 && <p>Nothing is waiting.</p>}
        <ul className="divide-line divide-y">
          {requests.map((request) => (
            <li key={request.id} className="grid gap-3 py-4 first:pt-0 last:pb-0">
              <div>
                <p className="text-ink font-semibold">
                  {request.name}:{' '}
                  {request.role ? roleNames[request.role] : 'reset two-step verification'}
                </p>
                <p className="wrap-anywhere">{request.email}</p>
                {request.role && <p>{period(request.startsAt, request.endsAt)}</p>}
                <p className="wrap-anywhere">Reason: {request.reason}</p>
                <p className="text-muted text-sm">
                  Asked by {request.requestedBy}, {formatTime(request.createdAt)}
                </p>
              </div>
              {!request.canDecide ? (
                <p className="text-muted">
                  Waiting for the {request.aboutOfficer ? 'super admin' : 'other officer'}.
                </p>
              ) : (
                ready && (
                  <ActionForm
                    action={decideAction}
                    submit="Record decision"
                    about={`on ${request.name}, ${request.role ? roleNames[request.role] : 'two-step reset'}`}
                  >
                    <input type="hidden" name="requestId" value={request.id} />
                    <SelectField
                      id={`decision-${request.id}`}
                      label="Decision"
                      name="decision"
                      defaultValue=""
                      required
                    >
                      <option value="" disabled>
                        Choose
                      </option>
                      <option value="approved">Approve</option>
                      <option value="returned">Return without approving</option>
                    </SelectField>
                    <Reason id={request.id} />
                  </ActionForm>
                )
              )}
            </li>
          ))}
        </ul>
      </Card>

      {removals.length > 0 && (
        <Card title="Removals to review">
          <ul className="divide-line divide-y">
            {removals.map((removal) => (
              <li key={removal.assignmentId} className="grid gap-3 py-4 first:pt-0 last:pb-0">
                <div>
                  <p className="text-ink font-semibold">
                    {removal.name}: {roleNames[removal.role]}
                  </p>
                  <p className="wrap-anywhere">Reason: {removal.reason}</p>
                  <p className="text-muted text-sm">
                    Removed by {removal.removedBy}, {formatTime(removal.removedAt!)}
                  </p>
                </div>
                {!removal.canReview ? (
                  <p className="text-muted">
                    Waiting for the {removal.aboutOfficer ? 'super admin' : 'other officer'}.
                  </p>
                ) : (
                  ready && (
                    <ActionForm
                      action={reviewRemovalAction}
                      submit="I have reviewed this"
                      about={`${removal.name}, ${roleNames[removal.role]}`}
                    >
                      <input type="hidden" name="assignmentId" value={removal.assignmentId} />
                    </ActionForm>
                  )
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {ready && canChange && (
        <Card title="Ask for a new role">
          <ActionForm action={requestRoleAction} submit="Send for approval">
            <Field label="Name" name="name" autoComplete="off" maxLength={120} required />
            <Field
              label="Email"
              hint="Their own address. Shared addresses are not allowed."
              name="email"
              type="email"
              autoComplete="off"
              required
            />
            <SelectField label="Role" name="role" defaultValue="" required>
              <option value="" disabled>
                Choose
              </option>
              {requestableRoles.map((role) => (
                <option key={role} value={role}>
                  {roleNames[role]}
                </option>
              ))}
            </SelectField>
            <Field
              label="Start date"
              hint="Leave empty to start on approval."
              name="startsOn"
              type="date"
            />
            <Field label="Last day" hint="Leave empty for no end date." name="endsOn" type="date" />
            <Reason id="new" />
          </ActionForm>
        </Card>
      )}

      <Card title="Current access">
        <ul className="divide-line divide-y">
          {people.map((person) => (
            <li key={person.assignmentId} className="grid gap-2 py-4 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-ink font-semibold">
                    {person.name}: {roleNames[person.role]}
                  </p>
                  <p className="wrap-anywhere">{person.email}</p>
                  <p className="text-muted text-sm">{period(person.startsAt, person.endsAt)}</p>
                </div>
                <Chip tone={person.twoStep ? 'success' : 'warning'}>
                  {person.twoStep ? 'Two-step on' : 'Two-step not set up'}
                </Chip>
              </div>
              {ready && canChange && person.userId !== actor.userId && (
                <div className="flex flex-wrap gap-x-6">
                  <Reveal label="Remove access" about={person.name}>
                    <ActionForm
                      action={removeRoleAction}
                      submit="Remove now"
                      about={person.name}
                      variant="danger"
                    >
                      <input type="hidden" name="assignmentId" value={person.assignmentId} />
                      <p>They will be signed out everywhere at once.</p>
                      <Reason id={`remove-${person.assignmentId}`} />
                    </ActionForm>
                  </Reveal>
                  {person.twoStep && (
                    <Reveal label="Lost phone and codes" about={person.name}>
                      <ActionForm
                        action={requestResetAction}
                        submit="Ask for a reset"
                        about={person.name}
                      >
                        <input type="hidden" name="userId" value={person.userId} />
                        <p>Check who is asking by phone or in person first.</p>
                        <Reason id={`reset-${person.assignmentId}`} />
                      </ActionForm>
                    </Reveal>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
