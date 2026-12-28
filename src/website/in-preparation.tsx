import { PageState } from '@/ui/page-state';
import { PageBody, PublicPageHero } from './page-hero';

/** A page of the menu whose content ICF Nigeria has not approved yet. It says so, and invents nothing. */
export function InPreparation({ title }: { title: string }) {
  return (
    <>
      <PublicPageHero title={title} />
      <PageBody>
        <PageState kind="notOpen" title="This page is being prepared">
          It opens once ICF Nigeria has approved what it says.
        </PageState>
      </PageBody>
    </>
  );
}
