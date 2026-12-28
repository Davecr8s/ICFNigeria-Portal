import { buttonClass } from '@/ui/button';
import { Icon } from '@/ui/icons';
import { leaders, type Leader } from '@/website/leadership/leaders';
import { PageBody, PublicPageHero } from '@/website/page-hero';
import { OnePicture } from '@/website/picture';

export const metadata = {
  title: 'Leadership',
  description: 'The officers, directors and trustees who lead ICF Nigeria.',
};

export default function Page() {
  return (
    <>
      <PublicPageHero title="Leadership" photo="stage" />
      <PageBody>
        <p className="text-ink max-w-3xl text-xl leading-relaxed text-pretty lg:text-2xl lg:leading-normal">
          ICF Nigeria is led by coaches and professionals who give their time to the chapter. Meet
          the people who guide its work.
        </p>
        {leaders.map(({ id, heading, people }) => (
          <section key={id} aria-labelledby={id} className="mt-14 md:mt-20">
            <h2
              id={id}
              className="font-display border-ink border-t-4 pt-4 text-3xl leading-tight font-black tracking-tight md:text-4xl"
            >
              {heading}
            </h2>
            <ul className="mt-8 grid items-start gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
              {people.map((one) => (
                <Person key={one.id} person={one} />
              ))}
            </ul>
          </section>
        ))}
        <div className="border-line mt-16 border-t pt-8">
          <p className="max-w-prose">Would you like to reach the chapter?</p>
          <a href="/contact" className={`${buttonClass()} mt-4`}>
            Contact Us
          </a>
        </div>
      </PageBody>
    </>
  );
}

function Person({ person: { id, name, credential, office, profile } }: { person: Leader }) {
  return (
    <li id={id}>
      <OnePicture
        path={`/images/leaders/${id}`}
        width={558}
        height={558}
        alt={`Portrait of ${name}`}
        className="bg-line aspect-square object-cover"
      />
      <h3 className="font-display mt-4 text-2xl leading-tight font-bold">
        {name}
        {credential && <span className="text-muted font-semibold">, {credential}</span>}
      </h3>
      <p className="mt-1">{office}</p>
      {profile && (
        <details className="group border-line mt-3 border-t">
          <summary className="text-indigo hover:text-indigo-dark flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 font-semibold [&::-webkit-details-marker]:hidden">
            <span>
              Profile<span className="sr-only"> of {name}</span>
            </span>
            <Icon name="right" className="size-4 rotate-90 group-open:-rotate-90" />
          </summary>
          <div className="grid gap-3 pb-2">
            {profile.map((text) => (
              <p key={text} className="text-pretty">
                {text}
              </p>
            ))}
          </div>
        </details>
      )}
    </li>
  );
}
