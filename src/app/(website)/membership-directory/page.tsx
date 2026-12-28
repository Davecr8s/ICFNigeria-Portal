import { linkTo } from '@/app/sign-in/return-to';
import { buttonClass } from '@/ui/button';
import { howToJoin } from '@/website/menu';
import { PageBody, PublicPageHero } from '@/website/page-hero';
import { publishedWords } from '@/website/pages/published';
import { RichText } from '@/website/pages/rich-text';

export const metadata = {
  title: 'Membership Directory',
  description: 'Where members of ICF Nigeria find each other. Members sign in to use it.',
};

const link =
  'text-indigo hover:text-indigo-dark inline-block py-1 font-semibold underline underline-offset-4';

/** Says what the directory is. The members themselves are only behind the sign-in, and only if they chose to be seen. */
export default async function Page() {
  const words = await publishedWords('directory');
  return (
    <>
      <PublicPageHero title="Membership Directory" photo="networking" />
      <PageBody>
        <div className="grid gap-12 lg:grid-cols-[7fr_5fr] lg:gap-24">
          <section aria-labelledby="members">
            <h2
              id="members"
              className="font-display text-3xl leading-tight font-black tracking-tight md:text-4xl"
            >
              {words.heading}
            </h2>
            <p className="mt-5 max-w-prose text-lg leading-relaxed text-pretty">{words.lead}</p>
            <RichText doc={words.text} className="mt-4 max-w-prose text-pretty" />
            {/* A plain link: the address behind it answers for the person who is signed in. */}
            <a href={linkTo('/member/directory')} className={`${buttonClass()} mt-8`}>
              Sign In to Access Member Directory
            </a>
          </section>
          <div className="border-line grid content-start gap-10 max-lg:border-t max-lg:pt-10 lg:border-l lg:pl-12">
            <section aria-labelledby="shown">
              <h2 id="shown" className="text-heading">
                {words.shownHeading}
              </h2>
              <RichText doc={words.shownText} className="mt-2 text-pretty" />
            </section>
            <section aria-labelledby="not-yet">
              <h2 id="not-yet" className="text-heading">
                {words.joinHeading}
              </h2>
              <RichText doc={words.joinText} className="mt-2 text-pretty" />
              <a href={howToJoin} className={link}>
                See how to join
              </a>
            </section>
            <section aria-labelledby="coach">
              <h2 id="coach" className="text-heading">
                {words.coachHeading}
              </h2>
              <RichText doc={words.coachText} className="mt-2 text-pretty" />
              <a href="https://coachingfederation.org" className={link}>
                Visit coachingfederation.org
              </a>
            </section>
          </div>
        </div>
      </PageBody>
    </>
  );
}
