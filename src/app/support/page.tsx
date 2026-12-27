import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { supportOpen } from '@/modules/notifications';
import { Icon } from '@/ui/icons';
import { PageState } from '@/ui/page-state';
import { supportTopics } from '@/platform/messages/support';
import { BackToSignIn } from '../back-to-sign-in';
import { WebsiteFrame } from '@/website/frame';
import { topics, type Topic } from './answers';
import { SupportForm } from './support-form';

export const metadata: Metadata = { title: 'Support' };

export default async function SupportPage() {
  await connection();
  return (
    <WebsiteFrame>
      <header className="grid max-w-3xl justify-items-start gap-5">
        <BackToSignIn />
        <h1 className="font-display text-4xl font-black tracking-tight md:text-5xl">
          How can we help you?
        </h1>
        <p className="text-lg">
          Find answers to common questions or get assistance with your ICF Nigeria membership and
          portal experience.
        </p>
      </header>

      <nav aria-label="Help topics" className="mt-10">
        <ul className="grid gap-x-10 sm:grid-cols-2 lg:grid-cols-3">
          {[...topics, { id: 'contact', title: 'Contact support' }].map(({ id, title }) => (
            <li key={id} className="border-line border-t">
              <a
                href={`#${id}`}
                className="text-ink hover:text-indigo flex min-h-12 items-center py-2 font-semibold underline-offset-4 hover:underline"
              >
                {title}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="mt-14 grid gap-12">
        {topics.map((topic) => (
          <TopicAnswers key={topic.id} topic={topic} />
        ))}
      </div>

      <section
        id="contact"
        aria-labelledby="contact-title"
        className="border-line mt-14 grid gap-8 border-t pt-10 lg:grid-cols-[18rem_minmax(0,1fr)] lg:gap-16"
      >
        <div className="grid content-start gap-3">
          <h2 id="contact-title" className="text-title">
            Contact support
          </h2>
          <p>Did not find an answer? Write to us. Never send a password, a code or card details.</p>
        </div>
        <div className="max-w-xl">
          {supportOpen() ? (
            <SupportForm topics={supportTopics} />
          ) : (
            <PageState kind="notOpen" title="This form is not open yet">
              ICF Nigeria has not confirmed where questions should go, so nothing can be sent from
              here. The answers above are ready to use.
            </PageState>
          )}
        </div>
      </section>
      <div className="mt-12">
        <BackToSignIn />
      </div>
    </WebsiteFrame>
  );
}

function TopicAnswers({ topic }: { topic: Topic }) {
  return (
    <section
      id={topic.id}
      aria-labelledby={`${topic.id}-title`}
      className="grid gap-4 lg:grid-cols-[18rem_minmax(0,1fr)] lg:gap-16"
    >
      <h2 id={`${topic.id}-title`} className="text-heading">
        {topic.title}
      </h2>
      <div className="border-line border-b">
        {topic.answers.map(({ question, answer, link }) => (
          <details key={question} className="group border-line border-t">
            <summary className="text-ink hover:text-indigo flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 py-3 font-semibold [&::-webkit-details-marker]:hidden">
              {question}
              <Icon name="right" className="size-4 rotate-90 group-open:-rotate-90" />
            </summary>
            <div className="grid max-w-prose gap-3 pb-5">
              {answer.map((line) => (
                <p key={line}>{line}</p>
              ))}
              {link && (
                <p>
                  <Link
                    href={link.href}
                    className="text-indigo inline-block py-2 font-semibold underline underline-offset-4"
                  >
                    {link.label}
                  </Link>
                </p>
              )}
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}
