import { EventPicture, EventTime } from '@/app/event-parts';
import { audienceNames, audienceOf, audienceWords } from '@/app/event-words';
import { formatDate } from '@/app/format';
import {
  certificatesOpen,
  eligibilityOpen,
  mostPlaces,
  toLagosInput,
  type EventView,
} from '@/modules/education';
import { Field, SelectField, TextAreaField } from '@/ui/field';
import { Alert } from '@/ui/status';
import { Fact } from '../../membership/members/request-card';

export const Reason = ({
  hint,
  label = 'Reason',
  name = 'reason',
}: {
  hint?: string;
  label?: string;
  name?: string;
}) => (
  <TextAreaField label={label} hint={hint} name={name} minLength={5} maxLength={1000} required />
);

type Shown = Pick<
  EventView,
  'startsAt' | 'endsAt' | 'hostName' | 'capacity' | 'description' | 'imageAlt'
>;

/** The parts of an event that can still change after it is published. */
export function Practical({
  id,
  event,
  change = false,
}: {
  id: string;
  event: Shown;
  change?: boolean;
}) {
  return (
    <>
      <Fact label="When" wide>
        <EventTime startsAt={event.startsAt} endsAt={event.endsAt} />
      </Fact>
      <Fact label="Host">{event.hostName ?? 'Not filled in yet'}</Fact>
      <Fact label="Places">{event.capacity ?? 'Not filled in yet'}</Fact>
      <Fact label="Description" wide>
        <span className="whitespace-pre-line">{event.description ?? 'Not filled in yet'}</span>
      </Fact>
      <Fact label="Picture" wide>
        {event.imageAlt ? (
          <span className="grid gap-2">
            <EventPicture id={id} alt={event.imageAlt} change={change} />
            <span>Described as: {event.imageAlt}</span>
          </span>
        ) : (
          'None'
        )}
      </Fact>
    </>
  );
}

/** Everything that an approval covers. */
export function EventFacts({ event }: { event: EventView }) {
  return (
    <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
      <Practical id={event.id} event={event} />
      <Fact label="Who can see it">{audienceWords(event)}</Fact>
      <Fact label="Attendance rule">
        {event.rule
          ? `${event.rule.name}, version ${event.rule.version}: at least ${event.rule.minutes} minutes`
          : 'None. ICF Nigeria has not decided one (D11), so this event promises no certificate.'}
      </Fact>
      <Fact label="Joining details">{event.joiningReady ? 'Added' : 'Not added yet'}</Fact>
      {event.publishedAt && <Fact label="People with a place">{event.taken}</Fact>}
      {event.publishedAt && <Fact label="Published">{formatDate(event.publishedAt)}</Fact>}
      {event.cancelReason && (
        <Fact label="Why it was cancelled" wide>
          {event.cancelReason}
        </Fact>
      )}
    </dl>
  );
}

export function PracticalFields({ event, required }: { event?: Shown; required: boolean }) {
  const later = required ? '' : ' Needed before you send it.';
  return (
    <>
      <Field
        label="Starts, in Lagos time"
        name="startsAt"
        type="datetime-local"
        defaultValue={event && toLagosInput(event.startsAt)}
        required
      />
      <Field
        label="Ends, in Lagos time"
        name="endsAt"
        type="datetime-local"
        defaultValue={event && toLagosInput(event.endsAt)}
        required
      />
      <Field
        label="Host"
        hint={`As people will read it.${later}`}
        name="hostName"
        minLength={2}
        maxLength={120}
        defaultValue={event?.hostName ?? ''}
        required={required}
      />
      <TextAreaField
        label="Description"
        hint={`Do not mention CCE or learning credit.${later}`}
        name="description"
        minLength={10}
        maxLength={5000}
        rows={6}
        defaultValue={event?.description ?? ''}
        required={required}
      />
      <Field
        label="Number of places"
        hint={`At most ${mostPlaces}. Registration closes when they are taken.${later}`}
        name="capacity"
        type="number"
        min={1}
        max={mostPlaces}
        defaultValue={event?.capacity ?? ''}
        required={required}
      />
    </>
  );
}

export function DraftFields({
  event,
  rules,
}: {
  event?: EventView;
  rules: { id: string; name: string; version: number; minutes: number }[];
}) {
  const audience = event ? (audienceOf(event) ?? '') : '';
  return (
    <>
      {event && <input type="hidden" name="event" value={event.id} />}
      <Field
        label="Title"
        name="title"
        minLength={3}
        maxLength={150}
        defaultValue={event?.title}
        autoComplete="off"
        required
      />
      <PracticalFields event={event} required={false} />
      <SelectField
        key={audience}
        label="Who can see it and register"
        hint="The approver decides whether this is right. Needed before you send it."
        name="audience"
        defaultValue={audience}
      >
        <option value="">Not chosen yet</option>
        {Object.entries(audienceNames).map(([value, name]) => (
          <option key={value} value={value}>
            {name}
          </option>
        ))}
      </SelectField>
      {rules.length > 0 ? (
        <SelectField
          key={event?.attendanceRuleId ?? 'none'}
          label="Attendance rule"
          name="rule"
          defaultValue={event?.attendanceRuleId ?? ''}
        >
          <option value="">None</option>
          {rules.map((rule) => (
            <option key={rule.id} value={rule.id}>
              {rule.name}, version {rule.version}: at least {rule.minutes} minutes
            </option>
          ))}
        </SelectField>
      ) : (
        <p>
          Attendance rules for certificates appear here once ICF Nigeria has decided them (D11).
        </p>
      )}
    </>
  );
}

export const Away = () => (
  <TextAreaField
    label="Why you stand in for the Membership Director"
    name="away"
    minLength={5}
    maxLength={1000}
    rows={2}
    required
  />
);

export const PracticeNote = () => (
  <Alert tone="warning" title="This is a practice Zoom">
    It is part of this test copy of the portal. Nothing reaches the real Zoom.
  </Alert>
);

export const EligibilityClosed = () =>
  !eligibilityOpen() && (
    <Alert tone="info" title="Deciding who qualifies is closed">
      It opens once ICF Nigeria has decided how long someone must attend, and who approves (D11).
    </Alert>
  );

export const CertificatesClosed = () =>
  !certificatesOpen() && (
    <Alert tone="info" title="Certificates are closed">
      They open once ICF Nigeria has decided the wording, the signature and who approves (D11, D22).
    </Alert>
  );

/** An ordinary link: the answer is a download that names an invented person. */
export const Sample = ({ of, id, name }: { of: 'design' | 'list'; id: string; name: string }) => (
  <a
    href={`/api/certificate-sample?${of}=${id}`}
    className="text-indigo inline-block py-1 font-semibold underline underline-offset-4"
  >
    Download a sample
    <span className="sr-only"> of {name}</span>
  </a>
);
