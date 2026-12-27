import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { getEnv } from '@/platform/config/env';
import { Button, buttonClass, type ButtonVariant } from '@/ui/button';
import { Card } from '@/ui/card';
import { colorPairs } from '@/ui/color-pairs';
import { Checkbox, Field, SelectField, TextAreaField } from '@/ui/field';
import { Navigation } from '@/ui/navigation';
import { PageShell } from '../page-shell';
import { PageState } from '@/ui/page-state';
import { Skeleton } from '@/ui/skeleton';
import { Alert, Chip } from '@/ui/status';
import { StepProgress } from '@/ui/step-progress';
import { Table, type Column } from '@/ui/table';
import { DialogDemo, FormDemo } from './demos';

export const metadata: Metadata = { title: 'Style guide' };

const sections = [
  'Logo',
  'Colour',
  'Typography',
  'Spacing',
  'Buttons',
  'Forms',
  'Status',
  'Table',
  'Queue',
  'States',
  'Cards',
  'Dialog',
  'Steps',
  'Navigation',
];
const anchor = (name: string) => `#${name.toLowerCase()}`;

const logos = [
  ['Colour on white', 'icf-nigeria', 'bg-white'],
  ['White on indigo', 'icf-nigeria-white', 'bg-indigo-dark'],
  ['White on ink', 'icf-nigeria-white', 'bg-ink'],
] as const;

const swatches = [
  ['Ink', 'bg-ink'],
  ['Emphasis', 'bg-emphasis'],
  ['Indigo', 'bg-indigo'],
  ['Indigo dark', 'bg-indigo-dark'],
  ['Cyan', 'bg-cyan'],
  ['Paper', 'bg-paper'],
  ['White', 'bg-white'],
] as const;

const spacing = [
  ['Gutter', 'w-gutter'],
  ['Stack', 'w-stack'],
  ['Section', 'w-section'],
] as const;

const buttons: [string, ButtonVariant][] = [
  ['Primary', 'primary'],
  ['Secondary', 'secondary'],
  ['Quiet', 'quiet'],
  ['Danger', 'danger'],
];
const states = ['Default', 'Hover', 'Focus', 'Active', 'Disabled'];

type Invoice = { reference: string; member: string; due: string; status: ReactNode };
const invoices: Invoice[] = [
  {
    reference: 'SAMPLE-001',
    member: 'Ada Example',
    due: '0.00',
    status: <Chip tone="success">Paid</Chip>,
  },
  {
    reference: 'SAMPLE-002',
    member: 'Bola Example-Longsurname',
    due: '1,000.00',
    status: (
      <Chip tone="warning" icon="clock">
        Part paid
      </Chip>
    ),
  },
  {
    reference: 'SAMPLE-003',
    member: 'Chidi Example',
    due: '2,000.00',
    status: <Chip tone="danger">Overdue</Chip>,
  },
];
const columns: Column<Invoice>[] = [
  { header: 'Reference', cell: (row) => row.reference },
  { header: 'Member', cell: (row) => row.member },
  { header: 'Status', cell: (row) => row.status },
  { header: 'Balance', cell: (row) => row.due, numeric: true },
];

function Section({ name, children }: { name: string; children: ReactNode }) {
  return (
    <section id={name.toLowerCase()} className="gap-stack grid min-w-0">
      <h2 className="text-title border-line border-b pb-3">{name}</h2>
      {children}
    </section>
  );
}

export default function StyleGuidePage() {
  if (getEnv().APP_ENV === 'production') notFound();
  return (
    <PageShell>
      <h1 className="font-display text-display mb-section font-black">Style guide</h1>
      <div className="grid gap-10 lg:grid-cols-[12rem_minmax(0,1fr)] lg:gap-16">
        <div className="lg:sticky lg:top-6 lg:self-start">
          <Navigation
            label="Sections"
            items={sections.map((name) => ({ label: name, href: anchor(name) }))}
          />
        </div>
        <div className="gap-section grid min-w-0">
          <Section name="Logo">
            <ul className="grid gap-4 sm:grid-cols-3">
              {logos.map(([name, file, background]) => (
                <li key={name} className="text-ink grid gap-2 font-semibold">
                  <span
                    className={`border-line rounded-panel grid place-items-center border p-8 ${background}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`/brand/${file}.png`}
                      alt="ICF Nigeria Chapter"
                      width={173}
                      height={72}
                    />
                  </span>
                  {name}
                </li>
              ))}
            </ul>
          </Section>

          <Section name="Colour">
            <ul className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {swatches.map(([name, color]) => (
                <li key={name} className="text-ink grid gap-2 font-semibold">
                  <span className={`border-line rounded-panel h-20 border ${color}`} />
                  {name}
                </li>
              ))}
            </ul>
            <Table
              caption="Approved pairs"
              columns={[
                { header: 'Use', cell: (pair) => pair.use },
                { header: 'Pair', cell: (pair) => `${pair.foreground} on ${pair.background}` },
                { header: 'Needs', cell: (pair) => (pair.kind ? '3' : '4.5'), numeric: true },
                { header: 'Contrast', cell: (pair) => pair.ratio.toFixed(2), numeric: true },
              ]}
              rows={colorPairs}
              rowKey={(pair) => pair.use}
              empty="No pairs"
            />
          </Section>

          <Section name="Typography">
            <p className="font-display text-display text-emphasis font-black">Public headline</p>
            <p className="text-title text-emphasis font-bold">Page title</p>
            <p className="text-heading text-emphasis font-bold">Section heading</p>
            <p className="max-w-prose">
              Reading text is 16 pixels in Space Grotesk, with lines short enough to follow.{' '}
              <Link href="#typography" className="text-indigo underline underline-offset-4">
                Links are underlined
              </Link>
              .
            </p>
            <p className="text-muted text-sm">Supporting text</p>
          </Section>

          <Section name="Spacing">
            <ul className="grid gap-4">
              {spacing.map(([name, width]) => (
                <li key={name} className="flex items-center gap-4">
                  <span className="text-ink w-20 font-semibold">{name}</span>
                  <span className={`bg-indigo h-4 ${width}`} />
                </li>
              ))}
            </ul>
          </Section>

          <Section name="Buttons">
            {buttons.map(([name, variant]) => (
              <div key={variant} className="grid gap-3">
                <h3>{name}</h3>
                <div className="flex flex-wrap gap-4">
                  {states.map((state) => (
                    <Button
                      key={state}
                      variant={variant}
                      data-demo={state.toLowerCase()}
                      disabled={state === 'Disabled'}
                    >
                      {state}
                    </Button>
                  ))}
                </div>
              </div>
            ))}
            <div className="on-ink bg-ink rounded-panel grid gap-3 p-5 text-white">
              <h3>On dark</h3>
              <div className="flex flex-wrap gap-4">
                {states.map((state) => (
                  <Button
                    key={state}
                    variant="onInk"
                    data-demo={state.toLowerCase()}
                    disabled={state === 'Disabled'}
                  >
                    {state}
                  </Button>
                ))}
              </div>
            </div>
          </Section>

          <Section name="Forms">
            <div className="grid items-start gap-6 md:grid-cols-2">
              <Field label="Full name" defaultValue="Ada Example" />
              <Field label="Focused" data-demo="focus" />
              <Field
                label="Email address"
                hint="We send your reference here."
                defaultValue="ada@example"
                error="Enter a full email address"
              />
              <Field label="Chapter ID" defaultValue="Not issued" disabled />
              <SelectField label="Payment method" defaultValue="">
                <option value="" disabled>
                  Choose one
                </option>
                <option>Card</option>
                <option>Bank transfer</option>
              </SelectField>
              <TextAreaField label="Reason" />
              <Checkbox label="Show my email in the directory" defaultChecked />
              <Checkbox label="Unavailable choice" disabled />
            </div>
            <FormDemo />
          </Section>

          <Section name="Status">
            <div className="flex flex-wrap gap-3">
              <Chip tone="success">Active</Chip>
              <Chip tone="warning" icon="clock">
                Pending
              </Chip>
              <Chip tone="danger">Lapsed</Chip>
              <Chip tone="info">Under review</Chip>
              <Chip tone="neutral">Not invoiced</Chip>
            </div>
            <Alert tone="success" title="Profile saved" />
            <Alert tone="info" title="Your application is under review" />
            <Alert tone="warning" title="Your payment is being checked">
              Do not pay again.
            </Alert>
            <Alert tone="danger" title="The file was not uploaded">
              Choose a file smaller than 10 MB.
            </Alert>
          </Section>

          <Section name="Table">
            <Table
              caption="Sample invoices"
              columns={columns}
              rows={invoices}
              rowKey={(row) => row.reference}
              empty="No invoices"
            />
            <Table
              caption="Empty table"
              columns={columns}
              rows={[]}
              rowKey={(row) => row.reference}
              empty="No invoices yet"
            />
          </Section>

          <Section name="Queue">
            <Link
              href="/style-guide/queue"
              className={`${buttonClass('secondary')} justify-self-start`}
            >
              Open the sample queue
            </Link>
            <Link
              href="/style-guide/files"
              className={`${buttonClass('secondary')} justify-self-start`}
            >
              Open the sample files (sign in first)
            </Link>
          </Section>

          <Section name="States">
            <Skeleton label="Loading sample" />
            <PageState kind="empty" title="No invoices yet" />
            <PageState kind="pending" title="Your application is being reviewed">
              You do not need to do anything.
            </PageState>
            <PageState kind="notOpen" title="Not open yet" />
            <PageState
              kind="error"
              title="This page could not be loaded"
              action={<Button>Try again</Button>}
            >
              Nothing was changed.
            </PageState>
          </Section>

          <Section name="Cards">
            <div className="grid gap-5 md:grid-cols-2">
              <Card
                level="h3"
                title="Your membership"
                status={<Chip tone="success">Active</Chip>}
                action={
                  <Link href="#cards" className={buttonClass('secondary')}>
                    View details
                  </Link>
                }
              >
                Sample member record
              </Card>
              <Card level="h3" title="Upcoming learning">
                <Skeleton label="Loading events" />
              </Card>
            </div>
          </Section>

          <Section name="Dialog">
            <DialogDemo />
          </Section>

          <Section name="Steps">
            <StepProgress steps={['About you', 'Your coaching', 'Check and send']} current={2} />
          </Section>

          <Section name="Navigation">
            <div className="max-w-xs">
              <Navigation
                label="Sample menu"
                current="#navigation"
                items={[
                  { label: 'Overview', href: '#navigation' },
                  { label: 'Forms', href: '#forms' },
                  { label: 'Table', href: '#table' },
                ]}
              />
            </div>
          </Section>
        </div>
      </div>
    </PageShell>
  );
}
