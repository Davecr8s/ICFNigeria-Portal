import { linkTo } from '@/app/sign-in/return-to';
import { buttonClass } from '@/ui/button';
import { howToJoin } from '@/website/menu';
import { PageBody, PublicPageHero } from '@/website/page-hero';

export const metadata = {
  title: 'Membership Directory',
  description: 'Where members of ICF Nigeria find each other. Members sign in to use it.',
};

const link =
  'text-indigo hover:text-indigo-dark inline-block py-1 font-semibold underline underline-offset-4';

/** Says what the directory is. The members themselves are only behind the sign-in, and only if they chose to be seen. */
export default function Page() {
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
              Find and be found by fellow members
            </h2>
            <p className="mt-5 max-w-prose text-lg leading-relaxed text-pretty">
              The directory helps members of ICF Nigeria find one another: a coach in the same
              region, somebody with a particular credential, or a colleague you met at an event.
            </p>
            <p className="mt-4 max-w-prose text-pretty">
              It is open to current members only, after they sign in. To protect our members, their
              names and details are not shown on this website.
            </p>
            {/* A plain link: the address behind it answers for the person who is signed in. */}
            <a href={linkTo('/member/directory')} className={`${buttonClass()} mt-8`}>
              Sign In to Access Member Directory
            </a>
          </section>
          <div className="border-line grid content-start gap-10 max-lg:border-t max-lg:pt-10 lg:border-l lg:pl-12">
            <section aria-labelledby="shown">
              <h2 id="shown" className="text-heading">
                You decide whether you appear
              </h2>
              <p className="mt-2 text-pretty">
                Nobody sees you in the directory until you tick “Show me in the member directory” in
                your profile. Your email address and telephone number appear only if you tick those
                too, and you can change your mind.
              </p>
            </section>
            <section aria-labelledby="not-yet">
              <h2 id="not-yet" className="text-heading">
                Not a member yet?
              </h2>
              <p className="mt-2 text-pretty">
                Apply online, and follow your application in the portal.
              </p>
              <a href={howToJoin} className={link}>
                See how to join
              </a>
            </section>
            <section aria-labelledby="coach">
              <h2 id="coach" className="text-heading">
                Looking for a coach?
              </h2>
              <p className="mt-2 text-pretty">
                ICF helps the public find credentialed coaches around the world on its own website.
              </p>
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
