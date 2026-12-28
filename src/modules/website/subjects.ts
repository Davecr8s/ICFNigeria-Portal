import {
  countIsWrong,
  firstList,
  isListId,
  linksInList,
  missingInList,
  picturesInList,
  readList,
  withLastingIds,
  wrongPrices,
  type ListContent,
  type ListId,
} from '@/website/lists/registry';
import {
  fieldsOf,
  isPageId,
  missingIn,
  originalWords,
  readWords,
  WordsError,
  type PageId,
  type StoredWords,
} from '@/website/pages/registry';
import { linksOf } from '@/website/pages/rich';
import { WebsiteError } from './errors';

/** What can be edited, published and restored as one piece: the words of a page, or a list. */
export type SubjectId = PageId | ListId;
export type ContentOf<Id extends SubjectId> = Id extends ListId ? ListContent : StoredWords;
export type Content = StoredWords | ListContent;

export const isSubject = (value: unknown): value is SubjectId => isPageId(value) || isListId(value);

/** Keeps what is allowed there, or says which place is wrong. */
export function read<Id extends SubjectId>(id: Id, content: unknown): ContentOf<Id> {
  try {
    return (isListId(id) ? readList(id, content) : readWords(id, content)) as ContentOf<Id>;
  } catch (error) {
    if (!(error instanceof WordsError)) throw error;
    throw new WebsiteError(
      error.problem === 'invalid' ? 'invalid_input' : error.problem,
      error.field ? [error.field] : [],
    );
  }
}

/** What stood there before anything was published. */
export const original = <Id extends SubjectId>(id: Id) =>
  (isListId(id) ? firstList(id) : originalWords(id)) as ContentOf<Id>;

export function linksIn(id: SubjectId, content: Content): [string, string][] {
  if (isListId(id)) return linksInList(id, content as ListContent);
  return fieldsOf(id).flatMap(([key]) => {
    const value = (content as StoredWords)[key]!;
    return typeof value === 'string'
      ? []
      : linksOf(value).map((href): [string, string] => [key, href]);
  });
}

export const picturesIn = (id: SubjectId, content: Content): [string, string][] =>
  isListId(id) ? picturesInList(id, content as ListContent) : [];

/** Refuses what visitors must not see half finished. */
export function checkComplete(id: SubjectId, content: Content) {
  const missing = isListId(id)
    ? missingInList(id, content as ListContent)
    : missingIn(id, content as StoredWords);
  if (missing.length) throw new WebsiteError('missing', missing);
  if (!isListId(id)) return;
  if (countIsWrong(id, content as ListContent)) throw new WebsiteError('count');
  const prices = wrongPrices(id, content as ListContent);
  if (prices.length) throw new WebsiteError('price', prices);
}

/** The form in which it is published. */
export const finished = (id: SubjectId, content: Content): Content =>
  isListId(id) ? withLastingIds(id, content as ListContent) : content;
