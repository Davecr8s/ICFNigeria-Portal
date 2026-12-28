import { LogoStrip } from './logo-strip';
import type { Partner } from './partners';

/** Only the logos. The name of the section is there for people who listen to the page. */
export function OurPartners({ partners }: { partners: Partner[] }) {
  if (partners.length === 0) return null;
  return (
    <section
      id="our-partners"
      aria-labelledby="our-partners-heading"
      className="bg-white py-6 md:py-8"
    >
      <h2 id="our-partners-heading" className="sr-only">
        Our Partners
      </h2>
      <LogoStrip partners={partners} />
    </section>
  );
}
