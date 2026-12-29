import { sql } from 'drizzle-orm';
import {
  check,
  date,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  unique,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { user } from './access';
import { createdAt, instant, key, oneOf } from './columns';
import { storedFile } from './shared';

/** A page or list, such as `about`. An article and an album have their address behind it: `article:a-new-year`. */
const name = (column: AnyPgColumn) => sql`${column} ~ '^[a-zA-Z]{1,40}(:[a-z0-9-]{1,120})?$'`;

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
    check('website_draft_page', name(t.page)),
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
    check('website_version_page', name(t.page)),
    check(
      'website_version_words',
      sql`jsonb_typeof(${t.words}) = 'object' and octet_length(${t.words}::text) <= 400000`,
    ),
    check('website_version_note', sql`length(${t.note}) <= 200`),
  ],
);

/**
 * What the website says about a picture that the super admin added. The file itself is a `stored_file`, which also says
 * who added it, whether it passed the check, and when and why it was erased.
 */
export const websitePicture = pgTable(
  'website_picture',
  {
    id: key(),
    fileId: uuid('file_id')
      .notNull()
      .unique()
      .references(() => storedFile.id, { onDelete: 'restrict' }),
    /** For people who cannot see it. */
    description: text('description').notNull(),
    /** When the person who added it confirmed that the people in it agree, or that nobody is in it. */
    agreedAt: instant('agreed_at').notNull().defaultNow(),
    /** Of the checked file, in pixels. Empty until the check is over. */
    width: integer('width'),
    height: integer('height'),
    createdAt: createdAt(),
  },
  (t) => [
    check('website_picture_description', sql`length(${t.description}) between 1 and 300`),
    check(
      'website_picture_size',
      sql`(${t.width} is null) = (${t.height} is null) and ${t.width} > 0 and ${t.height} > 0`,
    ),
  ],
);

/**
 * How often each public page was opened: one total for each day, page, kind of device and kind of place that people came
 * from. There is no time, address, name or number of a visitor, so it counts views and never people.
 */
export const pageView = pgTable(
  'page_view',
  {
    /** In Lagos. */
    day: date('day', { mode: 'string' }).notNull(),
    page: text('page').notNull(),
    device: text('device', { enum: ['phone', 'computer'] }).notNull(),
    source: text('source', { enum: ['search', 'social', 'other', 'direct', 'site'] }).notNull(),
    views: integer('views').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.day, t.page, t.device, t.source] }),
    check('page_view_page', sql`${t.page} ~ '^/[a-z0-9/-]{0,199}$'`),
    oneOf('page_view_device', t.device, ['phone', 'computer']),
    oneOf('page_view_source', t.source, ['search', 'social', 'other', 'direct', 'site']),
    check('page_view_positive', sql`${t.views} > 0`),
  ],
);
