import { sql } from 'drizzle-orm';
import { check, integer, jsonb, pgTable, text, unique, uuid } from 'drizzle-orm/pg-core';
import { user } from './access';
import { createdAt, instant, key } from './columns';

const by = (name: string) =>
  text(name)
    .notNull()
    .references(() => user.id, { onDelete: 'restrict' });

/**
 * The words of one page of the website that nobody but the super admin sees yet. Once they are published or thrown away
 * the row stays with empty words, because the portal may not delete anything but sign-in records.
 */
export const websiteDraft = pgTable(
  'website_draft',
  {
    page: text('page').primaryKey(),
    /** New with every save, so that a second window notices that its copy is old. */
    copy: uuid('copy').notNull().defaultRandom(),
    words: jsonb('words').notNull(),
    savedBy: by('saved_by'),
    savedAt: instant('saved_at').notNull().defaultNow(),
  },
  (t) => [
    check('website_draft_page', sql`${t.page} ~ '^[a-zA-Z]{1,40}$'`),
    check(
      'website_draft_words',
      sql`jsonb_typeof(${t.words}) = 'object' and octet_length(${t.words}::text) <= 400000`,
    ),
  ],
);

/** Every published version of a page. The newest one is what visitors read. Never changed or deleted. */
export const websiteVersion = pgTable(
  'website_version',
  {
    id: key(),
    page: text('page').notNull(),
    version: integer('version').notNull(),
    words: jsonb('words').notNull(),
    note: text('note'),
    publishedBy: by('published_by'),
    createdAt: createdAt(),
  },
  (t) => [
    unique('website_version_number').on(t.page, t.version),
    check('website_version_positive', sql`${t.version} > 0`),
    check('website_version_page', sql`${t.page} ~ '^[a-zA-Z]{1,40}$'`),
    check(
      'website_version_words',
      sql`jsonb_typeof(${t.words}) = 'object' and octet_length(${t.words}::text) <= 400000`,
    ),
    check('website_version_note', sql`length(${t.note}) <= 200`),
  ],
);
