import { Button } from '@/ui/button';
import { Field } from '@/ui/field';
import { PageState } from '@/ui/page-state';
import { PageBody, PublicPageHero } from '@/website/page-hero';
import { longest } from '@/website/search/engine';
import { countOf, NothingFound, ResultList } from '@/website/search/results';
import { most, searchWebsite, type Answer } from '@/website/search/search';

export const metadata = { title: 'Search' };

/** The same search as the panel in the header, for every result and for browsers without scripts. */
export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const { q } = await searchParams;
  const words = (typeof q === 'string' ? q : '').trim().slice(0, longest);
  let answer: Answer | null | 'failed' = null;
  try {
    answer = words ? await searchWebsite(words) : null;
  } catch {
    answer = 'failed';
  }
  return (
    <>
      <PublicPageHero title="Search" />
      <PageBody>
        <div className="grid max-w-3xl gap-8">
          <form
            action="/search"
            className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end"
          >
            <Field
              key={words}
              label="Search the website"
              name="q"
              defaultValue={words}
              maxLength={longest}
              placeholder="What are you looking for?"
              autoComplete="off"
            />
            <Button type="submit">Search</Button>
          </form>
          {answer === 'failed' ? (
            <PageState kind="error" title="Search is not working at the moment">
              Please try again in a few minutes.
            </PageState>
          ) : answer?.total ? (
            <section aria-labelledby="found" className="grid gap-2">
              <h2 id="found" className="text-heading wrap-anywhere">
                {countOf(answer.total)} for “{words}”
              </h2>
              {answer.total > most && <p>The first {most} are shown. Add a word to see fewer.</p>}
              <div className="-mx-3">
                <ResultList results={answer.results} />
              </div>
            </section>
          ) : (
            words && <NothingFound />
          )}
        </div>
      </PageBody>
    </>
  );
}
