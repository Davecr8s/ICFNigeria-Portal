import { addressIn, isPieceId, kindOf, ownPiece, type PieceId } from '@/website/lists/pieces';
import {
  countIsWrong,
  firstList,
  firstPiece,
  isListedId,
  isNew,
  linksInList,
  missingInList,
  picturesInList,
  readList,
  withLastingIds,
  wrongPrices,
  type ListContent,
  type ListedId,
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

/** What can be edited, published and restored as one: the words of a page, a list, an article or an album. */
export type SubjectId = PageId | ListedId;
export type ContentOf<Id extends SubjectId> = Id extends ListedId ? ListContent : StoredWords;
export type Content = StoredWords | ListContent;

export const isSubject = (value: unknown): value is SubjectId =>
  isPageId(value) || isListedId(value);

/** Keeps what is allowed there, or says which place is wrong. */
export function read<Id extends SubjectId>(id: Id, content: unknown): ContentOf<Id> {
  try {
    return (isListedId(id) ? readList(id, content) : readWords(id, content)) as ContentOf<Id>;
  } catch (error) {
    if (!(error instanceof WordsError)) throw error;
    throw new WebsiteError(
      error.problem === 'invalid' ? 'invalid_input' : error.problem,
      error.field ? [error.field] : [],
    );
  }
}

/** An article or album that was never published. It has no address yet, only a number to keep its draft by. */
export const isNewPiece = (id: SubjectId): id is PieceId => isPieceId(id) && isNew(addressIn(id));
/** Whether the project itself has a first version of it. */
export const hasFirst = (id: SubjectId) => !isPieceId(id) || ownPiece(id) !== undefined;

/** What stood there before anything was published. A new article starts empty. */
export function original<Id extends SubjectId>(id: Id): ContentOf<Id> {
  if (!hasFirst(id) && !isNewPiece(id)) throw new WebsiteError('not_found');
  return (
    isPieceId(id) ? firstPiece(id) : isListedId(id) ? firstList(id) : originalWords(id)
  ) as ContentOf<Id>;
}

/** What a record of the change history is about. */
export const kindOfRecord = (id: SubjectId) =>
  `website_${isPieceId(id) ? kindOf(id) : isListedId(id) ? 'list' : 'page'}`;

export function linksIn(id: SubjectId, content: Content): [string, string][] {
  if (isListedId(id)) return linksInList(id, content as ListContent);
  return fieldsOf(id).flatMap(([key]) => {
    const value = (content as StoredWords)[key]!;
    return typeof value === 'string'
      ? []
      : linksOf(value).map((href): [string, string] => [key, href]);
  });
}

export const picturesIn = (id: SubjectId, content: Content): [string, string][] =>
  isListedId(id) ? picturesInList(id, content as ListContent) : [];

/** Refuses what visitors must not see half finished. */
export function checkComplete(id: SubjectId, content: Content) {
  const missing = isListedId(id)
    ? missingInList(id, content as ListContent)
    : missingIn(id, content as StoredWords);
  if (missing.length) throw new WebsiteError('missing', missing);
  if (!isListedId(id)) return;
  if (countIsWrong(id, content as ListContent)) throw new WebsiteError('count');
  const prices = wrongPrices(id, content as ListContent);
  if (prices.length) throw new WebsiteError('price', prices);
}

/** The form in which it is published. */
export const finished = (id: SubjectId, content: Content): Content =>
  isListedId(id) ? withLastingIds(id, content as ListContent) : content;
