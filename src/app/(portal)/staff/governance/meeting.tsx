import Link from 'next/link';
import { ActionForm } from '@/app/action-form';
import { DownloadButton } from '@/app/files/download-button';
import { UploadForm } from '@/app/files/upload-form';
import { formatTime } from '@/app/format';
import {
  decisionStatusNames,
  decisionStatusTones,
  minutesAudienceNames,
  minutesStateNames,
  minutesStateTones,
} from '@/app/record-words';
import {
  getMinutes,
  listDecisionsOf,
  listFreePapers,
  listOpenings,
  listPossibleOwners,
  type MinutesView,
} from '@/modules/governance';
import { getDatabase } from '@/platform/database/client';
import { decide, type Actor } from '@/platform/permissions/policy';
import { Card } from '@/ui/card';
import { Field, SelectField } from '@/ui/field';
import { PageState } from '@/ui/page-state';
import { Alert, Chip } from '@/ui/status';
import { Table } from '@/ui/table';
import { day, Fact } from '../membership/members/request-card';
import {
  closeToBoardAction,
  decideMinutesAction,
  saveMinutesAction,
  submitMinutesAction,
  withdrawMinutesAction,
} from './actions';
import { link, Reason } from './parts';

type Files = Awaited<ReturnType<typeof listFreePapers>>;
type Version = MinutesView['latest'];
const path = '/staff/governance';

export async function Meeting({ actor, id }: { actor: Actor; id: string }) {
  const db = getDatabase();
  const found = await getMinutes(db, actor, id);
  const back = (
    <p>
      <Link href={path} className={link}>
        All minutes
      </Link>
    </p>
  );
  if (!found)
    return (
      <>
        {back}
        <h1 className="text-title">Minutes</h1>
        <PageState kind="empty" title="There are no such minutes for you to read" />
      </>
    );
  const { latest, shared } = found;
  const may = (permission: Parameters<typeof decide>[1]) => decide(actor, permission) === 'allowed';
  const writes = may('minutes:prepare');
  const decisions = await listDecisionsOf(db, actor, id);
  const files = writes ? await listFreePapers(db, actor) : [];
  const openings = may('audit:view') ? await listOpenings(db, actor, id) : null;
  const hidden = (
    <>
      <input type="hidden" name="minutes" value={id} />
      <input type="hidden" name="version" value={latest.versionId} />
    </>
  );
  return (
    <>
      {back}
      <h1 className="text-title wrap-anywhere">{latest.title}</h1>
      <Card
        title={`${found.reference}, version ${latest.version}`}
        status={
          <Chip tone={minutesStateTones[latest.state]}>{minutesStateNames[latest.state]}</Chip>
        }
      >
        <VersionFacts version={latest} />
      </Card>

      {shared ? (
        <Card title="What the Board can read" status={<Chip tone="info">Open to the Board</Chip>}>
          <p className="mb-5 max-w-prose">
            The Board can read version {shared.version} and its attachments that are not private.
          </p>
          {may('minutes:close') && (
            <ActionForm action={closeToBoardAction} submit="Close it to the Board" variant="danger">
              <input type="hidden" name="minutes" value={id} />
              <p>This works at once. Only a new approved version can open it again.</p>
              <Reason />
            </ActionForm>
          )}
        </Card>
      ) : (
        <Alert tone="info" title="The Board cannot read these minutes">
          {latest.audience === 'board' && latest.state !== 'approved'
            ? 'It can once this version is approved.'
            : 'To open them, save a new version for the Board and have it approved.'}
        </Alert>
      )}

      {latest.state === 'waiting' && may('minutes:approve') && (
        <Card title="Your decision">
          {found.hadAHand ? (
            <p>You had a part in these minutes, so someone else must decide.</p>
          ) : (
            <ActionForm action={decideMinutesAction} submit="Record the decision">
              {hidden}
              <p>
                Read the document and its attachments first. Your decision also covers who can read
                them: {minutesAudienceNames[latest.audience]}.
              </p>
              <SelectField label="Decision" name="decision" defaultValue="" required>
                <option value="" disabled>
                  Choose
                </option>
                <option value="approved">Approve this version</option>
                <option value="returned">Return it for changes</option>
              </SelectField>
              <Reason />
            </ActionForm>
          )}
        </Card>
      )}
      {latest.state === 'waiting' && writes && (
        <Card title="Who decides">
          <div className="mb-5">
            <WhoDecides deciders={found.deciders} self={actor.userId} />
          </div>
          <ActionForm action={withdrawMinutesAction} submit="Withdraw it" variant="secondary">
            {hidden}
          </ActionForm>
        </Card>
      )}
      {latest.state === 'draft' && writes && (
        <Card title="Send for approval">
          <ActionForm action={submitMinutesAction} submit="Send for approval">
            {hidden}
            <p>The President reads exactly what is shown above, then decides.</p>
            <Reason hint="What the President should know." />
          </ActionForm>
        </Card>
      )}

      <Table
        caption="Decisions taken at this meeting"
        rows={decisions}
        rowKey={(row) => row.id}
        empty="None recorded"
        columns={[
          {
            header: 'Decision',
            cell: (row) => (
              <Link href={`${path}/decisions?decision=${row.reference}`} className={link}>
                {row.reference}
              </Link>
            ),
          },
          { header: 'Summary', cell: (row) => row.summary },
          {
            header: 'Status',
            cell: (row) => (
              <Chip tone={decisionStatusTones[row.status]}>{decisionStatusNames[row.status]}</Chip>
            ),
          },
        ]}
      />

      <Card title="Versions and approvals">
        <ol className="divide-line divide-y">
          {found.versions.map((version) => (
            <li key={version.versionId} className="grid gap-3 py-4 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-center gap-3">
                <h3 className="text-ink font-bold">Version {version.version}</h3>
                <Chip tone={minutesStateTones[version.state]}>
                  {minutesStateNames[version.state]}
                </Chip>
              </div>
              <History version={version} />
              {version !== latest && (
                <details>
                  <summary className="text-indigo min-h-11 cursor-pointer py-2 font-semibold underline">
                    Read version {version.version}
                  </summary>
                  <div className="pt-3">
                    <VersionFacts version={version} />
                  </div>
                </details>
              )}
            </li>
          ))}
        </ol>
      </Card>

      {writes && latest.state !== 'waiting' && (
        <>
          <PaperUpload files={files} />
          <MinutesForm
            files={files}
            owners={await listPossibleOwners(db, actor)}
            self={actor.userId}
            before={latest}
            id={id}
          />
        </>
      )}
      {openings && (
        <Table
          caption="Who opened these papers, newest first"
          rows={openings}
          rowKey={(row) => String(row.id)}
          empty="Nobody yet"
          columns={[
            { header: 'Person', cell: (row) => row.by },
            { header: 'File', cell: (row) => row.file },
            { header: 'When', cell: (row) => formatTime(row.at) },
            { header: 'Result', cell: (row) => (row.refused ? 'Refused' : 'Downloaded') },
          ]}
        />
      )}
    </>
  );
}

/** Nobody who wrote or sent the minutes counts here. */
function WhoDecides({ deciders, self }: { deciders: MinutesView['deciders']; self: string }) {
  const { presidents, others } = deciders;
  if (!presidents.length && !others.length)
    return (
      <Alert tone="warning" title="Nobody can approve this now">
        It needs a President, Membership Director or Secretary who did not write or send it.
      </Alert>
    );
  return (
    <div className="grid max-w-prose gap-3">
      <p>
        {presidents.length
          ? 'The President. While they are away, the Membership Director or a Secretary who did not write or send it can stand in.'
          : 'The President cannot: they had a part in these minutes, or nobody holds the office. The Membership Director or a Secretary who did not write or send it decides instead.'}
      </p>
      {others.includes(self) && (
        <p>
          <Link href="/staff/minutes" className={link}>
            Decide in the President&apos;s place
          </Link>
        </p>
      )}
    </div>
  );
}

function History({ version }: { version: Version }) {
  const steps = [
    { what: 'Saved', by: version.draftedBy, at: version.draftedAt, why: version.note },
    { what: 'Sent for approval', by: version.askedBy, at: version.askedAt, why: version.askReason },
    { what: 'Withdrawn', by: null, at: version.withdrawnAt, why: null },
    {
      what: version.decision === 'approved' ? 'Approved' : 'Returned',
      by: version.decidedBy,
      at: version.decidedAt,
      why: version.decideReason,
    },
    {
      what: 'Closed to the Board',
      by: version.closedBy,
      at: version.closedAt,
      why: version.closeReason,
    },
  ];
  return (
    <ul className="grid gap-2">
      {steps.map(
        ({ what, by, at, why }) =>
          at && (
            <li key={what}>
              <p className="wrap-anywhere">
                <strong className="text-ink">{what}</strong>
                {why && `: ${why}`}
              </p>
              <p className="text-muted text-sm">
                {by && `${by}, `}
                {formatTime(at)}
              </p>
            </li>
          ),
      )}
    </ul>
  );
}

function VersionFacts({ version }: { version: Version }) {
  const name = `version ${version.version}`;
  return (
    <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
      <Fact label="Meeting" wide>
        {version.title}
      </Fact>
      <Fact label="Held on">{day(version.heldOn)}</Fact>
      <Fact label="Owner">{version.owner}</Fact>
      <Fact label="Who can read it">{minutesAudienceNames[version.audience]}</Fact>
      <Fact label="Minutes">
        <DownloadButton fileId={version.fileId} name={`the minutes, ${name}`} />
      </Fact>
      <Fact label="Attachments" wide>
        {version.papers.length === 0
          ? 'None'
          : version.papers.map((paper) => (
              <div key={paper.fileId} className="flex flex-wrap items-center gap-3 py-1.5">
                <span>{paper.label}</span>
                {paper.isPrivate && <Chip tone="neutral">Private: never shown to the Board</Chip>}
                <DownloadButton fileId={paper.fileId} name={`${paper.label}, ${name}`} />
              </div>
            ))}
      </Fact>
    </dl>
  );
}

export function PaperUpload({ files }: { files: Files }) {
  const checking = files.filter((file) => file.status === 'pending').length;
  return (
    <Card title="Send a file">
      <div className="grid gap-5">
        <p className="max-w-prose">
          For the minutes or an attachment. Nobody else can open a file before you use it below.
        </p>
        <UploadForm kind="minutes" />
        <p>
          Ready to use: {files.filter((file) => file.status === 'clean').length}.
          {checking > 0 && ` Still being checked: ${checking}. Load the page again in a minute.`}
        </p>
      </div>
    </Card>
  );
}

export function MinutesForm({
  files,
  owners,
  self,
  before,
  id,
}: {
  files: Files;
  owners: { id: string; name: string }[];
  self: string;
  before?: Version;
  id?: string;
}) {
  const ready = files
    .filter((file) => file.status === 'clean')
    .map((file) => (
      <option key={file.id} value={file.id}>
        {file.name}, sent {formatTime(file.at)}
      </option>
    ));
  // Someone who has left can stay the owner of what they already own.
  const people =
    before && !owners.some((person) => person.id === before.ownerId)
      ? [...owners, { id: before.ownerId, name: `${before.owner} (no office now)` }]
      : owners;
  return (
    <Card title={before ? 'Save a new version' : 'The record'}>
      <ActionForm
        key={before?.versionId ?? 'new'}
        action={saveMinutesAction}
        submit={before ? 'Save the new version' : 'Save the draft'}
      >
        {before && (
          <>
            <input type="hidden" name="minutes" value={id} />
            <input type="hidden" name="base" value={before.versionId} />
            <p>Version {before.version} stays as it is.</p>
          </>
        )}
        <Field
          label="Meeting"
          hint="Such as: Board meeting, December. Leave out the names of members."
          name="title"
          minLength={3}
          maxLength={150}
          autoComplete="off"
          defaultValue={before?.title}
          required
        />
        <Field label="Held on" name="heldOn" type="date" defaultValue={before?.heldOn} required />
        <SelectField
          label="Owner"
          hint="Who answers for these minutes. It gives no access."
          name="owner"
          defaultValue={before?.ownerId ?? self}
          required
        >
          {people.map((person) => (
            <option key={person.id} value={person.id}>
              {person.name}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Who can read it"
          hint="The approval covers this too."
          name="audience"
          defaultValue={before?.audience ?? 'officers'}
          required
        >
          {Object.entries(minutesAudienceNames).map(([value, name]) => (
            <option key={value} value={value}>
              {name}
            </option>
          ))}
        </SelectField>
        <SelectField label="Minutes" name="file" defaultValue="" required={!before}>
          <option value="" disabled={!before}>
            {before ? 'Keep the present document' : 'Choose'}
          </option>
          {ready}
        </SelectField>
        {before?.papers.map((paper) => (
          <SelectField
            key={paper.fileId}
            label={`Attachment: ${paper.label}`}
            name={`use:${paper.fileId}`}
            defaultValue={paper.isPrivate ? 'private' : 'shared'}
          >
            <option value="private">Keep it, private</option>
            <option value="shared">Keep it, for everyone who can read the minutes</option>
            <option value="remove">Leave it out of the new version</option>
          </SelectField>
        ))}
        <SelectField label="Add an attachment" name="attach" defaultValue="">
          <option value="">None</option>
          {ready}
        </SelectField>
        <Field
          label="Name of the new attachment"
          hint="Needed if you add one."
          name="attachLabel"
          maxLength={100}
          autoComplete="off"
        />
        <SelectField
          label="Who can read the new attachment"
          name="attachUse"
          defaultValue="private"
        >
          <option value="private">Secretary and President only</option>
          <option value="shared">Everyone who can read the minutes</option>
        </SelectField>
        {before && <Reason label="What changed, and why" name="note" />}
      </ActionForm>
    </Card>
  );
}
