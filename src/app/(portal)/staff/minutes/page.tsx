import type { Metadata } from 'next';
import { ActionForm } from '@/app/action-form';
import { DownloadButton } from '@/app/files/download-button';
import { formatTime } from '@/app/format';
import { minutesAudienceNames } from '@/app/record-words';
import { accessTo, labelOf } from '@/app/routes';
import { listMinutesToStandIn, minutesOpen } from '@/modules/governance';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { Card } from '@/ui/card';
import { SelectField, TextAreaField } from '@/ui/field';
import { PageState } from '@/ui/page-state';
import { Alert, Chip } from '@/ui/status';
import { standInForMinutesAction } from '../governance/actions';
import { NotOpen, Reason } from '../governance/parts';
import { day, Fact } from '../membership/members/request-card';

const path = '/staff/minutes';
export const metadata: Metadata = { title: labelOf(path) };

/** For whoever stands in for the President: what waits for a decision, and nothing else. */
export default async function MinutesApprovalsPage() {
  const actor = await requirePermission(...accessTo(path));
  if (!minutesOpen())
    return (
      <>
        <h1 className="text-title">{labelOf(path)}</h1>
        <NotOpen />
      </>
    );
  const waiting = await listMinutesToStandIn(getDatabase(), actor);
  return (
    <>
      <h1 className="text-title">{labelOf(path)}</h1>
      <Alert tone="info" title="The President decides first">
        Decide only while the President is away or had a part in the minutes. The President is told.
        You can read minutes here only while they wait, and every opening is recorded.
      </Alert>
      {waiting.length === 0 && <PageState kind="empty" title="No minutes wait for you" />}
      {waiting.map((row) => (
        <Card
          key={row.versionId}
          title={row.title}
          status={<Chip tone="warning">Waiting for approval</Chip>}
        >
          <dl className="mb-6 grid gap-x-8 gap-y-4 sm:grid-cols-2">
            <Fact label="Number">
              {row.reference}, version {row.version}
            </Fact>
            <Fact label="Held on">{day(row.heldOn)}</Fact>
            <Fact label="Owner">{row.owner}</Fact>
            <Fact label="Who can read it">{minutesAudienceNames[row.audience]}</Fact>
            <Fact label="Sent for approval">
              {row.askedBy}, {formatTime(row.askedAt)}: {row.askReason}
            </Fact>
            {row.note && <Fact label="What changed">{row.note}</Fact>}
            <Fact label="Minutes">
              <DownloadButton fileId={row.fileId} name={`the minutes of ${row.title}`} />
            </Fact>
            {row.papers.map((paper) => (
              <Fact
                key={paper.fileId}
                label={`Attachment: ${paper.label}${paper.isPrivate ? ' (private)' : ''}`}
              >
                <DownloadButton fileId={paper.fileId} name={`${paper.label}, ${row.title}`} />
              </Fact>
            ))}
          </dl>
          <ActionForm
            action={standInForMinutesAction}
            submit="Record the decision"
            about={`on ${row.title}`}
          >
            <input type="hidden" name="minutes" value={row.id} />
            <input type="hidden" name="version" value={row.versionId} />
            <p>
              Read the document and its attachments first. Your decision also covers who can read
              them.
            </p>
            <SelectField label="Decision" name="decision" defaultValue="" required>
              <option value="" disabled>
                Choose
              </option>
              <option value="approved">Approve this version</option>
              <option value="returned">Return it for changes</option>
            </SelectField>
            <Reason />
            {row.presidentCan ? (
              <TextAreaField
                label="Why you stand in for the President"
                name="away"
                minLength={5}
                maxLength={1000}
                rows={2}
                required
              />
            ) : (
              <p>The President cannot decide about these minutes, so the decision is yours.</p>
            )}
          </ActionForm>
        </Card>
      ))}
    </>
  );
}
