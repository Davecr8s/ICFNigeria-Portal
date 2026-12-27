import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ActionForm } from '@/app/action-form';
import { UploadForm } from '@/app/files/upload-form';
import { PrivacyNote } from '@/app/privacy-note';
import { accessTo, labelOf } from '@/app/routes';
import {
  applicationsOpen,
  countries,
  credentials,
  declarationWords,
  documentKinds,
  documentLimit,
  getOwnApplication,
  getOwnName,
  incompleteSteps,
  needsDocument,
  steps,
  type Step,
} from '@/modules/membership';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { uploadsReady } from '@/platform/files/upload';
import { buttonClass } from '@/ui/button';
import { Card } from '@/ui/card';
import { Checkbox, SelectField, TextAreaField } from '@/ui/field';
import { PageState } from '@/ui/page-state';
import { Alert } from '@/ui/status';
import { StepProgress } from '@/ui/step-progress';
import { addDocumentAction, submitApplicationAction } from '../actions';
import { AnswerList } from '../answers';
import { DocumentList } from '../documents';
import { problemMessages } from '../messages';
import { RefreshWhileChecking } from './refresh';
import { AboutForm, CoachingForm, GlobalForm } from './step-forms';

export const metadata: Metadata = { title: labelOf('/application/form') };

const titles: Record<Step, string> = {
  about: 'About you',
  coaching: 'Your coaching',
  global: 'ICF Global and credential',
  documents: 'Your documents',
  review: 'Check and send',
};
const inText: Record<Step, string> = {
  about: 'about you',
  coaching: 'your coaching',
  global: 'ICF Global and credential',
  documents: 'your documents',
  review: 'check and send',
};
const stepLink = (step: Step) => `/application/form?step=${step}`;
const textLink = 'text-indigo inline-block py-1 font-semibold underline';

export default async function ApplicationFormPage({
  searchParams,
}: {
  searchParams: Promise<{ step?: string | string[] }>;
}) {
  const actor = await requirePermission(...accessTo('/application/form'));
  const own = await getOwnApplication(getDatabase(), actor);
  // A withdrawn application can be followed by a new one. Any other that was sent cannot be changed here.
  const replying = own?.status === 'information_requested';
  if (own && !replying && own.status !== 'draft' && own.status !== 'withdrawn')
    redirect('/application');
  // Closing applications does not stop anyone answering a question from Membership.
  if (!applicationsOpen() && !replying) redirect('/application');
  const draft = own && own.status !== 'withdrawn' ? own : null;
  const request = replying && own.timeline.findLast((entry) => entry.request)?.request;

  // The name was given with the email. It can still be changed here.
  const answers = draft?.answers ?? { fullName: await getOwnName(getDatabase(), actor) };
  const version = draft?.version ?? '';
  const missing = incompleteSteps(answers);
  const wanted = (await searchParams).step;
  const asked = steps.find((step) => step === wanted);
  // Later steps need the earlier ones. Without a choice, the person continues where they stopped.
  const reachable = missing[0] ? steps.indexOf(missing[0]) : steps.length - 1;
  const resume = replying
    ? 'about'
    : (missing[0] ?? (draft?.documents.length ? 'review' : 'documents'));
  const step = asked && steps.indexOf(asked) <= reachable ? asked : resume;
  const number = steps.indexOf(step) + 1;
  const previous = steps[number - 2];

  const documents = draft?.documents ?? [];
  const present = documents.filter((file) => !file.removedAt);
  const unsent = present.filter((file) => !file.sent);
  const needed = needsDocument(answers);

  // The other two were agreed when the application was first sent.
  const statements = Object.entries(declarationWords).filter(
    ([name]) => !replying || name === 'accurate',
  );

  return (
    <>
      <StepProgress steps={steps.map((one) => titles[one])} current={number} />
      <div className="grid gap-2">
        <h1 className="text-title">{titles[step]}</h1>
        {previous && (
          <p>
            <Link href={stepLink(previous)} className={textLink}>
              Back to {inText[previous]}
            </Link>
          </p>
        )}
      </div>

      {request && (
        <Alert tone="info" title="Membership asked for this">
          <p className="wrap-anywhere whitespace-pre-line">{request}</p>
        </Alert>
      )}

      {step === 'about' && (
        <AboutForm key={version} version={version} answers={answers} countries={countries} />
      )}
      {step === 'coaching' && <CoachingForm key={version} version={version} answers={answers} />}
      {step === 'global' && (
        <GlobalForm
          key={version}
          version={version}
          answers={answers}
          credentials={Object.entries(credentials)}
        />
      )}

      {step === 'documents' && (
        <>
          <p className="max-w-prose">
            {needed
              ? 'Add one document that supports your credential or ICF Global membership, such as a certificate.'
              : 'You do not need to add a document. Add one only if it helps your application.'}{' '}
            You can add up to {documentLimit}. Leave out anything we do not need, such as bank
            details.
          </p>
          <Card title="Documents added">
            <DocumentList documents={documents} editable />
          </Card>
          {present.some((file) => file.status === 'pending') && <RefreshWhileChecking />}
          {unsent.length < documentLimit && (
            <Card title="Add a document">
              {uploadsReady() ? (
                <UploadForm kind="credential" attach={addDocumentAction}>
                  <SelectField label="What does it show?" name="kind" id="document-kind" required>
                    {Object.entries(documentKinds).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </SelectField>
                </UploadForm>
              ) : (
                <PageState kind="error" title="Documents cannot be added at the moment">
                  Your answers are saved. Come back later.
                </PageState>
              )}
            </Card>
          )}
          <div className="flex flex-wrap gap-3">
            <Link href={stepLink('review')} className={buttonClass()}>
              Continue
            </Link>
            <Link href="/application" className={buttonClass('secondary')}>
              Finish later
            </Link>
          </div>
        </>
      )}

      {step === 'review' && draft && (
        <>
          <p className="max-w-prose">
            Check your answers. You cannot change them after you send your{' '}
            {replying ? 'reply' : 'application'}.
          </p>
          <Card title={titles.about}>
            <AnswerList part="about" answers={answers} />
            <Link href={stepLink('about')} className={textLink}>
              Change about you
            </Link>
          </Card>
          <Card title={titles.coaching}>
            <AnswerList part="coaching" answers={answers} />
            <Link href={stepLink('coaching')} className={textLink}>
              Change your coaching
            </Link>
          </Card>
          <Card title={titles.global}>
            <AnswerList part="global" answers={answers} />
            <Link href={stepLink('global')} className={textLink}>
              Change ICF Global and credential
            </Link>
          </Card>
          <Card title={titles.documents}>
            <DocumentList documents={documents} />
            <Link href={stepLink('documents')} className={textLink}>
              Change your documents
            </Link>
          </Card>
          <Card title={replying ? 'Send your reply' : 'Send your application'}>
            {draft.problem ? (
              <div className="grid justify-items-start gap-4">
                <Alert tone="warning" title={problemMessages[draft.problem]} />
                {draft.problem === 'being_checked' && <RefreshWhileChecking />}
                {draft.problem === 'document_needed' && (
                  <Link href={stepLink('documents')} className={buttonClass()}>
                    Add a document
                  </Link>
                )}
              </div>
            ) : (
              <div className="grid gap-5">
                <PrivacyNote />
                <ActionForm
                  action={submitApplicationAction}
                  submit={replying ? 'Send reply' : 'Send application'}
                >
                  <input type="hidden" name="version" value={version} />
                  {replying && (
                    <TextAreaField
                      label="Message to Membership (optional)"
                      name="note"
                      maxLength={2000}
                    />
                  )}
                  {statements.map(([name, { text }]) => (
                    <Checkbox key={name} name={name} label={text} required />
                  ))}
                </ActionForm>
              </div>
            )}
          </Card>
        </>
      )}
    </>
  );
}
