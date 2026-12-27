import { PageState } from '@/ui/page-state';

/** A page of the menu whose content ICF Nigeria has not approved yet. It says so, and invents nothing. */
export function InPreparation({ title }: { title: string }) {
  return (
    <div className="grid max-w-2xl gap-6">
      <h1 className="font-display text-4xl font-black tracking-tight md:text-5xl">{title}</h1>
      <PageState kind="notOpen" title="This page is being prepared">
        It opens once ICF Nigeria has approved what it says.
      </PageState>
    </div>
  );
}
