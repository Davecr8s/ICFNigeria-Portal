import { mayShow } from '@/app/legal';
import type { Env } from '@/platform/config/env';
import { article as difficultConversations } from './articles/from-difficult-conversations-to-courageous-leadership-developing-people-delivering-results';
import { article as togetherToTheZenith } from './articles/together-to-the-zenith-celebrating-our-progress-expanding-our-possibilities';
import { article as yearOfInfluence } from './articles/celebrating-a-year-of-influence';
import { article as milestones2026 } from './articles/icf-nigeria-2026-chapter-milestones';
import { article as tiredOfChoices } from './articles/im-just-so-tired-of-making-choices-titilayo-akisanya-icw-2026';
import { article as managerAsACoach } from './articles/the-manager-as-a-coach-leadership-for-the-future-of-work-yetunde-anibaba-impact-magazine-2025';
import { article as coachingWeek2025 } from './articles/icw-2025';
import { article as henleyBusinessSchool } from './articles/icfnigeria-and-henleybusinessschool';
import type { Article } from './types';

/**
 * Every article. To publish one, add its file to `articles` and its name here: the homepage, the list of articles and
 * search follow by themselves. Articles of the same day keep the order of this list.
 */
export const articles: Article[] = [
  difficultConversations,
  togetherToTheZenith,
  yearOfInfluence,
  milestones2026,
  tiredOfChoices,
  managerAsACoach,
  coachingWeek2025,
  henleyBusinessSchool,
];

/** What visitors may read, newest first. Drafts show everywhere but in production. */
export const publishedArticles = (env: Pick<Env, 'APP_ENV'>, all = articles) =>
  all
    .filter(({ approval }) => mayShow(env, approval))
    .sort((one, other) => other.date.localeCompare(one.date));

export const newsPath = '/news-and-articles';
export const articlePath = ({ address }: Pick<Article, 'address'>) => `${newsPath}/${address}`;

const day = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' });
export const dayOf = ({ date }: Pick<Article, 'date'>) => day.format(new Date(date));
