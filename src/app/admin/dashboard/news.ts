const names = ['published', 'restored', 'discarded', 'withdrawn'] as const;
export type EditorNews = (typeof names)[number];

/** What just happened, from the address of the page. */
export const readNews = (value: unknown) => names.find((name) => name === value);
